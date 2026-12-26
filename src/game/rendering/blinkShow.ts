import { Fighter } from '../entities/player';
import { FighterClass } from '../types';
import type { CombatEffects } from './effects';

type Moment = (fx: CombatEffects, f: Fighter) => void;

interface BlinkShow {
  /** Where it starts, and where it ends. */
  off: Moment;
  on: Moment;
}

const dust = (count: number, spread: number): Moment => (fx, f) => fx.spawnDust(f.x, f.z, count, spread);
const sparks = (count: number, speed: number): Moment => (fx, f) =>
  fx.spawnBurst(f.x, f.y + 0.5 * f.scale, f.z, count, 0xff8a2a, speed, -6, 0.26, 0.9);

/** Only what the feet kick up; sparks for the one with burning fists. */
const SHOWS: Record<FighterClass, BlinkShow> = {
  ronin: { off: dust(5, 1.6), on: dust(5, 1.8) },
  warden: { off: dust(8, 2.4), on: dust(8, 2.4) },
  breaker: { off: dust(8, 2.4), on: dust(14, 3.4) },
  vanguard: { off: dust(5, 1.8), on: dust(6, 2) },
  shinobi: { off: dust(7, 2.6), on: dust(4, 1.6) },
  valiant: { off: dust(6, 1.8), on: dust(7, 2) },
  kensai: { off: dust(4, 1.6), on: dust(5, 1.8) },
  executioner: { off: dust(7, 2), on: dust(8, 2.2) },
  monk: { off: dust(4, 1.6), on: dust(6, 1.8) },
  dragoon: { off: dust(7, 2.4), on: dust(7, 2.2) },
  valkyrie: { off: dust(6, 2), on: dust(5, 1.6) },
  asura: { off: dust(5, 1.8), on: dust(6, 2) },
  reaper: { off: dust(5, 1.6), on: dust(5, 1.8) },
  berserker: { off: dust(9, 2.8), on: dust(11, 3) },
  anubis: { off: dust(5, 1.6), on: dust(6, 1.8) },
  poseidon: { off: dust(5, 1.6), on: dust(5, 1.6) },
  surtr: { off: dust(6, 2), on: dust(7, 2) },
  raijin: { off: dust(4, 1.6), on: dust(5, 1.8) },
  fujin: { off: dust(4, 1.4), on: dust(4, 1.4) },
  gaia: { off: dust(7, 2), on: dust(9, 2.4) },
  krabi: { off: dust(4, 1.5), on: dust(5, 1.7) },
  nakmuay: { off: dust(4, 1.6), on: dust(4, 1.6) },
  fencer: { off: dust(4, 1.4), on: dust(4, 1.4) },
  corsair: { off: dust(5, 1.8), on: dust(6, 1.9) },
  gladiator: { off: dust(6, 2), on: dust(7, 2) },
  jaguar: { off: dust(6, 2.2), on: dust(5, 1.8) },
  impi: { off: dust(5, 1.8), on: dust(7, 2.2) },
  crusader: { off: dust(6, 1.8), on: dust(8, 2.4) },
  ryukyu: { off: dust(3, 1.2), on: dust(4, 1.4) },
  kalari: { off: dust(4, 1.4), on: dust(5, 1.8) },
  rajput: { off: dust(4, 1.6), on: dust(5, 1.8) },
  // The scorched line on the floor comes with his fists
  blaze: { off: sparks(5, 3.4), on: sparks(4, 2.6) },
};

export function showBlink(fx: CombatEffects, f: Fighter, moment: keyof BlinkShow): void {
  SHOWS[f.fighterClass][moment](fx, f);
}
