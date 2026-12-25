import { FighterClass } from '../types';

export interface WeaponSpec {
  id: FighterClass;
  name: string;
  twoHanded: boolean;
  /** Distance from right-hand grip (below guard) to weapon tip at scale=1. */
  bladeLength: number;
  /** Offset behind right-hand grip where left hand clasps the hilt on two-handed weapons. */
  leftGripBack: number;
  /** Extra clash radius multiplier when two active swings meet. */
  clashRadius: number;
  /** Relative stamina cost modifier for attacks & blocks. */
  weightClass: 'light' | 'medium' | 'heavy';
  /** Fraction of attack windup during which the fighter can feint-cancel into guard/parry. */
  feintCutoff: number;
}

export const WEAPON_SPECS: Record<FighterClass, WeaponSpec> = {
  ronin: {
    id: 'ronin',
    name: 'Katana',
    twoHanded: true,
    bladeLength: 1.44,
    leftGripBack: 0.23,
    clashRadius: 1.0,
    weightClass: 'light',
    feintCutoff: 0.56,
  },
  vanguard: {
    id: 'vanguard',
    name: 'Crimson Odachi',
    twoHanded: true,
    bladeLength: 1.64,
    leftGripBack: 0.25,
    clashRadius: 1.12,
    weightClass: 'medium',
    feintCutoff: 0.52,
  },
  warden: {
    id: 'warden',
    name: 'Bronze Spear & Shield',
    twoHanded: false,
    bladeLength: 1.56,
    leftGripBack: 0,
    clashRadius: 1.08,
    weightClass: 'medium',
    feintCutoff: 0.48,
  },
  breaker: {
    id: 'breaker',
    name: 'Obsidian War-Hammer',
    twoHanded: true,
    bladeLength: 1.38,
    leftGripBack: 0.3,
    clashRadius: 1.18,
    weightClass: 'heavy',
    feintCutoff: 0.46,
  },
  shinobi: {
    id: 'shinobi',
    name: 'Shadow Ninjato',
    twoHanded: true,
    bladeLength: 1.24,
    leftGripBack: 0.19,
    clashRadius: 0.94,
    weightClass: 'light',
    feintCutoff: 0.64,
  },
  valiant: {
    id: 'valiant',
    name: 'Steel Greatsword',
    twoHanded: true,
    bladeLength: 1.66,
    leftGripBack: 0.28,
    clashRadius: 1.16,
    weightClass: 'heavy',
    feintCutoff: 0.48,
  },
  kensai: {
    id: 'kensai',
    name: 'Jade Naginata',
    twoHanded: true,
    bladeLength: 1.72,
    leftGripBack: 0.32,
    clashRadius: 1.14,
    weightClass: 'medium',
    feintCutoff: 0.54,
  },
  executioner: {
    id: 'executioner',
    name: 'Iron Great Axe',
    twoHanded: true,
    bladeLength: 1.48,
    leftGripBack: 0.3,
    clashRadius: 1.2,
    weightClass: 'heavy',
    feintCutoff: 0.44,
  },
  monk: {
    id: 'monk',
    name: 'Dragon Bo Staff',
    twoHanded: true,
    bladeLength: 1.66,
    leftGripBack: 0.34,
    clashRadius: 1.08,
    weightClass: 'light',
    feintCutoff: 0.62,
  },
  dragoon: {
    id: 'dragoon',
    name: 'Dragon Halberd',
    twoHanded: true,
    bladeLength: 1.68,
    leftGripBack: 0.32,
    clashRadius: 1.15,
    weightClass: 'medium',
    feintCutoff: 0.5,
  },
};

export function getWeaponSpec(cls: FighterClass): WeaponSpec {
  return WEAPON_SPECS[cls];
}
