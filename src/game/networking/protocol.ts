import { FighterInput } from '../input';
import { FighterClass, GamePhase, StageId } from '../types';

/**
 * Deterministic network protocol contracts for future online PvP (rollback / lockstep).
 * Keeping simulation inputs and snapshots cleanly serializable lets local 2P PvP
 * swap seamlessly to WebSocket / WebRTC transport without rewriting combat logic.
 */
export const PROTOCOL_VERSION = 1;

export interface NetInputFrame {
  tick: number;
  playerSlot: 0 | 1;
  moveX: number;
  moveY: number;
  buttons: number; // Bitmask: light=1, heavy=2, dodge=4, guard=8, parry=16, ultimate=32, jump=64, sprint=128, heavyHeld=256
}

export const INPUT_BIT = {
  LIGHT: 1 << 0,
  HEAVY: 1 << 1,
  DODGE: 1 << 2,
  GUARD: 1 << 3,
  PARRY: 1 << 4,
  ULTIMATE: 1 << 5,
  JUMP: 1 << 6,
  SPRINT: 1 << 7,
  HEAVY_HELD: 1 << 8,
} as const;

export function encodeInputFrame(tick: number, playerSlot: 0 | 1, inp: FighterInput): NetInputFrame {
  let buttons = 0;
  if (inp.lightPressed) buttons |= INPUT_BIT.LIGHT;
  if (inp.heavyPressed) buttons |= INPUT_BIT.HEAVY;
  if (inp.dodgePressed) buttons |= INPUT_BIT.DODGE;
  if (inp.guardHeld) buttons |= INPUT_BIT.GUARD;
  if (inp.parryPressed) buttons |= INPUT_BIT.PARRY;
  if (inp.ultimatePressed) buttons |= INPUT_BIT.ULTIMATE;
  if (inp.jumpPressed) buttons |= INPUT_BIT.JUMP;
  if (inp.heavyHeld) buttons |= INPUT_BIT.HEAVY_HELD;
  if (inp.sprintHeld) buttons |= INPUT_BIT.SPRINT;
  return {
    tick,
    playerSlot,
    moveX: Math.round(inp.moveX * 1000) / 1000,
    moveY: Math.round(inp.moveY * 1000) / 1000,
    buttons,
  };
}

export function decodeInputFrame(frame: NetInputFrame): FighterInput {
  return {
    moveX: frame.moveX,
    moveY: frame.moveY,
    camYawDelta: 0,
    camPitchDelta: 0,
    lightPressed: (frame.buttons & INPUT_BIT.LIGHT) !== 0,
    heavyPressed: (frame.buttons & INPUT_BIT.HEAVY) !== 0,
    dodgePressed: (frame.buttons & INPUT_BIT.DODGE) !== 0,
    jumpPressed: (frame.buttons & INPUT_BIT.JUMP) !== 0,
    heavyHeld: (frame.buttons & INPUT_BIT.HEAVY_HELD) !== 0,
    sprintHeld: (frame.buttons & INPUT_BIT.SPRINT) !== 0,
    guardHeld: (frame.buttons & INPUT_BIT.GUARD) !== 0,
    parryPressed: (frame.buttons & INPUT_BIT.PARRY) !== 0,
    ultimatePressed: (frame.buttons & INPUT_BIT.ULTIMATE) !== 0,
  };
}

export interface NetFighterSnapshot {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  stamina: number;
  posture: number;
  focus: number;
  fighterClass: FighterClass;
  attackId: string | null;
  attackTime: number;
  parryWindow: number;
  staggerTimer: number;
  whiffRecovering: boolean;
}

export interface NetMatchPacket {
  version: number;
  tick: number;
  phase: GamePhase;
  stage: StageId;
  roundNumber: number;
  roundTimer: number;
  fighters: [NetFighterSnapshot, NetFighterSnapshot];
}
