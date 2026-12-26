import { AttackDef, FighterClass } from '../types';
import { Fighter } from '../entities/player';

/** What makes a class play differently. Anything left out behaves like the default. */
export interface FighterTrait {
  name: string;
  blurb: string;
  /** Extra seconds of perfect-parry timing. */
  parryBonus?: number;
  /** Stamina and posture lost when this fighter blocks. */
  blockCost?: number;
  /** Stamina and posture the opponent loses when blocking this fighter. */
  guardCrush?: number;
  blinkCharges?: number;
  jumpSpeed?: number;
  /** Extra jumps before touching the ground again; the fall after one is slower. */
  airJumps?: number;
  /** Stamina drain while running. */
  sprintCost?: number;
  staminaCost?: number;
  /** Heavy swings are not interrupted by light hits. */
  armoredHeavies?: boolean;
  airDamage?: number;
  /** Damage of hits landed with the last quarter of the reach. */
  tipDamage?: number;
  backstabDamage?: number;
  /** Damage of the attack that comes out of a run or a dodge. */
  dashDamage?: number;
  /** Damage of the punish after a perfect parry or a broken guard. */
  riposteDamage?: number;
  /** Damage of the wound an unblocked heavy hit leaves, over three seconds. */
  bleed?: number;
  /** Fists on fire: damage of the flames over three seconds after an unblocked heavy hit. */
  fire?: number;
  /** Extra damage for every further hit of a combo, up to eight. */
  comboGrowth?: number;
  /** Share of the damage dealt that comes back as health. */
  lifesteal?: number;
  /** Extra damage at no health left, growing evenly from none at full health. */
  rage?: number;
  /** Stamina the opponent loses with every clean hit. */
  staminaDrain?: number;
  /** How much further a clean hit carries the opponent. */
  pushback?: number;
  /** Heavy swings leave broken ground: damage over its whole life. */
  brokenGround?: number;
  /** Extra seconds of stun on every third hit of a combo. */
  shock?: number;
  /** Can blink while in the air. */
  airDash?: boolean;
  /** Light hits do not stop this fighter while more than this share of guard is left. */
  steady?: number;
  /** Damage against an opponent below a third of their health. */
  executeDamage?: number;
  /** Every hit of a combo speeds the next swing up by this share, up to five times. */
  quicken?: number;
  throwDamage?: number;
  /** Share of the time it takes to come back from a strike. */
  recovery?: number;
  /** Focus taken from the opponent with every clean hit. */
  plunder?: number;
  /** Damage of strikes within a moment of blocking one. */
  counterDamage?: number;
  /** Seconds the opponent is slowed by a clean hit to the legs. */
  hobble?: number;
  /** Damage of hits landed with the first half of the reach. */
  closeDamage?: number;
  /** Share of the damage that goes through a guard. */
  pierce?: number;
  /** Extra seconds the opponent is held by any parry. */
  trap?: number;
  /** Damage against an opponent caught in their own swing. */
  interruptDamage?: number;
}

export const FIGHTER_TRAITS: Record<FighterClass, FighterTrait> = {
  ronin: { name: 'Still Water', blurb: 'Wider perfect parry timing, and ripostes hit 30% harder.', parryBonus: 0.05, riposteDamage: 1.3 },
  warden: { name: 'Shield Wall', blurb: 'Blocking costs 45% less.', blockCost: 0.55 },
  breaker: { name: 'Guard Crusher', blurb: 'Blocked hits drain 70% more guard.', guardCrush: 1.7 },
  vanguard: { name: 'Running Draw', blurb: 'Attacks out of a run or dodge hit 35% harder.', dashDamage: 1.35 },
  shinobi: {
    name: 'Two Steps Ahead',
    blurb: 'Fastest on foot, two blinks in a row, 35% more damage from behind.',
    blinkCharges: 2, backstabDamage: 1.35, sprintCost: 0.45, jumpSpeed: 1.08,
  },
  valiant: { name: 'Bulwark', blurb: 'Light hits do not stop heavy swings.', armoredHeavies: true },
  kensai: { name: 'Measured Reach', blurb: 'Hits at the tip of the blade deal 30% more.', tipDamage: 1.3 },
  executioner: { name: 'Last Word', blurb: 'Deals 25% more to opponents below a third of health.', executeDamage: 1.25 },
  monk: { name: 'Even Breath', blurb: 'All actions cost 25% less stamina.', staminaCost: 0.75 },
  dragoon: { name: 'Deep Wounds', blurb: 'Heavy hits leave a bleeding wound.', bleed: 9 },
  valkyrie: { name: 'Light Landing', blurb: 'Jumps again in the air, comes down softly, and hits 30% harder from above.', airJumps: 1, airDamage: 1.3 },
  asura: { name: 'Finding the Range', blurb: 'Every further hit of a combo deals 5% more.', comboGrowth: 0.05 },
  reaper: { name: 'Second Wind', blurb: 'Gets back 20% of the damage dealt as health.', lifesteal: 0.2 },
  berserker: { name: 'Blood Rage', blurb: 'Hits up to 45% harder as health runs out.', rage: 0.45 },
  anubis: { name: 'Desert Heat', blurb: 'Every clean hit takes 9 stamina from the opponent.', staminaDrain: 9 },
  poseidon: { name: 'Heave Ho', blurb: 'Every clean hit drives the opponent much further away.', pushback: 1.7 },
  surtr: { name: 'Broken Ground', blurb: 'Heavy swings crack the ground; standing in the ring hurts.', brokenGround: 12 },
  raijin: { name: 'Third Beat', blurb: 'Every third hit of a combo stuns the opponent for longer.', shock: 0.3 },
  fujin: { name: 'Light Feet', blurb: 'Can blink while in the air, and runs for half the stamina.', airDash: true, sprintCost: 0.5, jumpSpeed: 1.06 },
  gaia: { name: 'Bedrock', blurb: 'Light hits do not stop them while over 92% of their guard is left.', steady: 0.92 },
  krabi: { name: 'The Music Quickens', blurb: 'Every hit of a combo makes the next swing 4% faster, up to 20%.', quicken: 0.04 },
  nakmuay: { name: 'Clinch', blurb: 'Throws, with a knee on the way down, hurt 60% more.', throwDamage: 1.6 },
  fencer: { name: 'Quick Recovery', blurb: 'Is back on guard 30% sooner after every strike.', recovery: 0.7 },
  corsair: { name: 'Plunder', blurb: 'Every clean hit steals some of the energy for the ultimate.', plunder: 3 },
  gladiator: { name: 'Answer from the Shield', blurb: 'Strikes just after a block hit 35% harder.', counterDamage: 1.35 },
  jaguar: { name: 'Hamstring', blurb: 'Low cuts to the legs slow the opponent by a third for 4 seconds.', hobble: 4 },
  impi: { name: 'Close In', blurb: 'Hits from inside half the reach deal 25% more.', closeDamage: 1.25 },
  crusader: { name: 'Through the Mail', blurb: 'A third of every blocked hit still goes through the guard.', pierce: 0.33 },
  ryukyu: { name: 'Blade Trap', blurb: 'Every parry, perfect or late, holds the opponent for half a second longer.', trap: 0.5 },
  kalari: { name: 'Ribbon Steel', blurb: 'Part of every blow bends round a guard, and hits at the tip deal 15% more.', pierce: 0.2, tipDamage: 1.15 },
  rajput: { name: 'Into the Swing', blurb: 'Hits that catch the opponent in the middle of an attack deal 30% more.', interruptDamage: 1.3 },
  blaze: { name: 'Set Alight', blurb: 'Heavy punches leave the opponent burning for 3 seconds.', fire: 9 },
};

export function getTrait(cls: FighterClass): FighterTrait {
  return FIGHTER_TRAITS[cls];
}

/** How much faster a swing runs in the middle of a combo. */
export function comboTempo(f: Fighter): number {
  const { quicken } = getTrait(f.fighterClass);
  return quicken && f.attack?.id !== 'ultimate' ? 1 + quicken * Math.min(5, f.comboCount) : 1;
}

/** Damage multiplier from the attacker's trait for this particular hit. */
export function traitDamage(att: Fighter, def: Fighter, atk: AttackDef, fromBehind: boolean, reachUsed: number): number {
  const t = getTrait(att.fighterClass);
  if (atk.id === 'ultimate') return 1;
  let mul = 1;
  if (t.airDamage && (atk.id === 'air_light' || atk.id === 'air_heavy')) mul *= t.airDamage;
  if (t.riposteDamage && atk.id === 'riposte') mul *= t.riposteDamage;
  if (t.dashDamage && (atk.id === 'phantom_thrust' || atk.id === 'dash_heavy')) mul *= t.dashDamage;
  if (t.tipDamage && reachUsed > 0.75) mul *= t.tipDamage;
  if (t.backstabDamage && fromBehind) mul *= t.backstabDamage;
  if (t.comboGrowth) mul *= 1 + t.comboGrowth * Math.min(8, Math.max(0, att.comboCount - 1));
  if (t.rage) mul *= 1 + t.rage * (1 - att.hp / att.maxHp);
  if (t.counterDamage && att.blockedTimer > 0) mul *= t.counterDamage;
  if (t.closeDamage && reachUsed < 0.5) mul *= t.closeDamage;
  if (t.interruptDamage && def.attack && def.staggerTimer <= 0) mul *= t.interruptDamage;
  if (t.executeDamage && def.hp < def.maxHp / 3) mul *= t.executeDamage;
  return mul;
}
