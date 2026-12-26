import * as THREE from 'three';
import { WHIP_LINKS } from '../physics/whipBlade';
import { lightFighter } from './fighterLight';

/** Rings drawn between two points of the blade, so that it bends without corners. */
const FINE = 3;
const RINGS = WHIP_LINKS * FINE + 1;
/** Half the width and half the thickness of the steel, in metres at scale 1. */
const WIDTH = 0.027;
const THICK = 0.007;
/** Dark copper flats between two bright edges, so the ribbon reads against sky and stone alike. */
const EDGE = new THREE.Color(0xfff2e0);
const FLAT = new THREE.Color(0x5a2110);
/** Bevel, flat, bevel on both sides: corners as [across, through] and which way each face looks. */
const FACES: [ax: number, at: number, bx: number, bt: number, nx: number, nt: number][] = [
  [-1, 0, -0.45, 1, -0.55, 0.84],
  [-0.45, 1, 0.45, 1, 0, 1],
  [0.45, 1, 1, 0, 0.55, 0.84],
  [1, 0, 0.45, -1, 0.55, -0.84],
  [0.45, -1, -0.45, -1, 0, -1],
  [-0.45, -1, -1, 0, -0.55, -0.84],
];
const PER_RING = FACES.length * 2;

const _p = new THREE.Vector3();
const _along = new THREE.Vector3();
const _bend = new THREE.Vector3();
const _face = new THREE.Vector3();
const _side = new THREE.Vector3();
const _n = new THREE.Vector3();

/** The steel of a whip sword, laid along the points of its simulated blade. */
export class WhipMesh {
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshStandardMaterial;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly line = Array.from({ length: RINGS }, () => new THREE.Vector3());
  private readonly flat = new THREE.Vector3(0, 0, 1);

  constructor(private readonly scale: number) {
    const count = RINGS * PER_RING;
    const index: number[] = [];
    for (let r = 0; r < RINGS - 1; r++) {
      for (let f = 0; f < FACES.length; f++) {
        const a = r * PER_RING + f * 2;
        const b = a + PER_RING;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const color = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) (FACES[Math.floor((v % PER_RING) / 2)][4] === 0 ? FLAT : EDGE).toArray(color, v * 3);
    this.geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    this.geometry.setIndex(index);
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.38, side: THREE.DoubleSide });
    lightFighter(this.material, 'metal');
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }

  /** `grip` = where the hand really holds it, which may be a little off the simulated one. */
  public update(points: THREE.Vector3[], grip: THREE.Vector3, up: THREE.Vector3): void {
    const { line } = this;
    const offX = grip.x - points[0].x;
    const offY = grip.y - points[0].y;
    const offZ = grip.z - points[0].z;
    for (let r = 0; r < RINGS; r++) {
      const i = Math.min(WHIP_LINKS - 1, Math.floor(r / FINE));
      const t = r / FINE - i;
      const a = points[Math.max(0, i - 1)];
      const b = points[i];
      const c = points[i + 1];
      const d = points[Math.min(WHIP_LINKS, i + 2)];
      const t2 = t * t;
      const t3 = t2 * t;
      line[r].set(0, 0, 0)
        .addScaledVector(a, -0.5 * t3 + t2 - 0.5 * t)
        .addScaledVector(b, 1.5 * t3 - 2.5 * t2 + 1)
        .addScaledVector(c, -1.5 * t3 + 2 * t2 + 0.5 * t)
        .addScaledVector(d, 0.5 * t3 - 0.5 * t2);
      const near = Math.max(0, 1 - r / (RINGS * 0.35));
      line[r].x += offX * near;
      line[r].y += offY * near;
      line[r].z += offZ * near;
    }

    const position = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const normal = this.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const P = position.array as Float32Array;
    const N = normal.array as Float32Array;
    _face.copy(this.flat);
    for (let r = 0; r < RINGS; r++) {
      const before = line[Math.max(0, r - 1)];
      const after = line[Math.min(RINGS - 1, r + 1)];
      _along.subVectors(after, before).normalize();
      // Spring steel only bends over its flat side, so that is where the flat looks; without a bend it stays as it was
      _bend.addVectors(after, before).addScaledVector(line[r], -2);
      if (r === 0) _bend.addScaledVector(up, 0.002);
      if (_bend.dot(_face) < 0) _bend.negate();
      _face.addScaledVector(_bend, 60);
      _face.addScaledVector(_along, -_face.dot(_along));
      if (_face.lengthSq() < 1e-6) _face.set(_along.y, -_along.x, 0.01);
      _face.normalize();
      if (r === 0) this.flat.copy(_face);
      _side.crossVectors(_along, _face);

      const s = r / (RINGS - 1);
      const end = Math.min(1, (1 - s) / 0.07);
      const w = WIDTH * (1 - 0.3 * s) * Math.sqrt(end) * this.scale;
      const h = THICK * (1 - 0.35 * s) * (0.3 + 0.7 * end) * this.scale;
      FACES.forEach(([ax, at, bx, bt, nx, nt], f) => {
        const k = (r * PER_RING + f * 2) * 3;
        _p.copy(line[r]).addScaledVector(_side, ax * w).addScaledVector(_face, at * h).toArray(P, k);
        _p.copy(line[r]).addScaledVector(_side, bx * w).addScaledVector(_face, bt * h).toArray(P, k + 3);
        _n.set(0, 0, 0).addScaledVector(_side, nx).addScaledVector(_face, nt).normalize().toArray(N, k);
        _n.toArray(N, k + 3);
      });
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
  }
}
