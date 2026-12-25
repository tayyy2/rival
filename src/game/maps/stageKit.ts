import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ARENA_RADIUS } from '../types';
import { scannedMaterial } from '../rendering/scans';
import { PropHider } from '../rendering/seeThrough';

/** Level of the garden, lake or mist round the terrace. */
export const GROUND_Y = -1;

/** Everything that belongs to one stage only. */
export interface StageSet {
  group: THREE.Group;
  props: number[];
  /** Brings its own floor, pillars and gate instead of the shrine's. */
  ownTerrace?: boolean;
  /** Pictures the stage cannot be shown without. */
  loaded?: Promise<unknown>[];
  update?: (time: number) => void;
}

/** What the builders of the stages share. */
export interface StageKit {
  hider: PropHider;
  glow: THREE.Texture;
  keep: <T extends { dispose: () => void }>(d: T) => T;
  materials: PropMaterials;
}

/** Surfaces of pillars, gates and lanterns. They dissolve when they stand in the way; vertex colours tint them. */
export interface PropMaterials {
  stone: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  /** Painted posts and beams, by the way their grain runs. */
  lacquer: THREE.MeshStandardMaterial;
  lacquerBeam: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  paper: THREE.MeshStandardMaterial;
}

/** Rain streaks, damp feet and the grime of a hundred years. */
const WEATHER = /* glsl */ `
  float streak = sNoise(vec2((at.x + at.z) * 5.0, at.y * 0.5));
  float grime = sFbm(vec2(at.x - at.z, at.y + at.z) * 0.9);
  float foot = 1.0 - smoothstep(0.0, 0.9, vAt.y + (grime - 0.5) * 0.8);
  albedo *= mix(1.0, 0.62, smoothstep(0.45, 0.8, streak * 0.6 + grime * 0.5)) * mix(1.0, 0.6, foot);
  albedo = mix(albedo, vec3(0.055, 0.065, 0.028), 0.55 * foot * smoothstep(0.45, 0.7, grime));
`;

/** Vermilion paint, worn down to the wood where the grain stands out. */
const LACQUER = /* glsl */ `
  float bare = dot(texel, vec3(0.333));
  float age = sFbm(at.xy * vec2(1.7, 0.6) + at.zz * 1.3);
  float worn = smoothstep(0.60, 0.80, bare * 0.55 + age * 0.75) * 0.7;
  float base = 1.0 - smoothstep(-0.2, 1.6, vAt.y + (age - 0.5) * 1.6);
  vec3 coat = diffuseColor.rgb * (0.72 + 0.56 * bare) * mix(1.0, 0.72, smoothstep(0.35, 0.7, sNoise(at.xz * 6.0 + vec2(0.0, at.y * 0.35))));
  albedo = mix(coat, vec3(0.20, 0.155, 0.12) * texel * 2.0, worn);
  albedo *= mix(1.0, 0.5, base);
  rough = mix(0.42 + 0.3 * rough, 0.9, max(worn, base));
  tilt *= mix(0.45, 1.0, worn);
`;

export function createPropMaterials(hider: PropHider, keep: StageKit['keep']): PropMaterials {
  const make = (options: Parameters<typeof scannedMaterial>[0]) => {
    const m = scannedMaterial({ vertexColors: true, ...options });
    hider.patch(m);
    return keep(m);
  };
  return {
    stone: make({ scan: 'stone', size: 1.3, relief: 1.4, surface: WEATHER }),
    marble: make({ scan: 'marble', size: 1.6, surface: `${WEATHER.replace('0.62', '0.84').replace('0.55 * foot', '0.2 * foot')} albedo = mix(albedo, diffuseColor.rgb, 0.35); rough = 0.35 + rough * 2.0 + 0.3 * foot;` }),
    lacquer: make({ scan: 'wood', size: 1.6, surface: LACQUER }),
    lacquerBeam: make({ scan: 'wood', size: 1.6, grain: 'x', surface: LACQUER.replace('vAt.y', '9.0') }),
    bronze: make({ scan: 'rock', size: 0.9, relief: 0.5, surface: `
      float patina = smoothstep(0.4, 0.75, sFbm(at.xy * 3.0 + at.zz * 2.0));
      albedo = mix(diffuseColor.rgb, vec3(0.10, 0.17, 0.14), patina * 0.6) * (0.6 + 0.4 * dot(texel, vec3(0.67)));
      metal = 1.0 - patina * 0.7;
      rough = 0.38 + 0.35 * patina + 0.15 * rough;` }),
    paper: make({ scan: 'stone', size: 2, relief: 0.2, emissive: 0xffa04a, emissiveIntensity: 0.9 }),
  };
}

/** Rainwater that has not dried yet: darker, smoother and without the small bumps. Expects `joint`, 1 in the gaps between slabs. */
export const DAMP_GLSL = /* glsl */ `
  float pool = sFbm(at.xz * 0.21 + 3.0) + (sNoise(at.xz * 1.7) - 0.5) * 0.10 + (1.0 - dot(texel, vec3(0.66))) * 0.12;
  float damp = smoothstep(0.78 - uWet * 0.42, 0.90 - uWet * 0.36, pool);
  float water = damp * smoothstep(0.70 - uWet * 0.22, 0.86 - uWet * 0.22, pool);
  albedo *= 1.0 - 0.42 * damp;
  rough = mix(rough, 0.34, damp * 0.8);
  rough = mix(rough, 0.07, water);
  slope *= 1.0 - 0.96 * water;
`;

/** Real colours of the materials, as the share of light they give back. */
export const TINT = {
  granite: 0x8f8a82,
  graniteDark: 0x7b7871,
  vermilion: 0xa8321c,
  ink: 0x2a2724,
  bronze: 0xb98a55,
  paper: 0xe8d9b8,
  marble: 0xd0ccc4,
  marbleDark: 0xa9abb0,
  rope: 0xc7b083,
} as const;

export function addMesh(kit: Pick<StageKit, 'keep'>, parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(kit.keep(geo), mat);
  parent.add(m);
  return m;
}

/** A mesh that casts and catches shadows. */
export function addSolid(kit: Pick<StageKit, 'keep'>, parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = addMesh(kit, parent, geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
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

/** Profile of the kerb: distance from the edge of the terrace and height, worn round at the top. */
const KERB: [number, number][] = [[-0.64, -0.1], [-0.64, 0.33], [-0.6, 0.39], [-0.52, 0.42], [0.12, 0.42], [0.2, 0.39], [0.25, 0.33], [0.25, -0.2]];

/** Round duelling terrace with its kerb and the ring let into the floor. */
export function addTerrace(keep: StageKit['keep'], group: THREE.Group, mats: { floor: THREE.Material; side: THREE.Material; kerb: number; inlay: THREE.Material }): void {
  const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(ARENA_RADIUS, 72).rotateX(-Math.PI / 2)), mats.floor);
  const wall = new THREE.Mesh(keep(tinted(new THREE.CylinderGeometry(ARENA_RADIUS + 0.05, ARENA_RADIUS + 0.9, 3.2, 72, 1, true).translate(0, -1.6, 0), TINT.graniteDark)), mats.side);
  const ring = new THREE.Mesh(keep(tinted(new THREE.RingGeometry(6.74, 6.86, 160).rotateX(-Math.PI / 2).translate(0, 0.004, 0), TINT.bronze)), mats.inlay);
  const kerb = new THREE.Mesh(keep(tinted(new THREE.LatheGeometry(KERB.map(([r, y]) => new THREE.Vector2(ARENA_RADIUS + r, y)), 144), mats.kerb)), mats.side);
  kerb.castShadow = true;
  for (const m of [floor, wall, ring, kerb]) {
    m.receiveShadow = true;
    group.add(m);
  }
}

/** Compass position: angle in degrees from the gate, clockwise from above. */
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

/** Block with worn edges that catch the light. */
export function block(w: number, h: number, d: number, x: number, y: number, z: number, hex: number, worn = 0.03): THREE.BufferGeometry {
  return tinted(new RoundedBoxGeometry(w, h, d, 2, Math.min(worn, w / 3, h / 3, d / 3)).translate(x, y, z), hex);
}

/** Turned shape: pairs of radius and height, with flat shading only where the outline breaks. */
export function turned(outline: [number, number][], sides: number, hex: number): THREE.BufferGeometry {
  return tinted(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), sides), hex);
}

/** Stone lantern of a temple garden, standing on y = 0: six-sided cap with raised corners, fire box, and a turned post. */
export function stoneLantern(shaft: number, hex: number, dark: number): { stone: THREE.BufferGeometry[]; panes: THREE.BufferGeometry; lamp: number } {
  const stone: THREE.BufferGeometry[] = [];
  const hex6 = (r0: number, r1: number, h: number, y: number, c: number) => {
    const b = Math.min(0.035, h * 0.3);
    const g = new THREE.LatheGeometry([[0, 0], [r1 - b, 0], [r1, b], [r0, h - b], [r0 - b, h], [0, h]].map(([r, v]) => new THREE.Vector2(r, v)), 6).toNonIndexed();
    g.computeVertexNormals();
    stone.push(tinted(g.translate(0, y, 0), c));
  };
  const y = 0.58 + shaft - 0.35;
  hex6(0.92, 1.02, 0.34, 0, dark);
  hex6(0.62, 0.8, 0.26, 0.33, hex);
  stone.push(turned([[0.42, 0.56], [0.43, 0.62], [0.37, 0.7], [0.35, 0.58 + shaft * 0.34], [0.44, 0.58 + shaft * 0.36], [0.45, 0.58 + shaft * 0.42], [0.35, 0.58 + shaft * 0.44], [0.36, y - 0.12], [0.44, y - 0.02], [0.44, y + 0.02]], 20, hex));
  hex6(0.86, 0.44, 0.34, y, hex);
  hex6(0.84, 0.86, 0.12, y + 0.34, dark);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    stone.push(block(0.15, 0.68, 0.15, Math.sin(a) * 0.55, y + 0.79, Math.cos(a) * 0.55, dark, 0.02));
  }
  const panes = tinted(new THREE.CylinderGeometry(0.47, 0.47, 0.64, 6).translate(0, y + 0.78, 0), TINT.paper);
  const roof = new THREE.ConeGeometry(1.24, 0.66, 6, 7);
  const pos = roof.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i)) / 1.24;
    pos.setY(i, pos.getY(i) - Math.sin(r * Math.PI) * 0.12 + Math.pow(r, 6) * 0.13);
  }
  const top = roof.toNonIndexed().translate(0, y + 1.42, 0);
  top.computeVertexNormals();
  stone.push(tinted(top, dark));
  hex6(1.13, 1.05, 0.12, y + 1.08, dark);
  stone.push(turned([[0, 1.62], [0.17, 1.64], [0.22, 1.72], [0.12, 1.79], [0.2, 1.88], [0.17, 2.0], [0.02, 2.14], [0, 2.15]].map(([r, v]) => [r, y + v] as [number, number]), 14, hex));
  return { stone, panes, lamp: y + 0.8 };
}

/** Boulder: a ball pushed in and out by a few folded waves, split by flat cuts. The scan does the small forms. */
export function rock(rnd: () => number, hex: number, detail = 9): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const s = rnd() * 50;
  const cuts = Array.from({ length: 7 }, () => ({ n: new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 - 0.25, rnd() - 0.5).normalize(), d: 0.62 + rnd() * 0.3 }));
  const v = new THREE.Vector3();
  const wave = (x: number, y: number, z: number, f: number) => Math.sin(x * f + s) * Math.sin(y * f * 1.1 + s * 1.7) * Math.sin(z * f * 0.93 + s * 0.6);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const { x, y, z } = v;
    v.multiplyScalar(1 + wave(x, y, z, 2.4) * 0.34 - Math.abs(wave(y, z, x, 5.3)) * 0.16 + wave(z, x, y, 11) * 0.05);
    for (const c of cuts) {
      const over = v.dot(c.n) - c.d;
      if (over > 0) v.addScaledVector(c.n, -over * 0.85);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  // Shared corners get one normal, so the boulder is smooth except where it is cut
  const sums = new Map<string, THREE.Vector3>();
  geo.computeVertexNormals();
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const sum = sums.get(k) ?? new THREE.Vector3();
    sums.set(k, sum.add(v.fromBufferAttribute(nor, i)));
  }
  for (let i = 0; i < pos.count; i++) {
    v.copy(sums.get(key(i))!).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  return tinted(geo, hex);
}

export const DISC_VERT = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  }
`;
