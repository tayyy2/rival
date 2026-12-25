import { ATTACK_DEFS, AttackKind, getUltimateDef } from '../types';
import { Fighter } from '../entities/player';
import { getWeaponSpec } from '../weapons/definitions';
import { StaminaCallbacks, spendStamina } from './stamina';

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
  const def = kind === 'ultimate' ? getUltimateDef(f.fighterClass) : ATTACK_DEFS[kind];
  if (kind !== 'ultimate' && !spendStamina(f, def.staminaCost, stamCb)) {
    return { started: false, isUltimate: false };
  }

  f.attack = def;
  f.attackTime = 0;
  f.didHitThisSwing = false;
  f.whiffRecovering = false;
  f.multiHitIdx = 0;
  f.lastMoveName = def.name;
  f.guardFactor = 0;
  f.parryWindow = 0;

  // Turn crisply toward opponent on attack start (commitment happens after windup)
  if (!opp.dead) {
    f.yaw = Math.atan2(opp.x - f.x, opp.z - f.z);
  }

  if (kind === 'ultimate') {
    f.focus = 0;
    f.iframes = def.duration + 0.12;
    f.ultAimX = opp.x;
    f.ultAimZ = opp.z;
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

/** Updates whiff recovery state: missing a swing opens you to +25% punish damage. */
export function updateWhiffState(f: Fighter): void {
  if (!f.attack || f.attack.id === 'ultimate') {
    f.whiffRecovering = false;
    return;
  }
  f.whiffRecovering = !f.didHitThisSwing && f.attackTime > f.attack.activeEnd;
}
