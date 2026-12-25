import { AttackDef, FighterClass, God } from '../types';
import { Fighter } from '../entities/player';
import { groundFighter } from './movement';

type Area =
  /** Everything within the range and arc of the attack, seen from the fighter. */
  | { kind: 'arc' }
  /** A strip straight ahead of the spot it started from. */
  | { kind: 'lane'; half: number }
  /** A circle round the spot where the rival stood when it began. */
  | { kind: 'mark'; radius: number };

export interface UltimateMotion {
  area: Area;
  /** What each blow sounds like. */
  beats: ('cut' | 'slam' | 'strike')[];
  /** Run at the marked spot between two moments, at most `max` metres and up to `gap` short of it (or past it). */
  run?: { from: number; to: number; max: number; gap: number };
  /** Height of the feet: [seconds, metres], starting and ending on the ground. */
  rise?: [number, number][];
  /** Speed at which all but the last blow throw the rival up; 2.4 without it. */
  lift?: number;
  /** Blows that stay near the floor, so a jump clears them. */
  low?: number[];
  /** Blows of an arc that come straight down, so a step aside clears them. */
  narrow?: number[];
  /** Out of sight between these moments. */
  hidden?: [number, number];
}

const HERO_MOTIONS: Record<Exclude<FighterClass, God>, UltimateMotion> = {
  ronin: { area: { kind: 'mark', radius: 2.5 }, beats: ['cut', 'cut'], run: { from: 0.5, to: 0.6, max: 9.5, gap: -2.3 } },
  warden: { area: { kind: 'mark', radius: 2.7 }, beats: ['strike', 'strike', 'strike', 'slam'] },
  breaker: {
    area: { kind: 'lane', half: 1.9 }, beats: ['slam', 'slam'], low: [0, 1],
    run: { from: 0.34, to: 0.66, max: 2.4, gap: 2.2 }, rise: [[0.24, 0], [0.48, 1.7], [0.57, 1.55], [0.67, 0]],
  },
  vanguard: { area: { kind: 'arc' }, beats: ['cut', 'slam'], low: [0], narrow: [1], run: { from: 0.36, to: 0.6, max: 2.4, gap: 2.6 } },
  shinobi: { area: { kind: 'mark', radius: 2.5 }, beats: ['cut', 'cut', 'cut', 'cut'], run: { from: 0.5, to: 0.8, max: 9.5, gap: -1.5 }, hidden: [0.24, 0.84] },
  valiant: { area: { kind: 'lane', half: 1.5 }, beats: ['slam', 'slam'] },
  kensai: { area: { kind: 'arc' }, beats: ['cut', 'cut', 'cut'], run: { from: 0.34, to: 0.9, max: 2.6, gap: 2.4 } },
  executioner: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'slam'] },
  monk: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'strike', 'strike', 'slam'] },
  dragoon: {
    area: { kind: 'mark', radius: 2.6 }, beats: ['slam', 'slam'],
    run: { from: 0.52, to: 0.7, max: 8, gap: 0.9 }, rise: [[0.14, 0], [0.4, 2.7], [0.54, 2.9], [0.7, 0]],
  },
  valkyrie: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'slam'], rise: [[0.12, 0], [0.42, 2], [0.95, 2.1], [1.24, 0]] },
  asura: { area: { kind: 'mark', radius: 2.4 }, beats: ['strike', 'strike', 'strike', 'strike', 'slam'], run: { from: 0.32, to: 0.48, max: 6.5, gap: 1.5 } },
  reaper: { area: { kind: 'arc' }, beats: ['cut', 'cut'], low: [0], run: { from: 0.34, to: 0.56, max: 2, gap: 2.2 } },
  berserker: { area: { kind: 'lane', half: 1.7 }, beats: ['slam', 'slam'], low: [0], run: { from: 0.44, to: 0.62, max: 1.8, gap: 2 } },
  anubis: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'strike', 'strike', 'slam'] },
};

export const ULTIMATE_MOTIONS: Record<FighterClass, UltimateMotion> = {
  ...HERO_MOTIONS,
  poseidon: { area: { kind: 'mark', radius: 2.7 }, beats: ['strike', 'strike', 'slam'] },
  surtr: { area: { kind: 'lane', half: 1.7 }, beats: ['slam', 'slam'] },
  raijin: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'strike', 'strike', 'strike', 'slam'] },
  fujin: {
    area: { kind: 'mark', radius: 2.5 }, beats: ['strike', 'strike', 'cut', 'cut'], lift: 5.2,
    run: { from: 0.74, to: 0.94, max: 7, gap: 1.2 }, rise: [[0.72, 0], [0.92, 1.15], [1.04, 1.1], [1.16, 0]],
  },
  gaia: { area: { kind: 'lane', half: 1.9 }, beats: ['slam', 'slam', 'slam'], low: [0], lift: 4.6 },
};

/** Marks where the rival stands now, or the furthest point in reach on the way there. */
export function markUltimate(f: Fighter, opp: Fighter): void {
  if (ULTIMATE_MOTIONS[f.fighterClass].area.kind !== 'mark') return;
  const dist = Math.hypot(opp.x - f.x, opp.z - f.z);
  const k = Math.min(1, f.attack!.range / Math.max(dist, 0.01));
  f.ultAimX = f.x + (opp.x - f.x) * k;
  f.ultAimZ = f.z + (opp.z - f.z) * k;
}

/** Speed that covers what is left of the run in the time that is left for it. */
export function runSpeed(f: Fighter, dt: number): number {
  const { run } = ULTIMATE_MOTIONS[f.fighterClass];
  const t = f.attackTime;
  if (!run || t <= run.from || t - dt >= run.to) return 0;
  const ahead = (f.ultAimX - f.x) * Math.sin(f.ultYaw) + (f.ultAimZ - f.z) * Math.cos(f.ultYaw) - run.gap;
  const left = Math.max(run.to - t + dt, dt);
  return Math.min(Math.max(0, ahead) / left, run.max / (run.to - run.from));
}

/** Carries the fighter along the height curve. True on the step the feet come down. */
export function followRise(f: Fighter): boolean {
  const { rise } = ULTIMATE_MOTIONS[f.fighterClass];
  if (!rise) return false;
  const t = f.attackTime;
  let y = 0;
  for (let i = 1; i < rise.length; i++) {
    const [t0, y0] = rise[i - 1];
    const [t1, y1] = rise[i];
    if (t < t0 || t >= t1) continue;
    const k = (t - t0) / (t1 - t0);
    // Rises ease out at the top, falls gather speed
    y = y1 > y0 ? y0 + (y1 - y0) * (1 - (1 - k) ** 2) : y0 + (y1 - y0) * k * k;
  }
  if (y > 0) {
    f.y = y;
    f.vy = 0;
    f.airborne = true;
    f.airAttackUsed = true;
    return false;
  }
  if (!f.airborne) return false;
  groundFighter(f);
  return true;
}

export interface UltimateHit {
  hit: boolean;
  /** Which way the blow throws. */
  nx: number;
  nz: number;
}

/** Areas that stay where they were announced; an arc is judged like any other swing. */
export function checkUltimateHit(att: Fighter, def: Fighter, atk: AttackDef, blow: number): UltimateHit | null {
  const { area, low, narrow } = ULTIMATE_MOTIONS[att.fighterClass];
  const fx = Math.sin(att.ultYaw);
  const fz = Math.cos(att.ultYaw);
  const body = def.scale * 0.35;
  const over = low?.includes(blow) === true && def.y > 0.35;
  const half = area.kind === 'lane' ? area.half : narrow?.includes(blow) ? 1.5 : 0;
  if (half > 0) {
    const dx = def.x - att.x;
    const dz = def.z - att.z;
    const ahead = dx * fx + dz * fz;
    const aside = dx * fz - dz * fx;
    return { hit: !over && ahead > -0.6 && ahead < atk.range + body && Math.abs(aside) < half + body, nx: fx, nz: fz };
  }
  if (area.kind !== 'mark') return over ? { hit: false, nx: fx, nz: fz } : null;
  const dx = def.x - att.ultAimX;
  const dz = def.z - att.ultAimZ;
  const nx = dx + fx * 0.8;
  const nz = dz + fz * 0.8;
  const n = Math.hypot(nx, nz) || 1;
  return { hit: Math.hypot(dx, dz) < area.radius + body, nx: nx / n, nz: nz / n };
}

export function isHidden(f: Fighter): boolean {
  const { hidden } = ULTIMATE_MOTIONS[f.fighterClass];
  return hidden !== undefined && f.attack?.id === 'ultimate' && f.attackTime > hidden[0] && f.attackTime < hidden[1];
}
