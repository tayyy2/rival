import { FIGHTER_CLASSES, FighterClass } from './types';

/** How the fighters are sorted in the select menu. */
export const FIGHTER_GROUPS = ['Swords', 'Polearms', 'Heavy', 'Twin', 'Fists', 'Special'] as const;
export type FighterGroup = (typeof FIGHTER_GROUPS)[number];

export const GROUP_OF: Record<FighterClass, FighterGroup> = {
  ronin: 'Swords',
  shinobi: 'Swords',
  vanguard: 'Swords',
  valiant: 'Swords',
  anubis: 'Swords',
  surtr: 'Swords',
  fencer: 'Swords',
  corsair: 'Swords',
  gladiator: 'Swords',
  kalari: 'Swords',
  warden: 'Polearms',
  kensai: 'Polearms',
  monk: 'Polearms',
  dragoon: 'Polearms',
  valkyrie: 'Polearms',
  reaper: 'Polearms',
  poseidon: 'Polearms',
  impi: 'Polearms',
  breaker: 'Heavy',
  executioner: 'Heavy',
  gaia: 'Heavy',
  jaguar: 'Heavy',
  crusader: 'Heavy',
  berserker: 'Twin',
  raijin: 'Twin',
  fujin: 'Twin',
  krabi: 'Twin',
  ryukyu: 'Twin',
  rajput: 'Twin',
  asura: 'Fists',
  nakmuay: 'Fists',
  blaze: 'Special',
};

export const fightersIn = (group: FighterGroup) => FIGHTER_CLASSES.filter((c) => GROUP_OF[c] === group);
