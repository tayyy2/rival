import { FighterClass } from '../types';
import { CH, Pose, V3 } from './poseTrack';

type Base = 'carry' | 'guard' | 'ready' | 'sprint';

/** How a fighter gets out of the way when guard and a direction are pressed together. */
export interface BlinkStyle {
  base: Base;
  /** Height of the hips half way. */
  y: number;
  /** Lean into the direction of travel. */
  dive: number;
  /** Feet: one long step, knees pulled up, closed and gliding, or braced wide apart. */
  feet: 'step' | 'tuck' | 'glide' | 'brace';
  /** Metres the feet leave the ground. */
  hop?: number;
  /** Full turns of the body, following the side of travel. */
  turns?: number;
  /** Shoulder turn in degrees half way. */
  tw?: number;
  /** Hands and weapon half way, as in a pose key. */
  r?: V3;
  d?: V3;
  l?: V3;
}

export const BLINKS: Record<FighterClass, BlinkStyle> = {
  // Iai glide: hand on the hilt, blade back along the hip
  ronin: { base: 'carry', y: 0.66, dive: 0.2, feet: 'step', tw: -30, r: [-0.12, -0.3, 0.3], d: [-0.6, -0.05, -0.8] },
  // Rams through behind the shield
  warden: { base: 'guard', y: 0.7, dive: 0.3, feet: 'step', tw: 24 },
  // Throws the whole weight sideways and lands on both feet
  breaker: { base: 'carry', y: 0.84, dive: 0.16, feet: 'tuck', hop: 0.2 },
  // One full turn with the long blade drawn round
  vanguard: { base: 'carry', y: 0.76, dive: 0.08, feet: 'step', turns: 1, r: [0.4, -0.1, 0.2], d: [0.95, -0.1, 0.1] },
  // Runs doubled over, close to the ground
  shinobi: { base: 'sprint', y: 0.55, dive: 0.3, feet: 'step' },
  // Shoulder plate first, sword upright
  valiant: { base: 'guard', y: 0.74, dive: 0.26, feet: 'step', tw: -38, r: [0.16, -0.2, 0.26], d: [0.1, 1, -0.1] },
  // Willow turn, sleeves flying
  kensai: { base: 'carry', y: 0.8, dive: 0.06, feet: 'glide', turns: -1, hop: 0.03 },
  // Sinks low and slides on both feet
  executioner: { base: 'carry', y: 0.52, dive: 0.12, feet: 'brace', tw: 20 },
  // Crane hop, one knee high
  monk: { base: 'ready', y: 1, dive: 0.04, feet: 'tuck', hop: 0.28, r: [0.5, 0.12, 0.1], d: [0, 1, 0], l: [-0.55, 0.14, 0.1] },
  // Rider's lunge, chest almost on the stone
  dragoon: { base: 'sprint', y: 0.56, dive: 0.42, feet: 'step' },
  // One light bound off the front foot
  valkyrie: { base: 'carry', y: 0.98, dive: 0.14, feet: 'tuck', hop: 0.24 },
  // Boxer's weave
  asura: { base: 'guard', y: 0.58, dive: 0.24, feet: 'step', tw: 34 },
  // Long easy step over the stubble
  reaper: { base: 'carry', y: 0.78, dive: 0.16, feet: 'step', hop: 0.05 },
  // Wolf leap with both axes thrown back
  berserker: { base: 'sprint', y: 1, dive: 0.34, feet: 'tuck', hop: 0.3, r: [0.44, 0.02, -0.2], l: [-0.44, 0.02, -0.2] },
  // Long step off the line, back straight, both hands close
  anubis: { base: 'ready', y: 0.8, dive: 0.06, feet: 'step', r: [0.1, -0.1, 0.3], l: [-0.1, -0.12, 0.3] },
  // Side-on, knees soft, as on a rolling deck
  poseidon: { base: 'carry', y: 0.64, dive: -0.12, feet: 'brace', hop: 0.12, tw: 30 },
  // Drops the shoulders and drives off both heels
  surtr: { base: 'sprint', y: 0.62, dive: 0.4, feet: 'step', hop: 0.05 },
  // One quick skip between two beats
  raijin: { base: 'sprint', y: 0.64, dive: 0.32, feet: 'step', tw: -20 },
  // One quick turn of the dance
  fujin: { base: 'carry', y: 0.94, dive: 0.06, feet: 'glide', turns: 1, hop: 0.12, r: [0.56, 0.06, 0.1], l: [-0.56, 0.06, 0.1] },
  // Feet set wide, slides like a man on wet stone
  gaia: { base: 'guard', y: 0.62, dive: 0, feet: 'brace' },
  // A dancer's turn with both blades held out
  krabi: { base: 'carry', y: 0.72, dive: 0.08, feet: 'step', turns: 1, r: [0.52, 0, 0.1], d: [0.9, 0.35, 0.2], l: [-0.52, 0, 0.1] },
  // Skips out sideways, hands still high
  nakmuay: { base: 'ready', y: 0.82, dive: 0.1, feet: 'step', hop: 0.08, tw: 26 },
  // A long passing step, the point left behind on the rival
  fencer: { base: 'ready', y: 0.72, dive: 0.04, feet: 'step', tw: -58 },
  // Reels off with one arm out for balance
  corsair: { base: 'carry', y: 0.7, dive: 0.22, feet: 'step', tw: 30, l: [-0.54, 0.16, 0.06] },
  // Drops behind the rim and shoves off
  gladiator: { base: 'guard', y: 0.58, dive: 0.18, feet: 'step', tw: 40, l: [0, 0.1, 0.42] },
  // One long stalking bound, almost on the floor
  jaguar: { base: 'sprint', y: 0.56, dive: 0.44, feet: 'step', hop: 0.14, tw: 26 },
  // Bounds sideways behind the blade
  impi: { base: 'guard', y: 0.76, dive: 0.12, feet: 'step', hop: 0.2, tw: -24 },
  // Shoulder first, forearm up
  crusader: { base: 'guard', y: 0.72, dive: 0.34, feet: 'step', tw: 44 },
  // Slides on straight feet, hips low
  ryukyu: { base: 'guard', y: 0.7, dive: 0.02, feet: 'glide', tw: 32 },
  // Slips through on one turn
  kalari: { base: 'carry', y: 0.78, dive: 0.08, feet: 'glide', turns: 1, hop: 0.05, l: [-0.54, 0.1, 0.06] },
  rajput: { base: 'carry', y: 0.72, dive: 0.12, feet: 'glide', turns: 1 },
  // Bobs under and comes up somewhere else
  blaze: { base: 'guard', y: 0.54, dive: 0.3, feet: 'step', tw: 26 },
};

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Share of the way covered: off like a shot, then settling. */
export const blinkTravel = (t: number) => 1 - (1 - t) ** 1.8;

/** Writes the move over `p`, which already holds the base pose. (dirX, dirZ) is the direction of travel seen from the body. */
export function writeBlink(p: Pose, s: BlinkStyle, t: number, dirX: number, dirZ: number): void {
  const k = smooth(t / 0.28) * (1 - smooth((t - 0.62) / 0.38));
  const arc = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
  const side = Math.abs(dirX) > 0.25 ? Math.sign(dirX) : 1;
  p[CH.Y] = 0.8 + (s.y - 0.8) * k;
  p[CH.LN] = 0.06 + dirZ * s.dive * k;
  p[CH.SD] = dirX * s.dive * k;
  p[CH.TW] += (s.tw ?? 0) * side * k;
  p[CH.SPIN] = -(s.turns ?? 0) * side * 360 * smooth(t / 0.9);
  const hand = (at: number, v: V3 | undefined) => {
    if (v) for (let i = 0; i < 3; i++) p[at + i] += (v[i] - p[at + i]) * k;
  };
  hand(CH.R, s.r);
  hand(CH.D, s.d);
  if (s.l) {
    hand(CH.L, s.l);
    p[CH.HOLD] *= 1 - k;
  }

  const hop = (s.hop ?? 0) * arc;
  const foot = (at: number, x: number, y: number, z: number) => {
    p[at] = x;
    p[at + 1] = y;
    p[at + 2] = z;
  };
  if (s.feet === 'glide') {
    // Toes hang behind the travel
    foot(CH.FL, -0.08 - dirX * 0.16 * arc, hop, 0.06 - dirZ * 0.2 * arc);
    foot(CH.FR, 0.09 - dirX * 0.1 * arc, hop * 0.8, -0.08 - dirZ * 0.12 * arc);
  } else if (s.feet === 'brace') {
    foot(CH.FL, -0.34, hop, 0.12);
    foot(CH.FR, 0.34, hop, -0.1);
  } else if (s.feet === 'tuck') {
    // Lead knee high, the other leg trails
    const right = side > 0;
    foot(right ? CH.FR : CH.FL, (right ? 0.14 : -0.14) + dirX * 0.18, hop * 1.7, dirZ * 0.18 + 0.12 * k);
    foot(right ? CH.FL : CH.FR, (right ? -0.14 : 0.14) - dirX * 0.16 * k, hop * 0.7, -dirZ * 0.24 * k - 0.06);
  } else {
    // The foot on the side of travel reaches out, the other one pushes off
    const reach = 0.2 + 0.32 * k;
    const right = Math.abs(dirX) > 0.4 ? dirX > 0 : p[CH.FR + 2] > p[CH.FL + 2];
    const lead = right ? 1 : -1;
    foot(right ? CH.FR : CH.FL, lead * 0.12 + dirX * reach, 0.05 * arc + hop, dirZ * reach);
    foot(right ? CH.FL : CH.FR, -lead * 0.12 - dirX * reach * 0.7, hop, -dirZ * reach);
  }
}
