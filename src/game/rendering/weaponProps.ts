import * as THREE from 'three';
import { FighterClass } from '../types';
import { lightFighter } from './fighterLight';
import { loadModel } from './humanRig';

interface PropSpec {
  /** Path under public/assets/weapons. */
  model: string;
  /** Height on the source model held by the right hand. */
  gripY: number;
  /** Turns the model so its cutting edge / striking face points to +Z. */
  yaw: number;
  /** Stretch along the weapon and across it (source props are real-world sized). */
  length: number;
  girth: number;
  /** Distance from the grip to the tip after scaling, at fighter scale 1. */
  tip: number;
  /** Longest left-hand offset that still lands on the handle, at fighter scale 1. */
  maxLeftGrip: number;
  /** Narrows a scanned handle to fist size: full effect below `from`, none above `to` (source heights). */
  slimHandle?: { from: number; to: number; factor: number };
}

/** Built for this project already in game space: grip at the origin, edge on +Z, metres at fighter scale 1. */
const own = (name: string, tip: number, maxLeftGrip: number): PropSpec => ({
  model: `${name}/${name}.glb`, gripY: 0, yaw: 0, length: 1, girth: 1, tip, maxLeftGrip,
});

/** Katana and hammer are scans from Poly Haven (CC0), the rest are our own models (see public/assets/CREDITS.md). */
const WEAPON_PROPS: Record<FighterClass, PropSpec | null> = {
  ronin: { model: 'antique_katana_01/antique_katana_01.gltf', gripY: -0.07, yaw: Math.PI / 2, length: 1.46, girth: 1.12, tip: 1.12, maxLeftGrip: 0.24 },
  vanguard: own('odachi', 1.35, 0.34),
  shinobi: own('ninjato', 0.8, 0.2),
  breaker: { model: 'ornate_war_hammer/ornate_war_hammer.gltf', gripY: 0.06, yaw: Math.PI / 2, length: 2.3, girth: 1.9, tip: 1.15, maxLeftGrip: 0.36, slimHandle: { from: 0.34, to: 0.43, factor: 0.68 } },
  valiant: own('greatsword', 1.3, 0.3),
  executioner: own('great_axe', 1.13, 0.45),
  warden: own('bronze_spear', 1.5, 0.45),
  kensai: own('naginata', 1.55, 0.58),
  dragoon: own('dragon_halberd', 1.5, 0.55),
  valkyrie: own('sky_spear', 1.5, 0.55),
  asura: null, // The gauntlets belong to the body
  reaper: own('scythe', 1.45, 0.55),
  berserker: own('war_axe', 0.72, 0),
  anubis: own('khopesh', 0.95, 0),
  monk: own('dragon_staff', 1.15, 0.7),
  poseidon: own('trident', 1.54, 0.55),
  surtr: own('flame_sword', 1.38, 0.3),
  raijin: own('thunder_club', 0.75, 0),
  fujin: own('war_fan', 0.6, 0),
  gaia: own('stone_hammer', 1.16, 0.4),
};

export interface WeaponProp {
  object: THREE.Group;
  material: THREE.MeshStandardMaterial | null;
  tip: number;
  maxLeftGrip: number;
}

function enableShadows(o: THREE.Object3D): void {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

/** Reshapes the cached source once; every fighter shares its geometry. */
function slimHandle(source: THREE.Group, { from, to, factor }: NonNullable<PropSpec['slimHandle']>): void {
  if (source.userData.slimmed) return;
  source.userData.slimmed = true;
  source.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, pos.getX(i) * THREE.MathUtils.lerp(factor, 1, THREE.MathUtils.smoothstep(pos.getY(i), from, to)));
    }
    pos.needsUpdate = true;
  });
}

export async function loadWeaponProp(cls: FighterClass, scale: number): Promise<WeaponProp | null> {
  const spec = WEAPON_PROPS[cls];
  if (!spec) return null;
  const source = await loadModel(`weapons/${spec.model}`);
  if (spec.slimHandle) slimHandle(source, spec.slimHandle);
  const model = source.clone(true);
  let material: THREE.MeshStandardMaterial | null = null;
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh.material as THREE.Material).name.endsWith('_glow')) return;
    if (!material) {
      material = (mesh.material as THREE.MeshStandardMaterial).clone();
      lightFighter(material, 'metal');
    }
    mesh.material = material;
  });
  const turned = new THREE.Group();
  turned.rotation.y = spec.yaw;
  model.position.y -= spec.gripY;
  turned.add(model);
  const object = new THREE.Group();
  object.scale.set(spec.girth * scale, spec.length * scale, spec.girth * scale);
  object.add(turned);
  enableShadows(object);
  return { object, material, tip: spec.tip * scale, maxLeftGrip: spec.maxLeftGrip };
}

export async function loadShieldProp(scale: number): Promise<THREE.Group> {
  const source = await loadModel('weapons/bronze_shield/bronze_shield.glb'); // Round, face on +Z, 0.92 m across
  const model = source.clone(true);
  const object = new THREE.Group();
  model.position.set(0, 0.02, 0);
  object.add(model);
  object.scale.setScalar(0.82 * scale);
  enableShadows(object);
  return object;
}
