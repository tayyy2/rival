import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS, PillarObstacle, STAGE_CONFIGS, StageId } from '../types';
import { scannedMaterial } from '../rendering/scans';
import { PropHider } from '../rendering/seeThrough';
import { LIGHT_GLSL, stageLight } from '../rendering/stageLight';
import { ArenaTextures } from '../rendering/textures';
import { buildScenery } from './scenery';
import { addMesh, addSolid, addTerrace, block, createPropMaterials, DAMP_GLSL, PILLARS, StageKit, stoneLantern, tinted, TINT, turned } from './stageKit';
import { addHalo, clothMaterial } from './stageLife';
import { addTorii } from './torii';

export interface ArenaBuild {
  group: THREE.Group;
  pillars: PillarObstacle[];
  /** Clears tall props out of the line of sight. */
  hider: PropHider;
  update: (time: number) => void;
  dispose: () => void;
}

/** Rings of granite slabs round a carved blossom. */
const FLOOR_SURFACE = /* glsl */ `
  vec2 fp = at.xz;
  vec2 fw = fp + (vec2(sNoise(fp * 1.9), sNoise(fp.yx * 1.9 + 9.0)) - 0.5) * 0.03;
  float fr = length(fw);
  float fa = atan(fw.y, fw.x) / 6.2831853 + 0.5;
  float px = max(length(dFdx(fp)), length(dFdy(fp)));
  float ring = fr < 2.1 ? 0.0 : floor((fr - 2.1) / 1.44) + 1.0;
  float inRing = fr < 2.1 ? fr : fract((fr - 2.1) / 1.44) * 1.44;
  float edgeR = fr < 2.1 ? 2.1 - fr : min(inRing, 1.44 - inRing);
  float slabs = ring < 0.5 ? 6.0 : floor(ring * 5.0 + 5.0);
  float turn = fa * slabs + sHash(vec2(ring, 3.0));
  float slab = floor(turn);
  float along = fract(turn);
  float edgeA = ring < 0.5 ? 9.0 : min(along, 1.0 - along) * 6.2831853 * fr / slabs;
  float id = ring < 0.5 ? 0.31 : sHash(vec2(ring * 7.0 + 1.0, mod(slab, slabs) + 2.0));
  laySlab(fp, id);
  albedo = mix(vec3(0.290, 0.268, 0.238), vec3(0.225, 0.217, 0.205), smoothstep(0.3, 0.7, fract(id * 5.3))) * (0.80 + 0.42 * fract(id * 7.3)) * texel * 2.0;
  // Old water marks and lichen run across the slabs
  float stain = sFbm(fp * 0.31);
  albedo *= mix(0.68, 1.10, smoothstep(0.30, 0.66, stain + (texel.g - 0.5) * 0.25));
  albedo = mix(albedo, vec3(0.29, 0.29, 0.25), 0.22 * smoothstep(0.66, 0.74, sNoise(fp * 6.0) * 0.55 + sNoise(fp * 17.0) * 0.45) * smoothstep(0.45, 0.6, stain));
  float edge = min(edgeR, edgeA) - 0.010 * smoothstep(0.55, 0.85, sNoise(fp * 7.0)) - 0.005 * sNoise(fp * 23.0);
  float gap = 0.007;
  float joint = (1.0 - smoothstep(gap - px * 0.5, gap + px * 0.8, edge)) * min(1.0, 0.03 / px);
  // The carved blossom and the bands round it
  float flower = 0.52 + 0.82 * pow(abs(cos(fa * 18.849556)), 0.55);
  float carve = min(min(abs(fr - flower) * 0.75, abs(fr - 1.62)), min(abs(fr - 0.36), abs(fr - 0.24)));
  float groove = (1.0 - smoothstep(0.016, 0.03 + px, carve)) * step(fr, 1.8);
  vec3 dirt = mix(vec3(0.052, 0.044, 0.033), vec3(0.058, 0.070, 0.026), smoothstep(0.42, 0.62, sNoise(fp * 0.8 + 4.0))) * (0.6 + 0.8 * sNoise(fp * 30.0));
  albedo = mix(albedo, dirt, max(joint, groove * 0.62));
  ${DAMP_GLSL}
  rough = mix(rough, 1.0, joint * (1.0 - damp * 0.7));
  vec2 outward = fp / max(length(fp), 0.01);
  float worn = smoothstep(0.045, 0.012, edge) * (1.0 - joint) * min(1.0, 0.02 / px);
  slope += worn * 0.32 * (edgeR < edgeA ? outward * (fr < 2.1 || inRing > 0.72 ? 1.0 : -1.0) : vec2(-outward.y, outward.x) * (along > 0.5 ? 1.0 : -1.0));
  shade = mix(1.0, 0.55, max(joint, groove) * 0.9) * (0.45 + 0.55 * smoothstep(0.0, 0.7, ${(ARENA_RADIUS - 0.62).toFixed(2)} - fr));
  // Petals and leaves the wind has left, thicker towards the kerb
  for (int layer = 0; layer < 2; layer++) {
    float grid = layer == 0 ? 3.1 : 4.7;
    vec2 lp = fp * grid + float(layer) * 7.3;
    vec2 lc = floor(lp);
    float lh = sHash(lc + 31.0);
    if (fract(lh * 17.0) < 1.0 - uLitter * (0.10 + 0.9 * smoothstep(6.0, 16.0, fr))) continue;
    vec2 lq = fract(lp) - 0.3 - 0.4 * vec2(sHash(lc + 7.0), sHash(lc + 13.0));
    float la = lh * 40.0;
    lq = vec2(lq.x * cos(la) - lq.y * sin(la), lq.x * sin(la) + lq.y * cos(la)) * vec2(1.0, 1.5 + lh);
    float leaf = 1.0 - smoothstep(0.075, 0.075 + px * grid * 1.2, length(lq) + lq.x * 0.3);
    albedo = mix(albedo, uLitterTint * (0.65 + 0.6 * fract(lh * 91.0)), leaf);
    rough = mix(rough, 0.75, leaf);
  }
`;

/** Each petal drifts through its own stretch of a box round the terrace and re-enters on the far side. */
const MOTE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uViewHeight;
  varying float vSeed;
  varying float vShow;
  void main() {
    vSeed = fract(position.x * 7.0 + position.y * 13.0);
    float t = uTime;
    vec3 p = vec3(position.x, 1.0 - fract(position.y + t * (0.42 + 0.35 * vSeed) / 9.0), fract(position.z + t * 0.55 / 40.0));
    vShow = smoothstep(0.0, 0.06, p.y) * smoothstep(1.0, 0.94, p.y) * smoothstep(0.0, 0.05, p.z) * smoothstep(1.0, 0.95, p.z);
    p = vec3(p.x * 40.0 - 20.0, p.y * 9.0 + 0.05, p.z * 40.0 - 20.0);
    p.x += sin(t * 0.7 + vSeed * 40.0) * 0.9;
    p.y += sin(t * 1.3 + vSeed * 60.0) * 0.18;
    vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
    // Nothing large and blurry in front of the lens, nothing across the fighters' faces
    vShow *= smoothstep(6.0, 9.0, -mv.z) * max(smoothstep(6.0, 9.0, length(p.xz)), smoothstep(2.3, 3.0, p.y));
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.075 + 0.05 * vSeed) * projectionMatrix[1][1] * 0.5 * uViewHeight / max(-mv.z, 0.1);
  }
`;

const MOTE_FRAG = /* glsl */ `
  uniform vec3 uTint;
  varying float vSeed;
  varying float vShow;
  ${LIGHT_GLSL}
  void main() {
    // A petal turning in the wind: an ellipse that keeps changing its width, darker on one half
    vec2 q = (gl_PointCoord - 0.5) * 2.0;
    float a = uTime * (0.8 + vSeed) + vSeed * 30.0;
    q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
    float flip = sin(uTime * (1.4 + vSeed * 1.3) + vSeed * 90.0);
    q.y /= 0.28 + 0.5 * abs(flip);
    float alpha = smoothstep(0.86, 0.62, length(q * vec2(1.0, 1.0 + 0.35 * q.x)));
    vec3 col = uTint * (uSunLight * (flip > 0.0 ? 0.24 : 0.09) + uSkyLight * 0.45) * uDim;
    gl_FragColor = vec4(col, alpha * vShow);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function buildArena(textures: ArenaTextures, initialStage: StageId): ArenaBuild {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const pillars: PillarObstacle[] = [];
  const hider = new PropHider();
  // The first eight props are the pillars, in the order of `PILLARS`
  for (const { x, z, shaft } of PILLARS) {
    pillars.push({ x, z, radius: 0.74, height: shaft + 1.0 });
    hider.add(x, z, 0.85, 1.6);
  }
  const kit: StageKit = { hider, glow: textures.sparkSprite, keep, materials: createPropMaterials(hider, keep) };

  // Floor, pillars and gate that courtyard, dusk and dawn have in common
  const shrine = new THREE.Group();
  group.add(shrine);
  const { stone, bronze, paper } = kit.materials;
  addTerrace(keep, shrine, { floor: keep(scannedMaterial({ scan: 'stone', size: 2.6, relief: 1.1, as: 'floor', surface: FLOOR_SURFACE })), side: stone, kerb: TINT.granite, inlay: bronze });
  addSolid(kit, shrine, mergeGeometries([0, 1, 2, 3].map((i) => block(9, 0.4, 1.25, 0, -0.24 - i * 0.35, -ARENA_RADIUS - 0.35 - i * 0.98, TINT.granite, 0.04)))!, stone);

  const stones: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const panes: THREE.BufferGeometry[] = [];
  const flags: THREE.BufferGeometry[] = [];
  const halos: THREE.Sprite[] = [];
  PILLARS.forEach(({ x, z, turn, tall, shaft }, i) => {
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
    if (!tall) {
      const l = stoneLantern(shaft, TINT.granite, TINT.graniteDark);
      stones.push(...l.stone.map(place));
      panes.push(place(l.panes));
      const halo = addHalo(kit, shrine, x, l.lamp, z, 1.9, 0xffa04a, 0.1);
      halos.push(halo);
      hider.attach(i, halo);
      return;
    }
    // Column of four drums with a groove between them, slightly fuller in the middle
    const drums = 4;
    const outline: [number, number][] = [];
    for (let d = 0; d < drums; d++) {
      const [lo, hi] = [d / drums, (d + 1) / drums];
      const r = (t: number) => 0.53 - 0.085 * t * t;
      outline.push([r(lo) - 0.02, 0.6 + lo * shaft], [r(lo), 0.622 + lo * shaft], [r((lo + hi) / 2), 0.6 + ((lo + hi) / 2) * shaft], [r(hi), 0.578 + hi * shaft], [r(hi) - 0.02, 0.6 + hi * shaft]);
    }
    stones.push(...[
      block(1.66, 0.34, 1.66, 0, 0.17, 0, TINT.graniteDark, 0.04), block(1.36, 0.28, 1.36, 0, 0.47, 0, TINT.granite, 0.04), turned(outline, 28, TINT.granite),
      turned([[0.44, 0.58 + shaft], [0.5, 0.64 + shaft], [0.66, 0.82 + shaft], [0.66, 0.86 + shaft]], 28, TINT.granite), block(1.48, 0.24, 1.48, 0, 0.96 + shaft, 0, TINT.graniteDark, 0.04), block(1.2, 0.12, 1.2, 0, 1.13 + shaft, 0, TINT.granite, 0.04),
    ].map(place));
    metal.push(...[
      turned([[0.5, 3.6], [0.525, 3.62], [0.525, 3.74], [0.5, 3.76]], 28, TINT.bronze), block(0.07, 0.07, 0.62, 0, 4.44, 0.56, TINT.bronze, 0.01),
      tinted(new THREE.CylinderGeometry(0.032, 0.032, 1.18, 10).rotateZ(Math.PI / 2).translate(0, 4.44, 0.82), TINT.bronze),
    ].map(place));
    flags.push(place(new THREE.PlaneGeometry(0.88, 2.9, 14, 12).translate(0, 4.44 - 1.45, 0.82)));
  });
  addSolid(kit, shrine, mergeGeometries(stones)!, stone);
  addMesh(kit, shrine, mergeGeometries(metal)!, bronze);
  addMesh(kit, shrine, mergeGeometries(panes)!, paper);
  const banners = addMesh(kit, shrine, mergeGeometries(flags)!, keep(clothMaterial(hider, 0.2, /* glsl */ `
    vec2 bn = (vClothUv - vec2(0.5, 0.66)) * vec2(0.88, 2.9);
    float crest = max(1.0 - edge(0.028, abs(length(bn) - 0.25)), 1.0 - edge(0.10, length(bn)));
    float hem = max(edge(0.455, abs(vClothUv.x - 0.5)), (1.0 - edge(0.03, vClothUv.y)));
    albedo = mix(vec3(0.30, 0.028, 0.022), vec3(0.52, 0.40, 0.22), max(crest, hem) * 0.85);
  `)));
  banners.castShadow = true;
  const gate = addTorii(kit, shrine, -ARENA_RADIUS - 1.7, { leg: 5.3, legR: 0.62, top: 10.4, braced: false, foot: 0.7 });
  addSolid(kit, gate, mergeGeometries([-1, 1].map((s) => turned([[1.12, -1.2], [1.1, 0.45], [0.98, 0.72], [0.6, 0.76]], 28, TINT.granite).translate(s * 5.3, 0, 0)))!, stone);
  const gateProp = hider.add(0, gate.position.z, 5.6, 10.6);

  // Petals or leaves in the air. They move on the graphics card alone.
  const moteGeo = keep(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(170 * 3).map(() => Math.random()), 3));
  const moteMat = keep(new THREE.ShaderMaterial({
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    uniforms: { ...stageLight.uniforms, uTint: { value: new THREE.Color(STAGE_CONFIGS[initialStage].petalColor) }, uViewHeight: { value: 1080 } },
    transparent: true,
    depthWrite: false,
  }));
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  const drawSize = new THREE.Vector2();
  motes.onBeforeRender = (renderer) => {
    moteMat.uniforms.uViewHeight.value = renderer.getDrawingBufferSize(drawSize).y;
  };
  group.add(motes);

  const scenery = buildScenery(kit);
  group.add(scenery.group);
  let shownStage: StageId | null = null;
  stageLight.prepareStage = scenery.prepare;

  const update = (time: number) => {
    stageLight.uniforms.uTime.value = time;
    // The surroundings change together with the sky, which may still be loading
    if (stageLight.stage !== shownStage) {
      shownStage = stageLight.stage;
      shrine.visible = !scenery.show(shownStage);
      hider.setEnabled(gateProp, shrine.visible);
      motes.visible = shownStage === 'courtyard' || shownStage === 'dusk';
      if (shownStage) {
        moteMat.uniforms.uTint.value.setHex(STAGE_CONFIGS[shownStage].petalColor);
        stageLight.uniforms.uLitterTint.value.copy(moteMat.uniforms.uTint.value);
        stageLight.uniforms.uLitter.value = shownStage === 'courtyard' ? 0.42 : shownStage === 'dusk' ? 0.3 : 0;
      }
    }
    scenery.update(time);
    halos.forEach((h, i) => h.scale.setScalar(1.85 + Math.sin(time * 6.1 + i * 1.7) * 0.06 + Math.sin(time * 13.7 + i) * 0.04));
  };

  return {
    group,
    pillars,
    hider,
    update,
    dispose: () => {
      if (stageLight.prepareStage === scenery.prepare) stageLight.prepareStage = null;
      disposables.forEach((d) => d.dispose());
    },
  };
}
