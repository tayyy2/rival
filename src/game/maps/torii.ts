import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addSolid, block, StageKit, tinted, TINT, turned } from './stageKit';

export interface ToriiSize {
  /** Half the distance between the great posts, and their radius. */
  leg: number;
  legR: number;
  /** Height at which the lintels rest. */
  top: number;
  /** Four smaller posts brace each great one, as on gates that stand in the sea. */
  braced: boolean;
  /** Where the posts begin; below that they stand on stone. */
  foot: number;
}

/** Gate of painted timber: two leaning posts, a tie beam and two lintels that sweep up at the ends. */
export function addTorii(kit: StageKit, parent: THREE.Object3D, z: number, { leg, legR, top, braced, foot }: ToriiSize): THREE.Group {
  const posts: THREE.BufferGeometry[] = [];
  const beams: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const k = legR / 0.95;
  const lintel = (w: number, h: number, d: number, y: number, rise: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, y + rise);
    shape.quadraticCurveTo(0, y - rise * 0.35, w / 2, y + rise);
    shape.lineTo(w / 2 + h * 0.35, y + rise + h);
    shape.quadraticCurveTo(0, y - rise * 0.35 + h, -w / 2 - h * 0.35, y + rise + h);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: d - 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 24 }).translate(0, 0, -d / 2 + 0.04);
  };
  for (const s of [-1, 1]) {
    const lean = (g: THREE.BufferGeometry) => g.translate(s * leg, 0, 0);
    posts.push(lean(turned([[legR * 1.12, foot], [legR * 1.05, foot + top * 0.25], [legR * 0.9, top * 0.8], [legR * 0.8, top]], 28, TINT.vermilion)));
    dark.push(lean(turned([[legR * 1.13, foot - 0.02], [legR * 1.2, foot], [legR * 1.19, foot + 1.25 * k], [legR * 1.13, foot + 1.3 * k], [legR, foot + 1.31 * k]], 28, TINT.ink)));
    dark.push(lean(turned([[legR * 0.8, top - 0.62], [legR * 1.0, top - 0.6], [legR * 1.0, top - 0.22], [legR * 0.8, top - 0.2]], 28, TINT.ink)));
    if (braced) {
      for (const f of [-1, 1]) {
        posts.push(turned([[0.52, foot], [0.44, top * 0.48]], 18, TINT.vermilion).translate(s * leg, 0, f * 3));
        dark.push(turned([[0.5, foot - 0.02], [0.58, foot], [0.57, foot + 1.0], [0.5, foot + 1.02]], 18, TINT.ink).translate(s * leg, 0, f * 3));
        const cap = new THREE.ConeGeometry(0.8, 0.45, 4).rotateY(Math.PI / 4).toNonIndexed();
        cap.computeVertexNormals();
        dark.push(tinted(cap.translate(s * leg, top * 0.48 + 0.2, f * 3), TINT.ink));
      }
      for (const y of [top * 0.2, top * 0.38]) beams.push(block(0.4, 0.6, 7.6, s * leg, y, 0, TINT.vermilion, 0.04));
    }
    beams.push(block(0.5 * k, 1.0 * k, 0.9 * k, s * (leg + legR * 0.9), top * 0.73, 0, TINT.vermilion, 0.03));
  }
  beams.push(
    block(leg * 2 + 5.4 * k, 1.0 * k, 0.7 * k, 0, top * 0.73, 0, TINT.vermilion, 0.04),
    block(1.2 * k, top * 0.2, 0.55 * k, 0, top * 0.87, 0, TINT.vermilion, 0.04),
    tinted(lintel(leg * 2 + 8.4 * k, 0.8 * k, 1.25 * k, top - 0.55 * k, 0.75 * k), TINT.vermilion),
  );
  dark.push(tinted(lintel(leg * 2 + 10.2 * k, 0.55 * k, 1.65 * k, top + 0.28 * k, 0.88 * k), TINT.ink), tinted(lintel(leg * 2 + 11.2 * k, 0.24 * k, 2.2 * k, top + 0.86 * k, 0.96 * k), 0x3c4043));
  dark.push(block(1.7 * k, 2.1 * k, 0.3 * k, 0, top * 0.875, 0.42 * k, TINT.ink, 0.04));
  const gold = [block(1.4 * k, 1.8 * k, 0.1, 0, top * 0.875, 0.56 * k, TINT.bronze, 0.02)];
  const group = new THREE.Group();
  group.position.z = z;
  parent.add(group);
  const { materials } = kit;
  addSolid(kit, group, mergeGeometries(posts)!, materials.lacquer);
  addSolid(kit, group, mergeGeometries([...beams, ...dark])!, materials.lacquerBeam);
  addSolid(kit, group, mergeGeometries(gold)!, materials.bronze);
  return group;
}
