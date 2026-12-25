import * as THREE from 'three';
import { AiDifficulty } from '../types';
import { FighterInput } from '../input';
import { Fighter } from './player';
import { canFeintCancel } from '../combat/attack';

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
    dodgePressed: false,
    guardHeld: false,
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

  // Defensive timing read when opponent swings
  if (opp.attack && dist < 4.5 && ai.stamina > 18 && !opp.whiffRecovering) {
    const windProg = opp.attackTime / Math.max(0.1, opp.attack.windup);
    if (windProg > 0.38 && windProg < 0.98 && ai.aiGuardTimer <= 0 && ai.parryCooldown <= 0) {
      const roll = Math.random();
      if (roll < skill * 0.48) {
        out.parryPressed = true;
        out.guardHeld = true;
        ai.aiGuardTimer = 0.25;
      } else if (roll < skill * 0.78) {
        out.dodgePressed = true;
        out.moveX = ai.aiStrafeDir;
        out.moveY = -0.3;
        ai.aiGuardTimer = 0.52;
      } else {
        ai.aiGuardTimer = 0.4;
      }
    }
  }

  if (ai.aiGuardTimer > 0) {
    out.guardHeld = true;
  }

  if (ai.focus >= ai.maxFocus && dist < 5.2 && !ai.attack && Math.random() < skill * 0.1) {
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
    ai.aiDecisionTimer = difficulty === 'legend' ? 0.34 : difficulty === 'master' ? 0.56 : 0.88;
    if (Math.random() < 0.36) ai.aiStrafeDir *= -1;
    ai.aiWantAttack = dist < 3.7 && ai.stamina > 26 && Math.random() < 0.32 + skill * 0.45;
  }

  // Prioritize riposte on staggered foe, or whiff-punish when opponent misses!
  if (opp.staggerTimer > 0.2 && dist < 4.3 && !ai.attack && Math.random() < skill * 0.45) {
    out.heavyPressed = true;
  } else if (opp.whiffRecovering && dist < 3.6 && !ai.attack && ai.stamina > 22 && Math.random() < skill * 0.6) {
    out.lightPressed = true;
  } else if (ai.aiWantAttack && dist < 3.6 && ai.aiGuardTimer <= 0) {
    if (ai.comboStep === 1 && Math.random() < 0.4 * skill) {
      out.heavyPressed = true;
    } else if (Math.random() < 0.24 && ai.stamina > 38) {
      out.heavyPressed = true;
    } else {
      out.lightPressed = true;
    }
    ai.aiWantAttack = false;
  }

  return out;
}
