import { AttackDef, AttackKind } from '../types';
import { Fighter } from '../entities/player';
import { getWeaponSpec } from '../weapons/definitions';
import { getAttackDef } from '../weapons/attacks';
import { StaminaCallbacks, spendStamina } from './stamina';

/** Share of the active phase after which a swing can be chained or cancelled. */
export const CANCEL_POINT = 0.92;

/** Share of its listed stamina that a swing really takes. Everything else is paid in full. */
const STRIKE_COST = 0.3;

/** Radians per second a swing turns after its target until it lands: enough for someone running round, while a roll or blink still slips it. */
export const TRACKING = 6.5;

/** Holding a heavy attack back makes it hit harder; a full charge goes through a guard. */
export const CHARGE = {
  /** Point of the windup where the weapon is held. */
  holdAt: 0.42,
  /** Seconds to a full charge, and the longest it can be kept. */
  full: 0.9,
  limit: 1.5,
  damage: 0.65,
  poise: 1.1,
  /** Per second. */
  staminaDrain: 6,
} as const;

/** Goes over from a normal heavy to the held one. */
export function startCharge(f: Fighter): void {
  const def = getAttackDef(f.fighterClass, 'charged');
  f.attack = def;
  f.attackTime = def.windup * CHARGE.holdAt;
  f.lastMoveName = def.name;
  f.charge = 0;
  f.charging = true;
}

export function releaseCharge(f: Fighter): void {
  if (!f.attack) return;
  const power = Math.min(1, f.charge / CHARGE.full);
  f.attack = {
    ...f.attack,
    damage: f.attack.damage * (1 + CHARGE.damage * power),
    poiseDamage: f.attack.poiseDamage * (1 + CHARGE.poise * power),
    knockback: f.attack.knockback * (1 + 0.35 * power),
    breaksGuard: power >= 1,
  };
  f.charging = false;
}

/** The heavy attack for the way the stick leans, relative to the opponent. */
export function heavyFor(f: Fighter, opp: Fighter, moveX: number, moveZ: number): AttackKind {
  const lean = Math.hypot(moveX, moveZ);
  if (lean < 0.5) return 'heavy1';
  const dx = opp.x - f.x;
  const dz = opp.z - f.z;
  const far = (Math.hypot(dx, dz) || 1) * lean;
  const ahead = (moveX * dx + moveZ * dz) / far;
  if (ahead > 0.6) return 'heavy_forward';
  if (ahead < -0.6) return 'heavy_back';
  f.sideStep = moveX * dz - moveZ * dx > 0 ? 1 : -1;
  return 'heavy_side';
}

/** The blade needs part of the active phase to get there; hits count from this moment. */
export function contactTime(atk: AttackDef): number {
  return atk.windup + (atk.activeEnd - atk.windup) * 0.4;
}

export interface AttackStartResult {
  started: boolean;
  isUltimate: boolean;
}

export function initiateAttack(
  f: Fighter,
  opp: Fighter,
  kind: AttackKind,
  stamCb: StaminaCallbacks
): AttackStartResult {
  const def = getAttackDef(f.fighterClass, kind);
  if (kind !== 'ultimate' && !spendStamina(f, def.staminaCost * STRIKE_COST, stamCb)) {
    return { started: false, isUltimate: false };
  }

  f.attack = def;
  f.attackTime = 0;
  f.charging = false;
  f.didHitThisSwing = false;
  f.whiffRecovering = false;
  f.multiHitIdx = 0;
  f.lastMoveName = def.name;
  f.guardFactor = 0;
  f.parryWindow = 0;
  f.sprinting = false;

  // Turn crisply toward opponent on attack start (commitment happens after windup)
  if (!opp.dead) {
    f.yaw = Math.atan2(opp.x - f.x, opp.z - f.z);
  }

  if (kind === 'ultimate') {
    f.focus = 0;
    f.iframes = def.duration + 0.12;
    f.ultAimX = opp.x;
    f.ultAimZ = opp.z;
    f.ultReach = def.range;
    f.ultYaw = f.yaw;
  }

  if (kind === 'light1') {
    f.comboStep = 1;
    f.comboChainTimer = 1.18;
  } else if (kind === 'light2') {
    f.comboStep = 2;
    f.comboChainTimer = 1.24;
  } else {
    f.comboStep = 0;
    f.comboChainTimer = 0;
  }

  return { started: true, isUltimate: kind === 'ultimate' };
}

/**
 * Allows an attacker to feint-cancel ONLY during the early windup window
 * (used to bait premature parries or switch to defense against fast counters).
 * Past feintCutoff, the swing is committed and punishable!
 */
export function canFeintCancel(f: Fighter): boolean {
  if (!f.attack || f.attack.id === 'ultimate') return false;
  const spec = getWeaponSpec(f.fighterClass);
  return f.attackTime <= f.attack.windup * spec.feintCutoff;
}

export function executeFeint(f: Fighter, stamCb: StaminaCallbacks): boolean {
  if (!canFeintCancel(f)) return false;
  if (!spendStamina(f, 7, stamCb)) return false;
  f.attack = null;
  f.attackTime = 0;
  f.didHitThisSwing = false;
  f.whiffRecovering = false;
  f.comboStep = 0;
  f.comboChainTimer = 0;
  return true;
}

/** How long a light hit stuns: just enough for either follow-up to connect if it is pressed in time. */
export function comboHitstun(att: Fighter, atk: AttackDef): number {
  if (atk.id !== 'light1' && atk.id !== 'light2') return 0.3;
  const cls = att.fighterClass;
  const next =
    atk.id === 'light1'
      ? Math.max(contactTime(getAttackDef(cls, 'light2')), contactTime(getAttackDef(cls, 'rising_fang')))
      : Math.max(contactTime(getAttackDef(cls, 'light3')), contactTime(getAttackDef(cls, 'meteor_breaker')));
  return Math.max(0, atk.activeEnd * CANCEL_POINT - att.attackTime) + next + 0.07;
}

/** Updates whiff recovery state: missing a swing opens you to +25% punish damage. */
export function updateWhiffState(f: Fighter): void {
  if (!f.attack || f.attack.id === 'ultimate') {
    f.whiffRecovering = false;
    return;
  }
  f.whiffRecovering = !f.didHitThisSwing && f.attackTime > f.attack.activeEnd;
}
