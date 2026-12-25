import { InputBinding } from './types';

export interface FighterInput {
  moveX: number;
  moveY: number;
  camYawDelta: number;
  camPitchDelta: number;
  lightPressed: boolean;
  heavyPressed: boolean;
  dodgePressed: boolean;
  guardHeld: boolean;
  parryPressed: boolean;
  ultimatePressed: boolean;
}

class ActionBuffer {
  public light = 0;
  public heavy = 0;
  public dodge = 0;
  public parry = 0;
  public ultimate = 0;
  public lastGuard = false;
  private readonly dur = 0.19;

  public tick(dt: number): void {
    this.light = Math.max(0, this.light - dt);
    this.heavy = Math.max(0, this.heavy - dt);
    this.dodge = Math.max(0, this.dodge - dt);
    this.parry = Math.max(0, this.parry - dt);
    this.ultimate = Math.max(0, this.ultimate - dt);
  }

  public trigger(kind: 'light' | 'heavy' | 'dodge' | 'parry' | 'ultimate'): void {
    this[kind] = this.dur;
  }

  public consume(kind: 'light' | 'heavy' | 'dodge' | 'parry' | 'ultimate'): boolean {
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
    this.parry = 0;
    this.ultimate = 0;
  }
}

export class LocalInputRouter {
  private heldKeys = new Set<string>();
  private draggingLook = false;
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

  public consume(binding: InputBinding, kind: 'light' | 'heavy' | 'dodge' | 'parry' | 'ultimate'): boolean {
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
    this.cachedPads.length = 0;
    const raw = navigator.getGamepads?.();
    if (!raw) {
      this.gamepadCount = 0;
      return;
    }
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      if (p && p.connected) this.cachedPads.push(p);
    }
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
      // P1 / KBM actions (F/G/H or J/K/L work smoothly!)
      if (e.code === 'KeyF' || e.code === 'KeyJ') this.bufKbm.trigger('light');
      if (e.code === 'KeyG' || e.code === 'KeyK') this.bufKbm.trigger('heavy');
      if (e.code === 'KeyC' || e.code === 'KeyH') this.bufKbm.trigger('parry');
      if (e.code === 'Space' || e.code === 'ShiftLeft') this.bufKbm.trigger('dodge');
      if (e.code === 'KeyR' || e.code === 'KeyQ' || e.code === 'KeyE') this.bufKbm.trigger('ultimate');

      // P2 Keyboard backup actions (Arrows + Numpad / I-O-P-Enter)
      if (e.code === 'KeyI' || e.code === 'Numpad1') this.bufArrows.trigger('light');
      if (e.code === 'KeyO' || e.code === 'Numpad2') this.bufArrows.trigger('heavy');
      if (e.code === 'KeyP' || e.code === 'Numpad3') this.bufArrows.trigger('parry');
      if (e.code === 'Enter' || e.code === 'ShiftRight' || e.code === 'Numpad0') {
        this.bufArrows.trigger('dodge');
      }
      if (e.code === 'KeyU' || e.code === 'Numpad4' || e.code === 'Slash') {
        this.bufArrows.trigger('ultimate');
      }

      // In 1P vs CPU, Arrow Keys also map to P1 convenience!
      if (!this.isLocal2P) {
        if (e.code === 'KeyL') this.bufKbm.trigger('parry');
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
    }
  }

  private onMouseUp(e: MouseEvent): void {
    if (e.button === 0) this.draggingLook = false;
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
      const pressed = (i: number) => !!(btns[i]?.pressed || (btns[i]?.value ?? 0) > 0.45);
      const just = (i: number) => pressed(i) && !prev[i];

      if (just(2)) buf.trigger('light'); // X / Square
      if (just(3) || just(7)) buf.trigger('heavy'); // Y / Triangle / RT
      if (just(0) || just(1)) buf.trigger('dodge'); // A / B
      if (just(4) || just(6)) buf.trigger('parry'); // LB / LT
      if (just(5)) buf.trigger('ultimate'); // RB / R1
      if (just(9)) this.pausePressed = true; // Start / Options

      for (let i = 0; i < btns.length; i++) prev[i] = pressed(i);
    }
  }

  public sample(binding: InputBinding, dt: number): FighterInput {
    const empty: FighterInput = {
      moveX: 0,
      moveY: 0,
      camYawDelta: 0,
      camPitchDelta: 0,
      lightPressed: false,
      heavyPressed: false,
      dodgePressed: false,
      guardHeld: false,
      parryPressed: false,
      ultimatePressed: false,
    };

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
      const guardHeld =
        this.heldKeys.has('KeyC') ||
        this.heldKeys.has('KeyH') ||
        (!this.isLocal2P && this.heldKeys.has('KeyL'));
      if (guardHeld && !this.bufKbm.lastGuard) this.bufKbm.trigger('parry');
      this.bufKbm.lastGuard = guardHeld;

      const cYaw = -this.pendMouseX * 0.0032;
      const cPitch = -this.pendMouseY * 0.0024;
      this.pendMouseX = 0;
      this.pendMouseY = 0;

      return {
        moveX: mx,
        moveY: my,
        camYawDelta: cYaw,
        camPitchDelta: cPitch,
        lightPressed: this.bufKbm.light > 0,
        heavyPressed: this.bufKbm.heavy > 0,
        dodgePressed: this.bufKbm.dodge > 0,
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
      if (guardHeld && !this.bufArrows.lastGuard) this.bufArrows.trigger('parry');
      this.bufArrows.lastGuard = guardHeld;
      return {
        moveX: mx,
        moveY: my,
        camYawDelta: 0,
        camPitchDelta: 0,
        lightPressed: this.bufArrows.light > 0,
        heavyPressed: this.bufArrows.heavy > 0,
        dodgePressed: this.bufArrows.dodge > 0,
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
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    const buf = this.bufPad[idx];
    const btns = gp.buttons;
    const pressed = (i: number) => !!(btns[i]?.pressed || (btns[i]?.value ?? 0) > 0.45);
    const guardHeld = pressed(4) || pressed(6);
    if (guardHeld && !buf.lastGuard) buf.trigger('parry');
    buf.lastGuard = guardHeld;

    return {
      moveX: mx,
      moveY: my,
      camYawDelta: -rx * dt * 2.8,
      camPitchDelta: -ry * dt * 1.9,
      lightPressed: buf.light > 0,
      heavyPressed: buf.heavy > 0,
      dodgePressed: buf.dodge > 0,
      guardHeld,
      parryPressed: buf.parry > 0,
      ultimatePressed: buf.ultimate > 0,
    };
  }
}
