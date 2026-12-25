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
  voice: 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'f1' | 'f2' | 'f3';
  pitch: number;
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
  // Bright spear, light on its feet
  valkyrie: { light: [['pole', 1.1], ['ring', 1.45, 0.35]], heavy: [['poleBig', 1], ['ring', 1.1, 0.5]], hit: [['bright', 1.05], ['cut', 1, 0.7]], guard: ['clash', 1.08], voice: 'f3', pitch: 1.08 },
  // Fists: no steel at all
  asura: { light: [['fist', 1]], heavy: [['fist', 0.72, 1.2], ['poleBig', 1.25, 0.5]], hit: [['thump', 1.1, 1.2]], guard: ['metal', 1.15], voice: 'm3', pitch: 1.05 },
  // The scythe sings low
  reaper: { light: [['bladeBig', 0.66]], heavy: [['ring', 0.55, 1.2], ['poleBig', 0.66]], hit: [['cut', 0.6], ['crack', 0.65, 0.6]], guard: ['clash', 0.6], voice: 'm5', pitch: 0.7 },
  // Two axes and a hoarse throat
  berserker: { light: [['pole', 0.8], ['fist', 0.8, 0.6]], heavy: [['poleBig', 0.75], ['bladeBig', 0.7, 0.6]], hit: [['crack', 1], ['thump', 0.9, 0.8]], guard: ['metal', 0.85], voice: 'm3', pitch: 0.84 },
  // Bronze on bronze
  anubis: { light: [['blade', 0.95, 0.7], ['bright', 1.2, 0.4]], heavy: [['bladeBig', 0.9], ['bright', 0.7, 0.7]], hit: [['bright', 0.85], ['cut', 0.9, 0.7]], guard: ['bright', 0.6], voice: 'm4', pitch: 0.88 },
  // Three points and a wet rope
  poseidon: { light: [['pole', 0.9]], heavy: [['poleBig', 0.85, 1.1]], hit: [['cut', 0.85], ['thump', 1, 0.6]], guard: ['clash', 0.9], voice: 'm1', pitch: 0.88 },
  // Forge iron
  surtr: { light: [['bladeBig', 0.85]], heavy: [['poleBig', 0.68, 1.1], ['ring', 0.65, 0.5]], hit: [['thump', 0.85], ['metal', 0.75, 0.7]], guard: ['clash', 0.66], voice: 'm3', pitch: 1.1 },
  // Two sticks of hard wood
  raijin: { light: [['pole', 1.4, 0.9]], heavy: [['poleBig', 1.15]], hit: [['wood', 1.25, 1.1], ['thump', 1.15, 0.6]], guard: ['wood', 1.1], voice: 'm2', pitch: 1.12 },
  // Cloth and thin steel
  fujin: { light: [['fan', 1.4, 1.1]], heavy: [['fan', 0.95, 1.2], ['ring', 1.6, 0.4]], hit: [['cut', 1.4]], guard: ['clash', 1.45], voice: 'f1', pitch: 0.97 },
  // Stone broken with iron
  gaia: { light: [['poleBig', 0.74]], heavy: [['poleBig', 0.55, 1.2]], hit: [['smash', 0.78, 1.1]], guard: ['stone', 0.8], voice: 'm5', pitch: 0.95 },
  krabi: { light: [['blade', 1.22, 0.9]], heavy: [['bladeBig', 1.25], ['blade', 1.1, 0.6]], hit: [['cut', 1.18]], guard: ['clash', 1.22], voice: 'm2', pitch: 1.14 },
  nakmuay: { light: [['fist', 1.12]], heavy: [['fist', 0.85, 1.2], ['poleBig', 1.45, 0.4]], hit: [['thump', 1.25, 1.2]], guard: ['wood', 0.75], voice: 'm1', pitch: 1.14 },
  fencer: { light: [['blade', 1.55, 0.7]], heavy: [['blade', 1.32], ['ring', 1.7, 0.35]], hit: [['cut', 1.42, 0.9]], guard: ['clash', 1.4], voice: 'f1', pitch: 0.92 },
  corsair: { light: [['blade', 0.95]], heavy: [['bladeBig', 0.95], ['fist', 0.9, 0.5]], hit: [['cut', 0.92], ['thump', 1.1, 0.4]], guard: ['clash', 0.94], voice: 'f3', pitch: 0.9 },
  gladiator: { light: [['blade', 0.88, 0.8]], heavy: [['bladeBig', 0.88], ['metal', 0.9, 0.3]], hit: [['cut', 0.9], ['metal', 1.15, 0.5]], guard: ['metal', 0.95], voice: 'm5', pitch: 1 },
  // A wooden sword that cuts like glass
  jaguar: { light: [['pole', 0.82], ['blade', 1.2, 0.35]], heavy: [['poleBig', 0.86], ['bladeBig', 1, 0.5]], hit: [['wood', 0.8, 0.8], ['cut', 1.15]], guard: ['wood', 0.72], voice: 'm4', pitch: 1.12 },
  // Named after the sound it makes coming out
  impi: { light: [['pole', 1.2, 0.8]], heavy: [['poleBig', 1.08], ['blade', 0.9, 0.5]], hit: [['cut', 0.95], ['thump', 1.2, 0.6]], guard: ['wood', 0.95], voice: 'm3', pitch: 0.98 },
  // Dead weight on plate
  crusader: { light: [['poleBig', 0.92, 0.8]], heavy: [['poleBig', 0.7], ['ring', 0.7, 0.4]], hit: [['metal', 0.78], ['thump', 0.8, 0.9]], guard: ['metal', 0.82], voice: 'm5', pitch: 1.04 },
  // Short iron and a sharp breath
  ryukyu: { light: [['fist', 1.2, 0.8], ['blade', 1.5, 0.3]], heavy: [['fist', 0.9], ['pole', 1.3, 0.6]], hit: [['metal', 1.35, 0.7], ['thump', 1.2, 0.8]], guard: ['ring', 1.35], voice: 'f2', pitch: 1.08 },
  // Steel that moves with the fist
  rajput: { light: [['fist', 1.1, 0.7], ['blade', 1.18, 0.7]], heavy: [['blade', 0.9], ['fist', 0.8, 0.8]], hit: [['cut', 1.08], ['metal', 1.25, 0.45]], guard: ['clash', 1.12], voice: 'm2', pitch: 0.94 },
  // Leather, and a lick of flame behind it
  blaze: { light: [['fist', 1.06], ['fire', 1.25, 0.4]], heavy: [['fist', 0.76, 1.2], ['fireBig', 1.1, 0.75]], hit: [['thump', 1.15, 1.2], ['fireHit', 1.15, 0.6]], guard: ['thump', 1.3], voice: 'm2', pitch: 1.04 },
};
