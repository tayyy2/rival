import * as THREE from 'three';
import { onWater } from './waterSurface';
import { getUltimateDef } from '../types';
import { ULTIMATE_MOTIONS } from '../combat/ultimates';
import { Fighter } from '../entities/player';
import { CombatEffects } from './effects';
import { ShapeName, createUltimateShapes } from './ultimateShapes';
import { Cast, ULTIMATE_SHOWS } from './ultimateShows';
import {
  InkBody,
  createCrackMaterial,
  createInkMaterial,
  createRingMaterial,
  createRockGeometry,
  createRockMaterial,
  createStreakMaterial,
  createVolumeMaterial,
  vfxTextures,
} from './vfxShaders';

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _m = new THREE.Matrix4();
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
  /** Cracks: seconds until fully open. Rocks: height reached. */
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

/** Main colour, shadows and outline, highlights and glow. */
export type Look = [color: number, dark: number, hot: number];

/** Where a prop stands for one frame. */
export interface Placing {
  yaw?: number;
  pitch?: number;
  roll?: number;
  /** Direction of its +Y axis, with +Z towards `edge` or else the camera. */
  along?: THREE.Vector3;
  edge?: THREE.Vector3;
  /** Flat towards the camera, turned by `roll`. */
  face?: boolean;
  turn?: THREE.Quaternion;
  size?: number | [number, number, number];
  /** 0 = whole, 1 = burnt away. */
  gone?: number;
  glow?: number;
  /** Drawn round with ink unless false. */
  line?: boolean;
}

export interface Bending {
  /** Where the nose is along the path; past 1 it carries on straight. */
  head: number;
  /** Length of the path in metres. */
  length: number;
  girth?: number;
  /** Radius at the start and at the end, turns in radians, phase. */
  coil?: [number, number, number, number];
  up?: THREE.Vector3;
  flap?: number;
  gone?: number;
}

/** A painted prop and its outline. Handed out afresh every frame, so nothing is ever left behind. */
interface Prop {
  mesh: THREE.Mesh;
  line: THREE.Mesh;
  u: Record<string, THREE.IUniform>;
}

const SOLIDS = 46;
const SERPENTS = 10;
const CLONES = 12;

/** What one fighter's ultimate keeps on screen while it runs. */
interface Slot {
  live: boolean;
  clock: number;
  cast: Cast;
  target: THREE.Mesh;
  targetU: Record<string, THREE.IUniform>;
  glow: THREE.Mesh;
  glowU: Record<string, THREE.IUniform>;
}

/**
 * Ultimates and finisher accents built from painted props, light, dust and broken ground. All meshes and materials are made
 * once and reused; `reset` clears whatever is still playing.
 */
export class UltimateVfxSystem {
  public group = new THREE.Group();
  /** Off at the lowest render quality: keeps the readable parts and drops the volumetric extras. */
  public rich = true;
  public readonly effects: CombatEffects;
  private readonly slots: [Slot, Slot];
  private readonly waves: Piece[];
  private readonly cracks: Piece[];
  private readonly shafts: Piece[];
  private readonly blasts: Piece[];
  private readonly shapes: Record<ShapeName, THREE.BufferGeometry>;
  private readonly solids: Prop[];
  private readonly serpents: Prop[];
  private readonly clones: Prop[];
  private solidsUsed = 0;
  private serpentsUsed = 0;
  private clonesUsed = 0;
  public readonly view = new THREE.Quaternion();
  public readonly eye = new THREE.Vector3();
  private readonly shards: Piece[];
  private readonly rockMats: THREE.MeshStandardMaterial[];
  private time = 0;
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(effects: CombatEffects) {
    this.effects = effects;

    const sphere = this.keep(new THREE.SphereGeometry(1, 20, 14));
    const tube = this.keep(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0));
    const crescent = this.keep(crescentGeometry());
    const ground = this.keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI));
    const rocks = [this.keep(createRockGeometry(1, true)), this.keep(createRockGeometry(8, true))];
    this.rockMats = [this.keep(createRockMaterial()), this.keep(createRockMaterial())];

    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, order: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.renderOrder = order;
      return m;
    };
    this.waves = pool(5, this.group, () => mesh(crescent, this.keep(createStreakMaterial()), 5));
    this.cracks = pool(9, this.group, () => mesh(ground, this.keep(createCrackMaterial()), 1));
    this.shafts = pool(3, this.group, () => mesh(tube, this.keep(createVolumeMaterial(true)), 4));
    this.blasts = pool(3, this.group, () => mesh(sphere, this.keep(createVolumeMaterial()), 4));
    this.shards = pool(14, this.group, (i) => {
      const m = mesh(rocks[i % 2], this.rockMats[0], 0);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    });

    this.shapes = createUltimateShapes();
    Object.values(this.shapes).forEach((g) => this.keep(g));
    this.solids = Array.from({ length: SOLIDS }, () => this.createProp('solid'));
    this.serpents = Array.from({ length: SERPENTS }, () => this.createProp('serpent'));
    this.clones = Array.from({ length: CLONES }, () => this.createProp('clone'));

    this.slots = [0, 1].map(() => this.createSlot(ground, mesh)) as [Slot, Slot];
  }

  private keep<T extends { dispose: () => void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private createProp(body: InkBody): Prop {
    const paint = this.keep(createInkMaterial(body, 0));
    const ink = this.keep(createInkMaterial(body, body === 'clone' ? 0.0014 : 0.0019, paint.uniforms));
    const make = (mat: THREE.Material) => {
      const m = body === 'clone' ? new THREE.SkinnedMesh(this.shapes.burst, mat) : new THREE.Mesh(this.shapes.burst, mat);
      m.visible = false;
      m.matrixAutoUpdate = false;
      m.frustumCulled = body === 'solid';
      if (m instanceof THREE.SkinnedMesh) m.bindMode = THREE.DetachedBindMode;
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
    const glowMat = this.keep(createRingMaterial());
    glowMat.uniforms.uCrest.value = 0;
    glowMat.uniforms.uWidth.value = 0.62;
    glowMat.uniforms.uBreakup.value = 0.3;
    targetMat.uniforms.uWidth.value = 0.09;
    targetMat.uniforms.uBreakup.value = 0.4;
    targetMat.uniforms.uFill.value = 0.45;
    const slot: Slot = {
      live: false,
      clock: 0,
      cast: new Cast(this),
      target: mesh(ground, targetMat, 1),
      targetU: targetMat.uniforms,
      glow: mesh(ground, glowMat, 1),
      glowU: glowMat.uniforms,
    };
    slot.glow.position.y = 0.03;
    slot.target.position.y = 0.035;
    for (const m of [slot.target, slot.glow]) {
      m.visible = false;
      this.group.add(m);
    }
    return slot;
  }

  /** Briefly show key meshes for shader pre-warm at boot to prevent runtime lag spikes. */
  public setCompileWarmup(visible: boolean): void {
    for (const list of [this.waves, this.cracks, this.shafts, this.blasts, this.shards]) list[0].mesh.visible = visible;
    for (const list of [this.solids, this.serpents, this.clones]) list[0].mesh.visible = list[0].line.visible = visible;
    this.slots[0].target.visible = visible;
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

  /** Crescent that leaves the blade and races ahead. Roll tilts it, up to upright at 90 degrees. */
  public wave(
    x: number, y: number, z: number, yaw: number, roll: number, from: number, to: number, speed: number, color: number, power: number, life = 0.52
  ): void {
    const p = this.start(this.waves, life, x, y, z);
    p.mesh.rotation.set(0, yaw, roll, 'YXZ');
    p.from.set(from, from, from);
    p.to.set(to, to, to);
    p.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    p.power = power;
    p.u.uColor.value.setHex(color);
    p.u.uSeed.value = Math.random();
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

  public shaft(x: number, z: number, radius: number, height: number, life: number, color: number, power: number): void {
    if (!this.rich) return;
    const p = this.start(this.shafts, life, x, -0.02, z);
    p.from.set(radius * 0.55, height, radius * 0.55);
    p.to.set(radius * 1.25, height, radius * 1.25);
    p.power = power;
    p.u.uColor.value.setHex(color);
    p.u.uGrain.value.set(3, 0.22);
    p.u.uFlow.value = 0.5;
    p.u.uCore.value = 0.35;
  }

  public shard(x: number, z: number, yaw: number, height: number, slot: 0 | 1, color: number): void {
    const p = this.start(this.shards, 1.05, x, 0, z);
    p.mesh.material = this.rockMats[slot];
    this.rockMats[slot].emissive.setHex(color);
    p.mesh.rotation.set(0.16 * Math.sin(yaw * 3), yaw, 0.2 * Math.cos(yaw * 5));
    p.extra = height;
    this.effects.spawnDust(x, z, 2, 2.2);
  }

  private paint(p: Prop, look: Look, gone: number, glow: number): void {
    p.mesh.visible = p.line.visible = true;
    p.u.uColor.value.setHex(look[0]);
    p.u.uDark.value.setHex(look[1]);
    p.u.uHot.value.setHex(look[2]);
    p.u.uGone.value = gone;
    p.u.uGlow.value = glow;
  }

  private stand(p: Prop, m: THREE.Matrix4): void {
    p.mesh.matrix.copy(m);
    p.line.matrix.copy(m);
    p.mesh.matrixWorldNeedsUpdate = p.line.matrixWorldNeedsUpdate = true;
  }

  public solid(shape: ShapeName | THREE.BufferGeometry, look: Look, at: THREE.Vector3, o: Placing = {}): void {
    const { size = 1, gone = 0, glow = 1.15, line = true } = o;
    _b.set(...(typeof size === 'number' ? ([size, size, size] as [number, number, number]) : size));
    if (gone >= 1 || Math.min(Math.abs(_b.x), Math.abs(_b.y), Math.abs(_b.z)) < 0.004 || this.solidsUsed >= SOLIDS) return;
    const p = this.solids[this.solidsUsed++];
    p.mesh.geometry = p.line.geometry = typeof shape === 'string' ? this.shapes[shape] : shape;
    this.paint(p, look, gone, glow);
    p.line.visible = this.rich && line;
    if (o.along) {
      _a.copy(o.edge ?? _c.subVectors(this.eye, at)).cross(o.along).negate().normalize();
      if (_a.lengthSq() > 0.5) {
        _c.crossVectors(_a, o.along).normalize();
        _q.setFromRotationMatrix(_m.makeBasis(_a, o.along, _c));
      } else _q.setFromUnitVectors(UP, o.along);
    } else if (o.turn) {
      _q.copy(o.turn);
    } else if (o.face) {
      _q.copy(this.view).multiply(new THREE.Quaternion().setFromAxisAngle(_a.set(0, 0, 1), o.roll ?? 0));
    } else {
      _q.setFromEuler(_e.set(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ'));
    }
    this.stand(p, _m.compose(at, _q, _b));
  }

  /** A long body bent along a cubic path in world space. */
  public serpent(shape: 'dragon' | 'wyvern' | 'wisp', look: Look, path: THREE.Vector3[], o: Bending): void {
    if ((o.gone ?? 0) >= 1 || this.serpentsUsed >= SERPENTS) return;
    const p = this.serpents[this.serpentsUsed++];
    p.mesh.geometry = p.line.geometry = this.shapes[shape];
    this.paint(p, look, o.gone ?? 0, 1.15);
    path.forEach((v, i) => p.u.uPath.value[i].copy(v));
    p.u.uUp.value.copy(o.up ?? UP);
    p.u.uCoil.value.set(...(o.coil ?? [0, 0, 0, 0]));
    p.u.uBody.value.set(o.head, o.length, o.girth ?? 1);
    p.u.uFlap.value = o.flap ?? 0;
  }

  /** The fighter's own body in its present pose, painted as a shadow and moved by `m`. */
  public clone(skin: THREE.BufferGeometry, skeleton: THREE.Skeleton, look: Look, m: THREE.Matrix4, gone: number): void {
    if (gone >= 1 || this.clonesUsed >= CLONES) return;
    const p = this.clones[this.clonesUsed++];
    for (const mesh of [p.mesh, p.line] as THREE.SkinnedMesh[]) {
      mesh.geometry = skin;
      mesh.skeleton = skeleton;
    }
    this.paint(p, look, gone, 1.15);
    p.line.visible = this.rich;
    this.stand(p, m);
  }

  /** A point moved straight away from the camera, to set something up behind the fight. */
  public behind(at: THREE.Vector3, distance: number): THREE.Vector3 {
    _a.set(0, 0, -1).applyQuaternion(this.view).setY(0).normalize();
    return at.addScaledVector(_a, distance);
  }

  // ---------------------------------------------------------------- Finisher accents

  /** The line a blade drew through its target; lingers while time stands still. */
  public cutLight(at: THREE.Vector3, axis: number, roll: number, color: number, size: number): void {
    const r = 1.7 * size;
    this.wave(at.x - Math.sin(axis) * r * 0.8, at.y, at.z - Math.cos(axis) * r * 0.8, axis, roll, r, r * 1.5, 1.2, color, 0.42, 0.3);
  }

  /** Air driven out behind a thrust. */
  public pierceLight(at: THREE.Vector3, dir: THREE.Vector3, color: number): void {
    const p = this.start(this.blasts, 0.36, at.x + dir.x * 0.9, at.y + dir.y * 0.9, at.z + dir.z * 0.9);
    p.mesh.quaternion.setFromUnitVectors(UP, _a.copy(dir).normalize());
    p.from.set(0.1, 1.3, 0.1);
    p.to.set(0.42, 2.6, 0.42);
    p.vel.copy(dir).multiplyScalar(4);
    p.power = 0.9;
    p.u.uColor.value.setHex(color);
    p.u.uGrain.value.set(1.6, 0.35);
    p.u.uFlow.value = 3;
  }

  public lightShaft(x: number, z: number, color: number, radius: number, life: number): void {
    this.shaft(x, z, radius, 8, life, color, 0.3);
  }

  public breakGround(x: number, z: number, yaw: number, radius: number, color: number, radial: boolean): void {
    this.crack(x, z, yaw, radius, 2.4, color, 0.7, radial, 0.05);
  }

  // ---------------------------------------------------------------- Playback

  public reset(): void {
    for (const list of [this.waves, this.cracks, this.shafts, this.blasts, this.shards]) {
      for (const p of list) p.mesh.visible = false;
    }
    this.clearProps();
    for (const s of this.slots) {
      s.live = false;
      this.hideSlot(s);
    }
  }

  private hideSlot(s: Slot): void {
    s.target.visible = s.glow.visible = false;
  }

  private clearProps(): void {
    for (const p of [...this.solids, ...this.serpents, ...this.clones]) p.mesh.visible = p.line.visible = false;
    this.solidsUsed = this.serpentsUsed = this.clonesUsed = 0;
  }

  public update(fighters: [Fighter, Fighter], camera: THREE.Camera, dt: number): void {
    this.time += dt;
    this.view.copy(camera.quaternion);
    this.eye.copy(camera.position);
    if (this.solidsUsed + this.serpentsUsed + this.clonesUsed > 0) this.clearProps();
    for (let i = 0; i < 2; i++) this.updateSlot(this.slots[i], fighters[i], fighters[1 - i], dt);

    for (const p of this.waves) {
      if (!this.advance(p, dt)) continue;
      const k = p.clock / p.life;
      this.moveAndGrow(p, dt, 1 - (1 - k) * (1 - k));
      p.u.uPower.value = p.power * Math.min(1, p.clock * 40) * (1 - k * k);
      p.u.uErode.value = 0.1 + k * 0.5;
    }
    for (const p of this.shafts) {
      if (!this.advance(p, dt)) continue;
      const k = p.clock / p.life;
      this.moveAndGrow(p, dt, smooth(k));
      p.u.uTime.value = this.time;
      p.u.uPower.value = p.power * smooth(k * 6) * (1 - k) * (1 - k);
    }
    for (const p of this.blasts) {
      if (!this.advance(p, dt)) continue;
      const k = p.clock / p.life;
      this.moveAndGrow(p, dt, 1 - (1 - k) * (1 - k));
      p.u.uTime.value = this.time;
      p.u.uPower.value = p.power * (1 - k);
    }
    for (const p of this.cracks) {
      if (!this.advance(p, dt)) continue;
      const open = Math.min(1, p.clock / p.extra);
      p.u.uGrow.value = 1.2 * (1 - (1 - open) * (1 - open));
      p.u.uHeat.value = p.power * Math.exp(-p.clock * 2.3);
      p.u.uScar.value = 0.85 * smooth((p.life - p.clock) / 0.9);
    }
    let hot = 0;
    for (const p of this.shards) {
      if (!this.advance(p, dt)) continue;
      const rise = smooth(p.clock / 0.13) * (1 - smooth((p.clock - 0.62) / 0.43));
      const wide = 0.3 + p.extra * 0.17;
      p.mesh.scale.set(wide, Math.max(0.02, p.extra * rise), wide);
      p.mesh.position.y = -0.06;
      hot = Math.max(hot, 1 - p.clock / p.life);
    }
    for (const m of this.rockMats) m.emissiveIntensity = hot * hot * 5;
  }

  private advance(p: Piece, dt: number): boolean {
    if (!p.mesh.visible) return false;
    p.clock += dt;
    if (p.clock < p.life) return true;
    p.mesh.visible = false;
    return false;
  }

  private moveAndGrow(p: Piece, dt: number, k: number): void {
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.scale.lerpVectors(p.from, p.to, k);
  }

  private updateSlot(s: Slot, f: Fighter, opp: Fighter, dt: number): void {
    const atk = f.attack?.id === 'ultimate' && !f.dead ? f.attack : null;
    if (atk && (!s.live || f.attackTime < s.clock)) {
      s.live = true;
      s.clock = 0;
      s.cast.begin(f, opp, atk.trailColor);
    }
    const show = ULTIMATE_SHOWS[f.fighterClass];
    if (!s.live) {
      show.prepare?.(s.cast, f);
      return;
    }
    const from = s.clock;
    // What was conjured up fades in its own time once the fighter has moved on
    const t = atk ? f.attackTime : from + dt;
    if (f.dead || s.cast.f !== f || t > show.end) {
      this.hideSlot(s);
      s.live = false;
      return;
    }
    s.clock = t;
    s.cast.t = t;
    for (const [at, run] of show.cues) if (at > from && at <= t) run(s.cast);
    show.draw(s.cast);

    const { windup, activeEnd, multiHit } = getUltimateDef(f.fighterClass);
    const charge = smooth(t / windup);
    const { area } = ULTIMATE_MOTIONS[f.fighterClass];
    const last = multiHit![multiHit!.length - 1];
    s.target.visible = area.kind === 'mark' && t < last + 0.2;
    if (area.kind === 'mark') {
      s.target.position.x = f.ultAimX;
      s.target.position.z = f.ultAimZ;
      s.target.scale.setScalar((area.radius + 0.35) * 2 * (1.5 - smooth(t / (windup * 0.9)) * 0.5));
      s.targetU.uColor.value.setHex(s.cast.tint);
      s.targetU.uOpacity.value = 0.6 * smooth(t / 0.15) * (1 - smooth((t - last) / 0.2));
    }

    // Light the weapon throws on the floor
    s.glow.visible = t < activeEnd + 0.3;
    s.glow.position.x = f.x;
    s.glow.position.z = f.z;
    s.glow.scale.setScalar(5 + charge * 3);
    s.glowU.uColor.value.setHex(s.cast.tint);
    s.glowU.uOpacity.value = 0.2 * charge * (1 - smooth((t - activeEnd) / 0.3));
  }

  public dispose(): void {
    this.slots.forEach((s) => s.cast.dispose());
    this.disposables.forEach((d) => d.dispose());
  }
}
