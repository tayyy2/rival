import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type P3 = [number, number, number];
/** Paint of a part: -1 the dark colour, 0 the main one, 1 the hot one, which also glows. */
type Tone = number | ((t: number, x: number, y: number) => number);

const _m = new THREE.Matrix4();
const _n = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _t = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _up = new THREE.Vector3();

const bump = (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
const box = (w: number, h: number, d: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * r);
const ball = (detail = 16) => new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7));
const cone = (r: number, h: number, sides = 6) => new THREE.ConeGeometry(r, h, sides).translate(0, h / 2, 0);

/** Puts one spectral prop together out of simple parts. */
class Sculpt {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly tone: number[] = [];

  public add(part: THREE.BufferGeometry, tone: number, p: P3 = [0, 0, 0], r: P3 = [0, 0, 0], s: number | P3 = 1): this {
    const geo = part.index ? part.toNonIndexed() : part;
    _s.set(...(typeof s === 'number' ? ([s, s, s] as P3) : s));
    geo.applyMatrix4(_m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s));
    this.take(geo, () => tone);
    geo.dispose();
    if (geo !== part) part.dispose();
    return this;
  }

  private take(geo: THREE.BufferGeometry, tone: (i: number) => number): void {
    const { position, normal } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      this.pos.push(position.getX(i), position.getY(i), position.getZ(i));
      this.nor.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.tone.push(tone(i));
    }
  }

  /** A closed tube along `path` with an elliptic section; `flat` keeps hard facets, as on a blade. */
  public sweep(
    path: (t: number) => P3, size: (t: number) => [number, number], tone: Tone,
    { n = 14, sides = 6, up = [0, 1, 0] as P3, flat = false } = {}
  ): this {
    const pos: number[] = [];
    const paint: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      _p.set(...path(t));
      _t.set(...path(Math.min(1, t + 0.01))).sub(_x.set(...path(Math.max(0, t - 0.01)))).normalize();
      _x.crossVectors(_up.set(...up), _t).normalize();
      _y.crossVectors(_t, _x);
      const [w, h] = size(t);
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        const cx = Math.cos(a);
        const cy = Math.sin(a);
        pos.push(_p.x + _x.x * w * cx + _y.x * h * cy, _p.y + _x.y * w * cx + _y.y * h * cy, _p.z + _x.z * w * cx + _y.z * h * cy);
        paint.push(typeof tone === 'number' ? tone : tone(t, cx, cy));
        if (i === n) continue;
        const k = i * sides;
        const j1 = (j + 1) % sides;
        index.push(k + j, k + j1, k + sides + j, k + j1, k + sides + j1, k + sides + j);
      }
    }
    for (let j = 1; j < sides - 1; j++) index.push(0, j + 1, j, n * sides, n * sides + j, n * sides + j + 1);
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('paint', new THREE.Float32BufferAttribute(paint, 1));
    geo.setIndex(index);
    if (!flat) geo.computeVertexNormals();
    const loose = geo.toNonIndexed();
    geo.dispose();
    geo = loose;
    if (flat) geo.computeVertexNormals();
    this.take(geo, (i) => geo.attributes.paint.getX(i));
    geo.dispose();
    return this;
  }

  public merge(other: Sculpt, m: THREE.Matrix4): this {
    _n.getNormalMatrix(m);
    const flip = m.determinant() < 0;
    for (let i = 0; i < other.tone.length; i++) {
      // Mirrored copies turn their triangles round
      const k = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      _p.fromArray(other.pos, k * 3).applyMatrix4(m);
      _t.fromArray(other.nor, k * 3).applyMatrix3(_n).normalize();
      this.pos.push(_p.x, _p.y, _p.z);
      this.nor.push(_t.x, _t.y, _t.z);
      this.tone.push(other.tone[k]);
    }
    return this;
  }

  public mirrored(part: Sculpt): this {
    return this.merge(part, _m.identity()).merge(part, new THREE.Matrix4().makeScale(-1, 1, 1));
  }

  /** `aOut` is the normal shared by everything meeting at a corner, so the drawn outline never tears open. */
  public build(): THREE.BufferGeometry {
    const count = this.tone.length;
    const sums = new Map<string, P3>();
    const key = (i: number) => [0, 1, 2].map((c) => Math.round(this.pos[i * 3 + c] * 500)).join();
    for (let i = 0; i < count; i++) {
      const k = key(i);
      const sum = sums.get(k) ?? [0, 0, 0];
      for (let c = 0; c < 3; c++) sum[c] += this.nor[i * 3 + c];
      sums.set(k, sum);
    }
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const sum = sums.get(key(i))!;
      const len = Math.hypot(...sum) || 1;
      out.push(sum[0] / len, sum[1] / len, sum[2] / len);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 3));
    geo.setAttribute('aTone', new THREE.Float32BufferAttribute(this.tone, 1));
    return geo;
  }
}

const sculpt = () => new Sculpt();

// ---------------------------------------------------------------- Weapons, point at the origin or grip at the origin, along +Y

function spear(wings: boolean): Sculpt {
  const s = sculpt()
    .sweep((t) => [0, -t * (wings ? 1.35 : 1.05), 0], (t) => [0.006 + 0.15 * Math.min(1, t * 1.7) * (t > 0.72 ? 1 - (t - 0.72) * 2.6 : 1), 0.05 * Math.min(1, t * 2) + 0.004], (_t, x) => (Math.abs(x) > 0.8 ? 1 : 0.1), { sides: 8, flat: true, up: [0, 0, 1], n: 12 })
    .sweep((t) => [0, -1 - t * 3.2, 0], (t) => [0.05 * (1 - t * 0.5), 0.05 * (1 - t * 0.5)], 0, { up: [0, 0, 1], n: 6 })
    .add(new THREE.TorusGeometry(0.13, 0.04, 6, 14), 0.5, [0, -1.06, 0], [Math.PI / 2, 0, 0]);
  if (wings) {
    const half = sculpt();
    for (let i = 0; i < 3; i++) half.add(feather(), i % 2 ? 0 : 1, [0.05, -1.45 - i * 0.05, 0], [0, 0, -0.5 - i * 0.34], [0.4, 0.62 - i * 0.12, 0.6]);
    return s.mirrored(half);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s.add(cone(0.055, 0.34, 4), 0.9, [Math.sin(a) * 0.16, -1.06 + Math.cos(a) * 0.16, 0], [0, 0, -a]);
  }
  return s.add(new THREE.TorusGeometry(0.19, 0.045, 6, 18), 0.6, [0, -1.06, 0]);
}

/** Long single-edged blade with a burning edge on +Z. */
function odachi(): Sculpt {
  const curve = (t: number): P3 => [0, t * 6, -0.55 * t * t];
  return sculpt()
    .sweep(curve, (t) => [0.055 * (1 - t * 0.5), 0.27 * (1 - Math.max(0, t - 0.86) * 7)], (_t, _x, y) => (y < -0.4 ? 1 : y > 0.4 ? -0.9 : 0), { n: 18, sides: 6, up: [0, 0, 1], flat: true })
    .add(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 8), -0.7);
}

function holySword(): Sculpt {
  const half = sculpt()
    .sweep((t) => [t * 0.95, 0.1 + 0.2 * t * t, 0], (t) => [0.11 * (1 - t * 0.5), 0.09], 0.1, { n: 6, sides: 4, flat: true })
    .add(ball(8), 0.8, [1, 0.32, 0], [0, 0, 0], 0.12);
  return sculpt()
    .sweep((t) => [0, 0.2 + t * 6.6, 0], (t) => [0.36 * Math.min(1, (1 - t) * 7) + 0.005, 0.09 * Math.min(1, (1 - t) * 7) + 0.004], (_t, x) => (Math.abs(x) > 0.95 ? 1 : 0), { n: 12, sides: 12, up: [0, 0, 1], flat: true })
    .add(box(0.16, 5.4, 0.2, 0.1), 1, [0, 3, 0])
    .mirrored(half)
    .add(ball(8), 0.9, [0, 0.12, 0], [0, 0, 0], [0.2, 0.24, 0.17])
    .add(new THREE.TorusGeometry(0.62, 0.045, 5, 28), 0.7, [0, 0.12, 0]);
}

/** Head of the titan's hammer, handle down through the origin, faces along Z. */
function hammer(): Sculpt {
  const s = sculpt()
    .add(box(1.15, 1.15, 1.9, 0.16), -0.35)
    .add(box(1.4, 1.4, 0.42, 0.2), 0, [0, 0, 0.95])
    .add(box(1.4, 1.4, 0.42, 0.2), 0, [0, 0, -0.95])
    .add(new THREE.CylinderGeometry(0.16, 0.13, 3.2, 8), -0.6, [0, -1.9, 0]);
  for (const x of [-1, 1]) {
    s.add(box(0.05, 0.12, 1.2), 1, [x * 0.585, 0.2, 0], [0.35, 0, 0]).add(box(0.05, 0.12, 1), 1, [x * 0.585, -0.2, 0.1], [-0.5, 0, 0]);
    s.add(box(0.9, 0.9, 0.06), 1, [0, 0, x * 1.15]);
  }
  return s;
}

/** The reaper's scythe grown past human size: handle along Y, blade sweeping towards +Z. */
function scythe(): Sculpt {
  return sculpt()
    .sweep((t) => [0, -3 + t * 5, 0.12 * Math.sin(t * 5)], () => [0.055, 0.055], -0.8, { n: 10, up: [0, 0, 1] })
    .sweep(
      (t) => [0, 2 + 0.75 * bump(t * 0.75), -0.35 + t * 3.1 - 0.2 * t * t],
      (t) => [0.05 * (1 - t * 0.7), 0.52 * (1 - t) ** 0.7 * Math.min(1, 0.25 + t * 5) + 0.01],
      (_t, _x, y) => (y < -0.3 ? 1 : y > 0.4 ? -0.9 : 0), { n: 18, sides: 6, flat: true }
    )
    .add(ball(8), -0.9, [0, 2, -0.1], [0, 0, 0], [0.16, 0.24, 0.24]);
}

function shield(): Sculpt {
  const s = sculpt()
    .add(new THREE.SphereGeometry(1, 24, 6, 0, Math.PI * 2, 0, 1.1).rotateX(Math.PI / 2), 0, [0, 0, -0.3], [0, 0, 0], [0.92, 0.92, 0.42])
    .add(new THREE.TorusGeometry(0.86, 0.1, 6, 28), 0.45, [0, 0, -0.1])
    .add(ball(10), 0.9, [0, 0, 0.12], [0, 0, 0], [0.2, 0.2, 0.1]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    s.add(cone(0.07, i % 2 ? 0.32 : 0.46, 4), 0.8, [Math.sin(a) * 0.24, Math.cos(a) * 0.24, 0.07], [0, 0, -a], [1, 1, 0.5]);
  }
  return s;
}

// ---------------------------------------------------------------- Light and air

/** One side of a full moon broken along its middle, in the XY plane with a radius of 1. */
function moonHalf(side: 1 | -1): Sculpt {
  const s = sculpt().add(new THREE.CylinderGeometry(1, 1, 0.05, 36, 1, false, -Math.PI / 2, Math.PI), 0.66, [0, 0, 0], [(-side * Math.PI) / 2, 0, 0]);
  const craters: P3[] = side > 0 ? [[-0.42, 0.42, 0.2], [0.28, 0.3, 0.13], [0.1, 0.7, 0.1], [0.6, 0.55, 0.08], [-0.12, 0.2, 0.08]] : [[0.36, -0.44, 0.24], [-0.3, -0.26, 0.14], [-0.5, -0.6, 0.1], [0.02, -0.74, 0.08], [0.74, -0.22, 0.08]];
  for (const [x, y, r] of craters) s.add(new THREE.CylinderGeometry(r, r, 0.07, 16), 0.33, [x, y, 0], [Math.PI / 2, 0, 0]);
  return s;
}

/** Solid slice of air heading for +Z, outer edge at radius 1. */
function crescent(): Sculpt {
  const at = (t: number) => (t - 0.5) * 2.7;
  return sculpt().sweep(
    (t) => [Math.sin(at(t)) * (1 - 0.13 * bump(t)), 0, Math.cos(at(t)) * (1 - 0.13 * bump(t))],
    (t) => [0.15 * bump(t) ** 1.2 + 0.002, 0.035 * bump(t) + 0.002],
    (_t, x) => (x < -0.8 ? 1 : x > 0.8 ? -0.7 : x < 0 ? 0.45 : 0), { n: 24, sides: 8 }
  );
}

/** Lens of light along X, one metre long. */
const slash = () => sculpt().sweep((t) => [t - 0.5, 0, 0], (t) => [0.014 * bump(t) ** 0.7 + 0.0005, 0.014 * bump(t) ** 0.7 + 0.0005], 1, { n: 12, sides: 5 });

/** Bands of wind winding up a funnel one metre high and one wide at the top. */
function tornado(): Sculpt {
  const s = sculpt();
  for (let b = 0; b < 4; b++) {
    const turn = (b / 4) * Math.PI * 2;
    s.sweep(
      (t) => {
        const a = turn + t * 6.6;
        const r = 0.16 + 0.84 * t ** 1.3;
        return [Math.cos(a) * r, t, Math.sin(a) * r];
      },
      (t) => [0.012 + 0.03 * t, 0.075 * bump(t * 0.96 + 0.02)], b % 2 ? 0.4 : 0, { n: 40, sides: 4 }
    );
  }
  return s;
}

function bolt(): Sculpt {
  const zig = [0, 0.5, -0.25, 0.62, 0.05, 0.5, -0.12, 0.2];
  const line = (scale: number) => (t: number): P3 => {
    const k = t * (zig.length - 1);
    const i = Math.min(zig.length - 2, Math.floor(k));
    return [(zig[i] + (zig[i + 1] - zig[i]) * (k - i)) * scale, t, 0];
  };
  return sculpt()
    .sweep((t) => { const [x, y] = line(0.75)(t); return [x, y * 8, 0]; }, (t) => [0.04 + 0.13 * t, 0.05], 1, { n: 28, sides: 4, up: [0, 0, 1], flat: true })
    .sweep((t) => { const [x, y] = line(1)(t); return [0.35 + x + t * 1.1, 4.6 - y * 2.4, 0]; }, (t) => [0.08 * (1 - t) + 0.01, 0.03], 0.9, { n: 21, sides: 4, up: [0, 0, 1], flat: true })
    .sweep((t) => { const [x, y] = line(0.8)(t); return [0.1 + x - t * 1.2, 3 - y * 1.8, 0]; }, (t) => [0.07 * (1 - t) + 0.01, 0.03], 0.9, { n: 21, sides: 4, up: [0, 0, 1], flat: true });
}

/** Impact star in the XY plane, longest ray about 1. */
function burst(): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    s.add(cone(0.13, 0.55 + ((i * 7) % 5) * 0.12, 4), i % 3 ? 1 : 0.3, [0, 0, 0], [0, 0, a], [1, 1, 0.25]);
  }
  return s;
}

/** Splash of a heavy blow: spikes thrown outwards around a circle of radius 1. */
function crown(): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + ((i * 5) % 3) * 0.05;
    const tall = 0.4 + ((i * 7) % 5) * 0.12;
    s.add(cone(0.1, tall, 4), i % 2 ? 0 : 0.8, [Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86], [0.75, a, 0], [1.3, 1, 0.5]);
  }
  return s;
}

const feather = () => {
  const s = sculpt()
    .sweep((t) => [0.1 * t * t, t, 0], (t) => [0.13 * bump(0.08 + t * 0.92) ** 0.7 + 0.004, 0.018], (t) => (t > 0.75 ? -0.35 : 0.5), { n: 9, sides: 4, up: [0, 0, 1], flat: true });
  return s.build();
};

/** Open wing in the XY plane, shoulder at the origin, reaching about 3.4 along +X. */
function wing(): Sculpt {
  const s = sculpt();
  const arm = (t: number): P3 => [t * 1.9, 0.95 * Math.sin(t * 2.1), -0.06 * t];
  for (let row = 0; row < 2; row++) {
    const n = row ? 9 : 13;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const [x, y] = arm(0.08 + t * 0.92);
      const long = (row ? 0.75 : 1.35) + t * (row ? 0.35 : 0.8);
      s.add(feather(), row ? 0.75 : 0.35, [x, y, row * 0.05 + i * 0.004], [0, 0, -2.95 + t * 1.75], [1.5, long, 1]);
    }
  }
  return s.sweep(arm, (t) => [0.13 * (1 - t * 0.6), 0.09 * (1 - t * 0.5)], 0.7, { n: 10, sides: 6, up: [0, 0, 1] });
}

// ---------------------------------------------------------------- Bodies

/** Clenched fist striking along +Z, about one metre across, with the forearm trailing behind. */
function fist(forearm: number): Sculpt {
  const s = sculpt().add(box(0.92, 0.74, 0.6, 0.3), 0, [0, 0.02, -0.12]).add(box(0.84, 0.46, 0.5, 0.1), -0.5, [0, 0.04, 0.32]);
  for (let i = 0; i < 4; i++) {
    const x = -0.345 + i * 0.23;
    const y = i === 0 || i === 3 ? -0.03 : 0.02;
    // First joint out from the knuckle, second folded down in front, third tucked back under
    s.add(box(0.222, 0.27, 0.62, 0.34), 0.1, [x, 0.25 + y, 0.34], [0.06, 0, 0]);
    s.add(box(0.214, 0.52, 0.27, 0.34), 0, [x, 0.03 + y, 0.56]);
    s.add(box(0.2, 0.2, 0.36, 0.34), -0.35, [x, -0.2 + y, 0.4]);
    s.add(ball(8), 0.7, [x, 0.39 + y, 0.1], [0, 0, 0], 0.09);
  }
  return s
    .add(box(0.6, 0.24, 0.27, 0.36), 0.05, [-0.2, -0.3, 0.56], [0, 0.14, 0.24])
    .sweep((t) => [0, 0, -0.35 - t * forearm], (t) => [0.32 + 0.12 * bump(t * 0.8), 0.31 + 0.1 * bump(t * 0.8)], (t) => (t > 0.85 ? 0.5 : -0.05), { n: 8, sides: 10 })
    .add(new THREE.TorusGeometry(0.4, 0.09, 6, 16), 0.8, [0, 0, -0.55])
    .add(new THREE.TorusGeometry(0.41, 0.05, 6, 16), 0.8, [0, 0, -0.78]);
}

/** Long body for the serpent shader: nose at +Z, everything behind z = 0 bends along the path. */
function dragon(): Sculpt {
  const LEN = 11;
  const girth = (t: number) => 0.36 * (0.72 + 0.45 * bump(t * 0.8 + 0.1)) * (1 - t ** 2.2) + 0.012;
  const half = sculpt()
    .sweep((t) => [0.16 + 0.24 * t, 0.3 + 0.4 * t - 0.12 * t * t, 0.1 - 0.95 * t], (t) => [0.065 * (1 - t) + 0.008, 0.065 * (1 - t) + 0.008], 0.8, { n: 8 })
    .sweep((t) => [0.27 + 0.1 * t, 0.52 + 0.28 * t, -0.4 + 0.05 * t], (t) => [0.04 * (1 - t) + 0.006, 0.04 * (1 - t) + 0.006], 0.8, { n: 4, up: [0, 0, 1] })
    .sweep((t) => [0.2 + 0.45 * t + 0.1 * Math.sin(t * 7), 0.02 + 0.3 * Math.sin(t * 4), 0.95 - 1.7 * t], (t) => [0.028 * (1 - t) + 0.006, 0.028 * (1 - t) + 0.006], 0.9, { n: 14, sides: 4 })
    .add(ball(8), 1, [0.21, 0.2, 0.42], [0, 0, 0.4], [0.055, 0.075, 0.12])
    .sweep((t) => [0.16 + 0.08 * bump(t), 0.29 - 0.03 * t, 0.2 + 0.45 * t], (t) => [0.08 * bump(t * 0.8 + 0.15), 0.06], -0.6, { n: 6 });
  for (let i = 0; i < 5; i++) {
    half.add(cone(0.1, 0.62 - i * 0.04, 4), i % 2 ? 0.7 : 0.3, [0.24, 0.24 - i * 0.12, -0.02], [-1.9, 0.5, 0], [1, 1, 0.6]);
    half.add(cone(0.028, 0.13, 4), 1, [0.13, -0.03, 0.55 + i * 0.09], [Math.PI, 0, 0]);
  }
  const head = sculpt()
    .sweep((t) => [0, 0.1 + 0.02 * bump(t), 0.02 + t * 1.06], (t) => [0.3 - 0.15 * t + 0.03 * bump(t * 2), 0.22 - 0.1 * t], (_t, _x, y) => (y > 0.7 ? -0.3 : 0), { n: 10, sides: 12 })
    .sweep((t) => [0, -0.14 - 0.24 * t, 0.05 + t * 0.85], (t) => [0.22 - 0.11 * t, 0.075], 0, { n: 6, sides: 8 })
    .add(ball(8), 0.4, [0, 0.24, 1.02], [0, 0, 0], [0.14, 0.09, 0.1])
    .mirrored(half);
  const s = sculpt()
    .merge(head, new THREE.Matrix4().makeScale(1.55, 1.55, 1.45))
    .sweep((t) => [0, 0, -t * LEN], (t) => [girth(t), girth(t)], (t, _x, y) => (y < -0.7 ? (Math.floor(t * 64) % 2 ? 0.7 : 0.35) : y > 0.6 ? -0.5 : 0), { n: 64, sides: 12 });
  for (let i = 0; i < 26; i++) {
    const t = i / 27;
    s.add(cone(0.13, 0.42 * (1 - t * 0.7), 4), i % 2 ? 0.55 : 0.9, [0, girth(t) * 0.85, -t * LEN - 0.1], [-0.75, 0, 0], [0.4, 1, 1.3]);
  }
  for (let i = 0; i < 5; i++) s.add(cone(0.08, 0.8, 4), 0.7, [0, 0, -LEN + 0.15], [-Math.PI / 2 + (i - 2) * 0.35, 0, 0], [0.5, 1, 1]);
  return s;
}

/** Winged fire drake for the serpent shader; wings are set at 1.2 m behind the skull. */
function wyvern(): Sculpt {
  const girth = (t: number) => 0.33 * (0.55 + 0.75 * bump(t * 1.25 + 0.05)) * (1 - t ** 1.6) + 0.015;
  const half = sculpt()
    .sweep((t) => [0.15 + 0.2 * t, 0.24 + 0.16 * t, 0.12 - 0.85 * t], (t) => [0.07 * (1 - t) + 0.008, 0.07 * (1 - t) + 0.008], -0.8, { n: 6 })
    .sweep((t) => [0.2 + 0.2 * t, 0.06 - 0.02 * t, 0.05 - 0.5 * t], (t) => [0.05 * (1 - t) + 0.008, 0.05 * (1 - t) + 0.008], -0.8, { n: 5 })
    .add(ball(8), 1, [0.19, 0.16, 0.36], [0, 0, 0.5], [0.05, 0.06, 0.12])
    // Shoulder to wrist, then the fingers
    .sweep((t) => [0.15 + 1.35 * t, 0.15 + 0.75 * t, -1.2 + 0.45 * Math.sin(t * 2.4)], (t) => [0.11 - 0.05 * t, 0.11 - 0.05 * t], -0.4, { n: 8, up: [0, 0, 1] });
  const tips: P3[] = [[3.7, 0.95, -1.15], [3.3, 0.6, -2.4], [2.3, 0.35, -3.05], [1.1, 0.12, -2.9]];
  const wrist: P3 = [1.5, 0.9, -0.9];
  for (const tip of tips) {
    half.sweep((t) => [0, 1, 2].map((c) => wrist[c] + (tip[c] - wrist[c]) * t + (c === 1 ? 0.16 * bump(t) : 0)) as P3, (t) => [0.05 * (1 - t) + 0.008, 0.05 * (1 - t) + 0.008], -0.5, { n: 6, sides: 5 });
  }
  // Membrane between the fingers, scalloped along the back
  const sheet: number[] = [];
  const edge: P3[] = [...tips, [0.15, 0.1, -2.6]];
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i];
    const b = edge[i + 1];
    const mid = [0, 1, 2].map((c) => (a[c] + b[c]) / 2 + (wrist[c] - (a[c] + b[c]) / 2) * 0.22) as P3;
    sheet.push(...wrist, ...a, ...mid, ...wrist, ...mid, ...b);
  }
  sheet.push(...wrist, ...edge[4], 0.15, 0.15, -1.1);
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(sheet, 3));
  top.computeVertexNormals();
  const under = top.clone();
  const p = under.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1));
    p.setXYZ(i + 1, x, y, z);
  }
  under.computeVertexNormals();
  half.add(top, 1).add(under, 1, [0, -0.012, 0]);
  const s = sculpt()
    .sweep((t) => [0, 0, -t * 5.4], (t) => [girth(t), girth(t)], (_t, _x, y) => (y < -0.6 ? 0.8 : y > 0.6 ? -0.6 : 0), { n: 34, sides: 9 })
    .sweep((t) => [0, 0.07, t * 1.02], (t) => [0.25 - 0.15 * t, 0.19 - 0.12 * t], (_t, _x, y) => (y > 0.7 ? -0.4 : 0), { n: 8, sides: 9 })
    .sweep((t) => [0, -0.12 - 0.27 * t, 0.03 + t * 0.8], (t) => [0.18 - 0.11 * t, 0.06], 0, { n: 6, sides: 7 })
    .mirrored(half)
    .add(cone(0.24, 0.6, 4), -0.5, [0, 0, -5.35], [-Math.PI / 2, 0, 0], [1, 1, 0.3]);
  for (let i = 0; i < 12; i++) s.add(cone(0.09, 0.3, 4), -0.6, [0, girth(i / 13) * 0.85, -(i / 13) * 5.4 - 0.1], [-0.8, 0, 0], [0.4, 1, 1.2]);
  return s;
}

/** Soul for the serpent shader: hollow eyes, open mouth, a tail of cold fire. */
function wisp(): Sculpt {
  return sculpt()
    .sweep((t) => [0.04 * Math.sin(t * 7), 0.07 * Math.sin(t * 8), 0.28 - t * 1.45], (t) => [0.27 * Math.sqrt(bump(t * 0.75 + 0.02)) * (1 - t) ** 0.6 + 0.004, 0.28 * Math.sqrt(bump(t * 0.75 + 0.02)) * (1 - t) ** 0.6 + 0.004], (t) => (t < 0.35 ? 0.4 : 0), { n: 18, sides: 8 })
    .add(ball(8), -1, [0.15, 0.08, 0.1], [0, 0, -0.3], [0.09, 0.09, 0.1])
    .add(ball(8), -1, [-0.15, 0.08, 0.1], [0, 0, 0.3], [0.09, 0.09, 0.1])
    .add(ball(8), -1, [0, -0.12, 0.17], [0, 0, 0], [0.07, 0.11, 0.09]);
}

/** Head and shaggy shoulders of the bear, jaws open, facing +Z, about 3 m wide. */
function bear(): Sculpt {
  const half = sculpt()
    .add(ball(12), -0.35, [0.56, 0.72, -0.2], [0, 0, -0.5], [0.2, 0.24, 0.12])
    // Eye under a heavy brow
    .add(ball(8), 1, [0.35, 0.29, 0.67], [0, 0.4, 0.5], [0.18, 0.07, 0.09])
    .sweep((t) => [0.1 + 0.48 * t, 0.34 + 0.24 * t, 0.84 - 0.36 * t], (t) => [0.12 * bump(0.15 + t * 0.8), 0.1 * bump(0.15 + t * 0.8)], -0.6, { n: 6 })
    // Lip drawn up from the teeth
    .sweep((t) => [0.3 + 0.1 * t, -0.12 + 0.02 * t, 1.3 - 0.95 * t], () => [0.06, 0.09], -0.5, { n: 5 })
    .add(cone(0.085, 0.46, 6), 1, [0.22, -0.12, 1.32], [Math.PI, 0, 0])
    .add(cone(0.075, 0.4, 6), 1, [0.19, -0.76, 1.12], [0.1, 0, 0]);
  for (let i = 0; i < 4; i++) half.add(cone(0.045, 0.2, 5), 1, [0.29, -0.14, 1.12 - i * 0.16], [Math.PI, 0, 0]).add(cone(0.04, 0.17, 5), 1, [0.25, -0.68, 0.98 - i * 0.15]);
  const fur = (x: number, y: number, z: number, size: number, lean: number, out: number, tone: number) =>
    half.add(cone(0.3, 1.25, 4), tone, [x, y, z], [-lean, 0, -out], [size, size, size * 0.55]);
  // Cheeks and crest, then the mane laid in rows down over the shoulders
  for (let i = 0; i < 7; i++) fur(0.62 - 0.05 * Math.abs(i - 2), 0.75 - i * 0.24, 0.05, 0.62, 1.2, 0.5 + i * 0.32, i % 2 ? -0.35 : 0);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 6; i++) {
      const a = 0.2 + i * 0.42;
      const r = 0.5 + row * 0.36;
      fur(Math.sin(a) * r, 0.45 - row * 0.38 + Math.cos(a) * r * 0.8, -0.35 - row * 0.32, 0.8 + row * 0.12, 1.35 - row * 0.1, a, (i + row) % 3 ? -0.35 : 0);
    }
  }
  for (let i = 0; i < 9; i++) fur(0.6 + 0.13 * ((i * 5) % 4), -0.4 - (i % 5) * 0.3, -1.2 - (i % 3) * 0.3, 1.15, 1.5, 1.2 + (i % 5) * 0.32, i % 2 ? -0.35 : -0.7);
  return sculpt()
    .add(ball(20), 0, [0, 0.14, 0], [0, 0, 0], [0.74, 0.7, 0.8])
    .sweep((t) => [0, 0.16 - 0.08 * t, 0.45 + 1.02 * t], (t) => [0.42 - 0.17 * t, 0.36 - 0.15 * t], 0, { n: 8, sides: 14 })
    .add(ball(10), -1, [0, 0.16, 1.47], [0, 0, 0], [0.19, 0.12, 0.1])
    .sweep((t) => [0, -0.62 - 0.22 * t, 0.2 + 1.02 * t], (t) => [0.36 - 0.13 * t, 0.15 - 0.03 * t], -0.1, { n: 6, sides: 12 })
    .add(ball(12), -1, [0, -0.38, 0.72], [0.12, 0, 0], [0.3, 0.32, 0.52])
    .sweep((t) => [0, -0.66 - 0.1 * t, 0.4 + 0.7 * t], (t) => [0.17 - 0.05 * t, 0.05], 0.4, { n: 4, sides: 8 })
    .add(ball(14), -0.5, [0, -0.75, -1.2], [0, 0, 0], [1, 0.95, 0.85])
    .mirrored(half);
}

/** Bear paw with its claws, striking along -Y with the claws towards +Z. */
function paw(): Sculpt {
  const s = sculpt()
    .add(ball(10), 0, [0, 0.1, 0], [0, 0, 0], [0.55, 0.36, 0.6])
    .sweep((t) => [0, 0.2 + t * 1.8, -0.1 - t * 0.9], (t) => [0.4 + 0.12 * t, 0.36 + 0.12 * t], (t) => (t > 0.8 ? -0.6 : -0.1), { n: 6, sides: 9, up: [0, 0, 1] });
  // Fur standing off the forearm, longest where the arm fades out
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4;
    const t = 0.35 + (i / 18) * 0.75;
    s.add(cone(0.17, 0.55 + t * 0.6, 4), i % 3 ? -0.35 : 0, [Math.cos(a) * 0.42, 0.3 + t * 1.8, -0.1 - t * 0.9 + Math.sin(a) * 0.38], [-0.5 - Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.45], [1, 1, 0.6]);
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.23;
    s.add(ball(8), 0.1, [x, 0, 0.45 - Math.abs(i - 2) * 0.06], [0, 0, 0], [0.15, 0.2, 0.22])
      .sweep((t) => [x * (1 + t * 0.25), 0.06 - 0.32 * t * t, 0.55 + 0.42 * t], (t) => [0.055 * (1 - t) + 0.006, 0.075 * (1 - t) + 0.006], 1, { n: 6, sides: 5 });
  }
  return s;
}

/** Bust of the jackal god, facing +Z, ears about 2.2 above the chin. */
function jackal(): Sculpt {
  const half = sculpt()
    .sweep((t) => [0.27 + 0.16 * t, 0.5 + 1.25 * t, -0.12], (t) => [0.05, 0.2 * bump(0.22 + t * 0.78) ** 0.8 + 0.005], (_t, x) => (x > 0.2 ? 0.1 : -1), { n: 10, sides: 6 })
    .add(ball(8), 1, [0.24, 0.25, 0.42], [0, 0.2, 0.3], [0.09, 0.05, 0.15])
    .add(box(0.05, 0.035, 0.42, 0.3), 0.8, [0.31, 0.22, 0.2], [0, 0, 0.3])
    // Folds of the headcloth
    .sweep((t) => [0.46 + 0.22 * bump(t), 0.45 - 1.65 * t, -0.12 + 0.35 * t], (t) => [0.24, 0.24 + 0.1 * t], (t) => (Math.floor(t * 12.01) % 2 ? 0.45 : -1), { n: 36, sides: 10, up: [0, 0, 1] })
    .add(ball(14), -1, [0.95, -1.62, -0.2], [0, 0, 0.2], [0.62, 0.5, 0.5])
    .add(box(0.5, 0.36, 0.72, 0.3), 0.65, [1.05, -1.38, -0.2], [0, 0, -0.35]);
  const s = sculpt()
    .add(ball(16), -1, [0, 0.2, 0], [0, 0, 0], [0.46, 0.46, 0.52])
    .sweep((t) => [0, 0.14 - 0.16 * t, 0.2 + 1.15 * t], (t) => [0.34 - 0.21 * t, 0.29 - 0.16 * t], -1, { n: 8, sides: 12 })
    .add(ball(14), -1, [0, -1.5, -0.2], [0, 0, 0], [1.05, 0.62, 0.5])
    .add(ball(8), -1, [0, 0.02, 1.36], [0, 0, 0], [0.11, 0.08, 0.08])
    .add(box(0.2, 0.035, 0.95), 0.3, [0, -0.13, 0.75], [0.14, 0, 0])
    .sweep((t) => [0, -0.1 - 1.2 * t, -0.15], () => [0.36, 0.36], -1, { n: 3, sides: 12, up: [0, 0, 1] })
    .add(box(0.98, 0.1, 0.3, 0.3), 0.4, [0, 0.58, 0.3])
    .add(cone(0.09, 0.42, 5), 0.7, [0, 0.58, 0.46], [0.35, 0, 0])
    .mirrored(half);
  for (let i = 0; i < 4; i++) s.add(new THREE.TorusGeometry(0.5 + i * 0.16, 0.085, 5, 22), i % 2 ? -0.3 : 0.8, [0, -1.02 - i * 0.11, 0.02], [Math.PI / 2, 0, 0], [1, 0.75, 1]);
  return s;
}

// ---------------------------------------------------------------- Built things, standing on y = 0

function gallows(): Sculpt {
  const half = sculpt()
    .add(box(0.3, 5, 0.42, 0.1), -0.2, [1.35, 2.5, 0])
    .add(box(0.07, 4.6, 0.14), 1, [1.19, 2.4, 0])
    .add(box(0.62, 0.42, 1.3, 0.2), -0.5, [1.4, 0.18, 0])
    .add(box(0.16, 1.5, 0.16), -0.5, [1.4, 0.7, 0.42], [-0.6, 0, 0])
    .add(box(0.16, 1.5, 0.16), -0.5, [1.4, 0.7, -0.42], [0.6, 0, 0])
    .add(cone(0.24, 0.75, 4), -0.4, [1.35, 5, 0]);
  return sculpt()
    .mirrored(half)
    .add(box(3.2, 0.38, 0.5, 0.1), -0.3, [0, 4.85, 0])
    .add(ball(10), -0.33, [0, 5.12, 0.1], [0, 0, 0], [0.3, 0.33, 0.28])
    .add(ball(6), 1, [0.11, 5.12, 0.33], [0, 0, 0], [0.07, 0.09, 0.07])
    .add(ball(6), 1, [-0.11, 5.12, 0.33], [0, 0, 0], [0.07, 0.09, 0.07]);
}

/** Slanted blade of the guillotine, lowest corner at the origin's height. */
function guillotine(): Sculpt {
  const outline = (grow: number, low: number) => {
    const s = new THREE.Shape();
    s.moveTo(-1.16 - grow, low + 0.75);
    s.lineTo(1.16 + grow, low);
    s.lineTo(1.16 + grow, 1.75);
    s.lineTo(-1.16 - grow, 1.75);
    return s;
  };
  return sculpt()
    .add(new THREE.ExtrudeGeometry(outline(0, 0.2), { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06), 0)
    .add(new THREE.ExtrudeGeometry(outline(0, 0), { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015), 1)
    .add(box(2.5, 0.42, 0.34, 0.12), -0.7, [0, 1.85, 0])
    .add(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), -0.6, [0, 3.2, 0]);
}

function balance(): Sculpt {
  return sculpt()
    .add(new THREE.CylinderGeometry(0.09, 0.13, 3.9, 8), 0, [0, 1.95, 0])
    .add(new THREE.CylinderGeometry(0.45, 0.75, 0.3, 10), -0.2, [0, 0.15, 0])
    .add(new THREE.TorusGeometry(0.2, 0.06, 6, 14), 0.8, [0, 2.6, 0], [Math.PI / 2, 0, 0])
    .add(ball(10), 0.9, [0, 4.1, 0], [0, 0, 0], 0.24)
    .add(cone(0.1, 0.5, 6), 0.7, [0, 4.25, 0]);
}

/** Arms of the scales, pivot at the origin, 2 m to either side. */
function beam(): Sculpt {
  const half = sculpt()
    .sweep((t) => [t * 2, 0.24 * bump(t) - 0.02, 0], (t) => [0.1 * (1 - t * 0.5), 0.1 * (1 - t * 0.5)], 0.15, { n: 10 })
    .add(new THREE.TorusGeometry(0.12, 0.04, 5, 12), 0.8, [2, -0.02, 0]);
  return sculpt().mirrored(half);
}

function pan(): Sculpt {
  const s = sculpt()
    .add(new THREE.SphereGeometry(0.8, 18, 5, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4), 0, [0, -1.3, 0], [0, 0, 0], [1, 0.75, 1])
    .add(new THREE.TorusGeometry(0.77, 0.06, 6, 20), 0.8, [0, -1.48, 0], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    s.sweep((t) => [Math.cos(a) * 0.76 * t, -1.48 * t, Math.sin(a) * 0.76 * t], () => [0.022, 0.022], -0.5, { n: 2, sides: 4, up: [0, 0, 1] });
  }
  return s;
}

function obelisk(): Sculpt {
  const s = sculpt()
    .add(new THREE.CylinderGeometry(0.62, 0.95, 4.6, 4).rotateY(Math.PI / 4), -0.15, [0, 2.3, 0])
    .add(new THREE.CylinderGeometry(0.02, 0.64, 0.95, 4).rotateY(Math.PI / 4), 0.9, [0, 5.07, 0])
    .add(box(1.75, 0.35, 1.75), 0.3, [0, 0.17, 0]);
  for (let side = 0; side < 4; side++) {
    const a = (side / 4) * Math.PI * 2;
    for (let i = 0; i < 6; i++) {
      const y = 0.95 + i * 0.58;
      const out = 0.672 - (y / 4.6) * 0.233 + 0.01;
      const wide = i % 3 === 0 ? 0.42 : i % 3 === 1 ? 0.14 : 0.3;
      s.add(box(wide, i % 3 === 1 ? 0.34 : 0.12, 0.05), 1, [Math.sin(a) * out, y, Math.cos(a) * out], [0, a, 0]);
    }
  }
  return s;
}

// ---------------------------------------------------------------- What the elements throw up, standing on y = 0

/** A breaker about to curl over, heading for +Z: 2 m high and 2 m wide, with claws of foam along its crest. */
function breakerWave(): Sculpt {
  const crest = (t: number): P3 => {
    const a = -0.35 + t * 3.3;
    return t < 0.5
      ? [0, t * 2.9, -0.95 + 1.1 * t ** 1.4]
      : [0, 1.45 + 0.5 * Math.sin((a - 1.3) * 1.15), -0.53 + (t - 0.5) * 2.35];
  };
  const s = sculpt().sweep(
    crest, (t) => [0.42 * (1 - t) ** 0.8 + 0.05, 1.05 - 0.28 * t],
    (t, x, y) => (t > 0.9 ? 1 : x > 0.15 && Math.abs(Math.sin(y * 7 + t * 2)) > 0.72 ? 0.6 : x < -0.2 ? -0.55 : 0),
    { n: 18, sides: 26, up: [1, 0, 0] }
  );
  // Lip breaking up into a few heavy drops, foam boiling along it and round the foot
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.27;
    const long = 0.26 + ((i * 5) % 4) * 0.05;
    s.sweep((t) => [x * (1 + 0.1 * t), 1.74 - long * 1.5 * t * t, 0.6 + long * t], (t) => [0.15 * (1 - t) ** 0.6 + 0.004, 0.15 * (1 - t) ** 0.6 + 0.004], (t) => (t > 0.6 ? 0.45 : 1), { n: 5, sides: 6 });
    s.add(ball(6), 0.45, [x * 1.15, 1.6 - long * 1.9, 0.72 + long], [0, 0, 0], [0.045, 0.07, 0.045]);
  }
  for (let i = 0; i < 13; i++) s.add(ball(7), i % 4 === 2 ? 0.45 : 1, [(i - 6) * 0.145, 1.83 - Math.abs(i - 6) * 0.03 + (i % 2) * 0.08, 0.3 + (i % 3) * 0.17], [0, 0, 0], 0.15 + ((i * 3) % 4) * 0.025);
  for (let i = 0; i < 7; i++) s.add(ball(7), i % 3 === 1 ? 0.45 : 1, [(i - 3) * 0.33, 0.05, 0.3 - Math.abs(i - 3) * 0.1 + (i % 2) * 0.12], [0, 0, 0], [0.24, 0.13 + (i % 2) * 0.04, 0.2]);
  return s;
}

/** Molten rock thrown up 2 m high: licking tongues round a white-hot heart. */
function eruption(): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const out = i === 0 ? 0 : 0.2 + (i % 3) * 0.09;
    const tall = i === 0 ? 2 : 1.75 - (i % 4) * 0.27 - out * 0.7;
    s.sweep(
      (t) => [Math.cos(a) * out * (1 + 1.1 * t * t) + 0.1 * Math.sin(t * 6 + i), t * tall, Math.sin(a) * out * (1 + 1.1 * t * t) + 0.1 * Math.cos(t * 5 + i)],
      (t) => [(0.24 - (i % 3) * 0.02) * (1 - t) ** 0.75 * (0.75 + 0.6 * bump(t * 1.6)) + 0.004, (0.24 - (i % 3) * 0.02) * (1 - t) ** 0.75 * (0.75 + 0.6 * bump(t * 1.6)) + 0.004],
      (t) => (t < 0.34 ? 1 : t < 0.55 ? 0.4 : t > 0.84 ? -0.4 : 0), { n: 12, sides: 7, up: [0, 0, 1] }
    );
  }
  for (let i = 0; i < 6; i++) s.add(ball(6), i % 2 ? 1 : 0, [Math.cos(i * 1.9) * (0.5 + (i % 3) * 0.13), 1.05 + (i % 4) * 0.24, Math.sin(i * 1.9) * 0.55], [0, 0, 0], [0.07, 0.1, 0.07]);
  return s;
}

/** Heap of storm cloud about 3 m across, lit from below. */
function thundercloud(): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const r = 1.25 * Math.sqrt(i / 13);
    const size = 0.72 - r * 0.24 + (i % 3) * 0.08;
    s.add(ball(10), i % 3 === 0 ? 0.33 : i % 3 === 1 ? 0 : -0.4, [Math.cos(a) * r, 0.25 * (i % 2) - r * 0.08, Math.sin(a) * r * 0.8], [0, 0, 0], [size, size * 0.66, size]);
  }
  return s;
}

/** Column of broken basalt 2 m high, overgrown on top, veins of light in its foot. */
function crag(): Sculpt {
  const s = sculpt();
  const posts: [number, number, number, number][] = [[0, 0, 2, 0.38], [0.45, 0.14, 1.55, 0.3], [-0.42, 0.2, 1.3, 0.32], [0.14, -0.46, 1.65, 0.28], [-0.28, -0.36, 1.05, 0.28], [0.12, 0.5, 0.95, 0.27], [0.62, -0.28, 0.75, 0.25], [-0.68, -0.08, 0.62, 0.23]];
  posts.forEach(([x, z, tall, r], i) => {
    const lean: P3 = [z * 0.28, i * 1.3, -x * 0.28];
    s.add(new THREE.CylinderGeometry(r * 0.82, r * 1.08, tall, 6), i % 2 ? -0.32 : 0, [x * 1.1, tall / 2 - 0.05, z * 1.1], lean)
      .add(new THREE.CylinderGeometry(r * 0.5, r * 0.88, 0.13, 6), 1, [x * 1.1 + x * 0.28 * tall * 0.5, tall - 0.03, z * 1.1 + z * 0.28 * tall * 0.5], lean);
  });
  for (let i = 0; i < 9; i++) s.add(new THREE.DodecahedronGeometry(1), i % 3 ? -0.4 : 0.1, [Math.cos(i * 0.7) * (0.85 + (i % 2) * 0.16), 0.07, Math.sin(i * 0.7) * (0.85 + (i % 2) * 0.16)], [i, i * 2, 0], [0.2, 0.14, 0.17]);
  return s;
}

/** Water thrown up by something heavy: fat drops leaning outwards from a ring of foam, radius and height about 1. */
function surf(): Sculpt {
  const s = sculpt();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tall = 0.5 + ((i * 7) % 5) * 0.12;
    const out = 0.62 + (i % 2) * 0.1;
    s.sweep((t) => [Math.cos(a) * (out + 0.42 * t * t), t * tall, Math.sin(a) * (out + 0.42 * t * t)], (t) => [0.13 * (1 - t) ** 0.8 + 0.004, 0.13 * (1 - t) ** 0.8 + 0.004], (t) => (t > 0.6 ? 1 : 0), { n: 5, sides: 6, up: [0, 0, 1] })
      .add(ball(6), i % 3 ? 1 : 0, [Math.cos(a) * (out + 0.5), tall * 1.12, Math.sin(a) * (out + 0.5)], [0, 0, 0], [0.034 + (i % 3) * 0.01, 0.03 + (i % 3) * 0.008, 0.034 + (i % 3) * 0.01])
      .add(ball(6), i % 3 ? 1 : 0.45, [Math.cos(a + 0.2) * 0.66, 0.05, Math.sin(a + 0.2) * 0.66], [0, 0, 0], [0.16, 0.12, 0.16]);
  }
  return s;
}

const SHAPES = {
  stone: () => sculpt().add(new THREE.DodecahedronGeometry(1), 0, [0, 0, 0], [0.3, 0.5, 0], [1, 0.72, 0.86]),
  sunSpear: () => spear(false),
  skySpear: () => spear(true),
  odachi, holySword, hammer, scythe, shield,
  moonTop: () => moonHalf(1),
  moonLow: () => moonHalf(-1),
  crescent, slash, tornado, bolt, burst, crown, wing,
  fist: () => fist(0.7),
  arm: () => fist(3.4),
  dragon, wyvern, wisp, bear, paw, jackal, gallows, guillotine, balance, beam, pan, obelisk,
  breakerWave, eruption, thundercloud, crag, surf,
} satisfies Record<string, () => Sculpt>;

export type ShapeName = keyof typeof SHAPES | 'feather';

export function createUltimateShapes(): Record<ShapeName, THREE.BufferGeometry> {
  const made = Object.entries(SHAPES).map(([name, make]) => [name, make().build()] as const);
  return Object.fromEntries([...made, ['feather', feather()]]) as Record<ShapeName, THREE.BufferGeometry>;
}

// ---------------------------------------------------------------- Loose pieces of the elements, about one metre long along +Y, light enough to be drawn by the hundred

const MOTE_SHAPES = {
  drop: () => sculpt().sweep((t) => [0, t - 0.4, 0], (t) => [0.27 * bump(0.1 + 0.9 * t ** 0.75) + 0.004, 0.27 * bump(0.1 + 0.9 * t ** 0.75) + 0.004], (t) => (t > 0.75 ? 1 : 0), { n: 5, sides: 5, up: [0, 0, 1] }),
  flame: () => sculpt().sweep((t) => [0.13 * Math.sin(t * 5), t - 0.35, 0], (t) => [0.3 * bump(0.16 + 0.84 * t ** 0.7) + 0.004, 0.22 * bump(0.16 + 0.84 * t ** 0.7) + 0.004], (t) => (t < 0.45 ? 1 : t > 0.8 ? -0.5 : 0), { n: 6, sides: 5, up: [0, 0, 1] }),
  spark: () => sculpt().sweep((t) => [[0, 0.16, -0.14, 0.1, 0][Math.round(t * 4)] ?? 0, t - 0.5, 0], (t) => [0.075 * bump(t) + 0.012, 0.045 * bump(t) + 0.008], 1, { n: 4, sides: 4, up: [0, 0, 1], flat: true }),
  leaf: () => sculpt().sweep((t) => [0, t - 0.5, 0.14 * bump(t)], (t) => [0.24 * bump(t) ** 0.8 + 0.004, 0.035], (_t, x) => (x > 0.2 ? 0.7 : 0), { n: 5, sides: 4, up: [0, 0, 1], flat: true }),
  chip: () => sculpt().add(new THREE.IcosahedronGeometry(0.62), 0, [0, 0, 0], [0.4, 0.3, 0.2], [0.8, 1, 0.66]),
} satisfies Record<string, () => Sculpt>;

export type MoteName = keyof typeof MOTE_SHAPES;

export function createMoteShapes(): Record<MoteName, THREE.BufferGeometry> {
  return Object.fromEntries(Object.entries(MOTE_SHAPES).map(([name, make]) => [name, make().build()])) as Record<MoteName, THREE.BufferGeometry>;
}
