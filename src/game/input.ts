import { InputBinding } from './types';

export interface FighterInput {
  moveX: number;
  moveY: number;
  camYawDelta: number;
  camPitchDelta: number;
  lightPressed: boolean;
  heavyPressed: boolean;
  heavyHeld: boolean;
  dodgePressed: boolean;
  jumpPressed: boolean;
  guardHeld: boolean;
  sprintHeld: boolean;
  parryPressed: boolean;
  ultimatePressed: boolean;
}

export function emptyInput(): FighterInput {
  return {
    moveX: 0,
    moveY: 0,
    camYawDelta: 0,
    camPitchDelta: 0,
    lightPressed: false,
    heavyPressed: false,
    heavyHeld: false,
    dodgePressed: false,
    jumpPressed: false,
    guardHeld: false,
    sprintHeld: false,
    parryPressed: false,
    ultimatePressed: false,
  };
}

/** Connected pads in the order that pad0 / pad1 refer to. */
export function connectedPads(): Gamepad[] {
  const pads: Gamepad[] = [];
  for (const p of navigator.getGamepads?.() ?? []) if (p?.connected) pads.push(p);
  return pads;
}

export function padButtonDown(gp: Gamepad, i: number): boolean {
  const b = gp.buttons[i];
  return !!b && (b.pressed || b.value > 0.45);
}

type BufferedAction = 'light' | 'heavy' | 'dodge' | 'jump' | 'parry' | 'ultimate';

class ActionBuffer {
  public light = 0;
  public heavy = 0;
  public dodge = 0;
  public jump = 0;
  public parry = 0;
  public ultimate = 0;
  private readonly dur = 0.19;

  public tick(dt: number): void {
    this.light = Math.max(0, this.light - dt);
    this.heavy = Math.max(0, this.heavy - dt);
    this.dodge = Math.max(0, this.dodge - dt);
    this.jump = Math.max(0, this.jump - dt);
    this.parry = Math.max(0, this.parry - dt);
    this.ultimate = Math.max(0, this.ultimate - dt);
  }

  public trigger(kind: BufferedAction): void {
    this[kind] = this.dur;
  }

  public consume(kind: BufferedAction): boolean {
    if (this[kind] > 0) {
      this[kind] = 0;
      return true;
    }
    return false;
  }

  public clear(): void {
    this.light = 0;
    this.heavy = 0;
    this.dodge = 0;
    this.jump = 0;
    this.parry = 0;
    this.ultimate = 0;
  }
}

export class LocalInputRouter {
  private heldKeys = new Set<string>();
  private draggingLook = false;
  private heavyMouseDown = false;
  private lastPtrX = 0;
  private lastPtrY = 0;
  private pendMouseX = 0;
  private pendMouseY = 0;

  private bufKbm = new ActionBuffer();
  private bufArrows = new ActionBuffer();
  private bufPad: [ActionBuffer, ActionBuffer] = [new ActionBuffer(), new ActionBuffer()];
  private prevPadBtns: [boolean[], boolean[]] = [[], []];
  private cachedPads: Gamepad[] = [];

  public pausePressed = false;
  public gamepadCount = 0;
  public pointerLocked = false;
  private canvas: HTMLElement | null = null;
  private allowPointerLock = false;
  private isLocal2P = false;
  private notifiedPadCount = 0;
  /** Polling catches pads that Chrome reveals without a connect event. */
  public onPadCountChange: (() => void) | null = null;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onGamepadChangeBound: () => void;

  constructor() {
    this.onKeyDownBound = this.onKeyDown.bind(this);
    this.onKeyUpBound = this.onKeyUp.bind(this);
    this.onBlurBound = this.onBlur.bind(this);
    this.onMouseDownBound = this.onMouseDown.bind(this);
    this.onMouseUpBound = this.onMouseUp.bind(this);
    this.onMouseMoveBound = this.onMouseMove.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => {
      if (this.allowPointerLock) e.preventDefault();
    };
    this.onPointerLockChangeBound = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    };
    this.onGamepadChangeBound = () => {
      this.refreshGamepadCount();
    };
  }

  public attach(canvas: HTMLElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    canvas.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    canvas.addEventListener('contextmenu', this.onContextMenuBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.addEventListener('gamepadconnected', this.onGamepadChangeBound);
    window.addEventListener('gamepaddisconnected', this.onGamepadChangeBound);
    this.refreshGamepadCount();
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.onMouseDownBound);
      this.canvas.removeEventListener('contextmenu', this.onContextMenuBound);
    }
    window.removeEventListener('mouseup', this.onMouseUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    window.removeEventListener('gamepadconnected', this.onGamepadChangeBound);
    window.removeEventListener('gamepaddisconnected', this.onGamepadChangeBound);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  public setMode(playing: boolean, local2P: boolean, enableChaseLock: boolean): void {
    this.allowPointerLock = playing && enableChaseLock && !local2P;
    this.isLocal2P = local2P;
    if (!this.allowPointerLock && document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  public requestPointerLockSafe(): void {
    if (!this.canvas || !this.allowPointerLock) return;
    try {
      const p = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // ignore iframe restrictions
    }
  }

  public clearAll(): void {
    this.bufKbm.clear();
    this.bufArrows.clear();
    this.bufPad[0].clear();
    this.bufPad[1].clear();
    this.pausePressed = false;
  }

  /** Forgets buffered presses and pad buttons already down, so a menu press is not also a fight action. */
  public swallowHeld(): void {
    this.clearAll();
    this.pollGamepads();
    for (let pi = 0; pi < 2; pi++) {
      const gp = this.cachedPads[pi];
      this.prevPadBtns[pi] = gp ? gp.buttons.map((_, i) => padButtonDown(gp, i)) : [];
    }
  }

  public consume(binding: InputBinding, kind: BufferedAction): boolean {
    if (binding === 'kbm') return this.bufKbm.consume(kind);
    if (binding === 'arrows') return this.bufArrows.consume(kind);
    if (binding === 'pad0') return this.bufPad[0].consume(kind);
    if (binding === 'pad1') return this.bufPad[1].consume(kind);
    return false;
  }

  public rumble(binding: InputBinding, weak: number, strong: number, durationMs: number): void {
    if (binding !== 'pad0' && binding !== 'pad1') return;
    const idx = binding === 'pad0' ? 0 : 1;
    const gp = this.cachedPads[idx];
    if (!gp) return;
    const act = (gp as Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: Record<string, number>) => Promise<unknown> } }).vibrationActuator;
    if (act?.playEffect) {
      act
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.min(1, Math.max(0, weak)),
          strongMagnitude: Math.min(1, Math.max(0, strong)),
        })
        .catch(() => {});
    }
  }

  private pollGamepads(): void {
    this.cachedPads = connectedPads();
    this.gamepadCount = this.cachedPads.length;
  }

  public refreshGamepadCount(): number {
    this.pollGamepads();
    return this.gamepadCount;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === 'Escape') {
        this.pausePressed = true;
      }
      // P1 / KBM actions (F/G/V or J/K/L; guard is held, see sample())
      if (e.code === 'KeyF' || e.code === 'KeyJ') this.bufKbm.trigger('light');
      if (e.code === 'KeyG' || e.code === 'KeyK') this.bufKbm.trigger('heavy');
      if (e.code === 'KeyV' || e.code === 'KeyL') this.bufKbm.trigger('parry');
      if (e.code === 'Space') this.bufKbm.trigger('jump');
      if (e.code === 'ShiftLeft') this.bufKbm.trigger('dodge');
      if (e.code === 'KeyR' || e.code === 'KeyQ' || e.code === 'KeyE') this.bufKbm.trigger('ultimate');

      // P2 Keyboard backup actions (Arrows + Numpad / I-O-P-Enter)
      if (e.code === 'KeyI' || e.code === 'Numpad1') this.bufArrows.trigger('light');
      if (e.code === 'KeyO' || e.code === 'Numpad2') this.bufArrows.trigger('heavy');
      if (e.code === 'BracketLeft' || e.code === 'Numpad5') this.bufArrows.trigger('parry');
      if (e.code === 'Enter' || e.code === 'Numpad0') this.bufArrows.trigger('jump');
      if (e.code === 'ShiftRight' || e.code === 'NumpadDecimal') this.bufArrows.trigger('dodge');
      if (e.code === 'KeyU' || e.code === 'Numpad4' || e.code === 'Slash') {
        this.bufArrows.trigger('ultimate');
      }
    }
    this.heldKeys.add(e.code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  private onBlur(): void {
    this.heldKeys.clear();
    this.draggingLook = false;
    this.heavyMouseDown = false;
  }

  private onMouseDown(e: MouseEvent): void {
    if (this.isLocal2P) return;
    if (e.button === 0) {
      if (!this.pointerLocked && this.allowPointerLock) {
        this.draggingLook = true;
        this.lastPtrX = e.clientX;
        this.lastPtrY = e.clientY;
      }
      this.bufKbm.trigger('light');
    } else if (e.button === 2) {
      this.bufKbm.trigger('heavy');
      this.heavyMouseDown = true;
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.draggingLook = false;
    if (e.button === 2) this.heavyMouseDown = false;
  }

  private onMouseMove(e: MouseEvent): void {
    if (!this.allowPointerLock) return;
    if (this.pointerLocked) {
      this.pendMouseX += e.movementX;
      this.pendMouseY += e.movementY;
    } else if (this.draggingLook) {
      this.pendMouseX += e.clientX - this.lastPtrX;
      this.pendMouseY += e.clientY - this.lastPtrY;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
    }
  }

  public tick(dt: number): void {
    this.bufKbm.tick(dt);
    this.bufArrows.tick(dt);
    this.bufPad[0].tick(dt);
    this.bufPad[1].tick(dt);

    this.pollGamepads();
    if (this.gamepadCount !== this.notifiedPadCount) {
      this.notifiedPadCount = this.gamepadCount;
      this.onPadCountChange?.();
    }
    const pads = this.cachedPads;

    for (let pi = 0; pi < 2; pi++) {
      const gp = pads[pi];
      if (!gp) {
        this.prevPadBtns[pi] = [];
        continue;
      }
      const prev = this.prevPadBtns[pi];
      const buf = this.bufPad[pi];
      const btns = gp.buttons;
      const pressed = (i: number) => padButtonDown(gp, i);
      const just = (i: number) => pressed(i) && !prev[i];

      if (just(2)) buf.trigger('light'); // X / Square
      if (just(3)) buf.trigger('heavy'); // Y / Triangle
      if (just(0)) buf.trigger('jump'); // A / Cross
      if (just(1)) buf.trigger('dodge'); // B / Circle
      if (just(4)) buf.trigger('parry'); // LB / L1
      if (just(6)) buf.trigger('ultimate'); // LT / L2
      // Held, see sample(): RB / R1 guard, RT / R2 sprint
      if (just(9)) this.pausePressed = true; // Start / Options

      for (let i = 0; i < btns.length; i++) prev[i] = pressed(i);
    }
  }

  public sample(binding: InputBinding, dt: number): FighterInput {
    const empty = emptyInput();

    if (binding === 'cpu') return empty;

    if (binding === 'kbm') {
      let mx = 0;
      let my = 0;
      if (this.heldKeys.has('KeyW') || (!this.isLocal2P && this.heldKeys.has('ArrowUp'))) my += 1;
      if (this.heldKeys.has('KeyS') || (!this.isLocal2P && this.heldKeys.has('ArrowDown'))) my -= 1;
      if (this.heldKeys.has('KeyD') || (!this.isLocal2P && this.heldKeys.has('ArrowRight'))) mx += 1;
      if (this.heldKeys.has('KeyA') || (!this.isLocal2P && this.heldKeys.has('ArrowLeft'))) mx -= 1;
      const mag = Math.hypot(mx, my);
      if (mag > 1) {
        mx /= mag;
        my /= mag;
      }
      const guardHeld = this.heldKeys.has('KeyC') || this.heldKeys.has('KeyH');

      const cYaw = -this.pendMouseX * 0.0032;
      const cPitch = -this.pendMouseY * 0.0024;
      this.pendMouseX = 0;
      this.pendMouseY = 0;

      return {
        moveX: mx,
        moveY: my,
        camYawDelta: cYaw,
        camPitchDelta: cPitch,
        // Holding dodge after the step keeps running
        sprintHeld: this.heldKeys.has('ShiftLeft'),
        lightPressed: this.bufKbm.light > 0,
        heavyPressed: this.bufKbm.heavy > 0,
        heavyHeld: this.heldKeys.has('KeyG') || this.heldKeys.has('KeyK') || this.heavyMouseDown,
        dodgePressed: this.bufKbm.dodge > 0,
        jumpPressed: this.bufKbm.jump > 0,
        guardHeld,
        parryPressed: this.bufKbm.parry > 0,
        ultimatePressed: this.bufKbm.ultimate > 0,
      };
    }

    if (binding === 'arrows') {
      let mx = 0;
      let my = 0;
      if (this.heldKeys.has('ArrowUp')) my += 1;
      if (this.heldKeys.has('ArrowDown')) my -= 1;
      if (this.heldKeys.has('ArrowRight')) mx += 1;
      if (this.heldKeys.has('ArrowLeft')) mx -= 1;
      const mag = Math.hypot(mx, my);
      if (mag > 1) {
        mx /= mag;
        my /= mag;
      }
      const guardHeld = this.heldKeys.has('KeyP') || this.heldKeys.has('Numpad3');
      return {
        moveX: mx,
        moveY: my,
        camYawDelta: 0,
        camPitchDelta: 0,
        sprintHeld: this.heldKeys.has('ShiftRight') || this.heldKeys.has('NumpadDecimal'),
        lightPressed: this.bufArrows.light > 0,
        heavyPressed: this.bufArrows.heavy > 0,
        heavyHeld: this.heldKeys.has('KeyO') || this.heldKeys.has('Numpad2'),
        dodgePressed: this.bufArrows.dodge > 0,
        jumpPressed: this.bufArrows.jump > 0,
        guardHeld,
        parryPressed: this.bufArrows.parry > 0,
        ultimatePressed: this.bufArrows.ultimate > 0,
      };
    }

    // Gamepad 0 or 1
    const idx = binding === 'pad0' ? 0 : 1;
    const gp = this.cachedPads[idx];
    if (!gp) return empty;

    const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    let mx = dz(gp.axes[0] ?? 0);
    let my = -dz(gp.axes[1] ?? 0);
    const rx = dz(gp.axes[2] ?? 0);
    const ry = dz(gp.axes[3] ?? 0);
    const pressed = (i: number) => padButtonDown(gp, i);
    const dx = Number(pressed(15)) - Number(pressed(14));
    const dy = Number(pressed(12)) - Number(pressed(13));
    if (dx || dy) {
      mx = dx;
      my = dy;
    }
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    const buf = this.bufPad[idx];
    const guardHeld = pressed(5); // RB / R1

    return {
      moveX: mx,
      moveY: my,
      camYawDelta: -rx * dt * 2.8,
      camPitchDelta: -ry * dt * 1.9,
      sprintHeld: pressed(7), // RT / R2
      lightPressed: buf.light > 0,
      heavyPressed: buf.heavy > 0,
      heavyHeld: pressed(3), // Y / Triangle
      dodgePressed: buf.dodge > 0,
      jumpPressed: buf.jump > 0,
      guardHeld,
      parryPressed: buf.parry > 0,
      ultimatePressed: buf.ultimate > 0,
    };
  }
}
