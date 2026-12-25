// Weapon kit: shapes, one shared texture strip per material, contact shadows in the vertex colours, one .glb with one material.
// Game space: grip at the origin, tip along +Y, edge on +Z, metres. Libraries come from WEAPON_LIBS (folder that holds node_modules).
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';

const require = createRequire(path.resolve(process.env.WEAPON_LIBS || '.', 'x.js'));
const THREE = require('three');
const sharp = require('sharp');
const { Document, NodeIO } = require('@gltf-transform/core');
export { THREE };

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const range = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
/** Stations that crowd towards the end (k > 1) or the start (k < 1). */
export const crowd = (n, k) => range(n).map((t) => (k >= 1 ? 1 - (1 - t) ** k : t ** (1 / k)));
export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Smooth curve through [x, value] pairs. */
export const curve = (pts) => (x) => {
  const n = pts.length;
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 0;
  while (x > pts[i + 1][0]) i++;
  const slope = (k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * slope(i) + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * slope(i + 1);
};
/** Smooth 2D or 3D path, t = 0..1 by length. */
export const path3 = (pts, closed = false) => {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] ?? 0)), closed, 'centripetal');
  return (t) => c.getPointAt(clamp(t)).toArray();
};

// ---------- noise that repeats along the weapon ----------
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Value noise -1..1; u 0..1 repeats after `cu` cells. */
export const noise = (u, cu, y, fy, s = 0) => {
  const X = u * cu, Y = y * fy, xi = Math.floor(X), yi = Math.floor(Y);
  let a = X - xi, b = Y - yi;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const x0 = ((xi % cu) + cu) % cu, x1 = (x0 + 1) % cu;
  return 2 * mix(mix(hash(x0, yi, s), hash(x1, yi, s), a), mix(hash(x0, yi + 1, s), hash(x1, yi + 1, s), a), b) - 1;
};
export const fbm = (u, cu, y, fy, oct = 4, s = 0) => {
  let v = 0, a = 0.5;
  for (let i = 0; i < oct; i++) { v += a * noise(u, cu << i, y, fy * 2 ** i, s + i * 17); a *= 0.5; }
  return v;
};
/** Distance to the nearest and second nearest scattered point, in cells. */
export const cells = (u, cu, y, fy, s = 0) => {
  const X = u * cu, Y = y * fy, xi = Math.floor(X), yi = Math.floor(Y);
  let d1 = 9, d2 = 9, id = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = (((xi + i) % cu) + cu) % cu, h1 = hash(cx, yi + j, s), h2 = hash(cx, yi + j, s + 5);
    const d = Math.hypot(xi + i + h1 - X, yi + j + h2 - Y);
    if (d < d1) { d2 = d1; d1 = d; id = h1; } else if (d < d2) d2 = d;
  }
  return [d1, d2, id];
};

/** Soft dents of a hammer that overlap at random, 0 (untouched) .. 1 (deepest). */
export const dents = (u, cu, y, fy, s = 0) => {
  const X = u * cu, Y = y * fy, xi = Math.floor(X), yi = Math.floor(Y);
  let v = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = (((xi + i) % cu) + cu) % cu, d = Math.hypot(xi + i + hash(cx, yi + j, s) - X, yi + j + hash(cx, yi + j, s + 5) - Y);
    if (d < 1) v = 1 - (1 - v) * (1 - (0.45 + 0.5 * hash(cx, yi + j, s + 9)) * (1 - d * d) ** 2);
  }
  return v;
};

// ---------- photo textures (CC0, fetched once) ----------
const photos = new Map();
export async function loadPhotos(names, dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const n of names) {
    const file = path.join(dir, `${n}_diff.jpg`);
    if (!fs.existsSync(file)) {
      const r = await fetch(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${n}/${n}_diff_1k.jpg`);
      if (!r.ok) throw new Error(`${n}: ${r.status}`);
      fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    }
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let mean = [0, 0, 0];
    for (let i = 0; i < data.length; i++) mean[i % 3] += data[i];
    mean = mean.map((v) => v / (data.length / 3));
    photos.set(n, { data, w: info.width, h: info.height, mean });
  }
}
/** Photo detail as a multiplier per channel around 1; a, b in tiles. */
export function photo(name, a, b) {
  const p = photos.get(name);
  const X = (a - Math.floor(a)) * p.w, Y = (b - Math.floor(b)) * p.h, x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0;
  const at = (x, y, c) => p.data[((y % p.h) * p.w + (x % p.w)) * 3 + c];
  return [0, 1, 2].map((c) => mix(mix(at(x0, y0, c), at(x0 + 1, y0, c), fx), mix(at(x0, y0 + 1, c), at(x0 + 1, y0 + 1, c), fx), fy) / p.mean[c]);
}

// ---------- shapes: { p: positions, uv: metres [along, across], i: triangles } ----------
const shape = () => ({ p: [], uv: [], i: [] });
const grid = (out, nu, nv, at) => {
  const base = out.p.length;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [p, uv] = at(i, j); out.p.push(p); out.uv.push(uv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; out.i.push(a, b, a + 1, b, b + 1, a + 1); }
  return out;
};
const fan = (out, ring, centre, uvC, flip) => {
  const c = out.p.length;
  out.p.push(centre); out.uv.push(uvC);
  for (const [p, uv] of ring) { out.p.push(p); out.uv.push(uv); }
  for (let k = 1; k < ring.length; k++) out.i.push(c, ...(flip ? [c + k + 1, c + k] : [c + k, c + k + 1]));
};
export const moved = (g, ...m) => {
  const v = new THREE.Vector3();
  const M = m.reduce((a, b) => a.multiply(b), new THREE.Matrix4());
  return { ...g, p: g.p.map((q) => v.set(...q).applyMatrix4(M).toArray()) };
};
export const at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
export const rot = (axis, a) => new THREE.Matrix4()[`makeRotation${axis}`](a);
export const scale = (x, y, z) => new THREE.Matrix4().makeScale(x, y, z);

/** Turned shape around +Y. prof: [y, radius]. wrap: the pattern runs right around (cord), otherwise it is mirrored so that no seam shows. */
export function lathe(prof, { n = 16, sx = 1, sz = 1, off = 0, tall = 0.1, wrap = false, bend = null, facet = null } = {}) {
  const g = shape();
  let run = 0;
  const along = prof.map(([y, r], k) => { if (k) run += Math.hypot(y - prof[k - 1][0], r - prof[k - 1][1]); return run; });
  const uvAt = (k, j) => [prof[0][0] + along[k] + off, wrap ? (j / n) * tall : (1 - Math.abs(1 - (2 * j) / n)) * tall];
  const point = (k, j) => {
    const a = (j / n) * Math.PI * 2 - Math.PI / 2, [y, r] = prof[k], q = facet ? facet(a, y) : 1;
    const p = [Math.cos(a) * r * sx * q, y, Math.sin(a) * r * sz * q];
    return bend ? bend(p) : p;
  };
  grid(g, prof.length - 1, n, (k, j) => [point(k, j), uvAt(k, j)]);
  for (const k of [0, prof.length - 1]) if (prof[k][1] > 1e-4) {
    const c = bend ? bend([0, prof[k][0], 0]) : [0, prof[k][0], 0], [a, b] = uvAt(k, n >> 1);
    fan(g, range(n).map((_, j) => [point(k, j), [a + prof[k][1] * 0.5, uvAt(k, j)[1]]]), c, [a, b * 0.5], k !== 0);
  }
  return g;
}

/** Round or flat bar along a path. size: t => [half width along `up`, half width across]. */
export function sweep(at3, { k = 24, n = 8, size, up = [1, 0, 0], closed = false, off = 0, tall = 0.03, wrap = false, box = false } = {}) {
  const g = shape(), P = range(k).map((t) => new THREE.Vector3(...at3(t)));
  const ref = new THREE.Vector3(...up);
  let len = 0;
  const rings = P.map((p, i) => {
    const T = (closed && (i === 0 || i === k) ? P[1].clone().sub(P[k - 1]) : P[Math.min(k, i + 1)].clone().sub(P[Math.max(0, i - 1)])).normalize();
    const N = ref.clone().addScaledVector(T, -ref.dot(T)).normalize(), B = T.clone().cross(N);
    if (i) len += p.distanceTo(P[i - 1]);
    const [a, b] = size(i / k);
    return range(n).map((_, j) => {
      const th = (j / n) * Math.PI * 2 + Math.PI / n;
      let c = Math.cos(th), s = Math.sin(th);
      if (box) { const q = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.75; c *= q; s *= q; }
      return [p.clone().addScaledVector(N, c * a).addScaledVector(B, s * b).toArray(), [len + off, wrap ? (j / n) * tall : (1 - Math.abs(1 - (2 * j) / n)) * tall]];
    });
  });
  grid(g, k, n, (i, j) => rings[i][j]);
  if (!closed) { fan(g, rings[0], P[0].toArray(), [off, tall / 2], false); fan(g, rings[k], P[k].toArray(), [len + off, tall / 2], true); }
  return g;
}

/**
 * Blade between two lines in the YZ plane: E(t) is the edge, B(t) the back (or second edge), both t => [y, z].
 * sec(width, t) lists [distance from the edge, half thickness] over the width. two: both sides are sharp.
 */
export function blade({ E, B, ts, sec, two = false, off = 0 }) {
  const g = shape();
  const rows = ts.map((t) => {
    const e = E(t), b = B(t), w = Math.max(1e-5, Math.hypot(b[0] - e[0], b[1] - e[1]));
    const thin = Math.min(1, w / 0.007); // Points come to a point
    return sec(w, t).map(([d, h]) => { const q = d / w; return { y: mix(e[0], b[0], q), z: mix(e[1], b[1], q), h: h * thin, uv: [mix(e[0], b[0], q) + off, two ? Math.min(d, w - d) : d] }; });
  });
  const nu = rows.length - 1, nv = rows[0].length - 1;
  for (const side of [1, -1]) grid(g, nu, nv, (i, j) => { const c = rows[i][j]; return [[c.h * side, c.y, c.z], c.uv]; });
  // Second side faces the other way
  const per = nu * nv * 6;
  for (let k = per; k < 2 * per; k += 3) [g.i[k + 1], g.i[k + 2]] = [g.i[k + 2], g.i[k + 1]];
  const rim = (list, flip) => {
    const base = g.p.length;
    for (const c of list) { g.p.push([c.h, c.y, c.z], [-c.h, c.y, c.z]); g.uv.push(c.uv, c.uv); }
    for (let k = 0; k < list.length - 1; k++) { const a = base + k * 2; g.i.push(...(flip ? [a, a + 1, a + 2, a + 2, a + 1, a + 3] : [a, a + 2, a + 1, a + 2, a + 3, a + 1])); }
  };
  rim(rows[0], false); rim(rows[nu], true);
  rim(rows.map((r) => r[0]), true); rim(rows.map((r) => r[nv]), false);
  return g;
}

/**
 * Axe head fanning out from the haft: edge and root are paths t => [y, z]; waist pulls the sides in (metres).
 * layers: [share of the way from edge to root, half thickness].
 */
export function axe({ edge, root, waist, layers, n = 24, long = 0.3, deep = 0.17 }) {
  const g = shape(), m = layers.length;
  for (const s of [1, -1]) for (let i = 0; i <= n; i++) for (const [q, h] of layers) {
    const t = i / n, e = edge(t), b = root(t);
    g.p.push([h * s, mix(e[0], b[0], q) + Math.sin(Math.PI * q) * waist * (t - 0.5) * 2, mix(e[1], b[1], q)]);
    g.uv.push([(t - 0.5) * long * mix(1, 0.5, q) + long, q * deep]);
  }
  const half = (n + 1) * m, quad = (a, b, c, d, f) => g.i.push(...(f ? [a, b, c, b, d, c] : [a, c, b, b, c, d]));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m - 1; j++) { const a = i * m + j; quad(a, a + m, a + 1, a + m + 1, true); quad(a + half, a + m + half, a + half + 1, a + m + half + 1, false); }
    for (const [j, f] of [[0, false], [m - 1, true]]) { const a = i * m + j; quad(a, a + m, a + half, a + half + m, f); }
  }
  for (let j = 0; j < m - 1; j++) for (const [i, f] of [[0, true], [n, false]]) { const a = i * m + j; quad(a, a + 1, a + half, a + half + 1, f); }
  return g;
}

/** Flat plate from an outline in YZ with softened edges; halfT is half its thickness along X. */
export function plate(outline, halfT, bevel = 0.001, off = 0) {
  const g = shape();
  let pts = outline.map(([y, z]) => new THREE.Vector2(y, z));
  if (THREE.ShapeUtils.area(pts) < 0) pts = pts.reverse();
  const n = pts.length;
  const inner = pts.map((p, k) => {
    const a = p.clone().sub(pts[(k + n - 1) % n]).normalize(), b = pts[(k + 1) % n].clone().sub(p).normalize();
    const m = new THREE.Vector2(-a.y - b.y, a.x + b.x), l = m.length() || 1;
    m.divideScalar(l);
    return p.clone().addScaledVector(m, bevel / Math.max(0.5, m.x * -a.y + m.y * a.x));
  });
  const uv = (p, d) => [p.x + off, d];
  const faces = THREE.ShapeUtils.triangulateShape(inner, []);
  for (const side of [1, -1]) {
    const base = g.p.length;
    for (const p of inner) { g.p.push([halfT * side, p.x, p.y]); g.uv.push([p.x + off, 0.004 + Math.abs(p.y) * 0.5]); }
    for (const f of faces) g.i.push(...(side > 0 ? [base + f[0], base + f[1], base + f[2]] : [base + f[0], base + f[2], base + f[1]]));
  }
  const loops = [[halfT, inner, 0.004], [halfT - bevel, pts, 0], [-halfT + bevel, pts, 0], [-halfT, inner, 0.004]];
  for (let l = 0; l < 3; l++) {
    const base = g.p.length;
    for (let k = 0; k <= n; k++) for (const [x, ring, d] of [loops[l], loops[l + 1]]) { const p = ring[k % n]; g.p.push([x, p.x, p.y]); g.uv.push(uv(p, d)); }
    for (let k = 0; k < n; k++) { const a = base + k * 2; g.i.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  return g;
}
/** Outline of an ellipse in YZ. */
export const oval = (ry, rz, n = 24) => range(n - 1, 0, 2 * Math.PI * (1 - 1 / n)).map((a) => [Math.cos(a) * ry, Math.sin(a) * rz]);
/** Round-headed nail pointing along +X at a place on the weapon. */
export const stud = (y, z, x, r, h, n = 8) => moved(lathe([[0, r], [h * 0.45, r * 0.92], [h * 0.85, r * 0.5], [h, 0]], { n, tall: 0.01 }), at(x, y, z), rot('Z', x < 0 ? Math.PI / 2 : -Math.PI / 2));

// ---------- weapon: strips, normals, contact shadows, file ----------
const W = 2048, PAD = 5;

export class Weapon {
  constructor(name, { height = 1024, crease = 38, ao = 0.07, dark = 0.72 } = {}) {
    Object.assign(this, { name, height, crease, ao, dark, zones: [], parts: [], top: 0 });
  }
  /** A strip `px` high: `len` metres along (repeats), `tall` metres across. paint(u, x, y) => { c: [r, g, b], h: metres, r: roughness, m: metalness }. */
  zone(px, len, tall, paint) {
    const z = { top: this.top + PAD, px, len, tall, paint };
    this.top += px + 2 * PAD;
    if (this.top > this.height) throw new Error(`${this.name}: strips need ${this.top} px`);
    this.zones.push(z);
    return z;
  }
  add(zone, ...shapes) {
    for (const g of shapes) this.parts.push({ zone, ...g });
    return this;
  }
  finish() {
    const pos = [], nor = [], uv = [], idx = [], seen = new Map(), v = [0, 1, 2].map(() => new THREE.Vector3());
    const cosCrease = Math.cos((this.crease * Math.PI) / 180);
    this.parts.forEach((g, part) => {
      const tris = [];
      let volume = 0;
      for (let k = 0; k < g.i.length; k += 3) {
        const ids = [g.i[k], g.i[k + 1], g.i[k + 2]];
        ids.forEach((id, c) => v[c].set(...g.p[id]));
        const n = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])), area = n.length();
        volume += v[0].dot(v[1].clone().cross(v[2]));
        if (area < 1e-12) continue;
        tris.push({ ids, n: n.divideScalar(area), area });
      }
      if (volume < 0) for (const t of tris) { t.ids.reverse(); t.n.negate(); }
      const key = (p) => p.map((c) => Math.round(c * 2e5)).join();
      const around = new Map();
      for (const t of tris) for (const id of t.ids) { const k = key(g.p[id]); around.has(k) ? around.get(k).push(t) : around.set(k, [t]); }
      for (const t of tris) for (const id of t.ids) {
        const n = new THREE.Vector3();
        for (const o of around.get(key(g.p[id]))) if (o.n.dot(t.n) > cosCrease) n.addScaledVector(o.n, o.area);
        n.normalize();
        const [a, b] = g.uv[id], z = g.zone;
        const U = a / z.len, V = (z.top + clamp(b / z.tall) * z.px) / this.height;
        const k = `${part}|${key(g.p[id])}|${n.toArray().map((c) => Math.round(c * 200))}|${Math.round(U * 8192)}|${Math.round(V * 8192)}`;
        if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(...g.p[id]); nor.push(...n.toArray()); uv.push(U, V); }
        idx.push(seen.get(k));
      }
    });
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), idx: new Uint16Array(idx) };
  }
  shade({ pos, nor, idx }) {
    const hit = buildRays(pos, idx), n = pos.length / 3, out = new Uint8Array(n * 4), memo = new Map();
    const dirs = range(47).map((_, k) => { const r = Math.sqrt((k + 0.5) / 48), a = k * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
    const N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      N.fromArray(nor, i * 3);
      const k = [...p.map((c) => Math.round(c * 1e4)), ...N.toArray().map((c) => Math.round(c * 20))].join();
      let light = memo.get(k);
      if (light === undefined) {
        T.set(Math.abs(N.x) > 0.8 ? 0 : 1, Math.abs(N.x) > 0.8 ? 1 : 0, 0).cross(N).normalize(); B.copy(N).cross(T);
        let shut = 0;
        for (const [a, b, c] of dirs) {
          D.set(0, 0, 0).addScaledVector(T, a).addScaledVector(B, b).addScaledVector(N, c);
          const d = hit(p[0] + N.x * 4e-4, p[1] + N.y * 4e-4, p[2] + N.z * 4e-4, D.x, D.y, D.z, this.ao);
          if (d < this.ao) shut += 1 - (d / this.ao) ** 2 * 0.8;
        }
        light = 1 - this.dark * (shut / dirs.length) ** 0.8;
        memo.set(k, light);
      }
      out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = Math.round(clamp(light) * 255);
      out[i * 4 + 3] = 255;
    }
    return out;
  }
  textures() {
    const H = this.height, C = Buffer.alloc(W * H * 3, 90), N = Buffer.alloc(W * H * 3), R = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H; i++) { N[i * 3] = N[i * 3 + 1] = 128; N[i * 3 + 2] = 255; R[i * 3] = 255; R[i * 3 + 1] = 140; }
    for (const z of this.zones) {
      const rows = z.px + 2 * PAD, height = new Float32Array(W * rows), my = z.tall / z.px, mx = z.len / W;
      for (let j = 0; j < rows; j++) for (let i = 0; i < W; i++) {
        const u = (i + 0.5) / W, s = z.paint(u, u * z.len, (j - PAD + 0.5) * my), o = ((z.top - PAD + j) * W + i) * 3;
        height[j * W + i] = s.h || 0;
        for (let c = 0; c < 3; c++) C[o + c] = clamp(Math.round(s.c[c]), 0, 255);
        R[o + 1] = Math.round(clamp(s.r, 0.04, 1) * 255); R[o + 2] = Math.round(clamp(s.m) * 255);
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < W; i++) {
        const h = (x, y) => height[clamp(y, 0, rows - 1) * W + ((x + W) % W)];
        const nx = -(h(i + 1, j) - h(i - 1, j)) / (2 * mx), ny = (h(i, j + 1) - h(i, j - 1)) / (2 * my), l = Math.hypot(nx, ny, 1), o = ((z.top - PAD + j) * W + i) * 3;
        N[o] = Math.round((nx / l) * 127 + 128); N[o + 1] = Math.round((ny / l) * 127 + 128); N[o + 2] = Math.round((1 / l) * 127 + 128);
      }
    }
    const jpg = (b, q, chroma) => sharp(b, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: q, chromaSubsampling: chroma, mozjpeg: true }).toBuffer();
    return Promise.all([jpg(C, 84, '4:2:0'), jpg(N, 82, '4:4:4'), jpg(R, 78, '4:4:4')]);
  }
  async write(dir) {
    const m = this.finish(), shade = this.shade(m), [color, normal, arm] = await this.textures();
    const doc = new Document(), buf = doc.createBuffer();
    const tex = (n, b) => doc.createTexture(n).setMimeType('image/jpeg').setImage(b);
    const mat = doc.createMaterial(this.name).setBaseColorTexture(tex('color', color)).setNormalTexture(tex('normal', normal)).setMetallicRoughnessTexture(tex('arm', arm)).setMetallicFactor(1).setRoughnessFactor(1);
    const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
    const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', m.idx)).setAttribute('POSITION', acc('VEC3', m.pos)).setAttribute('NORMAL', acc('VEC3', m.nor))
      .setAttribute('TEXCOORD_0', acc('VEC2', m.uv)).setAttribute('COLOR_0', acc('VEC4', shade).setNormalized(true));
    doc.createScene().addChild(doc.createNode(this.name).setMesh(doc.createMesh(this.name).addPrimitive(prim)));
    const file = path.join(dir, this.name, `${this.name}.glb`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await new NodeIO().write(file, doc);
    let tip = -9, butt = 9;
    for (let i = 1; i < m.pos.length; i += 3) { tip = Math.max(tip, m.pos[i]); butt = Math.min(butt, m.pos[i]); }
    console.log(this.name, `${m.idx.length / 3} triangles, ${m.pos.length / 3} points, ${butt.toFixed(3)}..${tip.toFixed(3)}, ${(fs.statSync(file).size / 1e6).toFixed(2)} MB`);
  }
}

/** Nearest hit within `far` through a box tree over the triangles. */
function buildRays(pos, idx) {
  const n = idx.length / 3, box = new Float32Array(n * 6), order = range(n - 1).map((_, k) => k);
  for (let t = 0; t < n; t++) for (let c = 0; c < 3; c++) {
    const v = [0, 1, 2].map((k) => pos[idx[t * 3 + k] * 3 + c]);
    box[t * 6 + c] = Math.min(...v); box[t * 6 + 3 + c] = Math.max(...v);
  }
  const make = (list) => {
    const b = [9, 9, 9, -9, -9, -9];
    for (const t of list) for (let c = 0; c < 3; c++) { b[c] = Math.min(b[c], box[t * 6 + c]); b[c + 3] = Math.max(b[c + 3], box[t * 6 + 3 + c]); }
    if (list.length <= 6) return { b, list };
    const size = [0, 1, 2].map((c) => b[c + 3] - b[c]), c = size.indexOf(Math.max(...size));
    list.sort((p, q) => box[p * 6 + c] + box[p * 6 + 3 + c] - box[q * 6 + c] - box[q * 6 + 3 + c]);
    return { b, l: make(list.slice(0, list.length >> 1)), r: make(list.slice(list.length >> 1)) };
  };
  const root = make(order), stack = [];
  return (ox, oy, oz, dx, dy, dz, far) => {
    let best = far;
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    stack.length = 0; stack.push(root);
    while (stack.length) {
      const { b, list, l, r } = stack.pop();
      const x0 = (b[0] - ox) * ix, x1 = (b[3] - ox) * ix, y0 = (b[1] - oy) * iy, y1 = (b[4] - oy) * iy, z0 = (b[2] - oz) * iz, z1 = (b[5] - oz) * iz;
      const near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), away = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best);
      if (near > away) continue;
      if (!list) { stack.push(l, r); continue; }
      for (const t of list) {
        const a = idx[t * 3] * 3, p = idx[t * 3 + 1] * 3, q = idx[t * 3 + 2] * 3;
        const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], e1x = pos[p] - ax, e1y = pos[p + 1] - ay, e1z = pos[p + 2] - az, e2x = pos[q] - ax, e2y = pos[q + 1] - ay, e2z = pos[q + 2] - az;
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
        if (Math.abs(det) < 1e-14) continue;
        const f = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, uu = f * (sx * hx + sy * hy + sz * hz);
        if (uu < 0 || uu > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, vv = f * (dx * qx + dy * qy + dz * qz);
        if (vv < 0 || uu + vv > 1) continue;
        const d = f * (e2x * qx + e2y * qy + e2z * qz);
        if (d > 1e-5 && d < best) best = d;
      }
    }
    return best;
  };
}
