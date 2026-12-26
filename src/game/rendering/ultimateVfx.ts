import * as THREE from 'three';
import { onWater } from './waterSurface';
import { getUltimateDef } from '../types';
import { ULTIMATE_MOTIONS } from '../combat/ultimates';
import { Fighter } from '../entities/player';
import { CombatEffects } from './effects';
import { ShapeName, createUltimateShapes } from './ultimateShapes';
import { AFTERGLOW, cueGrand, drawForm, drawGrand, openForm } from './grandShow';
import { Spirits } from './spirits';
import { Cast, ULTIMATE_SHOWS } from './ultimateShows';
import { AWAKEN } from '../combat/awaken';
import { createCrackMaterial, createInkMaterial, createRingMaterial, createStreakMaterial, vfxTextures } from './vfxShaders';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

const smooth = (x: number) => THREE.MathUtils.smoothstep(x, 0, 1);

/** One pooled piece of an effect that plays out on its own once started. */
interface Piece {
  mesh: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
  clock: number;
  life: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  vel: THREE.Vector3;
  power: number;
  /** Cracks: seconds until fully open. */
  extra: number;
}

function pool(count: number, group: THREE.Group, make: (i: number) => THREE.Mesh): Piece[] {
  return Array.from({ length: count }, (_, i) => {
    const mesh = make(i);
    mesh.visible = false;
    group.add(mesh);
    return {
      mesh,
      u: (mesh.material as THREE.ShaderMaterial).uniforms ?? {},
      clock: 0,
      life: 0,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      power: 1,
      extra: 0,
    };
  });
}

/** Crescent of torn air: points towards +Z, outer rim at radius 1, three thin sheets deep. */
function crescentGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const streak: number[] = [];
  const index: number[] = [];
  const cols = 28;
  const rows = 5;
  for (let layer = 0; layer < 3; layer++) {
    const start = pos.length / 3;
    for (let c = 0; c <= cols; c++) {
      const s = c / cols;
      const ang = (s - 0.5) * Math.PI * 0.9;
      const ends = Math.sin(Math.PI * s);
      for (let r = 0; r <= rows; r++) {
        const age = r / rows;
        const rad = (1 - layer * 0.035) * (1 - age * 0.62 * (0.35 + 0.65 * ends));
        pos.push(Math.sin(ang) * rad, (layer - 1) * 0.03 * (1 + age * 2), Math.cos(ang) * rad);
        streak.push(age, s * 1.7 + layer * 0.37, ends * (layer === 1 ? 1 : 0.55));
      }
    }
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const i = start + c * (rows + 1) + r;
        index.push(i, i + 1, i + rows + 1, i + 1, i + rows + 2, i + rows + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aStreak', new THREE.Float32BufferAttribute(streak, 3));
  geo.setIndex(index);
  return geo;
}

/** Line a blade leaves in the air, whoever holds it. */
const AIR_CUT = 0xd6dee6;

/** Main colour, shadows and outline, highlights. */
export type Look = [color: number, dark: number, hot: number];

/** Where a prop stands for one frame. */
export interface Placing {
  yaw?: number;
  roll?: number;
  /** Flat towards the camera, turned by `roll`. */
  face?: boolean;
  size?: number | [number, number, number];
  /** 0 = whole, 1 = worn away. */
  gone?: number;
  glow?: number;
  /** Drawn round with ink unless false. */
  line?: boolean;
}

/** A painted shape and its outline. Handed out afresh every frame, so nothing is ever left behind. */
interface Prop {
  mesh: THREE.Mesh;
  line: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
}

const SOLIDS = 12;

/** What one fighter's ultimate keeps on screen while it runs. */
interface Slot {
  live: boolean;
  clock: number;
  cast: Cast;
  target: THREE.Mesh;
  targetU: Record<string, THREE.IUniform>;
}

/**
 * Ultimates and finisher accents built from cut lines, dust and broken ground. All meshes and materials are made
 * once and reused; `reset` clears whatever is still playing.
 */
export class UltimateVfxSystem {
  public group = new THREE.Group();
  /** Off at the lowest render quality: drops the outlines. */
  public rich = true;
  public readonly effects: CombatEffects;
  /** Giant weapons, auras and seals made of light. */
  public readonly spirits = new Spirits();
  private time = 0;
  /** Opening of a form, counted down to the moment it breaks out. */
  private readonly opening: [number, number] = [0, 0];
  private readonly slots: [Slot, Slot];
  private readonly waves: Piece[];
  private readonly cracks: Piece[];
  private readonly shapes: Record<ShapeName, THREE.BufferGeometry>;
  private readonly solids: Prop[];
  private solidsUsed = 0;
  private readonly view = new THREE.Quaternion();
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(effects: CombatEffects) {
    this.effects = effects;
    this.group.add(this.spirits.group);

    const crescent = this.keep(crescentGeometry());
    const ground = this.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI));
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, order: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = order;
      return m;
    };
    this.waves = pool(9, this.group, () => mesh(crescent, this.keep(createStreakMaterial()), 5));
    this.cracks = pool(9, this.group, () => mesh(ground, this.keep(createCrackMaterial()), 1));
    this.shapes = createUltimateShapes();
    Object.values(this.shapes).forEach((g) => this.keep(g));
    this.solids = Array.from({ length: SOLIDS }, () => this.createProp());

    this.slots = [0, 1].map(() => this.createSlot(ground, mesh)) as [Slot, Slot];
  }

  private keep<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private createProp(): Prop {
    const paint = this.keep(createInkMaterial(0));
    const ink = this.keep(createInkMaterial(0.0019, paint.uniforms));
    const make = (mat: THREE.Material) => {
      const m = new THREE.Mesh(this.shapes.slash, mat);
      m.visible = false;
      m.matrixAutoUpdate = false;
      this.group.add(m);
      return m;
    };
    return { mesh: make(paint), line: make(ink), u: paint.uniforms };
  }

  private createSlot(
    ground: THREE.BufferGeometry,
    mesh: (geo: THREE.BufferGeometry, mat: THREE.Material, order: number) => THREE.Mesh
  ): Slot {
    const targetMat = this.keep(createRingMaterial());
    targetMat.uniforms.uWidth.value = 0.09;
    targetMat.uniforms.uBreakup.value = 0.4;
    targetMat.uniforms.uFill.value = 0.45;
    const slot: Slot = {
      live: false,
      clock: 0,
      cast: new Cast(this),
      target: mesh(ground, targetMat, 1),
      targetU: targetMat.uniforms,
    };
    slot.target.position.y = 0.035;
    slot.target.visible = false;
    this.group.add(slot.target);
    return slot;
  }

  /** Briefly show key meshes for shader pre-warm at boot to prevent runtime lag spikes. */
  public setCompileWarmup(visible: boolean): void {
    for (const list of [this.waves, this.cracks]) list[0].mesh.visible = visible;
    this.solids[0].mesh.visible = this.solids[0].line.visible = visible;
    this.slots[0].target.visible = visible;
    this.spirits.setCompileWarmup(visible);
  }

  /** The fighter calls up its form. */
  public awaken(f: Fighter): void {
    this.opening[f.id] = AWAKEN.burst;
  }

  /** How far an ultimate lights up the body of the one who performs it, 0..1. */
  public glow(f: Fighter): number {
    const s = this.slots[f.id];
    if (!s.live || s.cast.f !== f) return 0;
    const blows = getUltimateDef(f.fighterClass).multiHit!;
    const last = blows[blows.length - 1];
    return 0.85 * smooth(s.clock / 0.2) * (1 - smooth((s.clock - last) / 0.6));
  }

  // ---------------------------------------------------------------- Building blocks

  private start(list: Piece[], life: number, x: number, y: number, z: number): Piece {
    let p = list[0];
    for (const c of list) {
      if (!c.mesh.visible) {
        p = c;
        break;
      }
      if (c.life - c.clock < p.life - p.clock) p = c;
    }
    p.clock = 0;
    p.life = life;
    p.vel.set(0, 0, 0);
    p.mesh.position.set(x, y, z);
    p.mesh.visible = true;
    return p;
  }

  /** Radial: centre and radius. Line: starts at (x, z) and runs along yaw. */
  public crack(
    x: number, z: number, yaw: number, size: number, width: number, color: number, heat: number, radial: boolean, open: number
  ): void {
    if (onWater()) {
      // The sea does not crack: it is thrown up instead, along the line or all round
      const n = radial ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const d = radial ? 0 : size * (0.2 + i * 0.28);
        this.effects.spawnSplash(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, 10, 4.5 - i * 0.7, 0.5);
      }
      return;
    }
    const p = this.start(this.cracks, 2.6, x, 0.022, z);
    p.mesh.rotation.y = yaw;
    if (radial) {
      p.mesh.scale.set(size * 2, 1, size * 2);
    } else {
      p.mesh.position.x += Math.sin(yaw) * size * 0.5;
      p.mesh.position.z += Math.cos(yaw) * size * 0.5;
      p.mesh.scale.set(width, 1, size);
    }
    p.power = heat;
    p.extra = open;
    p.u.tCrack.value = radial ? vfxTextures().crackRadial : vfxTextures().crackLine;
    p.u.uRadial.value = radial ? 1 : 0;
    p.u.uColor.value.setHex(color);
  }

  public solid(shape: ShapeName, look: Look, at: THREE.Vector3, o: Placing = {}): void {
    const { size = 1, gone = 0, glow = 1.15, line = true } = o;
    _b.set(...(typeof size === 'number' ? ([size, size, size] as [number, number, number]) : size));
    if (gone >= 1 || Math.min(Math.abs(_b.x), Math.abs(_b.y), Math.abs(_b.z)) < 0.004 || this.solidsUsed >= SOLIDS) return;
    const p = this.solids[this.solidsUsed++];
    p.mesh.geometry = p.line.geometry = this.shapes[shape];
    p.mesh.visible = true;
    p.line.visible = this.rich && line;
    p.u.uColor.value.setHex(look[0]);
    p.u.uDark.value.setHex(look[1]);
    p.u.uHot.value.setHex(look[2]);
    p.u.uGone.value = gone;
    p.u.uGlow.value = glow;
    if (o.face) {
      _q.copy(this.view).multiply(new THREE.Quaternion().setFromAxisAngle(_a.set(0, 0, 1), o.roll ?? 0));
    } else {
      _q.setFromEuler(_e.set(0, o.yaw ?? 0, o.roll ?? 0, 'YXZ'));
    }
    p.mesh.matrix.compose(at, _q, _b);
    p.line.matrix.copy(p.mesh.matrix);
    p.mesh.matrixWorldNeedsUpdate = p.line.matrixWorldNeedsUpdate = true;
  }

  /** The line a blade drew through its target; lingers while time stands still. */
  public cutLight(at: THREE.Vector3, axis: number, roll: number, size: number): void {
    const r = 1.7 * size;
    const p = this.start(this.waves, 0.3, at.x - Math.sin(axis) * r * 0.8, at.y, at.z - Math.cos(axis) * r * 0.8);
    p.mesh.rotation.set(0, axis, roll, 'YXZ');
    p.from.setScalar(r);
    p.to.setScalar(r * 1.5);
    p.vel.set(Math.sin(axis) * 1.2, 0, Math.cos(axis) * 1.2);
    p.power = 0.42;
    p.u.uVivid.value = 0;
    p.u.uColor.value.setHex(AIR_CUT);
    p.u.uSeed.value = Math.random();
  }

  /** A crescent as wide as the stage that keeps flying after the blow. */
  public bigCut(at: THREE.Vector3, axis: number, roll: number, size: number, color: number): void {
    const r = 1.7 * size;
    const p = this.start(this.waves, 0.42, at.x - Math.sin(axis) * r * 0.9, at.y, at.z - Math.cos(axis) * r * 0.9);
    p.mesh.rotation.set(0, axis, roll, 'YXZ');
    p.from.setScalar(r * 0.8);
    p.to.setScalar(r * 1.7);
    p.vel.set(Math.sin(axis) * 5, 0, Math.cos(axis) * 5);
    p.power = 0.95;
    // A deeper colour, or it would turn white in front of the sky
    const { r: red, g, b } = p.u.uColor.value.setHex(color) as THREE.Color;
    p.u.uColor.value.setRGB(red ** 1.4, g ** 1.4, b ** 1.4);
    p.u.uVivid.value = 1;
    p.u.uSeed.value = Math.random();
  }

  // ---------------------------------------------------------------- Playback

  public reset(): void {
    for (const list of [this.waves, this.cracks]) {
      for (const p of list) p.mesh.visible = false;
    }
    this.clearProps();
    this.spirits.clear(0);
    this.opening.fill(0);
    for (const s of this.slots) {
      s.live = false;
      s.target.visible = false;
    }
  }

  private clearProps(): void {
    for (const p of this.solids) p.mesh.visible = p.line.visible = false;
    this.solidsUsed = 0;
  }

  public update(fighters: [Fighter, Fighter], camera: THREE.Camera, dt: number): void {
    this.view.copy(camera.quaternion);
    if (this.solidsUsed > 0) this.clearProps();
    this.time += dt;
    this.spirits.clear(dt, camera);
    for (const f of fighters) {
      const left = this.opening[f.id];
      if (left > 0 && (this.opening[f.id] = Math.max(0, left - dt)) === 0 && f.formRise > 0) openForm(this, f);
      drawForm(this, f, this.time, dt);
    }
    for (let i = 0; i < 2; i++) this.updateSlot(this.slots[i], fighters[i], dt);

    for (const p of this.waves) {
      if (!this.advance(p, dt)) continue;
      const k = p.clock / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.lerpVectors(p.from, p.to, 1 - (1 - k) * (1 - k));
      p.u.uPower.value = p.power * Math.min(1, p.clock * 40) * (1 - k * k);
      p.u.uErode.value = 0.1 + k * 0.5;
    }
    for (const p of this.cracks) {
      if (!this.advance(p, dt)) continue;
      const open = Math.min(1, p.clock / p.extra);
      p.u.uGrow.value = 1.2 * (1 - (1 - open) * (1 - open));
      p.u.uHeat.value = p.power * Math.exp(-p.clock * 2.3);
      p.u.uScar.value = 0.85 * smooth((p.life - p.clock) / 0.9);
    }
  }

  private advance(p: Piece, dt: number): boolean {
    if (!p.mesh.visible) return false;
    p.clock += dt;
    if (p.clock < p.life) return true;
    p.mesh.visible = false;
    return false;
  }

  private updateSlot(s: Slot, f: Fighter, dt: number): void {
    const atk = f.attack?.id === 'ultimate' && !f.dead ? f.attack : null;
    const show = ULTIMATE_SHOWS[f.fighterClass];
    if (atk && (!s.live || f.attackTime < s.clock)) {
      s.live = true;
      s.clock = 0;
      s.cast.begin(f, atk.trailColor);
    }
    if (!s.live) return;
    const { windup, multiHit } = getUltimateDef(f.fighterClass);
    const blows = multiHit!;
    const from = s.clock;
    // Lines and dust fade in their own time once the fighter has moved on
    const t = atk ? f.attackTime : from + dt;
    if (f.dead || s.cast.f !== f || t > Math.max(show.end, blows[blows.length - 1] + AFTERGLOW)) {
      s.target.visible = false;
      s.live = false;
      return;
    }
    s.clock = t;
    s.cast.t = t;
    for (const [at, run] of show.cues) if (at > from && at <= t) run(s.cast);
    show.draw?.(s.cast);
    cueGrand(s.cast, from, t);
    drawGrand(s.cast);

    const { area } = ULTIMATE_MOTIONS[f.fighterClass];
    const last = blows[blows.length - 1];
    s.target.visible = area.kind === 'mark' && t < last + 0.2;
    if (area.kind === 'mark') {
      s.target.position.x = f.ultAimX;
      s.target.position.z = f.ultAimZ;
      s.target.scale.setScalar((area.radius + 0.35) * 2 * (1.5 - smooth(t / (windup * 0.9)) * 0.5));
      s.targetU.uColor.value.setHex(s.cast.tint);
      s.targetU.uOpacity.value = 0.35 * smooth(t / 0.15) * (1 - smooth((t - last) / 0.2));
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.spirits.dispose();
  }
}
