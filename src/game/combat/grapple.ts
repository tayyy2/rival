import { Fighter } from '../entities/player';
import { isFacing } from './movement';

export const THROW = {
  staminaCost: 16,
  duration: 0.62,
  /** The hands close here; until then a strike beats the throw. */
  grabTime: 0.155,
  /** The victim leaves the ground here. */
  releaseTime: 0.37,
  /** The victim can break free with parry until here. */
  breakTime: 0.33,
  missDuration: 0.5,
  reach: 1.95,
  damage: 24,
} as const;

export type GrappleEvent = 'grabbed' | 'missed' | 'broken' | 'released' | null;

export function startThrow(f: Fighter): void {
  f.throwState = 'reach';
  f.throwTime = 0;
  f.attack = null;
  f.whiffRecovering = false;
  f.sprinting = false;
  f.comboStep = 0;
  f.guardFactor = 0;
}

export function clearGrapple(f: Fighter): void {
  f.throwState = null;
  f.throwTime = 0;
}

/** Throws beat guards, parries and hesitation. They lose to strikes, jumps, blinks and dodges. */
function canBeThrown(f: Fighter, opp: Fighter): boolean {
  if (opp.dead || opp.airborne || opp.iframes > 0 || opp.ragdollTimer > 0 || opp.throwState) return false;
  if (opp.attack) return false;
  const reach = THROW.reach * 0.5 * (f.scale + opp.scale);
  return Math.hypot(opp.x - f.x, opp.z - f.z) <= reach && isFacing(f, opp.x, opp.z);
}

/** Advances the thrower. The victim is driven from here too, so both stay in step. */
export function tickThrow(f: Fighter, opp: Fighter, dt: number): GrappleEvent {
  if (f.throwState === 'miss') {
    f.throwTime += dt;
    f.whiffRecovering = true;
    if (f.throwTime >= THROW.missDuration) {
      f.whiffRecovering = false;
      clearGrapple(f);
    }
    return null;
  }
  f.throwTime += dt;

  if (f.throwState === 'reach') {
    if (f.throwTime < THROW.grabTime) return null;
    if (!canBeThrown(f, opp)) {
      f.throwState = 'miss';
      f.throwTime = 0;
      return 'missed';
    }
    f.throwState = 'hold';
    opp.throwState = 'held';
    opp.throwTime = 0;
    opp.parryWindow = 0;
    opp.guardFactor = 0;
    opp.staggerTimer = 0;
    opp.recoverTimer = 0;
    opp.throwBreak = false;
    return 'grabbed';
  }

  if (f.throwState === 'hold') {
    if (opp.throwState !== 'held') {
      clearGrapple(f);
      return null;
    }
    if (opp.throwBreak && f.throwTime < THROW.breakTime) {
      clearGrapple(f);
      clearGrapple(opp);
      return 'broken';
    }
    opp.throwTime = f.throwTime - THROW.grabTime;
    if (f.throwTime >= THROW.releaseTime) {
      f.throwState = 'release';
      clearGrapple(opp);
      return 'released';
    }
    return null;
  }

  if (f.throwTime >= THROW.duration) clearGrapple(f);
  return null;
}
