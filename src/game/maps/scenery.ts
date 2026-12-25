import * as THREE from 'three';
import { StageId } from '../types';
import { scan, ScanName, scannedMaterial } from '../rendering/scans';
import { addBoulders } from './boulders';
import { addMist } from './mist';
import { buildOcean } from './oceanStage';
import { buildSky } from './skyStage';
import { createFlock } from './stageLife';
import { addMesh, at, GROUND_Y, StageKit, StageSet } from './stageKit';
import { addTrees, TreeSpot } from './trees';
import { addWater } from './water';

export interface Scenery {
  group: THREE.Group;
  /** Builds a stage's surroundings if they do not exist yet, still hidden. */
  prepare: (stage: StageId) => { objects: THREE.Object3D; loaded: Promise<unknown> };
  /** Shows the surroundings that belong to a stage; true if they include a terrace of their own. */
  show: (stage: StageId | null) => boolean;
  update: (time: number) => void;
}

/** Gravel round the terrace. Its outer edge thins out until only the painted meadow is left. */
const GRAVEL_SURFACE = /* glsl */ `
  float gr = length(at.xz);
  albedo = vec3(0.34, 0.30, 0.26) * texel * 2.0 * (0.75 + 0.5 * sFbm(at.xz * 0.5));
  float under = 0.0;
  for (int i = 0; i < TREES; i++) under = max(under, 1.0 - smoothstep(0.0, uTrees[i].z, distance(at.xz, uTrees[i].xy) + (sNoise(at.xz * 1.6) - 0.5) * 1.6));
  // Shade of the crowns, and their petals
  float petals = smoothstep(0.70 - 0.35 * under, 0.80 - 0.35 * under, sNoise(at.xz * 11.0) * 0.6 + sNoise(at.xz * 27.0) * 0.4);
  albedo = mix(albedo, uLitterTint * 0.75, petals * 0.75);
  shade = (1.0 - 0.45 * under) * smoothstep(16.6, 19.5, gr + 0.4);
  diffuseColor.a = 1.0 - smoothstep(24.0, 33.0, gr + (sFbm(at.xz * 0.35) - 0.5) * 9.0);
`;

const spots = (list: [number, number, number][], y: number): TreeSpot[] => list.map(([angle, distance, height]) => ({ angle, distance, height, y }));

export function buildScenery(kit: StageKit): Scenery {
  const group = new THREE.Group();
  const { keep } = kit;

  // ---------------------------------------------------------------- temple garden at noon
  const buildNoon = (): StageSet => {
    const noon: StageSet = { group: new THREE.Group(), props: [] };
    const trees = spots([[-21, 25, 12.9], [24, 27, 14.1], [63, 25, 12.6], [98, 29, 14.4], [139, 25, 13.2], [176, 30, 14.7], [-146, 25, 12.6], [-103, 28, 14.1], [-62, 26, 13.5]], GROUND_Y);
    const gravel = keep(scannedMaterial({ scan: 'gravel', size: 1.9, as: 'floor', transparent: true, surface: GRAVEL_SURFACE.replace('TREES', String(trees.length)) }));
    const compile = gravel.onBeforeCompile;
    gravel.onBeforeCompile = (shader, renderer) => {
      compile.call(gravel, shader, renderer);
      shader.uniforms.uTrees = { value: trees.map((t) => new THREE.Vector3(...at(t.angle, t.distance), t.height * 0.4)) };
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uTrees[${trees.length}];`);
    };
    const ground = addMesh(kit, noon.group, new THREE.RingGeometry(16.6, 36, 72, 2).rotateX(-Math.PI / 2).translate(0, GROUND_Y, 0), gravel);
    ground.receiveShadow = true;
    addTrees(kit, noon, 'trees_courtyard.webp', 128, trees, 5);
    noon.group.add(createFlock(kit, { count: 6, seed: 4, near: 45, far: 80, low: 14, high: 24, size: 0.5 }));
    return noon;
  };

  // ---------------------------------------------------------------- maple lake at sunset
  const buildDusk = (): StageSet => {
    const dusk: StageSet = { group: new THREE.Group(), props: [] };
    const isles: [number, number, number][] = [[24, 31, 3.4], [70, 28, 2.7], [104, 33, 3.6], [150, 28, 2.8], [-168, 33, 3.6], [-124, 28, 2.8], [-88, 32, 3.4]];
    const hems = addBoulders(kit, dusk, isles, GROUND_Y, 0x8a7f78, 'albedo = mix(albedo, vec3(0.10, 0.085, 0.030) * texel * 2.0, up * smoothstep(0.35, 0.6, sFbm(at.xz * 0.7)));', 21);
    addTrees(kit, dusk, 'trees_dusk.webp', -23, isles.map(([angle, distance, size], i) => ({ angle, distance, height: 9.4 + (i % 3) * 1.1, y: GROUND_Y + size * 0.5 })), 9);
    addWater(kit, dusk, GROUND_Y, 16, {
      waves: 0.16, deep: [0.010, 0.020, 0.024], bed: [0.16, 0.12, 0.08], clear: 1.6, trodden: false, hems: [new THREE.Vector3(0, 0, 17.35), ...hems],
      depth: 'depth = clamp(min(r - 17.0, hem + 0.3) * 0.5, 0.05, 6.0);',
    });
    dusk.group.add(createFlock(kit, { count: 7, seed: 8, near: 45, far: 80, low: 10, high: 20, size: 0.55 }));
    return dusk;
  };

  // ---------------------------------------------------------------- moonlit valley full of mist
  const buildDawn = (): StageSet => {
    const dawn: StageSet = { group: new THREE.Group(), props: [] };
    const isles: [number, number, number][] = [[-31, 30, 3.2], [-74, 27, 2.6], [-112, 32, 3.4], [-158, 28, 2.8], [161, 33, 3.4], [118, 28, 2.7], [72, 32, 3.4]];
    addBoulders(kit, dawn, isles, GROUND_Y - 0.5, 0x7d7f80, 'albedo = mix(albedo, vec3(0.045, 0.06, 0.03) * texel * 2.0, up * smoothstep(0.4, 0.6, sFbm(at.xz * 0.7)));', 23);
    addMist(kit, dawn, GROUND_Y - 0.1, 16.6, 125, 0.92);
    addMist(kit, dawn, GROUND_Y + 0.75, 19, 125, 0.92);
    return dawn;
  };

  const builders: Record<StageId, () => StageSet> = {
    courtyard: buildNoon,
    dusk: buildDusk,
    dawn: buildDawn,
    sky: () => buildSky(kit),
    ocean: () => buildOcean(kit),
  };
  const surfaces: Record<StageId, ScanName[]> = {
    courtyard: ['stone', 'wood', 'rock', 'gravel'], dusk: ['stone', 'wood', 'rock'], dawn: ['stone', 'wood', 'rock'], sky: ['marble', 'rock'], ocean: ['stone', 'wood', 'rock'],
  };
  const sets: Partial<Record<StageId, StageSet>> = {};
  let shown: StageId | null = null;
  const build = (stage: StageId): StageSet => {
    let set = sets[stage];
    if (!set) {
      set = sets[stage] = builders[stage]();
      set.group.visible = false;
      for (const i of set.props) kit.hider.setEnabled(i, false);
      group.add(set.group);
    }
    return set;
  };

  return {
    group,
    prepare: (stage) => {
      const set = build(stage);
      return { objects: set.group, loaded: Promise.all([...(set.loaded ?? []), ...surfaces[stage].map((name) => scan(name).ready)]) };
    },
    show: (stage) => {
      shown = stage;
      const next = stage && build(stage);
      for (const set of Object.values(sets)) {
        set.group.visible = set === next;
        for (const i of set.props) kit.hider.setEnabled(i, set === next);
      }
      return !!next && !!next.ownTerrace;
    },
    update: (time) => {
      if (shown) sets[shown]?.update?.(time);
    },
  };
}
