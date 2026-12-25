export type GamePhase = 'home' | 'round_intro' | 'fighting' | 'round_end' | 'match_end' | 'paused';

export type GameMode = 'cpu' | 'local';

export type AiDifficulty = 'rookie' | 'master' | 'legend';

export type CameraStyle = 'duel' | 'chase';

export type StageId = 'courtyard' | 'dusk' | 'dawn';

export type FighterClass = 'ronin' | 'warden' | 'breaker' | 'vanguard';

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
  accentHex: string;
  description: string;
}

export const FIGHTER_PROFILES: Record<FighterClass, FighterProfile> = {
  ronin: {
    id: 'ronin',
    name: 'Ronin',
    role: 'Balanced Blade',
    weapon: 'Katana & Hex Shield',
    maxHp: 120,
    speedMul: 1.05,
    damageMul: 1.0,
    poiseMul: 1.0,
    rangeMul: 1.0,
    scale: 1.0,
    staminaRegen: 36,
    hasShield: true,
    hasScarf: true,
    accentHex: '#2de1c2',
    description: 'Swift chains, flowing scarf, balanced parry & guard.',
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    role: 'Long Reach',
    weapon: 'Bronze Spear & Shield',
    maxHp: 135,
    speedMul: 0.96,
    damageMul: 0.95,
    poiseMul: 1.15,
    rangeMul: 1.18,
    scale: 1.05,
    staminaRegen: 33,
    hasShield: true,
    hasScarf: false,
    accentHex: '#f4a236',
    description: 'Commanding spear spacing and sturdy round shield.',
  },
  breaker: {
    id: 'breaker',
    name: 'Breaker',
    role: 'Heavy Power',
    weapon: 'Obsidian War-Hammer',
    maxHp: 155,
    speedMul: 0.88,
    damageMul: 1.24,
    poiseMul: 1.45,
    rangeMul: 1.06,
    scale: 1.2,
    staminaRegen: 29,
    hasShield: false,
    hasScarf: false,
    accentHex: '#ff6b35',
    description: 'Crushing armor-breaking slams with massive ragdoll launch.',
  },
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    role: 'Duelist',
    weapon: 'Crimson Odachi',
    maxHp: 112,
    speedMul: 1.12,
    damageMul: 1.08,
    poiseMul: 0.92,
    rangeMul: 1.12,
    scale: 1.03,
    staminaRegen: 39,
    hasShield: false,
    hasScarf: true,
    accentHex: '#e65353',
    description: 'High speed precision strikes and extended blade sweep.',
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
}

export const ATTACK_DEFS: Record<AttackKind, AttackDef> = {
  light1: {
    id: 'light1',
    name: 'Quick Cut',
    duration: 0.39,
    windup: 0.1,
    activeEnd: 0.23,
    damage: 13,
    poiseDamage: 16,
    staminaCost: 13,
    range: 2.95,
    arcCos: 0.15,
    lungeSpeed: 5.8,
    knockback: 4.8,
    launchY: 1.0,
    ragdollTime: 0.0,
    hitstop: 0.032,
    shake: 0.14,
    focusGain: 8,
    trailColor: 0x38d6c4,
    isHeavy: false,
  },
  light2: {
    id: 'light2',
    name: 'Cross Slash',
    duration: 0.41,
    windup: 0.1,
    activeEnd: 0.24,
    damage: 16,
    poiseDamage: 20,
    staminaCost: 14,
    range: 3.1,
    arcCos: 0.12,
    lungeSpeed: 6.4,
    knockback: 6.0,
    launchY: 1.6,
    ragdollTime: 0.0,
    hitstop: 0.038,
    shake: 0.2,
    focusGain: 9,
    trailColor: 0x45e6d3,
    isHeavy: false,
  },
  light3: {
    id: 'light3',
    name: 'Spinning Cleave',
    duration: 0.54,
    windup: 0.14,
    activeEnd: 0.32,
    damage: 24,
    poiseDamage: 36,
    staminaCost: 18,
    range: 3.45,
    arcCos: -0.35,
    lungeSpeed: 7.8,
    knockback: 11.5,
    launchY: 4.0,
    ragdollTime: 0.9,
    hitstop: 0.056,
    shake: 0.34,
    focusGain: 14,
    trailColor: 0xf6c453,
    isHeavy: false,
  },
  heavy1: {
    id: 'heavy1',
    name: 'Overhead Break',
    duration: 0.68,
    windup: 0.26,
    activeEnd: 0.41,
    damage: 30,
    poiseDamage: 56,
    staminaCost: 26,
    range: 3.55,
    arcCos: 0.22,
    lungeSpeed: 8.6,
    knockback: 14.8,
    launchY: 6.2,
    ragdollTime: 1.25,
    hitstop: 0.068,
    shake: 0.44,
    focusGain: 16,
    trailColor: 0xf29f3d,
    isHeavy: true,
  },
  rising_fang: {
    id: 'rising_fang',
    name: 'Rising Fang',
    duration: 0.58,
    windup: 0.19,
    activeEnd: 0.35,
    damage: 26,
    poiseDamage: 50,
    staminaCost: 23,
    range: 3.3,
    arcCos: 0.2,
    lungeSpeed: 7.2,
    knockback: 8.0,
    launchY: 10.2,
    ragdollTime: 1.45,
    hitstop: 0.064,
    shake: 0.38,
    focusGain: 15,
    trailColor: 0xffa73b,
    isHeavy: true,
  },
  meteor_breaker: {
    id: 'meteor_breaker',
    name: 'Meteor Slam',
    duration: 0.74,
    windup: 0.26,
    activeEnd: 0.44,
    damage: 38,
    poiseDamage: 80,
    staminaCost: 29,
    range: 3.9,
    arcCos: -0.05,
    lungeSpeed: 10.2,
    knockback: 18.5,
    launchY: 6.8,
    ragdollTime: 1.75,
    hitstop: 0.08,
    shake: 0.58,
    focusGain: 20,
    trailColor: 0xff6b35,
    isHeavy: true,
  },
  phantom_thrust: {
    id: 'phantom_thrust',
    name: 'Dash Thrust',
    duration: 0.44,
    windup: 0.1,
    activeEnd: 0.25,
    damage: 21,
    poiseDamage: 32,
    staminaCost: 16,
    range: 4.1,
    arcCos: 0.45,
    lungeSpeed: 12.8,
    knockback: 10.5,
    launchY: 3.2,
    ragdollTime: 0.65,
    hitstop: 0.05,
    shake: 0.3,
    focusGain: 12,
    trailColor: 0x67e8f9,
    isHeavy: false,
  },
  riposte: {
    id: 'riposte',
    name: 'Judgment Break',
    duration: 0.62,
    windup: 0.14,
    activeEnd: 0.31,
    damage: 48,
    poiseDamage: 100,
    staminaCost: 10,
    range: 3.95,
    arcCos: 0.1,
    lungeSpeed: 11.2,
    knockback: 21.0,
    launchY: 8.2,
    ragdollTime: 1.85,
    hitstop: 0.09,
    shake: 0.68,
    focusGain: 22,
    trailColor: 0xffd166,
    isHeavy: true,
  },
  ultimate: {
    id: 'ultimate',
    name: 'Solar Tempest',
    duration: 1.05,
    windup: 0.16,
    activeEnd: 0.86,
    damage: 15,
    poiseDamage: 90,
    staminaCost: 0,
    range: 6.2,
    arcCos: -1.0,
    lungeSpeed: 4.8,
    knockback: 22.0,
    launchY: 9.0,
    ragdollTime: 2.0,
    hitstop: 0.058,
    shake: 0.62,
    focusGain: 0,
    trailColor: 0xffb703,
    isHeavy: true,
    multiHit: [0.22, 0.42, 0.62, 0.8],
  },
};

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
