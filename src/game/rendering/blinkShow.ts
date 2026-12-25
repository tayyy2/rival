import { Fighter } from '../entities/player';
import { FighterClass } from '../types';
import type { CombatEffects } from './effects';

type Moment = (fx: CombatEffects, f: Fighter) => void;

interface BlinkShow {
  /** Where it starts, along the way (called a few times), and where it ends. */
  off?: Moment;
  along?: Moment;
  on?: Moment;
}

const at = (h: number) => (f: Fighter) => f.y + h * f.scale;
const chest = at(1.15);
const knee = at(0.5);

const smoke = (colour: number, count: number, size = 2, life = 0.5): Moment => (fx, f) =>
  fx.spawnSmoke(f.x, chest(f) - 0.2, f.z, count, colour, 0.9, 0.5, size, life);
const petals = (colour: number, count: number, h = chest): Moment => (fx, f) => fx.spawnPetals(f.x, h(f), f.z, count, colour, 1.8, 0.9);
const sparks = (colour: number, count: number, speed: number, gravity = -6): Moment => (fx, f) =>
  fx.spawnBurst(f.x, knee(f), f.z, count, colour, speed, gravity, 0.26, 0.9);
const embers = (colour: number, count: number): Moment => (fx, f) => fx.spawnEmbers(f.x, knee(f) - 0.3, f.z, count, colour, 0.6, 0.6);
const ring = (colour: number, size: number): Moment => (fx, f) => fx.spawnRing(f.x, 0.06, f.z, colour, 0.3, size, 0.3, false, 0.45);
const dust = (count: number, spread: number): Moment => (fx, f) => fx.spawnDust(f.x, f.z, count, spread);
const ghost = (colour: number): Moment => (fx, f) => fx.spawnAfterimage(f.ragdoll.pos, f.blinkDirX * 0.25, f.blinkDirZ * 0.25, colour);
const all = (...m: Moment[]): Moment => (fx, f) => m.forEach((x) => x(fx, f));

const SHOWS: Record<FighterClass, BlinkShow> = {
  ronin: { off: dust(5, 1.6), along: ghost(0x7fd6e0), on: ring(0xbfeff5, 1.3) },
  warden: { off: dust(8, 2.4), along: sparks(0xffcf6a, 5, 4), on: dust(8, 2.4) },
  breaker: { off: dust(8, 2.4), on: all(dust(14, 3.4), ring(0xe0b070, 2.1), (fx, f) => fx.spawnDebris(f.x, f.z, 5, 2.2, 0.06)) },
  vanguard: { along: petals(0xd8202c, 6), on: petals(0xd8202c, 8) },
  shinobi: { off: smoke(0x2c2a3c, 16, 2.6, 0.6), on: smoke(0x3a3650, 12, 2.2, 0.5) },
  valiant: { off: sparks(0xffe9a8, 8, 4), along: embers(0xffe08a, 5), on: ring(0xffe9a8, 1.7) },
  kensai: { along: petals(0x8fe0b8, 6), on: petals(0xc8f5dc, 6) },
  executioner: { off: smoke(0x1a0f14, 9, 2.2, 0.5), along: smoke(0x5a1018, 4, 1.7, 0.4), on: smoke(0x1a0f14, 6, 1.8, 0.4) },
  monk: { off: ring(0x9fe8c8, 1.4), on: all(dust(6, 1.8), ring(0x9fe8c8, 1.6)) },
  dragoon: { off: embers(0xff7a2a, 10), along: embers(0x5aa8ff, 6), on: dust(6, 2) },
  valkyrie: { off: petals(0xfdfaf0, 12), along: petals(0xfdfaf0, 5), on: ring(0xf5d488, 1.5) },
  asura: { off: ghost(0xffc04a), along: ghost(0xffc04a), on: sparks(0xffd870, 6, 4) },
  reaper: { off: smoke(0x10261f, 12, 2.4, 0.6), along: embers(0x5affb0, 5), on: smoke(0x1c4a3a, 9, 2, 0.5) },
  berserker: { off: dust(9, 2.8), along: ghost(0x9ab4d8), on: all(dust(11, 3), sparks(0xcfe0ff, 6, 4)) },
  anubis: { off: smoke(0xd8b060, 8, 1.9, 0.6), along: smoke(0xe0c078, 4, 1.5, 0.5), on: smoke(0xd8b060, 7, 1.7, 0.5) },
  // The elements add their own gust
  poseidon: { along: petals(0x8fe0ff, 4, knee), on: ring(0x6fd0ff, 1.8) },
  surtr: { off: all(embers(0xff7a2a, 16), ring(0xff8a3a, 1.8)), along: embers(0xffa040, 6), on: dust(5, 1.8) },
  raijin: { off: sparks(0xfff48a, 12, 7, 0), on: sparks(0xc8a8ff, 12, 7, 0) },
  fujin: { along: petals(0x9ff0c8, 5), on: ring(0xc8ffe4, 1.7) },
  gaia: { off: dust(7, 2), along: (fx, f) => fx.spawnDebris(f.x, f.z, 2, 1.6, 0.05), on: all(dust(9, 2.4), (fx, f) => fx.spawnDebris(f.x, f.z, 6, 2.2, 0.07)) },
};

const NONE: Moment = () => {};

export function showBlink(fx: CombatEffects, f: Fighter, moment: keyof BlinkShow): void {
  (SHOWS[f.fighterClass][moment] ?? NONE)(fx, f);
}
