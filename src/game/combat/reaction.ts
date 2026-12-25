import { Fighter } from '../entities/player';
import { BONE } from '../physics/ragdoll';
import { strikingNode } from '../physics/weaponContact';
import { AttackDef } from '../types';

/** The body's answer to a blow. The hit* and getup fields go straight to the pose writer. */
export interface Reaction {
  kind: 'none' | 'hit' | 'recoil' | 'stagger' | 'block_hit' | 'down' | 'getup';
  time: number;
  duration: number;
  hitPower: number;
  /** Where the blow came from: +1 = the struck fighter's right. */
  hitSide: number;
  hitLevel: 'high' | 'mid' | 'low';
  hitBack: boolean;
  hitSeq: number;
  getupFrom: 'back' | 'front';
}

export const BLOCK_HIT_TIME = 0.25;
/** Last part of a knockdown, spent getting back on the feet. */
export const GETUP_TIME = 0.62;
/** Low enough to call it lying down, in metres at scale 1. */
const LYING_HEIGHT = 0.42;

export function createReaction(): Reaction {
  return { kind: 'none', time: 0, duration: 1, hitPower: 0, hitSide: 0, hitLevel: 'mid', hitBack: false, hitSeq: 0, getupFrom: 'back' };
}

export function react(f: Fighter, kind: Reaction['kind'], duration = 1, power = 0.5): void {
  const r = f.reaction;
  r.kind = kind;
  r.time = 0;
  r.duration = duration;
  r.hitPower = Math.min(1, power);
  r.hitSide = 0;
  r.hitLevel = 'mid';
  r.hitBack = false;
  r.hitSeq++;
}

export const reactionProgress = (r: Reaction): number => Math.min(1, r.time / r.duration);

function strikeLevel(atk: AttackDef): Reaction['hitLevel'] {
  if (atk.isLow) return 'low';
  return ['light1', 'heavy1', 'rising_fang', 'air_light', 'air_heavy', 'dash_heavy', 'charged'].includes(atk.id) ? 'high' : 'mid';
}

/** Reads the direction of the blow from the attacker's position and the way the striking limb is travelling. */
export function reactToStrike(def: Fighter, att: Fighter, atk: AttackDef, kind: 'hit' | 'block_hit', duration: number, damage: number): void {
  react(def, kind, duration, damage / 24 + (atk.isHeavy ? 0.25 : 0.12));
  const hand = att.ragdoll.pos[strikingNode(att)];
  const before = att.ragdoll.prev[strikingNode(att)];
  const mx = hand.x - before.x;
  const mz = hand.z - before.z;
  const speed = Math.hypot(mx, mz) || 1;
  const dist = Math.hypot(att.x - def.x, att.z - def.z) || 1;
  const fromX = (att.x - def.x) / dist - (mx / speed) * 1.1;
  const fromZ = (att.z - def.z) / dist - (mz / speed) * 1.1;
  const len = Math.hypot(fromX, fromZ) || 1;
  const sin = Math.sin(def.yaw);
  const cos = Math.cos(def.yaw);
  const r = def.reaction;
  r.hitSide = (fromX * cos - fromZ * sin) / len;
  r.hitBack = (att.x - def.x) * sin + (att.z - def.z) * cos < -0.2 * dist;
  r.hitLevel = strikeLevel(atk);
}

/** Starts the climb back to the feet once the body lies still enough, turned the way it fell. */
export function tryGetUp(f: Fighter): boolean {
  if (f.reaction.kind === 'getup') return true;
  if (f.ragdollTimer > GETUP_TIME) return false;
  const p = f.ragdoll.pos;
  const pelvis = p[BONE.PELVIS];
  if (pelvis.y > LYING_HEIGHT * f.scale && f.ragdollTimer > GETUP_TIME * 0.5) return false;

  const ux = p[BONE.CHEST].x - pelvis.x;
  const uz = p[BONE.CHEST].z - pelvis.z;
  const rx = p[BONE.SH_R].x - p[BONE.SH_L].x;
  const rz = p[BONE.SH_R].z - p[BONE.SH_L].z;
  const faceUp = rz * ux - rx * uz > 0; // Vertical part of right x up, which is where the chest points
  react(f, 'getup', Math.max(0.3, f.ragdollTimer));
  f.reaction.getupFrom = faceUp ? 'back' : 'front';
  f.x = pelvis.x;
  f.z = pelvis.z;
  f.vx = 0;
  f.vz = 0;
  f.yaw = faceUp ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz);
  return true;
}
