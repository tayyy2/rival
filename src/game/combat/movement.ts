import { Fighter } from '../entities/player';
import { cancelParry } from './block';
import { getTrait } from './traits';

export const JUMP = {
  staminaCost: 10,
  speed: 6.7,
  gravity: 19,
  /** Seconds of soft-knee landing during which the next jump is not possible. */
  landing: 0.14,
} as const;

export const BLINK = {
  staminaCost: 15,
  distance: 2.7,
  duration: 0.26,
  iframes: 0.28,
  cooldown: 0.55,
} as const;

/** The way out of a beating: vanish from hitstun, a hold or the floor. */
export const FLASH = {
  charges: 3,
  /** Seconds for one charge to come back. */
  recharge: 12,
  distance: 3.6,
  iframes: 0.5,
} as const;

export const SPRINT = {
  speedMul: 1.6,
  /** Per second, about six seconds from a full bar. */
  staminaDrain: 16,
  /** Below this a new sprint cannot start; one already running may use the rest. */
  minStamina: 12,
} as const;

const DIVE_SPEED = 17;
/** Share of gravity left while gliding on open wings, and the fastest glide down. */
const GLIDE = { gravity: 0.42, sink: 3.1 } as const;

/** On the ground, or with a jump left in the air. */
export function canJump(f: Fighter): boolean {
  return f.airborne ? f.airJumps > 0 && !f.airAttackUsed && f.y > 0.25 : f.landTimer <= 0;
}

export function startJump(f: Fighter, dirX: number, dirZ: number, runSpeed: number): void {
  if (f.airborne) {
    f.airJumps--;
    f.gliding = true;
  }
  f.vy = JUMP.speed * (getTrait(f.fighterClass).jumpSpeed ?? 1);
  f.airborne = true;
  f.airAttackUsed = false;
  f.guardFactor = 0;
  cancelParry(f);
  // Carry the running momentum into the leap
  if (Math.hypot(dirX, dirZ) > 0.15) {
    f.vx = dirX * runSpeed * 1.15;
    f.vz = dirZ * runSpeed * 1.15;
  }
}

/** Moves an airborne fighter vertically. Returns true on the step the feet touch the ground. */
export function tickAirborne(f: Fighter, dt: number): boolean {
  f.landTimer = Math.max(0, f.landTimer - dt);
  // An ultimate in the air keeps to its own curve
  if (!f.airborne || f.attack?.id === 'ultimate') return false;

  let gravity: number = JUMP.gravity;
  if (f.gliding && !f.attack && f.vy < 0) {
    gravity *= GLIDE.gravity;
    f.vy = Math.max(f.vy, -GLIDE.sink);
  }
  if (f.attack?.id === 'air_heavy') {
    if (f.attackTime < f.attack.windup) {
      // Hang for a moment while the weapon goes up, so the opponent can read it
      gravity *= 0.3;
      f.vy = Math.max(f.vy, -0.4);
    } else {
      f.vy = -DIVE_SPEED;
    }
  }
  f.vy -= gravity * dt;
  f.y += f.vy * dt;
  if (f.y > 0) return false;

  groundFighter(f);
  f.landTimer = JUMP.landing;
  return true;
}

/** Updates and returns whether the fighter is running flat out this step. */
export function tickSprint(f: Fighter, wanted: boolean, dt: number): boolean {
  f.sprinting = wanted && f.exhaustedTimer <= 0 && f.stamina > (f.sprinting ? 0 : SPRINT.minStamina);
  if (f.sprinting) {
    f.stamina = Math.max(0, f.stamina - SPRINT.staminaDrain * (getTrait(f.fighterClass).sprintCost ?? 1) * dt);
    f.staminaDelay = Math.max(f.staminaDelay, 0.35);
  }
  return f.sprinting;
}

export function groundFighter(f: Fighter): void {
  f.y = 0;
  f.vy = 0;
  f.airborne = false;
  f.gliding = false;
  f.airJumps = getTrait(f.fighterClass).airJumps ?? 0;
}

/**
 * Guard + move = blink. Only the moment the two inputs come together counts,
 * so walking behind a raised guard does not burn stamina.
 */
export function wantsBlink(f: Fighter, guardHeld: boolean, moveMag: number): boolean {
  const moving = moveMag > 0.5;
  const together = guardHeld && moving && (!f.prevGuardHeld || !f.prevMoving);
  f.prevGuardHeld = guardHeld;
  f.prevMoving = moving;
  return together && f.blinkCharges > 0 && f.blinkTimer <= 0 && (!f.airborne || !!getTrait(f.fighterClass).airDash);
}

/** Charges come back one at a time. */
export function tickBlinkCharges(f: Fighter, dt: number): void {
  if (f.blinkCooldown <= 0) return;
  f.blinkCooldown -= dt;
  if (f.blinkCooldown > 0) return;
  const max = getTrait(f.fighterClass).blinkCharges ?? 1;
  f.blinkCharges = Math.min(max, f.blinkCharges + 1);
  f.blinkCooldown = f.blinkCharges < max ? BLINK.cooldown : 0;
}

export function startBlink(f: Fighter, dirX: number, dirZ: number): void {
  f.blinkCharges--;
  if (f.blinkCooldown <= 0) f.blinkCooldown = BLINK.cooldown;
  beginBlink(f, dirX, dirZ, BLINK.distance);
}

function beginBlink(f: Fighter, dirX: number, dirZ: number, distance: number): void {
  const len = Math.hypot(dirX, dirZ) || 1;
  f.blinkDirX = dirX / len;
  f.blinkDirZ = dirZ / len;
  f.blinkTimer = BLINK.duration;
  f.blinkDistance = distance;
  f.iframes = Math.max(f.iframes, BLINK.iframes);
  f.postDodgeWindow = 0.5;
  f.sprinting = false;
  f.attack = null;
  f.whiffRecovering = false;
  cancelParry(f);
  f.guardFactor = 0;
}

export function tickFlashCharges(f: Fighter, dt: number): void {
  if (f.flashCharges >= FLASH.charges) return;
  f.flashTimer += dt;
  if (f.flashTimer < FLASH.recharge) return;
  f.flashTimer = 0;
  f.flashCharges++;
}

/**
 * Being hit, held or knocked down always qualifies. A guard-broken or parried fighter does not until
 * the punish lands, and an unfinished swing is only worth a charge while a strike is on its way.
 */
export function canFlash(f: Fighter, opp: Fighter): boolean {
  if (f.flashCharges <= 0 || f.blinkTimer > 0 || f.dodgeTimer > 0) return false;
  if (f.ragdollTimer > 0 || f.throwState === 'held') return true;
  if (f.staggerTimer > 0) return false;
  if (f.recoverTimer > 0) return true;
  if (!f.attack || f.attack.id === 'ultimate' || f.attackTime > f.attack.activeEnd * 0.92) return false;
  return !!opp.attack && !opp.whiffRecovering && opp.attackTime < opp.attack.activeEnd && Math.hypot(opp.x - f.x, opp.z - f.z) < 6;
}

export function startFlash(f: Fighter, dirX: number, dirZ: number): void {
  f.flashCharges--;
  if (f.ragdollTimer > 0) groundFighter(f);
  f.ragdollTimer = 0;
  f.recoverTimer = 0;
  f.reaction.kind = 'none';
  f.staggerTimer = 0;
  f.juggled = false;
  f.throwState = null;
  f.throwTime = 0;
  f.vx = 0;
  f.vz = 0;
  f.ragdoll.stopMotion();
  beginBlink(f, dirX, dirZ, FLASH.distance);
  f.iframes = Math.max(f.iframes, FLASH.iframes);
}

/** True when the defender is turned towards the attacker; nobody blocks a blade behind their back. */
export function isFacing(def: Fighter, attX: number, attZ: number): boolean {
  const dx = attX - def.x;
  const dz = attZ - def.z;
  const d = Math.hypot(dx, dz) || 1;
  return (dx * Math.sin(def.yaw) + dz * Math.cos(def.yaw)) / d > -0.1;
}
