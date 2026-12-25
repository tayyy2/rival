export type GamePhase = 'home' | 'round_intro' | 'fighting' | 'round_end' | 'match_end' | 'paused';

export type GameMode = 'cpu' | 'local';

export type AiDifficulty = 'rookie' | 'master' | 'legend';

export type CameraStyle = 'duel' | 'chase';

export type StageId = 'courtyard' | 'dusk' | 'dawn';

export type FighterClass =
  | 'ronin'
  | 'warden'
  | 'breaker'
  | 'vanguard'
  | 'shinobi'
  | 'valiant'
  | 'kensai'
  | 'executioner'
  | 'monk'
  | 'dragoon';

export const FIGHTER_CLASSES: FighterClass[] = [
  'ronin',
  'warden',
  'breaker',
  'vanguard',
  'shinobi',
  'valiant',
  'kensai',
  'executioner',
  'monk',
  'dragoon',
];

export type UltimateArchetype = 'iajutsu' | 'cleave' | 'phalanx' | 'earthshaker';

export type InputBinding = 'kbm' | 'arrows' | 'pad0' | 'pad1' | 'cpu';

export type AttackKind =
  | 'light1'
  | 'light2'
  | 'light3'
  | 'heavy1'
  | 'rising_fang'
  | 'meteor_breaker'
  | 'phantom_thrust'
  | 'riposte'
  | 'ultimate';

export interface FighterProfile {
  id: FighterClass;
  name: string;
  role: string;
  weapon: string;
  maxHp: number;
  speedMul: number;
  damageMul: number;
  poiseMul: number;
  rangeMul: number;
  scale: number;
  staminaRegen: number;
  hasShield: boolean;
  hasScarf: boolean;
  isArmored: boolean;
  isHeavyBody: boolean;
  ultimateArchetype: UltimateArchetype;
  ultimateSubtitle: string;
  accentHex: string;
  description: string;
}

export const FIGHTER_PROFILES: Record<FighterClass, FighterProfile> = {
  ronin: {
    id: 'ronin',
    name: 'Ronin',
    role: 'Balanced Blade',
    weapon: 'Katana & Hex Shield',
    maxHp: 220,
    speedMul: 1.05,
    damageMul: 1.0,
    poiseMul: 1.0,
    rangeMul: 1.0,
    scale: 1.0,
    staminaRegen: 36,
    hasShield: true,
    hasScarf: true,
    isArmored: false,
    isHeavyBody: false,
    ultimateArchetype: 'iajutsu',
    ultimateSubtitle: 'Spectral Greatblade',
    accentHex: '#2de1c2',
    description: 'Swift chains, flowing scarf, balanced parry & guard.',
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    role: 'Long Reach',
    weapon: 'Bronze Spear & Shield',
    maxHp: 245,
    speedMul: 0.96,
    damageMul: 0.95,
    poiseMul: 1.15,
    rangeMul: 1.18,
    scale: 1.05,
    staminaRegen: 33,
    hasShield: true,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: false,
    ultimateArchetype: 'phalanx',
    ultimateSubtitle: 'Sky-Lance Rain',
    accentHex: '#f4a236',
    description: 'Commanding spear spacing and sturdy round shield.',
  },
  breaker: {
    id: 'breaker',
    name: 'Breaker',
    role: 'Heavy Power',
    weapon: 'Obsidian War-Hammer',
    maxHp: 275,
    speedMul: 0.88,
    damageMul: 1.18,
    poiseMul: 1.4,
    rangeMul: 1.06,
    scale: 1.2,
    staminaRegen: 29,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: true,
    ultimateArchetype: 'earthshaker',
    ultimateSubtitle: 'Magma Eruption',
    accentHex: '#ff6b35',
    description: 'Crushing armor-breaking slams with massive ragdoll launch.',
  },
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    role: 'Duelist',
    weapon: 'Crimson Odachi',
    maxHp: 205,
    speedMul: 1.12,
    damageMul: 1.04,
    poiseMul: 0.92,
    rangeMul: 1.12,
    scale: 1.03,
    staminaRegen: 39,
    hasShield: false,
    hasScarf: true,
    isArmored: false,
    isHeavyBody: false,
    ultimateArchetype: 'cleave',
    ultimateSubtitle: 'Giant Odachi',
    accentHex: '#e65353',
    description: 'High speed precision strikes and extended blade sweep.',
  },
  shinobi: {
    id: 'shinobi',
    name: 'Shinobi',
    role: 'Shadow Assassin',
    weapon: 'Shadow Ninjato',
    maxHp: 185,
    speedMul: 1.22,
    damageMul: 0.94,
    poiseMul: 0.8,
    rangeMul: 0.94,
    scale: 0.94,
    staminaRegen: 44,
    hasShield: false,
    hasScarf: true,
    isArmored: false,
    isHeavyBody: false,
    ultimateArchetype: 'iajutsu',
    ultimateSubtitle: 'Shadow Flash',
    accentHex: '#8b6bff',
    description: 'Lightning footwork, relentless feints, rapid stamina recovery.',
  },
  valiant: {
    id: 'valiant',
    name: 'Valiant',
    role: 'Knight Captain',
    weapon: 'Steel Greatsword',
    maxHp: 255,
    speedMul: 0.95,
    damageMul: 1.12,
    poiseMul: 1.28,
    rangeMul: 1.16,
    scale: 1.08,
    staminaRegen: 32,
    hasShield: false,
    hasScarf: true,
    isArmored: true,
    isHeavyBody: false,
    ultimateArchetype: 'cleave',
    ultimateSubtitle: 'Radiant Greatsword',
    accentHex: '#ffd166',
    description: 'Stalwart armored knight with sweeping radiant greatsword arcs.',
  },
  kensai: {
    id: 'kensai',
    name: 'Kensai',
    role: 'Polearm Master',
    weapon: 'Jade Naginata',
    maxHp: 215,
    speedMul: 1.08,
    damageMul: 1.01,
    poiseMul: 1.0,
    rangeMul: 1.26,
    scale: 1.02,
    staminaRegen: 38,
    hasShield: false,
    hasScarf: true,
    isArmored: false,
    isHeavyBody: false,
    ultimateArchetype: 'iajutsu',
    ultimateSubtitle: 'Tempest Crescent',
    accentHex: '#34d399',
    description: 'Graceful wide glaive control that dominates mid-range duels.',
  },
  executioner: {
    id: 'executioner',
    name: 'Executioner',
    role: 'Brutal Cleaver',
    weapon: 'Iron Great Axe',
    maxHp: 265,
    speedMul: 0.9,
    damageMul: 1.22,
    poiseMul: 1.35,
    rangeMul: 1.08,
    scale: 1.16,
    staminaRegen: 30,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: true,
    ultimateArchetype: 'earthshaker',
    ultimateSubtitle: 'Crimson Guillotine',
    accentHex: '#e63946',
    description: 'Devastating bearded-axe cleaves built to shatter guards.',
  },
  monk: {
    id: 'monk',
    name: 'Monk',
    role: 'Staff Sage',
    weapon: 'Dragon Bo Staff',
    maxHp: 210,
    speedMul: 1.16,
    damageMul: 0.89,
    poiseMul: 0.96,
    rangeMul: 1.2,
    scale: 0.99,
    staminaRegen: 45,
    hasShield: false,
    hasScarf: true,
    isArmored: false,
    isHeavyBody: false,
    ultimateArchetype: 'phalanx',
    ultimateSubtitle: 'Spirit Lance Rain',
    accentHex: '#56e3c9',
    description: 'Supreme stamina efficiency, nimble spacing, spirit judgments.',
  },
  dragoon: {
    id: 'dragoon',
    name: 'Dragoon',
    role: 'Sky Lancer',
    weapon: 'Dragon Halberd',
    maxHp: 235,
    speedMul: 1.03,
    damageMul: 1.06,
    poiseMul: 1.14,
    rangeMul: 1.23,
    scale: 1.06,
    staminaRegen: 35,
    hasShield: false,
    hasScarf: true,
    isArmored: true,
    isHeavyBody: false,
    ultimateArchetype: 'cleave',
    ultimateSubtitle: 'Wyvern Dive',
    accentHex: '#38bdf8',
    description: 'Long halberd reach with fierce leaping azure strikes.',
  },
};

export interface StageConfig {
  id: StageId;
  name: string;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  petalColor: number;
  sunDiscColor: number;
}

export const STAGE_CONFIGS: Record<StageId, StageConfig> = {
  courtyard: {
    id: 'courtyard',
    name: 'Sunlit Courtyard',
    skyTop: 0x4b7499,
    skyMid: 0xbac7cf,
    skyHorizon: 0xead2b4,
    fogColor: 0xddc9b2,
    fogDensity: 0.0105,
    sunColor: 0xffe9c2,
    sunIntensity: 2.35,
    sunPos: [20, 30, -14],
    hemiSky: 0xaed0ee,
    hemiGround: 0x91724f,
    hemiIntensity: 0.88,
    rimColor: 0x8fc3ef,
    rimIntensity: 0.78,
    petalColor: 0xf9e7c5,
    sunDiscColor: 0xfff3d4,
  },
  dusk: {
    id: 'dusk',
    name: 'Crimson Dusk',
    skyTop: 0x26233d,
    skyMid: 0x8f434a,
    skyHorizon: 0xf29f61,
    fogColor: 0xb96c52,
    fogDensity: 0.0125,
    sunColor: 0xffa663,
    sunIntensity: 2.55,
    sunPos: [-24, 14, -22],
    hemiSky: 0xd07c6e,
    hemiGround: 0x462d26,
    hemiIntensity: 0.82,
    rimColor: 0xffb36c,
    rimIntensity: 0.95,
    petalColor: 0xffb28b,
    sunDiscColor: 0xffc680,
  },
  dawn: {
    id: 'dawn',
    name: 'Jade Dawn',
    skyTop: 0x2a5763,
    skyMid: 0x79b2b1,
    skyHorizon: 0xdfece1,
    fogColor: 0xc2d8d3,
    fogDensity: 0.0115,
    sunColor: 0xeafff2,
    sunIntensity: 2.15,
    sunPos: [22, 18, 16],
    hemiSky: 0x9ee0d7,
    hemiGround: 0x5c685e,
    hemiIntensity: 0.92,
    rimColor: 0x7de2d1,
    rimIntensity: 0.82,
    petalColor: 0xe6f8ef,
    sunDiscColor: 0xf2fff8,
  },
};

export interface AttackDef {
  id: AttackKind;
  name: string;
  duration: number;
  windup: number;
  activeEnd: number;
  damage: number;
  poiseDamage: number;
  staminaCost: number;
  range: number;
  arcCos: number;
  lungeSpeed: number;
  knockback: number;
  launchY: number;
  ragdollTime: number;
  hitstop: number;
  shake: number;
  focusGain: number;
  trailColor: number;
  isHeavy: boolean;
  multiHit?: number[];
  multiHitDamage?: number[];
}

export const ATTACK_DEFS: Record<AttackKind, AttackDef> = {
  light1: {
    id: 'light1',
    name: 'Quick Cut',
    duration: 0.62,
    windup: 0.19,
    activeEnd: 0.37,
    damage: 8,
    poiseDamage: 12,
    staminaCost: 13,
    range: 2.95,
    arcCos: 0.15,
    lungeSpeed: 3.4,
    knockback: 3.9,
    launchY: 0.8,
    ragdollTime: 0.0,
    hitstop: 0.045,
    shake: 0.14,
    focusGain: 6,
    trailColor: 0x38d6c4,
    isHeavy: false,
  },
  light2: {
    id: 'light2',
    name: 'Cross Slash',
    duration: 0.66,
    windup: 0.21,
    activeEnd: 0.39,
    damage: 10,
    poiseDamage: 15,
    staminaCost: 14,
    range: 3.1,
    arcCos: 0.12,
    lungeSpeed: 3.8,
    knockback: 4.8,
    launchY: 1.2,
    ragdollTime: 0.0,
    hitstop: 0.052,
    shake: 0.2,
    focusGain: 7,
    trailColor: 0x45e6d3,
    isHeavy: false,
  },
  light3: {
    id: 'light3',
    name: 'Sweeping Cleave',
    duration: 0.84,
    windup: 0.27,
    activeEnd: 0.5,
    damage: 14,
    poiseDamage: 26,
    staminaCost: 18,
    range: 3.45,
    arcCos: -0.35,
    lungeSpeed: 4.4,
    knockback: 8.8,
    launchY: 3.2,
    ragdollTime: 1.05,
    hitstop: 0.072,
    shake: 0.34,
    focusGain: 10,
    trailColor: 0xf6c453,
    isHeavy: false,
  },
  heavy1: {
    id: 'heavy1',
    name: 'Overhead Break',
    duration: 1.04,
    windup: 0.42,
    activeEnd: 0.62,
    damage: 18,
    poiseDamage: 38,
    staminaCost: 26,
    range: 3.55,
    arcCos: 0.22,
    lungeSpeed: 4.8,
    knockback: 11.4,
    launchY: 4.8,
    ragdollTime: 1.35,
    hitstop: 0.085,
    shake: 0.44,
    focusGain: 12,
    trailColor: 0xf29f3d,
    isHeavy: true,
  },
  rising_fang: {
    id: 'rising_fang',
    name: 'Rising Fang',
    duration: 0.9,
    windup: 0.33,
    activeEnd: 0.53,
    damage: 16,
    poiseDamage: 34,
    staminaCost: 23,
    range: 3.3,
    arcCos: 0.2,
    lungeSpeed: 4.3,
    knockback: 6.4,
    launchY: 7.4,
    ragdollTime: 1.5,
    hitstop: 0.078,
    shake: 0.38,
    focusGain: 11,
    trailColor: 0xffa73b,
    isHeavy: true,
  },
  meteor_breaker: {
    id: 'meteor_breaker',
    name: 'Meteor Slam',
    duration: 1.14,
    windup: 0.44,
    activeEnd: 0.66,
    damage: 22,
    poiseDamage: 52,
    staminaCost: 29,
    range: 3.9,
    arcCos: -0.05,
    lungeSpeed: 5.5,
    knockback: 13.8,
    launchY: 5.4,
    ragdollTime: 1.85,
    hitstop: 0.098,
    shake: 0.58,
    focusGain: 14,
    trailColor: 0xff6b35,
    isHeavy: true,
  },
  phantom_thrust: {
    id: 'phantom_thrust',
    name: 'Dash Thrust',
    duration: 0.7,
    windup: 0.19,
    activeEnd: 0.39,
    damage: 12,
    poiseDamage: 22,
    staminaCost: 16,
    range: 4.1,
    arcCos: 0.45,
    lungeSpeed: 7.2,
    knockback: 8.2,
    launchY: 2.6,
    ragdollTime: 0.75,
    hitstop: 0.064,
    shake: 0.3,
    focusGain: 9,
    trailColor: 0x67e8f9,
    isHeavy: false,
  },
  riposte: {
    id: 'riposte',
    name: 'Judgment Break',
    duration: 0.92,
    windup: 0.25,
    activeEnd: 0.48,
    damage: 28,
    poiseDamage: 70,
    staminaCost: 10,
    range: 3.95,
    arcCos: 0.1,
    lungeSpeed: 6.2,
    knockback: 15.6,
    launchY: 6.2,
    ragdollTime: 1.95,
    hitstop: 0.11,
    shake: 0.68,
    focusGain: 14,
    trailColor: 0xffd166,
    isHeavy: true,
  },
  ultimate: {
    id: 'ultimate',
    name: 'Moonbreaker Iajutsu',
    duration: 1.24,
    windup: 0.46,
    activeEnd: 1.0,
    damage: 14,
    poiseDamage: 62,
    staminaCost: 0,
    range: 7.4,
    arcCos: -0.22,
    lungeSpeed: 15.5,
    knockback: 15.0,
    launchY: 5.5,
    ragdollTime: 1.9,
    hitstop: 0.088,
    shake: 0.68,
    focusGain: 0,
    trailColor: 0x38f2dc,
    isHeavy: true,
    multiHit: [0.54, 0.88],
    multiHitDamage: [14, 20],
  },
};

/** Class-signature Ultimate moves so every warrior unleashes a distinct spectacle. */
export const CLASS_ULTIMATES: Record<FighterClass, AttackDef> = {
  ronin: {
    id: 'ultimate',
    name: 'Moonbreaker Iajutsu',
    duration: 1.24,
    windup: 0.46,
    activeEnd: 1.0,
    damage: 14,
    poiseDamage: 60,
    staminaCost: 0,
    range: 7.4,
    arcCos: -0.22,
    lungeSpeed: 15.5,
    knockback: 15.0,
    launchY: 5.5,
    ragdollTime: 1.9,
    hitstop: 0.088,
    shake: 0.68,
    focusGain: 0,
    trailColor: 0x38f2dc,
    isHeavy: true,
    multiHit: [0.54, 0.88],
    multiHitDamage: [14, 20],
  },
  vanguard: {
    id: 'ultimate',
    name: 'Crimson World Cleave',
    duration: 1.36,
    windup: 0.5,
    activeEnd: 1.06,
    damage: 18,
    poiseDamage: 68,
    staminaCost: 0,
    range: 7.8,
    arcCos: 0.42,
    lungeSpeed: 8.5,
    knockback: 14.5,
    launchY: 8.2,
    ragdollTime: 2.05,
    hitstop: 0.105,
    shake: 0.78,
    focusGain: 0,
    trailColor: 0xff4048,
    isHeavy: true,
    multiHit: [0.64, 0.86],
    multiHitDamage: [18, 18],
  },
  warden: {
    id: 'ultimate',
    name: 'Solar Phalanx',
    duration: 1.48,
    windup: 0.44,
    activeEnd: 1.2,
    damage: 7,
    poiseDamage: 48,
    staminaCost: 0,
    range: 9.2,
    arcCos: -0.15,
    lungeSpeed: 2.0,
    knockback: 13.0,
    launchY: 6.4,
    ragdollTime: 1.85,
    hitstop: 0.068,
    shake: 0.62,
    focusGain: 0,
    trailColor: 0xffc847,
    isHeavy: true,
    multiHit: [0.5, 0.66, 0.82, 1.08],
    multiHitDamage: [7, 7, 7, 15],
  },
  breaker: {
    id: 'ultimate',
    name: 'Titan Earthshaker',
    duration: 1.42,
    windup: 0.54,
    activeEnd: 1.12,
    damage: 16,
    poiseDamage: 85,
    staminaCost: 0,
    range: 6.8,
    arcCos: -0.25,
    lungeSpeed: 6.0,
    knockback: 18.5,
    launchY: 8.8,
    ragdollTime: 2.15,
    hitstop: 0.11,
    shake: 0.86,
    focusGain: 0,
    trailColor: 0xff6b2b,
    isHeavy: true,
    multiHit: [0.66, 0.9],
    multiHitDamage: [16, 20],
  },
  shinobi: {
    id: 'ultimate',
    name: 'Phantom Storm',
    duration: 1.14,
    windup: 0.36,
    activeEnd: 0.92,
    damage: 10,
    poiseDamage: 48,
    staminaCost: 0,
    range: 7.8,
    arcCos: -0.3,
    lungeSpeed: 18.2,
    knockback: 12.2,
    launchY: 4.8,
    ragdollTime: 1.65,
    hitstop: 0.064,
    shake: 0.58,
    focusGain: 0,
    trailColor: 0x8b6bff,
    isHeavy: true,
    multiHit: [0.42, 0.64, 0.84],
    multiHitDamage: [10, 10, 16],
  },
  valiant: {
    id: 'ultimate',
    name: 'Radiant Verdict',
    duration: 1.38,
    windup: 0.5,
    activeEnd: 1.08,
    damage: 19,
    poiseDamage: 74,
    staminaCost: 0,
    range: 7.9,
    arcCos: 0.36,
    lungeSpeed: 8.0,
    knockback: 15.8,
    launchY: 7.8,
    ragdollTime: 2.05,
    hitstop: 0.108,
    shake: 0.8,
    focusGain: 0,
    trailColor: 0xffd166,
    isHeavy: true,
    multiHit: [0.64, 0.88],
    multiHitDamage: [19, 19],
  },
  kensai: {
    id: 'ultimate',
    name: 'Tempest Crescent',
    duration: 1.26,
    windup: 0.44,
    activeEnd: 1.02,
    damage: 13,
    poiseDamage: 56,
    staminaCost: 0,
    range: 8.2,
    arcCos: -0.35,
    lungeSpeed: 13.5,
    knockback: 14.0,
    launchY: 5.2,
    ragdollTime: 1.8,
    hitstop: 0.078,
    shake: 0.64,
    focusGain: 0,
    trailColor: 0x34d399,
    isHeavy: true,
    multiHit: [0.52, 0.86],
    multiHitDamage: [13, 21],
  },
  executioner: {
    id: 'ultimate',
    name: 'Crimson Guillotine',
    duration: 1.44,
    windup: 0.55,
    activeEnd: 1.12,
    damage: 17,
    poiseDamage: 90,
    staminaCost: 0,
    range: 7.0,
    arcCos: -0.2,
    lungeSpeed: 6.4,
    knockback: 19.2,
    launchY: 8.4,
    ragdollTime: 2.2,
    hitstop: 0.115,
    shake: 0.9,
    focusGain: 0,
    trailColor: 0xe63946,
    isHeavy: true,
    multiHit: [0.66, 0.92],
    multiHitDamage: [17, 21],
  },
  monk: {
    id: 'ultimate',
    name: 'Heavenly Judgment',
    duration: 1.42,
    windup: 0.42,
    activeEnd: 1.16,
    damage: 6,
    poiseDamage: 46,
    staminaCost: 0,
    range: 9.4,
    arcCos: -0.2,
    lungeSpeed: 2.6,
    knockback: 12.6,
    launchY: 6.8,
    ragdollTime: 1.8,
    hitstop: 0.062,
    shake: 0.58,
    focusGain: 0,
    trailColor: 0x56e3c9,
    isHeavy: true,
    multiHit: [0.48, 0.64, 0.8, 1.04],
    multiHitDamage: [6, 6, 6, 16],
  },
  dragoon: {
    id: 'ultimate',
    name: 'Wyvern Dive',
    duration: 1.32,
    windup: 0.46,
    activeEnd: 1.04,
    damage: 17,
    poiseDamage: 66,
    staminaCost: 0,
    range: 8.4,
    arcCos: 0.35,
    lungeSpeed: 10.6,
    knockback: 15.2,
    launchY: 8.6,
    ragdollTime: 2.0,
    hitstop: 0.098,
    shake: 0.76,
    focusGain: 0,
    trailColor: 0x38bdf8,
    isHeavy: true,
    multiHit: [0.6, 0.84],
    multiHitDamage: [17, 19],
  },
};

export function getUltimateDef(cls: FighterClass): AttackDef {
  return CLASS_ULTIMATES[cls];
}

export type ComboRank = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';

export interface FighterHudState {
  id: 0 | 1;
  label: string;
  fighterClass: FighterClass;
  className: string;
  accentHex: string;
  binding: InputBinding;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  posture: number;
  maxPosture: number;
  focus: number;
  maxFocus: number;
  exhausted: boolean;
  guarding: boolean;
  staggered: boolean;
  roundsWon: number;
  comboCount: number;
  comboTimerRatio: number;
  comboRank: ComboRank;
  lastMoveName: string;
  parryFlash: number;
  riposteReady: boolean;
  screenX: number;
  screenY: number;
  screenVisible: boolean;
}

export interface FloatingCallout {
  id: number;
  text: string;
  sub?: string;
  x: number;
  y: number;
  color: string;
  scale: number;
  alpha: number;
}

export interface MatchStats {
  p1Damage: number;
  p2Damage: number;
  p1Parries: number;
  p2Parries: number;
  p1MaxCombo: number;
  p2MaxCombo: number;
  winner: 0 | 1 | 'draw';
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  difficulty: AiDifficulty;
  cameraStyle: CameraStyle;
  stage: StageId;
  roundNumber: number;
  roundTimer: number;
  roundsToWin: number;
  p1: FighterHudState;
  p2: FighterHudState;
  gamepadCount: number;
  muted: boolean;
  callouts: FloatingCallout[];
  bannerText: string;
  bannerSub: string;
  bannerAlpha: number;
  stats: MatchStats;
}

export interface PillarObstacle {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export const ARENA_RADIUS = 16.5;
