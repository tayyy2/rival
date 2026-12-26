import { AttackDef, FIGHTER_PROFILES } from '../types';
import { Fighter } from '../entities/player';
import { isFacing } from './movement';
import { buffOf } from './awaken';
import { addFocus } from './focus';
import { traitDamage } from './traits';

/** One place to set how long rounds last. */
export const DAMAGE_SCALE = 0.82;

export type HitTag = 'NORMAL' | 'BACKSTAB' | 'JUGGLE' | 'LEAP STRIKE' | 'AIR HIT' | 'COUNTER' | 'PUNISH' | 'RIPOSTE' | 'BREAK';

export interface DamageCalculation {
  damage: number;
  poiseDamage: number;
  tag: HitTag;
}

/**
 * Computes PvP hit damage rewarding timing reads:
 * - COUNTER (+20%): intercepting an opponent during their attack windup
 * - PUNISH  (+25%): hitting an opponent stuck in whiff recovery after missing a swing
 * - BACKSTAB (+25%): striking an opponent who is turned away, e.g. after blinking past them
 * - LEAP STRIKE (+35%): coming down on an opponent whose swing was just jumped over
 * - JUGGLE (-50%): one extra hit on an opponent who is already knocked down
 * - AIR HIT (+15%): catching a jumping opponent
 * - RIPOSTE (+20%): punishing a staggered / parried opponent
 */
export function calculateHitDamage(
  att: Fighter,
  def: Fighter,
  atk: AttackDef,
  baseDamageOverride?: number,
  /** 0 = point blank, 1 = the very tip of the weapon's reach. */
  reachUsed = 0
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

  const fromBehind = !isFacing(def, att.x, att.z);

  if (def.ragdollTimer > 0) {
    readMul = 0.5;
    poiseMul = 0;
    tag = 'JUGGLE';
  } else if (atk.id === 'riposte') {
    readMul = 1.2;
    poiseMul = 1.15;
    tag = 'RIPOSTE';
  } else if (isStaggered) {
    readMul = 1.2;
    poiseMul = 1.1;
    tag = 'COUNTER';
  } else if (att.leaptTimer > 0 && (atk.id === 'air_light' || atk.id === 'air_heavy')) {
    readMul = 1.35;
    poiseMul = 1.6;
    tag = 'LEAP STRIKE';
  } else if (fromBehind) {
    readMul = 1.25;
    poiseMul = 1.3;
    tag = 'BACKSTAB';
  } else if (def.airborne) {
    readMul = 1.15;
    poiseMul = 1.3;
    tag = 'AIR HIT';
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
  const trait = traitDamage(att, def, atk, tag === 'BACKSTAB', reachUsed);
  const damage = Math.max(1, Math.round(baseDmg * DAMAGE_SCALE * attProf.damageMul * comboMul * readMul * trait * buffOf(att).damage * buffOf(def).taken));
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
  addFocus(a, 8);
  addFocus(b, 8);

  return { nx, nz };
}
