import { AttackDef, FIGHTER_PROFILES } from '../types';
import { Fighter } from '../entities/player';

export type HitTag = 'NORMAL' | 'COUNTER' | 'PUNISH' | 'RIPOSTE' | 'BREAK';

export interface DamageCalculation {
  damage: number;
  poiseDamage: number;
  tag: HitTag;
}

/**
 * Computes PvP hit damage rewarding timing reads:
 * - COUNTER (+20%): intercepting an opponent during their attack windup
 * - PUNISH  (+25%): hitting an opponent stuck in whiff recovery after missing a swing
 * - RIPOSTE (+20%): punishing a staggered / parried opponent
 */
export function calculateHitDamage(
  att: Fighter,
  def: Fighter,
  atk: AttackDef,
  baseDamageOverride?: number
): DamageCalculation {
  const attProf = FIGHTER_PROFILES[att.fighterClass];
  const comboMul = 1 + Math.min(att.comboCount, 18) * 0.02;

  const isStaggered = def.staggerTimer > 0;
  const isWhiffPunish = !isStaggered && def.whiffRecovering;
  const isWindupCounter =
    !isStaggered &&
    !isWhiffPunish &&
    def.attack !== null &&
    def.attackTime < def.attack.windup;

  let readMul = 1.0;
  let poiseMul = 1.0;
  let tag: HitTag = 'NORMAL';

  if (atk.id === 'riposte') {
    readMul = 1.2;
    poiseMul = 1.15;
    tag = 'RIPOSTE';
  } else if (isStaggered) {
    readMul = 1.2;
    poiseMul = 1.1;
    tag = 'COUNTER';
  } else if (isWhiffPunish) {
    readMul = 1.25;
    poiseMul = 1.25;
    tag = 'PUNISH';
  } else if (isWindupCounter) {
    readMul = 1.2;
    poiseMul = 1.2;
    tag = 'COUNTER';
  }

  const baseDmg = baseDamageOverride !== undefined ? baseDamageOverride : atk.damage;
  const damage = Math.round(baseDmg * attProf.damageMul * comboMul * readMul);
  const poiseDamage = atk.poiseDamage * attProf.poiseMul * poiseMul;

  return { damage, poiseDamage, tag };
}

/** Applies a neutral simultaneous clash when two active swings collide. */
export function applyBladeClash(a: Fighter, b: Fighter): { nx: number; nz: number } {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz) || 1;
  const nx = dx / dist;
  const nz = dz / dist;

  a.attack = null;
  b.attack = null;
  a.didHitThisSwing = true;
  b.didHitThisSwing = true;
  a.whiffRecovering = false;
  b.whiffRecovering = false;
  a.recoverTimer = 0.24;
  b.recoverTimer = 0.24;
  a.posture = Math.max(8, a.posture - 12);
  b.posture = Math.max(8, b.posture - 12);
  a.hitFlash = 0.65;
  b.hitFlash = 0.65;
  a.vx = -nx * 5.8;
  a.vz = -nz * 5.8;
  b.vx = nx * 5.8;
  b.vz = nz * 5.8;
  a.focus = Math.min(a.maxFocus, a.focus + 8);
  b.focus = Math.min(b.maxFocus, b.focus + 8);

  return { nx, nz };
}
