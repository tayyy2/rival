import { AttackDef, FIGHTER_PROFILES } from '../types';
import { Fighter } from '../entities/player';

export interface ParryTriggerResult {
  triggered: boolean;
  windowDuration: number;
  cooldownDuration: number;
  penalized: boolean;
}

/**
 * Activates a parry stance. Repeatedly whiffing parry triggers escalating
 * cooldowns and slightly tighter windows so players must read timing instead of mashing.
 */
export function tryTriggerParry(def: Fighter): ParryTriggerResult {
  if (def.parryCooldown > 0) {
    return { triggered: false, windowDuration: 0, cooldownDuration: 0, penalized: false };
  }
  const spam = Math.min(def.parrySpamCount, 3);
  const windowDuration = Math.max(0.22, 0.38 - spam * 0.06);
  const cooldownDuration = 0.65 + spam * 0.22;

  def.attack = null;
  def.whiffRecovering = false;
  def.parryWindow = windowDuration;
  def.parryCooldown = cooldownDuration;
  def.parryLandedThisWindow = false;
  def.guardFactor = 1.0;

  return {
    triggered: true,
    windowDuration,
    cooldownDuration,
    penalized: spam > 0,
  };
}

/** Ticks parry timers and tracks missed parries to discourage mindless parry spam. */
export function tickParryState(f: Fighter, dt: number): void {
  const prevWin = f.parryWindow;
  f.parryWindow = Math.max(0, f.parryWindow - dt);
  f.parryCooldown = Math.max(0, f.parryCooldown - dt);
  f.parryFlash = Math.max(0, f.parryFlash - dt * 2.8);

  if (prevWin > 0 && f.parryWindow === 0 && !f.parryLandedThisWindow) {
    f.parrySpamCount = Math.min(3, f.parrySpamCount + 1);
    f.parrySpamDecay = 2.0;
  }

  if (f.parrySpamCount > 0) {
    f.parrySpamDecay -= dt;
    if (f.parrySpamDecay <= 0) {
      f.parrySpamCount = Math.max(0, f.parrySpamCount - 1);
      f.parrySpamDecay = 1.4;
    }
  }
}

export function applySuccessfulParry(att: Fighter, def: Fighter, comboWindow: number): void {
  def.totalParries++;
  def.parryLandedThisWindow = true;
  def.parrySpamCount = 0;
  def.parrySpamDecay = 0;
  def.parryCooldown = 0; // Chain-parry reward when timing is genuinely accurate
  def.parryFlash = 1.0;
  def.stamina = Math.min(def.maxStamina, def.stamina + 36);
  def.exhaustedTimer = 0;
  def.focus = Math.min(def.maxFocus, def.focus + 28);
  def.comboCount++;
  def.comboTimer = comboWindow;
  if (def.comboCount > def.maxCombo) def.maxCombo = def.comboCount;

  att.attack = null;
  att.whiffRecovering = false;
  att.staggerTimer = 2.15;
  att.posture = 0;
  att.hitFlash = 1.0;
}

export interface BlockOutcome {
  guardBroken: boolean;
  chipDamage: number;
  staminaCost: number;
}

/** Resolves a standard guard block against an incoming attack. */
export function resolveGuardBlock(att: Fighter, def: Fighter, atk: AttackDef): BlockOutcome {
  const attProf = FIGHTER_PROFILES[att.fighterClass];
  const stamCost = (atk.isHeavy ? 28 : 14) * attProf.poiseMul;
  def.stamina = Math.max(0, def.stamina - stamCost);
  def.staminaDelay = 0.85;
  def.posture = Math.max(0, def.posture - atk.poiseDamage * 0.55);
  def.hitFlash = 0.45;

  const guardBroken = def.stamina <= 0 || def.posture <= 0;
  if (guardBroken) {
    def.staggerTimer = 1.7;
    def.exhaustedTimer = 1.1;
    const chipDamage = Math.round(atk.damage * 0.2);
    def.hp = Math.max(1, def.hp - chipDamage);
    return { guardBroken: true, chipDamage, staminaCost: stamCost };
  }
  return { guardBroken: false, chipDamage: 0, staminaCost: stamCost };
}
