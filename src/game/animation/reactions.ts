import { CH, LEFT, Pose, POSE_SIZE, RIGHT, createPose, dampedKick, knuckled, smooth } from './poseTrack';
import type { Pair, Stance } from './poseTrack';

export type HitLevel = 'high' | 'mid' | 'low';

export interface ReactionInput {
  /** Seconds since the blow landed, and the same as a fraction of the whole reaction. */
  sec: number;
  t: number;
  power: number;
  /** Where the blow came from: +1 = the fighter's right, -1 = left. */
  side: number;
  level: HitLevel;
  back: boolean;
  ready: Pose;
  guard: Pose;
  tired: Pose;
  stance: Stance;
  /** Grip to tip in metres, to keep a dropping point out of the floor. */
  blade: number;
  /** Length behind the right hand: long shafts have to pass beside the body. */
  butt: number;
  pair?: Pair;
}

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** A shove that peaks at 1 after `peak` seconds and dies away slowly, like a body with some give in it. */
const jolt = (sec: number, delay: number, peak: number) => {
  const u = (sec - delay) / peak;
  return u <= 0 ? 0 : u * Math.exp(1 - u);
};

const toward = (p: Pose, o: number, x: number, y: number, z: number, u: number) => {
  p[o] = lerp(p[o], x, u);
  p[o + 1] = lerp(p[o + 1], y, u);
  p[o + 2] = lerp(p[o + 2], z, u);
};

function swingWeapon(p: Pose, degrees: number, droop: number): void {
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (const o of [CH.D, CH.E, CH.LD, CH.LE]) {
    const x = p[o];
    const z = p[o + 2];
    p[o] = x * c + z * s;
    p[o + 2] = z * c - x * s;
  }
  p[CH.D + 1] -= droop;
  const n = Math.hypot(p[CH.D], p[CH.D + 1], p[CH.D + 2]) || 1;
  for (let i = 0; i < 3; i++) p[CH.D + i] /= n;
}

/** Tilts a dropping weapon back up until its point clears the ground. */
export function clearFloor(p: Pose, blade: number): void {
  const rise = Math.sqrt(Math.max(0.03, 0.2 - p[CH.LN] ** 2 - p[CH.SD] ** 2));
  for (const { hand, d } of [RIGHT, LEFT]) {
    const height = p[CH.Y] + rise + p[hand + 1];
    const low = -clamp((height - 0.1) / (blade + p[CH.S]), 0, 0.95);
    if (p[d + 1] >= low) continue;
    const flat = Math.hypot(p[d], p[d + 2]) || 1e-3;
    const k = Math.sqrt(1 - low * low) / flat;
    p[d] *= k;
    p[d + 1] = low;
    p[d + 2] *= k;
  }
}

/** Reactions are written for the right hand: an axe in the left mirrors it by `u`, fists stay turned as in the stance. */
export function dressPair(p: Pose, pair: Pair | undefined, ready: Pose, u = 1): void {
  if (knuckled(pair)) {
    p.set(ready.subarray(CH.D, CH.D + 6), CH.D);
    p.set(ready.subarray(CH.LD, CH.LD + 6), CH.LD);
  } else if (pair === 'twin') {
    for (let i = 0; i < 6; i++) p[CH.LD + i] = lerp(ready[CH.LD + i], p[CH.D + i] * (i % 3 === 0 ? -1 : 1), u);
  }
}

function letGo(p: Pose): void {
  p[CH.HOLD] = 0;
}

/** Struck clean: the hips go first, chest and head trail behind, then the fighter finds the stance again. */
export function writeHit(p: Pose, i: ReactionInput): void {
  const { sec, side, ready } = i;
  const a = 0.72 + 0.63 * i.power;
  const push = i.back ? 1 : -1;
  const pz = push * (1 - 0.4 * Math.abs(side));
  const px = -side;
  const hurt = smooth(sec / 0.07) * (1 - smooth((i.t - 0.48) / 0.52));
  const hips = jolt(sec, 0, 0.06) * a;
  const chest = jolt(sec, 0.02, 0.09) * a;
  const head = jolt(sec, i.level === 'high' ? 0 : 0.05, 0.07) * a;
  const arms = jolt(sec, 0.04, 0.11) * a;

  // What is left once the shock has passed: a hunched body that has to pull itself together
  const slump = hurt * smooth((sec - 0.1) / 0.16) * (0.5 + 0.5 * i.power);

  p.set(ready);
  if (i.level === 'high') {
    p[CH.Z] += pz * 0.06 * hips;
    p[CH.LN] += pz * 0.21 * chest + 0.15 * slump;
    p[CH.SD] += px * 0.13 * chest;
    p[CH.Y] -= 0.05 * hurt * a;
    p[CH.TW] += side * 42 * chest;
    p[CH.HX] = px * 0.12 * head;
    p[CH.HZ] = pz * 0.11 * head;
  } else if (i.level === 'mid') {
    // Folds over the blow: hips are knocked back while head and shoulders are still arriving
    p[CH.Z] += pz * 0.17 * hips;
    p[CH.LN] += i.back ? -0.17 * chest : 0.2 * chest + 0.13 * slump;
    p[CH.SD] += px * 0.09 * chest + side * 0.05 * hurt;
    p[CH.Y] -= 0.1 * hurt * a;
    p[CH.TW] += side * 32 * chest;
    p[CH.HZ] = -pz * 0.07 * head;
    p[CH.HX] = px * 0.05 * head;
  } else {
    // The leg is taken away and the body drops onto that side
    p[CH.Z] += pz * 0.05 * hips;
    p[CH.Y] -= 0.17 * hurt * a;
    p[CH.SD] += side * 0.17 * chest;
    p[CH.LN] += 0.16 * hurt * a;
    p[CH.TW] -= side * 18 * chest;
    p[CH.HX] = side * 0.06 * head;
  }

  p[CH.HZ] += 0.05 * slump;
  p[CH.Y] -= 0.035 * slump;
  p[CH.LOOSE] = hurt * (0.55 + 0.35 * i.power);

  // Arms go slack and swing after the body
  const slack = hurt * (0.45 + 0.5 * i.power);
  toward(p, CH.R, 0.33, -0.4, 0.2, slack);
  p[CH.R] += -px * 0.07 * arms;
  p[CH.R + 1] += 0.1 * jolt(sec, 0.03, 0.07) * i.power;
  p[CH.R + 2] -= pz * 0.16 * arms;
  p[CH.ER] = lerp(p[CH.ER], 0.35, slack);
  const long = i.butt > 0.5;
  if (long) {
    // A long shaft stays upright beside the body, clear of the rival
    toward(p, CH.D, 0.3, 0.93, 0.12, slack);
  } else {
    // The longer the blade, the further it falls to the side, or it would stick out through the rival
    const aside = smooth((i.blade - 0.8) / 0.5);
    toward(p, CH.D, lerp(0.55, 0.84, aside), lerp(-0.42, -0.5, aside), lerp(0.62, 0.22, aside), Math.min(1, slack * lerp(0.8, 1.4, aside)));
  }
  if (long) p[CH.R] = lerp(p[CH.R], 0.42, slack);
  swingWeapon(p, side * (long ? 14 : 46) * arms, 0);
  if (i.power > 0.55 || p[CH.HOLD] < 0.5) {
    letGo(p);
    const cradle = i.level === 'mid' && (!i.pair || i.pair === 'fists') ? smooth((sec - 0.12) / 0.14) * hurt : 0;
    toward(p, CH.L, -0.34, -0.3, 0.14, slack);
    p[CH.L] -= 0.1 * arms * (1 - cradle);
    p[CH.L + 1] += 0.22 * arms * (1 - cradle);
    p[CH.L + 2] -= pz * 0.16 * arms;
    toward(p, CH.L, -0.04, -0.34, 0.24, cradle * 0.85);
    p[CH.EL] = lerp(p[CH.EL], 0.4, slack);
  }
  // Rises a touch too far before the stance settles
  p[CH.Y] += 0.018 * Math.sin(clamp((i.t - 0.78) / 0.22, 0, 1) * Math.PI);
  dressPair(p, i.pair, ready, hurt);
  clearFloor(p, i.blade);
}

/** Guard knocked back into the body, then pushed out firm again. */
export function writeBlockHit(p: Pose, i: ReactionInput): void {
  const a = 0.85 + 0.75 * i.power;
  const give = jolt(i.sec, 0, 0.05) * a * (1 - smooth((i.t - 0.55) / 0.45));
  const late = jolt(i.sec, 0.025, 0.06) * a * (1 - smooth((i.t - 0.6) / 0.4));
  const firm = Math.sin(clamp((i.t - 0.6) / 0.4, 0, 1) * Math.PI);
  p.set(i.guard);
  p[CH.R + 2] -= 0.15 * give;
  p[CH.R + 1] += 0.04 * give;
  p[CH.L + 2] -= 0.17 * give;
  p[CH.TW] += i.side * 20 * late + 5 * late;
  p[CH.LN] -= 0.13 * late - 0.04 * firm;
  p[CH.Z] -= 0.1 * late;
  p[CH.Y] -= 0.08 * give + 0.02 * firm;
  p[CH.SD] -= i.side * 0.06 * late;
  p[CH.HZ] = 0.035 * late;
  swingWeapon(p, i.side * 14 * give, -0.16 * give);
}

/** Own weapon beaten aside: it flies up and back, dragging the arm and opening the chest. */
export function writeRecoil(p: Pose, i: ReactionInput): void {
  const back = 1 - smooth((i.t - 0.42) / 0.58);
  const fling = smooth(i.sec / 0.075) * back;
  const whip = dampedKick(i.sec, 0.075, 0.2) * back;
  const step = jolt(i.sec, 0.02, 0.11);
  p.set(i.ready);
  letGo(p);
  toward(p, CH.R, 0.4, 0.13, 0.05, fling);
  p[CH.R + 1] += 0.08 * whip;
  p[CH.R + 2] -= 0.08 * whip;
  toward(p, CH.D, 0.6, 0.72 - 0.25 * whip, -0.34 - 0.5 * whip, fling);
  toward(p, CH.E, 0.3, -0.3, 0.9, fling);
  const n = Math.hypot(p[CH.D], p[CH.D + 1], p[CH.D + 2]) || 1;
  for (let k = 0; k < 3; k++) p[CH.D + k] /= n;
  toward(p, CH.L, -0.42, -0.12, 0.22, fling);
  p[CH.ER] = lerp(p[CH.ER], 0.5, fling);
  p[CH.EL] = lerp(p[CH.EL], 0.4, fling);
  p[CH.TW] = lerp(p[CH.TW], 40, fling) + 10 * whip;
  p[CH.LN] = lerp(p[CH.LN], -0.09, fling) - 0.05 * whip;
  p[CH.SD] += 0.06 * fling;
  p[CH.Z] -= 0.08 * step;
  p[CH.Y] -= 0.05 * fling;
  p[CH.HZ] = 0.04 * step;
  dressPair(p, i.pair, i.ready, fling);
}

/** Long parried state: thrown back, then folding forward and reeling from foot to foot. */
export function writeStagger(p: Pose, i: ReactionInput): void {
  const { sec } = i;
  const blow = jolt(sec, 0, 0.1);
  const fold = smooth((sec - 0.14) / 0.4);
  const w = sec * 5.4;
  const tire = 0.75 + 0.25 * Math.exp(-sec);
  const roll = Math.sin(w) * tire * fold;
  const rock = Math.sin(w * 0.72 + 2.4) * tire * fold;
  p.set(i.tired);
  letGo(p);
  p[CH.S] = 0;
  p[CH.Y] = 0.8 - 0.05 * fold - 0.06 * roll * roll - 0.03 * Math.max(0, rock);
  p[CH.Z] = -0.12 * blow + 0.1 * rock;
  p[CH.LN] = -0.2 * blow + fold * (0.17 + 0.12 * rock);
  p[CH.SD] = 0.15 * roll;
  p[CH.TW] = 30 * blow + fold * (12 + 22 * roll);
  // The head arrives late at every change of direction
  p[CH.HX] = 0.07 * Math.sin(w - 0.9) * fold;
  p[CH.HZ] = 0.05 * blow + 0.03 * fold;
  p[CH.LOOSE] = 0.65 * smooth(sec / 0.06);
  const drop = smooth(sec / 0.32);
  const long = i.butt > 0.5;
  p[CH.R] = lerp(0.42, long ? 0.42 : 0.35, drop) + 0.03 * roll;
  p[CH.R + 1] = lerp(0.05, -0.43, drop);
  p[CH.R + 2] = lerp(0.05, 0.16, drop) - 0.1 * roll;
  p[CH.D] = lerp(long ? 0.2 : 0.6, long ? 0.04 + 0.08 * roll : 0.5 + 0.22 * roll, drop);
  p[CH.D + 1] = lerp(0.7, -0.45, drop);
  p[CH.D + 2] = lerp(-0.4, 0.74, drop);
  const n = Math.hypot(p[CH.D], p[CH.D + 1], p[CH.D + 2]);
  for (let k = 0; k < 3; k++) p[CH.D + k] /= n;
  p[CH.E] = 0;
  p[CH.E + 1] = -p[CH.D + 2];
  p[CH.E + 2] = p[CH.D + 1];
  p[CH.L] = -0.4 - 0.03 * roll;
  p[CH.L + 1] = lerp(0.02, -0.24, drop) + 0.12 * Math.max(0, roll);
  p[CH.L + 2] = 0.24 + 0.05 * rock;
  p[CH.ER] = 0.3;
  p[CH.EL] = 0.45;
  dressPair(p, i.pair, i.ready);
  clearFloor(p, i.blade);
}

/** Where the feet would like to be, relative to the hips; the planter turns this into steps. */
export function reactionFeet(p: Pose, stance: Stance, spread: number, shiftX: number, shiftZ: number): void {
  const { L, R } = stance;
  p[CH.FL] = L[0] * 1.1 + shiftX;
  p[CH.FL + 1] = 0;
  p[CH.FL + 2] = L[1] * spread + shiftZ;
  p[CH.FR] = R[0] * 1.1 + shiftX;
  p[CH.FR + 1] = 0;
  p[CH.FR + 2] = R[1] * spread + shiftZ;
}

// ---------------------------------------------------------------- Getting up

interface Row {
  at: number;
  y: number;
  ln: number;
  sd?: number;
  tw?: number;
  lie: number;
  r: number[];
  d: number[];
  l: number[];
  /** Foot on the side of the kneeling leg, then the one that plants first. */
  knee: number[];
  plant: number[];
  hz?: number;
}

const FROM_BACK: Row[] = [
  { at: 0, y: 0.15, ln: -0.43, lie: 1, r: [0.46, -0.17, 0.1], d: [0.72, 0.02, 0.69], l: [-0.44, -0.17, 0.04], knee: [0.15, 0, 0.72], plant: [0.17, 0, 0.5] },
  // Curls up over the left elbow, one knee drawn in
  { at: 0.17, y: 0.16, ln: -0.3, sd: -0.16, tw: -14, lie: 0.85, r: [0.44, -0.1, 0.24], d: [0.2, 0.14, 0.97], l: [-0.34, -0.36, -0.06], knee: [0.15, 0, 0.56], plant: [0.18, 0, 0.42], hz: 0.05 },
  { at: 0.36, y: 0.3, ln: 0.06, sd: -0.2, tw: -20, lie: 0.3, r: [0.42, -0.18, 0.3], d: [0.08, 0.26, 0.96], l: [-0.24, -0.54, 0.04], knee: [0.17, 0.05, 0.1], plant: [0.18, 0, 0.34], hz: 0.03 },
  // Down on one knee, hand leaves the ground
  { at: 0.55, y: 0.47, ln: 0.22, sd: -0.07, tw: -4, lie: 0, r: [0.3, -0.28, 0.36], d: [0.06, 0.42, 0.9], l: [-0.2, -0.5, 0.26], knee: [0.13, 0, -0.42], plant: [0.16, 0, 0.27] },
  { at: 0.78, y: 0.68, ln: 0.25, sd: 0, tw: 4, lie: 0, r: [0.26, -0.3, 0.36], d: [0.1, 0.5, 0.86], l: [-0.22, -0.34, 0.32], knee: [0.14, 0, -0.34], plant: [0.14, 0, 0.24] },
];

const FROM_FRONT: Row[] = [
  { at: 0, y: 0.14, ln: 0.43, lie: 1, r: [0.42, -0.15, 0.2], d: [0.6, 0.02, 0.8], l: [-0.34, -0.15, 0.26], knee: [0.13, 0, -0.78], plant: [0.17, 0, -0.74] },
  // Pushes the chest off the ground
  { at: 0.2, y: 0.24, ln: 0.38, lie: 0.75, tw: -6, r: [0.42, -0.28, 0.24], d: [0.14, 0.06, 0.98], l: [-0.26, -0.4, 0.2], knee: [0.13, 0, -0.62], plant: [0.19, 0, -0.42] },
  { at: 0.38, y: 0.42, ln: 0.34, sd: -0.06, tw: -12, lie: 0.3, r: [0.42, -0.3, 0.26], d: [0.08, 0.2, 0.97], l: [-0.22, -0.56, 0.16], knee: [0.13, 0, -0.5], plant: [0.2, 0.06, 0.02] },
  { at: 0.57, y: 0.49, ln: 0.25, sd: -0.04, tw: -2, lie: 0, r: [0.3, -0.28, 0.36], d: [0.16, 0.42, 0.9], l: [-0.2, -0.5, 0.28], knee: [0.13, 0, -0.42], plant: [0.16, 0, 0.27] },
  { at: 0.79, y: 0.69, ln: 0.24, tw: 4, lie: 0, r: [0.26, -0.3, 0.36], d: [0.1, 0.5, 0.86], l: [-0.22, -0.34, 0.32], knee: [0.14, 0, -0.34], plant: [0.14, 0, 0.24] },
];

const _row = createPose();
const _end = createPose();

function rowPose(row: Row, leftLeads: boolean, out: Pose): void {
  out.fill(0);
  out[CH.Y] = row.y;
  out[CH.LN] = row.ln;
  out[CH.Z] = row.ln * 0.25 * row.lie;
  out[CH.SD] = row.sd ?? 0;
  out[CH.TW] = row.tw ?? 0;
  out[CH.LIE] = row.lie;
  out[CH.LOOSE] = row.lie;
  out[CH.HZ] = row.hz ?? 0;
  const n = Math.hypot(row.d[0], row.d[1], row.d[2]);
  const plant = leftLeads ? CH.FL : CH.FR;
  const knee = leftLeads ? CH.FR : CH.FL;
  for (let k = 0; k < 3; k++) {
    out[CH.R + k] = row.r[k];
    out[CH.L + k] = row.l[k];
    out[CH.D + k] = row.d[k] / n;
    out[plant + k] = row.plant[k];
    out[knee + k] = row.knee[k];
  }
  out[plant] *= leftLeads ? -1 : 1;
  out[knee] *= leftLeads ? 1 : -1;
  out[CH.E + 1] = -out[CH.D + 2];
  out[CH.E + 2] = out[CH.D + 1];
}

/** Monotone cubic through one channel of evenly treated rows. */
function flow(v0: number, v1: number, v2: number, v3: number, t0: number, t1: number, t2: number, t3: number, t: number): number {
  const h = t2 - t1;
  const s = (v2 - v1) / h;
  const tangent = (sa: number, sb: number) => (sa * sb <= 0 ? 0 : (2 * sa * sb) / (sa + sb));
  const m1 = t1 > t0 ? tangent((v1 - v0) / (t1 - t0), s) : 0;
  const m2 = t3 > t2 ? tangent(s, (v3 - v2) / (t3 - t2)) : 0;
  const u = clamp((t - t1) / h, 0, 1);
  const u2 = u * u;
  const u3 = u2 * u;
  return v1 * (2 * u3 - 3 * u2 + 1) + m1 * h * (u3 - 2 * u2 + u) + v2 * (3 * u2 - 2 * u3) + m2 * h * (u3 - u2);
}

export function writeGetup(p: Pose, i: ReactionInput, from: 'back' | 'front'): void {
  const rows = from === 'front' ? FROM_FRONT : FROM_BACK;
  const leftLeads = i.stance.L[1] > i.stance.R[1];
  _end.set(i.ready);
  _end[CH.FL] = i.stance.L[0];
  _end[CH.FL + 2] = i.stance.L[1];
  _end[CH.FR] = i.stance.R[0];
  _end[CH.FR + 2] = i.stance.R[1];
  const n = rows.length;
  let k = 0;
  while (k < n - 1 && i.t >= rows[k + 1].at) k++;
  const poses = [k - 1, k, k + 1, k + 2].map((r) => {
    const o = createPose();
    if (r >= n) o.set(_end);
    else rowPose(rows[Math.max(0, r)], leftLeads, _row), o.set(_row);
    return o;
  });
  const at = (r: number) => (r < 0 ? rows[0].at : r >= n ? 1 : rows[r].at);
  const t0 = at(k - 1);
  const t1 = at(k);
  const t2 = at(k + 1);
  const t3 = at(k + 2);
  for (let c = 0; c < POSE_SIZE; c++) {
    p[c] = flow(poses[0][c], poses[1][c], poses[2][c], poses[3][c], t0, t1, t2, t3, i.t);
  }
  p[CH.HOLD] = i.t > 0.97 ? i.ready[CH.HOLD] : 0;
  const len = Math.hypot(p[CH.D], p[CH.D + 1], p[CH.D + 2]) || 1;
  for (let c = 0; c < 3; c++) p[CH.D + c] /= len;
  dressPair(p, i.pair, i.ready, 1 - smooth((i.t - 0.7) / 0.3));
  if (i.t < 0.85) clearFloor(p, i.blade);
}

// ---------------------------------------------------------------- Feet that stay where they were put

interface PlantedFoot {
  x: number;
  z: number;
  fromX: number;
  fromZ: number;
  /** Progress of the current step, 1 = standing. */
  step: number;
}

export interface Planter {
  on: boolean;
  feet: [PlantedFoot, PlantedFoot];
}

export const createPlanter = (): Planter => ({
  on: false,
  feet: [
    { x: 0, z: 0, fromX: 0, fromZ: 0, step: 1 },
    { x: 0, z: 0, fromX: 0, fromZ: 0, step: 1 },
  ],
});

export interface Ground {
  x: number;
  z: number;
  sin: number;
  cos: number;
  scale: number;
  /** Velocity in the fighter's frame at scale 1. */
  vx: number;
  vz: number;
}

const OFFSETS = [CH.FL, CH.FR] as const;

/**
 * Keeps both feet on their spot of ground while the body is knocked about, and takes a quick step with the one
 * that is furthest off balance. `last` is the pose shown before, `slack` how far a foot may be left behind.
 */
export function plantFeet(m: Planter, p: Pose, last: Pose, g: Ground, dt: number, slack: number, stepTime: number): void {
  const toX = (x: number, z: number) => g.x + (-x * g.cos + z * g.sin) * g.scale;
  const toZ = (x: number, z: number) => g.z + (x * g.sin + z * g.cos) * g.scale;
  const off: number[] = [0, 0];
  const goal: [number, number][] = [
    [0, 0],
    [0, 0],
  ];
  OFFSETS.forEach((o, k) => {
    const f = m.feet[k];
    if (!m.on) {
      f.x = toX(last[o], last[o + 2]);
      f.z = toZ(last[o], last[o + 2]);
      f.fromX = f.x;
      f.fromZ = f.z;
      // A foot caught in the air comes down first
      f.step = last[o + 1] > 0.03 ? 0.35 : 1;
    }
    const lead = stepTime * 0.8;
    goal[k] = [toX(p[o] + g.vx * lead, p[o + 2] + g.vz * lead), toZ(p[o] + g.vx * lead, p[o + 2] + g.vz * lead)];
    off[k] = Math.hypot(toX(p[o], p[o + 2]) - f.x, toZ(p[o], p[o + 2]) - f.z) / g.scale;
  });
  m.on = true;
  const busy = m.feet[0].step < 1 || m.feet[1].step < 1;
  if (!busy) {
    const k = off[0] > off[1] ? 0 : 1;
    if (off[k] > slack) {
      m.feet[k].step = 0;
      m.feet[k].fromX = m.feet[k].x;
      m.feet[k].fromZ = m.feet[k].z;
    }
  }
  OFFSETS.forEach((o, k) => {
    const f = m.feet[k];
    let lift = 0;
    if (f.step < 1) {
      f.step = Math.min(1, f.step + Math.max(dt, 0) / stepTime);
      const u = smooth(f.step);
      const [gx, gz] = goal[k];
      const dist = Math.hypot(gx - f.fromX, gz - f.fromZ);
      f.x = lerp(f.fromX, gx, u);
      f.z = lerp(f.fromZ, gz, u);
      lift = Math.sin(f.step * Math.PI) * Math.min(0.11, 0.03 + dist * 0.14);
    }
    const dx = (f.x - g.x) / g.scale;
    const dz = (f.z - g.z) / g.scale;
    p[o] = -dx * g.cos + dz * g.sin;
    p[o + 1] = lift;
    p[o + 2] = dx * g.sin + dz * g.cos;
  });
}
