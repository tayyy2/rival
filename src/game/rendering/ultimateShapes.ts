import * as THREE from 'three';

type P3 = [number, number, number];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _t = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

const bump = (t: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));

/** Puts one shape together out of simple parts. */
class Sculpt {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly tone: number[] = [];

  /** `tone` is the paint of the part: 0 the main colour, 1 the hot one, which also glows. */
  public add(part: THREE.BufferGeometry, tone: number, r: P3 = [0, 0, 0], s: P3 = [1, 1, 1]): this {
    const geo = part.index ? part.toNonIndexed() : part;
    geo.applyMatrix4(_m.compose(_p.set(0, 0, 0), _q.setFromEuler(_e.set(...r)), _s.set(...s)));
    const { position, normal } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      this.pos.push(position.getX(i), position.getY(i), position.getZ(i));
      this.nor.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.tone.push(tone);
    }
    geo.dispose();
    if (geo !== part) part.dispose();
    return this;
  }

  /** A closed round tube along `path`, painted in the hot colour. */
  public sweep(path: (t: number) => P3, size: (t: number) => number, n: number): this {
    const sides = 5;
    const pos: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      _p.set(...path(t));
      _t.set(...path(Math.min(1, t + 0.01))).sub(_x.set(...path(Math.max(0, t - 0.01)))).normalize();
      _x.crossVectors(_up, _t).normalize();
      _y.crossVectors(_t, _x);
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        const cx = Math.cos(a) * size(t);
        const cy = Math.sin(a) * size(t);
        pos.push(_p.x + _x.x * cx + _y.x * cy, _p.y + _x.y * cx + _y.y * cy, _p.z + _x.z * cx + _y.z * cy);
        if (i === n) continue;
        const k = i * sides;
        const j1 = (j + 1) % sides;
        index.push(k + j, k + j1, k + sides + j, k + j1, k + sides + j1, k + sides + j);
      }
    }
    for (let j = 1; j < sides - 1; j++) index.push(0, j + 1, j, n * sides, n * sides + j, n * sides + j + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return this.add(geo, 1);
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

const SHAPES = {
  /** Straight cut along X, one metre long, thin at both ends. */
  slash: () => new Sculpt().sweep((t) => [t - 0.5, 0, 0], (t) => 0.014 * bump(t) ** 0.7 + 0.0005, 12),
  /** Cut round the fighter at radius 1, middle towards +Z. */
  arc: () => new Sculpt().sweep((t) => [Math.sin((t - 0.5) * 2.3), 0, Math.cos((t - 0.5) * 2.3)], (t) => 0.007 * bump(t) ** 0.8 + 0.0005, 30),
};

export type ShapeName = keyof typeof SHAPES;

export function createUltimateShapes(): Record<ShapeName, THREE.BufferGeometry> {
  return Object.fromEntries(Object.entries(SHAPES).map(([name, make]) => [name, make().build()])) as Record<ShapeName, THREE.BufferGeometry>;
}
