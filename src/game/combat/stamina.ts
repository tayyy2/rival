import { FIGHTER_PROFILES } from '../types';
import { buffOf } from './awaken';
import { Fighter } from '../entities/player';
import { getTrait } from './traits';

export interface StaminaCallbacks {
  onExhausted: (f: Fighter) => void;
  onLowStaminaCallout: (f: Fighter) => void;
}

/**
 * Spends stamina for attacks, dodges, or feints.
 * Punishes mindless button-mashing with a clear exhaustion window when stamina drops too low.
 */
export function spendStamina(f: Fighter, baseCost: number, cb: StaminaCallbacks): boolean {
  const cost = baseCost * (getTrait(f.fighterClass).staminaCost ?? 1);
  if (f.exhaustedTimer > 0) {
    cb.onExhausted(f);
    return false;
  }
  const minThreshold = Math.max(8, cost * 0.45);
  if (f.stamina < minThreshold) {
    f.exhaustedTimer = 0.85;
    f.staminaDelay = 0.95;
    cb.onExhausted(f);
    cb.onLowStaminaCallout(f);
    return false;
  }
  f.stamina = Math.max(0, f.stamina - cost);
  f.staminaDelay = 0.72;
  if (f.stamina <= 0.1) {
    f.exhaustedTimer = 0.78;
    cb.onLowStaminaCallout(f);
  }
  return true;
}

/**
 * Ticks stamina & posture recovery each frame.
 * Holding guard noticeably slows stamina regen so turtling forever also loses momentum.
 */
export function tickStaminaAndPosture(f: Fighter, guardHeld: boolean, dt: number): void {
  const prof = FIGHTER_PROFILES[f.fighterClass];
  f.exhaustedTimer = Math.max(0, f.exhaustedTimer - dt);

  if (f.staminaDelay > 0) {
    f.staminaDelay -= dt;
  } else {
    const isGuarding = guardHeld && !f.attack && f.dodgeTimer <= 0;
    const rate = isGuarding ? 8.5 : prof.staminaRegen * buffOf(f).stamina;
    f.stamina = Math.min(f.maxStamina, f.stamina + rate * dt);
  }

  if (f.staggerTimer <= 0 && f.recoverTimer <= 0 && f.ragdollTimer <= 0) {
    const postureRate = f.whiffRecovering ? 4 : 14;
    f.posture = Math.min(f.maxPosture, f.posture + postureRate * dt);
  }
}
