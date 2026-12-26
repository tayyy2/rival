import * as THREE from 'three';
import { FighterClass, God, Newcomer, getUltimateDef } from '../types';
import { Fighter } from '../entities/player';
import type { Look, UltimateVfxSystem } from './ultimateVfx';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const ramp = THREE.MathUtils.smoothstep;
/** Straight 0..1 between two moments. */
const run = (t: number, a: number, b: number) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
/** Glow of the cracks they leave. */
const FAINT = 0.03;

/** One ultimate being performed: who, where, and since when. */
export class Cast {
  public t = 0;
  public tint = 0xffffff;
  public f!: Fighter;
  public readonly v: UltimateVfxSystem;

  constructor(v: UltimateVfxSystem) {
    this.v = v;
  }

  public begin(f: Fighter, tint: number): void {
    this.f = f;
    this.tint = tint;
  }

  private get sin(): number {
    return Math.sin(this.f.ultYaw);
  }

  private get cos(): number {
    return Math.cos(this.f.ultYaw);
  }

  public get yaw(): number {
    return this.f.ultYaw;
  }

  /** Yaw of a line drawn straight ahead; a positive roll lifts its far end. */
  public get line(): number {
    return this.yaw - Math.PI / 2;
  }

  private from(x: number, z: number, side: number, y: number, fwd: number): THREE.Vector3 {
    return V(x + this.sin * fwd - this.cos * side, y, z + this.cos * fwd + this.sin * side);
  }

  /** Around the marked spot; `side` is the fighter's right. */
  public mark(side = 0, y = 0, fwd = 0): THREE.Vector3 {
    return this.from(this.f.ultAimX, this.f.ultAimZ, side, y, fwd);
  }

  /** Around the fighter as it moves. */
  public own(side = 0, y = 0, fwd = 0): THREE.Vector3 {
    return this.from(this.f.x, this.f.z, side, this.f.y + y, fwd);
  }

  /** A little dust off the ground. */
  public puff(at: THREE.Vector3, count: number, speed: number): void {
    this.v.effects.spawnDust(at.x, at.z, count, speed);
  }

  /** Dust, stones and cracks where something heavy comes down. */
  public slam(at: THREE.Vector3, size: number, heat = FAINT): void {
    const fx = this.v.effects;
    fx.spawnDustRing(at.x, at.z, 9 + size * 4, 3.4 + size * 1.8, 0.6, 1);
    fx.spawnDebris(at.x, at.z, 6 + size * 5, 5 + size, 0.07 + size * 0.015);
    this.v.crack(at.x, at.z, this.yaw + 1, 1.8 + size * 1.3, 0, this.tint, heat, true, 0.14);
  }

  /** A cut through the air: opens in an instant and thins away. */
  public cut(look: Look, at: THREE.Vector3, when: number, hold: number, length: number, o: { yaw?: number; roll?: number; face?: boolean; wide?: number }): void {
    const grow = run(this.t, when - 0.03, when + 0.03);
    const thin = 1 - run(this.t, when + hold * 0.3, when + hold);
    if (grow <= 0 || thin <= 0) return;
    const w = (o.wide ?? 3) * thin * 0.45;
    this.v.solid('slash', look, at, { ...o, size: [length * 0.62 * grow, w, w], glow: 0.7, line: false });
  }

  /** A cut that goes round the fighter: `dir` 1 runs to the right, -1 to the left; `tilt` lifts the right end. */
  public sweep(look: Look, at: THREE.Vector3, when: number, hold: number, radius: number, dir: number, tilt = 0): void {
    const k = run(this.t, when - 0.05, when + 0.05);
    const gone = ramp(this.t, when + hold * 0.4, when + hold);
    if (k <= 0 || gone >= 1) return;
    this.v.solid('arc', look, at, { yaw: this.yaw - dir * (k - 1) * 0.9, roll: -tilt, size: [radius, radius * (1.3 - gone) * 0.45, radius], gone, glow: 0.7, line: false });
  }
}

export interface Show {
  /** Seconds after which nothing of it is left. */
  end: number;
  /** Things set off once. */
  cues: [at: number, run: (c: Cast) => void][];
  /** Everything placed anew each frame from the time alone. */
  draw?: (c: Cast) => void;
}

const hits = (cls: FighterClass) => getUltimateDef(cls).multiHit!;

// ---------------------------------------------------------------- Nothing but the weapon: air, dust and broken ground, so that every move can be read
const AIR: Look = [0xe6ddcb, 0x5a5046, 0xffffff];
const STEEL: Look = [0xd6dee6, 0x454c55, 0xffffff];

/** Dust off the heels for as long as the run lasts. */
const heels = (from: number, to: number): Show['cues'] =>
  Array.from({ length: Math.ceil((to - from) / 0.07) }, (_, i) => [from + i * 0.07, (c) => c.puff(c.own(), 3, 1.8)]);

/** One line drawn straight through at a run, and one cut down across it. */
function ronin(): Show {
  const [draw, back] = hits('ronin');
  return {
    end: 1.5,
    cues: [
      ...heels(0.42, 0.62),
      [draw, (c) => c.v.effects.spawnDustRing(c.own().x, c.own().z, 8, 4)],
      [back, (c) => c.puff(c.mark(), 7, 2.6)],
    ],
    draw(c) {
      c.cut(STEEL, c.mark(0, 1.2, 0.3), draw, 0.34, 7, { yaw: c.line, wide: 1.6 });
      c.cut(STEEL, c.mark(0, 1.2), back, 0.24, 3.4, { face: true, roll: 0.85, wide: 2.4 });
    },
  };
}

/** Short level thrusts over the shield, and one down from the shoulder. */
function warden(): Show {
  const beats = hits('warden');
  const last = beats[3];
  return {
    end: 1.6,
    cues: [
      ...heels(0.2, 0.48),
      ...beats.slice(0, 3).map((at): Show['cues'][0] => [at, (c) => c.puff(c.own(0, 0, 0.4), 3, 1.6)]),
      [last, (c) => c.slam(c.mark(), 1.5)],
    ],
    draw(c) {
      beats.slice(0, 3).forEach((at, i) => c.cut(STEEL, c.mark(0, 1.25 + (i % 2) * 0.2, -0.5), at, 0.16, 2.8, { yaw: c.line, wide: 1.2 }));
      c.cut(STEEL, c.mark(0, 1.05, -0.3), last, 0.26, 4, { yaw: c.line, roll: -0.35, wide: 2.4 });
    },
  };
}

/** The hammer twice on the same spot; the second time the paving gives way. */
function breaker(): Show {
  const [first, second] = hits('breaker');
  return {
    end: 1.6,
    cues: [
      [0.28, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 10, 3.6)],
      [first, (c) => c.slam(c.own(0, 0, 1.9), 1.9)],
      [second, (c) => {
        const at = c.own(0, 0, 1.9);
        c.slam(at, 2.4);
        c.v.crack(at.x, at.z, c.yaw, 5, 3, c.tint, FAINT, false, 0.2);
      }],
    ],
  };
}

/** A blade as long as a man: flat all the way round, then down. */
function vanguard(): Show {
  const [across, down] = hits('vanguard');
  return {
    end: 1.6,
    cues: [
      ...heels(0.24, 0.58),
      [across, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 12, 4.4)],
      [down, (c) => {
        const from = c.own(0, 0, 1);
        c.v.crack(from.x, from.z, c.yaw, 5.5, 2.6, c.tint, FAINT, false, 0.18);
        c.v.effects.spawnDebris(c.own(0, 0, 2.4).x, c.own(0, 0, 2.4).z, 10, 6, 0.09);
        c.puff(c.own(0, 0, 2.4), 8, 3);
      }],
    ],
    draw(c) {
      c.sweep(STEEL, c.own(0, 1), across, 0.3, 2.7, -1);
      c.cut(STEEL, c.own(0, 1.4, 2.2), down, 0.26, 3.6, { yaw: c.line, roll: 1.25, wide: 3 });
    },
  };
}

/** Four thin cuts, each from another side, and hardly a mark on the ground. */
function shinobi(): Show {
  const beats = hits('shinobi');
  const rolls = [0.1, -0.7, 0.6, -1.1];
  return {
    end: 1.4,
    cues: [...heels(0.28, 0.54), ...beats.slice(1).map((at): Show['cues'][0] => [at, (c) => c.puff(c.own(), 3, 1.8)])],
    draw(c) {
      beats.forEach((at, i) => c.cut(STEEL, c.mark(0, 1.2 + (i % 2) * 0.15), at, 0.18, i === 3 ? 3.2 : 2.4, { face: true, roll: rolls[i], wide: i === 3 ? 2 : 1.4 }));
    },
  };
}

/** The whole sword from overhead, then its point. */
function valiant(): Show {
  const [down, thrust] = hits('valiant');
  return {
    end: 1.55,
    cues: [
      ...heels(0.24, 0.6),
      [down, (c) => c.slam(c.own(0, 0, 1.8), 1.6)],
      [thrust, (c) => {
        c.puff(c.own(0, 0, 0.5), 7, 2.8);
        c.puff(c.own(0, 0, 3), 6, 2.4);
      }],
    ],
    draw(c) {
      c.cut(STEEL, c.own(0, 1.4, 1.8), down, 0.26, 3.4, { yaw: c.line, roll: 1.35, wide: 3 });
      c.cut(STEEL, c.own(0, 1.2, 2.4), thrust, 0.28, 5, { yaw: c.line, wide: 1.8 });
    },
  };
}

/** Three long rounds of the glaive that run into each other. */
function kensai(): Show {
  const beats = hits('kensai');
  const [right, left, last] = beats;
  return {
    end: 1.55,
    cues: [
      ...heels(0.22, 0.46),
      [right, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 8, 3.6)],
      [left, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 8, 3.6)],
      [last, (c) => c.slam(c.own(0, 0, 2), 1.4)],
    ],
    draw(c) {
      c.sweep(STEEL, c.own(0, 1.15), right, 0.26, 2.4, -1, 0.15);
      c.sweep(STEEL, c.own(0, 1.2), left, 0.26, 2.4, 1, 0.3);
      c.sweep(STEEL, c.own(0, 1.2), last, 0.32, 2.7, -1, 0.85);
    },
  };
}

/** Two chops straight down; the second one splits the stone. */
function executioner(): Show {
  const [first, second] = hits('executioner');
  return {
    end: 1.6,
    cues: [
      ...heels(0.22, 0.54),
      [first, (c) => c.puff(c.mark(), 9, 2.8)],
      [second, (c) => c.slam(c.mark(), 2.3)],
    ],
    draw(c) {
      c.cut(STEEL, c.mark(0, 1.4, -0.1), first, 0.2, 2.6, { yaw: c.line, roll: 1.35, wide: 2.4 });
      c.cut(STEEL, c.mark(0, 1.5, -0.1), second, 0.3, 3.8, { yaw: c.line, roll: 1.35, wide: 3.6 });
    },
  };
}

/** Wood on bone: no edge anywhere, only the round of the staff and the dust it lifts. */
function monk(): Show {
  const beats = hits('monk');
  const last = beats[3];
  return {
    end: 1.6,
    cues: [
      ...heels(0.2, 0.46),
      ...beats.slice(0, 3).map((at): Show['cues'][0] => [at, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 6, 3)]),
      [last, (c) => c.slam(c.mark(), 1.4)],
    ],
    draw(c) {
      beats.slice(0, 3).forEach((at, i) => c.sweep(AIR, c.own(0, i === 2 ? 0.6 : 1.2), at, 0.18, 1.9, i % 2 ? 1 : -1));
    },
  };
}

/** A leap that ends in the ground, and the blade torn out to the side. */
function dragoon(): Show {
  const [land, tear] = hits('dragoon');
  return {
    end: 1.5,
    cues: [
      [0.31, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 10, 3.6)],
      [land, (c) => c.slam(c.mark(), 2)],
      [tear, (c) => c.v.effects.spawnDebris(c.mark().x, c.mark().z, 6, 5, 0.07)],
    ],
    draw(c) {
      c.cut(STEEL, c.mark(0, 1.5, -0.5), land, 0.24, 4, { yaw: c.line, roll: -0.7, wide: 2.4 });
      c.sweep(STEEL, c.own(0, 1.1), tear, 0.28, 2.3, -1);
    },
  };
}

/** Two stabs from above, each off the ground and back on it. */
function valkyrie(): Show {
  const [first, second] = hits('valkyrie');
  return {
    end: 1.5,
    cues: [
      ...heels(0.18, 0.3),
      [0.33, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 7, 3)],
      [first + 0.03, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 8, 3.4)],
      [second, (c) => c.slam(c.mark(), 1.4)],
    ],
    draw(c) {
      c.cut(STEEL, c.mark(0, 1.5, -0.5), first, 0.22, 3.4, { yaw: c.line, roll: -0.32, wide: 1.6 });
      c.cut(STEEL, c.mark(0, 1.4, -0.3), second, 0.26, 3.2, { yaw: c.line, roll: -0.95, wide: 2 });
    },
  };
}

/** Fists: each one lands with a knock and nothing else. */
function asura(): Show {
  const beats = hits('asura');
  const last = beats[4];
  return {
    end: 1.4,
    cues: [
      ...heels(0.22, 0.46),
      ...beats.slice(0, 4).map((at): Show['cues'][0] => [at, (c) => c.puff(c.own(0, 0, 0.3), 2, 1.5)]),
      [last, (c) => c.v.effects.spawnDustRing(c.mark().x, c.mark().z, 12, 4.4)],
    ],
  };
}

/** Two wide mowing strokes, low, that sweep the dust along with them. */
function reaper(): Show {
  const [out, home] = hits('reaper');
  const swept = (c: Cast, dir: number) => {
    for (const a of [-1, 0, 1]) c.puff(c.own(dir * a * 1.5, 0, 1.9 - Math.abs(a) * 0.7), 4, 2.4);
  };
  return {
    end: 1.5,
    cues: [
      ...heels(0.22, 0.52),
      [out, (c) => swept(c, 1)],
      [home, (c) => swept(c, -1)],
    ],
    draw(c) {
      c.sweep(STEEL, c.own(0, 0.95), out, 0.34, 2.6, -1, -0.1);
      c.sweep(STEEL, c.own(0, 1.05), home, 0.36, 2.6, 1, 0.12);
    },
  };
}

/** Both axes side by side, straight down, then torn apart from the middle. */
function berserker(): Show {
  const [chop, rip] = hits('berserker');
  return {
    end: 1.5,
    cues: [
      ...heels(0.26, 0.6),
      [chop, (c) => {
        const from = c.own(0, 0, 0.8);
        c.slam(c.own(0, 0, 1.4), 1.7);
        c.v.crack(from.x, from.z, c.yaw, 4.5, 2.4, c.tint, FAINT, false, 0.16);
      }],
      [rip, (c) => c.v.effects.spawnDebris(c.own(0, 0, 1.4).x, c.own(0, 0, 1.4).z, 8, 6, 0.08)],
    ],
    draw(c) {
      for (const side of [-0.3, 0.3]) c.cut(STEEL, c.own(side, 1.3, 1.4), chop, 0.24, 2.8, { yaw: c.line, roll: 1.35, wide: 2.4 });
      for (const roll of [-0.6, 0.6]) c.cut(STEEL, c.own(0, 1.2, 1.4), rip, 0.26, 3.6, { face: true, roll, wide: 2.4 });
    },
  };
}

/** The hooked blade from side to side, then over the top. */
function anubis(): Show {
  const beats = hits('anubis');
  const last = beats[3];
  return {
    end: 1.6,
    cues: [
      ...heels(0.2, 0.46),
      ...beats.slice(0, 3).map((at): Show['cues'][0] => [at, (c) => c.puff(c.own(0, 0, 0.4), 4, 2)]),
      [last, (c) => c.slam(c.mark(), 1.5)],
    ],
    draw(c) {
      beats.slice(0, 3).forEach((at, i) => c.sweep(STEEL, c.own(0, 1.3 - i * 0.15), at, 0.2, 1.7, i % 2 ? 1 : -1, i % 2 ? -0.3 : 0.3));
      c.cut(STEEL, c.mark(0, 1.3, -0.1), last, 0.26, 3, { yaw: c.line, roll: 1.3, wide: 2.4 });
    },
  };
}

/** Mariner: two thrusts and a third with the whole body behind it. */
function poseidon(): Show {
  const beats = hits('poseidon');
  const last = beats[2];
  return {
    end: 1.5,
    cues: [
      ...heels(0.2, 0.52),
      ...beats.slice(0, 2).map((at): Show['cues'][0] => [at, (c) => c.puff(c.own(0, 0, 0.4), 4, 2)]),
      [last, (c) => c.v.effects.spawnDustRing(c.own(0, 0, 0.5).x, c.own(0, 0, 0.5).z, 12, 4.4)],
    ],
  };
}

/** Smith: the sword comes down through them and is torn out of the ground again. */
function surtr(): Show {
  const [slam, rip] = hits('surtr');
  return {
    end: 1.5,
    cues: [
      ...heels(0.24, 0.6),
      [slam, (c) => c.slam(c.own(0, 0, 1.6), 1.6)],
      [rip, (c) => {
        const at = c.own(0, 0, 1.4);
        c.v.effects.spawnDebris(at.x, at.z, 8, 6, 0.08);
        c.puff(at, 6, 2.6);
      }],
    ],
  };
}

/** Drummer: the clubs by turns, then both at once. */
function raijin(): Show {
  const beats = hits('raijin');
  const last = beats[4];
  return {
    end: 1.5,
    cues: [
      ...heels(0.2, 0.46),
      ...beats.slice(0, 4).map((at): Show['cues'][0] => [at, (c) => c.puff(c.own(0, 0, 0.4), 3, 1.8)]),
      [last, (c) => c.slam(c.mark(), 1.5)],
    ],
  };
}

/** Dancer: one fan and then the other, and both crossed on the way down. */
function fujin(): Show {
  const [right, left, , last] = hits('fujin');
  return {
    end: 1.5,
    cues: [
      ...heels(0.16, 0.42),
      ...[right, left].map((at): Show['cues'][0] => [at, (c) => c.puff(c.own(0, 0, 0.4), 4, 2)]),
      [last, (c) => c.v.effects.spawnDustRing(c.own().x, c.own().z, 11, 4)],
    ],
  };
}

/** Ocelotl: low, high, and out of the air. */
function jaguar(): Show {
  const [low, high, last] = hits('jaguar');
  return {
    end: 1.6,
    cues: [
      [0.32, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 9, 3.6)],
      [low, (c) => c.v.effects.spawnDust(c.mark().x, c.mark().z, 8, 3)],
      [last, (c) => c.slam(c.mark(), 2, FAINT)],
    ],
    draw(c) {
      c.cut(AIR, c.mark(0, 0.45), low, 0.22, 3.8, { face: true, roll: 0.08, wide: 3 });
      c.cut(AIR, c.mark(0, 1.2), high, 0.22, 4, { face: true, roll: 0.95, wide: 3 });
      c.cut(AIR, c.mark(0, 1.2), last, 0.26, 4.6, { face: true, roll: -1.4, wide: 4 });
    },
  };
}

/** Impi: the stamp is the signal, every stab a line through the rival. */
function impi(): Show {
  const beats = hits('impi');
  const last = beats[3];
  return {
    end: 1.6,
    cues: [
      [0.23, (c) => {
        const at = c.own(0.2);
        c.v.effects.spawnDustRing(at.x, at.z, 14, 4.8);
        c.v.crack(at.x, at.z, c.yaw, 1.6, 0, c.tint, FAINT, true, 0.12);
      }],
      ...beats.slice(0, 3).map((at, i): Show['cues'][0] => [at, (c) => {
        const p = c.mark(i - 1);
        c.v.effects.spawnDust(p.x, p.z, 4, 2.2);
      }]),
      [last, (c) => c.slam(c.mark(), 1.8, FAINT)],
    ],
    draw(c) {
      const toRival = c.yaw - Math.PI / 2;
      beats.slice(0, 3).forEach((at, i) => c.cut(AIR, c.mark((i - 1) * 0.25, 1 + i * 0.15), at, 0.18, 3.4, { yaw: toRival + (1 - i) * 0.14, wide: 2 }));
      c.cut(AIR, c.mark(0, 1.1), last, 0.28, 5.4, { yaw: toRival, wide: 4 });
    },
  };
}

/** Crusader: three blows, each heavier than the last. */
function crusader(): Show {
  const [ram, lift, last] = hits('crusader');
  return {
    end: 1.6,
    cues: [
      [ram, (c) => c.v.effects.spawnDustRing(c.mark().x, c.mark().z, 10, 4)],
      [lift, (c) => c.v.effects.spawnDust(c.mark().x, c.mark().z, 8, 3)],
      [last, (c) => c.slam(c.mark(), 2.4, FAINT)],
    ],
    draw(c) {
      c.cut(AIR, c.mark(0, 1.3), lift, 0.22, 3.4, { face: true, roll: 0.7, wide: 4 });
      c.cut(AIR, c.mark(0, 1.2), last, 0.24, 4, { face: true, roll: 1.5, wide: 5 });
    },
  };
}

/** Ryukyu: four small doors and a large one. */
function ryukyu(): Show {
  const beats = hits('ryukyu');
  const last = beats[4];
  return {
    end: 1.6,
    cues: [
      [0.14, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 8, 3)],
      [beats[3], (c) => c.v.effects.spawnDust(c.mark().x, c.mark().z, 7, 2.8)],
      [last, (c) => c.slam(c.mark(), 1.5, FAINT)],
    ],
    draw(c) {
      const toRival = c.yaw - Math.PI / 2;
      beats.slice(0, 3).forEach((at, i) => c.cut(AIR, c.mark(i % 2 ? 0.12 : -0.12, 1.35 - i * 0.12), at, 0.14, 2.6, { yaw: toRival, wide: 1.6 }));
      for (const side of [-0.12, 0.12]) c.cut(AIR, c.mark(side, 1.15), last, 0.26, 4.4, { yaw: toRival, wide: 2.4 });
    },
  };
}

/** The ribbon itself is the show: a breath of air with every turn of it, and dust where it comes down. */
function kalari(): Show {
  const blows = hits('kalari');
  const last = blows[blows.length - 1];
  return {
    end: 1.9,
    cues: [
      ...heels(0.22, 0.46),
      ...blows.slice(0, -1).map((at): Show['cues'][number] => [at, (c) => c.puff(c.mark(0, 0, -0.4), 3, 1.6)]),
      [last, (c) => c.slam(c.mark(), 0.7)],
    ],
    draw: (c) => {
      blows.slice(0, -1).forEach((at, i) => c.sweep(AIR, c.own(0, 1 + (i % 2) * 0.25, 0.3), at, 0.2, 2.2, i % 2 ? 1 : -1, i % 2 ? 0.25 : -0.2));
      c.cut(STEEL, c.mark(0, 1.1, -0.2), last, 0.3, 3.4, { yaw: c.line, roll: -1.1, wide: 2 });
    },
  };
}

/** Rajput: a point, a wheel, a cross, and two points together. */
function rajput(): Show {
  const [point, wheel, cross, last] = hits('rajput');
  return {
    end: 1.6,
    cues: [
      [0.28, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 9, 3.8)],
      [wheel, (c) => c.v.effects.spawnDustRing(c.own().x, c.own().z, 8, 3)],
      [last, (c) => c.slam(c.mark(), 1.8, FAINT)],
    ],
    draw(c) {
      const toRival = c.yaw - Math.PI / 2;
      c.cut(AIR, c.mark(0, 1.2), point, 0.18, 3.6, { yaw: toRival, wide: 2 });
      c.cut(AIR, c.mark(0, 1.15), wheel, 0.2, 3.6, { face: true, roll: 0.1, wide: 3 });
      for (const roll of [-0.8, 0.8]) c.cut(AIR, c.mark(0, 1.2), cross, 0.22, 3.6, { face: true, roll, wide: 3 });
      for (const side of [-0.1, 0.1]) c.cut(AIR, c.mark(side, 1.15), last, 0.28, 5.4, { yaw: toRival, wide: 3 });
    },
  };
}

/** Quarryman: the hammer over the top, from the side, and over the top again until the ground gives. */
function gaia(): Show {
  const [slam, side, last] = hits('gaia');
  return {
    end: 1.6,
    cues: [
      ...heels(0.24, 0.56),
      [slam, (c) => c.slam(c.own(0, 0, 1.5), 1.5)],
      [side, (c) => c.puff(c.own(0, 0, 0.5), 5, 2.4)],
      [last, (c) => c.slam(c.own(0, 0, 1.5), 2.2)],
    ],
  };
}

/** What a blow of a flurry looks like: a line across the body, a line through it, or only the jolt. */
type Stroke = { h: number } & ({ roll: number } | { through: true } | { blow: true });

/** A run of plain blows on one spot, the last one heavier than the rest. */
function flurry(cls: FighterClass, strokes: Stroke[], slam: number): Show {
  const beats = hits(cls);
  const last = beats[beats.length - 1];
  return {
    end: 1.6,
    cues: [
      [0.3, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 9, 4)],
      ...beats.slice(0, -1).map((at, i): Show['cues'][0] => [at, (c) => {
        const p = c.mark(i % 2 ? -0.3 : 0.3);
        c.v.effects.spawnDust(p.x, p.z, 4, 2.2);
      }]),
      [last, (c) => c.slam(c.mark(), slam, FAINT)],
    ],
    draw(c) {
      strokes.forEach((s, i) => {
        const at = beats[i];
        const big = at === last;
        const p = c.mark(0, s.h);
        if ('roll' in s) c.cut(AIR, p, at, big ? 0.28 : 0.2, big ? 4.4 : 3, { face: true, roll: s.roll, wide: big ? 3.4 : 2.6 });
        else if ('through' in s) c.cut(AIR, p, at, big ? 0.3 : 0.16, big ? 5 : 2.6, { yaw: c.yaw - Math.PI / 2, wide: big ? 3 : 1.6 });
      });
    },
  };
}

const HERO_SHOWS: Record<Exclude<FighterClass, God | Newcomer>, Show> = {
  ronin: ronin(),
  warden: warden(),
  breaker: breaker(),
  vanguard: vanguard(),
  shinobi: shinobi(),
  valiant: valiant(),
  kensai: kensai(),
  executioner: executioner(),
  monk: monk(),
  dragoon: dragoon(),
  valkyrie: valkyrie(),
  asura: asura(),
  reaper: reaper(),
  berserker: berserker(),
  anubis: anubis(),
};

/** His fists bring the fire themselves; the floor only answers. */
function blaze(): Show {
  const beats = hits('blaze');
  const last = beats[beats.length - 1];
  return {
    end: 1.75,
    cues: [
      [0.18, (c) => {
        const p = c.own(0, 1.32, 0.42);
        c.v.effects.spawnBurst(p.x, p.y, p.z, 8, 0xffa04a, 4, -8, 0.24, 0.8);
      }],
      [0.3, (c) => c.v.effects.spawnDustRing(c.f.x, c.f.z, 10, 4)],
      [last, (c) => {
        const at = c.mark();
        c.v.effects.spawnDustRing(at.x, at.z, 14, 5.5);
        c.v.effects.spawnBurst(at.x, 0.6, at.z, 14, 0xff8a2a, 5, -9, 0.5, 0.9);
      }],
    ],
    draw() {},
  };
}

export const ULTIMATE_SHOWS: Record<FighterClass, Show> = {
  ...HERO_SHOWS,
  poseidon: poseidon(),
  surtr: surtr(),
  raijin: raijin(),
  fujin: fujin(),
  gaia: gaia(),
  blaze: blaze(),
  krabi: flurry('krabi', [{ h: 1.3, roll: -0.9 }, { h: 1.3, roll: 0.9 }, { h: 1.1, roll: -0.2 }, { h: 1.1, roll: 0.2 }, { h: 1.2, roll: 0.8 }], 1.7),
  nakmuay: flurry('nakmuay', [{ h: 1.5, blow: true }, { h: 1.6, blow: true }, { h: 1.1, blow: true }, { h: 0.5, blow: true }, { h: 1.6, roll: -0.35 }], 1.6),
  fencer: flurry('fencer', [{ h: 1.6, through: true }, { h: 1.1, through: true }, { h: 1.5, through: true }, { h: 1.3, through: true }, { h: 1.25, through: true }], 1.4),
  corsair: flurry('corsair', [{ h: 1.2, roll: -0.4 }, { h: 1.6, blow: true }, { h: 1, blow: true }, { h: 1.2, roll: 1.3 }], 1.9),
  gladiator: flurry('gladiator', [{ h: 1.2, blow: true }, { h: 1.2, through: true }, { h: 0.5, roll: 0.1 }, { h: 1.1, through: true }], 2),
  jaguar: jaguar(),
  impi: impi(),
  crusader: crusader(),
  ryukyu: ryukyu(),
  rajput: rajput(),
  kalari: kalari(),
};
