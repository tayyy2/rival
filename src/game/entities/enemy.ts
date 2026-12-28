import { isParryCommitted } from '../combat/block';
import { canAwaken } from '../combat/awaken';
import * as THREE from 'three';
import { AiDifficulty } from '../types';
import { FighterInput } from '../input';
import { Fighter } from './player';
import { canFeintCancel, contactTime } from '../combat/attack';
import { canFlash } from '../combat/movement';

const _aiRight = new THREE.Vector3();
const _aiFwd = new THREE.Vector3();

/**
 * Read-based PvP AI opponent:
 * - Respects stamina & posture instead of spamming attacks
 * - Punishes player whiff recovery & exhaustion windows
 * - Reads windups for timed parries / dodges
 * - Occasionally feints early heavy windups on Master/Legend to test player reads
 */
export function computeEnemyAiInput(
  ai: Fighter,
  opp: Fighter,
  camera: THREE.Camera,
  difficulty: AiDifficulty,
  fighting: boolean,
  dt: number
): FighterInput {
  const out: FighterInput = {
    moveX: 0,
    moveY: 0,
    camYawDelta: 0,
    camPitchDelta: 0,
    lightPressed: false,
    heavyPressed: false,
    heavyHeld: false,
    dodgePressed: false,
    jumpPressed: false,
    guardHeld: false,
    sprintHeld: false,
    parryPressed: false,
    ultimatePressed: false,
  };
  if (!fighting || ai.dead || opp.dead) return out;

  const dx = opp.x - ai.x;
  const dz = opp.z - ai.z;
  const dist = Math.hypot(dx, dz) || 1;
  const skill = difficulty === 'legend' ? 0.92 : difficulty === 'master' ? 0.62 : 0.3;

  ai.aiDecisionTimer -= dt;
  ai.aiGuardTimer = Math.max(0, ai.aiGuardTimer - dt);
  ai.aiFeintTimer = Math.max(0, ai.aiFeintTimer - dt);

  // Flash out of a combo rather than eat all of it, but not at the first scratch
  if (canFlash(ai, opp) && (opp.comboCount >= 2 || ai.hp < ai.maxHp * 0.25) && Math.random() < skill * 0.008) {
    out.dodgePressed = true;
    return out;
  }

  if (ai.attack?.id === 'heavy1' || ai.charging) {
    // Lets go when the plan says so, or early if the rival comes swinging
    ai.aiCharge -= dt;
    out.heavyHeld = ai.aiCharge > 0 && !(opp.attack && dist < 3.4);
  }

  if (ai.throwState === 'held') {
    out.parryPressed = Math.random() < skill * 0.045;
    return out;
  }

  // Feint early heavy windup if player reacts immediately with parry!
  if (
    ai.attack &&
    ai.attack.isHeavy &&
    canFeintCancel(ai) &&
    opp.parryWindow > 0 &&
    ai.aiFeintTimer <= 0 &&
    Math.random() < skill * 0.55
  ) {
    out.parryPressed = true;
    ai.aiFeintTimer = 1.6;
    return out;
  }

  if (opp.attack?.id === 'ultimate') {
    // It cannot be outrun: brace for all of it, if seen in time
    if (ai.aiGuardTimer <= 0 && !opp.whiffRecovering && Math.random() < skill * dt * 2.5) ai.aiGuardTimer = Math.max(0, opp.attack.activeEnd - opp.attackTime);
  } else if (opp.attack && dist < 4.5 && ai.stamina > 18 && !opp.whiffRecovering) {
    if (ai.aiSeen !== opp.attack) {
      // The better the opponent, the closer to the blow it dares to wait
      ai.aiSeen = opp.attack;
      ai.aiReact = 0.12 + Math.random() * (0.3 - skill * 0.14);
    }
    const left = contactTime(opp.attack) - opp.attackTime;
    if (left < ai.aiReact && left > 0.01 && ai.aiGuardTimer <= 0 && !isParryCommitted(ai)) {
      const roll = Math.random();
      if (opp.attack.isLow && !ai.airborne && roll < skill * 0.7) {
        // Sweeps are answered with a jump
        out.jumpPressed = true;
        ai.aiGuardTimer = 0;
        ai.aiWantAttack = true;
      } else if (roll < skill * 0.52 && ai.parryCooldown <= 0) {
        out.parryPressed = true;
      } else if (roll >= skill * 0.52 && roll < skill * 0.84) {
        // Going over the top of a swing opens the strike on the way down
        if (!opp.attack.isAntiAir && !ai.airborne && Math.random() < 0.3) {
          out.jumpPressed = true;
          ai.aiGuardTimer = 0;
          return out;
        }
        ai.aiEvade = true; // Blink aside or roll, decided below once the camera axes are known
        ai.aiGuardTimer = 0.52;
      } else {
        ai.aiGuardTimer = 0.4;
      }
    }
  }

  if (ai.aiGuardTimer > 0) {
    out.guardHeld = true;
  }

  // Half a meter buys a form: taken when there is room for it, sometimes left to grow into an ultimate
  if (canAwaken(ai) && dist > 2.6 && ai.focus < 72 && Math.random() < skill * 0.012) {
    out.guardHeld = true;
    out.ultimatePressed = true;
    return out;
  }

  if (ai.focus >= ai.maxFocus && dist < 5.2 && !ai.attack && !out.guardHeld && Math.random() < skill * 0.1) {
    out.ultimatePressed = true;
  }

  const desiredFwdX = dx / dist;
  const desiredFwdZ = dz / dist;
  const tangentX = -desiredFwdZ * ai.aiStrafeDir;
  const tangentZ = desiredFwdX * ai.aiStrafeDir;

  let wx = 0;
  let wz = 0;
  if (ai.stamina < 30 || ai.posture < 30) {
    // Disengage and recover breath instead of mashing
    wx = -desiredFwdX * 0.8 + tangentX * 0.48;
    wz = -desiredFwdZ * 0.8 + tangentZ * 0.48;
  } else if (opp.whiffRecovering && dist > 2.2) {
    // Step in aggressively to whiff-punish!
    wx = desiredFwdX;
    wz = desiredFwdZ;
  } else if (dist > 3.2) {
    wx = desiredFwdX * 0.9 + tangentX * 0.36;
    wz = desiredFwdZ * 0.9 + tangentZ * 0.36;
  } else if (dist < 1.95) {
    wx = tangentX * 0.85 - desiredFwdX * 0.25;
    wz = tangentZ * 0.85 - desiredFwdZ * 0.25;
  } else {
    wx = tangentX * 0.82;
    wz = tangentZ * 0.82;
  }

  let blinking = false;
  if (ai.aiEvade) {
    ai.aiEvade = false;
    blinking = ai.blinkCharges > 0 && Math.random() < 0.65;
    // Slip past the shoulder or straight back out of reach
    const back = Math.random() < 0.45 ? -0.9 : 0.35;
    wx = desiredFwdX * back + tangentX;
    wz = desiredFwdZ * back + tangentZ;
    out.dodgePressed = !blinking;
    out.guardHeld = blinking;
  } else if (dist > 4.4 && opp.whiffRecovering && ai.blinkCharges > 0 && ai.stamina > 55 && Math.random() < skill * 0.05) {
    // Blink in to punish a miss from out of reach
    blinking = true;
    out.guardHeld = true;
    wx = desiredFwdX;
    wz = desiredFwdZ;
  } else if (out.guardHeld) {
    // Guard + move means blink, so a plain block stands its ground
    wx = 0;
    wz = 0;
  }
  // Close a wide gap at a run
  out.sprintHeld = !out.guardHeld && dist > (ai.sprinting ? 3.6 : 5.4) && ai.stamina > (ai.sprinting ? 35 : 60);
  if (ai.sprinting && dist < 4.6 && !ai.attack && Math.random() < skill * 0.06) out.heavyPressed = true;

  if (blinking) {
    ai.prevGuardHeld = false;
    ai.aiGuardTimer = 0;
  }

  _aiRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _aiRight.y = 0;
  _aiRight.normalize();
  _aiFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
  _aiFwd.y = 0;
  _aiFwd.normalize();

  out.moveX = wx * _aiRight.x + wz * _aiRight.z;
  out.moveY = wx * _aiFwd.x + wz * _aiFwd.z;
  const mag = Math.hypot(out.moveX, out.moveY);
  if (mag > 1) {
    out.moveX /= mag;
    out.moveY /= mag;
  }

  if (ai.aiDecisionTimer <= 0) {
    ai.aiDecisionTimer = difficulty === 'legend' ? 0.46 : difficulty === 'master' ? 0.72 : 1.05;
    if (Math.random() < 0.36) ai.aiStrafeDir *= -1;
    ai.aiWantAttack = dist < 3.7 && ai.stamina > 26 && Math.random() < 0.32 + skill * 0.45;
  }

  if (ai.airborne) {
    // A second jump carries the fighter over the rival or out of a strike's way
    if (ai.airJumps > 0 && !ai.airAttackUsed && ai.vy < 1 && ai.y > 0.4 && Math.random() < skill * 0.12) {
      out.jumpPressed = true;
      out.moveX = desiredFwdX * _aiRight.x + desiredFwdZ * _aiRight.z;
      out.moveY = desiredFwdX * _aiFwd.x + desiredFwdZ * _aiFwd.z;
      return out;
    }
    // Strike on the way down
    if (!ai.airAttackUsed && ai.vy < (ai.leaptTimer > 0 ? 3 : 1.5) && dist < 4.2) {
      if (dist > 2.6 || Math.random() < 0.4) out.heavyPressed = true;
      else out.lightPressed = true;
    }
    return out;
  }

  // Nothing to gain from hitting someone who is down
  if (opp.ragdollTimer > 0 && opp.juggled) return out;

  // A raised guard is open to a throw
  if (opp.guardFactor > 0.5 && !opp.attack && dist < 2.2 && !ai.attack && ai.stamina > 30 && Math.random() < skill * 0.05) {
    out.guardHeld = true;
    out.lightPressed = true;
    out.moveX = 0;
    out.moveY = 0;
    return out;
  }

  // Finish the combo while it is landing
  if (ai.attack && ai.didHitThisSwing && ai.comboStep > 0 && opp.recoverTimer > 0 && !opp.attack && ai.stamina > 20) {
    if (Math.random() < skill * 0.12) {
      if (Math.random() < 0.35) out.heavyPressed = true;
      else out.lightPressed = true;
    }
    return out;
  }

  // Prioritize riposte on staggered foe, or whiff-punish when opponent misses!
  if (opp.staggerTimer > 0.2 && dist < 4.3 && !ai.attack && Math.random() < skill * 0.45) {
    out.heavyPressed = true;
  } else if (opp.whiffRecovering && dist < 3.6 && !ai.attack && ai.stamina > 22 && Math.random() < skill * 0.6) {
    out.lightPressed = true;
  } else if (ai.aiWantAttack && dist < 3.6 && ai.aiGuardTimer <= 0) {
    if (ai.comboStep === 0 && dist > 2.4 && ai.stamina > 60 && Math.random() < (0.08 + skill * 0.1) * (ai.airJumps > 0 ? 2.5 : 1)) {
      out.jumpPressed = true;
      out.moveX = desiredFwdX * _aiRight.x + desiredFwdZ * _aiRight.z;
      out.moveY = desiredFwdX * _aiFwd.x + desiredFwdZ * _aiFwd.z;
    } else if (ai.comboStep === 1 && Math.random() < 0.4 * skill) {
      out.heavyPressed = true;
    } else if (Math.random() < 0.3 && ai.stamina > 38) {
      out.heavyPressed = true;
      const lean = Math.random();
      ai.aiCharge = opp.guardFactor > 0.5 || Math.random() < 0.3 ? 0.5 + skill * 0.7 : 0;
      const [toward, aside] = ai.aiCharge > 0 || lean < 0.25 ? [0, 0] : lean < 0.55 ? [1, 0] : lean < 0.8 ? [0, ai.aiStrafeDir] : [-1, 0];
      const hx = desiredFwdX * toward - desiredFwdZ * aside;
      const hz = desiredFwdZ * toward + desiredFwdX * aside;
      out.moveX = hx * _aiRight.x + hz * _aiRight.z;
      out.moveY = hx * _aiFwd.x + hz * _aiFwd.z;
    } else {
      out.lightPressed = true;
    }
    ai.aiWantAttack = false;
  }

  return out;
}
