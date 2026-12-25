import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { scannedMaterial } from '../rendering/scans';
import { addSolid, at, rock, StageKit, StageSet } from './stageKit';
import { createRng } from './trees';

/** Boulders lying together, the largest in the middle. Returns where they stand, for the water's edge. */
export function addBoulders(kit: StageKit, set: StageSet, spots: [angle: number, distance: number, size: number][], y: number, tint: number, moss: string, seed: number): THREE.Vector3[] {
  const rnd = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const hems: THREE.Vector3[] = [];
  const put = (x: number, z: number, s: number, tall: number) => {
    parts.push(rock(rnd, tint, s > 1.2 ? 9 : 5).scale(s * (1.05 + rnd() * 0.35), s * tall, s).rotateY(rnd() * 6.28).translate(x, y + s * tall * 0.22, z));
    hems.push(new THREE.Vector3(x, z, s * 0.98));
  };
  for (const [a, r, size] of spots) {
    const [x, z] = at(a, r);
    put(x, z, size, 0.62 + rnd() * 0.18);
    for (let k = 0; k < 2; k++) {
      const b = rnd() * 6.28;
      put(x + Math.cos(b) * size * 1.25, z + Math.sin(b) * size * 1.1, size * (0.28 + rnd() * 0.3), 0.7);
    }
  }
  const mat = kit.keep(scannedMaterial({ scan: 'rock', size: 2.4, relief: 1.6, vertexColors: true, surface: `
    float up = smoothstep(0.25, 0.8, facing.y);
    float wetline = 1.0 - smoothstep(0.05, 0.45, vAt.y - ${y.toFixed(2)} + (sNoise(at.xz * 3.0) - 0.5) * 0.25);
    albedo *= 0.75 + 0.5 * sFbm(at.xz * 0.8 + at.yy);
    ${moss}
    albedo *= mix(1.0, 0.38, wetline);
    rough = mix(rough + 0.2, 0.25, wetline);
    shade = 0.6 + 0.4 * smoothstep(-0.6, 0.5, facing.y);` }));
  const mesh = addSolid(kit, set.group, mergeGeometries(parts)!, mat);
  mesh.castShadow = false; // Too far out for the shadow map
  return hems;
}
