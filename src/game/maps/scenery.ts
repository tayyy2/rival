import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { StageId } from '../types';
import { PropHider } from '../rendering/seeThrough';
import { PANORAMA_GLSL } from '../rendering/stageEnvironment';
import { paint, PAINT_GLSL, paintedMaterial } from '../rendering/stagePaint';
import { createLeafAtlas, createRng, Rng, sowGrass, Species, TreeSpec } from './foliage';
import { buildOcean } from './oceanStage';
import { buildSky } from './skyStage';
import { addIslands, addMesh, addTrees, at, box, BuildingPalette, DISC_VERT, GROUND_Y, hall, pagoda, rock, StageKit, StageSet, tinted } from './stageKit';

export interface Scenery {
  group: THREE.Group;
  /** Builds a stage's surroundings if they do not exist yet, still hidden. */
  prepare: (stage: StageId) => THREE.Object3D;
  /** Shows the surroundings that belong to a stage; true if they include a terrace of their own. */
  show: (stage: StageId | null) => boolean;
  /** Frees the pictures of a stage that is not shown. They are uploaded again when it returns. */
  release: (stage: StageId) => void;
  update: (time: number) => void;
  dispose: () => void;
}

/** Evening lake: the painted sky upside down, broken up by a few long brush-stroke ripples. */
const WATER_FRAG = /* glsl */ `
  varying vec3 vPos;
  ${PAINT_GLSL}
  ${PANORAMA_GLSL}
  void main() {
    vec3 eye = vPos - cameraPosition;
    float dist = length(eye);
    vec3 dir = eye / dist;
    vec2 p = vPos.xz;
    float t = uPaintTime;
    float near = exp(-dist * 0.02);
    float wave = pNoise(p * vec2(0.5, 0.9) + vec2(t * 0.16, t * 0.1)) - 0.5;
    wave += (pNoise(p * vec2(1.3, 1.9) - vec2(t * 0.21, -t * 0.13)) - 0.5) * 0.6 * near;
    vec3 r = vec3(dir.x + wave * 0.09, abs(dir.y) + 0.012 + abs(wave) * 0.10, dir.z + wave * 0.05);
    vec3 col = panorama(r);
    // Looking down one sees into the water instead of the sky
    float down = smoothstep(0.02, 0.55, abs(dir.y));
    col = mix(col, vec3(0.115, 0.045, 0.155), 0.22 + 0.5 * down);
    // Ripple crests catch the sun along its path
    vec2 glow = normalize(vec2(-0.3907, -0.9205));
    float path = pow(max(dot(normalize(dir.xz), glow), 0.0), 60.0);
    float crest = pNoise(p * vec2(0.55, 2.6) + vec2(t * 0.25, t * 0.5)) * 0.6 + pNoise(p * vec2(1.4, 5.0) - vec2(t * 0.3, t * 0.42)) * 0.4;
    col = mix(col, vec3(0.93, 0.63, 0.27), pStep(0.60 - path * 0.16, crest, 0.02) * (0.10 + 0.9 * path) * (0.45 + 0.55 * exp(-dist * 0.012)));
    // Ring of light where the water laps against the terrace
    float shore = length(p) - 18.05 + (pNoise(p * 0.9 + t * 0.12) - 0.5) * 0.7;
    col = mix(col, vec3(0.93, 0.56, 0.36), (1.0 - pStep(0.28, abs(shore - 0.5 - 0.18 * sin(t * 0.7)), 0.05)) * 0.5);
    vec3 far = panorama(vec3(dir.x, -min(dir.y, -0.004), dir.z));
    col = mix(col, far, smoothstep(70.0, 140.0, dist) * 0.8);
    gl_FragColor = vec4(paintToHdr(min(col, vec3(0.88))), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Sea of mist: slow banks in three flat tones that brighten under the moon. */
const MIST_FRAG = /* glsl */ `
  varying vec3 vPos;
  ${PAINT_GLSL}
  ${PANORAMA_GLSL}
  float bank(vec2 p) { return pNoise(p) * 0.55 + pNoise(p * 2.1 + 5.0) * 0.28 + pNoise(p * 4.6 + 9.0) * 0.17; }
  void main() {
    vec3 eye = vPos - cameraPosition;
    float dist = length(eye);
    vec2 p = vPos.xz * vec2(0.062, 0.085);
    p += (vec2(pNoise(vPos.xz * 0.05), pNoise(vPos.zx * 0.05 + 7.0)) - 0.5) * 1.6;
    vec2 drift = vec2(uPaintTime * 0.012, uPaintTime * 0.005);
    float n = bank(p + drift);
    float lit = n - bank(p + drift + uSunDir.xz * vec2(0.22, 0.22));
    vec3 col = mix(vec3(0.085, 0.125, 0.32), vec3(0.14, 0.215, 0.44), smoothstep(0.36, 0.42, n));
    col = mix(col, vec3(0.215, 0.34, 0.55), smoothstep(0.50, 0.55, n + lit * 0.5));
    col = mix(col, vec3(0.34, 0.51, 0.68), smoothstep(0.60, 0.65, n + lit * 1.1));
    vec3 dir = eye / dist;
    vec3 far = panorama(vec3(dir.x, min(dir.y, -0.01), dir.z));
    col = mix(col, far, smoothstep(26.0, 115.0, dist));
    gl_FragColor = vec4(paintToHdr(min(col, vec3(0.86))), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const MEADOW_SURFACE = /* glsl */ `
  vec2 mp = vPaintPos.xz;
  float mr = length(mp);
  vec2 mw = mp + (vec2(pNoise(mp * 0.35), pNoise(mp.yx * 0.35 + 4.0)) - 0.5) * 3.0;
  float patches = pNoise(mw * 0.085) * 0.65 + pNoise(mw * 0.23 + 3.0) * 0.35;
  vec3 grass = mix(vec3(0.105, 0.33, 0.105), vec3(0.18, 0.44, 0.115), pStep(0.40, patches, 0.012));
  grass = mix(grass, vec3(0.31, 0.57, 0.15), pStep(0.55, patches, 0.012));
  float strokes = pNoise(mp * vec2(2.6, 0.9) + pNoise(mp * 0.7) * 3.0);
  grass *= 1.0 + 0.13 * (pStep(0.62, strokes, 0.02) - pStep(0.66, 1.0 - strokes, 0.02));
  // Fallen petals drift together under the trees
  float drift = pNoise(mw * 0.13 + 20.0);
  float petals = pStep(0.80 - 0.42 * smoothstep(0.52, 0.72, drift), pNoise(mp * 3.4), 0.02);
  grass = mix(grass, vec3(0.86, 0.43, 0.55), petals * 0.72 * (1.0 - smoothstep(38.0, 60.0, mr)));
  // Sand path from the steps through the gate
  float path = abs(mp.x + (pNoise(vec2(mp.y * 0.22, 2.0)) - 0.5) * 1.4) - 3.6 - (pNoise(vec2(mp.y * 1.3, mp.x * 0.4)) - 0.5) * 0.7;
  float onPath = (1.0 - pStep(0.0, path, 0.03)) * step(mp.y, 0.0);
  vec3 sand = mix(vec3(0.60, 0.47, 0.31), vec3(0.72, 0.60, 0.42), pStep(0.5, pNoise(mp * 0.9), 0.02));
  diffuseColor.rgb = mix(grass, sand, onPath);
  // Shade that hugs the terrace and lies under the trees
  float hug = 1.0 - pStep(19.1 + pNoise(mp * 0.8) * 0.5, mr, 0.05);
  float under = 0.0;
  for (int i = 0; i < TREE_COUNT; i++) {
    vec2 q = mp - uTrees[i].xy;
    under = max(under, 1.0 - pStep(uTrees[i].z, length(q) + (pNoise(mp * 1.5) - 0.5) * 1.8, 0.05));
  }
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.58, 0.72), max(hug, under));
`;

export function buildScenery(hider: PropHider, glow: THREE.Texture): Scenery {
  const group = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T): T => {
    trash.push(d);
    return d;
  };
  const atlas = keep(createLeafAtlas());

  const disc = keep(new THREE.RingGeometry(16, 150, 72, 5).rotateX(-Math.PI / 2));
  const building = keep(paintedMaterial({ vertexColors: true, mottle: 0.03, rim: 0.1, air: true, side: THREE.DoubleSide }));
  const stone = keep(paintedMaterial({ vertexColors: true, mottle: 0.2, rim: 0.3, air: true }));
  const bark = keep(paintedMaterial({ color: 0x6b4538, mottle: 0.2, rim: 0.3, air: true }));
  const barkCool = keep(paintedMaterial({ color: 0x5a5560, mottle: 0.2, rim: 0.4, air: true }));
  for (const m of [bark, barkCool]) hider.patch(m);
  const kit: StageKit = { hider, atlas, glow, keep, building, stone };
  const mesh = (parent: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material) => addMesh(kit, parent, geo, mat);

  // Paper lanterns: afloat on the lake at dusk, rising over the mist before dawn
  const lanternGeo = keep(new THREE.CylinderGeometry(0.34, 0.26, 0.62, 8, 1));
  const lanternMat = keep(new THREE.ShaderMaterial({
    uniforms: { ...paint.uniforms },
    vertexShader: /* glsl */ `
      varying float vY;
      varying vec3 vN;
      void main() {
        vY = position.y;
        vN = normalize(mat3(viewMatrix) * mat3(modelMatrix * instanceMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vY;
      varying vec3 vN;
      ${PAINT_GLSL}
      void main() {
        float hot = smoothstep(0.34, -0.3, vY) * (0.6 + 0.4 * vN.z);
        vec3 col = mix(vec3(0.80, 0.22, 0.06), vec3(0.95, 0.62, 0.22), smoothstep(0.2, 0.75, hot));
        // Lanterns keep burning when an ultimate darkens the stage
        gl_FragColor = vec4(paintToHdr(col) / max(uPaintDim, 0.3) * 1.15, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  const floating = (set: StageSet, count: number, seed: number, place: (rnd: Rng) => THREE.Vector4, bob: number, wander: number) => {
    const rnd = createRng(seed);
    const spots = Array.from({ length: count }, () => place(rnd));
    const inst = new THREE.InstancedMesh(lanternGeo, lanternMat, count);
    inst.frustumCulled = false;
    keep(inst);
    set.group.add(inst);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    set.update = (time) => {
      spots.forEach((s, i) => {
        const w = i * 1.7;
        e.set(Math.sin(time * 0.5 + w) * 0.06, w, Math.cos(time * 0.43 + w) * 0.06);
        m.compose(
          new THREE.Vector3(s.x + Math.sin(time * 0.07 + w) * wander, s.y + Math.sin(time * 0.35 + w) * bob, s.z + Math.cos(time * 0.06 + w) * wander),
          q.setFromEuler(e), new THREE.Vector3(s.w, s.w, s.w)
        );
        inst.setMatrixAt(i, m);
      });
      inst.instanceMatrix.needsUpdate = true;
    };
    set.update(0);
  };

  const temple: BuildingPalette = { roof: 0x4f7f9a, trim: 0xd9c08a, post: 0xc8452f, wall: 0xf3ead6, base: 0xb9b2a6 };

  // ---------------------------------------------------------------- cherry blossom noon
  const buildNoon = (): StageSet => {
    const noon: StageSet = { group: new THREE.Group(), props: [] };
    const rnd = createRng(5);
    const trees: TreeSpec[] = [
      [-24, 28, 1.12, 0], [22, 30, 1.2, 0], [44, 26, 1.0, 0], [68, 33, 1.25, 1], [98, 27, 1.05, 0], [122, 34, 1.3, 2], [147, 27, 1.08, 0], [171, 33, 1.2, 0],
      [-165, 27, 1.05, 1], [-141, 33, 1.3, 0], [-116, 27, 1.0, 0], [-90, 32, 1.2, 2], [-66, 27, 1.1, 0], [-45, 35, 1.3, 1],
      // Beyond the wall, only the crowns show
      [12, 50, 1.4, 2], [34, 52, 1.5, 0], [-13, 52, 1.45, 1], [-34, 50, 1.4, 2], [58, 50, 1.5, 2], [82, 53, 1.45, 0], [112, 50, 1.5, 0], [135, 53, 1.5, 2], [160, 50, 1.4, 0],
      [-175, 52, 1.5, 2], [-152, 50, 1.45, 0], [-128, 53, 1.5, 2], [-104, 50, 1.5, 0], [-54, 53, 1.5, 0],
    ].map(([a, r, s, ramp]) => {
      const [x, z] = at(a, r);
      return { x, z, y: GROUND_Y, scale: s, species: 'blossom' as Species, ramp };
    });
    const spots = [];
    for (let i = 0; i < 620; i++) {
      const a = rnd() * 360;
      const r = 18.6 + Math.pow(rnd(), 1.3) * 20;
      const [x, z] = at(a, r);
      if (z < 0 && Math.abs(x) < 4.6) continue;
      spots.push({ x, z, y: GROUND_Y, size: 0.4 + rnd() * 0.45, ramp: 3 });
    }
    const near = trees.filter((t) => Math.hypot(t.x, t.z) < 40);
    const meadow = keep(paintedMaterial({
      mottle: 0, rim: 0, air: true, surface: MEADOW_SURFACE.replace('TREE_COUNT', String(near.length)),
    }));
    const compile = meadow.onBeforeCompile;
    meadow.onBeforeCompile = (shader, renderer) => {
      compile.call(meadow, shader, renderer);
      shader.uniforms.uTrees = { value: near.map((t) => new THREE.Vector3(t.x + 0.8, t.z - 0.6, 3.4 * t.scale)) };
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uTrees[${near.length}];`);
    };
    const ground = new THREE.Mesh(disc, meadow);
    ground.position.y = GROUND_Y;
    noon.group.add(ground);
    addTrees(kit, noon, trees, sowGrass(spots, rnd), [
      [0xb9628f, 0xe58fb0, 0xf7b9cb, 0xffdbe0],
      [0xc5779f, 0xeaa3bf, 0xf9cbd6, 0xffe6e4],
      [0x2c7a55, 0x4aa257, 0x86c85c, 0xb9e06f],
      [0x3f9a45, 0x5bb548, 0x86cc52, 0xaedd66],
    ], 11, bark);

    // Plastered garden wall with a tiled coping, open towards the gate
    const open = 0.16;
    const lathe = (pts: [number, number][], hex: number) => {
      const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 84, Math.PI + open, Math.PI * 2 - open * 2);
      return tinted(g, hex);
    };
    mesh(noon.group, mergeGeometries([
      lathe([[41.75, -1.2], [41.75, -0.35], [41.9, -0.35]], 0xaaa79e),
      lathe([[41.9, -0.35], [41.9, 1.25]], 0xdccaae),
      ...[0, 0.3, 0.6, 0.9].map((y) => lathe([[41.86, y], [41.86, y + 0.05]], 0xc9b08c)),
      lathe([[41.2, 1.12], [41.2, 1.24], [42.2, 1.78], [43.2, 1.24]], 0x4c7590),
      lathe([[41.95, 1.72], [41.95, 1.94], [42.45, 1.94], [42.45, 1.72]], 0x6f9ab0),
    ])!, building);
    const p = mesh(noon.group, pagoda(temple, 5), building);
    p.position.set(at(-58, 66)[0], GROUND_Y, at(-58, 66)[1]);
    p.rotation.y = 0.5;
    const h = mesh(noon.group, hall(temple), building);
    h.position.set(at(74, 58)[0], GROUND_Y, at(74, 58)[1]);
    h.rotation.y = THREE.MathUtils.degToRad(-74);
    const h2 = mesh(noon.group, hall(temple), building);
    h2.position.set(at(-168, 62)[0], GROUND_Y, at(-168, 62)[1]);
    h2.rotation.y = THREE.MathUtils.degToRad(168);
    return noon;
  };

  // ---------------------------------------------------------------- maple lake at sunset
  const buildDusk = (): StageSet => {
    const dusk: StageSet = { group: new THREE.Group(), props: [] };
    const water = keep(new THREE.ShaderMaterial({ vertexShader: DISC_VERT, fragmentShader: WATER_FRAG, uniforms: { ...paint.uniforms } }));
    const lake = new THREE.Mesh(disc, water);
    lake.position.y = GROUND_Y;
    dusk.group.add(lake);
    const isles: [number, number, number][] = [[24, 34, 4.4], [47, 28, 3.6], [72, 36, 5], [101, 29, 3.8], [128, 37, 5], [154, 28, 3.6], [180, 36, 4.8], [-153, 29, 3.8], [-127, 36, 5], [-101, 28, 3.6], [-75, 36, 4.8], [-55, 47, 4.6], [35, 78, 11], [-140, 84, 12]];
    addIslands(kit, dusk, isles, 0x9a7484, 0xc77a4e, 21);
    const trees = isles.slice(0, 12).flatMap(([a, r, size], i) => {
      const [x, z] = at(a, r);
      const main: TreeSpec = { x, z, y: GROUND_Y + size * 0.25, scale: 0.98 + (i % 3) * 0.12, species: 'maple', ramp: i % 3 };
      const [x2, z2] = at(a + 5.5, r + 2.6);
      return i % 3 === 1 ? [main] : [main, { x: x2, z: z2, y: GROUND_Y + size * 0.1, scale: 0.72, species: 'maple' as Species, ramp: (i + 1) % 3, partner: main }];
    });
    const shore: TreeSpec[] = [[28, 80, 1.5, 0], [42, 81, 1.6, 1], [32, 71, 1.2, 2], [-134, 86, 1.6, 0], [-147, 86, 1.5, 2], [-137, 76, 1.3, 1]].map(([a, r, s, ramp]) => {
      const [x, z] = at(a, r);
      return { x, z, y: GROUND_Y + 1.5, scale: s, species: 'maple', ramp };
    });
    const rnd = createRng(9);
    const reeds = [];
    for (const [a, r, size] of isles.slice(0, 12)) {
      const [x, z] = at(a, r);
      for (let i = 0; i < 16; i++) {
        const b = rnd() * 6.28;
        reeds.push({ x: x + Math.cos(b) * size * (0.7 + rnd() * 0.75), z: z + Math.sin(b) * size * (0.6 + rnd() * 0.6), y: GROUND_Y - 0.1, size: 1.0 + rnd() * 0.9, ramp: 3 });
      }
    }
    addTrees(kit, dusk, [...trees, ...shore], sowGrass(reeds, rnd), [
      [0x7a2444, 0xb8323f, 0xe8573c, 0xff9950],
      [0x8a3340, 0xcf5a35, 0xf58f3a, 0xffc763],
      [0x6b2350, 0x9c2c50, 0xd4484c, 0xf98a62],
      [0x8f4f4a, 0xc07c4a, 0xe8ac5a, 0xffd98a],
    ], 31, bark);
    const p = mesh(dusk.group, pagoda({ ...temple, roof: 0x5b4a78, wall: 0xe9c9b4 }, 4), building);
    p.position.set(at(35, 78)[0], GROUND_Y + 4.6, at(35, 78)[1]);
    p.rotation.y = -0.4;
    floating(dusk, 22, 51, (rnd) => {
      const [x, z] = at(rnd() * 360, 20.5 + rnd() * 26);
      return new THREE.Vector4(x, GROUND_Y + 0.3, z, 0.9 + rnd() * 0.4);
    }, 0.04, 0.5);
    return dusk;
  };

  // ---------------------------------------------------------------- moonlit peaks above the mist
  const buildDawn = (): StageSet => {
    const dawn: StageSet = { group: new THREE.Group(), props: [] };
    const mist = keep(new THREE.ShaderMaterial({ vertexShader: DISC_VERT, fragmentShader: MIST_FRAG, uniforms: { ...paint.uniforms } }));
    const sea = new THREE.Mesh(disc, mist);
    sea.position.y = GROUND_Y - 0.35;
    dawn.group.add(sea);
    const isles: [number, number, number][] = [[-28, 33, 4.6], [-52, 28, 3.8], [-79, 36, 5.2], [-106, 28, 3.8], [-133, 35, 5], [-160, 28, 3.8], [173, 36, 5.2], [146, 28, 3.8], [119, 36, 5], [92, 28, 3.8], [64, 35, 5], [44, 46, 5.4], [-44, 72, 12], [110, 80, 12]];
    addIslands(kit, dawn, isles, 0x6d83a4, 0x5f9a92, 23);
    const trees = isles.slice(0, 12).flatMap(([a, r, size], i) => {
      const [x, z] = at(a, r);
      const main: TreeSpec = { x, z, y: GROUND_Y + size * 0.25, scale: 0.95 + (i % 3) * 0.13, species: 'pine', ramp: i % 2 };
      const [x2, z2] = at(a - 5.5, r + 2.2);
      return i % 3 === 1 ? [main] : [main, { x: x2, z: z2, y: GROUND_Y + size * 0.1, scale: 0.66, species: 'pine' as Species, ramp: (i + 1) % 2, partner: main }];
    });
    const far: TreeSpec[] = [[-37, 74, 1.5, 0], [-51, 76, 1.6, 1], [-42, 63, 1.1, 0], [104, 82, 1.6, 0], [117, 82, 1.5, 1], [108, 70, 1.2, 1]].map(([a, r, s, ramp]) => {
      const [x, z] = at(a, r);
      return { x, z, y: GROUND_Y + 1.5, scale: s, species: 'pine', ramp };
    });
    addTrees(kit, dawn, [...trees, ...far], [], [
      [0x1a2f5e, 0x22506f, 0x3a7c84, 0x7ec0b4],
      [0x20306a, 0x2c4c7e, 0x477a98, 0x8ac0cc],
    ], 41, barkCool);
    const p = mesh(dawn.group, pagoda({ roof: 0x35568c, trim: 0xbfc9c4, post: 0xa8485a, wall: 0xf2d9a0, base: 0x7d90ab }, 4), building);
    p.position.set(at(-44, 72)[0], GROUND_Y + 5, at(-44, 72)[1]);
    p.rotation.y = 0.5;
    floating(dawn, 44, 52, (rnd) => {
      const r = 26 + rnd() * 62;
      const [x, z] = at(rnd() * 360, r);
      return new THREE.Vector4(x, 1.5 + rnd() * r * 0.32, z, 1.0 + rnd() * 0.7);
    }, 0.5, 1.6);
    return dawn;
  };

  const builders: Record<StageId, () => StageSet> = {
    courtyard: buildNoon,
    dusk: buildDusk,
    dawn: buildDawn,
    sky: () => buildSky(kit),
    ocean: () => buildOcean(kit),
  };
  const sets: Partial<Record<StageId, StageSet>> = {};
  let shown: StageId | null = null;
  const prepare = (stage: StageId): StageSet => {
    let set = sets[stage];
    if (!set) {
      set = sets[stage] = builders[stage]();
      set.group.visible = false;
      for (const i of set.props) hider.setEnabled(i, false);
      group.add(set.group);
    }
    return set;
  };
  const show = (stage: StageId | null): boolean => {
    shown = stage;
    const next = stage && prepare(stage);
    for (const set of Object.values(sets)) {
      set.group.visible = set === next;
      for (const i of set.props) hider.setEnabled(i, set === next);
    }
    return !!next && !!next.ownTerrace;
  };

  return {
    group,
    prepare: (stage) => prepare(stage).group,
    show,
    release: (stage) => sets[stage]?.textures?.forEach((t) => t.dispose()),
    update: (time) => {
      if (shown) sets[shown]?.update?.(time);
    },
    dispose: () => trash.forEach((d) => d.dispose()),
  };
}
