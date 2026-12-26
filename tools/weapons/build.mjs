// node tools/weapons/build.mjs [name ...]    writes public/assets/weapons/<name>/<name>.glb
// WEAPON_LIBS = folder whose node_modules has three, sharp and @gltf-transform/core; WEAPON_PHOTOS = where downloaded wood photos are kept.
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Weapon, at, axe, blade, clamp, crowd, curve, lathe, loadPhotos, mix, moved, noise, path3, plate, range, rng, rot, sm, stud, sweep } from './lib.mjs';
import { blend, bone, brass, cloth, cord, forged, leather, obsidian, steel, strap, tint, wood } from './surfaces.mjs';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/assets/weapons');
await loadPhotos(['ash_veneer', 'teak_veneer', 'wood_table_worn', 'rosewood_veneer1', 'oak_veneer_01'], process.env.WEAPON_PHOTOS || path.join(os.tmpdir(), 'strikebound-wood'));

/** Edge and back lines as functions of the height y. */
const byHeight = (y0, y1, f) => (t) => { const y = mix(y0, y1, t); return [y, f(y)]; };
/** Diamond section with a hollow or a ridge: distances from the edge in metres. */
const diamond = (bevel, half, hollow = 0, hollowHalf = half) => (w, t) => {
  const T = half(t), b = Math.min(bevel, w * 0.42), f = Math.min(hollow, w * 0.3);
  const side = f ? [[0, 2e-4], [b, T], [w / 2 - f, T], [w / 2 - f * 0.55, mix(T, hollowHalf(t), 0.75)]] : [[0, 2e-4], [b, T * 0.72], [w / 2, T]];
  const back = side.slice(0, f ? 4 : 2).reverse().map(([d, h]) => [w - d, h]);
  return f ? [...side, [w / 2, hollowHalf(t)], ...back] : [...side, ...back];
};
/** Single edged: bevel, flat, thick back. groove = [from, to, half thickness left] as shares of the width. */
const single = (bevel, half, groove) => (w, t) => {
  const T = half(t), b = Math.min(bevel, w * 0.6);
  const pts = [[0, 2e-4], [b, T * 0.8]];
  if (groove) { const [p, q, k] = groove, h = (d) => mix(T * 0.8, T, (d - b) / (w - b)); const P = Math.max(b * 1.05, w * p), Q = Math.max(P * 1.05, w * q); pts.push([P, h(P)], [mix(P, Q, 0.25), h(P) * k], [mix(P, Q, 0.75), h(Q) * k], [Q, h(Q)]); }
  pts.push([w * 0.94, T], [w, T * 0.72]);
  return pts;
};
const taper = (a, b, k = 1) => (t) => mix(a, b, t ** k);
const ring = (y, r, h, { sx = 1, sz = 1, n = 18, tall = 0.04 } = {}) => lathe([[y - h / 2, r * 0.96], [y - h * 0.32, r * 1.06], [y + h * 0.32, r * 1.06], [y + h / 2, r * 0.96]], { n, sx, sz, tall });
const rivets = (list, r = 0.004, h = 0.0025) => list.flatMap(([y, z, x]) => [stud(y, z, x, r, h), stud(y, z, -x, r, h)]);
/** Shaft with slight waves of a hand-shaved pole. */
const pole = (y0, y1, r0, r1, o = {}) => lathe(range(o.k ?? 26).map((t) => { const y = mix(y0, y1, t); return [y, mix(r0, r1, t) * (1 + 0.018 * Math.sin(y * 23) + 0.012 * Math.sin(y * 41 + 1))]; }), { n: 12, off: -y0, tall: 0.05, sx: 0.96, ...o });

const FORGE = {
  daab() {
    const w = new Weapon('daab');
    const B = w.zone(250, 0.9, 0.036, steel({ len: 0.9, edge: 0.006, age: 0.3, rough: 0.34 }));
    const H = w.zone(230, 0.3, 0.09, cord({ len: 0.3, pitch: 0.0042, tall: 0.09, base: [82, 32, 27], twist: 2 }));
    const G = w.zone(180, 0.3, 0.05, brass({ len: 0.3, age: 0.6 }));
    const L = w.zone(120, 0.3, 0.09, wood({ len: 0.3, name: 'wood_table_worn', base: [70, 44, 28] }));
    const back = curve([[0.07, -0.013], [0.3, -0.0145], [0.55, -0.021], [0.82, -0.041]]);
    const width = curve([[0.07, 0.025], [0.3, 0.026], [0.55, 0.031], [0.7, 0.033], [0.775, 0.026], [0.805, 0.013], [0.82, 0.0006]]);
    w.add(B, blade({ E: byHeight(0.07, 0.82, (y) => back(y) + width(y)), B: byHeight(0.07, 0.82, back), ts: crowd(44, 1.35), sec: single(0.012, taper(0.0036, 0.0014), [0.66, 0.88, 0.72]) }));
    w.add(H, lathe(range(20).map((t) => [mix(-0.185, 0.05, t), curve([[0, 0.0148], [0.35, 0.0128], [0.7, 0.0135], [1, 0.0142]])(t)]), { n: 14, sx: 0.88, tall: 0.09, wrap: true, off: 0.2 }));
    w.add(G, lathe([[0.048, 0.0158], [0.052, 0.0175], [0.056, 0.0165], [0.058, 0.028], [0.0605, 0.0295], [0.063, 0.028], [0.0645, 0.0165], [0.07, 0.0175], [0.078, 0.0155], [0.084, 0.0142]], { n: 20, sx: 0.82, tall: 0.05 }));
    w.add(G, lathe([[-0.222, 0], [-0.219, 0.006], [-0.21, 0.0125], [-0.203, 0.0165], [-0.196, 0.0165], [-0.192, 0.0182], [-0.186, 0.0182], [-0.183, 0.0158]], { n: 16, sx: 0.92, tall: 0.05 }));
    return w;
  },

  // Hilt of the whip sword only; the blade is drawn by the game (src/game/rendering/whipMesh.ts)
  urumi() {
    const w = new Weapon('urumi');
    const H = w.zone(230, 0.3, 0.09, cord({ len: 0.3, pitch: 0.0044, tall: 0.09, base: [120, 44, 62], twist: 2 }));
    const G = w.zone(220, 0.3, 0.05, brass({ len: 0.3, age: 0.4 }));
    const B = w.zone(120, 0.2, 0.05, steel({ len: 0.2, edge: 0, age: 0.3, rough: 0.34 }));
    w.add(H, lathe(range(18).map((t) => [mix(-0.085, 0.05, t), curve([[0, 0.0142], [0.35, 0.0158], [0.7, 0.0148], [1, 0.0136]])(t)]), { n: 14, sx: 0.88, tall: 0.09, wrap: true, off: 0.1 }));
    // Crescent guard, horns towards the blade
    w.add(G, lathe([[0.049, 0.0152], [0.053, 0.0205], [0.06, 0.0205], [0.066, 0.016], [0.078, 0.0135], [0.092, 0.0142], [0.097, 0.0118]], { n: 18, sx: 0.8, tall: 0.05 }));
    for (const s of [1, -1]) w.add(G, sweep(path3([[0, 0.056, 0.012 * s], [0, 0.05, 0.036 * s], [0, 0.056, 0.06 * s], [0, 0.078, 0.074 * s], [0, 0.1, 0.068 * s]]), { k: 22, n: 8, tall: 0.03, size: (t) => [mix(0.0052, 0.0022, t), mix(0.0062, 0.0026, t)] }));
    w.add(B, lathe([[0.095, 0.0112], [0.12, 0.0105], [0.135, 0.0085]], { n: 12, sx: 0.5, tall: 0.05 }));
    // Lotus pommel
    w.add(G, lathe([[-0.128, 0], [-0.126, 0.0045], [-0.118, 0.009], [-0.112, 0.017], [-0.102, 0.0212], [-0.093, 0.0185], [-0.088, 0.0148], [-0.084, 0.0152]], { n: 24, tall: 0.05, facet: (a) => 1 - 0.09 * Math.abs(Math.sin(a * 4)) }));
    return w;
  },

  rapier() {
    const w = new Weapon('rapier', { ao: 0.05 });
    const B = w.zone(170, 1, 0.012, steel({ len: 1, edge: 0.0035, age: 0.25, rough: 0.32 }));
    const G = w.zone(260, 0.3, 0.03, steel({ len: 0.3, edge: 0, base: [118, 118, 120], age: 0.6, rough: 0.4, seed: 7 }));
    const H = w.zone(260, 0.14, 0.075, cord({ len: 0.14, pitch: 0.0026, tall: 0.075, base: [122, 118, 110], rough: 0.42, metal: 1, twist: 4 }));
    const half = curve([[0.05, 0.0105], [0.13, 0.0102], [0.15, 0.0098], [0.6, 0.0075], [0.95, 0.005], [1.02, 0.0032], [1.05, 0.0003]]);
    w.add(B, blade({ E: byHeight(0.05, 1.05, half), B: byHeight(0.05, 1.05, (y) => -half(y)), ts: crowd(30, 1.5), two: true, sec: (W, t) => { const y = 0.05 + t, T = mix(0.0036, 0.0016, t), s = sm(0.13, 0.16, y); return [[0, mix(0.0026, 2e-4, s)], [W * 0.16, mix(0.0032, T * 0.42, s)], [W * 0.5, T], [W * 0.84, mix(0.0032, T * 0.42, s)], [W, mix(0.0026, 2e-4, s)]]; } }));
    w.add(H, lathe(range(14).map((t) => [mix(-0.07, 0.045, t), curve([[0, 0.0098], [0.4, 0.0128], [0.7, 0.0122], [1, 0.0105]])(t)]), { n: 14, sx: 0.85, tall: 0.075, wrap: true, off: 0.08 }));
    w.add(G, ring(0.046, 0.0125, 0.006, { sx: 0.9 }), ring(-0.071, 0.0118, 0.006, { sx: 0.9 }));
    // Pommel, faceted
    w.add(G, lathe([[-0.118, 0], [-0.116, 0.005], [-0.112, 0.0055], [-0.109, 0.0085], [-0.098, 0.0175], [-0.088, 0.0175], [-0.078, 0.0085], [-0.073, 0.008]], { n: 16, tall: 0.03, facet: (a) => 1 - 0.05 * Math.abs(Math.sin(a * 4)) }));
    const rod = (pts, a = 0.0036, k = 26, end = null) => sweep(path3(pts), { k, n: 8, tall: 0.03, size: (t) => { const s = a * (0.82 + 0.3 * Math.sin(Math.PI * t)); return end ? [s * end(t), s * end(t)] : [s, s]; } });
    const knob = (t) => 1 + 0.9 * sm(0.9, 0.96, t) * (1 - 0.8 * sm(0.985, 1, t));
    // Cross: long quillons, the front one also starts the knuckle bow
    w.add(G, plate([[0.049, -0.016], [0.049, 0.016], [0.061, 0.018], [0.061, -0.018]], 0.0095, 0.002));
    w.add(G, rod([[0, 0.055, 0.012], [0, 0.058, 0.05], [0, 0.052, 0.09], [0, 0.06, 0.112]], 0.004, 20, knob), rod([[0, 0.055, -0.012], [0, 0.052, -0.05], [0, 0.058, -0.085], [0, 0.05, -0.11]], 0.004, 20, knob));
    w.add(G, rod([[0, 0.055, 0.028], [0, 0.035, 0.05], [0, -0.01, 0.062], [0, -0.06, 0.05], [0, -0.092, 0.017]], 0.0038));
    for (const s of [1, -1]) {
      w.add(G, rod([[0, 0.057, 0.014], [0.002 * s, 0.075, 0.021], [0.003 * s, 0.092, 0.016], [0.003 * s, 0.098, 0.0105]], 0.0034, 14), rod([[0, 0.057, -0.014], [0.002 * s, 0.075, -0.021], [0.003 * s, 0.092, -0.016], [0.003 * s, 0.098, -0.0105]], 0.0034, 14));
      w.add(G, rod([[0, 0.057, 0.03], [0.026 * s, 0.062, 0.021], [0.036 * s, 0.066, 0], [0.026 * s, 0.062, -0.021], [0, 0.057, -0.03]], 0.0036, 28));
      w.add(G, rod([[0.002 * s, 0.092, 0.0165], [0.02 * s, 0.096, 0.012], [0.027 * s, 0.098, 0], [0.02 * s, 0.096, -0.012], [0.002 * s, 0.092, -0.0165]], 0.003, 24));
    }
    w.add(G, rod([[0.034, 0.066, 0.008], [0.046, 0.045, 0.024], [0.042, 0.01, 0.045], [0.014, -0.03, 0.06]], 0.0032, 22));
    return w;
  },

  cutlass() {
    const w = new Weapon('cutlass');
    const B = w.zone(330, 0.85, 0.05, steel({ len: 0.85, edge: 0.007, age: 0.5, rough: 0.4 }));
    const G = w.zone(340, 0.4, 0.1, brass({ len: 0.4, age: 0.55, dents: 26 }));
    const H = w.zone(260, 0.16, 0.09, strap({ len: 0.16, pitch: 0.012, tall: 0.09, base: [44, 36, 32], rough: 0.55 }));
    const back = curve([[0.055, -0.019], [0.35, -0.021], [0.6, -0.028], [0.76, -0.04], [0.85, -0.056]]);
    const width = curve([[0.055, 0.037], [0.3, 0.039], [0.55, 0.045], [0.7, 0.045], [0.78, 0.036], [0.83, 0.017], [0.85, 0.0006]]);
    w.add(B, blade({ E: byHeight(0.055, 0.85, (y) => back(y) + width(y)), B: byHeight(0.055, 0.85, back), ts: crowd(44, 1.4), sec: single(0.014, taper(0.0042, 0.0016), [0.6, 0.86, 0.6]) }));
    w.add(H, lathe(range(24).map((t) => [mix(-0.075, 0.052, t), curve([[0, 0.0145], [0.35, 0.0168], [0.75, 0.0152], [1, 0.0145]])(t)]), { n: 16, sx: 0.84, tall: 0.09, wrap: true, off: 0.08, bend: ([x, y, z]) => [x, y, z - 0.5 * Math.max(0, -y) ** 1.6] }));
    // Shell: a hammered bowl that hangs over the knuckles
    const cup = (s) => { const g = { p: [], uv: [], i: [] }, nu = 9, nv = 32; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const r = i / nu, a = (j / nv) * Math.PI * 2, front = 0.5 + 0.5 * Math.cos(a); const R = r * mix(0.036, 0.066, front ** 0.8), X = r * 0.052; const y = 0.062 + s * 0.0008 - 0.034 * r ** 2.4 * (0.55 + 0.6 * front); g.p.push([Math.sin(a) * X, y, Math.cos(a) * R + 0.004]); g.uv.push([(j / nv) * 0.4, 0.004 + r * 0.09]); } for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; g.i.push(...(s > 0 ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1])); } return g; };
    const o = cup(1), q = cup(-1), base = o.p.length;
    w.add(G, { p: [...o.p, ...q.p], uv: [...o.uv, ...q.uv], i: [...o.i, ...q.i.map((k) => k + base)] });
    const lip = (t) => { const a = t * Math.PI * 2, f = 0.5 + 0.5 * Math.cos(a); return [Math.sin(a) * 0.052, 0.062 - 0.034 * (0.55 + 0.6 * f), Math.cos(a) * mix(0.036, 0.066, f ** 0.8) + 0.004]; };
    w.add(G, sweep(lip, { k: 40, n: 6, closed: true, size: () => [0.0022, 0.0022], up: [0, 1, 0], tall: 0.02 }));
    w.add(G, sweep(path3([[0, 0.026, 0.07], [0, -0.012, 0.074], [0, -0.052, 0.058], [0, -0.082, 0.026], [0, -0.09, -0.004]]), { k: 26, n: 8, box: true, tall: 0.03, size: (t) => [mix(0.0125, 0.0065, sm(0.1, 0.9, t)), 0.0019] }));
    w.add(G, lathe([[-0.106, 0], [-0.103, 0.005], [-0.099, 0.0062], [-0.096, 0.0125], [-0.088, 0.0175], [-0.078, 0.0175], [-0.073, 0.0155]], { n: 16, sx: 0.88, tall: 0.04, bend: ([x, y, z]) => [x, y, z - 0.5 * Math.max(0, -y) ** 1.6] }), ring(0.052, 0.0158, 0.007, { sx: 0.86 }));
    w.add(G, lathe([[0.0615, 0.021], [0.066, 0.0205], [0.069, 0.017]], { n: 16, sx: 0.5, tall: 0.03 }));
    return w;
  },

  gladius() {
    const w = new Weapon('gladius');
    const B = w.zone(300, 0.62, 0.03, steel({ len: 0.62, edge: 0.0055, age: 0.4, rough: 0.37 }));
    const G = w.zone(80, 0.2, 0.05, brass({ len: 0.2, age: 0.6 }));
    const L = w.zone(260, 0.24, 0.12, wood({ len: 0.24, name: 'rosewood_veneer1', turn: true, size: 0.24, across: 0.3, base: [96, 58, 34], rough: 0.48 }));
    const H = w.zone(200, 0.12, 0.09, bone({ len: 0.12, base: [186, 164, 124] }));
    const half = curve([[0.07, 0.0275], [0.17, 0.0255], [0.3, 0.0235], [0.42, 0.0252], [0.52, 0.0262], [0.58, 0.022], [0.63, 0.0135], [0.665, 0.0048], [0.68, 0.0003]]);
    w.add(B, blade({ E: byHeight(0.07, 0.68, half), B: byHeight(0.07, 0.68, (y) => -half(y)), ts: crowd(40, 1.5), two: true, sec: diamond(0.013, taper(0.0046, 0.0022)) }));
    // Hand guard: hollowed wooden block with a brass plate
    w.add(L, lathe([[0.043, 0.02], [0.046, 0.029], [0.053, 0.0345], [0.061, 0.036], [0.067, 0.0355]], { n: 24, sx: 0.62, tall: 0.12 }));
    w.add(G, lathe([[0.0665, 0.0355], [0.0672, 0.0366], [0.07, 0.0366], [0.0707, 0.0355]], { n: 24, sx: 0.62, tall: 0.05 }), ring(-0.053, 0.0142, 0.004, { sx: 0.9 }));
    const bumps = range(40).map((t) => [mix(-0.05, 0.044, t), 0.0142 + 0.0026 * Math.abs(Math.sin(t * Math.PI * 4)) ** 0.7]);
    w.add(H, lathe(bumps, { n: 14, sx: 0.86, tall: 0.09, off: 0.055, facet: (a) => 1 - 0.035 * Math.abs(Math.sin(a * 3)) }));
    w.add(L, lathe(range(16).map((t) => { const a = Math.PI * t; return [-0.079 - 0.026 * Math.cos(a), 0.0285 * Math.sin(Math.max(0.0001, a)) ** 0.9]; }), { n: 20, tall: 0.12 }));
    w.add(G, lathe([[-0.1115, 0], [-0.1105, 0.004], [-0.107, 0.0062], [-0.1035, 0.0062]], { n: 10, tall: 0.05 }));
    return w;
  },

  macuahuitl() {
    const w = new Weapon('macuahuitl', { height: 1024 });
    const y0 = 0.3, y1 = 1, Z = 0.046, X = 0.0135;
    // Stepped spirals cut into the paddle and rubbed with ochre
    const carve = (x, y) => {
      const s = x - 0.775, inBox = s > 0 && s < 0.5 && y < 0.03;
      if (!inBox) return 0;
      const p = s / 0.0834, k = p - Math.floor(p), b = clamp(y / 0.030);
      const line = (d) => 1 - sm(0.028, 0.05, Math.abs(d));
      return Math.max(line(b - 0.93), line(b - 0.1) * (k < 0.72 ? 1 : 0), b > 0.1 && b < 0.72 ? line(k - 0.72) : 0, k > 0.24 && k < 0.72 ? line(b - 0.72) : 0, b > 0.36 && b < 0.72 ? line(k - 0.24) : 0, k > 0.24 && k < 0.5 ? line(b - 0.38) : 0);
    };
    const plain = wood({ len: 1.34, name: 'teak_veneer', size: 0.45, across: 0.16, base: [112, 72, 42], rough: 0.52, wear: 0.5 });
    const P = w.zone(380, 1.34, 0.1, (u, x, y) => { const s = plain(u, x, y), g = carve(x, Math.abs(y - Z)); return { ...s, c: blend(s.c, [92, 34, 22], g * 0.8), h: s.h - g * 9e-4, r: s.r + g * 0.2 }; });
    const O = w.zone(270, 0.7, 0.05, obsidian({ len: 0.7 }));
    const H = w.zone(200, 0.4, 0.11, strap({ len: 0.4, pitch: 0.016, tall: 0.11, base: [72, 52, 38] }));
    const K = w.zone(90, 0.3, 0.03, cord({ len: 0.3, pitch: 0.004, tall: 0.03, base: [128, 104, 72] }));
    const half = curve([[y0, 0.017], [0.35, 0.024], [0.4, 0.038], [0.44, Z], [0.7, Z * 1.02], [0.965, Z], [0.985, Z * 0.95], [1, Z * 0.8]]);
    w.add(P, blade({ E: byHeight(y0, y1, half), B: byHeight(y0, y1, (y) => -half(y)), ts: range(36), off: 0.32, sec: (W, t) => { const T = mix(0.0165, X, sm(0, 0.18, t)) * (1 - 0.35 * sm(0.97, 1, t)); return [[0, T * 0.42], [W * 0.035, T * 0.78], [W * 0.12, T], [W * 0.5, T * 1.05], [W * 0.88, T], [W * 0.965, T * 0.78], [W, T * 0.42]]; } }));
    for (const [k, uv] of w.parts[0].uv.entries()) uv[1] = w.parts[0].p[k][2] + Z; // The carving is centred, also where the paddle narrows
    w.add(P, lathe([[-0.32, 0.013], [-0.315, 0.019], [-0.3, 0.0225], [-0.285, 0.0215], [-0.272, 0.0165], [-0.262, 0.0165], [0, 0.0172], [0.24, 0.0172], [0.262, 0.0195], [0.285, 0.0205], [0.31, 0.0185]], { n: 14, tall: 0.05, off: 0.32 }));
    w.add(H, lathe(range(24).map((t) => [mix(-0.255, 0.235, t), 0.0186]), { n: 14, sx: 0.96, tall: 0.11, wrap: true, off: 0.26 }));
    w.add(K, ...[-0.257, 0.238, 0.246].map((y) => ring(y, 0.0185, 0.008, { tall: 0.03 })));
    const R = rng(4), glass = (c, s) => {
      const L = 0.029 + R() * 0.0035, out = 0.027 + R() * 0.006, lean = (R() - 0.5) * 0.004;
      // Prismatic flake: chipped edge, ridge down the middle
      const pts = [[c - L, 0], [c - L * 0.96, out * 0.75], [c - L * 0.55, out * (0.93 + R() * 0.12)], [c + lean, out * (0.95 + R() * 0.1)], [c + L * 0.5, out * (0.92 + R() * 0.1)], [c + L * 0.94, out * 0.78], [c + L, 0]];
      const e = (t) => { const k = Math.min(5.999, t * 6), i = k | 0; return [mix(pts[i][0], pts[i + 1][0], k - i), s * (half(c) - 0.004 + mix(pts[i][1], pts[i + 1][1], k - i))]; };
      return { ...blade({ E: e, B: (t) => [mix(c - L, c + L, t), s * (half(c) - 0.007)], ts: range(12), sec: (W, t) => [[0, 1.5e-4], [Math.min(0.006, W * 0.35), 0.0018 + 0.0007 * noise(t * 0.999, 9, c, 50, 3)], [W * 0.7, 0.0036], [W, 0.004]], off: R() }) };
    };
    for (const s of [1, -1]) for (let k = 0; k < 9; k++) w.add(O, glass(0.452 + k * 0.0635, s));
    // Resin that beds the glass
    w.add(P, ...[1, -1].map((s) => sweep((t) => [0, mix(0.422, 0.99, t), s * (half(mix(0.422, 0.99, t)) - 0.001)], { k: 30, n: 6, tall: 0.004, off: 0.2, size: (t) => [0.0072 * (1 + 0.12 * Math.sin(t * 90)), 0.0028] })));
    return w;
  },

  iklwa() {
    const w = new Weapon('iklwa');
    const B = w.zone(320, 0.4, 0.036, steel({ len: 0.4, edge: 0.006, base: [116, 115, 114], age: 0.75, rough: 0.46 }));
    const L = w.zone(260, 1.4, 0.05, wood({ len: 1.4, name: 'wood_table_worn', size: 0.35, across: 0.1, base: [108, 66, 38], grips: [[-0.09, 0.09], [-0.42, -0.2]], off: 0.45, wear: 0.5 }));
    const H = w.zone(240, 0.24, 0.08, cord({ len: 0.24, pitch: 0.0055, tall: 0.08, base: [94, 66, 42], rough: 0.75, twist: 1 }));
    const half = curve([[0.9, 0.0075], [0.925, 0.016], [0.96, 0.0285], [1.02, 0.0335], [1.1, 0.031], [1.18, 0.021], [1.23, 0.0095], [1.25, 0.0004]]);
    w.add(B, blade({ E: byHeight(0.9, 1.25, half), B: byHeight(0.9, 1.25, (y) => -half(y)), ts: crowd(36, 1.25), two: true, off: -0.88, sec: (W, t) => { const T = mix(0.0058, 0.0022, t); return [[0, 2e-4], [Math.min(0.006, W * 0.25), 0.0014], [W * 0.36, T * 0.45], [W * 0.46, T * 0.85], [W * 0.5, T], [W * 0.54, T * 0.85], [W * 0.64, T * 0.45], [W - Math.min(0.006, W * 0.25), 0.0014], [W, 2e-4]]; } }));
    w.add(B, lathe([[0.85, 0.0075], [0.9, 0.0072], [0.915, 0.006], [0.94, 0.0035]], { n: 10, tall: 0.036, off: -0.84 }));
    w.add(L, lathe([[-0.45, 0.011], [-0.447, 0.0165], [-0.438, 0.0205], [-0.425, 0.021], [-0.41, 0.0175], [-0.395, 0.0142], ...range(22).map((t) => { const y = mix(-0.37, 0.865, t); return [y, mix(0.0138, 0.0132, t) * (1 + 0.02 * Math.sin(y * 21))]; })], { n: 12, tall: 0.05, off: 0.45 }));
    w.add(H, lathe([[0.765, 0.0135], [0.768, 0.0158], ...range(10).map((t) => [mix(0.775, 0.87, t), mix(0.0168, 0.0142, t)]), [0.885, 0.0118], [0.895, 0.0092]], { n: 14, tall: 0.08, wrap: true, off: -0.75 }));
    return w;
  },

  flanged_mace() {
    const w = new Weapon('flanged_mace', { ao: 0.06 });
    const S = w.zone(300, 0.9, 0.07, steel({ len: 0.9, edge: 0.0028, base: [128, 128, 130], age: 0.55, rough: 0.4 }));
    const H = w.zone(250, 0.2, 0.1, strap({ len: 0.2, pitch: 0.018, tall: 0.1, base: [50, 34, 26] }));
    const D = w.zone(150, 0.3, 0.03, steel({ len: 0.3, edge: 0, base: [122, 122, 124], age: 0.7, rough: 0.42, seed: 33 }));
    w.add(H, lathe(range(20).map((t) => [mix(-0.125, 0.062, t), 0.0148 + 0.0012 * Math.sin(Math.PI * t)]), { n: 14, tall: 0.1, wrap: true, off: 0.13 }));
    w.add(D, lathe([[0.06, 0.014], [0.063, 0.027], [0.0665, 0.0305], [0.07, 0.027], [0.074, 0.0165], [0.08, 0.0145]], { n: 20, tall: 0.03 }));
    w.add(D, lathe([[-0.162, 0], [-0.16, 0.007], [-0.153, 0.011], [-0.146, 0.0205], [-0.139, 0.0225], [-0.132, 0.0205], [-0.124, 0.0155]], { n: 18, tall: 0.03 }));
    // Shaft: eight sided, a ring where the head starts, small knob on top
    w.add(S, lathe([[0.075, 0.0115], [0.3, 0.0112], [0.52, 0.0112]], { n: 8, tall: 0.07 }));
    for (const y of [0.3, 0.52, 0.532]) w.add(D, ring(y, 0.0145, 0.009, { tall: 0.03 }));
    w.add(S, lathe([[0.53, 0.0135], [0.555, 0.0165], [0.655, 0.0185], [0.745, 0.0165], [0.757, 0.0195], [0.765, 0.0195], [0.772, 0.012], [0.78, 0.0115], [0.788, 0.0118], [0.796, 0.0075], [0.8, 0]], { n: 16, tall: 0.07 }));
    const edge = (t) => { const p = [[0.55, 0.014], [0.572, 0.027], [0.6, 0.044], [0.632, 0.052], [0.655, 0.0665], [0.678, 0.052], [0.705, 0.046], [0.728, 0.032], [0.747, 0.0145]], k = Math.min(7.9999, t * 8), i = k | 0; return [mix(p[i][0], p[i + 1][0], k - i), mix(p[i][1], p[i + 1][1], k - i)]; };
    for (let k = 0; k < 7; k++) w.add(S, moved(blade({ E: edge, B: (t) => [mix(0.55, 0.747, t), 0.011], ts: range(24), sec: (W, t) => [[0, 0.0009], [Math.min(0.0028, W * 0.4), 0.0021], [W * 0.55, 0.0027], [W * 0.86, 0.0034], [W, 0.0052]] }), rot('Y', (k / 7) * Math.PI * 2)));
    return w;
  },

  sai() {
    const w = new Weapon('sai', { ao: 0.05 });
    const S = w.zone(300, 0.6, 0.05, steel({ len: 0.6, edge: 0, base: [112, 113, 116], age: 0.6, rough: 0.4 }));
    const H = w.zone(280, 0.14, 0.09, cord({ len: 0.14, pitch: 0.0048, tall: 0.09, base: [46, 40, 40], twist: 2 }));
    w.add(S, lathe([[0.05, 0.0105], [0.058, 0.0118], [0.075, 0.0108], [0.2, 0.0094], [0.4, 0.0074], [0.488, 0.0062], [0.496, 0.0048], [0.5, 0]], { n: 12, tall: 0.05, facet: (a) => 1 - 0.04 * Math.abs(Math.sin(a * 4)) }));
    w.add(H, lathe(range(16).map((t) => [mix(-0.078, 0.052, t), 0.0128 + 0.0012 * Math.sin(Math.PI * t)]), { n: 14, tall: 0.09, wrap: true, off: 0.08 }));
    w.add(S, lathe([[-0.106, 0], [-0.104, 0.0065], [-0.099, 0.0135], [-0.091, 0.0158], [-0.083, 0.0135], [-0.077, 0.0105]], { n: 12, tall: 0.05 }));
    for (const s of [1, -1]) w.add(S, sweep(path3([[0, 0.062, s * 0.004], [0, 0.06, s * 0.024], [0, 0.066, s * 0.045], [0, 0.088, s * 0.057], [0, 0.12, s * 0.056], [0, 0.15, s * 0.0585], [0, 0.166, s * 0.064]]), { k: 26, n: 10, tall: 0.05, size: (t) => { const r = mix(0.0078, 0.0026, t ** 1.4) * (t > 0.98 ? 0.4 : 1); return [r, r]; } }));
    return w;
  },

  katar() {
    const w = new Weapon('katar', { ao: 0.06 });
    const B = w.zone(330, 0.4, 0.045, steel({ len: 0.4, edge: 0.0055, age: 0.35, rough: 0.35 }));
    const F = w.zone(250, 0.45, 0.04, steel({ len: 0.45, edge: 0, base: [126, 124, 120], age: 0.7, rough: 0.42, seed: 51 }));
    const G = w.zone(150, 0.2, 0.05, brass({ len: 0.2, age: 0.5 }));
    const half = curve([[0.066, 0.046], [0.1, 0.0405], [0.2, 0.0275], [0.3, 0.0165], [0.35, 0.0125], [0.385, 0.0098], [0.41, 0.005], [0.42, 0.0004]]);
    // Ribbed: raised middle and two raised lines beside it, thick point for mail
    w.add(B, blade({ E: byHeight(0.066, 0.42, half), B: byHeight(0.066, 0.42, (y) => -half(y)), ts: crowd(34, 1.2), two: true, off: -0.05, sec: (W, t) => { const k = 1 - sm(0.7, 0.85, t), T = mix(0.0044, 0.0048, sm(0.7, 0.9, t)), q = (d, h) => [W * d, mix(T * (1 - Math.abs(d - 0.5) * 1.7), h, k)]; const l = [[0, 2e-4], [Math.min(0.0055, W * 0.12), 0.0017], q(0.2, 0.0024), q(0.25, 0.0036), q(0.3, 0.002), q(0.42, 0.0018), q(0.47, 0.0042)]; return [...l, [W * 0.5, mix(T, 0.0046, k)], ...l.slice().reverse().map(([d, h]) => [W - d, h])]; } }));
    // Base plate over the knuckles, two bars down the forearm, two hand bars
    w.add(F, plate([[0.056, -0.053], [0.056, 0.053], [0.066, 0.056], [0.074, 0.05], [0.084, 0.03], [0.078, 0.014], [0.09, 0], [0.078, -0.014], [0.084, -0.03], [0.074, -0.05], [0.066, -0.056]], 0.0062, 0.0014));
    for (const s of [1, -1]) {
      w.add(F, sweep(path3([[0, 0.064, s * 0.0505], [0, 0.02, s * 0.0525], [0, -0.06, s * 0.0525], [0, -0.13, s * 0.0545], [0, -0.172, s * 0.0595]]), { k: 22, n: 8, box: true, tall: 0.04, size: (t) => [mix(0.0085, 0.0105, sm(0.6, 1, t)) * (1 - 0.35 * sm(0.94, 1, t)), 0.0022] }));
      w.add(G, sweep((t) => [0, s * 0.0125, mix(-0.052, 0.052, t)], { k: 24, n: 10, up: [0, 1, 0], tall: 0.05, size: (t) => { const r = 0.0058 + 0.0014 * Math.sin(Math.PI * t) + 0.0012 * (1 - sm(0.006, 0.02, Math.abs(t - 0.5))); return [r, r]; } }));
      w.add(G, ...rivets([[0.066, s * 0.043, 0.006]], 0.0042, 0.0025));
    }
    w.add(G, ...[-0.026, 0.026].map((z) => sweep((t) => [0, mix(-0.0125, 0.0125, t), z], { k: 4, n: 8, tall: 0.05, size: () => [0.0032, 0.0032] })));
    return w;
  },

  forged_greatsword() {
    const w = new Weapon('forged_greatsword');
    const B = w.zone(420, 1.4, 0.082, forged({ len: 1.4, edge: 0.019, dent: 42, rust: 0.12 }));
    const H = w.zone(200, 0.4, 0.115, strap({ len: 0.4, pitch: 0.024, tall: 0.115, base: [62, 44, 32] }));
    const G = w.zone(200, 0.4, 0.05, forged({ len: 0.4, dent: 90, deep: 2e-4, rust: 0.2, base: [82, 81, 80], seed: 77 }));
    const back = curve([[0.08, -0.034], [0.8, -0.034], [1.12, -0.036], [1.3, -0.037], [1.38, -0.038]]);
    const front = curve([[0.08, 0.034], [0.14, 0.036], [0.6, 0.038], [1.0, 0.044], [1.14, 0.044], [1.26, 0.026], [1.34, -0.006], [1.38, -0.037]]);
    w.add(B, blade({ E: byHeight(0.08, 1.38, front), B: byHeight(0.08, 1.38, back), ts: crowd(48, 1.3), sec: (W, t) => { const T = mix(0.0062, 0.0034, t), b = Math.min(0.019, W * 0.55); return [[0, 3e-4], [b, T * 0.8], [Math.max(b * 1.04, W * 0.42), T * 0.95], [Math.max(b * 1.08, W * 0.5), T * 0.74], [Math.max(b * 1.12, W * 0.76), T * 0.74], [Math.max(b * 1.16, W * 0.84), T], [W * 0.96, T], [W, T * 0.7]]; } }));
    // Plain bar guard with flared ends, block over the blade root
    w.add(G, moved(sweep((t) => [0, 0, mix(-0.125, 0.125, t)], { k: 26, n: 12, box: true, up: [1, 0, 0], tall: 0.05, size: (t) => { const e = Math.abs(t - 0.5) * 2; return [mix(0.0155, 0.011, sm(0, 0.35, e)) + 0.003 * sm(0.8, 1, e), mix(0.0135, 0.0095, sm(0, 0.35, e)) + 0.004 * sm(0.78, 1, e)]; } }), at(0, 0.07, 0)));
    w.add(G, plate([[0.078, -0.03], [0.078, 0.03], [0.12, 0.024], [0.135, 0], [0.12, -0.024]], 0.0082, 0.002));
    w.add(G, ...rivets([[0.1, 0.013, 0.008], [0.1, -0.013, 0.008]], 0.0045, 0.003));
    w.add(H, lathe(range(34).map((t) => [mix(-0.345, 0.058, t), curve([[0, 0.0155], [0.3, 0.0165], [0.62, 0.0182], [0.68, 0.0195], [0.74, 0.0178], [1, 0.0172]])(t)]), { n: 16, sx: 0.84, tall: 0.115, wrap: true, off: 0.35 }));
    w.add(G, ring(0.056, 0.0185, 0.012, { sx: 0.88 }), ring(-0.345, 0.0168, 0.012, { sx: 0.88 }));
    w.add(G, moved(sweep((t) => [0, Math.cos(t * 2 * Math.PI) * 0.0235, Math.sin(t * 2 * Math.PI) * 0.0235], { k: 28, n: 10, closed: true, box: true, tall: 0.05, size: () => [0.0095, 0.0068] }), at(0, -0.378, 0)));
    return w;
  },

  studded_club() {
    const w = new Weapon('studded_club');
    const L = w.zone(380, 1, 0.13, wood({ len: 1, name: 'oak_veneer_01', turn: true, size: 0.5, across: 0.26, base: [92, 60, 38], wear: 0.6, off: 0.17, seed: 93 }));
    const I = w.zone(200, 0.4, 0.05, forged({ len: 0.4, dent: 80, deep: 2e-4, base: [78, 77, 77], rust: 0.3 }));
    const H = w.zone(230, 0.24, 0.11, strap({ len: 0.24, pitch: 0.018, tall: 0.11, base: [58, 42, 31] }));
    const r = curve([[-0.15, 0.0155], [0.1, 0.0165], [0.2, 0.0215], [0.4, 0.0345], [0.6, 0.0425], [0.72, 0.0445], [0.75, 0.041]]);
    w.add(L, lathe([[-0.15, 0.015], ...range(26).map((t) => { const y = mix(-0.14, 0.735, t); return [y, r(y) * (1 + 0.012 * Math.sin(y * 37))]; }), [0.748, 0.036], [0.75, 0]], { n: 20, tall: 0.13, off: 0.17, facet: (a) => 1 - 0.022 * Math.abs(Math.sin(a * 4)) }));
    w.add(H, lathe(range(20).map((t) => [mix(-0.118, 0.105, t), 0.0178 + 0.0006 * Math.sin(t * 9)]), { n: 14, tall: 0.11, wrap: true, off: 0.12 }));
    w.add(I, lathe([[-0.165, 0], [-0.163, 0.011], [-0.157, 0.0205], [-0.146, 0.0225], [-0.134, 0.0215], [-0.124, 0.0182]], { n: 16, tall: 0.05 }), ring(0.108, 0.0198, 0.012));
    for (const [y, h] of [[0.27, 0.026], [0.455, 0.026], [0.64, 0.026]]) {
      const q = r(y) * 1.035;
      w.add(I, lathe([[y - h / 2, r(y - h / 2) * 0.98], [y - h * 0.44, r(y - h / 2) + 0.0024], [y + h * 0.44, r(y + h / 2) + 0.0024], [y + h / 2, r(y + h / 2) * 0.98]], { n: 24, tall: 0.05 }));
      for (let k = 0; k < 4; k++) w.add(I, moved(stud(y, 0, q, 0.0045, 0.003, 8), rot('Y', (k / 4) * Math.PI * 2 + 0.4)));
    }
    for (const [k, y] of [0.325, 0.4, 0.51, 0.585, 0.695].entries()) for (let j = 0; j < 8; j++) {
      const g = lathe([[-0.004, 0.0078], [0.0025, 0.0078], [0.0065, 0.0052], [0.0135, 0.0009]], { n: 4, tall: 0.02 });
      w.add(I, moved(g, rot('Y', ((j + (k % 2) / 2) / 8) * Math.PI * 2), at(r(y), y, 0), rot('Z', -Math.PI / 2 - 0.06)));
    }
    w.add(I, lathe([[0.728, 0.0452], [0.731, 0.0468], [0.744, 0.0462], [0.752, 0.04], [0.756, 0.024], [0.757, 0]], { n: 24, tall: 0.05 }));
    return w;
  },

  sledgehammer() {
    const w = new Weapon('sledgehammer', { ao: 0.09 });
    const L = w.zone(280, 1.82, 0.055, wood({ len: 1.82, size: 0.36, across: 0.11, base: [156, 112, 68], grips: [[-0.1, 0.1], [-0.46, -0.24]], off: 0.62, wear: 0.55 }));
    const I = w.zone(460, 0.55, 0.13, forged({ len: 0.55, dent: 34, deep: 2.6e-4, base: [74, 73, 73], rust: 0.35, rough: 0.52 }));
    const F = w.zone(170, 0.2, 0.09, steel({ len: 0.2, edge: 0, base: [150, 149, 147], age: 0.65, rough: 0.4 }));
    const shaft = curve([[-0.62, 0.0165], [-0.55, 0.0195], [-0.45, 0.0172], [0, 0.0168], [0.5, 0.018], [0.85, 0.0205], [1.05, 0.0195], [1.17, 0.019]]);
    w.add(L, lathe([[-0.622, 0.012], ...range(34).map((t) => { const y = mix(-0.615, 1.168, t); return [y, shaft(y)]; }), [1.172, 0.0165]], { n: 14, sx: 0.8, sz: 1.08, tall: 0.055, off: 0.62 }));
    // Eight sided head, waist at the eye, mushroomed faces polished by work
    const Y = 1.095, head = (prof) => moved(lathe(prof, { n: 8, tall: 0.13 }), at(0, Y, 0), rot('X', Math.PI / 2), rot('Y', Math.PI / 8));
    w.add(I, head([[-0.146, 0.049], [-0.143, 0.0575], [-0.13, 0.0605], [-0.06, 0.0575], [-0.045, 0.062], [0.045, 0.062], [0.06, 0.0575], [0.13, 0.0605], [0.143, 0.0575], [0.146, 0.049]]));
    for (const s of [1, -1]) w.add(F, moved(lathe([[0.1435, 0.055], [0.1465, 0.0535], [0.149, 0.046], [0.1505, 0.028], [0.151, 0]], { n: 24, tall: 0.09 }), at(0, Y, 0), rot('X', (s * Math.PI) / 2)));
    // Steel wedge in the eye, iron collar below the head
    w.add(F, plate([[1.166, -0.014], [1.166, 0.014], [1.1735, 0.014], [1.1735, -0.014]], 0.0022, 0.0006));
    w.add(I, lathe([[1.006, 0.0205], [1.009, 0.0225], [1.036, 0.0235], [1.042, 0.022]], { n: 16, sx: 0.84, sz: 1.08, tall: 0.05 }));
    return w;
  },

  trident() {
    const w = new Weapon('trident');
    const L = w.zone(280, 1.9, 0.05, wood({ len: 1.9, size: 0.38, across: 0.1, base: [140, 100, 62], grips: [[-0.1, 0.1], [-0.58, -0.2]], off: 0.7 }));
    const I = w.zone(360, 0.6, 0.06, forged({ len: 0.6, dent: 75, deep: 1.8e-4, base: [92, 91, 91], rust: 0.22, rough: 0.48 }));
    const T = w.zone(200, 0.3, 0.02, steel({ len: 0.3, edge: 0.005, base: [128, 128, 128], age: 0.5 }));
    w.add(L, pole(-0.665, 1.12, 0.0168, 0.0152));
    w.add(I, lathe([[-0.7, 0], [-0.696, 0.006], [-0.67, 0.014], [-0.61, 0.0188], [-0.606, 0.0168]], { n: 14, tall: 0.06 }));
    w.add(I, lathe([[1.0, 0.0165], [1.003, 0.0195], [1.016, 0.0198], [1.02, 0.0182], [1.1, 0.0168], [1.13, 0.015], [1.15, 0.0165]], { n: 16, tall: 0.06 }), ...rivets([[1.045, 0, 0.0172]], 0.0045, 0.003));
    const bar = (pts, a, b, k = 22) => sweep(path3(pts), { k, n: 10, box: true, tall: 0.06, size: (t) => [mix(a, b, t), mix(a, b, t) * 1.12] });
    w.add(I, bar([[0, 1.12, 0], [0, 1.3, 0], [0, 1.44, 0]], 0.0115, 0.0068));
    const head = (y0, y1, z, wide) => {
      const f = curve([[y0, 0.0062], [mix(y0, y1, 0.12), 0.0066], [mix(y0, y1, 0.2), wide], [mix(y0, y1, 0.55), wide * 0.68], [y1 - 0.006, 0.0022], [y1, 0.0003]]);
      return blade({ E: byHeight(y0, y1, (y) => z + f(y)), B: byHeight(y0, y1, (y) => z - f(y)), ts: crowd(22, 1.2), two: true, sec: (W, t) => [[0, 3e-4], [W * 0.25, mix(0.004, 0.0018, t)], [W * 0.5, mix(0.007, 0.0026, t)], [W * 0.75, mix(0.004, 0.0018, t)], [W, 3e-4]] });
    };
    w.add(T, head(1.42, 1.54, 0, 0.0175));
    for (const s of [1, -1]) {
      w.add(I, bar([[0, 1.145, s * 0.004], [0, 1.15, s * 0.04], [0, 1.17, s * 0.078], [0, 1.21, s * 0.095], [0, 1.3, s * 0.096], [0, 1.4, s * 0.094]], 0.0105, 0.0066, 30));
      w.add(T, head(1.385, 1.495, s * 0.094, 0.0165));
    }
    w.add(I, lathe([[1.132, 0.0165], [1.136, 0.0205], [1.158, 0.0205], [1.164, 0.0165]], { n: 14, tall: 0.06 }));
    return w;
  },

  halberd() {
    const w = new Weapon('halberd');
    const L = w.zone(260, 1.9, 0.05, wood({ len: 1.9, name: 'ash_veneer', size: 0.38, across: 0.1, base: [122, 84, 52], grips: [[-0.1, 0.1], [-0.55, -0.2]], off: 0.7 }));
    const S = w.zone(420, 0.7, 0.13, steel({ len: 0.7, edge: 0.009, base: [128, 128, 129], age: 0.55, rough: 0.41, streak: 0.35 }));
    const I = w.zone(180, 0.5, 0.05, forged({ len: 0.5, dent: 80, deep: 1.6e-4, base: [88, 87, 87], rust: 0.2 }));
    w.add(L, lathe(range(26).map((t) => [mix(-0.66, 1.2, t), mix(0.0178, 0.0165, t)]), { n: 8, off: 0.7, tall: 0.05, sx: 0.94 }));
    w.add(I, lathe([[-0.7, 0], [-0.695, 0.0055], [-0.672, 0.0145], [-0.615, 0.0195], [-0.611, 0.0178]], { n: 14, tall: 0.05 }), ring(0.985, 0.0185, 0.012));
    // Axe blade: from the socket out to a long curved edge
    const edge = path3([[1.262, 0.118], [1.21, 0.15], [1.13, 0.166], [1.05, 0.16], [0.965, 0.128]]), root = path3([[1.168, 0.012], [1.112, 0.0135], [1.055, 0.012]]);
    w.add(S, axe({ edge, root, waist: 0.03, deep: 0.13, layers: [[0, 2e-4], [0.06, 0.0018], [0.15, 0.003], [0.45, 0.0038], [0.75, 0.0052], [0.92, 0.008], [1, 0.011]] }));
    // Beak behind
    const beakUp = path3([[1.15, -0.012], [1.142, -0.05], [1.122, -0.09], [1.083, -0.125]]), beakLow = path3([[1.075, -0.012], [1.09, -0.045], [1.095, -0.08], [1.0825, -0.1245]]);
    w.add(S, blade({ E: beakUp, B: beakLow, ts: crowd(20, 1.2), two: true, sec: (W, t) => [[0, 2e-4], [W * 0.3, mix(0.0058, 0.0014, t)], [W * 0.5, mix(0.0085, 0.002, t)], [W * 0.7, mix(0.0058, 0.0014, t)], [W, 2e-4]] }));
    // Socket and spike
    w.add(I, lathe([[1.045, 0.0178], [1.048, 0.0205], [1.175, 0.0205], [1.185, 0.0175], [1.2, 0.0145], [1.215, 0.0115]], { n: 8, tall: 0.05 }));
    const half = curve([[1.195, 0.0125], [1.225, 0.0135], [1.27, 0.0125], [1.4, 0.0078], [1.48, 0.003], [1.5, 0.0004]]);
    w.add(S, blade({ E: byHeight(1.195, 1.5, half), B: byHeight(1.195, 1.5, (y) => -half(y)), ts: crowd(24, 1.2), two: true, off: -0.6, sec: (W, t) => [[0, 5e-4], [W * 0.25, mix(0.0058, 0.0014, t)], [W * 0.5, mix(0.0105, 0.002, t)], [W * 0.75, mix(0.0058, 0.0014, t)], [W, 5e-4]] }));
    for (const s of [1, -1]) w.add(I, moved(plate([[0.7, -0.0085], [0.692, 0], [0.7, 0.0085], [1.05, 0.0095], [1.05, -0.0095]], 0.0013, 0.0006), at(s * 0.0172, 0, 0)));
    w.add(I, ...rivets([0.73, 0.81, 0.89, 0.965, 1.075, 1.145].map((y) => [y, 0, y > 1 ? 0.019 : 0.0182]), 0.0045, 0.0028));
    return w;
  },

  boar_spear() {
    const w = new Weapon('boar_spear');
    const L = w.zone(260, 2, 0.05, wood({ len: 2, name: 'oak_veneer_01', turn: true, size: 0.5, across: 0.2, base: [116, 78, 48], grips: [[-0.1, 0.1]], off: 0.75, seed: 97 }));
    const S = w.zone(360, 0.5, 0.036, steel({ len: 0.5, edge: 0.0055, base: [142, 143, 144], age: 0.35, rough: 0.36 }));
    const H = w.zone(230, 0.5, 0.11, strap({ len: 0.5, pitch: 0.03, tall: 0.11, base: [60, 41, 30] }));
    w.add(L, pole(-0.715, 1.1, 0.0162, 0.015));
    w.add(S, lathe([[-0.75, 0], [-0.746, 0.0055], [-0.72, 0.0135], [-0.655, 0.0182], [-0.651, 0.0162]], { n: 14, tall: 0.036 }));
    w.add(H, lathe(range(30).map((t) => [mix(0.62, 0.97, t), 0.0172]), { n: 14, tall: 0.11, wrap: true, off: -0.6 }));
    w.add(H, ...[0.62, 0.97].map((y) => ring(y, 0.0176, 0.012, { tall: 0.02 })));
    // Socket with two lugs that stop the animal
    w.add(S, lathe([[1.0, 0.0162], [1.003, 0.0188], [1.014, 0.0188], [1.018, 0.0176], [1.1, 0.0158], [1.16, 0.0128], [1.2, 0.0108], [1.24, 0.006]], { n: 10, tall: 0.036, off: -1 }), ...rivets([[1.035, 0, 0.0168]], 0.0045, 0.003));
    const low = path3([[1.052, 0.012], [1.062, 0.035], [1.085, 0.062], [1.122, 0.0755]]), up = path3([[1.102, 0.012], [1.1, 0.032], [1.106, 0.052], [1.1225, 0.075]]);
    for (const s of [1, -1]) w.add(S, blade({ E: (t) => { const [y, z] = low(t); return [y, z * s]; }, B: (t) => { const [y, z] = up(t); return [y, z * s]; }, ts: range(16), two: true, off: -1, sec: (W, t) => [[0, 6e-4], [W * 0.3, mix(0.0055, 0.002, t)], [W * 0.5, mix(0.0068, 0.0024, t)], [W * 0.7, mix(0.0055, 0.002, t)], [W, 6e-4]] }));
    const half = curve([[1.175, 0.0105], [1.195, 0.02], [1.225, 0.0325], [1.27, 0.0352], [1.36, 0.0265], [1.44, 0.0145], [1.485, 0.0055], [1.5, 0.0004]]);
    w.add(S, blade({ E: byHeight(1.175, 1.5, half), B: byHeight(1.175, 1.5, (y) => -half(y)), ts: crowd(36, 1.25), two: true, off: -1, sec: diamond(0.012, taper(0.0062, 0.0024)) }));
    return w;
  },

  war_scythe() {
    const w = new Weapon('war_scythe');
    const L = w.zone(260, 1.9, 0.05, wood({ len: 1.9, name: 'wood_table_worn', size: 0.38, across: 0.1, base: [94, 62, 40], grips: [[-0.1, 0.1], [-0.55, -0.2]], off: 0.7, wear: 0.6 }));
    const S = w.zone(460, 0.9, 0.09, forged({ len: 0.9, edge: 0.016, dent: 46, deep: 2.4e-4, base: [80, 79, 79], rust: 0.22 }));
    const I = w.zone(170, 0.5, 0.05, forged({ len: 0.5, dent: 80, deep: 1.6e-4, base: [76, 75, 75], rust: 0.3, seed: 31 }));
    w.add(L, pole(-0.675, 0.82, 0.0172, 0.0168));
    w.add(I, lathe([[-0.7, 0.014], [-0.699, 0.0175], [-0.652, 0.0188], [-0.65, 0.0172]], { n: 14, tall: 0.05 }));
    // Farm blade set upright on the pole: hollow edge forward, strong rib along the back, point bent forward
    const back = path3([[0.72, -0.01], [0.84, -0.018], [0.98, -0.036], [1.14, -0.044], [1.29, -0.018], [1.4, 0.05], [1.45, 0.125]]);
    const edge = path3([[0.745, 0.012], [0.85, 0.032], [0.97, 0.036], [1.1, 0.028], [1.23, 0.036], [1.345, 0.073], [1.4495, 0.1255]]);
    w.add(S, blade({ E: edge, B: back, ts: crowd(48, 1.2), sec: (W, t) => { const T = mix(0.0024, 0.0013, t), r = Math.min(0.007, W * 0.3); return [[0, 2e-4], [Math.min(0.016, W * 0.42), T * 0.85], [W * 0.55, T], [W - r * 1.35, T], [W - r, mix(0.0062, 0.0022, t)], [W - r * 0.25, mix(0.0066, 0.0024, t)], [W, mix(0.0048, 0.0016, t)]]; } }));
    w.add(I, ...[0.735, 0.8].map((y) => lathe([[y - 0.012, 0.0195], [y - 0.01, 0.0218], [y + 0.01, 0.0218], [y + 0.012, 0.0195]], { n: 18, tall: 0.05, sz: 1.12 })), ...[1, -1].map((s) => moved(plate([[0.62, -0.008], [0.612, 0], [0.62, 0.008], [0.81, 0.009], [0.81, -0.009]], 0.0013, 0.0006), at(s * 0.0178, 0, 0))));
    w.add(I, ...rivets([[0.65, 0, 0.0186], [0.7, 0, 0.0186], [0.768, 0, 0.0186]], 0.0045, 0.0028));
    return w;
  },

  war_fan() {
    const w = new Weapon('war_fan', { crease: 25, ao: 0.03, dark: 0.5 });
    const ribs = 13, A = 1.15, R0 = 0.265, R1 = 0.64, folds = (ribs - 1) * 2;
    const leaf = cloth({ len: 1, base: [44, 50, 72], weave: 900, rough: 0.88, mark: (c, u, x, y, cloud) => {
      const band = (from, to) => sm(from, from + 0.0012, y) * (1 - sm(to, to + 0.0012, y));
      const p = u * folds, f = Math.min(p - Math.floor(p), 1 - p + Math.floor(p));
      const k = blend(c, tint([150, 128, 88], 1 + cloud * 0.4), Math.max(band(-1, 0.012), band(0.322, 0.334), band(0.345, 0.349)) * 0.9);
      return tint(blend(k, [92, 86, 78], sm(0.15, 0.5, cloud) * 0.35), 0.72 + 0.28 * sm(0, 0.1, f));
    } });
    const P = w.zone(480, 1, R1 - R0, leaf);
    const I = w.zone(260, 0.7, 0.03, forged({ len: 0.7, dent: 70, deep: 1.6e-4, base: [72, 71, 72], rust: 0.12, rough: 0.46 }));
    const G = w.zone(100, 0.2, 0.05, brass({ len: 0.2, age: 0.5 }));
    const C = w.zone(90, 0.2, 0.06, cord({ len: 0.2, pitch: 0.004, tall: 0.06, base: [84, 28, 26] }));
    const PIV = -0.055, dir = (a, r) => [PIV + Math.cos(a) * r, Math.sin(a) * r];
    // Pleated leaf, two skins
    const leaves = [];
    for (const s of [1, -1]) {
      const g = { p: [], uv: [], i: [] }, nr = 5;
      for (let i = 0; i <= folds; i++) for (let j = 0; j <= nr; j++) { const a = mix(-A, A, i / folds), r = mix(R0, R1, j / nr), [y, z] = dir(a, r), z0 = (i % 2 ? 1 : -1) * 0.0085 * (r / R1); g.p.push([z0 + s * 0.0006, y, z]); g.uv.push([i / folds, r - R0]); }
      for (let i = 0; i < folds; i++) for (let j = 0; j < nr; j++) { const a = i * (nr + 1) + j, b = a + nr + 1; g.i.push(...(s > 0 ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1])); }
      leaves.push(g);
    }
    const [f, k] = leaves, m = f.p.length;
    w.add(P, { p: [...f.p, ...k.p], uv: [...f.uv, ...k.uv], i: [...f.i, ...k.i.map((q) => q + m)] });
    const rib = (a, x, wide, thick, r0, r1, tip) => {
      const out = [[r0, wide * 0.8], [r0 + 0.05, wide * 0.8], [R0 - 0.02, wide], [mix(R0, r1, 0.5), wide * 0.85], [r1 - tip, wide * 0.7], [r1, 0.0012]];
      const o = [...out, ...out.slice().reverse().map(([r, q]) => [r, -q])];
      return moved(plate(o, thick, 0.0005), at(x, PIV, 0), rot('X', a));
    };
    for (let i = 1; i < ribs - 1; i++) w.add(I, rib(mix(-A, A, i / (ribs - 1)), ((i % 2) - 0.5) * 0.002 - 0.0085, 0.0042, 0.0011, -0.018, R1 + 0.006, 0.02), rib(mix(-A, A, (i - 0.5) / (ribs - 1)), 0.0085, 0.0028, 0.0009, R0 - 0.03, R1 - 0.01, 0.02));
    for (const s of [1, -1]) w.add(I, rib(s * A, 0, 0.0082, 0.0034, -0.022, 0.655, 0.045));
    w.add(G, ...rivets([[PIV, 0, 0.0055]], 0.0095, 0.004));
    // Closed iron stem in the fist
    w.add(I, plate([[-0.115, -0.0115], [-0.118, 0], [-0.115, 0.0115], [-0.02, 0.015], [0.075, 0.0135], [0.075, -0.0135], [-0.02, -0.015]], 0.0062, 0.0022));
    w.add(C, lathe(range(12).map((t) => [mix(-0.05, 0.05, t), 0.0158]), { n: 14, sx: 0.72, tall: 0.06, wrap: true, off: 0.06 }));
    return w;
  },

  khopesh() {
    const w = new Weapon('khopesh');
    const S = w.zone(400, 1.1, 0.055, (() => { const b = brass({ len: 1.1, base: [136, 98, 58], age: 0.5, rough: 0.37 }), e = steel({ len: 1.1, edge: 0.006, base: [136, 98, 58], age: 0 }); return (u, x, y) => { const p = b(u, x, y), q = e(u, x, y), t = 1 - sm(0.0052, 0.006, y); return { c: blend(p.c, tint([166, 126, 80], q.c[0] / 176), t), h: mix(p.h, q.h, t), r: mix(p.r, q.r, t), m: p.m }; }; })());
    const H = w.zone(240, 0.24, 0.1, wood({ len: 0.24, name: 'rosewood_veneer1', turn: true, size: 0.24, across: 0.3, base: [70, 40, 26], rough: 0.45 }));
    const G = w.zone(180, 0.3, 0.05, brass({ len: 0.3, base: [136, 98, 58], age: 0.65 }));
    // Straight neck, then the sickle: sharp along the outside of the bow
    const back = path3([[0.05, -0.012], [0.2, -0.013], [0.34, -0.006], [0.44, 0.024], [0.54, 0.041], [0.66, 0.038], [0.78, 0.004], [0.88, -0.042], [0.95, -0.078]]);
    const edge = path3([[0.05, 0.012], [0.2, 0.013], [0.32, 0.024], [0.42, 0.068], [0.54, 0.098], [0.68, 0.096], [0.81, 0.052], [0.9, -0.012], [0.9505, -0.077]]);
    w.add(S, blade({ E: edge, B: back, ts: crowd(56, 1.15), sec: (W, t) => { const T = mix(0.0056, 0.0026, t), s = sm(0.24, 0.36, t); return [[0, mix(T * 0.55, 2e-4, s)], [Math.min(0.011, W * 0.4), T * 0.8], [W * 0.5, T], [W * 0.62, T * mix(1, 0.72, s)], [W * 0.82, T * mix(1, 0.72, s)], [W * 0.9, T], [W, T * 0.6]]; } }));
    w.add(H, lathe(range(20).map((t) => [mix(-0.12, 0.062, t), curve([[0, 0.0175], [0.3, 0.0142], [0.65, 0.0165], [1, 0.0148]])(t)]), { n: 16, sx: 0.8, tall: 0.1, off: 0.12 }));
    w.add(G, lathe([[0.056, 0.0165], [0.06, 0.0205], [0.07, 0.022], [0.078, 0.019], [0.084, 0.0155]], { n: 18, sx: 0.72, tall: 0.05 }), ring(-0.02, 0.0158, 0.005, { sx: 0.82 }), ring(-0.115, 0.0178, 0.006, { sx: 0.82 }));
    w.add(G, lathe([[-0.142, 0], [-0.14, 0.012], [-0.133, 0.0205], [-0.124, 0.0215], [-0.118, 0.0185]], { n: 18, sx: 0.8, tall: 0.05 }));
    return w;
  },

  staff() {
    const w = new Weapon('staff');
    const L = w.zone(330, 2, 0.055, wood({ len: 2, name: 'wood_table_worn', size: 0.4, across: 0.11, base: [118, 72, 38], grips: [[-0.32, -0.12], [0.12, 0.34]], off: 0.78, rough: 0.46, wear: 0.45 }));
    const I = w.zone(200, 0.4, 0.05, forged({ len: 0.4, dent: 85, deep: 1.5e-4, base: [92, 91, 91], rust: 0.2, rough: 0.46 }));
    const H = w.zone(240, 0.3, 0.11, cord({ len: 0.3, pitch: 0.005, tall: 0.11, base: [112, 84, 56], twist: 2 }));
    w.add(L, pole(-0.745, 1.145, 0.0162, 0.0158, { k: 32, n: 14, off: 0.78 }));
    for (const s of [1, -1]) {
      const y = s > 0 ? 1.15 : -0.75, g = (d) => y - s * d;
      const cap = [[g(0), 0.0125], [g(0.002), 0.0168], [g(0.006), 0.0182], [g(0.075), 0.0178], [g(0.079), 0.0162]];
      w.add(I, lathe(s > 0 ? cap.reverse() : cap, { n: 16, tall: 0.05 }), ring(g(0.115), 0.0168, 0.01), ...rivets([[g(0.055), 0, 0.017]], 0.0036, 0.002));
    }
    w.add(H, lathe(range(20).map((t) => [mix(-0.1, 0.1, t), 0.0174]), { n: 14, tall: 0.11, wrap: true, off: 0.12 }));
    return w;
  },

  // Round shield: face on +Z, 0.92 m across, the forearm runs behind it
  bronze_shield() {
    const w = new Weapon('bronze_shield', { ao: 0.12 }), R = 0.46;
    const rings = (x, y) => { const r = Math.hypot(x - R, y - R), a = Math.atan2(y - R, x - R) * 24, line = (q, t) => 1 - sm(t, t * 1.8, Math.abs(r - q)); return Math.max(line(0.398, 0.0016), line(0.372, 0.0011), line(0.12, 0.0013), line(0.108, 0.0011), r > 0.376 && r < 0.394 ? line(0.385 + 0.0055 * Math.sin(a * 2), 0.0014) : 0); };
    const F = w.zone(600, 0.92, 0.92, brass({ len: 0.92, base: [146, 108, 64], age: 0.55, rough: 0.38, dents: 24, cut: rings }));
    const L = w.zone(290, 0.92, 0.92, leather({ len: 0.92, base: [66, 46, 33] }));
    const G = w.zone(80, 0.3, 0.05, brass({ len: 0.3, base: [140, 104, 62], age: 0.6 }));
    const face = (r) => 0.166 - 0.112 * (r / 0.402) ** 2.3;
    const turned = (prof, n = 56) => { const g = moved(lathe(prof, { n }), rot('X', Math.PI / 2)); return { ...g, uv: g.p.map(([x, y]) => [x + R, y + R]) }; };
    const dome = range(12, 0, 0.402);
    w.add(F, turned([...dome.map((r) => [face(r) - 0.004, r]), [0.045, 0.415], [0.04, 0.456], [0.044, 0.4615], [0.05, 0.46], [0.053, 0.452], [0.0535, 0.414], ...dome.slice().reverse().map((r) => [face(r), r])]));
    w.add(L, turned([...dome.map((r) => [face(r) - 0.013, r]), [0.036, 0.41], [0.034, 0.45], [0.04, 0.452], [0.0445, 0.412], ...dome.slice().reverse().map((r) => [face(r) - 0.003, r])]));
    w.add(F, turned([[0.158, 0], [0.158, 0.052], [0.169, 0.05], [0.178, 0.036], [0.183, 0.018], [0.1845, 0]], 32));
    // Arm band in the middle, cord grip near the rim
    w.add(G, sweep(path3([[-0.075, 0, 0.142], [-0.066, 0, 0.09], [-0.035, 0, 0.066], [0, 0, 0.06], [0.035, 0, 0.066], [0.066, 0, 0.09], [0.075, 0, 0.142]]), { k: 26, n: 8, box: true, up: [0, 1, 0], tall: 0.05, size: () => [0.034, 0.0016] }));
    w.add(L, sweep(path3([[-0.34, -0.06, 0.082], [-0.325, -0.045, 0.05], [-0.32, 0, 0.036], [-0.325, 0.045, 0.05], [-0.34, 0.06, 0.082]]), { k: 18, n: 8, tall: 0.03, size: () => [0.009, 0.009] }));
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; w.add(G, moved(lathe([[0, 0.0058], [0.0025, 0.0052], [0.0045, 0]], { n: 8, tall: 0.02 }), at(Math.cos(a) * 0.434, Math.sin(a) * 0.434, 0.053), rot('X', Math.PI / 2))); }
    return w;
  },

  war_axe() {
    const w = new Weapon('war_axe', { ao: 0.08 });
    const L = w.zone(260, 0.95, 0.055, wood({ len: 0.95, size: 0.32, across: 0.11, base: [128, 88, 54], off: 0.16, wear: 0.5 }));
    const S = w.zone(380, 0.6, 0.17, forged({ len: 0.6, edge: 0.022, dent: 40, deep: 2.2e-4, base: [84, 83, 83], rust: 0.18 }));
    const I = w.zone(110, 0.3, 0.05, forged({ len: 0.3, dent: 70, deep: 1.6e-4, base: [84, 83, 83], rust: 0.2, seed: 35 }));
    const H = w.zone(220, 0.24, 0.115, strap({ len: 0.24, pitch: 0.02, tall: 0.115, base: [50, 37, 29] }));
    const shaft = curve([[-0.16, 0.02], [-0.135, 0.0215], [-0.1, 0.0172], [0.1, 0.0162], [0.5, 0.0172], [0.62, 0.0165]]);
    w.add(L, lathe([[-0.163, 0.013], ...range(24).map((t) => { const y = mix(-0.158, 0.615, t); return [y, shaft(y)]; }), [0.62, 0.013]], { n: 14, sx: 0.78, sz: 1.08, tall: 0.055, off: 0.165 }));
    w.add(H, lathe(range(18).map((t) => { const y = mix(-0.105, 0.085, t); return [y, shaft(y) + 0.0022]; }), { n: 14, sx: 0.8, sz: 1.06, tall: 0.115, wrap: true, off: 0.11 }));
    // Bearded head
    const edge = path3([[0.7185, 0.142], [0.665, 0.178], [0.58, 0.193], [0.48, 0.185], [0.395, 0.155]]);
    const low = path3([[0.6, 0.02], [0.575, 0.021], [0.55, 0.0215], [0.525, 0.021], [0.505, 0.02]]);
    w.add(S, axe({ edge, root: low, waist: 0.026, layers: [[0, 2e-4], [0.04, 0.0014], [0.125, 0.0034], [0.25, 0.0042], [0.42, 0.0052], [0.6, 0.0068], [0.78, 0.0095], [0.9, 0.0135], [1, 0.0172]] }));
    // Eye and hammer poll
    w.add(I, lathe([[0.492, 0.0185], [0.496, 0.0225], [0.608, 0.0225], [0.612, 0.0185]], { n: 18, sx: 0.84, sz: 1.12, tall: 0.05 }), moved(plate([[-0.032, -0.052], [-0.036, -0.047], [-0.03, -0.018], [0.03, -0.018], [0.036, -0.047], [0.032, -0.052]], 0.0145, 0.003), at(0, 0.552, 0)));
    w.add(I, plate([[0.618, -0.011], [0.618, 0.011], [0.6245, 0.011], [0.6245, -0.011]], 0.002, 0.0006));
    return w;
  },
};

const names = process.argv.slice(2);
for (const [name, make] of Object.entries(FORGE)) if (!names.length || names.includes(name)) await make().write(OUT);
