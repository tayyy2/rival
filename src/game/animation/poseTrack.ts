import type * as THREE from 'three';
import { AttackDef } from '../types';

export type V3 = [number, number, number];
export type Foot = 'L' | 'R';

/**
 * One authored moment of a move. Everything is in metres at fighter scale 1 with +x = the fighter's right,
 * y up, z forward. Omitted fields keep the value of the previous key.
 */
export interface PoseKey {
  /** Phase: 0..1 windup, 1..2 active, 2..3 recovery (or 0..1 of the whole clip for `clip` moves). */
  at: number;
  /** Right hand, measured from the centre of the chest at shoulder height. */
  r?: V3;
  /** Weapon direction, grip -> tip. */
  d?: V3;
  /** Cutting edge. Left out, the edge follows the path of the blade. */
  e?: V3;
  /** Direction and edge of the weapon in the left hand of a pair. For fists and punch daggers both `d` and `ld` are the thumb side. */
  ld?: V3;
  le?: V3;
  /** Left hand on the weapon: + towards the butt, - towards the tip, null = free hand at `l`. */
  g?: number | null;
  /** Weapon pushed forward through the hands, so they hold it nearer to the butt. */
  s?: number;
  /** Free left hand, measured like `r`. */
  l?: V3;
  /** Feet lifted off the ground for kicks and knees: x, height above the floor and z from the hips, null = back to `steps`. */
  fl?: V3 | null;
  fr?: V3 | null;
  /** Fingers of the right and left hand, 0 = fist, 1 = open. An open fist hand strikes with the palm. */
  or?: number;
  ol?: number;
  /** What does the hitting from here on, for moves that strike with several limbs. */
  strike?: Strike;
  /** Whole body turned round its own axis in degrees, positive = to the left. Everything else turns with it. */
  spin?: number;
  /** Shoulder turn in degrees, positive = right shoulder back (loaded for a right-to-left strike). */
  tw?: number;
  /** Chest forward / sideways of the hips. */
  ln?: number;
  sd?: number;
  /** Pelvis height and forward shift. */
  y?: number;
  z?: number;
  /** How far the elbows lift out to the side, 0 = hanging, 1 = shoulder height, 2 = swung round to the front. */
  er?: number;
  el?: number;
}

/** One foot travelling to a new spot (x, z relative to the hips) between two phases. */
export type Step = [foot: Foot, from: number, to: number, x: number, z: number];

/** Part that hits, if not the point or edge at the far end in the right hand. `arm` = the free left forearm. */
export type Strike = 'right' | 'left' | 'both' | 'footL' | 'footR' | 'butt' | 'shield' | 'arm' | 'shoulder';
/** Two fists, a weapon in each hand, or a dagger in each fist that carries on the line of the forearm. */
export type Pair = 'fists' | 'twin' | 'punch';
export const knuckled = (pair?: Pair) => pair === 'fists' || pair === 'punch';

export interface Move {
  keys: PoseKey[];
  steps?: Step[];
  /** Key and step phases are plain fractions of the whole duration. */
  clip?: boolean;
  /** Points instead of cutting: the edge stays at its natural resting angle. */
  thrust?: boolean;
  strike?: Strike;
  /** Ends in this pose instead of returning to the ready stance. */
  hold?: boolean;
}

export interface Stance {
  L: [number, number];
  R: [number, number];
}

// Flat layout of a sampled pose
export const CH = {
  R: 0,
  D: 3,
  E: 6,
  L: 9,
  G: 12,
  TW: 13,
  LN: 14,
  SD: 15,
  Y: 16,
  Z: 17,
  ER: 18,
  EL: 19,
  S: 20,
  /** Weapon in the left hand, all zero = hand turns the way it hangs. */
  LD: 21,
  LE: 24,
  /** Lifted feet and how much of them counts, 0 = walks on the ground, 1 = kicks. */
  KL: 27,
  KR: 30,
  WL: 33,
  WR: 34,
  /** Open fingers. */
  OR: 35,
  OL: 36,
  /** Degrees the whole body is turned. */
  SPIN: 37,
  /** 1 = left hand on the weapon, 0 = free. */
  HOLD: 38,
  FL: 39,
  FR: 42,
  /** Head knocked sideways / forward of where the neck would carry it. */
  HX: 45,
  HZ: 46,
  /** 1 = stretched out on the ground: neck in line with the spine, knees up. */
  LIE: 47,
  /** 1 = the head hangs with the body instead of watching the rival. */
  LOOSE: 48,
} as const;
export const POSE_SIZE = 49;
export type Pose = Float64Array;

/** How hands and feet are held, for the renderer and the contact test. World space. */
export interface GripState {
  /** Metres from right to left hand along the weapon at scale 1, + towards the butt, null = left hand free. */
  leftGrip: number | null;
  /** Metres the weapon is pushed forward through the right hand. */
  gripSlide?: number;
  /** 0 = eyes on the rival, 1 = the head goes wherever the body throws it. */
  headLoose?: number;
  /** Axes of the left hand: its own weapon, or thumb side and fingers. */
  leftDir: THREE.Vector3;
  leftEdge: THREE.Vector3;
  openL: number;
  openR: number;
  /** 0 = standing foot, 1 = foot follows the shin. */
  kickL: number;
  kickR: number;
  /** Radians the body is turned away from where the fighter faces. */
  spin: number;
  strike: Strike;
}

export const createPose = (): Pose => new Float64Array(POSE_SIZE);

const TRACKED = CH.HOLD;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export const smooth = (x: number) => {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
};

/** Overshoot that swings past, comes back and dies out within `length` seconds. */
export const dampedKick = (sec: number, delay: number, length: number) => {
  const u = (sec - delay) / length;
  return u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI * 2) * (1 - u) * (1 - u) * 1.6;
};

/** Edge a hand holds without thinking about it: down for a level blade, forward for an upright one. */
function restEdge(d: ArrayLike<number>, o = 0): V3 {
  const y = -d[o + 2];
  const z = d[o + 1];
  const n = Math.hypot(y, z);
  return n > 0.12 ? [0, y / n, z / n] : [0, -0.3, 0.95];
}

function normalizeAt(p: Pose, o: number): void {
  const n = Math.hypot(p[o], p[o + 1], p[o + 2]) || 1;
  p[o] /= n;
  p[o + 1] /= n;
  p[o + 2] /= n;
}

/** Where a hand, its weapon and its edge live in a pose. */
interface Side {
  hand: number;
  d: number;
  e: number;
}
export const RIGHT: Side = { hand: CH.R, d: CH.D, e: CH.E };
export const LEFT: Side = { hand: CH.L, d: CH.LD, e: CH.LE };

const armed = (p: Pose, o: number) => p[o] * p[o] + p[o + 1] * p[o + 1] + p[o + 2] * p[o + 2] > 0.25;

function edgeSquareToBlade(p: Pose, { d, e }: Side): void {
  const k = p[e] * p[d] + p[e + 1] * p[d + 1] + p[e + 2] * p[d + 2];
  for (let i = 0; i < 3; i++) p[e + i] -= k * p[d + i];
  if (Math.hypot(p[e], p[e + 1], p[e + 2]) < 1e-3) {
    const rest = restEdge(p, d);
    for (let i = 0; i < 3; i++) p[e + i] = rest[i];
  }
  normalizeAt(p, e);
}

/** Carries edge `e` along with the smallest turn that takes blade direction `a` to `b`. */
function transport(e: V3, a: V3, b: ArrayLike<number>, bo: number): V3 {
  const c = a[0] * b[bo] + a[1] * b[bo + 1] + a[2] * b[bo + 2];
  if (c < -0.999) return e;
  const sx = a[0] + b[bo];
  const sy = a[1] + b[bo + 1];
  const sz = a[2] + b[bo + 2];
  const k = (e[0] * b[bo] + e[1] * b[bo + 1] + e[2] * b[bo + 2]) / (1 + c);
  return [e[0] - k * sx, e[1] - k * sy, e[2] - k * sz];
}

/** Edge between two blade orientations for the blade direction already in `out`. */
function blendEdge(a: Pose, b: Pose, u: number, out: Pose, s: Side): void {
  const dA = v3(a, s.d);
  const eA = v3(a, s.e);
  const dB = v3(b, s.d);
  const eB = v3(b, s.e);
  const end = transport(eA, dA, dB, 0);
  const cx = end[1] * eB[2] - end[2] * eB[1];
  const cy = end[2] * eB[0] - end[0] * eB[2];
  const cz = end[0] * eB[1] - end[1] * eB[0];
  const roll = Math.atan2(cx * dB[0] + cy * dB[1] + cz * dB[2], end[0] * eB[0] + end[1] * eB[1] + end[2] * eB[2]) * u;
  const e = transport(eA, dA, out, s.d);
  const dx = out[s.d];
  const dy = out[s.d + 1];
  const dz = out[s.d + 2];
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  out[s.e] = e[0] * cos + (dy * e[2] - dz * e[1]) * sin;
  out[s.e + 1] = e[1] * cos + (dz * e[0] - dx * e[2]) * sin;
  out[s.e + 2] = e[2] * cos + (dx * e[1] - dy * e[0]) * sin;
  edgeSquareToBlade(out, s);
}

const v3 = (p: Pose, o: number): V3 => [p[o], p[o + 1], p[o + 2]];

/** Swings one blade along the short arc between two poses. */
function mixBlade(a: Pose, b: Pose, u: number, out: Pose, s: Side): void {
  const dA = v3(a, s.d);
  const dB = v3(b, s.d);
  const angle = Math.acos(clamp(dA[0] * dB[0] + dA[1] * dB[1] + dA[2] * dB[2], -1, 1));
  if (angle > 0.02 && angle < 3.1) {
    const wa = Math.sin((1 - u) * angle) / Math.sin(angle);
    const wb = Math.sin(u * angle) / Math.sin(angle);
    for (let i = 0; i < 3; i++) out[s.d + i] = dA[i] * wa + dB[i] * wb;
  }
  normalizeAt(out, s.d);
  blendEdge(a, b, u, out, s);
}

/** out = a towards b by u; the left hand lets go or grabs on the way. */
export function mixPose(a: Pose, b: Pose, u: number, out: Pose): void {
  const holdA = a[CH.HOLD];
  const holdB = b[CH.HOLD];
  const gA = holdA > 0.5 ? a[CH.G] : b[CH.G];
  const gB = holdB > 0.5 ? b[CH.G] : a[CH.G];
  const pair = armed(a, CH.LD) && armed(b, CH.LD);
  for (let i = 0; i < POSE_SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * u;
  // A finished turn is no turn
  const turn = b[CH.SPIN] - a[CH.SPIN];
  out[CH.SPIN] = b[CH.SPIN] - (turn - Math.round(turn / 360) * 360) * (1 - u);
  mixBlade(a, b, u, out, RIGHT);
  if (pair) mixBlade(a, b, u, out, LEFT);
  out[CH.G] = gA + (gB - gA) * u;
  out[CH.HOLD] = holdA === holdB ? holdA : holdB > holdA ? (u > 0.96 ? 1 : 0) : u < 0.04 ? 1 : 0;
}

/** Metres the hips travel over the planted front foot in a full blow. */
export const DRIVE = 0.17;

/** How far the body may travel past a planted foot before the foot has to glide along. */
const FRONT_LIMIT = 0.2;
const REAR_LIMIT = -0.5;
const glide = (landed: number, now: number, brakes: boolean) =>
  Math.max(now, brakes ? Math.min(landed, FRONT_LIMIT) : Math.min(landed, REAR_LIMIT));

/** Fills CH.L with the spot the left hand holds, so that free and gripping poses can blend. */
function placeLeftHand(p: Pose): void {
  if (p[CH.HOLD] < 0.5) return;
  for (let i = 0; i < 3; i++) p[CH.L + i] = p[CH.R + i] - p[CH.D + i] * p[CH.G];
}

function applyBlade(p: Pose, dir: V3 | undefined, edge: V3 | undefined, s: Side): void {
  if (dir) {
    p.set(dir, s.d);
    normalizeAt(p, s.d);
  }
  const e = edge ?? (dir ? restEdge(p, s.d) : null);
  if (e) p.set(e, s.e);
  edgeSquareToBlade(p, s);
}

function applyKick(p: Pose, foot: V3 | null | undefined, o: number, weight: number): void {
  if (foot) p.set(foot, o);
  if (foot !== undefined) p[weight] = foot ? 1 : 0;
}

export function applyKey(p: Pose, k: PoseKey): void {
  if (k.r) p.set(k.r, CH.R);
  applyBlade(p, k.d, k.e, RIGHT);
  if (k.ld || armed(p, CH.LD)) applyBlade(p, k.ld, k.le, LEFT);
  if (k.l) p.set(k.l, CH.L);
  applyKick(p, k.fl, CH.KL, CH.WL);
  applyKick(p, k.fr, CH.KR, CH.WR);
  p[CH.OR] = k.or ?? p[CH.OR];
  p[CH.OL] = k.ol ?? p[CH.OL];
  if (k.g !== undefined) {
    p[CH.HOLD] = k.g === null ? 0 : 1;
    if (k.g !== null) p[CH.G] = k.g;
  }
  p[CH.S] = k.s ?? p[CH.S];
  p[CH.SPIN] = k.spin ?? p[CH.SPIN];
  p[CH.TW] = k.tw ?? p[CH.TW];
  p[CH.LN] = k.ln ?? p[CH.LN];
  p[CH.SD] = k.sd ?? p[CH.SD];
  p[CH.Y] = k.y ?? p[CH.Y];
  p[CH.Z] = k.z ?? p[CH.Z];
  p[CH.ER] = k.er ?? p[CH.ER];
  p[CH.EL] = k.el ?? p[CH.EL];
  placeLeftHand(p);
}

/** Physical side of an attack, which turns the authored key poses into a swing with weight behind it. */
export interface Swing {
  /** 0 = a dagger, 1 = a sledgehammer. */
  mass: number;
  /** Right hand to tip and to butt, in metres. */
  blade: number;
  butt: number;
  /** Moment the game counts the hit; the weapon is made to arrive exactly then. */
  contact: number;
  /** Standing moves push off the ground, airborne ones cannot. */
  grounded: boolean;
  pair?: Pair;
}

const _a = new Float64Array(TRACKED);
const _b = new Float64Array(TRACKED);
/** Hump that rises from t0 to t1, holds, and falls from t2 to t3. */
export const hump = (t: number, t0: number, t1: number, t2: number, t3: number) =>
  smooth((t - t0) / (t1 - t0)) * (1 - smooth((t - t2) / (t3 - t2)));

interface FootSpan {
  from: number;
  to: number;
  x: number;
  z: number;
  /** Last step of the lead foot: it stops the lunge and stays in front of the hips. */
  brakes?: boolean;
}

/** A move with its phases resolved to seconds, ready to be sampled at any time. */
export class PoseTrack {
  public readonly duration: number;
  private readonly times: number[];
  private readonly values: Pose[] = [];
  private readonly slopes: Pose[] = [];
  private readonly feet: Record<Foot, FootSpan[]> = { L: [], R: [] };
  private readonly stance: Stance;
  private readonly def: AttackDef | null;
  private readonly swing: Swing | null;
  /** Striking limb on the way to each key. */
  private readonly strikes: Strike[] = [];
  /** How far in front of the hips the weapon strikes at the moment of contact. */
  public readonly reach: number = 0;
  private followEnd = 0;
  /** Moment the weapon is drawn back farthest, that pose, and the pose of the blow. */
  private loaded = 0;
  private coilPose: Pose | null = null;
  private blowPose: Pose | null = null;
  /** Clock of the pose over the clock of the game: quick to draw back, a breath of stillness, the blow, and a stop where it ends. */
  private readonly clock: { t: number; at: number; slope: number }[] = [];

  constructor(move: Move, start: Pose, ready: Pose, stance: Stance, def: AttackDef | null, swing: Swing | null = null) {
    this.def = def;
    this.swing = swing;
    this.stance = stance;
    this.duration = def ? def.duration : 1;
    const end = move.clip ? 1 : 3;
    const keys = [...move.keys];
    if (keys[0].at > 0) keys.unshift({ at: 0 });
    if (!move.hold && keys[keys.length - 1].at < end) keys.push({ at: end });
    this.times = keys.map((k) => this.seconds(k.at, move.clip === true));

    const cur = start.slice();
    let strike = move.strike ?? 'right';
    keys.forEach((k, i) => {
      if (i === keys.length - 1 && k.at === end && !k.r && !k.d && !move.hold) {
        const turns = Math.round(cur[CH.SPIN] / 360) * 360;
        cur.set(ready);
        cur[CH.SPIN] = turns;
      } else applyKey(cur, k);
      this.values.push(cur.slice());
      this.strikes.push((strike = k.strike ?? strike));
    });
    this.leadIntoKicks();
    this.buildSlopes();
    if (!move.thrust) {
      const from = move.clip ? 0 : 0.5;
      const to = move.clip ? 1.1 : 2.15;
      keys.forEach((k, i) => {
        if (k.at < from || k.at >= to || knuckled(swing?.pair)) return;
        if (k.d && !k.e) this.alignEdgeToCut(i, k.at < 1 || move.clip === true, RIGHT);
        if (k.ld && !k.le) this.alignEdgeToCut(i, k.at < 1 || move.clip === true, LEFT);
      });
    }

    // Everything shifts together so that the blow lands when the game says it does
    const warp = def && swing && !move.clip ? this.arriveOnTime(move) : (t: number) => t;
    for (const [foot, a, b, x, z] of move.steps ?? []) {
      this.feet[foot].push({ from: warp(this.seconds(a, move.clip === true)), to: warp(this.seconds(b, move.clip === true)), x, z });
    }
    if (def && swing && !move.clip) {
      this.reach = this.strikeAt(swing.contact) + this.drive(swing.contact) * DRIVE;
      this.followEnd = warp(this.seconds(1.85, false));
      this.findLoadedPose();
      this.setClock();
    }
    for (const spans of [this.feet.L, this.feet.R]) {
      const last = spans[spans.length - 1];
      if (last && last.z > 0) last.brakes = true;
    }
    if (def && !move.hold) this.stepBackToStance();
  }

  /** While a foot is not kicking, its channel waits where the next kick begins or the last one ended. */
  private leadIntoKicks(): void {
    const { values } = this;
    for (const [o, w] of [[CH.KL, CH.WL], [CH.KR, CH.WR]]) {
      values.forEach((v, i) => {
        if (v[w] > 0) return;
        const near = [values[i + 1], values[i - 1]].find((n) => n?.[w] > 0);
        if (near) v.set(v3(near, o), o);
      });
    }
  }

  /** The limb that does the hitting at `t` seconds. */
  public strikeOf(t: number): Strike {
    return this.strikes[this.segment(t) + 1] ?? this.strikes[0];
  }

  /** Forward distance of the striking part. */
  private strikeAt(t: number): number {
    this.samplePath(t, _a);
    const { blade, butt, pair } = this.swing!;
    const lean = _a[CH.LN] * 0.75;
    const strike = this.strikeOf(t);
    const spin = (_a[CH.SPIN] * Math.PI) / 180;
    const cos = Math.cos(spin);
    const sin = Math.sin(spin);
    const ahead = (x: number, z: number) => z * cos + x * sin;
    if (strike === 'footL') return ahead(_a[CH.KL], _a[CH.KL + 2]) * _a[CH.WL] + 0.08;
    if (strike === 'footR') return ahead(_a[CH.KR], _a[CH.KR + 2]) * _a[CH.WR] + 0.08;
    if (strike === 'shield' || strike === 'arm') return ahead(_a[CH.L], _a[CH.L + 2] + lean) + 0.06;
    if (strike === 'shoulder') {
      const turn = (_a[CH.TW] * Math.PI) / 180;
      return ahead(-Math.cos(turn) * 0.22, Math.sin(turn) * 0.22 + lean) + 0.12;
    }
    const { hand, d } = strike === 'left' ? LEFT : RIGHT;
    if (knuckled(pair)) return ahead(_a[hand], _a[hand + 2] + lean) + (pair === 'punch' ? blade : 0.1);
    const n = Math.hypot(_a[d], _a[d + 1], _a[d + 2]) || 1;
    const length = strike === 'butt' ? _a[CH.S] - butt : blade + _a[CH.S];
    return ahead(_a[hand] + (_a[d] / n) * length, _a[hand + 2] + lean + (_a[d + 2] / n) * length);
  }

  /** Moves the keys around the blow, leaving start and end alone. Returns the same shift for the footwork. */
  private arriveOnTime(move: Move): (t: number) => number {
    const def = this.def!;
    const { contact } = this.swing!;
    const from = def.windup * 0.9;
    const to = this.seconds(1.8, false);
    let best = -9;
    for (let t = from; t <= to; t += 0.004) best = Math.max(best, this.strikeAt(t));
    let arrival = from;
    while (arrival < to && this.strikeAt(arrival) < best * (move.thrust ? 0.96 : 0.99)) arrival += 0.002;
    // The hand follows its target about half a frame late, which matters most for a point
    const shift = contact + (move.thrust ? -0.012 : 0) - arrival;
    const start = def.windup * 0.35;
    const end = def.activeEnd + (def.duration - def.activeEnd) * 0.35;
    const warp = (t: number) => t + shift * hump(t, start * 0.4, def.windup * 0.75, arrival, end);
    for (let i = 0; i < this.times.length; i++) this.times[i] = warp(this.times[i]);
    this.buildSlopes();
    return warp;
  }

  private findLoadedPose(): void {
    const { contact } = this.swing!;
    const s = this.strikeOf(contact) === 'left' ? LEFT : RIGHT;
    const blow = createPose();
    const p = createPose();
    this.samplePath(contact, blow);
    let far = 0;
    for (let t = contact - 0.06; t > this.def!.windup * 0.4; t -= 0.004) {
      this.samplePath(t, p);
      const hand = Math.hypot(p[s.hand] - blow[s.hand], p[s.hand + 1] - blow[s.hand + 1], p[s.hand + 2] - blow[s.hand + 2]);
      const blade = Math.hypot(p[s.d] - blow[s.d], p[s.d + 1] - blow[s.d + 1], p[s.d + 2] - blow[s.d + 2]);
      const away = hand + blade * 0.35 + Math.abs(p[CH.TW] - blow[CH.TW]) / 90;
      if (away <= far * 1.02) continue;
      far = away;
      this.loaded = t;
    }
    this.samplePath(this.loaded, p);
    this.coilPose = p;
    this.blowPose = blow;
  }

  private setClock(): void {
    const { mass, contact } = this.swing!;
    const { duration, isHeavy } = this.def!;
    const L = this.loaded;
    const rest = Math.max(0, duration - this.followEnd);
    const still = Math.min((contact - L) * 0.3, (isHeavy ? 0.075 : 0.04) + 0.045 * mass);
    const stop = Math.min(rest * 0.3, (isHeavy ? 0.1 : 0.05) + 0.06 * mass);
    const points: [number, number][] = [];
    const marks: [number, number][] = [
      [0, 0], [L * 0.85, L * 0.96], [L + still, L + (contact - L) * 0.15], [contact, contact],
      [this.followEnd, this.followEnd], [this.followEnd + stop, this.followEnd + stop * 0.2], [duration, duration],
    ];
    for (const [t, at] of marks) {
      const last = points[points.length - 1];
      if (!last || (t > last[0] + 1e-3 && at >= last[1])) points.push([t, at]);
    }
    const pace = points.slice(1).map(([t, at], i) => (at - points[i][1]) / (t - points[i][0]));
    points.forEach(([t, at], i) => {
      const a = pace[i - 1] ?? pace[i];
      const b = pace[i] ?? a;
      this.clock.push({ t, at, slope: a + b > 0 ? (2 * a * b) / (a + b) : 0 });
    });
  }

  private poseTime(t: number): number {
    const { clock } = this;
    const last = clock[clock.length - 1];
    if (!last || t <= 0 || t >= last.t) return t;
    let i = 0;
    while (t >= clock[i + 1].t) i++;
    const a = clock[i];
    const b = clock[i + 1];
    const h = b.t - a.t;
    const u = (t - a.t) / h;
    const v = 1 - u;
    return a.at * v * v * (1 + 2 * u) + b.at * u * u * (3 - 2 * u) + a.slope * h * u * v * v - b.slope * h * u * u * v;
  }

  /** 0..1 how far the hips have been driven over the front foot. */
  public drive(t: number): number {
    const { swing, def } = this;
    if (!swing || !def || !swing.grounded) return 0;
    const c = swing.contact;
    return hump(t, c - 0.15, c - 0.005, def.activeEnd + 0.02, def.activeEnd + (def.duration - def.activeEnd) * 0.75);
  }

  private seconds(at: number, clip: boolean): number {
    const def = this.def;
    if (clip || !def) return at * this.duration;
    if (at <= 1) return at * def.windup;
    if (at <= 2) return def.windup + (at - 1) * (def.activeEnd - def.windup);
    return def.activeEnd + (at - 2) * (def.duration - def.activeEnd);
  }

  /** Both feet gather under the hips one after the other while the weapon recovers. */
  private stepBackToStance(): void {
    const def = this.def!;
    const rec = def.duration - def.activeEnd;
    let start = def.activeEnd + rec * 0.35;
    const order: Foot[] = ['L', 'R'];
    const off = (f: Foot) => {
      const last = this.feet[f][this.feet[f].length - 1];
      return last ? Math.abs(last.z - this.stance[f][1]) : 0;
    };
    order.sort((a, b) => off(b) - off(a));
    for (const f of order) {
      if (!this.feet[f].length) continue;
      const last = this.feet[f][this.feet[f].length - 1];
      const from = Math.max(start, last.to + 0.02);
      this.feet[f].push({ from, to: Math.min(def.duration, from + rec * 0.36), x: this.stance[f][0], z: this.stance[f][1] });
      start = from + rec * 0.26;
    }
  }

  /** Monotone tangents: hands glide through keys, never overshoot them, and stop where a motion turns around. */
  private buildSlopes(): void {
    const n = this.times.length;
    for (let i = 0; i < n; i++) {
      const m = createPose();
      if (i === 0 && this.def) {
        // Attacks flow out of a pose already in motion, so the windup may start at speed
        const h = this.times[1] - this.times[0] || 1e-4;
        for (let c = 0; c < TRACKED; c++) m[c] = (this.values[1][c] - this.values[0][c]) / h;
      }
      if (i > 0 && i < n - 1) {
        const h0 = this.times[i] - this.times[i - 1] || 1e-4;
        const h1 = this.times[i + 1] - this.times[i] || 1e-4;
        for (let c = 0; c < TRACKED; c++) {
          const s0 = (this.values[i][c] - this.values[i - 1][c]) / h0;
          const s1 = (this.values[i + 1][c] - this.values[i][c]) / h1;
          if (s0 * s1 <= 0) continue;
          const w0 = 2 * h1 + h0;
          const w1 = h1 + 2 * h0;
          m[c] = (w0 + w1) / (w0 / s0 + w1 / s1);
        }
      }
      this.slopes[i] = m;
    }
  }

  private alignEdgeToCut(i: number, lookAhead: boolean, s: Side): void {
    const tip = (t: number): V3 => {
      const p = createPose();
      this.samplePath(t, p);
      normalizeAt(p, s.d);
      return [p[s.hand] + p[s.d] * 1.1, p[s.hand + 1] + p[s.d + 1] * 1.1, p[s.hand + 2] + p[s.d + 2] * 1.1];
    };
    const t = this.times[i];
    const next = this.times[i + 1] ?? t;
    const prev = this.times[i - 1] ?? t;
    const a = tip(lookAhead ? t : t - (t - prev) * 0.35);
    const b = tip(t + (next - t) * (lookAhead ? 0.6 : 0.35));
    const v = this.values[i];
    const move: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const along = move[0] * v[s.d] + move[1] * v[s.d + 1] + move[2] * v[s.d + 2];
    const e: V3 = [move[0] - along * v[s.d], move[1] - along * v[s.d + 1], move[2] - along * v[s.d + 2]];
    if (Math.hypot(e[0], e[1], e[2]) < 0.05) return;
    v.set(e, s.e);
    edgeSquareToBlade(v, s);
  }

  private segment(t: number): number {
    let i = 0;
    while (i < this.times.length - 2 && t >= this.times[i + 1]) i++;
    return i;
  }

  private samplePath(t: number, out: Float64Array): number {
    const i = this.segment(t);
    const h = this.times[i + 1] - this.times[i] || 1e-4;
    const u = clamp((t - this.times[i]) / h, 0, 1);
    const u2 = u * u;
    const u3 = u2 * u;
    const a = 2 * u3 - 3 * u2 + 1;
    const b = (u3 - 2 * u2 + u) * h;
    const c = 3 * u2 - 2 * u3;
    const d = (u3 - u2) * h;
    const p0 = this.values[i];
    const p1 = this.values[i + 1];
    const m0 = this.slopes[i];
    const m1 = this.slopes[i + 1];
    for (let k = 0; k < TRACKED; k++) out[k] = p0[k] * a + m0[k] * b + p1[k] * c + m1[k] * d;
    return u;
  }

  /** Hands, blade and torso at `t` seconds. */
  public sample(seconds: number, out: Pose): void {
    const t = this.poseTime(seconds);
    const i = this.segment(t);
    const u = this.samplePath(t, out);
    if (this.swing && this.def) this.addWeight(t, out);
    normalizeAt(out, CH.D);
    const a = this.values[i];
    const b = this.values[i + 1];
    blendEdge(a, b, smooth(u), out, RIGHT);
    if (armed(a, CH.LD) && armed(b, CH.LD)) {
      normalizeAt(out, CH.LD);
      blendEdge(a, b, smooth(u), out, LEFT);
    }
    const ha = a[CH.HOLD];
    const hb = b[CH.HOLD];
    if (ha !== hb) {
      out[CH.G] = ha > 0.5 ? a[CH.G] : b[CH.G];
      out[CH.HOLD] = hb > ha ? (u > 0.97 ? 1 : 0) : u < 0.03 ? 1 : 0;
    } else {
      out[CH.HOLD] = ha;
    }
    placeLeftHand(out);
  }

  /**
   * The kinetic chain: legs and hips start the blow, shoulders follow, hands after them, and the weapon trails
   * until it whips through at the moment of contact. Heavy weapons pull the body around in return.
   */
  private addWeight(t: number, out: Pose): void {
    const def = this.def!;
    const { mass, contact: c, grounded, pair } = this.swing!;
    const swung = this.strikeOf(c) === 'left' ? LEFT : RIGHT;
    const strike = hump(t, c - 0.2, c - 0.11, c - 0.03, c + 0.05);
    if (strike > 0.001) {
      this.samplePath(t + strike * (0.022 + 0.018 * mass), _a);
      for (const k of [CH.TW, CH.LN, CH.SD, CH.Y]) out[k] = _a[k];
    }
    const trail = hump(t, c - 0.17, c - 0.08, c - 0.07, c - 0.004);
    if (trail > 0.001) {
      this.samplePath(t - trail * (0.014 + 0.016 * mass), _a);
      for (let k = 0; k < 3; k++) {
        out[CH.D + k] = _a[CH.D + k];
        out[CH.LD + k] = _a[CH.LD + k];
      }
    }

    // How fast the weapon is turning, to know how hard it pulls
    this.samplePath(t - 0.012, _a);
    this.samplePath(t + 0.012, _b);
    const { hand, d } = swung;
    const spin = knuckled(pair) ? 0 : Math.hypot(_b[d] - _a[d], _b[d + 1] - _a[d + 1], _b[d + 2] - _a[d + 2]) / 0.024;
    const pull = clamp(spin / 16, 0, 1) * mass;
    out[CH.SD] -= out[d] * 0.085 * pull;
    out[CH.LN] -= out[d + 2] * 0.05 * pull;

    // Weapon and shoulders swing past the end of the stroke and come back
    const kick = dampedKick(t, this.followEnd, 0.2 + 0.1 * mass) * (0.3 + 0.35 * mass);
    if (kick !== 0) {
      this.samplePath(c + 0.07, _a);
      this.samplePath(this.followEnd, _b);
      const add = (k: number, amount: number, max: number) => {
        out[k] += clamp((_b[k] - _a[k]) * amount, -max, max) * kick;
      };
      for (let k = 0; k < 3; k++) {
        add(d + k, 0.5, 0.35);
        add(hand + k, 0.3, 0.07);
      }
      add(CH.TW, 0.4, 9);
      add(CH.LN, 0.3, 0.05);
    }
    // Drawn back farther than a drill would show it, so that the blow can be read and has a way to come
    const { coilPose: coil, blowPose: blow, loaded } = this;
    const back = coil && blow ? hump(t, loaded * 0.15, loaded * 0.9, loaded + (c - loaded) * 0.1, c - 0.02) : 0;
    if (back > 0.001) {
      const far = (def.isHeavy ? 0.24 : 0.16) + 0.1 * mass;
      const add = (k: number, amount: number, max: number) => {
        out[k] += clamp((coil![k] - blow![k]) * amount, -max, max) * back;
      };
      for (let k = 0; k < 3; k++) add(hand + k, far * 0.55, 0.09);
      add(CH.TW, far, 16);
      add(CH.LN, far, 0.06);
      add(CH.SD, far, 0.04);
    }
    if (!grounded) return;
    const hard = def.isHeavy ? 1.5 : 1;
    // Sink and sit back into the rear leg, then drive up and over the front one
    const load = hump(t, 0, def.windup * 0.7, c - 0.15, c - 0.05);
    out[CH.Z] += this.drive(t) * DRIVE - load * (0.06 + 0.06 * mass) * hard;
    out[CH.Y] -= load * (0.02 + 0.025 * mass) * hard + hump(t, c - 0.02, c + 0.045, c + 0.09, def.activeEnd + 0.2) * (0.028 + 0.035 * mass) * hard;
    // Comes up a little too far before the stance settles
    const end = (def.duration - t) / 0.2;
    if (end < 1) out[CH.Y] += Math.sin(clamp(end, 0, 1) * Math.PI) * (0.012 + 0.012 * mass);
  }

  /** Metres the engine has carried the fighter forward by `t`, at scale 1. */
  private travel(t: number, speed: number): number {
    if (!this.def) return 0;
    const start = this.def.windup * 0.5;
    return Math.max(0, Math.min(t, this.def.activeEnd) - start) * speed;
  }

  /**
   * Where a foot is relative to the hips. A planted foot stays put in the world while the lunge carries the
   * body over it. `speed` is the lunge speed at scale 1.
   */
  public footAt(foot: Foot, t: number, speed: number, out: V3): void {
    let x = this.stance[foot][0];
    let z = this.stance[foot][1];
    let since = 0;
    let brakes = false;
    for (const s of this.feet[foot]) {
      if (t < s.from) break;
      const z0 = glide(z, z - (this.travel(s.from, speed) - this.travel(since, speed)), brakes);
      if (t < s.to) {
        const u = (t - s.from) / (s.to - s.from);
        const w = smooth(u);
        const dist = Math.hypot(s.x - x, s.z - z0);
        out[0] = x + (s.x - x) * w;
        out[2] = z0 + (s.z - z0) * w;
        out[1] = Math.sin(u * Math.PI) * (this.def?.isHeavy ? Math.min(0.2, 0.04 + dist * 0.2) : Math.min(0.15, 0.03 + dist * 0.15));
        return;
      }
      x = s.x;
      z = s.z;
      since = s.to;
      brakes = s.brakes === true;
    }
    out[0] = x;
    out[1] = 0;
    out[2] = glide(z, z - (this.travel(t, speed) - this.travel(since, speed)), brakes);
  }
}
