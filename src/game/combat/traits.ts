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
  /** Extra jumps before touching the ground again; the fall after one is a slow glide. */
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
  /** Damage over three seconds after an unblocked heavy hit. */
  burn?: number;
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
  /** Heavy swings leave a burning patch: damage over its whole life. */
  groundFire?: number;
  /** Extra seconds of stun on every third hit of a combo. */
  shock?: number;
  /** Can blink while in the air. */
  airDash?: boolean;
  /** Light hits do not stop this fighter while more than this share of guard is left. */
  steady?: number;
  /** Damage against an opponent below a third of their health. */
  executeDamage?: number;
}

export const FIGHTER_TRAITS: Record<FighterClass, FighterTrait> = {
  ronin: { name: 'Still Water', blurb: 'Wider perfect parry timing, and ripostes hit 30% harder.', parryBonus: 0.05, riposteDamage: 1.3 },
  warden: { name: 'Shield Wall', blurb: 'Blocking costs 45% less.', blockCost: 0.55 },
  breaker: { name: 'Guard Crusher', blurb: 'Blocked hits drain 70% more guard.', guardCrush: 1.7 },
  vanguard: { name: 'Running Draw', blurb: 'Attacks out of a run or dodge hit 35% harder.', dashDamage: 1.35 },
  shinobi: {
    name: 'Twin Shadow',
    blurb: 'Fastest on foot, two blinks in a row, 35% more damage from behind.',
    blinkCharges: 2, backstabDamage: 1.35, sprintCost: 0.45, jumpSpeed: 1.08,
  },
  valiant: { name: 'Bulwark', blurb: 'Light hits do not stop heavy swings.', armoredHeavies: true },
  kensai: { name: 'Measured Reach', blurb: 'Hits at the tip of the blade deal 30% more.', tipDamage: 1.3 },
  executioner: { name: 'Last Verdict', blurb: 'Deals 25% more to opponents below a third of health.', executeDamage: 1.25 },
  monk: { name: 'Even Breath', blurb: 'All actions cost 25% less stamina.', staminaCost: 0.75 },
  dragoon: { name: 'Dragon Fire', blurb: 'Heavy hits set the opponent ablaze.', burn: 9 },
  valkyrie: { name: 'Wings of Dawn', blurb: 'Jumps again in the air, glides, and hits 30% harder from above.', airJumps: 1, airDamage: 1.3 },
  asura: { name: 'Thousand Fists', blurb: 'Every further hit of a combo deals 5% more.', comboGrowth: 0.05 },
  reaper: { name: 'Soul Harvest', blurb: 'Heals for 20% of the damage it deals.', lifesteal: 0.2 },
  berserker: { name: 'Blood Rage', blurb: 'Hits up to 45% harder as health runs out.', rage: 0.45 },
  anubis: { name: 'Weight of Sin', blurb: 'Every clean hit takes 9 stamina from the opponent.', staminaDrain: 9 },
  poseidon: { name: 'Riptide', blurb: 'Every clean hit washes the opponent much further away.', pushback: 1.7 },
  surtr: { name: 'Scorched Earth', blurb: 'Heavy swings leave a burning patch on the ground.', groundFire: 12 },
  raijin: { name: 'Third Drum', blurb: 'Every third hit of a combo shocks and holds the opponent.', shock: 0.3 },
  fujin: { name: 'Sky Step', blurb: 'Can blink while in the air, and runs for half the stamina.', airDash: true, sprintCost: 0.5, jumpSpeed: 1.06 },
  gaia: { name: 'Bedrock', blurb: 'Light hits do not stop him while over 92% of his guard is left.', steady: 0.92 },
};

export function getTrait(cls: FighterClass): FighterTrait {
  return FIGHTER_TRAITS[cls];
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
  if (t.executeDamage && def.hp < def.maxHp / 3) mul *= t.executeDamage;
  return mul;
}
