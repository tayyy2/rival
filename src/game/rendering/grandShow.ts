import * as THREE from 'three';
import { AWAKEN, FORMS, Form, formGlow } from '../combat/awaken';
import type { Fighter } from '../entities/player';
import { FighterGroup, GROUP_OF } from '../fighterGroups';
import { FighterClass, getUltimateDef } from '../types';
import type { SpiritShape, Spirits } from './spirits';
import type { Cast } from './ultimateShows';
import type { UltimateVfxSystem } from './ultimateVfx';

/*
 * The big layer over every ultimate, and the look of an awakened fighter. The player asked for ultimates that go over
 * the top, so this is the one place in the game where light may fill the air. Each kind of weapon calls up its own
 * apparition, each fighter in the colours of their form.
 */

const { smoothstep: ramp, clamp, lerp } = THREE.MathUtils;
const run = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const SIGN: Record<FighterGroup, { shape: SpiritShape; points: number }> = {
  Swords: { shape: 'sword', points: 6 },
  Polearms: { shape: 'spear', points: 8 },
  Heavy: { shape: 'hammer', points: 4 },
  Twin: { shape: 'moon', points: 5 },
  Fists: { shape: 'fist', points: 3 },
  Special: { shape: 'flame', points: 7 },
};

/** Seconds the picture lasts after the last blow. */
export const AFTERGLOW = 1.35;

/** Same number for the same index every time, 0..1. */
const pick = (i: number, k = 1) => (Math.abs(Math.sin(i * 127.1 * k + 31.7 * k)) * 43758.5453) % 1;

// ---------------------------------------------------------------- The awakened form

/** What floats behind the back, spread out towards the camera. `k` 0..1 = how far it has unfolded. */
function emblem(s: Spirits, f: Fighter, form: Form, k: number, power: number, time: number): void {
  const group = GROUP_OF[f.fighterClass];
  const { shape } = SIGN[group];
  const size = f.scale;
  /** To the right in the picture, above the ground, and behind the fighter. */
  const at = (side: number, y: number, back = 0.6) =>
    V(f.x, f.y + y * size, f.z).addScaledVector(s.right, side * size).addScaledVector(s.away, back * size);
  const point = (a: number) => V(0, Math.cos(a), 0).addScaledVector(s.right, Math.sin(a));
  const sway = (i: number) => Math.sin(time * 1.9 + i * 1.3) * 0.035;

  if (group === 'Swords' || group === 'Polearms') {
    const swords = group === 'Swords';
    const n = swords ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const a = ((i / (n - 1)) * 2 - 1) * (swords ? 1.5 : 1.15) * k;
      const r = 0.42 + sway(i);
      s.shape(shape, form, at(Math.sin(a) * r, 1.25 + Math.cos(a) * r), point(a), (swords ? 1.25 : 1.75) * size * (0.6 + 0.4 * k), power);
    }
  } else if (group === 'Heavy') {
    for (const d of [-1, 1]) s.shape(shape, form, at(d * -0.35 * k, 0.75 + sway(d)), point(d * 0.6 * k), 1.75 * size * (0.5 + 0.5 * k), power);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + time * 0.7;
      s.shape('shard', form, V(f.x + Math.sin(a) * 0.95 * size, f.y + 0.35 + 0.3 * pick(i) + Math.sin(time * 1.6 + i) * 0.08, f.z + Math.cos(a) * 0.95 * size), V(0.2, 1, 0), 0.32 * k * size, power, 0, time + i);
    }
  } else if (group === 'Twin') {
    for (const d of [-1, 1]) s.shape(shape, form, at(0, 1.25, 0.6 + d * 0.06), point(d * time * 1.1 + (d > 0 ? 0 : Math.PI)), (0.92 + d * 0.14) * size * k, power);
  } else if (group === 'Fists') {
    for (let i = 0; i < 4; i++) {
      const d = i % 2 ? 1 : -1;
      const high = i > 1;
      s.shape(shape, form, at(d * (high ? 0.72 : 0.98) * k, (high ? 1.72 : 1.05) + sway(i) * 1.6), point(d * (high ? 0.35 : 0.75)), 0.46 * size * k, power);
    }
  } else {
    // Two wings, feather by feather
    for (const d of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = d * (0.35 + i * 0.34) * k;
        s.shape(shape, form, at(Math.sin(a) * 0.12, 1.3 + sway(i) * 0.6, 0.55 + i * 0.02), point(a), (1.75 - i * 0.15) * size * k * (1 + Math.sin(time * 9 + i * 2) * 0.04), power, 0, d < 0 ? 0 : Math.PI);
      }
    }
  }
}

/** Aura, emblem and seal of an awakened fighter, for one frame. */
export function drawForm(v: UltimateVfxSystem, f: Fighter, time: number, dt: number): void {
  const k = formGlow(f);
  if (k <= 0.01 || f.dead) return;
  const form = FORMS[f.fighterClass];
  const { spirits: s, effects } = v;
  const rising = f.formRise > 0;
  const at = AWAKEN.rise - f.formRise;
  const feet = V(f.x, f.y - 0.05, f.z);
  s.aura(form, feet, f.scale, 0.95 * k);
  s.seal(form, f.x, f.z, rising ? lerp(3, 1.25, run(at, AWAKEN.burst, AWAKEN.rise)) : 1.25, 1, SIGN[GROUP_OF[f.fighterClass]].points, (rising ? 1.1 : 0.42) * k);
  if (f.ragdollTimer <= 0) emblem(s, f, form, rising ? ramp(at, AWAKEN.burst * 0.6, AWAKEN.rise) : 1, 0.9 * k, time);
  if (rising) {
    const beam = Math.sin(Math.PI * run(at, 0.1, AWAKEN.rise));
    s.beam(form, feet, 1.1, 8, beam);
  }
  if (Math.random() < dt * (rising ? 90 : 16)) {
    const a = Math.random() * 6.28;
    const r = 0.3 + Math.random() * 0.5;
    effects.spawnBurst(f.x + Math.sin(a) * r, f.y + 0.1 + Math.random() * 0.9, f.z + Math.cos(a) * r, 1, Math.random() < 0.4 ? form.hot : form.color, 0.7, 2.6, 0.75, 0.75);
  }
}

/** The moment the form breaks out. */
export function openForm(v: UltimateVfxSystem, f: Fighter): void {
  const { color, hot } = FORMS[f.fighterClass];
  const fx = v.effects;
  fx.spawnRing(f.x, 0.07, f.z, color, 0.5, 5.2, 0.6, false, 0.6);
  fx.spawnRing(f.x, 0.09, f.z, hot, 0.3, 3.2, 0.45, false, 0.5);
  fx.spawnRing(f.x, 1.15, f.z, color, 0.4, 2.6, 0.45, true, 0.45);
  fx.spawnBurst(f.x, 1.1, f.z, 34, color, 8.5, -5, 0.6, 1.2);
  fx.spawnBurst(f.x, 0.4, f.z, 16, hot, 5.5, 3, 0.8, 1);
  fx.spawnDustRing(f.x, f.z, 14, 5.4);
  fx.spawnDebris(f.x, f.z, 9, 6, 0.09);
  v.crack(f.x, f.z, f.yaw, 2.5, 0, color, 1.0, true, 0.16);
}

// ---------------------------------------------------------------- Ultimates

interface Beats {
  blows: number[];
  windup: number;
  last: number;
}
const beatsOf = (cls: FighterClass): Beats => {
  const { multiHit, windup } = getUltimateDef(cls);
  return { blows: multiHit!, windup, last: multiHit![multiHit!.length - 1] };
};

/** Things that go off once; called with the time before and after this frame. */
export function cueGrand(c: Cast, from: number, to: number): void {
  const { f, v } = c;
  const fx = v.effects;
  const form = FORMS[f.fighterClass];
  const { blows, windup, last } = beatsOf(f.fighterClass);
  const due = (at: number) => at > from && at <= to;

  // Light gathers off the ground while the blow is drawn back
  for (let i = 0; i * 0.04 < windup; i++) {
    if (!due(i * 0.04)) continue;
    const a = pick(i) * 6.28;
    const r = 0.7 + pick(i, 3) * 1.4;
    fx.spawnBurst(f.x + Math.sin(a) * r, 0.1, f.z + Math.cos(a) * r, 2, i % 2 ? form.hot : form.color, 1.1, 4.5, 0.7, 0.95);
  }
  if (due(0.03)) {
    fx.spawnRing(f.x, 0.07, f.z, form.color, 3.8, 0.5, 0.42, false, 0.55);
    fx.spawnDustRing(f.x, f.z, 10, 3.6);
  }

  blows.forEach((at, i) => {
    if (!due(at)) return;
    const end = at === last;
    const m = c.mark(0, 1.15);
    const side = i % 2 ? 1 : -1;
    v.bigCut(m, c.yaw + side * 0.35, side * (0.35 + 0.5 * pick(i, 2)), end ? 2.3 : 1.45, form.color);
    if (end) v.bigCut(m, c.yaw - 0.5, 1.2, 2.1, form.color);
    fx.spawnBurst(m.x, m.y, m.z, end ? 46 : 16, form.color, end ? 13 : 9, -9, end ? 0.75 : 0.45, end ? 1.45 : 1.1);
    fx.spawnBurst(m.x, m.y, m.z, end ? 22 : 6, form.hot, end ? 8 : 6, -4, end ? 0.9 : 0.4, 1.1);
    fx.spawnRing(m.x, 0.07, m.z, form.color, 0.4, end ? 6.8 : 3.2, end ? 0.7 : 0.36, false, end ? 0.7 : 0.5);
    fx.spawnRing(m.x, m.y, m.z, form.color, 0.3, end ? 3.4 : 1.7, end ? 0.5 : 0.26, true, 0.45);
    if (end) {
      v.crack(m.x, m.z, c.yaw + 0.6, 4.6, 0, form.color, 1.0, true, 0.16);
      fx.spawnDebris(m.x, m.z, 13, 8.5, 0.1);
      fx.spawnDustRing(m.x, m.z, 18, 6.8);
    }
  });
  const m = c.mark();
  if (due(last + 0.09)) fx.spawnRing(m.x, 0.08, m.z, form.hot, 0.6, 5.2, 0.6, false, 0.5);
  if (due(last + 0.2)) fx.spawnRing(m.x, 0.08, m.z, form.color, 0.8, 8, 0.8, false, 0.4);
  // What is left of it floats down
  for (let i = 0; i < 16; i++) {
    if (!due(last + 0.1 + i * 0.05)) continue;
    const a = pick(i, 5) * 6.28;
    const r = pick(i, 7) * 2.6;
    fx.spawnBurst(m.x + Math.sin(a) * r, 0.4 + pick(i, 4) * 2.4, m.z + Math.cos(a) * r, 2, i % 3 ? form.color : form.hot, 0.9, 1.1, 0.9, 1);
  }
}

/** Everything placed anew each frame from the time alone. */
export function drawGrand(c: Cast): void {
  const { f, t, v } = c;
  const s = v.spirits;
  const form = FORMS[f.fighterClass];
  const group = GROUP_OF[f.fighterClass];
  const { shape, points } = SIGN[group];
  const { blows, windup, last } = beatsOf(f.fighterClass);
  const fade = 1 - ramp(t, last + 0.35, last + AFTERGLOW);

  // The seal opens under the fighter and closes on the rival
  const lift = ramp(t, 0, 0.16) * (1 - ramp(t, windup, windup + 0.35));
  s.seal(form, f.x, f.z, 2.3, run(t, 0, windup * 0.6), points, 1.1 * lift);
  const aim = c.mark();
  s.seal(form, aim.x, aim.z, 3.1, run(t, windup * 0.6, last), points, 0.95 * ramp(t, windup * 0.6, windup) * fade);

  // Flames behind the body and a column of light as it gathers itself
  if (t < last + 0.4) s.aura(form, V(f.x, f.y - 0.05, f.z), 1.15 * f.scale, 1.1 * ramp(t, 0, 0.12) * (1 - ramp(t, last, last + 0.4)));
  s.beam(form, V(f.x, 0, f.z), 0.95 + t * 0.5, 9, Math.sin(Math.PI * run(t, 0.02, windup + 0.12)));
  // ... and a wider one where the last blow comes down
  s.beam(form, aim, 1.2 + 1.4 * run(t, last, last + 0.5), 11, 1.1 * ramp(t, last - 0.02, last + 0.05) * (1 - ramp(t, last + 0.12, last + 0.75)));

  // The apparitions wait in a fan behind the fighter and fly through the rival one by one with the blows
  const n = Math.max(5, Math.min(9, blows.length));
  const small = group === 'Fists' ? 0.62 : group === 'Twin' ? 0.8 : group === 'Heavy' ? 1.6 : group === 'Polearms' ? 2.2 : 1.8;
  const target = c.mark(0, 1.1);
  for (let i = 0; i < n; i++) {
    const go = blows[Math.min(blows.length - 1, Math.floor((i / n) * blows.length))] - 0.1 + (blows.length < n ? (i % 3) * 0.03 : 0);
    const born = 0.05 + i * 0.035;
    const a = ((i + 0.5) / n - 0.5) * 2.7;
    const spot = V(f.x, f.y + 1.25 + Math.cos(a) * 0.9, f.z).addScaledVector(s.right, Math.sin(a) * 1.15).addScaledVector(s.away, 0.8);
    const rest = V(0, Math.cos(a), 0).addScaledVector(s.right, Math.sin(a));
    const line = target.clone().sub(spot).normalize();
    const k = run(t, go, go + 0.16);
    const far = target.clone().addScaledVector(line, 1.6);
    const dir = rest.lerp(line, ramp(t, go - 0.12, go));
    if (group === 'Twin') dir.set(0, Math.cos(t * 16 + i), 0).addScaledVector(s.right, Math.sin(t * 16 + i));
    s.shape(shape, form, spot.lerp(far, k * k), dir, small * ramp(t, born, born + 0.14), 0.95, run(t, go + 0.12, go + 0.36));
  }

  finale(c, form, group, last);
}

/** The last blow, as large as the stage. */
function finale(c: Cast, form: Form, group: FighterGroup, last: number): void {
  const { t, v } = c;
  const s = v.spirits;
  if (t < last - 0.2 || t > last + AFTERGLOW) return;
  const fall = run(t, last - 0.2, last) ** 2;
  const gone = run(t, last + 0.5, last + 1.2);
  const come = ramp(t, last - 0.2, last - 0.1);
  const down = (side = 0) => V(0, -1, 0).addScaledVector(s.right, side);
  /** Out from the middle, in a ring on the ground. */
  const ring = (a: number, r: number, y: number) => c.mark(Math.sin(a) * r, y, Math.cos(a) * r);
  const out = (a: number, side: number, up: number) => ring(a, side, up).sub(c.mark());
  /** Pieces between the camera and the fight are kept low, so that the blow stays in view. */
  const low = (a: number) => lerp(0.42, 1, ramp(out(a, 1, 0).dot(s.away), -0.6, 0.2));

  if (group === 'Swords') {
    // One sword as tall as the gate comes down behind the rival, and six round it
    s.shape('sword', form, c.mark(0, lerp(12, 4.9, fall)).addScaledVector(s.away, 0.9), down(), 5.4, come, gone);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + 0.4;
      const k = run(t, last + i * 0.03 - 0.14, last + i * 0.03 + 0.02) ** 2;
      s.shape('sword', form, ring(a, 2.2, lerp(8, 2.05, k)), out(a, -0.18, -1), 2.4, 0.95 * k, gone);
    }
  } else if (group === 'Polearms') {
    // A rain of spears that closes round the spot
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + pick(i) * 0.4;
      const tall = i % 3 === 0;
      const r = tall ? 1 : 1.7 + pick(i, 2) * 1.2;
      const at = last - 0.16 + pick(i, 3) * 0.24;
      const k = run(t, at - 0.14, at) ** 2;
      const long = tall ? 4.6 : 3.1;
      s.shape('spear', form, ring(a, r, lerp(9, long * 0.92, k)), out(a, -0.2 - pick(i, 5) * 0.15, -1), long, ramp(k, 0, 0.3), gone);
    }
  } else if (group === 'Heavy') {
    // A hammer the size of a house, and the ground thrown up in a ring
    const swing = lerp(-0.5, 1.5, fall);
    s.shape('hammer', form, c.mark(0, 0.9, -3.9).addScaledVector(s.away, 1.5), c.mark(0, Math.cos(swing), Math.sin(swing)).sub(c.mark()), 4.6, come, gone);
    for (let i = 0; i < 14; i++) {
      const outer = i >= 6;
      const a = (i / (outer ? 8 : 6)) * 6.283 + (outer ? 0.3 : 0);
      const up = ramp(t, last + (outer ? 0.09 : 0), last + (outer ? 0.19 : 0.1));
      s.shape('shard', form, ring(a, outer ? 3 : 1.8, (up - 1) * 1.3), out(a, 0.5, 1), (1 + pick(i) * 0.9) * low(a), up, gone, i);
    }
  } else if (group === 'Twin') {
    // Two half moons cross over the rival, and a wheel of small ones flies apart
    const k = run(t, last - 0.12, last + 0.12);
    const big = c.mark(0, 1.25).addScaledVector(s.away, 0.7);
    for (const d of [-1, 1]) {
      const a = d * lerp(2.6, 0.8, k);
      s.shape('moon', form, big.clone().addScaledVector(s.right, d * -0.5), V(0, Math.cos(a), 0).addScaledVector(s.right, Math.sin(a)), lerp(1.2, 2.7, k), come, run(t, last + 0.25, last + 0.75));
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + t * 3.4;
      const spin = t * 12 + i;
      s.shape('moon', form, ring(a, lerp(0.6, 3.6, ramp(t, last, last + 0.6)), 0.9 + pick(i) * 1.1), V(0, Math.cos(spin), 0).addScaledVector(s.right, Math.sin(spin)), 0.6, ramp(t, last - 0.02, last + 0.06), gone);
    }
  } else if (group === 'Fists') {
    // One fist as large as the rival, then fists from all sides
    const k = run(t, last - 0.18, last) ** 2;
    s.shape('fist', form, c.mark(0, 1.35, lerp(-6, -0.6, k)).addScaledVector(s.away, 1.9), c.mark(0, 0, 1).sub(c.mark()), 2.1, come, gone);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      const at = last - 0.1 + i * 0.045;
      const q = run(t, at - 0.12, at);
      if (q > 0) s.shape('fist', form, ring(a, lerp(4.6, 1.5, q * q), 1.5 + (i % 2) * 0.7), out(a, -1, -0.15), 0.85, ramp(q, 0, 0.4), run(t, at + 0.16, at + 0.5));
    }
  } else {
    // Rings of fire shoot up round the spot and open like a flower
    for (let i = 0; i < 18; i++) {
      const outer = i % 2;
      const a = (i / 18) * 6.283 + t * 0.9 * (outer ? 1 : -1);
      const up = ramp(t, last - 0.06 + outer * 0.06, last + 0.14 + outer * 0.06);
      const r = lerp(0.5, outer ? 2.9 : 1.7, ramp(t, last, last + 0.7));
      s.shape('flame', form, ring(a, r, 0), out(a, 0.25 + 0.4 * run(t, last, last + 0.8), 1), (outer ? 2.6 : 3.8) * low(a) * up * (1 + 0.07 * Math.sin(t * 23 + i)), 0.95, 0.3 + 0.7 * gone);
    }
  }
}
