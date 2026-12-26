import { AttackDef, FighterClass, God, Newcomer } from '../types';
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
  /**
   * Run at the rival between two moments, at most `max` metres and up to `gap` short of them (or past them).
   * For arcs and lanes, whoever stood further off than `reach` when it began is not run down.
   */
  run?: { from: number; to: number; max: number; gap: number; reach?: number; /** Keeps that close to the spot until this moment. */ stay?: number };
  /** Height of the feet: [seconds, metres], starting and ending on the ground. */
  rise?: [number, number][];
  /** Speed at which all but the last blow throw the rival up; 2.4 without it, and with 0 the rival stays on their feet. */
  lift?: number;
  /** How fast those blows tip them over, radians per second; 3.4 without it. */
  topple?: number;
  /** Blows that stay near the floor, so a jump clears them. */
  low?: number[];
  /** Blows of an arc that come straight down, so a step aside clears them. */
  narrow?: number[];
  /** Wheels round to face the rival again between these moments, after running past them. */
  turn?: [from: number, to: number];
}

const HERO_MOTIONS: Record<Exclude<FighterClass, God | Newcomer>, UltimateMotion> = {
  ronin: { area: { kind: 'mark', radius: 2.5 }, beats: ['cut', 'cut'], run: { from: 0.42, to: 0.6, max: 10.8, gap: -1.3 }, turn: [0.64, 0.86] },
  warden: { area: { kind: 'mark', radius: 2.7 }, beats: ['strike', 'strike', 'strike', 'slam'], run: { from: 0.18, to: 0.5, max: 7.4, gap: 1.8 } },
  breaker: {
    area: { kind: 'lane', half: 1.9 }, beats: ['slam', 'slam'], low: [0, 1],
    run: { from: 0.2, to: 0.66, max: 7.4, gap: 2, reach: 9.6 }, rise: [[0.26, 0], [0.48, 0.85], [0.57, 0.75], [0.67, 0]],
  },
  vanguard: { area: { kind: 'arc' }, beats: ['cut', 'slam'], low: [0], narrow: [1], run: { from: 0.22, to: 0.6, max: 6.8, gap: 2.2, reach: 9 } },
  shinobi: { area: { kind: 'mark', radius: 2.5 }, beats: ['cut', 'cut', 'cut', 'cut'], run: { from: 0.26, to: 0.54, max: 9, gap: -1.2 }, turn: [0.5, 0.62] },
  valiant: { area: { kind: 'lane', half: 1.5 }, beats: ['slam', 'slam'], run: { from: 0.22, to: 0.62, max: 6.3, gap: 1.9, reach: 8.2 } },
  kensai: { area: { kind: 'arc' }, beats: ['cut', 'cut', 'cut'], run: { from: 0.2, to: 0.48, max: 8, gap: 2, reach: 10 } },
  executioner: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'slam'], run: { from: 0.2, to: 0.56, max: 6.5, gap: 1.5 } },
  monk: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'strike', 'strike', 'slam'], run: { from: 0.18, to: 0.48, max: 7.6, gap: 1.8 } },
  dragoon: {
    area: { kind: 'mark', radius: 2.6 }, beats: ['slam', 'cut'],
    run: { from: 0.18, to: 0.7, max: 7.4, gap: 1 }, rise: [[0.3, 0], [0.52, 1.2], [0.7, 0]],
  },
  valkyrie: {
    area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'slam'],
    run: { from: 0.16, to: 0.62, max: 7.4, gap: 1.6 }, rise: [[0.32, 0], [0.48, 0.8], [0.65, 0], [0.8, 0], [0.92, 0.55], [1.01, 0]],
  },
  asura: { area: { kind: 'mark', radius: 2.4 }, beats: ['strike', 'strike', 'strike', 'strike', 'slam'], run: { from: 0.2, to: 0.48, max: 7.8, gap: 1.1 } },
  reaper: { area: { kind: 'arc' }, beats: ['cut', 'cut'], low: [0], run: { from: 0.2, to: 0.54, max: 7, gap: 1.9, reach: 8.9 } },
  berserker: { area: { kind: 'lane', half: 1.7 }, beats: ['slam', 'cut'], low: [0], run: { from: 0.24, to: 0.62, max: 7.6, gap: 1.4, reach: 9 } },
  anubis: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'strike', 'strike', 'slam'], run: { from: 0.18, to: 0.48, max: 7.7, gap: 1.5 } },
};

export const ULTIMATE_MOTIONS: Record<FighterClass, UltimateMotion> = {
  ...HERO_MOTIONS,
  poseidon: { area: { kind: 'mark', radius: 2.7 }, beats: ['strike', 'strike', 'slam'], run: { from: 0.18, to: 0.54, max: 7.4, gap: 2.1 } },
  surtr: { area: { kind: 'lane', half: 1.7 }, beats: ['slam', 'slam'], run: { from: 0.22, to: 0.62, max: 6.3, gap: 1.9, reach: 8.2 } },
  raijin: { area: { kind: 'mark', radius: 2.6 }, beats: ['strike', 'strike', 'strike', 'strike', 'slam'], run: { from: 0.18, to: 0.47, max: 8, gap: 1.2 } },
  fujin: {
    area: { kind: 'mark', radius: 2.5 }, beats: ['strike', 'strike', 'cut', 'cut'],
    run: { from: 0.14, to: 0.43, max: 8, gap: 1 }, rise: [[0.8, 0], [0.96, 0.4], [1.04, 0.4], [1.14, 0]],
  },
  gaia: { area: { kind: 'lane', half: 1.9 }, beats: ['slam', 'slam', 'slam'], low: [0], run: { from: 0.22, to: 0.58, max: 6.3, gap: 1.8, reach: 8 } },
  krabi: { area: { kind: 'mark', radius: 2.4 }, lift: 1.2, topple: 0.5, beats: ['cut', 'cut', 'cut', 'cut', 'cut'], run: { from: 0.3, to: 0.47, max: 6.2, gap: 1.35 } },
  nakmuay: { area: { kind: 'mark', radius: 2.4 }, lift: 1.2, topple: 0.5, beats: ['strike', 'strike', 'strike', 'strike', 'strike'], run: { from: 0.3, to: 0.47, max: 6.2, gap: 1.3 } },
  fencer: { area: { kind: 'mark', radius: 2.4 }, lift: 1.2, topple: 0.5, beats: ['strike', 'strike', 'strike', 'strike', 'strike'], run: { from: 0.3, to: 0.47, max: 6.2, gap: 1.7 } },
  corsair: { area: { kind: 'mark', radius: 2.4 }, lift: 1.2, topple: 0.5, beats: ['cut', 'strike', 'strike', 'cut'], run: { from: 0.3, to: 0.47, max: 6.2, gap: 1.4 } },
  gladiator: { area: { kind: 'mark', radius: 2.4 }, lift: 1.2, topple: 0.5, beats: ['strike', 'strike', 'cut', 'strike'], run: { from: 0.3, to: 0.47, max: 6.2, gap: 1.35 }, rise: [[0.9, 0], [1.03, 0.42], [1.14, 0]] },
  jaguar: {
    area: { kind: 'mark', radius: 2.5 }, beats: ['cut', 'cut', 'slam'], low: [0], lift: 1.6,
    run: { from: 0.32, to: 0.5, max: 6.4, gap: 1.6 }, rise: [[0.78, 0], [0.92, 0.75], [0.97, 0.72], [1.05, 0]],
  },
  blaze: { area: { kind: 'mark', radius: 2.4 }, beats: ['strike', 'strike', 'strike', 'strike', 'strike', 'slam'], lift: 0, run: { from: 0.28, to: 0.45, max: 6.5, gap: 0.7, stay: 1.26 }, rise: [[1.2, 0], [1.4, 0.34], [1.58, 0]] },
  impi: { area: { kind: 'mark', radius: 2.7 }, beats: ['strike', 'strike', 'strike', 'slam'], lift: 1.7, run: { from: 0.34, to: 0.6, max: 7.6, gap: 1.8 } },
  crusader: { area: { kind: 'mark', radius: 2.4 }, beats: ['strike', 'slam', 'slam'], lift: 1.6, run: { from: 0.3, to: 0.52, max: 6, gap: 1.2 } },
  ryukyu: { area: { kind: 'mark', radius: 2.3 }, beats: ['strike', 'strike', 'strike', 'strike', 'slam'], lift: 1.3, run: { from: 0.28, to: 0.48, max: 6.4, gap: 1.15 } },
  kalari: { area: { kind: 'mark', radius: 2.8 }, beats: ['cut', 'cut', 'cut', 'cut', 'cut', 'cut'], lift: 1.1, topple: 0.8, run: { from: 0.2, to: 0.46, max: 7.6, gap: 1.75 } },
  rajput: { area: { kind: 'mark', radius: 2.4 }, beats: ['strike', 'cut', 'cut', 'slam'], lift: 1.6, run: { from: 0.28, to: 0.5, max: 7.2, gap: 1.25 } },
};

/** Marks where the rival stands now, or the furthest point in reach on the way there. */
export function markUltimate(f: Fighter, opp: Fighter): void {
  const { area, run } = ULTIMATE_MOTIONS[f.fighterClass];
  const dist = Math.hypot(opp.x - f.x, opp.z - f.z);
  // Out of reach of an arc or a lane it is fought on the spot
  const k = area.kind === 'mark' ? (dist < f.ultReach + area.radius ? 1 : f.ultReach / dist) : dist > (run?.reach ?? Infinity) ? 0 : 1;
  f.ultAimX = f.x + (opp.x - f.x) * k;
  f.ultAimZ = f.z + (opp.z - f.z) * k;
}

/** The marked spot and the direction keep after the rival at these speeds (metres and radians per second): faster than anyone runs. */
const LOCK = { speed: 9.5, turn: 5 } as const;
/** Share of their speed that is left to the rival until the last blow has fallen. */
const DRAG = 0.55;

function lastBlow(atk: AttackDef): number {
  return atk.multiHit?.[atk.multiHit.length - 1] ?? atk.activeEnd;
}

/** Keeps an ultimate on its target up to the last blow. Rolls and blinks still work, blow by blow. */
export function trackUltimate(f: Fighter, opp: Fighter, dt: number): void {
  if (opp.dead || f.attackTime >= lastBlow(f.attack!)) return;
  const { ultAimX, ultAimZ } = f;
  f.ultReach -= Math.hypot(f.vx, f.vz) * dt;
  if (Math.hypot(ultAimX - f.x, ultAimZ - f.z) > 0.01) {
    markUltimate(f, opp);
    const wayX = f.ultAimX - ultAimX;
    const wayZ = f.ultAimZ - ultAimZ;
    const k = Math.min(1, (LOCK.speed * dt) / Math.max(Math.hypot(wayX, wayZ), 0.0001));
    f.ultAimX = ultAimX + wayX * k;
    f.ultAimZ = ultAimZ + wayZ * k;
  }

  const dx = opp.x - f.x;
  const dz = opp.z - f.z;
  const off = Math.atan2(dx, dz) - f.ultYaw;
  const turn = Math.atan2(Math.sin(off), Math.cos(off));
  // Whoever has run past the rival does not spin round
  if (Math.hypot(dx, dz) < 1.2 || Math.abs(turn) > Math.PI / 2) return;
  const step = Math.max(-LOCK.turn * dt, Math.min(LOCK.turn * dt, turn));
  f.ultYaw += step;
  f.yaw += step;
}

/** How fast a fighter can move while the other one's ultimate is after them. */
export function ultimateDrag(opp: Fighter): number {
  return opp.attack?.id === 'ultimate' && opp.attackTime < lastBlow(opp.attack) ? DRAG : 1;
}

/** Speed that covers what is left of the run in the time that is left for it. */
export function runSpeed(f: Fighter, dt: number): number {
  const { run } = ULTIMATE_MOTIONS[f.fighterClass];
  const t = f.attackTime;
  if (!run || t <= run.from || t - dt >= (run.stay ?? run.to)) return 0;
  const ahead = (f.ultAimX - f.x) * Math.sin(f.ultYaw) + (f.ultAimZ - f.z) * Math.cos(f.ultYaw) - run.gap;
  if (t - dt >= run.to) return Math.min(Math.max(0, ahead) * 14, 4.5);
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

/** Brings the body round to the marked spot once the run has gone past it; the direction of the run stays. */
export function wheelRound(f: Fighter, dt: number): void {
  const { turn } = ULTIMATE_MOTIONS[f.fighterClass];
  if (!turn || f.attackTime < turn[0] || f.attackTime - dt >= turn[1]) return;
  const off = Math.atan2(f.ultAimX - f.x, f.ultAimZ - f.z) - f.yaw;
  f.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt / Math.max(turn[1] - f.attackTime + dt, dt));
}
