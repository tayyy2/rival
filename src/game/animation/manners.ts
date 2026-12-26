import { FighterClass } from '../types';
import { CH, Pose, V3, hump } from './poseTrack';

/** How a fighter carries himself between blows. */
interface Manner {
  /** Breathing: breaths per second and how far the chest moves, metres. */
  pace: number;
  breath: number;
  /** Weight shifting from foot to foot, metres, and hopping on the balls of the feet. */
  sway: number;
  bounce?: number;
  /** Slipping from side to side behind a raised guard, metres. */
  weave?: number;
  /** Wandering of the weapon's point. */
  drift: number;
  /** A small habit repeated every so many seconds: what it adds to the ready pose. */
  habit: { every: number; lasts: number; r?: V3; d?: V3; l?: V3; tw?: number; ln?: number; sd?: number; y?: number };
  /** Steps in a run: quick and short above 1, long and heavy below. */
  cadence: number;
  /** Height of the knees, rise and fall of the body, roll of the shoulders in a run. */
  lift: number;
  bob: number;
  roll: number;
  /** Forward lean added to a run. */
  lean: number;
}

export const MANNERS: Record<FighterClass, Manner> = {
  // Still water, the point sinks and comes back
  ronin: { pace: 0.3, breath: 0.006, sway: 0.008, drift: 0.02, habit: { every: 6.5, lasts: 2, r: [0.02, -0.05, 0], d: [0.05, -0.3, 0.1], ln: 0.02 }, cadence: 1.04, lift: 0.9, bob: 0.7, roll: 0.8, lean: 0 },
  // Settles the long blade on his shoulder
  vanguard: { pace: 0.32, breath: 0.009, sway: 0.016, drift: 0.02, habit: { every: 7, lasts: 1.4, r: [0, 0.05, 0], d: [0, 0.12, 0.1], tw: 6, y: 0.012 }, cadence: 0.92, lift: 1, bob: 1.2, roll: 1.2, lean: 0 },
  // Never at rest, head low, free hand feeling the air
  shinobi: { pace: 0.55, breath: 0.006, sway: 0.03, drift: 0.05, habit: { every: 3.6, lasts: 0.9, l: [0.08, 0.05, 0.05], d: [0.2, 0.05, 0], tw: -8, y: -0.03 }, cadence: 1.22, lift: 0.75, bob: 0.35, roll: 0.5, lean: 0.05 },
  // Rolls the hilt in his gloves
  valiant: { pace: 0.3, breath: 0.008, sway: 0.01, drift: 0.015, habit: { every: 7.5, lasts: 1.6, r: [0, 0.03, 0.02], d: [-0.2, 0, 0.12], tw: -4, y: 0.01 }, cadence: 0.97, lift: 1, bob: 1, roll: 0.9, lean: 0 },
  // Heaves the head off the floor and lets it drop
  breaker: { pace: 0.42, breath: 0.015, sway: 0.03, drift: 0.02, habit: { every: 5, lasts: 1.1, r: [0, 0.07, 0], d: [0, 0.2, 0], tw: 8, sd: 0.03, y: 0.02 }, cadence: 0.82, lift: 1.1, bob: 1.7, roll: 1.9, lean: 0.03 },
  // Barely breathes; the axe turns in his hands
  executioner: { pace: 0.24, breath: 0.01, sway: 0.014, drift: 0.015, habit: { every: 8, lasts: 2.4, d: [0.24, -0.04, 0.1], tw: 5, sd: 0.02 }, cadence: 0.82, lift: 0.85, bob: 1.4, roll: 1.4, lean: 0 },
  // Shifts the shield, tests the spear
  warden: { pace: 0.34, breath: 0.007, sway: 0.012, drift: 0.02, habit: { every: 5.5, lasts: 1, r: [0, 0.02, 0.07], l: [0.02, 0.03, 0.02], tw: -5, y: -0.012 }, cadence: 1, lift: 1, bob: 0.9, roll: 0.7, lean: 0 },
  // Sways like a reed
  kensai: { pace: 0.26, breath: 0.007, sway: 0.022, drift: 0.05, habit: { every: 6, lasts: 2.2, r: [0, 0.03, 0.02], d: [0.2, 0.12, 0], tw: 5 }, cadence: 1.08, lift: 0.75, bob: 0.5, roll: 0.7, lean: -0.01 },
  // Shrugs the plates into place
  dragoon: { pace: 0.33, breath: 0.01, sway: 0.016, drift: 0.02, habit: { every: 6.5, lasts: 1, r: [0, 0.04, 0], tw: 7, ln: -0.03, y: 0.016 }, cadence: 0.9, lift: 1.05, bob: 1.3, roll: 1.2, lean: 0.02 },
  // Always about to leave the ground
  valkyrie: { pace: 0.32, breath: 0.009, sway: 0.012, drift: 0.025, habit: { every: 6, lasts: 1.6, r: [0, 0.05, 0], d: [0, -0.12, 0], ln: -0.03, y: 0.025 }, cadence: 1.02, lift: 1.25, bob: 0.9, roll: 0.7, lean: -0.02 },
  // Boxer's bounce, a feint every few beats
  asura: { pace: 0.5, breath: 0.008, sway: 0.03, bounce: 0.016, drift: 0, habit: { every: 2.9, lasts: 0.5, l: [0.03, 0.02, 0.1], r: [0.02, 0.03, 0.02], tw: 9, sd: -0.03, y: -0.025 }, cadence: 1.1, lift: 1.1, bob: 0.9, roll: 1.1, lean: 0.02 },
  // Hangs in the air more than it stands
  reaper: { pace: 0.16, breath: 0.014, sway: 0.026, drift: 0.03, habit: { every: 7, lasts: 3, tw: 9, sd: 0.04, ln: 0.03, d: [0.1, 0.14, 0] }, cadence: 0.86, lift: 0.45, bob: 0.25, roll: 0.4, lean: 0.03 },
  // Chest heaving, axes itching
  berserker: { pace: 0.7, breath: 0.015, sway: 0.03, drift: 0.05, habit: { every: 3.4, lasts: 0.7, r: [0.03, 0.08, 0.03], l: [-0.02, -0.04, 0.03], d: [0, 0.1, -0.2], tw: -7, ln: 0.03, y: -0.02 }, cadence: 0.98, lift: 1.25, bob: 1.5, roll: 1.8, lean: 0.05 },
  // Stands for a carving of himself; one slow gesture
  anubis: { pace: 0.22, breath: 0.006, sway: 0.006, drift: 0.01, habit: { every: 7, lasts: 2.6, l: [-0.06, 0.12, 0.03], d: [0.12, 0, -0.1], tw: 5 }, cadence: 0.98, lift: 1, bob: 0.5, roll: 0.5, lean: -0.02 },
  // Rooted, and amused
  monk: { pace: 0.24, breath: 0.012, sway: 0.018, drift: 0.02, habit: { every: 6, lasts: 2, l: [0.05, 0.06, 0.03], tw: -6, y: -0.02 }, cadence: 1.05, lift: 0.95, bob: 0.8, roll: 0.8, lean: 0 },
  // Rides a slow swell
  poseidon: { pace: 0.22, breath: 0.01, sway: 0.026, drift: 0.04, habit: { every: 6.5, lasts: 2.4, r: [0, 0.05, 0.02], d: [0.08, 0.1, 0], tw: 5, y: 0.012 }, cadence: 0.96, lift: 0.95, bob: 0.8, roll: 0.8, lean: -0.01 },
  // A furnace drawing breath
  surtr: { pace: 0.26, breath: 0.017, sway: 0.016, drift: 0.015, habit: { every: 6, lasts: 1.6, r: [0, 0.06, 0], d: [0, 0.14, 0.05], tw: 6, y: 0.016 }, cadence: 0.8, lift: 1.05, bob: 1.8, roll: 1.8, lean: 0.03 },
  // Drums with the clubs, cannot keep still
  raijin: { pace: 0.6, breath: 0.01, sway: 0.028, bounce: 0.012, drift: 0.03, habit: { every: 2.8, lasts: 0.6, r: [0.02, 0.07, 0.02], l: [-0.02, 0.07, 0.02], tw: -8, y: -0.015 }, cadence: 1.1, lift: 1.2, bob: 1.1, roll: 1.3, lean: 0.03 },
  // Hardly touches the floor
  fujin: { pace: 0.36, breath: 0.012, sway: 0.034, drift: 0.05, habit: { every: 4.5, lasts: 1.8, r: [0.03, 0.05, 0], l: [-0.03, 0.05, 0], tw: 8, y: 0.02 }, cadence: 1.18, lift: 0.6, bob: 0.35, roll: 0.5, lean: -0.02 },
  // Moves when the ground does
  gaia: { pace: 0.2, breath: 0.01, sway: 0.01, drift: 0.01, habit: { every: 7.5, lasts: 1.8, r: [0, 0.04, 0], d: [0, 0.1, 0], tw: 4, y: 0.01 }, cadence: 0.84, lift: 0.95, bob: 1.5, roll: 1.4, lean: 0.01 },
  // The wrists never stop turning
  krabi: { pace: 0.4, breath: 0.008, sway: 0.036, drift: 0.07, habit: { every: 3.4, lasts: 1.6, r: [0.04, 0.07, 0], d: [0.3, 0.1, -0.15], l: [-0.04, -0.03, 0.05], tw: 10, y: -0.03 }, cadence: 1.12, lift: 1.05, bob: 0.6, roll: 0.9, lean: 0.01 },
  // One foot, then the other, in time with a drum
  nakmuay: { pace: 0.44, breath: 0.009, sway: 0.024, bounce: 0.02, drift: 0, habit: { every: 2.3, lasts: 0.7, l: [0.01, 0.02, 0.07], tw: 6, ln: -0.02, y: 0.02 }, cadence: 1.06, lift: 1.15, bob: 1, roll: 0.8, lean: 0 },
  // A hair's breadth back and forth, the point always on the same button
  fencer: { pace: 0.32, breath: 0.006, sway: 0.012, bounce: 0.008, drift: 0.012, habit: { every: 4, lasts: 0.8, r: [0, 0.01, 0.05], d: [0.05, 0.05, 0], y: -0.025 }, cadence: 1.14, lift: 0.85, bob: 0.5, roll: 0.4, lean: -0.02 },
  // Rolls with a deck that is not there
  corsair: { pace: 0.28, breath: 0.01, sway: 0.044, drift: 0.05, habit: { every: 5, lasts: 1.8, r: [0.03, 0.03, 0], d: [0.25, -0.15, 0.1], tw: 8, sd: 0.05, ln: -0.02 }, cadence: 0.98, lift: 1, bob: 1.1, roll: 1.6, lean: 0 },
  // Creeps, breathes, knocks the pommel on the rim
  gladiator: { pace: 0.46, breath: 0.013, sway: 0.014, drift: 0.015, habit: { every: 5, lasts: 0.6, r: [-0.14, 0.12, 0.16], l: [0.03, 0, -0.03], tw: -6, y: -0.01 }, cadence: 0.98, lift: 0.9, bob: 1, roll: 1, lean: 0.03 },
  // Sinks and lifts like something about to spring
  jaguar: { pace: 0.36, breath: 0.01, sway: 0.034, drift: 0.03, habit: { every: 4.6, lasts: 1.6, r: [-0.03, -0.05, 0.02], d: [0.18, 0.08, 0], tw: 9, ln: 0.05, y: -0.04 }, cadence: 1.04, lift: 0.8, bob: 0.5, roll: 1.2, lean: 0.06 },
  // Dances on the balls of his feet, the blade hunting for a gap
  impi: { pace: 0.46, breath: 0.01, sway: 0.024, bounce: 0.022, drift: 0.04, habit: { every: 3.4, lasts: 0.6, r: [0, 0.03, 0.12], d: [0, 0.1, 0], tw: -9, y: 0.02 }, cadence: 1.12, lift: 1.35, bob: 1.2, roll: 0.9, lean: 0.03 },
  // Lets the mace drop into his shoulder and take its weight again
  crusader: { pace: 0.28, breath: 0.012, sway: 0.014, drift: 0.015, habit: { every: 6, lasts: 1.2, r: [0.02, -0.05, 0], d: [0, -0.1, -0.12], tw: 6, y: -0.012 }, cadence: 0.88, lift: 0.95, bob: 1.4, roll: 1.5, lean: 0.01 },
  // Breathes from the belly, sinking into the back leg
  ryukyu: { pace: 0.28, breath: 0.014, sway: 0.008, drift: 0.01, habit: { every: 5.5, lasts: 1.8, l: [0.03, -0.04, 0.05], r: [0, 0, -0.03], tw: 5, y: -0.026 }, cadence: 1.14, lift: 0.7, bob: 0.35, roll: 0.45, lean: -0.01 },
  // Rocks over the long stance, the front point measuring
  kalari: { pace: 0.34, breath: 0.01, sway: 0.03, drift: 0.05, habit: { every: 3.6, lasts: 1.6, r: [0.04, 0.05, 0.04], d: [0.45, -0.2, 0.3], tw: 7, y: -0.02 }, cadence: 1.14, lift: 0.8, bob: 0.5, roll: 0.9, lean: 0 },
  rajput: { pace: 0.42, breath: 0.009, sway: 0.03, drift: 0.02, habit: { every: 3.8, lasts: 0.8, l: [0, 0.03, 0.08], r: [0, -0.02, -0.03], tw: 8, ln: 0.03, y: -0.02 }, cadence: 1.08, lift: 1.05, bob: 0.8, roll: 1, lean: 0.03 },
  // Up on his toes, head always moving; now and then a jab at nobody
  blaze: { pace: 0.5, breath: 0.008, sway: 0.04, bounce: 0.021, weave: 0.075, drift: 0, habit: { every: 3.1, lasts: 0.34, l: [0.09, 0.01, 0.3], tw: 24, ln: 0.03, sd: 0.02 }, cadence: 1.2, lift: 0.9, bob: 0.8, roll: 1.1, lean: 0.01 },
};

const add = (p: Pose, o: number, v: V3 | undefined, k: number) => {
  if (v) for (let i = 0; i < 3; i++) p[o + i] += v[i] * k;
};

/** Breath in the chest and the hands. */
export function breathe(p: Pose, m: Manner, time: number, share = 1): void {
  const u = Math.sin(time * m.pace * Math.PI * 2);
  p[CH.Y] += u * m.breath * 0.5 * share;
  p[CH.LN] -= u * m.breath * 0.7 * share;
  p[CH.R + 1] += u * m.breath * share;
  p[CH.L + 1] += u * m.breath * share;
}

/** Head and shoulders draw a lying eight behind the guard, lowest as they pass the middle. */
export function weave(p: Pose, m: Manner, time: number): void {
  if (!m.weave) return;
  const u = time * 4.2;
  p[CH.SD] += Math.sin(u) * m.weave;
  p[CH.TW] += Math.sin(u) * 12;
  p[CH.Y] -= Math.cos(u) ** 2 * m.weave * 0.7;
}

/** Everything a waiting fighter does without thinking. `settled` = seconds since he came to rest. */
export function linger(p: Pose, m: Manner, time: number, settled: number): void {
  const ease = Math.min(1, settled / 0.6);
  breathe(p, m, time);
  // Two slow waves that never quite line up look less like clockwork than one
  const sway = (Math.sin(time * 0.93) * 0.65 + Math.sin(time * 0.57 + 1.3) * 0.35) * m.sway * ease;
  p[CH.SD] += sway;
  p[CH.TW] += sway * 110;
  p[CH.Z] += Math.sin(time * 0.71 + 0.6) * m.sway * 0.7 * ease;
  p[CH.D] += Math.sin(time * 1.31) * m.drift * ease;
  p[CH.D + 1] += Math.sin(time * 0.89 + 2) * m.drift * ease;
  if (m.bounce) {
    const hop = Math.abs(Math.sin(time * 5.6));
    p[CH.Y] += (hop - 0.5) * m.bounce * 2 * ease;
    p[CH.FL + 1] += hop * m.bounce * 0.6 * ease;
    p[CH.FR + 1] += hop * m.bounce * ease;
  }
  const { habit } = m;
  const k = hump((time % habit.every) - 0.4, 0, habit.lasts * 0.35, habit.lasts * 0.55, habit.lasts) * ease;
  if (k <= 0) return;
  add(p, CH.R, habit.r, k);
  add(p, CH.L, habit.l, k);
  add(p, CH.D, habit.d, k);
  p[CH.TW] += (habit.tw ?? 0) * k;
  p[CH.LN] += (habit.ln ?? 0) * k;
  p[CH.SD] += (habit.sd ?? 0) * k;
  p[CH.Y] += (habit.y ?? 0) * k;
}
