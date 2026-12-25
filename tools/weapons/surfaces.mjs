// What the strips look like. Every function returns paint(u, x, y): u 0..1 repeats along the weapon, x and y in metres.
import { cells, clamp, dents as dentsAt, fbm, mix, noise, photo, sm } from './lib.mjs';

const tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/**
 * Ground and polished steel. y is the distance from the edge.
 * edge: width of the bright honed strip; age 0..1: grey stains; across: polishing lines run across the blade.
 */
export const steel = ({ len = 1, base = [153, 147, 139], edge = 0.004, age = 0.35, across = false, streak = 1, rough = 0.36, seed = 1 } = {}) => (u, x, y) => {
  const line = across ? noise(u, Math.round(len * 1300), y, 25, seed) : noise(u, Math.round(len * 14), y, 2600, seed);
  const fine = across ? noise(u, Math.round(len * 500), y, 12, seed + 1) : noise(u, Math.round(len * 6), y, 900, seed + 1);
  const cloud = fbm(u, Math.round(len * 9), y, 26, 4, seed + 2);
  const stain = sm(-0.05, 0.55, fbm(u, Math.round(len * 22), y, 48, 6, seed + 3) + (age - 0.5) * 0.4) * age;
  const spot = sm(0.34, 0.6, fbm(u, Math.round(len * 130), y, 190, 4, seed + 4)) * age;
  const scratch = sm(0.93, 1, noise(u + y * 1.7, Math.round(len * 420), y, 45, seed + 5));
  let c = tint(base, 1 + (line * 0.045 + fine * 0.03) * streak + cloud * 0.16);
  c = blend(c, [84, 80, 76], stain * 0.6);
  c = blend(c, [62, 50, 42], spot * 0.45);
  c = blend(c, [196, 197, 198], scratch * 0.35);
  let r = rough + cloud * 0.12 + line * 0.05 + stain * 0.2 + spot * 0.2;
  let h = line * 4e-6 * streak - spot * 5e-5;
  if (edge) {
    const w = edge * (1 + 0.16 * noise(u, Math.round(len * 45), 0, 1, seed + 6));
    const t = 1 - sm(w * 0.86, w, y);
    const hone = 0.5 * noise(u + (y * 0.6) / len, Math.round(len * 900), y, 160, seed + 7) + 0.5 * fbm(u, Math.round(len * 40), y, 60, 3, seed + 9);
    c = blend(c, tint([182, 175, 166], 1 + hone * 0.08), t * 0.7);
    r = mix(r, 0.27 + hone * 0.05, t * 0.85);
    const nick = sm(0.62, 0.8, noise(u, Math.round(len * 160), 0, 1, seed + 8)) * (1 - sm(0, edge * 0.45, y));
    c = blend(c, [110, 108, 106], nick * 0.2);
    h -= nick * 2e-4;
  }
  return { c, h, r: clamp(r, 0.2, 0.9), m: 1 - spot * 0.35 };
};

/** Black forge scale with hammer dents; bright where it is ground (first `edge` metres) and rubbed. */
export const forged = ({ len = 1, base = [84, 80, 76], edge = 0, dent = 55, deep = 3.2e-4, rust = 0.25, rough = 0.56, seed = 20 } = {}) => {
  const bright = steel({ len, edge: edge * 0.35, age: 0.2, across: true, seed: seed + 40 });
  return (u, x, y) => {
    const pit = dentsAt(u, Math.round(len * dent), y, dent, seed), rub = sm(0.0, 0.5, fbm(u, Math.round(len * 14), y, 26, 5, seed + 6)) * (1 - pit * 0.7);
    const cloud = fbm(u, Math.round(len * 20), y, 34, 5, seed + 1), grit = noise(u, Math.round(len * 700), y, 700, seed + 2);
    const red = sm(0.12, 0.4, fbm(u, Math.round(len * 34), y, 50, 5, seed + 3)) * rust;
    let c = tint(base, 1 + cloud * 0.35 + grit * 0.08 + rub * 0.75 - pit * 0.18);
    c = blend(c, [98, 62, 40], red * 0.75);
    let r = rough + cloud * 0.18 - rub * 0.16 + red * 0.25 + grit * 0.04, m = 1 - red * 0.7, h = -pit * deep * 4 + grit * 1.2e-5;
    if (edge) {
      const t = 1 - sm(edge * 0.9, edge, y + edge * 0.12 * noise(u, Math.round(len * 26), 0, 1, seed + 4));
      const s = bright(u, x, y);
      c = blend(c, s.c, t); r = mix(r, s.r, t); m = mix(m, s.m, t); h = mix(h, s.h, t);
    }
    return { c, h, r: clamp(r, 0.2, 0.95), m };
  };
};

/** Brass or bronze with a brown skin in the low places. y may carry engraved lines through `cut(x, y)` 0..1. */
export const brass = ({ len = 1, base = [158, 122, 66], age = 0.5, rough = 0.36, cut = null, dents = 0, seed = 60 } = {}) => (u, x, y) => {
  const cloud = fbm(u, Math.round(len * 16), y, 40, 4, seed), line = noise(u, Math.round(len * 20), y, 1500, seed + 1);
  const skin = sm(-0.05, 0.4, fbm(u, Math.round(len * 40), y, 70, 5, seed + 2) + (age - 0.5) * 0.6) * age;
  const g = cut ? cut(x, y) : 0;
  let c = tint(base, 1 + cloud * 0.22 + line * 0.05);
  c = blend(c, [82, 60, 36], clamp(skin * 0.7 + g * 0.75));
  const h = -g * 2.5e-4 - (dents ? dentsAt(u, Math.round(len * dents), y, dents, seed + 3) * 2e-4 : 0);
  return { c, h, r: clamp(rough + cloud * 0.12 + skin * 0.25 + g * 0.2, 0.2, 0.9), m: 1 - skin * 0.25 };
};

/** Oiled wood from a photo whose grain runs along x (turn = grain runs along y). grips: [from, to] stretches darkened by hands. */
export const wood = ({ len = 1, name = 'ash_veneer', turn = false, size = 0.3, across = 0.12, base = [138, 100, 64], grips = [], rough = 0.56, deep = 1.6e-4, wear = 0.4, off = 0, seed = 90 } = {}) => {
  const n = Math.max(1, Math.round(len / size));
  return (u, x, y) => {
    const a = u * n, b = y / across, k = turn ? photo(name, b, a) : photo(name, a, b);
    const light = (k[0] + k[1] + k[2]) / 3, cloud = fbm(u, Math.round(len * 6), y, 22, 4, seed);
    const pore = noise(u, Math.round(len * 40), y, 2200, seed + 1);
    let c = [0, 1, 2].map((i) => base[i] * mix(light, k[i], 0.6) ** 1.5 * (1 + cloud * 0.28 + pore * 0.07));
    let r = rough + (1 - light) * 0.4 + cloud * 0.14;
    const dirt = sm(0.12, 0.42, fbm(u, Math.round(len * 18), y, 40, 5, seed + 2)) * wear;
    c = blend(c, tint(base, 0.32), dirt * 0.6);
    let held = 0;
    for (const [p, q] of grips) held = Math.max(held, sm(p - 0.05, p + 0.03, x - off) * (1 - sm(q - 0.03, q + 0.05, x - off)));
    c = blend(c, tint(c, 0.62), held * 0.8);
    r = mix(r, 0.42, held * 0.6);
    const chip = sm(0.7, 0.85, noise(u, Math.round(len * 150), y, 90, seed + 3)) * wear;
    return { c: blend(c, tint(base, 1.35), chip * 0.3), h: (light - 1) * deep * 2 + pore * 2e-5 - chip * 1e-4, r: clamp(r, 0.3, 0.95), m: 0 };
  };
};

const hide = (u, len, x, y, seed) => {
  const [d1, d2] = cells(u, Math.round(len * 420), y, 420, seed), crack = 1 - sm(0, 0.22, d2 - d1);
  return { grain: crack, cloud: fbm(u, Math.round(len * 22), y, 45, 5, seed + 1) };
};
/** Leather strap wound around a grip: one turn per `pitch`, `tall` = strip height so the winding meets itself. */
export const strap = ({ len = 1, pitch = 0.022, tall = 0.1, base = [74, 46, 30], rough = 0.62, turns = 1, seed = 120 } = {}) => {
  const n = Math.round(len / pitch);
  return (u, x, y) => {
    const q = u * n + (y / tall) * turns, p = q - Math.floor(q), g = hide(u, len, x, y, seed);
    const lap = sm(0, 0.07, p) * (1 - 0.35 * p), seam = 1 - sm(0, 0.09, Math.min(p, 1 - p));
    const rub = sm(0.05, 0.3, p) * (1 - sm(0.3, 0.75, p));
    const c = tint(base, (1 + g.cloud * 0.5 + rub * 0.3) * (1 - seam * 0.6) * (1 - g.grain * 0.09));
    return { c, h: lap * 1.1e-3 - g.grain * 5e-5, r: clamp(rough + g.cloud * 0.2 - rub * 0.12 + seam * 0.2), m: 0 };
  };
};
/** Plain leather, with an optional line of stitches at y = stitch. */
export const leather = ({ len = 1, base = [74, 46, 30], rough = 0.62, stitch = 0, seed = 140 } = {}) => (u, x, y) => {
  const g = hide(u, len, x, y, seed);
  let c = tint(base, (1 + g.cloud * 0.5) * (1 - g.grain * 0.1)), h = -g.grain * 6e-5;
  if (stitch) {
    const n = Math.round(len / 0.007), p = u * n - Math.floor(u * n), s = (1 - sm(0.0006, 0.0011, Math.abs(y - stitch))) * sm(0.12, 0.2, p) * (1 - sm(0.8, 0.88, p));
    c = blend(c, [168, 150, 118], s); h += s * 4e-4;
  }
  return { c, h, r: clamp(rough + g.cloud * 0.2), m: 0 };
};

/** Cord or wire wound side by side. twist: lay lines on each cord; metal: wire. */
export const cord = ({ len = 1, pitch = 0.0045, tall = 0.1, base = [120, 98, 66], rough = 0.85, metal = 0, twist = 3, seed = 160 } = {}) => {
  const n = Math.round(len / pitch), strands = Math.round((tall / pitch) * twist * 0.5);
  return (u, x, y) => {
    const q = u * n + y / tall, id = Math.floor(q), p = q - id, round = Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2));
    const l = (y / tall) * strands + p * 1.1, lay = Math.abs(2 * (l - Math.floor(l)) - 1);
    const cloud = fbm(u, Math.round(len * 25), y, 40, 4, seed), fibre = noise(u, Math.round(len * 1800), y, 1500, seed + 1);
    const c = tint(base, (0.35 + 0.75 * round) * (0.72 + 0.34 * sm(0, 0.5, lay)) * (1 + cloud * 0.45 + fibre * (metal ? 0.05 : 0.18)));
    return { c, h: round * pitch * 0.42 + sm(0, 0.5, lay) * pitch * 0.09, r: clamp(rough + cloud * 0.15 - (metal ? round * 0.12 : 0)), m: metal };
  };
};

/** Bone or horn. */
export const bone = ({ len = 1, base = [206, 188, 152], rough = 0.42, seed = 180 } = {}) => (u, x, y) => {
  const cloud = fbm(u, Math.round(len * 14), y, 40, 5, seed), pore = sm(0.45, 0.8, noise(u, Math.round(len * 160), y, 1200, seed + 1)), line = noise(u, Math.round(len * 10), y, 900, seed + 2);
  return { c: blend(tint(base, 1 + cloud * 0.25 + line * 0.05), [112, 84, 54], clamp(pore * 0.4 + sm(0.1, 0.5, cloud) * 0.4)), h: -pore * 4e-5, r: clamp(rough + cloud * 0.15), m: 0 };
};

/** Volcanic glass: near black, shell-shaped break marks. */
export const obsidian = ({ len = 1, seed = 200 } = {}) => (u, x, y) => {
  const [d1, , id] = cells(u, Math.round(len * 26), y, 22, seed), wave = Math.sin(d1 * 40 + id * 9) * sm(0.05, 0.5, d1), cloud = fbm(u, Math.round(len * 30), y, 40, 5, seed + 1);
  const chip = sm(0.2, 0.5, noise(u, Math.round(len * 260), y, 260, seed + 2)) * (1 - sm(0.004, 0.011, y));
  return { c: tint([24, 25, 27], 1 + cloud * 0.7 + chip * 1.2), h: d1 * d1 * 9e-4 + wave * 2.4e-5 - chip * 1.5e-4, r: clamp(0.2 + cloud * 0.16 + chip * 0.2, 0.1, 0.6), m: 0 };
};

/** Woven cloth or paper. */
export const cloth = ({ len = 1, base = [60, 66, 96], weave = 1100, rough = 0.85, mark = null, seed = 220 } = {}) => (u, x, y) => {
  const a = Math.sin(u * Math.round(len * weave) * Math.PI * 2), b = Math.sin(y * weave * Math.PI * 2), cloud = fbm(u, Math.round(len * 12), y, 18, 5, seed);
  let c = tint(base, (1 + cloud * 0.35) * (1 + (a * b) * 0.05));
  if (mark) c = mark(c, u, x, y, cloud);
  return { c, h: (a + b) * 1.5e-5, r: clamp(rough + cloud * 0.1), m: 0 };
};

export { blend, tint };
