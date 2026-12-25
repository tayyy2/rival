import { useEffect, useRef, useState } from 'react';
import { HudSnapshot } from '../game/types';
import { connectedPads, padButtonDown } from '../game/input';
import './padNav.css';

/*
 * Controller navigation over the real buttons on screen. Markup drives it:
 *   data-nav-scope    container whose buttons can be focused; none on screen = pads are left to the fight
 *   data-nav-zone     "p1" / "p2" card that only that player's pad enters when two pads share the home screen
 *   data-nav-default  where the cursor starts
 *   data-nav-back     clicked by B
 *   data-nav-start    clicked by Start
 *   data-nav-grace    ms during which a fresh screen ignores presses, for players still mashing
 */

type Dir = 'up' | 'down' | 'left' | 'right';
type CursorId = 'shared' | 'p1' | 'p2';

const BTN = { A: 0, B: 1, VIEW: 8, START: 9, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
const REPEAT_DELAY = 380;
const REPEAT_EVERY = 125;

interface Cursor {
  el: HTMLElement | null;
  scope: Element | null;
  rect: DOMRect | null;
}

interface PadState {
  down: boolean[];
  dir: Dir | null;
  repeatAt: number;
}

export interface PadNavOptions {
  hud: HudSnapshot;
  /** A device was used on the home screen. */
  onDevice: (device: 'kbm' | 'pad0' | 'pad1') => void;
  onCycleDummy: () => void;
  onResetTraining: () => void;
}

function readDir(gp: Gamepad, held: Dir | null): Dir | null {
  if (padButtonDown(gp, BTN.UP)) return 'up';
  if (padButtonDown(gp, BTN.DOWN)) return 'down';
  if (padButtonDown(gp, BTN.LEFT)) return 'left';
  if (padButtonDown(gp, BTN.RIGHT)) return 'right';
  const x = gp.axes[0] ?? 0;
  const y = gp.axes[1] ?? 0;
  // Once pushed, the stick has to come back further before it counts as released
  if (Math.max(Math.abs(x), Math.abs(y)) < (held ? 0.4 : 0.55)) return null;
  if (Math.abs(x) > Math.abs(y)) return x > 0 ? 'right' : 'left';
  return y > 0 ? 'down' : 'up';
}

function navButtons(id: CursorId): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-nav-scope] button:not(:disabled)')].filter((b) => {
    if (b.getClientRects().length === 0) return false;
    const zone = b.closest<HTMLElement>('[data-nav-zone]')?.dataset.navZone;
    return id === 'shared' || !zone || zone === id;
  });
}

function defaultButton(id: CursorId, buttons: HTMLElement[]): HTMLElement | null {
  const own =
    id !== 'shared' &&
    buttons.find((b) => b.getAttribute('aria-pressed') === 'true' && b.closest(`[data-nav-zone="${id}"]`));
  return own || buttons.find((b) => b.hasAttribute('data-nav-default')) || buttons[0] || null;
}

function nearest(from: DOMRect, buttons: HTMLElement[]): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestD = Infinity;
  for (const b of buttons) {
    const r = b.getBoundingClientRect();
    const d = Math.hypot(r.x + r.width / 2 - from.x - from.width / 2, r.y + r.height / 2 - from.y - from.height / 2);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

function step(from: HTMLElement, dir: Dir, buttons: HTMLElement[]): HTMLElement | null {
  const a = from.getBoundingClientRect();
  const horizontal = dir === 'left' || dir === 'right';
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const b of buttons) {
    if (b === from) continue;
    const r = b.getBoundingClientRect();
    const ahead = {
      right: r.left - a.right,
      left: a.left - r.right,
      down: r.top - a.bottom,
      up: a.top - r.bottom,
    }[dir];
    if (ahead < -4) continue;
    const gap = horizontal
      ? Math.max(0, r.top - a.bottom, a.top - r.bottom)
      : Math.max(0, r.left - a.right, a.left - r.right);
    // Sideways stays in the row; the cards and the dock are joined by going up and down
    if (horizontal && gap > 120) continue;
    const offCentre = horizontal
      ? Math.abs(r.top + r.bottom - a.top - a.bottom) / 2
      : Math.abs(r.left + r.right - a.left - a.right) / 2;
    const score = ahead + gap * (horizontal ? 5 : 2) + offCentre * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}

/** Runs the pad cursor and reports whether a pad was the last thing touched. */
export function usePadNav(options: PadNavOptions): boolean {
  const latest = useRef(options);
  latest.current = options;
  const [padActive, setPadActive] = useState(false);

  useEffect(() => {
    let active = false;
    let frame = 0;
    let scope: Element | null = null;
    let quietUntil = 0;
    const pads: PadState[] = [];
    const cursors: Record<CursorId, Cursor> = {
      shared: { el: null, scope: null, rect: null },
      p1: { el: null, scope: null, rect: null },
      p2: { el: null, scope: null, rect: null },
    };
    let marked = new Map<HTMLElement, string>();

    const setActive = (on: boolean) => {
      if (on === active) return;
      active = on;
      setPadActive(on);
    };

    const cursorIdFor = (pad: number): CursorId => {
      const { hud } = latest.current;
      if (hud.phase !== 'home' || hud.mode !== 'local') return 'shared';
      if (!hud.p1.binding.startsWith('pad') || !hud.p2.binding.startsWith('pad')) return 'shared';
      if (hud.p1.binding === `pad${pad}`) return 'p1';
      return hud.p2.binding === `pad${pad}` ? 'p2' : 'shared';
    };

    /** Keeps a cursor on a live button after screens change or cards re-render. */
    const settle = (id: CursorId): HTMLElement | null => {
      const cur = cursors[id];
      const buttons = navButtons(id);
      if (!cur.el || cur.scope !== scope || !buttons.includes(cur.el)) {
        cur.el = cur.rect && cur.scope === scope ? nearest(cur.rect, buttons) : defaultButton(id, buttons);
        cur.scope = scope;
      }
      cur.rect = cur.el?.getBoundingClientRect() ?? null;
      return cur.el;
    };

    const mark = (ids: Set<CursorId>) => {
      const next = new Map<HTMLElement, string>();
      if (active && scope) {
        for (const id of ids) {
          const el = settle(id);
          if (el) next.set(el, next.has(el) ? 'both' : id);
        }
      }
      for (const el of marked.keys()) if (!next.has(el)) el.removeAttribute('data-pad-focus');
      for (const [el, v] of next) if (el.dataset.padFocus !== v) el.dataset.padFocus = v;
      marked = next;
    };

    const clickMarked = (attr: string) =>
      document.querySelector<HTMLElement>(`[data-nav-scope] [${attr}]`)?.click();

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const current = document.querySelector('[data-nav-scope]');
      if (current !== scope) {
        scope = current;
        quietUntil = now + Number(current?.getAttribute('data-nav-grace') ?? 0);
      }

      const list = connectedPads();
      pads.length = Math.min(pads.length, list.length);
      const ids = new Set<CursorId>();
      list.forEach((gp, i) => {
        const st = (pads[i] ??= { down: [], dir: null, repeatAt: 0 });
        const down = gp.buttons.map((_, b) => padButtonDown(gp, b));
        const just = (b: number) => down[b] && !st.down[b];
        const anyPress = down.some((d, b) => d && !st.down[b]);
        const dir = readDir(gp, st.dir);
        const turned = dir !== null && dir !== st.dir;
        const repeats = dir !== null && !turned && now >= st.repeatAt;
        if (turned) st.repeatAt = now + REPEAT_DELAY;
        else if (repeats) st.repeatAt = now + REPEAT_EVERY;
        const id = cursorIdFor(i);
        ids.add(id);

        const wasActive = active;
        const { hud, onDevice, onCycleDummy, onResetTraining } = latest.current;
        if (anyPress || turned) {
          setActive(true);
          if (hud.phase === 'home' && i < 2) onDevice(i === 0 ? 'pad0' : 'pad1');
        }

        if (scope && now >= quietUntil) {
          if (just(BTN.START)) clickMarked('data-nav-start');
          else if (just(BTN.B)) clickMarked('data-nav-back');
          else if (wasActive) {
            // The first touch only shows where the cursor is
            const el = settle(id);
            if (el && just(BTN.A)) el.click();
            else if (el && dir && (turned || repeats)) {
              const to = step(el, dir, navButtons(id));
              if (to) cursors[id].el = to;
            }
          }
        } else if (!scope && hud.mode === 'training' && hud.phase === 'fighting') {
          if (just(BTN.VIEW)) onCycleDummy();
          if (just(BTN.R3)) onResetTraining();
        }

        st.down = down;
        st.dir = dir;
      });
      mark(ids);
    };
    frame = requestAnimationFrame(tick);

    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.key)) return;
      setActive(false);
      latest.current.onDevice('kbm');
    };
    const onMouse = (e: MouseEvent) => {
      // A pad lying on the same desk makes the mouse twitch
      if (e.type === 'mousedown' || Math.abs(e.movementX) + Math.abs(e.movementY) > 3) setActive(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousemove', onMouse);
    window.addEventListener('mousedown', onMouse);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousemove', onMouse);
      window.removeEventListener('mousedown', onMouse);
      for (const el of marked.keys()) el.removeAttribute('data-pad-focus');
    };
  }, []);

  return padActive;
}
