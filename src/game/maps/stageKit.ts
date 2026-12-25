import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS } from '../types';
import { PropHider } from '../rendering/seeThrough';
import { buildLeaves, createRng, growTrees, LeafCard, Rng, TreeSpec } from './foliage';

/** Level of the meadow, lake, sea or mist round the terrace. */
export const GROUND_Y = -1;

/** Everything that belongs to one stage only. */
export interface StageSet {
  group: THREE.Group;
  props: number[];
  /** Brings its own floor, pillars and gate instead of the shrine's. */
  ownTerrace?: boolean;
  textures?: THREE.Texture[];
  update?: (time: number) => void;
}

/** What the builders of the stages share. */
export interface StageKit {
  hider: PropHider;
  atlas: THREE.Texture;
  glow: THREE.Texture;
  keep: <T extends { dispose: () => void }>(d: T) => T;
  /** Buildings and stones, coloured by vertex and fading into the distance. */
  building: THREE.Material;
  stone: THREE.Material;
}

export function addMesh(kit: StageKit, parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(kit.keep(geo), mat);
  parent.add(m);
  return m;
}

export function addTrees(kit: StageKit, set: StageSet, trees: TreeSpec[], extra: LeafCard[], ramps: number[][], seed: number, trunkMat: THREE.Material): void {
  const { cards, trunks } = growTrees(trees, seed);
  addMesh(kit, set.group, trunks, trunkMat);
  const leaves = buildLeaves([...cards, ...extra], ramps, kit.atlas, kit.hider);
  kit.keep(leaves.geometry);
  kit.keep(leaves.material as THREE.Material);
  set.group.add(leaves);
  // Trees whose crown can come between the camera and the fighters step aside like the pillars
  for (const t of trees) if (Math.hypot(t.x, t.z) < 35.5 && !t.partner) set.props.push(kit.hider.add(t.x, t.z, 3.4 * t.scale, 5));
}

export interface PillarSpot {
  x: number;
  z: number;
  /** Turns a pillar so that its local +z points away from the ring. */
  turn: number;
  tall: boolean;
  shaft: number;
}

/** The eight pillars stand in the same places on every stage; only their looks differ. */
export const PILLARS: PillarSpot[] = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
  const tall = i % 2 === 0;
  return { x: Math.cos(angle) * (ARENA_RADIUS - 1.15), z: Math.sin(angle) * (ARENA_RADIUS - 1.15), turn: Math.PI / 2 - angle, tall, shaft: tall ? 4.35 : 2.15 };
});

interface TerraceMaterials {
  floor: THREE.Material;
  wall: THREE.Material;
  curb: THREE.Material;
  inlay: THREE.Material;
}

/** Round duelling terrace with its raised rim and the ring let into the floor. */
export function addTerrace(keep: StageKit['keep'], group: THREE.Group, mats: TerraceMaterials): void {
  const deckGeo = keep(new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 2.4, 3.2, 56).translate(0, -1.6, 0));
  const deck = new THREE.Mesh(deckGeo, [mats.wall, mats.floor, mats.wall]);
  const ringGeo = keep(new THREE.TorusGeometry(6.8, 0.05, 8, 160).rotateX(Math.PI / 2));
  ringGeo.scale(1, 0.3, 1); // Worn flush with the paving
  const ring = new THREE.Mesh(ringGeo, mats.inlay);
  ring.position.y = 0.015;
  const curbGeo = keep(new THREE.TorusGeometry(ARENA_RADIUS - 0.18, 0.46, 12, 72).rotateX(Math.PI / 2));
  curbGeo.scale(1, 0.68, 1);
  curbGeo.translate(0, 0.14, 0);
  const curb = new THREE.Mesh(curbGeo, mats.curb);
  curb.castShadow = true;
  for (const m of [deck, ring, curb]) {
    m.receiveShadow = true;
    group.add(m);
  }
}

/** Compass position: angle in degrees from the torii, clockwise from above. */
export function at(angle: number, r: number): [number, number] {
  const a = THREE.MathUtils.degToRad(angle);
  return [Math.sin(a) * r, -Math.cos(a) * r];
}

export function tinted(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const plain = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(plain.attributes)) if (name !== 'position' && name !== 'normal') plain.deleteAttribute(name);
  const col = new THREE.Color(hex);
  const n = plain.getAttribute('position').count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(data, i * 3);
  plain.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return plain;
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, hex: number): THREE.BufferGeometry {
  return tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
}

/** Hipped temple roof whose eaves sweep up towards the corners. */
function templeRoof(w: number, d: number, h: number, ridge: number, lift: number, y: number, hex: number, trim: number): THREE.BufferGeometry[] {
  const rows = 6;
  const per = 40;
  const ring = (t: number, drop = 0) => {
    const hw = THREE.MathUtils.lerp(ridge * 0.5, w * 0.5, t);
    const hd = THREE.MathUtils.lerp(0.06, d * 0.5, t);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < per; i++) {
      const side = Math.floor((i / per) * 4);
      const u = ((i / per) * 4 - side) * 2 - 1;
      const [x, z] = side === 0 ? [u * hw, hd] : side === 1 ? [hw, -u * hd] : side === 2 ? [-u * hw, -hd] : [-hw, u * hd];
      pts.push(new THREE.Vector3(x, y + h * Math.pow(1 - t, 1.55) + lift * Math.pow(Math.abs(u), 4) * t * t - drop, z));
    }
    return pts;
  };
  const strip = (a: THREE.Vector3[], b: THREE.Vector3[]) => {
    const pos: number[] = [];
    for (let i = 0; i < per; i++) {
      const j = (i + 1) % per;
      pos.push(...a[i].toArray(), ...b[i].toArray(), ...b[j].toArray(), ...a[i].toArray(), ...b[j].toArray(), ...a[j].toArray());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const out: THREE.BufferGeometry[] = [];
  for (let r = 0; r < rows; r++) out.push(tinted(strip(ring(r / rows), ring((r + 1) / rows)), hex));
  out.push(tinted(strip(ring(1), ring(1, 0.22)), trim));
  out.push(tinted(strip(ring(1, 0.22), ring(0.45, -h * 0.05)), 0x7b4a3c));
  out.push(box(ridge + 0.5, 0.32, 0.42, 0, y + h + 0.1, 0, trim));
  return out;
}

export interface BuildingPalette {
  roof: number;
  trim: number;
  post: number;
  wall: number;
  base: number;
}

function storey(w: number, d: number, h: number, y: number, p: BuildingPalette): THREE.BufferGeometry[] {
  const parts = [box(w, h, d, 0, y + h / 2, 0, p.wall)];
  for (const f of [-1, 1]) {
    for (let i = 0; i <= 4; i++) {
      const u = (i / 4 - 0.5) * 2;
      parts.push(box(0.26, h, 0.26, u * w * 0.5, y + h / 2, f * d * 0.5, p.post));
      if (i > 0 && i < 4) parts.push(box(0.26, h, 0.26, f * w * 0.5, y + h / 2, u * d * 0.5, p.post));
    }
    parts.push(box(w + 0.3, 0.24, 0.3, 0, y + h * 0.9, f * d * 0.5, p.post), box(0.3, 0.24, d + 0.3, f * w * 0.5, y + h * 0.9, 0, p.post));
    parts.push(box(w + 0.7, 0.16, 0.12, 0, y + h * 0.22, f * (d * 0.5 + 0.34), p.post), box(0.12, 0.16, d + 0.7, f * (w * 0.5 + 0.34), y + h * 0.22, 0, p.post));
  }
  return parts;
}

export function pagoda(p: BuildingPalette, floors: number): THREE.BufferGeometry {
  const parts = [box(8.4, 0.9, 8.4, 0, 0.45, 0, p.base)];
  let y = 0.9;
  for (let i = 0; i < floors; i++) {
    const w = 5.6 - i * 0.62;
    parts.push(...storey(w, w, 2.0, y, p));
    y += 2.0;
    const last = i === floors - 1;
    parts.push(...templeRoof(w + 3.5, w + 3.5, last ? 2.3 : 1.15, last ? 0.4 : w * 0.7, 0.62, y - 0.1, p.roof, p.trim));
    y += last ? 2.2 : 0.62;
  }
  parts.push(tinted(new THREE.CylinderGeometry(0.06, 0.12, 4.2, 6).translate(0, y + 1.9, 0), p.trim));
  for (let i = 0; i < 6; i++) parts.push(tinted(new THREE.CylinderGeometry(0.5 - i * 0.05, 0.5 - i * 0.05, 0.12, 10).translate(0, y + 0.8 + i * 0.42, 0), p.trim));
  return mergeGeometries(parts)!;
}

export function hall(p: BuildingPalette): THREE.BufferGeometry {
  return mergeGeometries([
    box(19, 1.0, 11, 0, 0.5, 0, p.base),
    ...storey(15, 7.4, 3.2, 1.0, p),
    ...templeRoof(20.5, 12.6, 3.6, 10, 0.9, 4.1, p.roof, p.trim),
  ])!;
}

/** Lumpy boulder with moss or petals on its flat top. */
export function rock(rnd: Rng, side: number, top: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const seed = rnd() * 50;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 1.7) * Math.sin(v.z * 3.3 + seed * 0.6);
    const m = Math.sin(v.x * 7 + seed * 2) * Math.sin(v.z * 6 + seed);
    v.multiplyScalar(1 + n * 0.3 + m * 0.07);
    if (v.y > 0.45) v.y = 0.45 + (v.y - 0.45) * 0.25;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const out = tinted(geo, side);
  const p = out.getAttribute('position') as THREE.BufferAttribute;
  const col = out.getAttribute('color') as THREE.BufferAttribute;
  const c = new THREE.Color(top);
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    if (y > 0.36) for (let k = 0; k < 3; k++) col.setXYZ(i + k, c.r, c.g, c.b);
  }
  return out;
}

/** Boulders under and beside the trees, so islands look like places. */
export function addIslands(kit: StageKit, set: StageSet, spots: [number, number, number][], side: number, top: number, seed: number): void {
  const rnd = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (const [a, r, size] of spots) {
    const [x, z] = at(a, r);
    parts.push(rock(rnd, side, top).scale(size * 1.25, size * 0.62, size).rotateY(rnd() * 6).translate(x, GROUND_Y + size * 0.02, z));
    for (let k = 0; k < 3; k++) {
      const b = rnd() * 6.28;
      const s = size * (0.22 + rnd() * 0.2);
      parts.push(rock(rnd, side, top).scale(s * 1.2, s * 0.8, s).rotateY(rnd() * 6).translate(x + Math.cos(b) * size * 1.35, GROUND_Y, z + Math.sin(b) * size * 1.2));
    }
  }
  addMesh(kit, set.group, mergeGeometries(parts)!, kit.stone);
}

export const DISC_VERT = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  }
`;
