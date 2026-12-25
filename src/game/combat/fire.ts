import { Fighter } from '../entities/player';
import { DAMAGE_SCALE } from './damage';

/** Seconds a fighter keeps burning. */
const FIRE_TIME = 3;

/** Clothes on fire: what is left of it in seconds, health lost per second, and what it has not yet taken. */
export interface Ablaze {
  left: number;
  rate: number;
  debt: number;
}

export function setAblaze(f: Fighter, damage: number): void {
  f.ablaze.left = FIRE_TIME;
  f.ablaze.rate = (damage * DAMAGE_SCALE) / FIRE_TIME;
}

/** Fire hurts in whole points and never takes the last one. */
export function tickAblaze(f: Fighter, dt: number): void {
  const { ablaze } = f;
  if (ablaze.left <= 0 || f.dead) return;
  ablaze.left -= dt;
  ablaze.debt += ablaze.rate * dt;
  if (ablaze.debt < 1) return;
  ablaze.debt -= 1;
  f.hp = Math.max(1, f.hp - 1);
}
