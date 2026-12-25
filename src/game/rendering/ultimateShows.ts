import * as THREE from 'three';
import { FighterClass, God, getUltimateDef } from '../types';
import { Fighter } from '../entities/player';
import { BONE } from '../physics/ragdoll';
import type { Look, UltimateVfxSystem } from './ultimateVfx';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const ramp = THREE.MathUtils.smoothstep;
/** 0 to 1 between a and b, 1 until c, back to 0 at d. */
const span = (t: number, a: number, b: number, c: number, d: number) => ramp(t, a, b) * (1 - ramp(t, c, d));
/** Straight 0..1 between two moments. */
const run = (t: number, a: number, b: number) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
/** Falls faster and faster and arrives at b. */
const drop = (t: number, a: number, b: number) => run(t, a, b) ** 2;
/** Shoots past its size and settles. */
const pop = (t: number, a: number, b: number) => {
  const k = run(t, a, b);
  return k * (1 + 0.9 * Math.sin(k * Math.PI) * (1 - k));
};
/** Repeatable scatter, 0..1. */
const dice = (i: number, salt = 0) => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** One ultimate being performed: who, where, and since when. */
export class Cast {
  public t = 0;
  public tint = 0xffffff;
  public f!: Fighter;
  public opp!: Fighter;
  public readonly v: UltimateVfxSystem;
  private startX = 0;
  private startZ = 0;
  private sin = 0;
  private cos = 1;
  private body: { rig: Fighter['rig']; skin: THREE.BufferGeometry; skeleton: THREE.Skeleton; arms: THREE.Mesh[] } | null = null;

  constructor(v: UltimateVfxSystem) {
    this.v = v;
  }

  public begin(f: Fighter, opp: Fighter, tint: number): void {
    this.f = f;
    this.opp = opp;
    this.tint = tint;
    this.startX = f.x;
    this.startZ = f.z;
    this.sin = Math.sin(f.ultYaw);
    this.cos = Math.cos(f.ultYaw);
  }

  public get yaw(): number {
    return this.f.ultYaw;
  }

  /** Straight ahead, tilted up or down. */
  public ahead(y = 0): THREE.Vector3 {
    return V(this.sin, y, this.cos).normalize();
  }

  private from(x: number, z: number, side: number, y: number, fwd: number): THREE.Vector3 {
    return V(x + this.sin * fwd - this.cos * side, y, z + this.cos * fwd + this.sin * side);
  }

  /** Around the marked spot; `side` is the fighter's right. */
  public mark(side = 0, y = 0, fwd = 0): THREE.Vector3 {
    return this.from(this.f.ultAimX, this.f.ultAimZ, side, y, fwd);
  }

  /** Around the fighter as it moves. */
  public own(side = 0, y = 0, fwd = 0): THREE.Vector3 {
    return this.from(this.f.x, this.f.z, side, this.f.y + y, fwd);
  }

  /** Around the place it set out from. */
  public start(side = 0, y = 0, fwd = 0): THREE.Vector3 {
    return this.from(this.startX, this.startZ, side, y, fwd);
  }

  /** `yaw` turned part of the way towards the camera, for what would be a mere line from the side. */
  public shown(yaw: number, part: number): number {
    const p = this.mark();
    const turn = Math.atan2(this.v.eye.x - p.x, this.v.eye.z - p.z) - yaw;
    return yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * part;
  }

  public get weapon(): { base: THREE.Vector3; tip: THREE.Vector3; along: THREE.Vector3; edge: THREE.Vector3 } {
    const { weaponBaseWorld: base, weaponTipWorld: tip } = this.f.rig;
    return { base, tip, along: V().subVectors(tip, base).normalize(), edge: this.f.ragdoll.weaponEdge };
  }

  /** Joins the fighter's clothes and limbs into one skin, so that a shadow copy costs a single draw. */
  public copyBody(f: Fighter): void {
    const { rig } = f;
    if (this.body?.rig === rig) return;
    this.dispose();
    const skins: THREE.SkinnedMesh[] = [];
    rig.group.traverse((o) => {
      if (!(o instanceof THREE.SkinnedMesh)) return;
      const { transparent, alphaTest } = o.material as THREE.Material;
      if (!transparent && alphaTest === 0 && (skins.length === 0 || o.skeleton.bones[0] === skins[0].skeleton.bones[0])) skins.push(o);
    });
    if (skins.length === 0) return;
    const { skeleton } = skins[0];
    const total = skins.reduce((n, { geometry: g }) => n + g.attributes.position.count, 0);
    const position = new Float32Array(total * 3);
    const normal = new Float32Array(total * 3);
    const skinIndex = new Uint16Array(total * 4);
    const skinWeight = new Float32Array(total * 4);
    const index: number[] = [];
    const p = V();
    const q = new THREE.Vector4();
    const turn = new THREE.Matrix3();
    let base = 0;
    for (const { geometry: g, bindMatrix, skeleton: own } of skins) {
      const { position: pos, normal: nor, skinIndex: at, skinWeight: by } = g.attributes as Record<string, THREE.BufferAttribute>;
      const bone = own.bones.map((b) => Math.max(0, skeleton.bones.indexOf(b)));
      turn.getNormalMatrix(bindMatrix);
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(bindMatrix).toArray(position, (base + i) * 3);
        p.fromBufferAttribute(nor, i).applyMatrix3(turn).normalize().toArray(normal, (base + i) * 3);
        q.fromBufferAttribute(at, i).set(bone[q.x], bone[q.y], bone[q.z], bone[q.w]).toArray(skinIndex, (base + i) * 4);
        q.fromBufferAttribute(by, i).toArray(skinWeight, (base + i) * 4);
      }
      const count = g.index?.count ?? pos.count;
      for (let i = 0; i < count; i++) index.push(base + (g.index?.getX(i) ?? i));
      base += pos.count;
    }
    const skin = new THREE.BufferGeometry().setIndex(index);
    skin.setAttribute('position', new THREE.BufferAttribute(position, 3));
    skin.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    skin.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    skin.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
    const arms: THREE.Mesh[] = [];
    rig.weaponGroup.traverse((o) => {
      if (o instanceof THREE.Mesh) arms.push(o);
    });
    this.body = { rig, skin, skeleton, arms };
    // Drawn once out of sight, or the driver would build its shader in the middle of a fight
    this.f = f;
    this.shadow(SHADE, V(f.x, -60, f.z), f.yaw, 0);
  }

  public dispose(): void {
    this.body?.skin.dispose();
    this.body = null;
  }

  /** The fighter's shadow at a point, turned to `yaw`. */
  public shadow(look: Look, at: THREE.Vector3, yaw: number, gone: number): void {
    const { f, v, body } = this;
    if (!body || gone >= 1) return;
    const m = new THREE.Matrix4()
      .makeTranslation(at)
      .multiply(new THREE.Matrix4().makeRotationY(yaw - f.yaw))
      .multiply(new THREE.Matrix4().makeTranslation(-f.x, -f.y, -f.z));
    v.clone(body.skin, body.skeleton, look, m, gone);
    const p = V();
    const q = new THREE.Quaternion();
    const s = V();
    for (const arm of body.arms) {
      new THREE.Matrix4().multiplyMatrices(m, arm.matrixWorld).decompose(p, q, s);
      v.solid(arm.geometry, look, p, { turn: q, size: s.toArray(), gone });
    }
  }

  /** Dust, stones and a ring of thrown-up ink where something heavy comes down. */
  public slam(at: THREE.Vector3, size: number): void {
    const fx = this.v.effects;
    fx.spawnDustRing(at.x, at.z, 9 + size * 4, 3.4 + size * 1.8, 0.6, 1);
    fx.spawnDebris(at.x, at.z, 6 + size * 5, 5 + size, 0.07 + size * 0.015);
    this.v.crack(at.x, at.z, this.yaw + 1, 1.8 + size * 1.3, 0, this.tint, 1, true, 0.14);
  }

  /** The splash itself, drawn while it lasts. */
  public splash(look: Look, at: THREE.Vector3, when: number, size: number, tall = 1, shape: 'crown' | 'surf' = 'crown'): void {
    const k = run(this.t, when, when + 0.34);
    if (k <= 0 || k >= 1) return;
    const r = size * (0.35 + 0.65 * (1 - (1 - k) ** 3));
    this.v.solid(shape, look, at, { size: [r, size * tall * (1 - k) * 0.8 + 0.02, r], gone: ramp(k, 0.45, 1) });
  }

  /** Impact star, gone almost before it is seen. */
  public flash(look: Look, at: THREE.Vector3, when: number, size: number, roll = 0): void {
    const k = run(this.t, when - 0.01, when + 0.13);
    if (k <= 0 || k >= 1) return;
    this.v.solid('burst', look, at, { face: true, roll, size: size * (0.6 + 0.5 * k), gone: ramp(k, 0.35, 1), glow: 1.25 });
  }

  /** A cut through the air: opens in an instant and thins away. */
  public cut(look: Look, at: THREE.Vector3, when: number, hold: number, length: number, o: { yaw?: number; roll?: number; face?: boolean; wide?: number }): void {
    const grow = run(this.t, when - 0.03, when + 0.03);
    const thin = 1 - run(this.t, when + hold * 0.3, when + hold);
    if (grow <= 0 || thin <= 0) return;
    const w = (o.wide ?? 3) * thin;
    this.v.solid('slash', look, at, { ...o, size: [length * grow, w, w], glow: 1.25, line: w > 1.4 });
  }
}

export interface Show {
  /** Seconds after which nothing of it is left. */
  end: number;
  /** Slow work that has to be done before it is ever performed. */
  prepare?: (c: Cast, f: Fighter) => void;
  /** Things set off once. */
  cues: [at: number, run: (c: Cast) => void][];
  /** Everything placed anew each frame from the time alone. */
  draw: (c: Cast) => void;
}

const hits = (cls: FighterClass) => getUltimateDef(cls).multiHit!;

// ---------------------------------------------------------------- Ronin: one cut, and the moon falls apart
const MOON: Look = [0xecb95f, 0x3b2350, 0xfff0b4];
const STEEL: Look = [0x2fcfc4, 0x07303c, 0xc4fff2];

function ronin(): Show {
  const [draw, open] = hits('ronin');
  const roll = -0.42;
  return {
    end: 1.75,
    cues: [
      [0.04, (c) => c.v.effects.spawnPetals(c.start().x, 1.6, c.start().z, 26, 0xf2b8c0, 4, 2.4)],
      [draw, (c) => {
        const { v } = c;
        const from = c.start(0, 0, 0.6);
        v.effects.spawnDustRing(from.x, from.z, 12, 5, 0.5, 0.8);
        const at = c.mark(0, 0, -3);
        v.crack(at.x, at.z, c.yaw, 6, 0.8, c.tint, 0.5, false, 0.08);
      }],
      [open, (c) => {
        const at = c.mark(0, 1.2);
        c.v.effects.spawnPetals(at.x, at.y, at.z, 60, 0xf2b8c0, 9, 2.4);
        c.v.effects.spawnDustRing(at.x, at.z, 16, 7, 0.6, 0.9);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const mid = c.mark().lerp(c.start(), 0.5);
      const up = ramp(t, 0.02, 0.36);
      const apart = Math.max(0, t - open);
      const slide = apart * 2.6;
      for (const half of [1, -1]) {
        const at = V(half * slide * Math.cos(roll), half * slide * Math.sin(roll) + half * apart * 1.1, 0).applyQuaternion(v.view);
        at.add(v.behind(mid.clone().setY(1.6 + 1.5 * up), 5));
        v.solid(half > 0 ? 'moonTop' : 'moonLow', MOON, at, { face: true, roll, size: 2.7 * up + 0.01, gone: ramp(t, open + 0.4, open + 0.8) });
      }
      c.cut(STEEL, c.mark(0, 1.15, -1.2), draw, open - draw, 9.5, { yaw: c.yaw - Math.PI / 2, wide: 6 });
      c.cut(STEEL, v.behind(mid.clone().setY(3.1), 4.8), draw + 0.02, open - draw + 0.05, 8, { face: true, roll, wide: 4 });
      for (let i = 0; i < 5; i++) {
        c.cut(STEEL, c.mark(0, 1.2, (i - 2) * 0.25), open + i * 0.014, 0.3, 4.6 - (i % 2), { face: true, roll: roll + i * 0.66, wide: 3.6 });
      }
      c.flash(STEEL, c.mark(0, 1.25), open, 1.7, 0.3);
    },
  };
}

// ---------------------------------------------------------------- Warden: a wall of shields, then the sun comes down
const SUN: Look = [0xf0a024, 0x541e06, 0xfff0a8];
const BRONZE: Look = [0xc9771e, 0x3c1406, 0xffd667];

function warden(): Show {
  const beats = hits('warden');
  const last = beats[3];
  const fan = [-0.95, 0.95, -1.7, 1.7, -2.4, 2.4];
  return {
    end: 1.85,
    cues: [
      [0.06, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 12, 4, 0.6, 0.8)],
      ...beats.slice(0, 3).map((at): Show['cues'][0] => [at, (c) => {
        const p = c.mark();
        c.v.effects.spawnDust(p.x, p.z, 5, 2.6);
        c.v.effects.spawnSpray(V(p.x, 0.1, p.z), UP, 12, 0xffc847, 7, 0.5);
      }]),
      [last, (c) => {
        const p = c.mark();
        c.slam(p, 2.2);
        c.v.shaft(p.x, p.z, 1.5, 10, 0.5, c.tint, 0.4);
        c.v.effects.spawnEmbers(p.x, 0.3, p.z, 30, 0xffc847, 2.8, 1.5);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const off = ramp(t, 1.2, 1.5);
      for (let i = -2; i <= 2; i++) {
        const far = Math.abs(i);
        const size = pop(t, 0.1 + far * 0.05, 0.26 + far * 0.05);
        v.solid('shield', BRONZE, c.own(i * 0.9, 0.84 + far * 0.03 - (1 - size) * 0.8, 1.95 - far * 0.2), { yaw: c.shown(c.yaw + i * 0.2, 0.34), size: size * 0.84, gone: off });
        if (far < 2) {
          const high = pop(t, 0.24 + far * 0.05, 0.4 + far * 0.05);
          v.solid('shield', BRONZE, c.own(i * 0.9, 2.1 - (1 - high) * 0.6, 1.7 - far * 0.15), { yaw: c.shown(c.yaw + i * 0.2, 0.34), pitch: -0.3, size: high * 0.74, gone: off });
        }
      }
      fan.forEach((side, i) => {
        const land = beats[i >> 1];
        const from = c.own(side, 3 - Math.abs(side) * 0.2, 0.3);
        const to = c.mark(side * 0.36, 0, (i % 2 ? 0.45 : -0.45));
        const dir = to.clone().sub(from).normalize();
        const k = drop(t, land - 0.13, land + (i % 2) * 0.02);
        v.solid('sunSpear', SUN, from.lerp(to.addScaledVector(dir, 0.3), k), { along: dir, size: pop(t, 0.14 + i * 0.03, 0.32 + i * 0.03) * 0.95, gone: ramp(t, last + 0.1, last + 0.35) });
      });
      const fall = drop(t, last - 0.16, last);
      v.solid('sunSpear', SUN, c.mark(0, 7.4 * (1 - fall) - 0.55 * fall), { along: DOWN, size: pop(t, 0.34, 0.6) * 2.5, gone: ramp(t, last + 0.3, last + 0.7) });
      c.splash(SUN, c.mark(), last, 3);
      c.flash(SUN, c.mark(0, 1.1), last, 2.2);
    },
  };
}

// ---------------------------------------------------------------- Breaker: a hammer the size of a house, mountains from below
const ROCK: Look = [0x9a8872, 0x2c211b, 0xffa04a];
const MAGMA: Look = [0x86503a, 0x24100e, 0xff8a22];
const FIRE: Look = [0xff5f12, 0x561005, 0xffc545];

function breaker(): Show {
  const [slam, peak] = hits('breaker');
  /** [ahead, side, height] of the rocks driven up, nearest first. */
  const rocks: [number, number, number][] = [
    [2.2, -1, 1], [2.3, 1, 1.1], [3.2, -1.3, 1.6], [3.3, 1.3, 1.5], [4.2, -1.1, 2.1], [4.3, 1.2, 2.2], [5.2, 0, 3.4], [5.9, -1, 2.7], [6, 1, 2.8],
  ];
  return {
    end: 1.8,
    cues: [
      [0.24, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 14, 5)],
      [slam, (c) => {
        const at = c.own(0, 0, 1.9);
        c.slam(at, 2.4);
        c.v.crack(c.f.x + c.ahead().x, c.f.z + c.ahead().z, c.yaw, 7, 3, c.tint, 1, false, 0.24);
        c.v.effects.spawnSmoke(at.x, 0.3, at.z, 8, 0x8d8071, 1.4, 3.2, 3, 1.1);
      }],
      ...rocks.map(([fwd, side, height], i): Show['cues'][0] => [fwd < 4 ? slam + (fwd - 2) * 0.06 : peak - 0.05 + (fwd - 5) * 0.03, (c) => {
        const at = c.own(side, 0, fwd);
        c.v.shard(at.x, at.z, c.yaw + side * 0.5 + i, height, c.f.id, c.tint);
      }]),
      [peak, (c) => {
        const at = c.own(0, 0, 5.2);
        c.slam(at, 2.2);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 36, 0xff8a3c, 3, 1.6);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const { tip, along, edge } = c.weapon;
      v.solid('hammer', MAGMA, tip.clone().addScaledVector(along, -0.1), { along, edge, size: pop(t, 0.12, 0.5) * 1.1, gone: ramp(t, slam + 0.12, slam + 0.36), glow: 1.25 });
      for (let i = 0; i < 7; i++) {
        // Paving stones that lose their weight as the hammer goes up
        const a = i * 0.9 + 0.4;
        const lift = ramp(t, 0.1 + i * 0.03, slam - 0.1) * (1 - drop(t, slam - 0.06, slam + 0.05));
        v.solid('stone', ROCK, c.start(Math.cos(a) * (1.2 + dice(i)), lift * (1.2 + dice(i, 1) * 1.8) - 0.3, Math.sin(a) * 1.4), { yaw: a + t * 2, pitch: a * 3, size: 0.24 + dice(i, 2) * 0.16, gone: ramp(t, slam, slam + 0.2) });
      }
      c.splash(FIRE, c.own(0, 0, 1.9), slam, 2.7, 1.2);
      c.splash(FIRE, c.own(0, 0, 5.2), peak, 2.6, 1.5);
      c.flash(FIRE, c.own(0, 0.7, 2), slam, 1.9);
      c.flash(FIRE, c.own(0, 1.3, 4.9), peak, 2, 0.4);
    },
  };
}

// ---------------------------------------------------------------- Vanguard: a crimson blade six metres long, across and then down
const CRIMSON: Look = [0xd8182a, 0x24040c, 0xffa184];

function vanguard(): Show {
  const [sweep, fall] = hits('vanguard');
  return {
    end: 1.7,
    cues: [
      [sweep, (c) => {
        for (const side of [-3, 0, 3]) {
          const at = c.own(side, 0, 4.4 - Math.abs(side) * 0.5);
          c.v.effects.spawnDust(at.x, at.z, 5, 3);
        }
      }],
      [fall, (c) => {
        const at = c.own(0, 0, 3.6);
        c.slam(at, 2);
        const base = c.own(0, 0, 0.8);
        c.v.crack(base.x, base.z, c.yaw, 7.4, 2.6, c.tint, 1, false, 0.12);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 34, 0xff4a3c, 3, 1.6);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const { base, along, edge } = c.weapon;
      v.solid('odachi', CRIMSON, base.clone().addScaledVector(along, 0.1), { along, edge, size: [1.15, pop(t, 0.14, 0.46) * 1.02, 1.15], gone: ramp(t, fall + 0.14, fall + 0.42), glow: 1.25 });
      const across = run(t, sweep - 0.02, sweep + 0.24);
      if (across > 0 && across < 1) v.solid('crescent', CRIMSON, c.own(0, 0.95, 0.3), { yaw: c.yaw, roll: 0.05, size: [5.4, 3, 5.4], gone: ramp(across, 0.35, 1) });
      const down = run(t, fall - 0.015, fall + 0.28);
      if (down > 0 && down < 1) v.solid('crescent', CRIMSON, c.own(0, 0.6, 0.6 + down * 0.8), { yaw: c.yaw, roll: Math.PI / 2, size: [5, 3, 5], gone: ramp(down, 0.35, 1) });
      c.flash(CRIMSON, c.own(0, 1.1, 3.4), sweep, 1.5);
      c.splash(CRIMSON, c.own(0, 0, 4), fall, 2.7, 1.3);
      c.flash(CRIMSON, c.own(0, 0.9, 4), fall, 2.1, 0.5);
    },
  };
}

// ---------------------------------------------------------------- Shinobi: gone, then everywhere
const SHADE: Look = [0x5130b8, 0x0d0620, 0xb596ff];
const VIOLET: Look = [0x7c4dff, 0x140a30, 0xd9bcff];

function shinobi(): Show {
  const beats = hits('shinobi');
  const last = beats[3];
  /** Six shadows, two to a blow: [bearing seen from the camera, height they leap from]. */
  const ring: [number, number][] = [[0.15, 0], [2.7, 0], [0.95, 1.5], [3.5, 0], [2.1, 1.3], [-0.35, 0]];
  return {
    end: 1.6,
    prepare: (c, f) => c.copyBody(f),
    cues: [
      [0.2, (c) => {
        c.v.effects.spawnSmoke(c.f.x, 0.8, c.f.z, 18, 0x1d1829, 1.7, 0.9, 2.6, 0.9);
        c.v.effects.spawnSmoke(c.mark().x, 0.3, c.mark().z, 14, 0x2a2140, 4, 0.5, 2.4, 1);
      }],
      ...beats.slice(0, 3).map((at): Show['cues'][0] => [at, (c) => c.v.effects.spawnSpray(c.mark(0, 1.1), UP, 14, 0xc4a8ff, 8, 0.9)]),
      [last, (c) => {
        const p = c.mark();
        c.v.effects.spawnSmoke(p.x, 0.7, p.z, 14, 0x1d1829, 3, 1, 2.6, 0.9);
        c.v.effects.spawnDustRing(p.x, p.z, 12, 6, 0.5, 0.8);
        c.v.crack(p.x, p.z, c.yaw, 2.6, 0, c.tint, 0.8, true, 0.1);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const across = V(1, 0, 0).applyQuaternion(v.view);
      const deep = v.behind(V(), 1);
      ring.forEach(([a, high], i) => {
        const at = beats[i >> 1] + (i % 2) * 0.03;
        // Stands waiting, tears through, fades on the far side
        const dash = ramp(t, at - 0.07, at + 0.08);
        const r = 2.9 - dash * 5.4;
        const away = Math.sin(a) * r;
        const at0 = c.mark(0, high * (1 - dash)).addScaledVector(across, Math.cos(a) * r).addScaledVector(deep, away < 0 ? away * 0.4 : away);
        const dir = across.clone().multiplyScalar(-Math.cos(a)).addScaledVector(deep, -Math.sin(a));
        const yaw = Math.atan2(dir.x, dir.z);
        const gone = Math.max(1 - ramp(t, 0.2 + i * 0.02, 0.34 + i * 0.02), ramp(t, at + 0.05, at + 0.2));
        c.shadow(SHADE, at0, yaw, gone);
        c.cut(VIOLET, c.mark(0, 0.95 + dice(i) * 0.5), at, 0.3, 5.6, { yaw: yaw + Math.PI / 2, roll: (dice(i, 3) - 0.5) * 0.9, wide: 2 });
      });
      c.cut(VIOLET, c.mark(0, 1.2), last, 0.4, 6, { face: true, roll: 0.75, wide: 6 });
      c.cut(VIOLET, c.mark(0, 1.2), last + 0.03, 0.4, 6, { face: true, roll: -0.75, wide: 6 });
      c.flash(VIOLET, c.mark(0, 1.2), last, 1.8);
    },
  };
}

// ---------------------------------------------------------------- Valiant: a sword of light between heaven and earth
const GOLD: Look = [0xffbf33, 0x7a3c0a, 0xfffbe0];

function valiant(): Show {
  const [fall, rise] = hits('valiant');
  const blades: [number, number][] = [[2.4, 0], [3.7, -0.75], [3.8, 0.75], [5.1, 0], [6.4, -0.7], [6.5, 0.7]];
  return {
    end: 1.8,
    cues: [
      [0.16, (c) => c.v.shaft(c.f.x, c.f.z, 1.2, 10, 0.7, c.tint, 0.35)],
      [fall, (c) => {
        c.slam(c.own(0, 0, 4), 2);
        const base = c.own(0, 0, 0.9);
        c.v.crack(base.x, base.z, c.yaw, 8, 2.2, c.tint, 1, false, 0.16);
      }],
      [rise, (c) => {
        for (const fwd of [2.6, 5]) {
          const at = c.own(0, 0, fwd);
          c.v.shaft(at.x, at.z, 1.1, 9, 0.5, c.tint, 0.4);
          c.v.effects.spawnEmbers(at.x, 0.4, at.z, 24, 0xffdf9e, 2.6, 1.7);
          c.v.effects.spawnDustRing(at.x, at.z, 9, 5);
        }
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const { base, along, edge } = c.weapon;
      const grow = pop(t, 0.16, 0.44);
      v.solid('holySword', GOLD, base.clone().addScaledVector(along, 0.1), { along, edge: edge.clone().cross(along), size: [1.25, grow * 1.12, 1.25], gone: ramp(t, fall + 0.16, fall + 0.42), glow: 1.25 });
      blades.forEach(([fwd, side], i) => {
        const at = rise - 0.05 + i * 0.022;
        const up = pop(t, at, at + 0.12);
        v.solid('holySword', GOLD, c.own(side, -4.6 + up * 2.7 + (i % 3) * 0.2, fwd), { along: V(side * 0.12, 1, 0).normalize(), size: up > 0 ? 0.72 : 0, gone: ramp(t, rise + 0.28 + i * 0.03, rise + 0.62), glow: 1.25 });
      });
      c.splash(GOLD, c.own(0, 0, 4.4), fall, 2.4);
      c.flash(GOLD, c.own(0, 0.7, 4), fall, 2);
      c.splash(GOLD, c.own(0, 0, 4), rise, 3, 1.4);
    },
  };
}

// ---------------------------------------------------------------- Kensai: the storm gathers and is let go
const JADE: Look = [0x1fae76, 0x04302a, 0xb6ffcc];

function kensai(): Show {
  const [first, second, last] = hits('kensai');
  const petals = (c: Cast, at: THREE.Vector3, n: number) => {
    c.v.effects.spawnPetals(at.x, 1.2, at.z, n, 0x6fbf5a, 8, 1.8);
    c.v.effects.spawnPetals(at.x, 1.4, at.z, n / 2, 0xf3c1cf, 7, 1.8);
  };
  const waves: [number, number, number][] = [[first, 0.5, 1], [second, -0.5, 1], [last, 0.75, 1.35], [last + 0.02, -0.75, 1.35]];
  return {
    end: 1.75,
    cues: [
      [0.1, (c) => petals(c, c.own(), 16)],
      [0.3, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 14, 4, 0.8, 0.9)],
      ...[first, second].map((at): Show['cues'][0] => [at, (c) => petals(c, c.own(0, 0, 2.6), 12)]),
      [last, (c) => {
        const at = c.own(0, 0, 3.4);
        petals(c, at, 34);
        c.v.effects.spawnDustRing(at.x, at.z, 18, 7);
        c.v.crack(at.x, at.z, c.yaw, 3.2, 0, c.tint, 0.7, true, 0.14);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      // Leaves the fighter, runs down the rival and bursts
      const go = ramp(t, first, last - 0.06);
      const size = 0.75 + go * 0.75;
      const at = c.start(0, 0, 0.2).lerp(c.own(0, 0, 3.3), go);
      v.solid('tornado', JADE, at, { yaw: t * -17, size: [1.7 * size, 3.7 * size * ramp(t, 0.06, 0.4), 1.7 * size], gone: Math.max(1 - ramp(t, 0.04, 0.3), ramp(t, last, last + 0.4)) });
      waves.forEach(([when, roll, big]) => {
        const k = run(t, when - 0.05, when + 0.3);
        if (k <= 0 || k >= 1) return;
        v.solid('crescent', JADE, c.own(0, 1.2, 0.4 + k * 6), { yaw: c.yaw, roll, size: [(1.7 + k * 0.9) * big, 3.4, (1.7 + k * 0.9) * big], gone: ramp(k, 0.55, 1) });
      });
      c.flash(JADE, c.own(0, 1.2, 3), last, 1.9, 0.2);
    },
  };
}

// ---------------------------------------------------------------- Executioner: the scaffold rises round the condemned
const IRON: Look = [0x413a4c, 0x0e0a14, 0xf02a3c];
const EDGE: Look = [0x818aa3, 0x1d1624, 0xff3a4c];
const BLOOD: Look = [0xc4142a, 0x1c050c, 0xff8a70];

function executioner(): Show {
  const [chop, fall] = hits('executioner');
  return {
    end: 1.95,
    cues: [
      [0.2, (c) => {
        for (const fwd of [-1.35, 1.35]) {
          const at = c.mark(0, 0, fwd);
          c.v.effects.spawnDustRing(at.x, at.z, 9, 3.4, 0.3, 0.9);
          c.v.crack(at.x, at.z, fwd, 1.3, 0, c.tint, 0.9, true, 0.1);
        }
      }],
      [chop, (c) => {
        const from = c.own(0, 0, 1.4);
        const gap = Math.max(1.5, from.distanceTo(c.mark()));
        c.v.crack(from.x, from.z, c.yaw, gap + 0.8, 1.6, c.tint, 1, false, 0.12);
        c.v.effects.spawnDebris(from.x, from.z, 10, 5, 0.08);
        c.v.effects.spawnDustRing(from.x, from.z, 10, 5);
      }],
      [fall, (c) => {
        const at = c.mark();
        c.slam(at, 2.2);
        c.v.shaft(at.x, at.z, 1, 9, 0.5, c.tint, 0.4);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 34, 0xff4a4a, 3, 1.6);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const up = pop(t, 0.16, 0.44);
      const off = ramp(t, fall + 0.4, fall + 0.8);
      const jolt = t > fall ? Math.sin((t - fall) * 90) * 0.05 * Math.exp((fall - t) * 16) : 0;
      if (up > 0) v.solid('gallows', IRON, c.mark(0, -4.7 * (1 - up) + jolt), { yaw: c.shown(c.yaw, 0.6), size: 0.88, gone: off });
      const down = drop(t, fall - 0.13, fall);
      const lift = 0.35 * span(t, chop, chop + 0.2, fall - 0.14, fall - 0.12);
      if (up > 0) v.solid('guillotine', EDGE, c.mark(0, (2.35 + lift - 4.7 * (1 - up)) * (1 - down) - 0.05 * down), { yaw: c.shown(c.yaw, 0.6), size: 0.87, gone: off, glow: 1.25 });
      c.splash(BLOOD, c.mark(), fall, 3, 1.3);
      c.flash(BLOOD, c.mark(0, 1), fall, 2.2);
    },
  };
}

// ---------------------------------------------------------------- Monk: the dragon sleeping under the stone
const SPIRIT: Look = [0x18a590, 0x04323a, 0xffe58e];

function monk(): Show {
  const beats = hits('monk');
  const last = beats[3];
  return {
    end: 1.85,
    cues: [
      [0.14, (c) => {
        const at = c.mark();
        c.v.crack(at.x, at.z, 0.4, 2.6, 0, c.tint, 1, true, 0.3);
        c.v.effects.spawnSmoke(at.x, 0.2, at.z, 14, 0xb5d2ca, 3.4, 0.7, 2.8, 1.2, 0.1);
      }],
      ...beats.slice(0, 3).map((at): Show['cues'][0] => [at, (c) => {
        const p = c.mark();
        c.v.effects.spawnSpray(V(p.x, 0.9, p.z), UP, 14, 0x9ff5dd, 7, 0.9);
      }]),
      [last, (c) => {
        const at = c.mark();
        c.slam(at, 2.3);
        c.v.shaft(at.x, at.z, 1.5, 10, 0.55, c.tint, 0.4);
        c.v.effects.spawnSmoke(at.x, 0.3, at.z, 12, 0xb5d2ca, 3, 0.9, 2.8, 1.3, 0.1);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 30, 0x9ff5dd, 2.8, 1.7);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      // Winds up round the rival and out of sight
      const climb = 0.82 * run(t, 0.12, 0.86) + 0.75 * run(t, 0.86, 1.1);
      if (t < 1.16) {
        v.serpent('dragon', SPIRIT, [-1.4, 0.2, 2.2, 5.2].map((y) => c.mark(0, y)), { head: climb, length: 24, girth: 0.8, coil: [1.7, 1.5, 15, 1.5 - c.yaw], up: c.ahead(), gone: ramp(t, 1, 1.14) });
      }
      // and comes back straight down
      if (t > last - 0.2) {
        const path = [c.mark(0, 9.5, -5.5), c.mark(0, 9.5, -1.5), c.mark(0, 6, 0), c.mark(0, -0.4, 0)];
        v.serpent('dragon', SPIRIT, path, { head: 0.35 + 0.65 * run(t, last - 0.17, last) + 0.55 * run(t, last, last + 0.4), length: 13, girth: 1.55, up: c.ahead(), gone: ramp(t, last + 0.2, last + 0.55) });
      }
      c.splash(SPIRIT, c.mark(), last, 3.1, 1.3);
      c.flash(SPIRIT, c.mark(0, 1), last, 2.2);
    },
  };
}

// ---------------------------------------------------------------- Dragoon: up with the wyvern, down as the wyvern
const WYRM: Look = [0x1c6fe6, 0x08163f, 0xff7a10];
const AZURE: Look = [0x1c7cf0, 0x08163f, 0x86dcff];

function dragoon(): Show {
  const [strike, burn] = hits('dragoon');
  return {
    end: 1.75,
    cues: [
      [0.14, (c) => {
        c.v.effects.spawnDustRing(c.f.x, c.f.z, 14, 6);
        c.v.effects.spawnEmbers(c.f.x, 0.4, c.f.z, 24, 0x4aa8ff, 2, 1);
      }],
      [strike, (c) => {
        const at = c.mark();
        c.slam(at, 2.2);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 30, 0xff8a2a, 3.4, 1.4);
      }],
      [burn, (c) => {
        const at = c.mark();
        c.v.effects.spawnDustRing(at.x, at.z, 14, 7);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 40, 0x59b4ff, 3, 1.8);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      // Climbs beside the fighter, folds, and goes through the floor
      const dive = ramp(t, 0.44, 0.56);
      const target = c.mark(0, -0.2).sub(c.own(0, 1.2)).normalize();
      const dir = c.ahead(1.6).lerp(t < strike ? target : c.ahead(-1.4), dive).normalize();
      const past = Math.max(0, t - strike) * 9;
      const nose = c.own(0, 1.35 + dive * 0.2, 0).addScaledVector(dir, 0.5 + dive * 0.6 + past);
      if (t > 0.1 && t < strike + 0.36) {
        const path = [6, 4, 2, 0].map((back) => nose.clone().addScaledVector(dir, -back).add(V(0, -0.16 * back * (1 - dive), 0)));
        // Banked so its back is seen from the side
        const up = v.behind(c.ahead().multiplyScalar(0.2).add(UP), -0.9);
        v.serpent('wyvern', WYRM, path, {
          head: 1, length: 6, girth: 0.86 * pop(t, 0.1, 0.36) + 0.01, up,
          flap: (1 - dive) * Math.sin(t * 26) * 0.9 + dive * 0.7, gone: Math.max(1 - ramp(t, 0.08, 0.28), ramp(t, strike + 0.03, strike + 0.32)),
        });
      }
      const pillar = run(t, burn - 0.08, burn + 0.08);
      if (pillar > 0) {
        v.solid('tornado', AZURE, c.mark(), { yaw: t * -16, size: [1.7, 5.4 * pillar, 1.7], gone: ramp(t, burn + 0.1, burn + 0.55), glow: 1.25 });
        v.solid('tornado', FIRE, c.mark(), { yaw: 1 + t * -20, size: [1.1, 4.6 * pillar, 1.1], gone: ramp(t, burn + 0.05, burn + 0.45), glow: 1.25 });
      }
      c.splash(AZURE, c.mark(), strike, 3, 1.3);
      c.flash(FIRE, c.mark(0, 1), strike, 2.1);
      c.splash(FIRE, c.mark(), burn, 2.9, 1.6);
    },
  };
}

// ---------------------------------------------------------------- Valkyrie: wings of light, and spears out of the sky
const HEAVEN: Look = [0xc3d6ff, 0x34508f, 0xffffff];
const DAWN: Look = [0xffc648, 0x6a3a10, 0xfff3c8];

function valkyrie(): Show {
  const [thrown, judged] = hits('valkyrie');
  return {
    end: 1.9,
    cues: [
      [0.12, (c) => {
        c.v.shaft(c.f.x, c.f.z, 1.3, 11, 0.9, 0xffe2a0, 0.32);
        c.v.effects.spawnPetals(c.f.x, 1.7, c.f.z, 30, 0xfdfaf0, 5, 2.6);
      }],
      [thrown, (c) => c.slam(c.mark(), 1.3)],
      [judged, (c) => {
        const at = c.mark();
        c.slam(at, 2.3);
        c.v.shaft(at.x, at.z, 1.8, 11, 0.7, 0xffe2a0, 0.45);
        c.v.effects.spawnPetals(at.x, 1.8, at.z, 60, 0xfdfaf0, 7.5, 2.6);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const back = c.f.ragdoll.pos[BONE.CHEST].clone().addScaledVector(c.ahead(), -0.22);
      const open = pop(t, 0.14, 0.42);
      const beat = Math.sin(t * 9) * 0.1;
      const off = ramp(t, judged + 0.12, judged + 0.5);
      for (const side of [1, -1]) {
        v.solid('wing', HEAVEN, back, { yaw: c.shown(c.yaw, 0.45) + side * 0.5, roll: side * (0.55 - open * 0.45 - beat), size: [side * (0.15 + 1.05 * open), 0.3 + 0.9 * open, 1.2], gone: Math.max(off, 1 - ramp(t, 0.12, 0.26)), glow: 1.2 });
      }
      const hand = c.own(0.3, 2.1, 0.2);
      const to = c.mark(0, -0.5);
      const dir = to.clone().sub(hand).normalize();
      const k = drop(t, thrown - 0.12, thrown);
      v.solid('skySpear', DAWN, hand.addScaledVector(dir, 1.6 * pop(t, 0.26, 0.5)).lerp(to, k), { along: dir, size: pop(t, 0.26, 0.5) * 1.35, gone: ramp(t, judged + 0.1, judged + 0.5) });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const at = judged - 0.03 + (i % 4) * 0.02;
        const lean = V(Math.cos(a) * -0.18, -1, Math.sin(a) * -0.18).normalize();
        const p = V(Math.cos(a) * 1.7, -0.5, Math.sin(a) * 1.7).add(c.mark());
        v.solid('skySpear', DAWN, p.addScaledVector(lean, -8 * (1 - drop(t, at - 0.14, at))), { along: lean, size: t > at - 0.14 ? 0.95 : 0, gone: ramp(t, judged + 0.3, judged + 0.75) });
      }
      c.flash(DAWN, c.mark(0, 0.8), thrown, 1.6);
      c.splash(DAWN, c.mark(), judged, 3.1, 1.3);
      c.flash(DAWN, c.mark(0, 1), judged, 2.2, 0.3);
    },
  };
}

// ---------------------------------------------------------------- Asura: a hundred fists, then one
const DIVINE: Look = [0xee8410, 0x541a06, 0xffeb94];

function asura(): Show {
  const beats = hits('asura');
  const last = beats[4];
  const FISTS = 14;
  return {
    end: 1.85,
    cues: [
      [0.06, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 14, 5)],
      ...beats.slice(0, 4).map((at): Show['cues'][0] => [at, (c) => {
        const p = c.mark(0, 1.2);
        c.v.effects.spawnSpray(p, c.ahead(0.3), 12, 0xffd166, 9, 0.5);
      }]),
      [last, (c) => {
        const at = c.mark();
        c.slam(at, 2.8);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 36, 0xffb13d, 3.2, 1.7);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const back = c.f.ragdoll.pos[BONE.CHEST];
      for (let i = 0; i < 6; i++) {
        // Three pairs of arms fanned out behind the shoulders, punching by turns
        const side = i % 2 ? 1 : -1;
        const row = i >> 1;
        const punch = t > 0.42 && t < 0.86 ? Math.max(0, Math.sin(t * 34 + i * 2.1)) : 0;
        const reach = 0.34 * pop(t, 0.1 + row * 0.05, 0.3 + row * 0.05);
        const pitch = 0.05 - row * 0.55 - ramp(t, 0.86, last - 0.12) * 0.5 + ramp(t, last - 0.1, last) * 1.1;
        const yaw = c.yaw + side * (1.3 - row * 0.12) * (1 - punch * 0.8);
        const dir = V(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
        const at = back.clone().addScaledVector(c.ahead(), -0.7).addScaledVector(dir, (3.6 + punch * 1.3) * reach);
        v.solid('arm', DIVINE, at, { yaw, pitch, size: reach, gone: ramp(t, last + 0.08, last + 0.4) });
      }
      for (let i = 0; i < FISTS; i++) {
        const at = beats[0] - 0.05 + (i / FISTS) * (beats[3] - beats[0] + 0.05);
        const k = run(t, at - 0.02, at + 0.1);
        if (k <= 0 || k >= 1) continue;
        const from = c.own((dice(i) - 0.5) * 2.6, 0.7 + dice(i, 1) * 1.6, 0.3);
        const to = c.mark((dice(i, 2) - 0.5) * 0.9, 0.8 + dice(i, 4) * 0.9, 0.1);
        const dir = to.clone().sub(from).normalize();
        v.solid('fist', DIVINE, from.lerp(to, 1 - (1 - k) ** 2), { yaw: Math.atan2(dir.x, dir.z), pitch: -Math.asin(dir.y), size: 0.5 + dice(i, 5) * 0.2, gone: ramp(k, 0.7, 1) });
      }
      beats.slice(0, 4).forEach((at, i) => c.flash(DIVINE, c.mark((dice(i, 7) - 0.5) * 0.6, 1 + dice(i, 8) * 0.6), at, 1, i));
      const fall = drop(t, last - 0.17, last);
      if (t > last - 0.17) {
        v.solid('fist', DIVINE, c.mark(0, 9 * (1 - fall) + 1.75 * fall), { yaw: c.shown(c.yaw, 1) + 0.55, pitch: Math.PI / 2, size: 2.5, gone: ramp(t, last + 0.28, last + 0.65), glow: 1.25 });
      }
      for (let i = 0; i < 3; i++) {
        const at = last - 0.03 + i * 0.06;
        if (t > at && t < at + 0.16) v.solid('bolt', DIVINE, c.mark(...([[2, 0, 0.4], [-1.8, 0, 1], [0.3, 0, -2.1]] as const)[i]), { face: true, size: [i % 2 ? -1 : 1, 1, 1], gone: run(t, at + 0.05, at + 0.16), glow: 1.25 });
      }
      c.splash(DIVINE, c.mark(), last, 3.4, 1.4);
      c.flash(DIVINE, c.mark(0, 0.7), last, 2.6);
    },
  };
}

// ---------------------------------------------------------------- Reaper: the field is cut, the souls come home
const GHOST: Look = [0x3fd294, 0x05302a, 0xd2ffd2];
const SHROUD: Look = [0x1c4a44, 0x040f10, 0x9dffc2];

function reaper(): Show {
  const [first, second] = hits('reaper');
  return {
    end: 1.75,
    cues: [
      [0.05, (c) => c.v.effects.spawnSmoke(c.f.x, 0.3, c.f.z, 18, 0x14302c, 3.2, 0.6, 2.8, 1.4)],
      [first, (c) => {
        const at = c.own(0, 0, 2.4);
        c.v.effects.spawnSmoke(at.x, 0.4, at.z, 10, 0x1c3a34, 3, 0.8, 2.6, 1.1);
        c.v.effects.spawnEmbers(at.x, 0.9, at.z, 20, 0x8dffc0, 2.4, 1.4);
      }],
      [second, (c) => {
        const at = c.own(0, 0, 2.4);
        c.v.effects.spawnDustRing(at.x, at.z, 16, 7);
        c.v.crack(at.x, at.z, c.yaw, 3.4, 0, c.tint, 0.9, true, 0.14);
        c.v.effects.spawnEmbers(at.x, 0.5, at.z, 34, 0x8dffc0, 3, 1.7);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const { base, along, edge } = c.weapon;
      v.solid('scythe', SHROUD, base.clone().addScaledVector(along, 1.1), { along, edge, size: pop(t, 0.12, 0.42) * 1.15, gone: ramp(t, second + 0.14, second + 0.42), glow: 1.25 });
      [first, second].forEach((at, i) => {
        const k = run(t, at - 0.06, at + 0.26);
        if (k > 0 && k < 1) v.solid('crescent', GHOST, c.own(0, 1.05, 0.2), { yaw: c.yaw + (i ? 0.9 - k * 0.5 : k * 0.5 - 0.9), roll: i ? -0.28 : 0.2, size: [4.2 + i * 0.7, 3, 4.2 + i * 0.7], gone: ramp(k, 0.3, 1) });
        c.flash(GHOST, c.opp.ragdoll.pos[BONE.CHEST], at, 1.3 + i * 0.6, i);
      });
      // Torn out of the rival, round in a wide bend, and in through the reaper's chest
      if (t < first) return;
      const from = c.opp.ragdoll.pos[BONE.CHEST];
      const to = c.f.ragdoll.pos[BONE.CHEST];
      for (let i = 0; i < 7; i++) {
        const at = first + 0.04 + i * 0.075;
        const k = run(t, at, at + 0.52);
        if (k <= 0 || k >= 1) continue;
        const out = c.ahead().multiplyScalar(1.4 * dice(i)).add(V((dice(i, 1) - 0.5) * 3, 1.6 + dice(i, 2) * 1.6, (dice(i, 3) - 0.5) * 3));
        const path = [from.clone(), from.clone().add(out), to.clone().add(V((dice(i, 4) - 0.5) * 3, 2.2, (dice(i, 5) - 0.5) * 3)), to.clone()];
        v.serpent('wisp', GHOST, path, { head: k * k * (3 - 2 * k), length: 6, girth: (0.85 + dice(i, 6) * 0.3) * (1 - ramp(k, 0.75, 1) * 0.7), coil: [0.12, 0.05, 14, i], gone: 0.35 * ramp(k, 0.8, 1) });
      }
    },
  };
}

// ---------------------------------------------------------------- Berserker: the bear wakes, the ground gives way
const BEAR: Look = [0x3566b0, 0x080f26, 0xd4f1ff];
const STORM: Look = [0x3f9bff, 0x0a1a48, 0xc4ecff];

function berserker(): Show {
  const [slam, split] = hits('berserker');
  const rows: [number, number][] = [[2.4, 1], [3.4, 1.25], [4.5, 1.55], [5.7, 1.9]];
  return {
    end: 1.75,
    cues: [
      [0.1, (c) => {
        c.v.effects.spawnDustRing(c.f.x, c.f.z, 16, 6, 0.6, 1);
        c.v.effects.spawnSmoke(c.start(0, 0, -1.2).x, 0.4, c.start(0, 0, -1.2).z, 12, 0x33435c, 2.6, 1.6, 3, 1.1);
      }],
      [slam, (c) => {
        c.slam(c.own(0, 0, 2), 2.2);
        const at = c.own(0, 0, 0.9);
        c.v.crack(at.x, at.z, c.yaw, 7.2, 3.6, c.tint, 1, false, 0.3);
      }],
      ...rows.flatMap(([fwd, height], i) => [-1, 1].map((side): Show['cues'][0] => [slam + 0.05 + i * 0.07, (c) => {
        const at = c.own(side * (0.95 + i * 0.12), 0, fwd);
        c.v.shard(at.x, at.z, c.yaw + side * 0.9 + i, height, c.f.id, c.tint);
      }])),
      [split, (c) => {
        const at = c.own(0, 0, 4.6);
        c.slam(at, 2.2);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 34, 0x9fdcff, 3.2, 1.5);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const wake = pop(t, 0.08, 0.36);
      const off = ramp(t, slam + 0.2, slam + 0.55);
      const lunge = ramp(t, slam - 0.12, slam);
      v.solid('bear', BEAR, c.own(0, 0.2 + 2.5 * wake - lunge * 0.4, -1.9 + lunge * 0.3), { yaw: c.shown(c.yaw, 0.38), pitch: -0.3 * span(t, 0.2, 0.34, slam - 0.14, slam), size: 1.1 * wake + 0.01, gone: off, glow: 1.25 });
      for (const side of [-1, 1]) {
        const down = drop(t, slam - 0.13, slam);
        v.solid('paw', BEAR, c.own(side * 1.25, (3.9 * wake) * (1 - down) + 0.3 * down, 0.3 + down * 1.7), { yaw: c.yaw - side * 0.15, pitch: -0.7 * (1 - down), size: [side * wake, wake, wake], gone: off, glow: 1.25 });
      }
      for (let i = 0; i < 4; i++) {
        const at = split - 0.05 + i * 0.05;
        if (t > at && t < at + 0.18) v.solid('bolt', STORM, c.own((i % 2 ? 1 : -1) * 0.3, 0, 2.3 + i * 1.35), { face: true, size: [i % 2 ? -1.2 : 1.2, 1, 1], gone: run(t, at + 0.05, at + 0.18), glow: 1.25 });
      }
      c.splash(STORM, c.own(0, 0, 2.1), slam, 2.6, 1.2);
      c.flash(STORM, c.own(0, 0.7, 2.1), slam, 1.9);
      c.splash(STORM, c.own(0, 0, 4.4), split, 2.8, 1.5);
      c.flash(STORM, c.own(0, 1.1, 4.2), split, 1.9, 0.4);
    },
  };
}

// ---------------------------------------------------------------- Anubis: the heart is weighed and found wanting
const JACKAL: Look = [0xd9981e, 0x1b1426, 0xffe27a];
const SAND: Look = [0xd9a53c, 0x4a260a, 0xfff2b0];

function anubis(): Show {
  const beats = hits('anubis');
  const last = beats[3];
  const sand = (c: Cast, at: THREE.Vector3, n: number, spread: number) => c.v.effects.spawnSmoke(at.x, 0.3, at.z, n, 0xcfa765, spread, 1.4, 3, 1.2);
  return {
    end: 2,
    cues: [
      [0.04, (c) => sand(c, c.start(0, 0, -2.2), 18, 4)],
      [0.2, (c) => sand(c, c.mark(), 12, 3.4)],
      ...beats.slice(0, 3).map((at): Show['cues'][0] => [at, (c) => {
        const p = c.mark();
        c.v.effects.spawnSpray(V(p.x, 0.2, p.z), UP, 14, 0xf0c850, 7, 0.6);
        c.v.effects.spawnDust(p.x, p.z, 4, 2.6);
      }]),
      [last, (c) => {
        const at = c.mark();
        c.slam(at, 2.6);
        sand(c, at, 16, 5);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 30, 0xffd86a, 3, 1.7);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const wake = ramp(t, 0.05, 0.42);
      const off = ramp(t, last + 0.25, last + 0.7);
      v.solid('jackal', JACKAL, c.start(0, -2.2 + wake * 4.5, -1.9), { yaw: c.shown(c.yaw, 0.42), pitch: 0.12, size: 1.3, gone: Math.max(off, 1 - ramp(t, 0.03, 0.2)), glow: 1.25 });
      // Each blow is another weight on the heart's side
      const up = pop(t, 0.18, 0.42);
      const away = v.behind(c.mark(), 1.5);
      const face = Math.atan2(v.eye.x - away.x, v.eye.z - away.z);
      const tilt = 0.12 * Math.sin(t * 14) * (1 - ramp(t, 0.3, beats[0])) + beats.slice(0, 3).reduce((sum, at) => sum + 0.14 * pop(t, at, at + 0.12), 0);
      const heavy = Math.cos(face) * Math.sin(c.yaw) - Math.sin(face) * Math.cos(c.yaw) > 0 ? -1 : 1;
      const gone = ramp(t, last - 0.02, last + 0.3);
      if (up > 0) {
        v.solid('balance', SAND, away.clone().setY(-4.4 * (1 - up)), { yaw: face, gone });
        const pivot = away.clone().setY(3.72 - 4.4 * (1 - up));
        v.solid('beam', SAND, pivot, { yaw: face, roll: heavy * tilt, gone });
        for (const side of [-1, 1]) {
          const end = V(Math.cos(heavy * tilt) * 2 * side, Math.sin(heavy * tilt) * 2 * side, 0).applyAxisAngle(UP, face).add(pivot);
          v.solid('pan', SAND, end, { yaw: face, gone });
        }
      }
      const fall = drop(t, last - 0.17, last);
      v.solid('obelisk', SAND, c.mark(0, 8.5 * (1 - fall) - 0.1), { yaw: c.yaw + 0.35, size: t > last - 0.17 ? 1.05 : 0, gone: off });
      c.splash(SAND, c.mark(), last, 3.4, 1.2);
      c.flash(SAND, c.mark(0, 0.8), last, 2.3);
    },
  };
}

// ---------------------------------------------------------------- Poseidon: two seas to lift them, a third to bury them
const SEA: Look = [0x1787e8, 0x05204f, 0xe2fbff];

function poseidon(): Show {
  const beats = hits('poseidon');
  const last = beats[2];
  return {
    end: 1.95,
    cues: [
      [0.08, (c) => {
        const at = c.start(0, 0, -2);
        c.v.effects.spawnSmoke(at.x, 0.3, at.z, 16, 0xcdeeff, 3.6, 0.8, 2.8, 1.2, 0.05);
      }],
      ...beats.slice(0, 2).map((at): Show['cues'][0] => [at, (c) => {
        const p = c.mark();
        c.v.effects.spawnSpray(V(p.x, 0.5, p.z), c.ahead(1.4), 22, 0xa8e6ff, 9, 0.6);
        c.v.effects.spawnSmoke(p.x, 0.4, p.z, 7, 0xdaf4ff, 2.4, 1.4, 2.2, 0.8, 0.05);
      }]),
      [last, (c) => {
        const at = c.mark();
        c.slam(at, 2.2);
        c.v.effects.spawnSmoke(at.x, 0.4, at.z, 16, 0xdaf4ff, 4.6, 1.8, 3.2, 1.3, 0.05);
        c.v.effects.spawnSpray(V(at.x, 0.3, at.z), UP, 34, 0xa8e6ff, 11, 0.8);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      // Low rollers cross the marked spot on the first two blows and run out behind it
      beats.slice(0, 2).forEach((at, i) => {
        const k = run(t, at - 0.3, at + 0.26);
        if (k <= 0 || k >= 1) return;
        const swell = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5) * (1 - ramp(k, 0.7, 1) * 0.6);
        for (const side of [-1, 0, 1]) {
          const p = c.start(side * 1.35, 0, 0.7).lerp(c.mark(side * 1.35, 0, 0), k / 0.536).addScaledVector(c.ahead(), side ? -0.35 : 0.1);
          v.solid('breakerWave', SEA, p, { yaw: c.yaw + side * 0.1, size: [1, (side ? 0.62 : 0.84) * (0.85 + i * 0.2) * swell, 0.85], gone: ramp(k, 0.74, 1) });
        }
      });
      // The great one stands up behind the fighter, passes on both sides and breaks over the rival
      const rise = pop(t, 0.1, 0.5);
      const go = run(t, last - 0.36, last) ** 1.5;
      const fall = ramp(t, last - 0.04, last + 0.24);
      if (rise > 0) {
        for (let i = -2; i <= 2; i++) {
          const far = Math.abs(i);
          const p = c.start(i * 1.5, 0, -2.6 - far * 0.35).lerp(c.mark(i * 1.15, 0, -1.3 - far * 0.3), go);
          p.y = -0.1 + 0.08 * Math.sin(t * 7 + i * 2);
          const tall = (1.95 - far * 0.27) * rise * (1 - fall * 0.72);
          v.solid('breakerWave', SEA, p, { yaw: c.yaw - i * 0.09 * (1 + go), pitch: fall * 0.32, size: [1.15, tall, 1.35 + go * 0.35 + fall * 0.5], gone: ramp(t, last + 0.12, last + 0.5) });
        }
      }
      c.splash(SEA, c.mark(), beats[0], 1.9, 0.9, 'surf');
      c.splash(SEA, c.mark(), beats[1], 2.3, 1, 'surf');
      c.splash(SEA, c.mark(), last, 3.5, 1.5, 'surf');
      c.splash(SEA, c.mark(0, 0, 0.3), last + 0.09, 2.4, 2.2, 'surf');
      c.flash(SEA, c.mark(0, 1), last, 2);
    },
  };
}

// ---------------------------------------------------------------- Surtr: the sword opens the earth, and what is under it comes out
const LAVA: Look = [0xff5208, 0x5a0f04, 0xffdf55];

function surtr(): Show {
  const [slam, burst] = hits('surtr');
  /** [ahead, side, size] from the point of the sword outwards. */
  const vents: [number, number, number][] = [[2.2, 0.15, 0.85], [3.2, -0.45, 1], [4.1, 0.45, 1.12], [5, -0.3, 1.28], [5.9, 0.4, 1.4], [6.9, -0.05, 1.6]];
  return {
    end: 1.85,
    cues: [
      [0.1, (c) => c.v.effects.spawnEmbers(c.f.x, 0.3, c.f.z, 34, 0xff7a2a, 1.6, 1.4)],
      [slam, (c) => {
        const at = c.own(0, 0, 2.2);
        c.slam(at, 1.9);
        const from = c.own(0, 0, 0.9);
        c.v.crack(from.x, from.z, c.yaw, 7.6, 3.4, 0xff5a14, 1.25, false, 0.26);
      }],
      ...vents.map(([fwd, side], i): Show['cues'][0] => [slam + 0.03 + i * 0.042, (c) => {
        const at = c.own(side, 0, fwd);
        c.v.effects.spawnEmbers(at.x, 0.3, at.z, 12, 0xffa03a, 1.4, 1.3);
        c.v.effects.spawnDebris(at.x, at.z, 3, 6, 0.09);
      }]),
      [burst, (c) => {
        const at = c.own(0, 0, 4.4);
        c.v.effects.spawnDustRing(at.x, at.z, 16, 7);
        c.v.effects.spawnSmoke(at.x, 1.6, at.z, 12, 0x3a2622, 3.4, 2.2, 3.4, 1.5);
        c.v.effects.spawnEmbers(at.x, 0.6, at.z, 44, 0xffa03a, 3.6, 1.8);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const { base, along, edge } = c.weapon;
      v.solid('odachi', LAVA, base.clone().addScaledVector(along, 0.1), { along, edge, size: [1.5, pop(t, 0.14, 0.48) * 0.95, 1.5], gone: ramp(t, slam + 0.12, slam + 0.4), glow: 1.3 });
      vents.forEach(([fwd, side, size], i) => {
        const at = slam + 0.03 + i * 0.042;
        const low = pop(t, at, at + 0.14) * 0.8;
        const high = pop(t, burst - 0.05 + i * 0.012, burst + 0.08 + i * 0.012);
        const wide = size * (0.7 + 0.5 * high) * Math.min(1, low * 2.4);
        const sway = 1 + 0.07 * Math.sin(t * 23 + i * 2);
        v.solid('eruption', LAVA, c.own(side, -0.08, fwd), { yaw: i * 1.7 + t * 1.6, size: [wide, size * (low + high * 0.95) * sway, wide], gone: ramp(t, burst + 0.16 + i * 0.02, burst + 0.58 + i * 0.02), glow: 1.3 });
      });
      for (let i = 0; i < 10; i++) {
        // Gobs of it raining back down
        const k = run(t, burst + dice(i, 5) * 0.06, burst + 0.62);
        if (k <= 0 || k >= 1) continue;
        const p = c.own((dice(i) - 0.5) * 4.6 * k, 1.4 + k * (4 + 2.4 * dice(i, 1)) - 6.6 * k * k, 2.6 + dice(i, 2) * 4.4 + k * 0.8);
        v.solid('stone', LAVA, p, { yaw: t * 5 + i, pitch: t * 4, size: 0.13 + dice(i, 3) * 0.14, gone: ramp(k, 0.8, 1) });
      }
      c.splash(LAVA, c.own(0, 0, 2.2), slam, 2.3, 0.9);
      c.flash(LAVA, c.own(0, 0.6, 2.2), slam, 1.6);
      c.splash(LAVA, c.own(0, 0, 4.4), burst, 3.3, 1.1);
    },
  };
}

// ---------------------------------------------------------------- Raijin: a storm gathers over the rival, and every stroke of the clubs brings a bolt down
const THUNDER: Look = [0x6a4dff, 0x150a48, 0xfff08a];
const CLOUD: Look = [0x4c4680, 0x17122f, 0xb9a8ff];

function raijin(): Show {
  const beats = hits('raijin');
  const last = beats[4];
  /** Where each bolt lands round the marked spot; the last one goes through its middle. */
  const spots: [number, number][] = [[0.75, 0.5], [-0.85, 0.15], [0.3, -0.8], [-0.35, 0.75], [0, 0]];
  return {
    end: 1.9,
    cues: [
      [0.08, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 12, 4)],
      ...beats.slice(0, 4).map((at, i): Show['cues'][0] => [at, (c) => {
        const p = c.mark(spots[i][0], 0, spots[i][1]);
        c.v.effects.spawnSpray(V(p.x, 0.15, p.z), UP, 14, 0xfff08a, 8, 0.8);
        c.v.effects.spawnDust(p.x, p.z, 4, 2.6);
        c.v.crack(p.x, p.z, i * 1.3, 1.25, 0, 0x8f78ff, 0.8, true, 0.08);
      }]),
      [last, (c) => {
        const at = c.mark();
        c.slam(at, 2.4);
        c.v.effects.spawnSpray(V(at.x, 0.3, at.z), UP, 36, 0xfff08a, 11, 0.9);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const gather = ramp(t, 0.06, 0.4);
      const off = ramp(t, last + 0.16, last + 0.62);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7 + 0.4 + t * 0.35;
        const far = i === 0 ? 0 : 1.5 + (1 - gather) * 2.6;
        v.solid('thundercloud', CLOUD, c.mark(Math.cos(a) * far, 4.25 + (i % 2) * 0.35 + (1 - gather) * 0.8, Math.sin(a) * far), { yaw: a, size: (i === 0 ? 1.15 : 0.8) * gather + 0.01, gone: off });
      }
      // Each bolt burns out slowly while the next one comes, so the light swells instead of flickering
      beats.forEach((at, i) => {
        const big = i === 4;
        const k = run(t, at - 0.05, at + (big ? 0.5 : 0.34));
        if (k <= 0 || k >= 1) return;
        const [side, fwd] = spots[i];
        const wide = (big ? 2.3 : 1.15) * (1 - ramp(k, 0.3, 1) * 0.55);
        const down = Math.min(1, k * (big ? 11 : 8));
        v.solid('bolt', THUNDER, c.mark(side, 4.2 * (1 - down), fwd), { face: true, size: [i % 2 ? -wide : wide, 0.56, big ? 2.2 : 1.2], gone: ramp(k, 0.3, 1), glow: 1.25 });
        c.splash(THUNDER, c.mark(side, 0, fwd), at, big ? 3.3 : 1.3, big ? 1.4 : 1);
      });
      c.flash(THUNDER, c.mark(0, 0.9), last, 2.1);
    },
  };
}

// ---------------------------------------------------------------- Fujin: the storm picks them up, the fans bring them down
const GALE: Look = [0x35c98e, 0x07382f, 0xecfff2];

function fujin(): Show {
  const beats = hits('fujin');
  const [catchAt, , slash, last] = beats;
  return {
    end: 1.8,
    cues: [
      [0.1, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 14, 5)],
      [catchAt, (c) => {
        const at = c.mark();
        c.v.effects.spawnDustRing(at.x, at.z, 16, 5);
        c.v.effects.spawnPetals(at.x, 0.8, at.z, 40, 0x5fe0a4, 5, 2.4);
      }],
      [slash, (c) => c.v.effects.spawnSpray(c.mark(0, 1.6), UP, 16, 0xd8ffe8, 8, 0.9)],
      [last, (c) => {
        const at = c.mark();
        c.slam(at, 1.9);
        c.v.effects.spawnPetals(at.x, 1.4, at.z, 50, 0x5fe0a4, 8, 2.6);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const grow = ramp(t, 0.12, catchAt + 0.05);
      const off = ramp(t, last - 0.02, last + 0.4);
      // Comes in from the fans and settles on the marked spot
      const at = c.own(0, 0, 1.2).lerp(c.mark(), ramp(t, 0.18, catchAt));
      const wide = (0.5 + 1.6 * grow) * (1 + off * 0.5);
      v.solid('tornado', GALE, at, { yaw: t * -13, size: [wide, 0.5 + 5.2 * grow, wide], gone: Math.max(off, 1 - ramp(t, 0.1, 0.24)), glow: 1.2 });
      v.solid('tornado', GALE, at.clone().setY(0.05), { yaw: 2 + t * -19, size: [wide * 0.62, 0.3 + 3.9 * grow, wide * 0.62], gone: Math.max(off, 1 - ramp(t, 0.16, 0.32)), glow: 1.2 });
      for (let i = 0; i < 12; i++) {
        const climb = (dice(i) + t * (0.7 + dice(i, 1) * 0.5)) % 1;
        const a = i * 2.4 - t * (9 - climb * 3);
        const r = wide * (0.3 + 0.85 * climb);
        v.solid(i % 4 ? 'slash' : 'stone', i % 4 ? GALE : ROCK, V(Math.cos(a) * r, 0.2 + climb * 4.6 * grow, Math.sin(a) * r).add(at), i % 4 ? { yaw: -a + Math.PI / 2, size: [1.5, 5, 5], gone: off, line: false } : { yaw: a, pitch: a * 2, size: 0.17, gone: off });
      }
      const body = c.mark(0, 1.5);
      const face = c.shown(c.yaw, 0.6);
      [slash, last].forEach((when, i) => {
        const k = run(t, when - 0.03, when + 0.3);
        if (k > 0 && k < 1) {
          for (const side of [-1, 1]) v.solid('crescent', GALE, body.clone().addScaledVector(c.ahead(), -1.7 + k * 1.3), { yaw: face, roll: side * (i ? 0.85 : 0.35) + (i ? Math.PI / 2 : 0), size: [2.7 + i * 0.7, 2.6, 2.7 + i * 0.7], gone: ramp(k, 0.35, 1) });
        }
        c.cut(GALE, body, when, 0.3, 5.4 + i * 1.6, { face: true, roll: i ? -0.75 : 0.5, wide: 4 });
        c.cut(GALE, body, when + 0.03, 0.3, 5.4 + i * 1.6, { face: true, roll: i ? 0.75 : -0.35, wide: 4 });
      });
      c.flash(GALE, body, last, 1.9, 0.4);
    },
  };
}

// ---------------------------------------------------------------- Gaia: one blow, and a mountain range walks out of the ground
const EARTH: Look = [0xa9764a, 0x2b190d, 0x9fdc4c];

function gaia(): Show {
  const [slam, march, peak] = hits('gaia');
  /** [ahead, side, size, moment] nearest first; the last is the mountain itself. */
  const crags: [number, number, number, number][] = [
    [2.3, -0.75, 0.6, slam + 0.05], [2.9, 0.7, 0.72, slam + 0.1], [3.7, -0.6, 0.9, march - 0.03], [4.5, 0.75, 1.02, march + 0.03], [5.4, -0.95, 1, peak - 0.08], [5.6, 1, 0.95, peak - 0.03], [5, 0, 1.5, peak - 0.02],
  ];
  return {
    end: 1.95,
    cues: [
      [0.14, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 14, 4)],
      [slam, (c) => {
        const at = c.own(0, 0, 1.7);
        c.slam(at, 2);
        c.v.crack(c.own(0, 0, 0.8).x, c.own(0, 0, 0.8).z, c.yaw, 7, 3, c.tint, 0.8, false, 0.36);
      }],
      ...crags.map(([fwd, side, size, at]): Show['cues'][0] => [at, (c) => {
        const p = c.own(side, 0, fwd);
        c.v.effects.spawnDust(p.x, p.z, 4, 2 + size);
        c.v.effects.spawnDebris(p.x, p.z, 3, 4 + size * 2, 0.1);
      }]),
      [peak, (c) => {
        const at = c.own(0, 0, 4.9);
        c.slam(at, 2.5);
        c.v.effects.spawnSmoke(at.x, 0.4, at.z, 14, 0xb39a78, 3.4, 1.4, 3.2, 1.3);
        c.v.effects.spawnPetals(at.x, 2.6, at.z, 26, 0x9fdc4c, 5, 2.2);
      }],
    ],
    draw(c) {
      const { v, t } = c;
      const { tip, along, edge } = c.weapon;
      const lift = pop(t, 0.12, 0.46);
      const off = ramp(t, slam + 0.12, slam + 0.4);
      // Rocks fly in and close round the head of the hammer
      v.solid('stone', EARTH, tip.clone().addScaledVector(along, -0.12), { along, edge, size: [0.72 * lift, 0.62 * lift, 0.9 * lift], gone: off });
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + t * 5;
        const near = 1 - run(t, 0.08 + i * 0.03, 0.42 + i * 0.01);
        v.solid('stone', EARTH, tip.clone().add(V(Math.cos(a) * (0.62 + near * 1.8), Math.sin(a * 0.7) * 0.4 - near * near * 1.6, Math.sin(a) * (0.62 + near * 1.8))), { yaw: a, pitch: a * 2, size: 0.24 * lift, gone: off });
      }
      crags.forEach(([fwd, side, size, at], i) => {
        const up = pop(t, at - 0.04, at + 0.12);
        const sink = ramp(t, peak + 0.24 + i * 0.02, peak + 0.6);
        if (up <= 0) return;
        v.solid('crag', EARTH, c.own(side, -0.04 - sink * size * 1.2, fwd), { yaw: i * 1.9, size: [size, size * up * 1.12, size], gone: ramp(t, peak + 0.34, peak + 0.64) });
      });
      c.splash(EARTH, c.own(0, 0, 1.7), slam, 2.2, 0.9);
      c.flash(EARTH, c.own(0, 0.6, 1.8), slam, 1.6);
      c.splash(EARTH, c.own(0, 0, 4), march, 2.3, 0.9);
      c.splash(EARTH, c.own(0, 0, 4.9), peak, 3.3, 1);
    },
  };
}

const HERO_SHOWS: Record<Exclude<FighterClass, God>, Show> = {
  ronin: ronin(),
  warden: warden(),
  breaker: breaker(),
  vanguard: vanguard(),
  shinobi: shinobi(),
  valiant: valiant(),
  kensai: kensai(),
  executioner: executioner(),
  monk: monk(),
  dragoon: dragoon(),
  valkyrie: valkyrie(),
  asura: asura(),
  reaper: reaper(),
  berserker: berserker(),
  anubis: anubis(),
};

export const ULTIMATE_SHOWS: Record<FighterClass, Show> = {
  ...HERO_SHOWS,
  poseidon: poseidon(),
  surtr: surtr(),
  raijin: raijin(),
  fujin: fujin(),
  gaia: gaia(),
};
