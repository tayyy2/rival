import {
  AttackDef,
  FIGHTER_PROFILES,
  FighterClass,
  GameMode,
  InputBinding,
} from '../types';
import { ActiveRagdoll } from '../physics/ragdoll';
import { StickmanVisualRig } from '../rendering/stickmanMesh';
import { ArenaTextures } from '../rendering/textures';
import { getWeaponSpec } from '../weapons/definitions';

export interface Fighter {
  id: 0 | 1;
  label: string;
  fighterClass: FighterClass;
  binding: InputBinding;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  staminaDelay: number;
  exhaustedTimer: number;
  posture: number;
  maxPosture: number;
  focus: number;
  maxFocus: number;
  roundsWon: number;
  scale: number;
  ragdoll: ActiveRagdoll;
  rig: StickmanVisualRig;
  hitFlash: number;
  guardFactor: number;
  parryWindow: number;
  parryCooldown: number;
  parryFlash: number;
  /** Tracks consecutive whiffed parries so players cannot mash parry without penalty. */
  parrySpamCount: number;
  parrySpamDecay: number;
  parryLandedThisWindow: boolean;
  iframes: number;
  dodgeTimer: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  postDodgeWindow: number;
  staggerTimer: number;
  ragdollTimer: number;
  recoverTimer: number;
  dead: boolean;
  victory: boolean;
  attack: AttackDef | null;
  attackTime: number;
  didHitThisSwing: boolean;
  /** True after an attack passes its active window without connecting (Punish vulnerable!). */
  whiffRecovering: boolean;
  multiHitIdx: number;
  comboStep: number;
  comboChainTimer: number;
  comboCount: number;
  comboTimer: number;
  lastMoveName: string;
  // Ultimate aim snapshot so targeted sky-lances / fissures are dodgeable
  ultAimX: number;
  ultAimZ: number;
  ultYaw: number;
  // AI brain state
  aiDecisionTimer: number;
  aiStrafeDir: number;
  aiGuardTimer: number;
  aiWantAttack: boolean;
  aiFeintTimer: number;
  // Match stats
  totalDamageDealt: number;
  totalParries: number;
  maxCombo: number;
}

export function createFighter(
  slot: 0 | 1,
  fighterClass: FighterClass,
  binding: InputBinding,
  mode: GameMode,
  textures: ArenaTextures
): Fighter {
  const profile = FIGHTER_PROFILES[fighterClass];
  const weapon = getWeaponSpec(fighterClass);
  const ragdoll = new ActiveRagdoll(profile.scale, profile.hasScarf);
  ragdoll.useTwoHandGrip = weapon.twoHanded;

  const rig = new StickmanVisualRig({
    playerSlot: slot,
    fighterClass,
    scale: profile.scale,
    metalRoughMap: textures.metalRough,
    armorNormalMap: textures.armorNormal,
    skinNormalMap: textures.skinNormal,
    skinRoughMap: textures.skinRough,
    contactShadowMap: textures.contactShadow,
    fabricBumpMap: textures.fabricBump,
    fabricRoughMap: textures.fabricRough,
    fabricNormalMap: textures.fabricNormal,
    leatherBumpMap: textures.leatherBump,
    leatherRoughMap: textures.leatherRough,
    eyeIrisMap: textures.eyeIris,
    woodColorMap: textures.woodColor,
    bambooColorMap: textures.bambooColor,
    bambooBumpMap: textures.bambooBump,
    lacquerColorMap: textures.lacquerColor,
  });

  const startX = slot === 0 ? -3.8 : 3.8;
  const startYaw = slot === 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
  ragdoll.resetAt(startX, 0, 0);

  return {
    id: slot,
    label: slot === 0 ? 'P1' : mode === 'cpu' ? 'CPU' : 'P2',
    fighterClass,
    binding,
    x: startX,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: startYaw,
    hp: profile.maxHp,
    maxHp: profile.maxHp,
    stamina: 100,
    maxStamina: 100,
    staminaDelay: 0,
    exhaustedTimer: 0,
    posture: 100,
    maxPosture: 100,
    focus: 0,
    maxFocus: 100,
    roundsWon: 0,
    scale: profile.scale,
    ragdoll,
    rig,
    hitFlash: 0,
    guardFactor: 0,
    parryWindow: 0,
    parryCooldown: 0,
    parryFlash: 0,
    parrySpamCount: 0,
    parrySpamDecay: 0,
    parryLandedThisWindow: false,
    iframes: 0,
    dodgeTimer: 0,
    dodgeDirX: 0,
    dodgeDirZ: 0,
    postDodgeWindow: 0,
    staggerTimer: 0,
    ragdollTimer: 0,
    recoverTimer: 0,
    dead: false,
    victory: false,
    attack: null,
    attackTime: 0,
    didHitThisSwing: false,
    whiffRecovering: false,
    multiHitIdx: 0,
    comboStep: 0,
    comboChainTimer: 0,
    comboCount: 0,
    comboTimer: 0,
    lastMoveName: '',
    ultAimX: 0,
    ultAimZ: 0,
    ultYaw: startYaw,
    aiDecisionTimer: 0.3,
    aiStrafeDir: slot === 0 ? 1 : -1,
    aiGuardTimer: 0,
    aiWantAttack: false,
    aiFeintTimer: 0,
    totalDamageDealt: 0,
    totalParries: 0,
    maxCombo: 0,
  };
}

export function resetFighterForRound(f: Fighter, startX: number, startYaw: number): void {
  f.x = startX;
  f.z = 0;
  f.vx = 0;
  f.vz = 0;
  f.yaw = startYaw;
  f.hp = f.maxHp;
  f.stamina = f.maxStamina;
  f.staminaDelay = 0;
  f.exhaustedTimer = 0;
  f.posture = f.maxPosture;
  f.dead = false;
  f.victory = false;
  f.attack = null;
  f.attackTime = 0;
  f.didHitThisSwing = false;
  f.whiffRecovering = false;
  f.dodgeTimer = 0;
  f.iframes = 0;
  f.guardFactor = 0;
  f.parryWindow = 0;
  f.parryCooldown = 0;
  f.parryFlash = 0;
  f.parrySpamCount = 0;
  f.parrySpamDecay = 0;
  f.parryLandedThisWindow = false;
  f.staggerTimer = 0;
  f.ragdollTimer = 0;
  f.recoverTimer = 0;
  f.hitFlash = 0;
  f.comboStep = 0;
  f.comboCount = 0;
  f.comboTimer = 0;
  f.ragdoll.poseBlend = 0.94;
  f.ragdoll.resetAt(f.x, 0, f.z);
  f.rig.resetTrailAt(f.x, 1.2, f.z);
  f.rig.setHitFlash(0);
}
