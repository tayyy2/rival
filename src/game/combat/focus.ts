import { Fighter } from '../entities/player';

/** Scaled so that a fighter earns roughly one ultimate every other round. */
const FOCUS_RATE = 0.31;

export function addFocus(f: Fighter, amount: number): void {
  f.focus = Math.min(f.maxFocus, f.focus + amount * FOCUS_RATE);
}
