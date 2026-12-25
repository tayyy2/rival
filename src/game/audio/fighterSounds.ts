import { FighterClass } from '../types';
import type { ClipGroup } from './soundBank';

/** Clips of one group, played faster (higher) or slower (lower, heavier). */
type Part = [group: ClipGroup, rate?: number, gain?: number];

export interface FighterSound {
  light: Part[];
  heavy: Part[];
  /** What the weapon sounds like in a body. */
  hit: Part[];
  /** What it sounds like when it stops a blow. */
  guard: Part;
  /** Whose voice, and how high. */
  voice: 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'beast' | 'f1' | 'f2' | 'f3';
  pitch: number;
  element?: 'water' | 'fire' | 'volt' | 'wind' | 'stone';
}

export const FIGHTER_SOUNDS: Record<FighterClass, FighterSound> = {
  // A clean, thin cut
  ronin: { light: [['blade', 1.05]], heavy: [['bladeBig', 1.1], ['pole', 1, 0.6]], hit: [['cut', 1]], guard: ['clash', 1], voice: 'm1', pitch: 0.98 },
  // Spear shaft, and bronze behind every hit
  warden: { light: [['pole', 0.95]], heavy: [['poleBig', 0.95], ['bright', 0.8, 0.4]], hit: [['metal', 1.05]], guard: ['metal', 0.72], voice: 'm3', pitch: 0.92 },
  // Slow air, then a wall coming down
  breaker: { light: [['poleBig', 0.72]], heavy: [['poleBig', 0.58, 1.2]], hit: [['smash', 0.95], ['metal', 0.7, 0.7]], guard: ['metal', 0.6], voice: 'm5', pitch: 0.84 },
  // Long steel, long note
  vanguard: { light: [['blade', 0.82]], heavy: [['bladeBig', 0.8], ['poleBig', 0.9, 0.7]], hit: [['cut', 0.8], ['thump', 1, 0.5]], guard: ['clash', 0.82], voice: 'f3', pitch: 0.95 },
  // Short and quick
  shinobi: { light: [['blade', 1.38, 0.8]], heavy: [['blade', 1.15], ['fist', 1, 0.7]], hit: [['cut', 1.3]], guard: ['clash', 1.3], voice: 'm1', pitch: 1.1 },
  // Broad steel with a ring to it
  valiant: { light: [['bladeBig', 1]], heavy: [['bladeBig', 0.72], ['ring', 0.9, 0.8]], hit: [['metal', 0.9], ['cut', 0.85, 0.7]], guard: ['clash', 0.72], voice: 'm2', pitch: 1 },
  // Flowing, almost only air
  kensai: { light: [['pole', 1.18], ['blade', 1.25, 0.35]], heavy: [['poleBig', 1.1], ['ring', 1.2, 0.6]], hit: [['cut', 1.12]], guard: ['clash', 1.15], voice: 'f2', pitch: 1.02 },
  // Chains and a dull axe
  executioner: { light: [['poleBig', 0.8], ['chain', 0.9, 0.7]], heavy: [['poleBig', 0.62], ['chain', 0.75]], hit: [['crack', 0.8], ['thump', 0.75]], guard: ['metal', 0.66], voice: 'm4', pitch: 0.76 },
  // Wood through and through
  monk: { light: [['pole', 1.28]], heavy: [['poleBig', 1.2]], hit: [['wood', 1]], guard: ['wood', 0.85], voice: 'm4', pitch: 1.06 },
  // Halberd: air and iron
  dragoon: { light: [['pole', 0.86], ['ring', 1.3, 0.4]], heavy: [['poleBig', 0.8], ['ring', 0.75]], hit: [['metal', 0.95], ['cut', 0.7, 0.7]], guard: ['clash', 0.76], voice: 'm2', pitch: 0.86 },
  // Bright spear, wind of the wings
  valkyrie: { light: [['pole', 1.1], ['ring', 1.45, 0.35]], heavy: [['poleBig', 1], ['windBig', 1.3, 0.5]], hit: [['bright', 1.05], ['cut', 1, 0.7]], guard: ['clash', 1.08], voice: 'f3', pitch: 1.08 },
  // Fists: no steel at all
  asura: { light: [['fist', 1]], heavy: [['fist', 0.72, 1.2], ['poleBig', 1.25, 0.5]], hit: [['thump', 1.1, 1.2]], guard: ['metal', 1.15], voice: 'm3', pitch: 1.05 },
  // The scythe sings low
  reaper: { light: [['bladeBig', 0.66]], heavy: [['ring', 0.55, 1.2], ['poleBig', 0.66]], hit: [['cut', 0.6], ['crack', 0.65, 0.6]], guard: ['clash', 0.6], voice: 'm5', pitch: 0.7 },
  // Two axes and an animal
  berserker: { light: [['pole', 0.8], ['fist', 0.8, 0.6]], heavy: [['poleBig', 0.75], ['bladeBig', 0.7, 0.6]], hit: [['crack', 1], ['thump', 0.9, 0.8]], guard: ['metal', 0.85], voice: 'beast', pitch: 0.95 },
  // Gold on gold
  anubis: { light: [['blade', 0.95, 0.7], ['bright', 1.2, 0.4]], heavy: [['bladeBig', 0.9], ['bright', 0.7, 0.7]], hit: [['bright', 0.85], ['cut', 0.9, 0.7]], guard: ['bright', 0.6], voice: 'm4', pitch: 0.88 },
  poseidon: { light: [['pole', 0.9, 0.7]], heavy: [['poleBig', 0.85, 0.7]], hit: [['cut', 0.85, 0.6]], guard: ['clash', 0.9], voice: 'm1', pitch: 0.88, element: 'water' },
  surtr: { light: [['bladeBig', 0.85, 0.6]], heavy: [['poleBig', 0.68, 0.8]], hit: [['thump', 0.85, 0.8]], guard: ['clash', 0.66], voice: 'm3', pitch: 1.1, element: 'fire' },
  raijin: { light: [['pole', 1.4, 0.6]], heavy: [['poleBig', 1.15, 0.7]], hit: [['wood', 1.25, 0.8]], guard: ['wood', 1.1], voice: 'm2', pitch: 1.12, element: 'volt' },
  fujin: { light: [['fan', 1.4]], heavy: [['fan', 0.95], ['ring', 1.6, 0.3]], hit: [['cut', 1.4, 0.7]], guard: ['clash', 1.45], voice: 'f1', pitch: 0.97, element: 'wind' },
  gaia: { light: [['poleBig', 0.74, 0.7]], heavy: [['poleBig', 0.55]], hit: [['smash', 0.78, 0.9]], guard: ['stone', 0.8], voice: 'm5', pitch: 0.95, element: 'stone' },
};
