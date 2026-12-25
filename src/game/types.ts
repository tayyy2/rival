export type GamePhase = 'home' | 'round_intro' | 'fighting' | 'round_end' | 'match_end' | 'paused';

export type GameMode = 'cpu' | 'local' | 'training';

export type AiDifficulty = 'rookie' | 'master' | 'legend';

export type CameraStyle = 'duel' | 'chase';

export type StageId = 'courtyard' | 'dusk' | 'dawn' | 'sky' | 'ocean';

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
  | 'dragoon'
  | 'valkyrie'
  | 'asura'
  | 'reaper'
  | 'berserker'
  | 'anubis'
  | God;

/** Fighters who carry an element. */
export type God = 'poseidon' | 'surtr' | 'raijin' | 'fujin' | 'gaia';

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
  'valkyrie',
  'asura',
  'reaper',
  'berserker',
  'anubis',
  'poseidon',
  'surtr',
  'raijin',
  'fujin',
  'gaia',
];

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
  | 'air_light'
  | 'air_heavy'
  | 'ultimate'
  | HeavyVariant;

/** Heavy attacks chosen by running, holding the button, or leaning the stick while pressing it. */
export type HeavyVariant = 'dash_heavy' | 'charged' | 'heavy_forward' | 'heavy_back' | 'heavy_side';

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
  ultimateSubtitle: string;
  accentHex: string;
  description: string;
}

export const FIGHTER_PROFILES: Record<FighterClass, FighterProfile> = {
  ronin: {
    id: 'ronin',
    name: 'Ronin',
    role: 'Balanced Blade',
    weapon: 'Katana',
    maxHp: 228,
    speedMul: 1.05,
    damageMul: 1.01,
    poiseMul: 1.0,
    rangeMul: 1.0,
    scale: 1.0,
    staminaRegen: 36,
    hasShield: true,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'One Cut Splits the Moon',
    accentHex: '#2de1c2',
    description: 'Swift, even-handed katana chains. Trait: wider perfect parry timing.',
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    role: 'Long Reach',
    weapon: 'Bronze Spear & Shield',
    maxHp: 246,
    speedMul: 0.96,
    damageMul: 1.09,
    poiseMul: 1.15,
    rangeMul: 1.18,
    scale: 1.05,
    staminaRegen: 33,
    hasShield: true,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: false,
    ultimateSubtitle: 'Shields Up, Sun Down',
    accentHex: '#f4a236',
    description: 'Holds the line behind a shield. Trait: blocking costs 45% less.',
  },
  breaker: {
    id: 'breaker',
    name: 'Breaker',
    role: 'Heavy Power',
    weapon: 'Obsidian War-Hammer',
    maxHp: 264,
    speedMul: 0.88,
    damageMul: 0.84,
    poiseMul: 1.4,
    rangeMul: 1.06,
    scale: 1.2,
    staminaRegen: 29,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: true,
    ultimateSubtitle: 'Mountains From Below',
    accentHex: '#ff6b35',
    description: 'Slow, crushing blows. Trait: blocked hits drain 50% more guard.',
  },
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    role: 'Duelist',
    weapon: 'Crimson Odachi',
    maxHp: 220,
    speedMul: 1.12,
    damageMul: 1.24,
    poiseMul: 0.92,
    rangeMul: 1.12,
    scale: 1.03,
    staminaRegen: 39,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'The Blade That Fells Armies',
    accentHex: '#e65353',
    description: 'Long sweeping cuts at speed. Trait: attacks out of a run or dodge hit 35% harder.',
  },
  shinobi: {
    id: 'shinobi',
    name: 'Shinobi',
    role: 'Shadow Assassin',
    weapon: 'Shadow Ninjato',
    maxHp: 194,
    speedMul: 1.32,
    damageMul: 1.02,
    poiseMul: 0.8,
    rangeMul: 0.94,
    scale: 0.94,
    staminaRegen: 44,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'Six Shadows, One Blade',
    accentHex: '#8b6bff',
    description: 'Gets in, gets behind, gets out. Trait: two blinks in a row and deadlier backstabs.',
  },
  valiant: {
    id: 'valiant',
    name: 'Valiant',
    role: 'Knight Captain',
    weapon: 'Steel Greatsword',
    maxHp: 244,
    speedMul: 0.95,
    damageMul: 1.10,
    poiseMul: 1.28,
    rangeMul: 1.16,
    scale: 1.08,
    staminaRegen: 32,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: false,
    ultimateSubtitle: 'Sword of Heaven',
    accentHex: '#ffd166',
    description: 'Armoured and hard to stop. Trait: light hits do not interrupt heavy swings.',
  },
  kensai: {
    id: 'kensai',
    name: 'Kensai',
    role: 'Polearm Master',
    weapon: 'Jade Naginata',
    maxHp: 228,
    speedMul: 1.08,
    damageMul: 1.23,
    poiseMul: 1.0,
    rangeMul: 1.26,
    scale: 1.02,
    staminaRegen: 38,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'The Wind Obeys',
    accentHex: '#34d399',
    description: 'Fights at the edge of reach. Trait: hits at the tip of the blade deal 30% more.',
  },
  executioner: {
    id: 'executioner',
    name: 'Executioner',
    role: 'Brutal Cleaver',
    weapon: 'Iron Great Axe',
    maxHp: 253,
    speedMul: 0.9,
    damageMul: 1.12,
    poiseMul: 1.35,
    rangeMul: 1.08,
    scale: 1.16,
    staminaRegen: 30,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: true,
    ultimateSubtitle: 'The Scaffold Rises',
    accentHex: '#e63946',
    description: 'Heavy cleaves that end fights. Trait: 25% more damage below a third of health.',
  },
  monk: {
    id: 'monk',
    name: 'Monk',
    role: 'Staff Sage',
    weapon: 'Dragon Bo Staff',
    maxHp: 206,
    speedMul: 1.16,
    damageMul: 0.91,
    poiseMul: 0.96,
    rangeMul: 1.2,
    scale: 0.99,
    staminaRegen: 45,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'The Jade Dragon Wakes',
    accentHex: '#56e3c9',
    description: 'Never out of breath. Trait: all actions cost 25% less stamina.',
  },
  dragoon: {
    id: 'dragoon',
    name: 'Dragoon',
    role: 'Dragon Knight',
    weapon: 'Dragon Halberd',
    maxHp: 236,
    speedMul: 1.03,
    damageMul: 1.14,
    poiseMul: 1.14,
    rangeMul: 1.23,
    scale: 1.06,
    staminaRegen: 35,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: false,
    ultimateSubtitle: 'Blue Fire From Above',
    accentHex: '#38bdf8',
    description: 'Halberd wrapped in dragon fire. Trait: heavy hits set the opponent ablaze.',
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie',
    role: 'Winged Spear',
    weapon: 'Sky Spear',
    maxHp: 220,
    speedMul: 1.1,
    damageMul: 1.13,
    poiseMul: 1.05,
    rangeMul: 1.22,
    scale: 1.02,
    staminaRegen: 38,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: false,
    ultimateSubtitle: 'Spears of the Chosen',
    accentHex: '#f5d488',
    description: 'Owns the sky. Trait: jumps again in the air, glides, and strikes 30% harder from above.',
  },
  asura: {
    id: 'asura',
    name: 'Asura',
    role: 'Divine Fist',
    weapon: 'Thunder Gauntlets',
    maxHp: 226,
    speedMul: 1.18,
    damageMul: 0.88,
    poiseMul: 1.08,
    rangeMul: 0.86,
    scale: 1.06,
    staminaRegen: 42,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'The Heavens Strike Last',
    accentHex: '#ffb13d',
    description: "God of the fist. Fights inside everyone else's reach and hits harder with every blow of a combo.",
  },
  reaper: {
    id: 'reaper',
    name: 'Reaper',
    role: 'Soul Harvester',
    weapon: 'War Scythe',
    maxHp: 212,
    speedMul: 1.02,
    damageMul: 1.17,
    poiseMul: 1.05,
    rangeMul: 1.2,
    scale: 1.08,
    staminaRegen: 34,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'Every Soul Comes Home',
    accentHex: '#8ef0b0',
    description: 'Wide hooking arcs. Takes back a share of the health it cuts away.',
  },
  berserker: {
    id: 'berserker',
    name: 'Berserker',
    role: 'Bear Warrior',
    weapon: 'Twin War Axes',
    maxHp: 240,
    speedMul: 1.08,
    damageMul: 0.95,
    poiseMul: 1.15,
    rangeMul: 0.98,
    scale: 1.1,
    staminaRegen: 36,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: true,
    ultimateSubtitle: 'The Bear Wakes',
    accentHex: '#9db8d9',
    description: 'Two axes, no patience. The lower his own health, the harder he hits.',
  },
  anubis: {
    id: 'anubis',
    name: 'Anubis',
    role: 'Judge of the Dead',
    weapon: 'Golden Khopesh',
    maxHp: 236,
    speedMul: 1.04,
    damageMul: 1.05,
    poiseMul: 1.1,
    rangeMul: 1.04,
    scale: 1.1,
    staminaRegen: 35,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: false,
    ultimateSubtitle: 'Found Wanting',
    accentHex: '#e8c24a',
    description: "Patient jackal guard. Every clean hit drains the opponent's stamina.",
  },
  poseidon: {
    id: 'poseidon',
    name: 'Triton',
    role: 'Tide Lancer',
    weapon: 'Trident',
    maxHp: 236,
    speedMul: 1,
    damageMul: 1.06,
    poiseMul: 1.1,
    rangeMul: 1.08,
    scale: 1.02,
    staminaRegen: 35,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: false,
    ultimateSubtitle: 'The Sea Takes All',
    accentHex: '#35b8ff',
    description: 'Holds the rival at the end of the trident. Every hit washes them further away.',
  },
  surtr: {
    id: 'surtr',
    name: 'Kagu',
    role: 'Ember Blade',
    weapon: 'Molten Greatsword',
    maxHp: 250,
    speedMul: 0.88,
    damageMul: 0.99,
    poiseMul: 1.22,
    rangeMul: 1.05,
    scale: 1.05,
    staminaRegen: 31,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: true,
    ultimateSubtitle: 'Burn It All',
    accentHex: '#ff6a1c',
    description: 'Slow and explosive. Heavy swings leave the ground on fire.',
  },
  raijin: {
    id: 'raijin',
    name: 'Raiden',
    role: 'Storm Drummer',
    weapon: 'Thunder Clubs',
    maxHp: 222,
    speedMul: 1.14,
    damageMul: 1.03,
    poiseMul: 1,
    rangeMul: 1,
    scale: 1,
    staminaRegen: 37,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'Lightning Strikes Twice',
    accentHex: '#b48cff',
    description: 'Fast chains. Every third hit of a combo shocks the rival in place.',
  },
  fujin: {
    id: 'fujin',
    name: 'Sylph',
    role: 'Wind Dancer',
    weapon: 'Iron War Fans',
    maxHp: 208,
    speedMul: 1.26,
    damageMul: 1.03,
    poiseMul: 0.9,
    rangeMul: 1,
    scale: 0.97,
    staminaRegen: 39,
    hasShield: false,
    hasScarf: false,
    isArmored: false,
    isHeavyBody: false,
    ultimateSubtitle: 'Eye of the Storm',
    accentHex: '#7fe8c0',
    description: 'Quick and light, and able to dash through the air.',
  },
  gaia: {
    id: 'gaia',
    name: 'Atlas',
    role: 'Stone Bearer',
    weapon: 'Stone Hammer',
    maxHp: 236,
    speedMul: 0.9,
    damageMul: 0.82,
    poiseMul: 1.08,
    rangeMul: 1.02,
    scale: 1.08,
    staminaRegen: 32,
    hasShield: false,
    hasScarf: false,
    isArmored: true,
    isHeavyBody: true,
    ultimateSubtitle: 'The Mountain Wakes',
    accentHex: '#9ccf5a',
    description: 'Hard as rock. Light hits do not stop him while his guard is whole.',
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
    name: 'Sakura Courtyard',
    skyTop: 0x1c6dca,
    skyMid: 0x46a6eb,
    skyHorizon: 0xcfeff0,
    fogColor: 0x74c6f3,
    fogDensity: 0.0014,
    sunColor: 0xfff1d8,
    sunIntensity: 5.2,
    sunPos: [19, 29, 15],
    hemiSky: 0xbfe0ff,
    hemiGround: 0xc9c08f,
    hemiIntensity: 0.55,
    rimColor: 0xcfe8ff,
    rimIntensity: 1.1,
    petalColor: 0xffc2d4,
    sunDiscColor: 0xfff3d4,
  },
  dusk: {
    id: 'dusk',
    name: 'Crimson Dusk',
    skyTop: 0x46357f,
    skyMid: 0xdd5a78,
    skyHorizon: 0xffc06e,
    fogColor: 0xf97a66,
    fogDensity: 0.0018,
    sunColor: 0xffb27c,
    sunIntensity: 6.6,
    sunPos: [-30, 17, -15],
    hemiSky: 0xd98ab0,
    hemiGround: 0x9a5a5a,
    hemiIntensity: 1.6,
    rimColor: 0xffb45e,
    rimIntensity: 2.6,
    petalColor: 0xff8a4c,
    sunDiscColor: 0xfffae0,
  },
  dawn: {
    id: 'dawn',
    name: 'Moonlit Dawn',
    skyTop: 0x242865,
    skyMid: 0x4678b0,
    skyHorizon: 0xb5d9d6,
    fogColor: 0x66a2c2,
    fogDensity: 0.002,
    sunColor: 0xcfeaff,
    sunIntensity: 4.6,
    sunPos: [25, 24, -15],
    hemiSky: 0xa5c8f2,
    hemiGround: 0x7d8fb0,
    hemiIntensity: 1.0,
    rimColor: 0xbff5ee,
    rimIntensity: 2.0,
    petalColor: 0xffe2a0,
    sunDiscColor: 0xfbf8e6,
  },
  sky: {
    id: 'sky',
    name: 'Celestial Terrace',
    skyTop: 0x2a59ae,
    skyMid: 0x52a9ea,
    skyHorizon: 0xfbeccb,
    fogColor: 0x80cbf1,
    fogDensity: 0.0012,
    sunColor: 0xfff0d2,
    sunIntensity: 5.4,
    sunPos: [23, 27, 12],
    hemiSky: 0xcfe2ff,
    hemiGround: 0xd9cfe0,
    hemiIntensity: 0.9,
    rimColor: 0xffe6b8,
    rimIntensity: 1.5,
    petalColor: 0xfff0c4,
    sunDiscColor: 0xfff3d4,
  },
  ocean: {
    id: 'ocean',
    name: 'Tidal Shrine',
    skyTop: 0x1c6ea6,
    skyMid: 0x38b4d8,
    skyHorizon: 0xeef7e2,
    fogColor: 0x63d2e0,
    fogDensity: 0.0012,
    sunColor: 0xfff6dc,
    sunIntensity: 5.4,
    sunPos: [-15, 26, 24],
    hemiSky: 0xc4f0f2,
    hemiGround: 0x9fcfc0,
    hemiIntensity: 0.75,
    rimColor: 0xc8fbf2,
    rimIntensity: 1.5,
    petalColor: 0xfff4e2,
    sunDiscColor: 0xfffbe6,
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
  /** Sweeps at ankle height: a jumping opponent clears it. */
  isLow?: boolean;
  /** Reaches opponents who are high in the air. */
  isAntiAir?: boolean;
  /** Smashes straight through a raised guard. */
  breaksGuard?: boolean;
}

export const ATTACK_DEFS: Record<AttackKind, AttackDef> = {
  dash_heavy: {
    id: 'dash_heavy',
    staminaCost: 26,
    launchY: 4.8,
    hitstop: 0.085,
    shake: 0.44,
    focusGain: 12,
    trailColor: 0xf29f3d,
    isHeavy: true,
    name: 'Running Smash',
    duration: 1.02,
    windup: 0.32,
    activeEnd: 0.58,
    damage: 17,
    poiseDamage: 38,
    range: 4.2,
    arcCos: 0.2,
    lungeSpeed: 8.2,
    knockback: 12.4,
    ragdollTime: 1.3,
  },
  charged: {
    id: 'charged',
    staminaCost: 26,
    launchY: 5,
    hitstop: 0.1,
    shake: 0.56,
    focusGain: 12,
    trailColor: 0xffc24a,
    isHeavy: true,
    name: 'Full Force',
    duration: 1.12,
    windup: 0.5,
    activeEnd: 0.72,
    damage: 18,
    poiseDamage: 40,
    range: 3.9,
    arcCos: 0.1,
    lungeSpeed: 6.4,
    knockback: 12.6,
    ragdollTime: 1.5,
  },
  heavy_forward: {
    id: 'heavy_forward',
    staminaCost: 26,
    launchY: 3.4,
    hitstop: 0.085,
    shake: 0.44,
    focusGain: 12,
    trailColor: 0xf29f3d,
    isHeavy: true,
    name: 'Driving Strike',
    duration: 0.98,
    windup: 0.38,
    activeEnd: 0.62,
    damage: 16,
    poiseDamage: 32,
    range: 4.1,
    arcCos: 0.45,
    lungeSpeed: 8,
    knockback: 9.5,
    ragdollTime: 0.95,
  },
  heavy_back: {
    id: 'heavy_back',
    staminaCost: 22,
    launchY: 2.8,
    hitstop: 0.085,
    shake: 0.44,
    focusGain: 9,
    trailColor: 0xf29f3d,
    isHeavy: true,
    name: 'Parting Strike',
    duration: 0.9,
    windup: 0.32,
    activeEnd: 0.52,
    damage: 13,
    poiseDamage: 26,
    range: 3.7,
    arcCos: 0.3,
    lungeSpeed: -5.4,
    knockback: 8.4,
    ragdollTime: 0,
  },
  heavy_side: {
    id: 'heavy_side',
    staminaCost: 26,
    launchY: 3.4,
    hitstop: 0.085,
    shake: 0.44,
    focusGain: 12,
    trailColor: 0xf29f3d,
    isHeavy: true,
    name: 'Circling Strike',
    duration: 1,
    windup: 0.4,
    activeEnd: 0.64,
    damage: 15,
    poiseDamage: 32,
    range: 3.7,
    arcCos: -0.1,
    lungeSpeed: 3.4,
    knockback: 9.6,
    ragdollTime: 0.95,
  },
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
  air_light: {
    id: 'air_light',
    name: 'Falling Cut',
    duration: 0.56,
    windup: 0.14,
    activeEnd: 0.4,
    damage: 11,
    poiseDamage: 18,
    staminaCost: 13,
    range: 3.1,
    arcCos: 0.1,
    lungeSpeed: 3.6,
    knockback: 5.2,
    launchY: 1.4,
    ragdollTime: 0.0,
    hitstop: 0.055,
    shake: 0.24,
    focusGain: 8,
    trailColor: 0x9ad8e6,
    isHeavy: false,
    isAntiAir: true,
  },
  air_heavy: {
    id: 'air_heavy',
    name: 'Sky Drop',
    duration: 1.0,
    windup: 0.24,
    activeEnd: 0.62,
    damage: 20,
    poiseDamage: 46,
    staminaCost: 27,
    range: 3.3,
    arcCos: 0.0,
    lungeSpeed: 5.4,
    knockback: 12.0,
    launchY: 5.2,
    ragdollTime: 1.4,
    hitstop: 0.09,
    shake: 0.56,
    focusGain: 13,
    trailColor: 0xffa14a,
    isHeavy: true,
    isAntiAir: true,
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
const HERO_ULTIMATES: Record<Exclude<FighterClass, God>, AttackDef> = {
  ronin: {
    id: 'ultimate',
    name: 'Moonbreaker Iajutsu',
    duration: 1.4,
    windup: 0.48,
    activeEnd: 1.02,
    damage: 12,
    poiseDamage: 60,
    staminaCost: 0,
    range: 9.5,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 14,
    launchY: 5.6,
    ragdollTime: 1.9,
    hitstop: 0.09,
    shake: 0.5,
    focusGain: 0,
    trailColor: 0x38f2dc,
    isHeavy: true,
    multiHit: [0.56, 0.92],
    multiHitDamage: [12, 22],
  },
  vanguard: {
    id: 'ultimate',
    name: 'Crimson World Cleave',
    duration: 1.44,
    windup: 0.5,
    activeEnd: 1.1,
    damage: 17,
    poiseDamage: 68,
    staminaCost: 0,
    range: 6.6,
    arcCos: -0.1,
    lungeSpeed: 0,
    knockback: 14.5,
    launchY: 8.2,
    ragdollTime: 2.05,
    hitstop: 0.105,
    shake: 0.6,
    focusGain: 0,
    trailColor: 0xff4048,
    isHeavy: true,
    multiHit: [0.64, 0.96],
    multiHitDamage: [17, 19],
  },
  warden: {
    id: 'ultimate',
    name: 'Solar Phalanx',
    duration: 1.5,
    windup: 0.44,
    activeEnd: 1.2,
    damage: 7,
    poiseDamage: 48,
    staminaCost: 0,
    range: 9.2,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 13,
    launchY: 6.4,
    ragdollTime: 1.85,
    hitstop: 0.068,
    shake: 0.55,
    focusGain: 0,
    trailColor: 0xffc847,
    isHeavy: true,
    multiHit: [0.52, 0.68, 0.84, 1.1],
    multiHitDamage: [7, 7, 7, 15],
  },
  breaker: {
    id: 'ultimate',
    name: 'Titan Earthshaker',
    duration: 1.44,
    windup: 0.54,
    activeEnd: 1.1,
    damage: 16,
    poiseDamage: 85,
    staminaCost: 0,
    range: 7,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 18.5,
    launchY: 8.8,
    ragdollTime: 2.15,
    hitstop: 0.11,
    shake: 0.62,
    focusGain: 0,
    trailColor: 0xff6b2b,
    isHeavy: true,
    multiHit: [0.68, 0.94],
    multiHitDamage: [16, 20],
  },
  shinobi: {
    id: 'ultimate',
    name: 'Phantom Storm',
    duration: 1.3,
    windup: 0.36,
    activeEnd: 1.04,
    damage: 8,
    poiseDamage: 48,
    staminaCost: 0,
    range: 7.8,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 12.2,
    launchY: 5,
    ragdollTime: 1.7,
    hitstop: 0.05,
    shake: 0.5,
    focusGain: 0,
    trailColor: 0x8b6bff,
    isHeavy: true,
    multiHit: [0.44, 0.6, 0.76, 0.96],
    multiHitDamage: [8, 5, 6, 17],
  },
  valiant: {
    id: 'ultimate',
    name: 'Radiant Verdict',
    duration: 1.42,
    windup: 0.5,
    activeEnd: 1.08,
    damage: 19,
    poiseDamage: 74,
    staminaCost: 0,
    range: 7.9,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 15.8,
    launchY: 7.8,
    ragdollTime: 2.05,
    hitstop: 0.108,
    shake: 0.6,
    focusGain: 0,
    trailColor: 0xffd166,
    isHeavy: true,
    multiHit: [0.66, 0.92],
    multiHitDamage: [19, 19],
  },
  kensai: {
    id: 'ultimate',
    name: 'Tempest Crescent',
    duration: 1.38,
    windup: 0.42,
    activeEnd: 1.08,
    damage: 10,
    poiseDamage: 56,
    staminaCost: 0,
    range: 7.8,
    arcCos: 0.5,
    lungeSpeed: 0,
    knockback: 14,
    launchY: 6,
    ragdollTime: 1.8,
    hitstop: 0.07,
    shake: 0.52,
    focusGain: 0,
    trailColor: 0x34d399,
    isHeavy: true,
    multiHit: [0.5, 0.7, 0.96],
    multiHitDamage: [10, 8, 18],
  },
  executioner: {
    id: 'ultimate',
    name: 'Crimson Guillotine',
    duration: 1.5,
    windup: 0.5,
    activeEnd: 1.14,
    damage: 13,
    poiseDamage: 90,
    staminaCost: 0,
    range: 8,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 16,
    launchY: 7,
    ragdollTime: 2.2,
    hitstop: 0.115,
    shake: 0.62,
    focusGain: 0,
    trailColor: 0xe63946,
    isHeavy: true,
    multiHit: [0.6, 1],
    multiHitDamage: [13, 24],
  },
  monk: {
    id: 'ultimate',
    name: 'Heavenly Judgment',
    duration: 1.5,
    windup: 0.42,
    activeEnd: 1.18,
    damage: 6,
    poiseDamage: 46,
    staminaCost: 0,
    range: 9.4,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 12.6,
    launchY: 6.8,
    ragdollTime: 1.8,
    hitstop: 0.062,
    shake: 0.55,
    focusGain: 0,
    trailColor: 0x56e3c9,
    isHeavy: true,
    multiHit: [0.5, 0.66, 0.82, 1.08],
    multiHitDamage: [6, 6, 6, 16],
  },
  dragoon: {
    id: 'ultimate',
    name: 'Wyvern Dive',
    duration: 1.42,
    windup: 0.46,
    activeEnd: 1.06,
    damage: 18,
    poiseDamage: 66,
    staminaCost: 0,
    range: 8.4,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 15.2,
    launchY: 8.6,
    ragdollTime: 2,
    hitstop: 0.098,
    shake: 0.6,
    focusGain: 0,
    trailColor: 0x38bdf8,
    isHeavy: true,
    multiHit: [0.7, 0.94],
    multiHitDamage: [18, 18],
  },
  valkyrie: {
    id: 'ultimate',
    name: 'Judgement of Valhalla',
    duration: 1.5,
    windup: 0.46,
    activeEnd: 1.12,
    damage: 15,
    poiseDamage: 62,
    staminaCost: 0,
    range: 9,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 14.6,
    launchY: 8,
    ragdollTime: 2,
    hitstop: 0.09,
    shake: 0.56,
    focusGain: 0,
    trailColor: 0xffe2a0,
    isHeavy: true,
    multiHit: [0.62, 1],
    multiHitDamage: [15, 21],
  },
  asura: {
    id: 'ultimate',
    name: 'Hundred Thunder Fists',
    duration: 1.5,
    windup: 0.42,
    activeEnd: 1.18,
    damage: 5,
    poiseDamage: 62,
    staminaCost: 0,
    range: 7.2,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 15.5,
    launchY: 8.4,
    ragdollTime: 2,
    hitstop: 0.045,
    shake: 0.6,
    focusGain: 0,
    trailColor: 0xffb13d,
    isHeavy: true,
    multiHit: [0.5, 0.6, 0.7, 0.8, 1.08],
    multiHitDamage: [5, 4, 4, 4, 17],
  },
  reaper: {
    id: 'ultimate',
    name: 'Harvest of Souls',
    duration: 1.44,
    windup: 0.48,
    activeEnd: 1.08,
    damage: 17,
    poiseDamage: 60,
    staminaCost: 0,
    range: 5.3,
    arcCos: -0.3,
    lungeSpeed: 0,
    knockback: 13,
    launchY: 6.4,
    ragdollTime: 1.95,
    hitstop: 0.092,
    shake: 0.52,
    focusGain: 0,
    trailColor: 0x6df2a0,
    isHeavy: true,
    multiHit: [0.56, 0.96],
    multiHitDamage: [17, 18],
  },
  berserker: {
    id: 'ultimate',
    name: 'Ragnarok',
    duration: 1.44,
    windup: 0.52,
    activeEnd: 1.08,
    damage: 16,
    poiseDamage: 86,
    staminaCost: 0,
    range: 7,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 18,
    launchY: 8.6,
    ragdollTime: 2.1,
    hitstop: 0.108,
    shake: 0.62,
    focusGain: 0,
    trailColor: 0x7fc8ff,
    isHeavy: true,
    multiHit: [0.64, 0.94],
    multiHitDamage: [16, 20],
  },
  anubis: {
    id: 'ultimate',
    name: 'Weighing of the Heart',
    duration: 1.52,
    windup: 0.44,
    activeEnd: 1.2,
    damage: 7,
    poiseDamage: 48,
    staminaCost: 0,
    range: 9.2,
    arcCos: 0,
    lungeSpeed: 0,
    knockback: 13,
    launchY: 6.6,
    ragdollTime: 1.85,
    hitstop: 0.066,
    shake: 0.58,
    focusGain: 0,
    trailColor: 0xf0c850,
    isHeavy: true,
    multiHit: [0.5, 0.66, 0.82, 1.1],
    multiHitDamage: [7, 7, 7, 15],
  },
};

export const CLASS_ULTIMATES: Record<FighterClass, AttackDef> = {
  ...HERO_ULTIMATES,
  poseidon: {
    ...HERO_ULTIMATES.monk, name: 'Wrath of the Deep', duration: 1.5, windup: 0.5, activeEnd: 1.18, damage: 9, range: 9.2, knockback: 15, launchY: 6.4,
    hitstop: 0.07, trailColor: 0x35b8ff, multiHit: [0.58, 0.8, 1.08], multiHitDamage: [9, 9, 18],
  },
  surtr: {
    ...HERO_ULTIMATES.valiant, name: 'Ragnarok Flame', duration: 1.46, windup: 0.52, activeEnd: 1.1, damage: 16, range: 7.9,
    trailColor: 0xff6a1c, multiHit: [0.66, 0.96], multiHitDamage: [16, 21],
  },
  raijin: {
    ...HERO_ULTIMATES.anubis, name: 'Thousand Thunders', duration: 1.5, windup: 0.44, activeEnd: 1.2, damage: 5, range: 9.2,
    hitstop: 0.05, trailColor: 0xa58cff, multiHit: [0.5, 0.63, 0.76, 0.89, 1.12], multiHitDamage: [5, 5, 5, 5, 15],
  },
  fujin: {
    ...HERO_ULTIMATES.kensai, name: 'Divine Typhoon', duration: 1.48, windup: 0.4, activeEnd: 1.24, damage: 5, range: 8,
    hitstop: 0.06, trailColor: 0x7fe8c0, multiHit: [0.46, 0.66, 0.96, 1.14], multiHitDamage: [5, 5, 9, 15],
  },
  gaia: {
    ...HERO_ULTIMATES.breaker, name: 'Wrath of the Mountain', duration: 1.5, windup: 0.52, activeEnd: 1.14, damage: 13, range: 7.2,
    trailColor: 0x9ccf5a, multiHit: [0.62, 0.8, 1.02], multiHitDamage: [13, 7, 16],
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
  flashCharges: number;
  /** 0..1 towards the next charge. */
  flashProgress: number;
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

export type DummyBehaviour = 'stand' | 'guard' | 'attack' | 'sweep' | 'cpu';

export type ParryVerdict = 'perfect' | 'deflect' | 'early' | 'late' | 'not_ready';

export interface TrainingHudState {
  dummy: DummyBehaviour;
  fullUltimate: boolean;
  lastDamage: number;
  lastMove: string;
  comboHits: number;
  comboDamage: number;
  /** Name of the dummy's low sweep, or null when its weapon has none. */
  sweepMove: string | null;
  /** The dummy's next telegraphed swing; ratio runs 0..1 up to the moment it starts. */
  nextSwing: { label: string; ratio: number } | null;
  /** Press time relative to contact: negative is before the blade arrives. */
  parry: { verdict: ParryVerdict; ms: number } | null;
  perfectMs: number;
  parryWindowMs: number;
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
  /** Only set in training mode. */
  training: TrainingHudState | null;
}

export interface PillarObstacle {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export const ARENA_RADIUS = 16.5;
