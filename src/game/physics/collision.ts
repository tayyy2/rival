import { ARENA_RADIUS, AttackDef, FIGHTER_PROFILES, PillarObstacle } from '../types';
import { Fighter } from '../entities/player';
import { getWeaponSpec } from '../weapons/definitions';

/** Keeps a fighter inside the circular stone terrace and outside arena pillars. */
export function resolveArenaObstacles(f: Fighter, pillars: PillarObstacle[]): void {
  const rad = 0.46 * f.scale;
  const maxR = ARENA_RADIUS - 0.62 - rad;
  const dSq = f.x * f.x + f.z * f.z;
  if (dSq > maxR * maxR) {
    const d = Math.sqrt(dSq);
    f.x = (f.x / d) * maxR;
    f.z = (f.z / d) * maxR;
  }
  for (let i = 0; i < pillars.length; i++) {
    const pil = pillars[i];
    const dx = f.x - pil.x;
    const dz = f.z - pil.z;
    const minD = pil.radius + rad;
    const pSq = dx * dx + dz * dz;
    if (pSq < minD * minD && pSq > 0.0001) {
      const d = Math.sqrt(pSq);
      f.x = pil.x + (dx / d) * minD;
      f.z = pil.z + (dz / d) * minD;
    }
  }
}

/** Soft body separation so standing duelists never overlap awkwardly. */
export function separateFighters(f0: Fighter, f1: Fighter): void {
  if (f0.dead || f1.dead || f0.ragdollTimer > 0 || f1.ragdollTimer > 0) return;
  const dx = f1.x - f0.x;
  const dz = f1.z - f0.z;
  const minD = 0.64 * f0.scale + 0.64 * f1.scale;
  const d = Math.hypot(dx, dz);
  if (d < minD && d > 0.001) {
    const push = (minD - d) * 0.5;
    const nx = dx / d;
    const nz = dz / d;
    f0.x -= nx * push;
    f0.z -= nz * push;
    f1.x += nx * push;
    f1.z += nz * push;
  }
}

export interface HitArcResult {
  hit: boolean;
  dist: number;
  nx: number;
  nz: number;
}

/** Evaluates whether an attacker's weapon reach and sweep arc intersect the defender. */
export function checkWeaponHitArc(att: Fighter, def: Fighter, atk: AttackDef): HitArcResult {
  const attProf = FIGHTER_PROFILES[att.fighterClass];
  const fwdX = Math.sin(att.yaw);
  const fwdZ = Math.cos(att.yaw);
  const dx = def.x - att.x;
  const dz = def.z - att.z;
  const dist = Math.hypot(dx, dz);
  const maxRange = atk.range * attProf.rangeMul + def.scale * 0.35;
  const nx = dist > 0.001 ? dx / dist : fwdX;
  const nz = dist > 0.001 ? dz / dist : fwdZ;

  if (dist > maxRange) {
    return { hit: false, dist, nx, nz };
  }
  if (nx * fwdX + nz * fwdZ < atk.arcCos && dist > 1.25) {
    return { hit: false, dist, nx, nz };
  }
  return { hit: true, dist, nx, nz };
}

/** Detects when two active melee swings collide simultaneously for a neutral CLASH. */
export function checkSimultaneousClash(a: Fighter, b: Fighter): boolean {
  if (!a.attack || !b.attack || a.dead || b.dead) return false;
  if (a.attack.id === 'ultimate' || b.attack.id === 'ultimate') return false;
  if (a.didHitThisSwing || b.didHitThisSwing) return false;

  const aActive = a.attackTime >= a.attack.windup && a.attackTime <= a.attack.activeEnd;
  const bActive = b.attackTime >= b.attack.windup && b.attackTime <= b.attack.activeEnd;
  if (!aActive || !bActive) return false;

  const wA = getWeaponSpec(a.fighterClass);
  const wB = getWeaponSpec(b.fighterClass);
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const clashRange = (Math.max(a.attack.range, b.attack.range) + 0.35) * Math.max(wA.clashRadius, wB.clashRadius) * 0.92;
  return dist <= clashRange;
}
