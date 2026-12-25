import * as THREE from 'three';
import { ARENA_RADIUS, PillarObstacle, STAGE_CONFIGS, StageId } from '../types';
import { PropHider } from '../rendering/seeThrough';
import { paint, PAINT_GLSL, paintedMaterial } from '../rendering/stagePaint';
import { ArenaTextures } from '../rendering/textures';
import { buildScenery } from './scenery';
import { addTerrace, PILLARS } from './stageKit';

export interface ArenaBuild {
  group: THREE.Group;
  pillars: PillarObstacle[];
  /** Clears tall props out of the line of sight. */
  hider: PropHider;
  setStage: (stageId: StageId, scene: THREE.Scene) => void;
  update: (time: number) => void;
  dispose: () => void;
}

/** Rings of hand-cut slabs: a few flat stone colours, dark clean joints and one lit edge per slab. */
const FLOOR_SURFACE = /* glsl */ `
  vec2 fp = vPaintPos.xz;
  fp += (vec2(pNoise(fp * 1.9), pNoise(fp.yx * 1.9 + 9.0)) - 0.5) * 0.035;
  float fr = length(fp);
  float fa = atan(fp.y, fp.x) / 6.2831853 + 0.5;
  fr = length(fp);
  float ring = fr < 2.1 ? 0.0 : floor((fr - 2.1) / 1.44) + 1.0;
  float inRing = fr < 2.1 ? fr : fract((fr - 2.1) / 1.44) * 1.44;
  float edgeR = fr < 2.1 ? 2.1 - fr : min(inRing, 1.44 - inRing);
  float slabs = ring < 0.5 ? 6.0 : floor(ring * 5.0 + 5.0);
  float turn = fa * slabs + pHash(vec2(ring, 3.0));
  float slab = floor(turn);
  float along = fract(turn);
  float midR = ring < 0.5 ? max(fr, 0.4) : 2.1 + (ring - 0.5) * 1.44;
  float edgeA = min(along, 1.0 - along) * 6.2831853 * midR / slabs;
  float id = pHash(vec2(ring * 7.0 + 1.0, mod(slab, slabs) + 2.0));
  vec3 stone = mix(uStone, uStoneAlt, ring < 0.5 ? 0.0 : step(0.42, id));
  stone *= 0.93 + 0.14 * step(0.75, fract(id * 7.3)) - 0.10 * step(0.86, fract(id * 13.7));
  // Wide watercolour patches running across the slabs
  float wash = pNoise(fp * 0.27) * 0.6 + pNoise(fp * 0.8 + 11.0) * 0.4;
  stone *= mix(0.90, 1.0, pStep(0.42, wash, 0.012)) * mix(1.0, 1.07, pStep(0.60, wash, 0.012));
  float dash = pNoise(fp * vec2(2.2, 7.0) + id * 40.0);
  stone *= 1.0 + 0.045 * (pStep(0.72, dash, 0.03) - pStep(0.76, 1.0 - dash, 0.03));
  float edge = min(edgeR, edgeA);
  float px = max(fwidth(fr), 0.004);
  float far = smoothstep(0.12, 0.03, px);
  // Inlaid band and emblem
  float band = 1.0 - smoothstep(0.12, 0.12 + px, abs(fr - 6.8));
  float petalWave = abs(cos(fa * 6.2831853 * 6.0));
  float flower = 0.52 + 0.82 * pow(petalWave, 0.55);
  float emblem = (1.0 - smoothstep(0.03, 0.03 + px, abs(fr - flower) * 0.75)) + (1.0 - smoothstep(0.045, 0.045 + px, abs(fr - 1.62))) + (1.0 - smoothstep(0.24, 0.24 + px, fr)) + (1.0 - smoothstep(0.02, 0.02 + px, abs(fr - 0.36)));
  float gleam = smoothstep(0.075 + px, 0.05, edge) * smoothstep(0.02, 0.045, edge) * step(0.0, dot(fp, uSunDir.xz) * (inRing - 0.72));
  stone *= 1.0 + 0.16 * gleam * far;
  float jointWidth = 0.022 + 0.02 * pNoise(fp * 2.0);
  float jointLine = 1.0 - smoothstep(jointWidth, jointWidth + px * 1.2, edge);
  jointLine *= step(1.7, fr); // The emblem is cut from a single stone
  stone = mix(stone, uJoint, jointLine * mix(0.35, 0.92, far));
  stone = mix(stone, uJoint * 1.06, clamp(band + emblem, 0.0, 1.0) * 0.7);
  // Petals and leaves the wind has left, thicker towards the rim
  vec2 lp = vPaintPos.xz * 1.6;
  vec2 lc = floor(lp);
  float lh = pHash(lc + 31.0);
  vec2 lq = fract(lp) - 0.3 - 0.4 * vec2(pHash(lc + 7.0), pHash(lc + 13.0));
  float la = lh * 40.0;
  lq = vec2(lq.x * cos(la) - lq.y * sin(la), lq.x * sin(la) + lq.y * cos(la)) * vec2(1.0, 2.0 + lh);
  float leaf = 1.0 - smoothstep(0.085, 0.085 + px * 2.2, length(lq) + lq.x * 0.25);
  float litter = step(1.0 - uLitter * (0.2 + 0.8 * smoothstep(5.0, 16.0, fr)), fract(lh * 17.0));
  stone = mix(stone, uLitterTint * (0.86 + 0.28 * fract(lh * 91.0)), leaf * litter * smoothstep(0.09, 0.03, px));
  diffuseColor.rgb = stone;
  paintGlow = pLanternPool(vPaintPos.xz) * 0.9;
`;

/** Each point drifts through its own stretch of a box round the terrace and re-enters on the far side. */
const MOTE_VERT = /* glsl */ `
  uniform float uPaintTime;
  uniform float uFirefly;
  uniform float uViewHeight;
  varying float vSeed;
  varying float vShow;
  void main() {
    vSeed = fract(position.x * 7.0 + position.y * 13.0);
    float t = uPaintTime;
    float fall = mix(0.42 + 0.35 * vSeed, 0.03, uFirefly);
    vec3 p = vec3(position.x, 1.0 - fract(position.y + t * fall / 9.0), fract(position.z + t * mix(0.55, 0.05, uFirefly) / 40.0));
    vShow = smoothstep(0.0, 0.06, p.y) * smoothstep(1.0, 0.94, p.y) * smoothstep(0.0, 0.05, p.z) * smoothstep(1.0, 0.95, p.z);
    p = vec3(p.x * 40.0 - 20.0, p.y * mix(9.0, 4.5, uFirefly) + 0.05, p.z * 40.0 - 20.0);
    p.x += sin(t * 0.7 + vSeed * 40.0) * 0.9;
    p.y += sin(t * 1.3 + vSeed * 60.0) * 0.18;
    vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
    // Nothing large and blurry in front of the lens, nothing across the fighters' faces
    vShow *= smoothstep(6.0, 9.0, -mv.z) * max(smoothstep(6.0, 9.0, length(p.xz)), smoothstep(2.3, 3.0, p.y));
    gl_Position = projectionMatrix * mv;
    gl_PointSize = mix(0.19 + 0.09 * vSeed, 0.3, uFirefly) * projectionMatrix[1][1] * 0.5 * uViewHeight / max(-mv.z, 0.1);
  }
`;

const MOTE_FRAG = /* glsl */ `
  uniform vec3 uTint;
  uniform float uFirefly;
  varying float vSeed;
  varying float vShow;
  ${PAINT_GLSL}
  void main() {
    vec2 q = (gl_PointCoord - 0.5) * 2.0;
    float alpha;
    vec3 col;
    if (uFirefly > 0.5) {
      float d = length(q);
      float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uPaintTime * 1.1 + vSeed * 50.0), 2.0);
      alpha = (smoothstep(0.24, 0.12, d) + 0.35 * exp(-d * d * 7.0) * smoothstep(1.0, 0.6, d)) * pulse;
      col = paintToHdr(uTint * 0.9) / max(uPaintDim, 0.3) * 1.1;
    } else {
      // A petal turning in the wind: an ellipse that keeps changing its width, darker on one half
      float a = uPaintTime * (0.8 + vSeed) + vSeed * 30.0;
      q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
      float flip = sin(uPaintTime * (1.4 + vSeed * 1.3) + vSeed * 90.0);
      q.y /= 0.28 + 0.5 * abs(flip);
      float d = length(q * vec2(1.0, 1.0 + 0.35 * q.x));
      alpha = smoothstep(0.86, 0.72, d);
      col = paintToHdr(min(uTint * (flip > 0.0 ? 1.08 : 0.8) * mix(0.86, 1.05, step(0.0, q.y)), vec3(0.8)));
    }
    gl_FragColor = vec4(col, alpha * vShow);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Courses of flat-coloured blocks on walls and shafts; `cells` counts blocks along u and v. */
function blockwork(u: number, v: number, joint = 0.03): string {
  return /* glsl */ `
    vec2 bw = vUv * vec2(${u.toFixed(2)}, ${v.toFixed(2)});
    bw.x += step(1.0, mod(bw.y, 2.0)) * 0.5;
    vec2 bc = fract(bw);
    vec2 bf = fwidth(vUv) * vec2(${u.toFixed(2)}, ${v.toFixed(2)});
    vec2 be = smoothstep(vec2(${joint}), vec2(${joint}) + bf + ${joint * 0.7}, min(bc, 1.0 - bc));
    float bh = pHash(vec2(mod(floor(bw.x), ${u.toFixed(1)}), floor(bw.y)) + 3.0);
    diffuseColor.rgb = mix(uStone, uStoneAlt, step(0.5, bh)) * (0.95 + 0.12 * step(0.7, fract(bh * 9.0)));
    diffuseColor.rgb = mix(uJoint, diffuseColor.rgb, mix(1.0, be.x * be.y, 0.75));
    paintGlow = pLanternPool(vPaintPos.xz) * 0.5;
  `;
}

export function buildArena(textures: ArenaTextures, initialStage: StageId): ArenaBuild {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const cfg = STAGE_CONFIGS[initialStage];
  // Floor, pillars and gate that courtyard, dusk and dawn have in common
  const shrine = new THREE.Group();
  group.add(shrine);
  const painted = (options: Parameters<typeof paintedMaterial>[0], uv = false) => {
    const mat = paintedMaterial(options);
    if (uv) mat.defines = { USE_UV: '' };
    disposables.push(mat);
    return mat;
  };

  // 2. Round duelling terrace of painted slabs
  const deckTopMat = painted({ surface: FLOOR_SURFACE, mottle: 0, rim: 0 });
  const wallMat = painted({ surface: blockwork(60, 4), mottle: 0.1 }, true);
  const plainStone = 'diffuseColor.rgb = mix(uStone, uStoneAlt, 0.35) * 1.06; paintGlow = pLanternPool(vPaintPos.xz) * 0.5;';
  const deckSideMat = painted({ surface: plainStone, mottle: 0.12, rim: 0.4 });
  const curbMat = painted({ surface: blockwork(56, 1, 0.012), mottle: 0.1, rim: 0.3 }, true);
  const shaftMat = painted({ surface: blockwork(5, 7), mottle: 0.1, rim: 0.45 }, true);
  const bronzeMat = painted({ color: 0xb98a4a, mottle: 0.15, rim: 0.5 });
  addTerrace((d) => {
    disposables.push(d);
    return d;
  }, shrine, { floor: deckTopMat, wall: wallMat, curb: curbMat, inlay: bronzeMat });

  // Stone sanctuary stairway descending north toward the Torii gate
  for (let i = 0; i < 4; i++) {
    const sGeo = new THREE.BoxGeometry(9.0, 0.36, 1.15);
    const step = new THREE.Mesh(sGeo, deckSideMat);
    step.position.set(0, -0.24 - i * 0.35, -ARENA_RADIUS - 0.2 - i * 0.98);
    step.receiveShadow = true;
    shrine.add(step);
    disposables.push(sGeo);
  }

  // 3. Outer Ring Pillars, Lanterns (with soft additive glow halos) & Silk Banners
  const pillars: PillarObstacle[] = [];
  const hider = new PropHider();

  const baseGeo = new THREE.BoxGeometry(1.66, 0.56, 1.66);
  const shaftGeo = new THREE.CylinderGeometry(0.45, 0.56, 4.2, 16);
  const capGeo = new THREE.BoxGeometry(1.48, 0.38, 1.48);
  const bandGeo = new THREE.TorusGeometry(0.55, 0.052, 8, 18);
  bandGeo.rotateX(Math.PI / 2);
  const paneGeo = new THREE.BoxGeometry(0.6, 0.64, 0.6);
  const postGeo = new THREE.BoxGeometry(0.12, 0.64, 0.12);
  const paneMat = painted({ color: 0xf6c67e, emissive: 0xff8a35, emissiveIntensity: 0.55, mottle: 0, rim: 0 });
  const lanternRoofGeo = new THREE.ConeGeometry(0.98, 0.58, 4);
  lanternRoofGeo.rotateY(Math.PI / 4);
  const flameGeo = new THREE.OctahedronGeometry(0.18, 1);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: textures.sparkSprite,
    color: 0xffb347,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bannerMat = painted({
    color: 0xb8322f,
    mottle: 0.08,
    rim: 0.15,
    side: THREE.DoubleSide,
    // Gold crest and hems
    surface: `vec2 bn = (vUv - vec2(0.5, 0.66)) * vec2(0.88, 2.9);
      float crest = max(1.0 - pStep(0.035, abs(length(bn) - 0.25), 0.004), 1.0 - pStep(0.10, length(bn), 0.004));
      float hem = max(pStep(0.44, abs(vUv.x - 0.5), 0.004), max(1.0 - pStep(0.03, vUv.y, 0.002), pStep(0.05, vUv.y, 0.002) * (1.0 - pStep(0.062, vUv.y, 0.002))));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.55, 0.22), max(crest, hem));`,
  }, true);
  const bannerGeo = new THREE.PlaneGeometry(0.88, 2.9, 5, 10);
  bannerGeo.translate(0, -1.45, 0);

  disposables.push(
    baseGeo,
    shaftGeo,
    capGeo,
    bandGeo,
    paneGeo,
    postGeo,
    lanternRoofGeo,
    flameGeo,
    flameMat,
    glowSpriteMat,
    bannerGeo
  );

  const banners: THREE.Mesh[] = [];
  const flames: THREE.Mesh[] = [];
  const halos: THREE.Sprite[] = [];

  for (const { x, z, turn, tall: isTall, shaft: shaftH } of PILLARS) {
    const pGroup = new THREE.Group();
    pGroup.position.set(x, 0, z);
    pGroup.rotation.y = turn;

    const base = new THREE.Mesh(baseGeo, deckSideMat);
    base.position.y = 0.28;
    base.castShadow = true;
    base.receiveShadow = true;
    pGroup.add(base);

    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.scale.y = shaftH / 4.2;
    shaft.position.y = 0.56 + shaftH * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pGroup.add(shaft);

    const band = new THREE.Mesh(bandGeo, bronzeMat);
    band.position.y = 0.56 + shaftH * 0.72;
    pGroup.add(band);

    const cap = new THREE.Mesh(capGeo, deckSideMat);
    cap.position.y = 0.56 + shaftH + 0.19;
    cap.castShadow = true;
    cap.receiveShadow = true;
    pGroup.add(cap);

    if (isTall) {
      const barGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.18, 6);
      barGeo.rotateZ(Math.PI / 2);
      const bar = new THREE.Mesh(barGeo, bronzeMat);
      bar.position.set(0, 4.44, 0.74);
      pGroup.add(bar);
      disposables.push(barGeo);

      const bMesh = new THREE.Mesh(bannerGeo.clone(), bannerMat);
      bMesh.position.set(0, 4.44, 0.74);
      pGroup.add(bMesh);
      banners.push(bMesh);
      disposables.push(bMesh.geometry);
    } else {
      // Paper panes glowing between four stone corner posts
      const panes = new THREE.Mesh(paneGeo, paneMat);
      panes.position.y = 0.56 + shaftH + 0.68;
      pGroup.add(panes);
      for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const post = new THREE.Mesh(postGeo, deckSideMat);
        post.position.set(px * 0.32, 0.56 + shaftH + 0.68, pz * 0.32);
        post.castShadow = true;
        pGroup.add(post);
      }
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.y = 0.56 + shaftH + 0.72;
      pGroup.add(flame);
      flames.push(flame);

      const glow = new THREE.Sprite(glowSpriteMat);
      glow.position.y = 0.56 + shaftH + 0.72;
      glow.scale.set(2.3, 2.3, 1);
      pGroup.add(glow);
      halos.push(glow);

      const lRoof = new THREE.Mesh(lanternRoofGeo, deckSideMat);
      lRoof.position.y = 0.56 + shaftH + 1.3;
      lRoof.castShadow = true;
      pGroup.add(lRoof);
    }

    shrine.add(pGroup);
    pillars.push({ x, z, radius: 0.74, height: shaftH + 1.0 });
    hider.add(x, z, 0.85, 1.6, isTall ? [] : [halos[halos.length - 1]]);
  }

  // Grand Curved Torii Entrance Gate with weathered vermilion lacquer wood grain
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -ARENA_RADIUS - 1.5);
  const aColGeo = new THREE.CylinderGeometry(0.56, 0.76, 11.4, 16);
  const plinthGeo = new THREE.CylinderGeometry(0.96, 1.12, 1.2, 16);
  const aSubGeo = new THREE.BoxGeometry(13.6, 0.5, 0.76);
  const lacquerMat = painted({ color: 0xd8432c, mottle: 0.1, rim: 0.4 });
  const gateRoofMat = painted({ color: 0x3d4a5e, mottle: 0.12, rim: 0.5 });

  const kasagiShape = new THREE.Shape();
  kasagiShape.moveTo(-10.4, 0.96);
  kasagiShape.quadraticCurveTo(0, -0.35, 10.4, 0.96);
  kasagiShape.lineTo(10.1, 0.04);
  kasagiShape.quadraticCurveTo(0, -1.04, -10.1, 0.04);
  kasagiShape.closePath();
  const kasagiGeo = new THREE.ExtrudeGeometry(kasagiShape, {
    depth: 1.65,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 2,
  });
  kasagiGeo.translate(0, 10.8, -0.82);

  const colL = new THREE.Mesh(aColGeo, lacquerMat);
  colL.position.set(-5.3, 5.4, 0);
  colL.castShadow = true;
  const colR = new THREE.Mesh(aColGeo, lacquerMat);
  colR.position.set(5.3, 5.4, 0);
  colR.castShadow = true;
  const plL = new THREE.Mesh(plinthGeo, deckSideMat);
  plL.position.set(-5.3, 0.42, 0);
  const plR = new THREE.Mesh(plinthGeo, deckSideMat);
  plR.position.set(5.3, 0.42, 0);
  const kasagi = new THREE.Mesh(kasagiGeo, gateRoofMat);
  kasagi.castShadow = true;
  const beamGeo = new THREE.BoxGeometry(17.0, 0.88, 1.2);
  const beam = new THREE.Mesh(beamGeo, lacquerMat);
  beam.position.set(0, 9.85, 0);
  beam.castShadow = true;
  const sub = new THREE.Mesh(aSubGeo, lacquerMat);
  sub.position.set(0, 8.2, 0);
  const tabletGeo = new THREE.BoxGeometry(1.42, 1.95, 0.36);
  const tablet = new THREE.Mesh(tabletGeo, gateRoofMat);
  tablet.position.set(0, 9.15, 0.35);
  archGroup.add(colL, colR, plL, plR, beam, kasagi, sub, tablet);
  shrine.add(archGroup);
  disposables.push(aColGeo, plinthGeo, aSubGeo, beamGeo, kasagiGeo, tabletGeo);

  // 7. Petals, maple leaves or fireflies in the air. They move on the graphics card alone.
  const moteCount = 200;
  const moteSeed = new Float32Array(moteCount * 3).map(() => Math.random());
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(moteSeed, 3));
  const moteMat = new THREE.ShaderMaterial({
    vertexShader: MOTE_VERT,
    fragmentShader: MOTE_FRAG,
    uniforms: { ...paint.uniforms, uTint: { value: new THREE.Color(cfg.petalColor) }, uFirefly: { value: 0 }, uViewHeight: { value: 1080 } },
    transparent: true,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  const drawSize = new THREE.Vector2();
  motes.onBeforeRender = (renderer) => {
    moteMat.uniforms.uViewHeight.value = renderer.getDrawingBufferSize(drawSize).y;
  };
  group.add(motes);
  disposables.push(moteGeo, moteMat);

  const gateProp = hider.add(0, archGroup.position.z, 5.6, 10.6);
  for (const mat of [deckSideMat, shaftMat, bronzeMat, paneMat, flameMat, bannerMat, lacquerMat, gateRoofMat]) hider.patch(mat);

  const scenery = buildScenery(hider, textures.sparkSprite);
  group.add(scenery.group);
  let shownStage: StageId | null = null;
  paint.prepareStage = scenery.prepare;
  paint.releaseStage = scenery.release;

  const bannerBase = banners.map((b) =>
    Float32Array.from((b.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array)
  );

  const setStage = (stageId: StageId, scene: THREE.Scene) => {
    const s = STAGE_CONFIGS[stageId];
    scene.background = new THREE.Color(s.fogColor);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(s.fogColor);
      scene.fog.density = s.fogDensity;
    }
  };

  let lastBannerTime = -1;

  const update = (time: number) => {
    paint.uniforms.uPaintTime.value = time;
    // The surroundings change together with the sky, which may still be loading
    if (paint.stage !== shownStage) {
      shownStage = paint.stage;
      shrine.visible = !scenery.show(shownStage);
      hider.setEnabled(gateProp, shrine.visible);
      if (shownStage) moteMat.uniforms.uTint.value.setHex(STAGE_CONFIGS[shownStage].petalColor);
      moteGeo.setDrawRange(0, shownStage === 'ocean' ? 70 : shownStage === 'sky' ? 120 : moteCount);
      moteMat.uniforms.uFirefly.value = shownStage === 'dawn' ? 1 : 0;
    }
    scenery.update(time);
    // Throttle cloth vertex uploads to ~30 Hz for smooth FPS
    if (shrine.visible && (lastBannerTime < 0 || time - lastBannerTime >= 0.032)) {
      lastBannerTime = time;
      for (let i = 0; i < banners.length; i++) {
        const attr = banners[i].geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const base = bannerBase[i];
        for (let v = 0; v < arr.length; v += 3) {
          const drop = Math.max(0, -base[v + 1] / 2.9);
          arr[v + 2] = base[v + 2] + Math.sin(time * 4.0 + i * 1.4 + base[v + 1] * 1.65) * 0.34 * drop;
          arr[v] = base[v] + Math.cos(time * 2.7 + i + base[v + 1]) * 0.09 * drop;
        }
        attr.needsUpdate = true;
      }
    }

    for (let i = 0; i < flames.length; i++) {
      const fl = flames[i];
      const sc = 0.86 + Math.sin(time * 10.6 + i * 2.1) * 0.16;
      fl.scale.set(sc, sc * 1.38, sc);
      halos[i].scale.setScalar(2.15 + Math.sin(time * 8.4 + i * 1.7) * 0.25);
    }

  };

  return {
    group,
    pillars,
    hider,
    setStage,
    update,
    dispose: () => {
      if (paint.prepareStage === scenery.prepare) paint.prepareStage = paint.releaseStage = null;
      scenery.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
