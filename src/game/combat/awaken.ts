import { FighterClass } from '../types';
import type { Fighter } from '../entities/player';

/** What a fighter gains most while awakened. */
export type FormKind = 'power' | 'speed' | 'guard' | 'spirit';

export interface Form {
  name: string;
  kind: FormKind;
  /** Colour of the aura, its hottest part and its shadows; the ultimate is painted in the same ones. */
  color: number;
  hot: number;
  dark: number;
}

interface Buff {
  damage: number;
  speed: number;
  /** Share of the damage that still gets through. */
  taken: number;
  stamina: number;
}

const BUFFS: Record<FormKind, Buff> = {
  power: { damage: 1.26, speed: 1.06, taken: 0.93, stamina: 1.4 },
  speed: { damage: 1.12, speed: 1.2, taken: 0.95, stamina: 1.8 },
  guard: { damage: 1.13, speed: 1.05, taken: 0.8, stamina: 1.4 },
  spirit: { damage: 1.17, speed: 1.12, taken: 0.9, stamina: 2.2 },
};
const NONE: Buff = { damage: 1, speed: 1, taken: 1, stamina: 1 };

export const FORM_BLURB: Record<FormKind, string> = {
  power: 'Hits much harder',
  speed: 'Moves much faster',
  guard: 'Takes far less damage',
  spirit: 'Hardly ever tires',
};

export const AWAKEN = {
  /** Half of the ultimate meter: two forms, or one ultimate. */
  cost: 50,
  /** Seconds it lasts, after the opening. */
  length: 12,
  /** Seconds of the opening, in which nothing can touch the fighter. */
  rise: 0.8,
  /** Moment of the opening at which the rival is pushed off, how far that reaches in metres, and how fast. */
  burst: 0.42,
  reach: 3.6,
  push: 8.5,
} as const;

const form = (name: string, kind: FormKind, color: number, hot: number, dark: number): Form => ({ name, kind, color, hot, dark });

export const FORMS: Record<FighterClass, Form> = {
  ronin: form('White Crane', 'speed', 0x7fd4ff, 0xf2fbff, 0x1c4a78),
  warden: form('Iron Rampart', 'guard', 0xffb44a, 0xfff0c8, 0x7a4210),
  breaker: form('Mountain Fall', 'power', 0xff8a3c, 0xffe2b0, 0x7a2c08),
  vanguard: form('Crimson Banner', 'power', 0xff3f4c, 0xffd0c0, 0x700c1c),
  shinobi: form('Night Raven', 'speed', 0x9a6cff, 0xeadcff, 0x2c1470),
  valiant: form('Lionheart', 'guard', 0xffc93c, 0xfff6cc, 0x80500a),
  kensai: form('Falling Petals', 'spirit', 0xff8fc0, 0xffeaf4, 0x7a2450),
  executioner: form('Last Verdict', 'power', 0xe0304a, 0xffc4b4, 0x4c0818),
  monk: form('Still Mountain', 'spirit', 0x5fe0a0, 0xe6fff0, 0x0f5a3c),
  dragoon: form('Sky Lancer', 'speed', 0x4c9cff, 0xdcefff, 0x10306e),
  valkyrie: form('Winter Vow', 'guard', 0xa6e4ff, 0xffffff, 0x2c6484),
  asura: form('Hundred Hands', 'power', 0xff6a3a, 0xffe0b8, 0x7a1c0a),
  reaper: form('Harvest Moon', 'power', 0xb6f05a, 0xf6ffd4, 0x3c5c0c),
  berserker: form('Bear Heart', 'power', 0xff5230, 0xffd2a0, 0x6c1406),
  anubis: form('Desert Sun', 'spirit', 0xffcf5a, 0xfff7d6, 0x7c4c0c),
  poseidon: form('High Tide', 'spirit', 0x36d6dc, 0xdcffff, 0x0a4c62),
  surtr: form('White Heat', 'power', 0xff9a3a, 0xfff2cc, 0x842c06),
  raijin: form('Thunder Drum', 'speed', 0xffe04a, 0xfffde0, 0x6e5408),
  fujin: form('Storm Dance', 'speed', 0x74f0c8, 0xf0fffa, 0x125c4c),
  gaia: form('Old Stone', 'guard', 0xd0a468, 0xfff0d4, 0x5a3a18),
  krabi: form('Twin Tigers', 'speed', 0xffa028, 0xfff0c4, 0x7a3a06),
  nakmuay: form('Eight Limbs', 'power', 0xff5a5a, 0xffe2d0, 0x6c1020),
  fencer: form('Silver Rose', 'speed', 0xd8c8ff, 0xffffff, 0x4c3c84),
  corsair: form('Black Tempest', 'spirit', 0x3cc8b0, 0xe0fff6, 0x0c4a48),
  gladiator: form('Arena Glory', 'guard', 0xffa64a, 0xffeccc, 0x7c3408),
  kalari: form('Thousand Ribbons', 'spirit', 0xff6ea0, 0xffe6ee, 0x701c44),
  jaguar: form('Green Hunter', 'speed', 0x58e070, 0xe8ffdc, 0x0c5426),
  impi: form('Red Shield', 'guard', 0xff7848, 0xffe6cc, 0x742008),
  crusader: form('Holy Oath', 'guard', 0xfff0b0, 0xffffff, 0x7c642c),
  ryukyu: form('Coral Wave', 'speed', 0x4cc4ff, 0xe4faff, 0x0e4678),
  rajput: form('Royal Tiger', 'power', 0xffac30, 0xfff0c0, 0x7c2e08),
  blaze: form('Phoenix', 'power', 0xff6a1e, 0xffeaa0, 0x7a1404),
};

export const isAwake = (f: Fighter) => f.formTimer > 0;

/** What the form adds right now. */
export const buffOf = (f: Fighter): Buff => (isAwake(f) ? BUFFS[FORMS[f.fighterClass].kind] : NONE);

export function canAwaken(f: Fighter): boolean {
  return f.focus >= AWAKEN.cost && !isAwake(f) && !f.attack && !f.airborne && f.dodgeTimer <= 0 && f.blinkTimer <= 0;
}

export function startAwaken(f: Fighter): void {
  f.focus -= AWAKEN.cost;
  f.formTimer = AWAKEN.length + AWAKEN.rise;
  f.formRise = AWAKEN.rise;
  f.iframes = Math.max(f.iframes, AWAKEN.rise + 0.1);
  f.stamina = f.maxStamina;
  f.exhaustedTimer = 0;
  f.posture = f.maxPosture;
  f.guardFactor = 0;
  f.parryWindow = 0;
  f.sprinting = false;
  f.vx = f.vz = 0;
}

/** Runs the form down. True on the step it ends. */
export function tickAwaken(f: Fighter, dt: number): boolean {
  f.formRise = Math.max(0, f.formRise - dt);
  if (f.formTimer <= 0) return false;
  f.formTimer = Math.max(0, f.formTimer - dt);
  return f.formTimer <= 0;
}

/** 0..1, how strongly the form shows: it swells up in the opening and flickers out over the last second. */
export function formGlow(f: Fighter): number {
  if (f.formTimer <= 0) return 0;
  if (f.formRise > 0) return Math.min(1, (AWAKEN.rise - f.formRise) / AWAKEN.burst) ** 2;
  if (f.formTimer < 1.2) return f.formTimer / 1.2 * (0.8 + 0.2 * Math.sin(f.formTimer * 38));
  return 1;
}
