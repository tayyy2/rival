import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS } from '../types';
import { scannedMaterial } from '../rendering/scans';
import { addMist } from './mist';
import { addMesh, addSolid, addTerrace, block, DAMP_GLSL, PILLARS, StageKit, StageSet, tinted, TINT, turned } from './stageKit';
import { addHalo } from './stageLife';

/** Honed marble slabs round a compass rose of brass and slate. */
const FLOOR_SURFACE = /* glsl */ `
  vec2 fp = at.xz;
  float fr = length(fp);
  float fa = atan(fp.x, -fp.y) / 6.2831853 + 0.5;
  float px = max(length(dFdx(fp)), length(dFdy(fp)));
  float ring = fr < 6.8 ? floor(fr / 3.4) : 2.0 + floor((fr - 6.8) / 1.62);
  float inRing = fr < 6.8 ? mod(fr, 3.4) : mod(fr - 6.8, 1.62);
  float width = fr < 6.8 ? 3.4 : 1.62;
  float slabs = fr < 6.8 ? 16.0 : 24.0 + 8.0 * floor((ring - 1.0) * 0.5);
  float turn = fa * slabs + 0.5 * mod(ring, 2.0);
  float slab = mod(floor(turn), slabs);
  float along = fract(turn);
  float id = sHash(vec2(ring * 5.0 + 2.0, slab + 3.0));
  laySlab(fp, id);
  // Star of sixteen points, each split into a light and a dark half
  float a16 = fract(fa * 16.0 + 0.5) - 0.5;
  float point = mod(floor(fa * 16.0 + 0.5), 4.0) < 0.5 ? 5.9 : mod(floor(fa * 16.0 + 0.5), 2.0) < 0.5 ? 4.5 : 3.1;
  // The star's edges run straight from the hub to each tip
  vec2 q = fr * vec2(cos(a16 * 0.3926991), abs(sin(a16 * 0.3926991)));
  float star = ((point - q.x) * 0.2146 / (point - 1.079) - q.y) * step(1.1, fr);
  float inStar = step(0.0001, star);
  float slate = max(inStar * step(0.0, a16), step(6.05, fr) * step(fr, 6.62));
  vec3 pale = mix(vec3(0.50, 0.485, 0.455), vec3(0.42, 0.415, 0.405), fract(id * 7.0)) * (0.88 + 0.2 * fract(id * 3.7));
  albedo = mix(pale, vec3(0.105, 0.115, 0.135), slate) * mix(vec3(1.0), texel * 2.0, 0.6);
  float stain = sFbm(fp * 0.27);
  albedo *= mix(0.72, 1.06, smoothstep(0.28, 0.62, stain + (texel.g - 0.5) * 0.2));
  // Brass strips along the star and the rings
  float strip = min(abs(star) + step(point, q.x) * 9.0 + step(fr, 1.1) * 9.0, min(min(abs(fr - 1.1), abs(fr - 6.05)), min(abs(fr - 6.62), abs(fr - 0.32))));
  float brass = (1.0 - smoothstep(0.018 - px * 0.5, 0.020 + px * 0.7, strip)) * min(1.0, 0.05 / px);
  float edge = min(min(inRing, width - inRing), min(along, 1.0 - along) * 6.2831853 * fr / slabs) - 0.006 * sNoise(fp * 21.0);
  float joint = (1.0 - smoothstep(0.006 - px * 0.5, 0.006 + px * 0.8, edge)) * min(1.0, 0.018 / px) * (1.0 - brass) * step(1.1, fr);
  rough = 0.36 + rough * 0.45 + 0.12 * stain;
  albedo = mix(albedo, vec3(0.085, 0.078, 0.066), joint * 0.85);
  ${DAMP_GLSL}
  albedo = mix(albedo, vec3(0.52, 0.36, 0.17) * (0.55 + 0.6 * sNoise(fp * 5.0)), brass);
  metal = brass;
  rough = mix(rough, 0.34 + 0.2 * sNoise(fp * 9.0), brass);
  rough = mix(rough, 0.95, joint);
  shade = mix(1.0, 0.6, joint) * (0.45 + 0.55 * smoothstep(0.0, 0.7, ${(ARENA_RADIUS - 0.62).toFixed(2)} - fr));
`;

/** Fluted column with a moulded base and a leafless capital, standing on y = 0. */
function column(h: number, r: number): THREE.BufferGeometry[] {
  const shaft = new THREE.CylinderGeometry(r * 0.86, r, h, 80, 10, true);
  const pos = shaft.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const [x, z] = [pos.getX(i), pos.getZ(i)];
    const flute = Math.pow(Math.abs(Math.sin(Math.atan2(z, x) * 10)), 0.7);
    const k = 1 - 0.075 * flute;
    pos.setXYZ(i, x * k, pos.getY(i), z * k);
  }
  shaft.computeVertexNormals();
  return [
    block(r * 3.1, 0.3, r * 3.1, 0, 0.15, 0, TINT.marbleDark, 0.03),
    turned([[r * 1.5, 0.3], [r * 1.54, 0.38], [r * 1.5, 0.48], [r * 1.2, 0.52], [r * 1.16, 0.58], [r * 1.3, 0.62], [r * 1.32, 0.68], [r * 1.24, 0.74], [r, 0.78]], 36, TINT.marble),
    tinted(shaft.translate(0, 0.76 + h / 2, 0), TINT.marble),
    turned([[r * 0.86, 0.74 + h], [r * 0.98, 0.78 + h], [r * 0.98, 0.83 + h], [r * 0.9, 0.86 + h], [r * 0.96, 0.96 + h], [r * 1.42, 1.1 + h], [r * 1.44, 1.14 + h]], 36, TINT.marble),
    block(r * 3.0, 0.2, r * 3.0, 0, 1.23 + h, 0, TINT.marbleDark, 0.03),
  ];
}

/** Round gate: a ring of cut stones with a bronze band let into its face. */
function moonGate(radius: number, thick: number, depth: number): { stones: THREE.BufferGeometry[]; bands: THREE.BufferGeometry[] } {
  const stones: THREE.BufferGeometry[] = [];
  const count = 26;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const half = Math.PI / count - 0.004;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, radius + thick, a - half, a + half, false);
    shape.absarc(0, 0, radius, a + half, a - half, true);
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelOffset: -0.03, bevelSegments: 2, curveSegments: 6 });
    stones.push(tinted(g.translate(0, 0, -depth / 2 + 0.03), i % 2 ? TINT.marble : 0xc9c5bd));
  }
  const bands = [-1, 1].map((s) => tinted(new THREE.TorusGeometry(radius + thick * 0.5, 0.075, 10, 120).scale(1, 1, 0.5).translate(0, 0, (s * depth) / 2), TINT.bronze));
  return { stones, bands };
}

export function buildSky(kit: StageKit): StageSet {
  const { hider, keep, materials } = kit;
  const { marble, bronze } = materials;
  const set: StageSet = { group: new THREE.Group(), props: [], ownTerrace: true };
  addTerrace(keep, set.group, { floor: keep(scannedMaterial({ scan: 'marble', size: 2.3, relief: 0.5, as: 'floor', surface: FLOOR_SURFACE })), side: marble, kerb: TINT.marble, inlay: bronze });

  const stones: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const panes: THREE.BufferGeometry[] = [];
  PILLARS.forEach(({ x, z, turn, tall, shaft }, i) => {
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
    if (tall) {
      stones.push(...column(shaft - 0.2, 0.46).map(place));
      metal.push(place(turned([[0.42, shaft + 1.14], [0.3, shaft + 1.18], [0.12, shaft + 1.3], [0.34, shaft + 1.46], [0.44, shaft + 1.66], [0.34, shaft + 1.88], [0.08, shaft + 2.0], [0.02, shaft + 2.16]], 32, TINT.bronze)));
      return;
    }
    // Bronze lantern on a short pedestal
    const y = shaft - 0.2;
    stones.push(...[
      block(1.42, 0.3, 1.42, 0, 0.15, 0, TINT.marbleDark, 0.03), turned([[0.66, 0.3], [0.68, 0.38], [0.5, 0.46], [0.42, 0.62], [0.37, y * 0.6], [0.4, y - 0.12], [0.62, y], [0.62, y + 0.06]], 36, TINT.marble),
      block(1.24, 0.14, 1.24, 0, y + 0.13, 0, TINT.marbleDark, 0.03),
    ].map(place));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      metal.push(place(block(0.06, 0.78, 0.06, Math.sin(a) * 0.4, y + 0.62, Math.cos(a) * 0.4, TINT.bronze, 0.01)));
    }
    metal.push(...[
      turned([[0.5, y + 0.2], [0.5, y + 0.26], [0.42, y + 0.28]], 32, TINT.bronze),
      turned([[0.4, y + 0.98], [0.62, y + 1.0], [0.6, y + 1.05], [0.34, y + 1.24], [0.2, y + 1.38], [0.1, y + 1.42], [0.1, y + 1.5], [0.02, y + 1.6]], 32, TINT.bronze),
    ].map(place));
    panes.push(place(tinted(new THREE.CylinderGeometry(0.33, 0.33, 0.72, 24, 1, true).translate(0, y + 0.62, 0), TINT.paper)));
    hider.attach(i, addHalo(kit, set.group, x, y + 0.62, z, 1.5, 0xffb060, 0.07));
  });

  const gateZ = -ARENA_RADIUS - 2.4;
  const gate = moonGate(4.9, 1.15, 1.3);
  const lift = (g: THREE.BufferGeometry) => g.translate(0, 5, gateZ);
  stones.push(...gate.stones.map(lift));
  metal.push(...gate.bands.map(lift));
  stones.push(...[[9.6, 1.1, 3.6, -0.75], [7.6, 0.5, 2.8, 0.02]].map(([w, h, d, y]) => block(w, h, d, 0, y, gateZ, TINT.marbleDark, 0.05)));
  for (const s of [-1, 1]) stones.push(...column(3.4, 0.5).map((g) => g.translate(s * 7.6, -0.6, gateZ)));
  stones.push(block(18, 1.2, 4.4, 0, -1.22, gateZ, TINT.marbleDark, 0.05));
  set.props.push(hider.add(0, gateZ, 5.6, 9));
  addSolid(kit, set.group, mergeGeometries(stones)!, marble);
  addMesh(kit, set.group, mergeGeometries(metal)!, bronze);
  addMesh(kit, set.group, mergeGeometries(panes)!, materials.paper);

  addMist(kit, set, -2.6, 19, 90, 0.7, -0.28);
  return set;
}
