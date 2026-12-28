import type { Ablaze } from '../combat/fire';
import { FLASH } from '../combat/movement';
import { Reaction, createReaction } from '../combat/reaction';
import { getTrait } from '../combat/traits';
import {
  AttackDef,
  FIGHTER_PROFILES,
  FighterClass,
  GameMode,
  InputBinding,
} from '../types';
import { ActiveRagdoll } from '../physics/ragdoll';
import { WhipBlade } from '../physics/whipBlade';
import { WeaponTrace } from '../physics/weaponContact';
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
  /** Height of the feet above the ground. */
  y: number;
  vy: number;
  airborne: boolean;
  airAttackUsed: boolean;
  /** Jumps left before landing. */
  airJumps: number;
  /** Coming down softly after an air jump. */
  gliding: boolean;
  /** Seconds of bleeding left, health lost per second, and what a wound or broken ground has not yet taken. */
  bleedTimer: number;
  bleedRate: number;
  hurtDebt: number;
  /** Seconds left with a hurt leg. */
  hobbleTimer: number;
  /** Swing that has already broken the ground. */
  brokeGround: AttackDef | null;
  landTimer: number;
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
  ablaze: Ablaze;
  hitFlash: number;
  /** Seconds left of the awakened form, and of its opening. */
  formTimer: number;
  formRise: number;
  guardFactor: number;
  parryWindow: number;
  /** Seconds since the parry was pressed; early contact is a perfect parry. */
  parryAge: number;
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
  blinkTimer: number;
  /** Time until the next blink charge is back. */
  blinkCooldown: number;
  blinkCharges: number;
  blinkDirX: number;
  blinkDirZ: number;
  blinkDistance: number;
  flashCharges: number;
  /** Progress towards the next flash charge. */
  flashTimer: number;
  prevGuardHeld: boolean;
  sprinting: boolean;
  prevMoving: boolean;
  staggerTimer: number;
  ragdollTimer: number;
  recoverTimer: number;
  reaction: Reaction;
  /** Already struck once while knocked down; no more until they are up again. */
  juggled: boolean;
  /** Runs after jumping over a strike; an air attack in that time hits harder. */
  leaptTimer: number;
  /** Runs after stopping a blow with the guard. */
  blockedTimer: number;
  /** 'held' is the victim's side of a throw, the rest are the thrower's. */
  throwState: 'reach' | 'hold' | 'release' | 'miss' | 'held' | null;
  throwTime: number;
  throwBreak: boolean;
  dead: boolean;
  victory: boolean;
  attack: AttackDef | null;
  attackTime: number;
  /** Holding a heavy attack back, and for how many seconds. */
  charging: boolean;
  charge: number;
  /** Way round the opponent for a circling heavy, +1 = to the fighter's right. */
  sideStep: 1 | -1;
  aiCharge: number;
  /** Parrying in the middle of a combo: only good timing gets out of it, nothing else does until it lands or fails. */
  stunParry: boolean;
  /** The swing it is watching, and how many seconds before contact it answers. */
  aiSeen: Fighter['attack'];
  aiReact: number;
  weaponTrace: WeaponTrace;
  didHitThisSwing: boolean;
  /** True after an attack passes its active window without connecting (Punish vulnerable!). */
  whiffRecovering: boolean;
  multiHitIdx: number;
  comboStep: number;
  comboChainTimer: number;
  comboCount: number;
  comboTimer: number;
  lastMoveName: string;
  // Where an ultimate was aimed when it began, so it can be dodged
  ultAimX: number;
  ultAimZ: number;
  /** What is left of its reach after the way already run. */
  ultReach: number;
  ultYaw: number;
  // AI brain state
  aiDecisionTimer: number;
  aiStrafeDir: number;
  aiGuardTimer: number;
  aiWantAttack: boolean;
  aiFeintTimer: number;
  aiEvade: boolean;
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
  if (weapon.whip) ragdoll.whip = new WhipBlade(weapon.whip * profile.scale);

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
    y: 0,
    vy: 0,
    airborne: false,
    airAttackUsed: false,
    airJumps: getTrait(fighterClass).airJumps ?? 0,
    gliding: false,
    bleedTimer: 0,
    bleedRate: 0,
    hurtDebt: 0,
    brokeGround: null,
    hobbleTimer: 0,
    landTimer: 0,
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
    ablaze: { left: 0, rate: 0, debt: 0 },
    hitFlash: 0,
    formTimer: 0,
    formRise: 0,
    guardFactor: 0,
    parryWindow: 0,
    parryAge: 99,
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
    blinkTimer: 0,
    blinkCooldown: 0,
    blinkCharges: getTrait(fighterClass).blinkCharges ?? 1,
    blinkDirX: 0,
    blinkDirZ: 0,
    blinkDistance: 0,
    flashCharges: FLASH.charges,
    flashTimer: 0,
    prevGuardHeld: false,
    sprinting: false,
    prevMoving: false,
    staggerTimer: 0,
    ragdollTimer: 0,
    recoverTimer: 0,
    reaction: createReaction(),
    juggled: false,
    leaptTimer: 0,
    blockedTimer: 0,
    throwState: null,
    throwTime: 0,
    throwBreak: false,
    dead: false,
    victory: false,
    attack: null,
    attackTime: 0,
    charging: false,
    charge: 0,
    sideStep: 1,
    aiCharge: 0,
    stunParry: false,
    aiSeen: null,
    aiReact: 0,
    weaponTrace: new WeaponTrace(),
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
    ultReach: 0,
    ultYaw: startYaw,
    aiDecisionTimer: 0.3,
    aiStrafeDir: slot === 0 ? 1 : -1,
    aiGuardTimer: 0,
    aiWantAttack: false,
    aiFeintTimer: 0,
    aiEvade: false,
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
  f.y = 0;
  f.vy = 0;
  f.airborne = false;
  f.airAttackUsed = false;
  f.airJumps = getTrait(f.fighterClass).airJumps ?? 0;
  f.gliding = false;
  f.bleedTimer = 0;
  f.hurtDebt = 0;
  f.hobbleTimer = 0;
  f.landTimer = 0;
  f.blinkTimer = 0;
  f.blinkCooldown = 0;
  f.blinkCharges = getTrait(f.fighterClass).blinkCharges ?? 1;
  f.flashCharges = FLASH.charges;
  f.flashTimer = 0;
  f.prevGuardHeld = false;
  f.sprinting = false;
  f.prevMoving = false;
  f.yaw = startYaw;
  f.hp = f.maxHp;
  f.stamina = f.maxStamina;
  f.staminaDelay = 0;
  f.exhaustedTimer = 0;
  f.posture = f.maxPosture;
  f.dead = false;
  f.ablaze.left = f.ablaze.debt = 0;
  f.victory = false;
  f.attack = null;
  f.attackTime = 0;
  f.charging = false;
  f.charge = 0;
  f.didHitThisSwing = false;
  f.whiffRecovering = false;
  f.dodgeTimer = 0;
  f.iframes = 0;
  f.guardFactor = 0;
  f.parryWindow = 0;
  f.parryAge = 99;
  f.parryCooldown = 0;
  f.parryFlash = 0;
  f.parrySpamCount = 0;
  f.parrySpamDecay = 0;
  f.parryLandedThisWindow = false;
  f.staggerTimer = 0;
  f.ragdollTimer = 0;
  f.recoverTimer = 0;
  f.reaction.kind = 'none';
  f.juggled = false;
  f.leaptTimer = 0;
  f.blockedTimer = 0;
  f.throwState = null;
  f.throwTime = 0;
  f.throwBreak = false;
  f.hitFlash = 0;
  f.formTimer = f.formRise = 0;
  f.comboStep = 0;
  f.comboCount = 0;
  f.comboTimer = 0;
  f.ragdoll.poseBlend = 0.94;
  f.ragdoll.resetAt(f.x, 0, f.z);
  f.rig.resetTrailAt(f.x, 1.2, f.z);
  f.rig.setHitFlash(0);
}
