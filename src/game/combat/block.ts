import { AttackDef, FIGHTER_PROFILES } from '../types';
import { Fighter } from '../entities/player';
import { DAMAGE_SCALE } from './damage';
import { addFocus } from './focus';
import { getTrait } from './traits';

/** Contact this soon after pressing parry is a perfect parry; later contact is only a deflection. */
export const PERFECT_PARRY_TIME = 0.2;

/** After a missed parry the guard stays down until this long after the button press. */
const PARRY_WHIFF_TIME = 0.55;

/** Pressing again before the next parry is ready makes it wait at least this long: one press in time beats many. */
const MASH_WAIT = 0.35;

/** A parry is a commitment: while it is out, and just after it misses, a held guard does not block. */
export function isParryCommitted(f: Fighter): boolean {
  if (f.parryWindow > 0) return true;
  return !f.parryLandedThisWindow && f.parryAge < PARRY_WHIFF_TIME;
}

/** Drops the whiff penalty when another move (blink, jump) replaces the parry. */
export function cancelParry(f: Fighter): void {
  f.parryWindow = 0;
  f.parryAge = PARRY_WHIFF_TIME;
}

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
    def.parryCooldown = Math.max(def.parryCooldown, MASH_WAIT);
    return { triggered: false, windowDuration: 0, cooldownDuration: 0, penalized: false };
  }
  const spam = Math.min(def.parrySpamCount, 3);
  const windowDuration = Math.max(0.22, 0.38 - spam * 0.06);
  const cooldownDuration = 0.65 + spam * 0.22;

  def.attack = null;
  def.whiffRecovering = false;
  def.parryWindow = windowDuration;
  def.parryAge = 0;
  def.parryCooldown = cooldownDuration;
  def.parryLandedThisWindow = false;
  def.guardFactor = 0;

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
  f.parryAge += dt;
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
  def.stunParry = false;
  def.totalParries++;
  def.parryLandedThisWindow = true;
  def.parrySpamCount = 0;
  def.parrySpamDecay = 0;
  def.parryCooldown = 0; // Chain-parry reward when timing is genuinely accurate
  def.parryFlash = 1.0;
  def.stamina = Math.min(def.maxStamina, def.stamina + 36);
  def.exhaustedTimer = 0;
  addFocus(def, 28);
  def.comboCount++;
  def.comboTimer = comboWindow;
  if (def.comboCount > def.maxCombo) def.maxCombo = def.comboCount;

  att.attack = null;
  att.whiffRecovering = false;
  att.staggerTimer = 2.15 + (getTrait(def.fighterClass).trap ?? 0);
  att.posture = 0;
  att.hitFlash = 1.0;
}

/** Late parry: the blow is turned aside and the attacker recoils, but there is no riposte opening. */
export function applyDeflection(att: Fighter, def: Fighter, atk: AttackDef): void {
  def.parryLandedThisWindow = true;
  def.parryCooldown = Math.min(def.parryCooldown, 0.3);
  def.parryFlash = 0.55;
  def.stamina = Math.max(0, def.stamina - (atk.isHeavy ? 10 : 4));
  addFocus(def, 10);
  def.recoverTimer = 0;

  att.attack = null;
  att.whiffRecovering = false;
  att.recoverTimer = (atk.isHeavy ? 0.5 : 0.38) + (getTrait(def.fighterClass).trap ?? 0);
  att.posture = Math.max(6, att.posture - (atk.isHeavy ? 30 : 18));
  att.hitFlash = 0.5;
}

export interface BlockOutcome {
  guardBroken: boolean;
  chipDamage: number;
  staminaCost: number;
}

/** Resolves a standard guard block against an incoming attack. */
export function resolveGuardBlock(att: Fighter, def: Fighter, atk: AttackDef): BlockOutcome {
  const attProf = FIGHTER_PROFILES[att.fighterClass];
  const pressure = (getTrait(att.fighterClass).guardCrush ?? 1) * (getTrait(def.fighterClass).blockCost ?? 1);
  // All blows of an ultimate together weigh as much as a heavy and a half
  const share = atk.id === 'ultimate' ? 1.5 / (atk.multiHit?.length ?? 1) : 1;
  const stamCost = (atk.isHeavy ? 28 : 14) * attProf.poiseMul * pressure * share;
  def.stamina = Math.max(0, def.stamina - stamCost);
  def.staminaDelay = 0.85;
  def.posture = Math.max(0, def.posture - atk.poiseDamage * 0.55 * pressure * share);
  def.hitFlash = 0.45;
  def.blockedTimer = 1.2;

  const guardBroken = atk.breaksGuard === true || def.stamina <= 0 || def.posture <= 0;
  if (guardBroken) {
    def.staggerTimer = 1.25;
    def.exhaustedTimer = 0.6;
    // Come back with something in the tank, or one break chains into the next
    def.posture = def.maxPosture * 0.55;
    def.stamina = Math.max(def.stamina, 35);
    const chipDamage = Math.round(atk.damage * DAMAGE_SCALE * 0.2);
    def.hp = Math.max(1, def.hp - chipDamage);
    return { guardBroken: true, chipDamage, staminaCost: stamCost };
  }
  const { pierce } = getTrait(att.fighterClass);
  if (!pierce) return { guardBroken: false, chipDamage: 0, staminaCost: stamCost };
  const chipDamage = Math.round(atk.damage * DAMAGE_SCALE * attProf.damageMul * pierce);
  def.hp = Math.max(1, def.hp - chipDamage);
  return { guardBroken: false, chipDamage, staminaCost: stamCost };
}
