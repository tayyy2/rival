import * as THREE from 'three';
import { ARENA_RADIUS, PillarObstacle, STAGE_CONFIGS, StageId } from '../types';
import { ArenaTextures } from '../rendering/textures';

export interface ArenaBuild {
  group: THREE.Group;
  pillars: PillarObstacle[];
  setStage: (stageId: StageId, scene: THREE.Scene) => void;
  update: (time: number) => void;
  dispose: () => void;
}

/** Deterministic smooth value noise for procedural mountain ridges & terrain. */
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * freq, z * freq) * amp;
    freq *= 2.04;
    amp *= 0.48;
  }
  return sum;
}

/** Builds a continuous sculpted mountain valley & cliff terrain ring around the stone terrace. */
function buildMountainTerrainGeo(): THREE.BufferGeometry {
  const segR = 40;
  const segA = 88;
  const innerR = ARENA_RADIUS - 0.5;
  const outerR = 195;

  const vertCount = (segR + 1) * (segA + 1);
  const pos = new Float32Array(vertCount * 3);
  const cols = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const cGrass = new THREE.Color(0x4b5c3e);
  const cMoss = new THREE.Color(0x3a4a35);
  const cRock = new THREE.Color(0x5c5852);
  const cSlate = new THREE.Color(0x47494e);
  const cSnow = new THREE.Color(0xb8bcc2);
  const tmp = new THREE.Color();

  for (let ir = 0; ir <= segR; ir++) {
    const tr = ir / segR;
    // Ease radial density so near cliffs & mid ridges have finer sculpted silhouette
    const r = innerR + Math.pow(tr, 1.55) * (outerR - innerR);
    for (let ia = 0; ia <= segA; ia++) {
      const ta = ia / segA;
      const ang = ta * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;

      const n1 = fbm2(x * 0.022 + 3.1, z * 0.022 - 1.7, 4);
      const ridge = 1.0 - Math.abs(fbm2(x * 0.015 - 2.4, z * 0.015 + 4.3, 4) * 2.0 - 1.0);

      let y = -1.6;
      if (r < ARENA_RADIUS + 4.5) {
        // Steep rocky drop immediately outside the courtyard rim
        const edgeT = Math.max(0, (r - innerR) / 5.0);
        y = -1.8 - edgeT * 6.8 + (n1 - 0.5) * 1.4;
      } else if (r < 42) {
        // Midground valley shelf & forested slopes
        const valleyT = (r - (ARENA_RADIUS + 4.5)) / (42 - (ARENA_RADIUS + 4.5));
        y = -8.6 - Math.sin(valleyT * Math.PI) * 5.2 + (n1 - 0.45) * 6.5;
      } else {
        // Rising sculpted mountain amphitheater encircling the sanctuary
        const mtnT = Math.min(1, (r - 42) / 145);
        const crest = Math.pow(mtnT, 1.18) * (46 + ridge * ridge * 58);
        // Leave a subtle scenic valley pass behind the Torii gate so sunlight pours through!
        const northPass = Math.max(0, -z / Math.max(1, r));
        const passDip = 1.0 - Math.pow(northPass, 3.0) * 0.36;
        y = -10.5 + crest * passDip + (n1 - 0.5) * 12.0;
      }

      const vi = ir * (segA + 1) + ia;
      pos[vi * 3] = x;
      pos[vi * 3 + 1] = y;
      pos[vi * 3 + 2] = z;
      uvs[vi * 2] = ta * 12;
      uvs[vi * 2 + 1] = tr * 10;

      // Natural elevation + noise biome coloring
      if (y > 42) {
        tmp.lerpColors(cSlate, cSnow, Math.min(1, (y - 42) / 28));
      } else if (y > 12) {
        tmp.lerpColors(cRock, cSlate, Math.min(1, (y - 12) / 30));
      } else if (r < ARENA_RADIUS + 10) {
        tmp.lerpColors(cRock, cMoss, Math.min(1, Math.max(0, (r - ARENA_RADIUS) / 10)));
      } else {
        tmp.lerpColors(cMoss, cGrass, Math.min(1, Math.max(0, n1 * 1.3 - 0.15)));
        if (ridge > 0.72) tmp.lerp(cRock, 0.45);
      }
      cols[vi * 3] = tmp.r;
      cols[vi * 3 + 1] = tmp.g;
      cols[vi * 3 + 2] = tmp.b;
    }
  }

  for (let ir = 0; ir < segR; ir++) {
    for (let ia = 0; ia < segA; ia++) {
      const a = ir * (segA + 1) + ia;
      const b = a + segA + 1;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildArena(textures: ArenaTextures, initialStage: StageId): ArenaBuild {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const cfg = STAGE_CONFIGS[initialStage];

  // 1. Atmospheric Sky Dome with procedural wispy clouds & golden Mie sun scatter
  const skyGeo = new THREE.SphereGeometry(245, 36, 24);
  const sunDir = new THREE.Vector3(...cfg.sunPos).normalize();
  const skyUniforms = {
    topColor: { value: new THREE.Color(cfg.skyTop) },
    midColor: { value: new THREE.Color(cfg.skyMid) },
    horizonColor: { value: new THREE.Color(cfg.skyHorizon) },
    sunColor: { value: new THREE.Color(cfg.sunDiscColor) },
    sunDir: { value: sunDir.clone() },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      float h21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = h21(i);
        float b = h21(i + vec2(1.0, 0.0));
        float c = h21(i + vec2(0.0, 1.0));
        float d = h21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float cfbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += vnoise(p) * a;
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.24, 0.85, h));

        // Subtle atmospheric horizon scattering warmth
        float sunDot = max(dot(d, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunDot, 12.0) * 0.28;
        col += sunColor * pow(sunDot, 180.0) * 0.9;

        // Drifting layered cumulus / cirrus clouds
        if (d.y > 0.03) {
          vec2 cuv = d.xz / (d.y + 0.19) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float cl = cfbm(cuv);
          float clMask = smoothstep(0.46, 0.78, cl) * smoothstep(0.03, 0.24, d.y) * smoothstep(0.95, 0.5, d.y);
          vec3 clCol = mix(midColor * 1.08, sunColor * 1.04, 0.35 + pow(sunDot, 3.0) * 0.55);
          col = mix(col, clCol, clMask * 0.62);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // Soft glowing sun disc + corona halo aligned with sky light
  const sunGeo = new THREE.CircleGeometry(16, 32);
  const sunMat = new THREE.MeshBasicMaterial({
    color: cfg.sunDiscColor,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    fog: false,
  });
  const sunDisc = new THREE.Mesh(sunGeo, sunMat);
  sunDisc.position.copy(sunDir).multiplyScalar(195);
  sunDisc.lookAt(0, 0, 0);
  group.add(sunDisc);
  disposables.push(sunGeo, sunMat);

  const haloGeo = new THREE.CircleGeometry(46, 32);
  const haloMat = new THREE.MeshBasicMaterial({
    color: cfg.sunColor,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const haloDisc = new THREE.Mesh(haloGeo, haloMat);
  haloDisc.position.copy(sunDir).multiplyScalar(198);
  haloDisc.lookAt(0, 0, 0);
  group.add(haloDisc);
  disposables.push(haloGeo, haloMat);

  // 2. Main Circular Sandstone Dueling Terrace with true normal maps & damp specular sheen
  const deckGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 2.4, 3.2, 56);
  deckGeo.translate(0, -1.6, 0);
  const deckTopMat = new THREE.MeshStandardMaterial({
    map: textures.floorColor,
    roughnessMap: textures.floorRough,
    normalMap: textures.floorNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.72,
    metalness: 0.14,
  });
  const deckSideMat = new THREE.MeshStandardMaterial({
    map: textures.stoneColor,
    roughnessMap: textures.stoneRough,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.86,
    metalness: 0.05,
  });
  const deck = new THREE.Mesh(deckGeo, [deckSideMat, deckTopMat, deckSideMat]);
  deck.receiveShadow = true;
  group.add(deck);
  disposables.push(deckGeo, deckTopMat, deckSideMat);

  const innerRingGeo = new THREE.TorusGeometry(6.8, 0.052, 8, 64);
  innerRingGeo.rotateX(Math.PI / 2);
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xd0a255,
    roughness: 0.24,
    metalness: 0.9,
    roughnessMap: textures.metalRough,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, bronzeMat);
  innerRing.position.y = 0.015;
  innerRing.receiveShadow = true;
  group.add(innerRing);
  disposables.push(innerRingGeo, bronzeMat);

  // Outer carved stone rim curb
  const curbGeo = new THREE.TorusGeometry(ARENA_RADIUS - 0.18, 0.46, 12, 72);
  curbGeo.rotateX(Math.PI / 2);
  curbGeo.scale(1, 0.68, 1);
  curbGeo.translate(0, 0.14, 0);
  const curb = new THREE.Mesh(curbGeo, deckSideMat);
  curb.receiveShadow = true;
  curb.castShadow = true;
  group.add(curb);
  disposables.push(curbGeo);

  // Stone sanctuary stairway descending north toward the Torii gate
  for (let i = 0; i < 4; i++) {
    const sGeo = new THREE.BoxGeometry(9.0, 0.36, 1.15);
    const step = new THREE.Mesh(sGeo, deckSideMat);
    step.position.set(0, -0.24 - i * 0.35, -ARENA_RADIUS - 0.2 - i * 0.98);
    step.receiveShadow = true;
    group.add(step);
    disposables.push(sGeo);
  }

  // Sculpted Mountain Valley Amphitheater Terrain (replaces flat untextured circle & blocky rocks!)
  const terrainGeo = buildMountainTerrainGeo();
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = false;
  group.add(terrain);
  disposables.push(terrainGeo, terrainMat);

  // 3. Outer Ring Pillars, Lanterns (with soft additive glow halos) & Silk Banners
  const pillars: PillarObstacle[] = [];
  const pillarCount = 8;
  const pillarRingR = ARENA_RADIUS - 1.15;

  const baseGeo = new THREE.BoxGeometry(1.66, 0.56, 1.66);
  const shaftGeo = new THREE.CylinderGeometry(0.45, 0.56, 4.2, 16);
  const capGeo = new THREE.BoxGeometry(1.48, 0.38, 1.48);
  const bandGeo = new THREE.TorusGeometry(0.55, 0.052, 8, 18);
  bandGeo.rotateX(Math.PI / 2);
  const lanternBodyGeo = new THREE.BoxGeometry(0.76, 0.64, 0.76);
  const lanternRoofGeo = new THREE.ConeGeometry(0.98, 0.58, 4);
  lanternRoofGeo.rotateY(Math.PI / 4);
  const flameGeo = new THREE.OctahedronGeometry(0.18, 1);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });
  const glowSpriteMat = new THREE.SpriteMaterial({
    map: textures.sparkSprite,
    color: 0xffb347,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x9b2c25,
    roughness: 0.86,
    metalness: 0.02,
    bumpMap: textures.fabricBump,
    bumpScale: 0.015,
    side: THREE.DoubleSide,
  });
  const bannerGeo = new THREE.PlaneGeometry(0.88, 2.9, 5, 10);
  bannerGeo.translate(0, -1.45, 0);

  disposables.push(
    baseGeo,
    shaftGeo,
    capGeo,
    bandGeo,
    lanternBodyGeo,
    lanternRoofGeo,
    flameGeo,
    flameMat,
    glowSpriteMat,
    bannerMat,
    bannerGeo
  );

  const banners: THREE.Mesh[] = [];
  const flames: THREE.Mesh[] = [];
  const halos: THREE.Sprite[] = [];

  for (let i = 0; i < pillarCount; i++) {
    const angle = (i / pillarCount) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(angle) * pillarRingR;
    const z = Math.sin(angle) * pillarRingR;

    const pGroup = new THREE.Group();
    pGroup.position.set(x, 0, z);
    pGroup.rotation.y = -angle + Math.PI / 2;

    const base = new THREE.Mesh(baseGeo, deckSideMat);
    base.position.y = 0.28;
    base.castShadow = true;
    base.receiveShadow = true;
    pGroup.add(base);

    const isTall = i % 2 === 0;
    const shaftH = isTall ? 4.35 : 2.15;
    const shaft = new THREE.Mesh(shaftGeo, deckSideMat);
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
      const lBody = new THREE.Mesh(lanternBodyGeo, deckSideMat);
      lBody.position.y = 0.56 + shaftH + 0.68;
      pGroup.add(lBody);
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

    group.add(pGroup);
    pillars.push({ x, z, radius: 0.74, height: shaftH + 1.0 });
  }

  // Grand Curved Torii Entrance Gate with weathered vermilion lacquer wood grain
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -ARENA_RADIUS - 1.5);
  const aColGeo = new THREE.CylinderGeometry(0.56, 0.76, 11.4, 16);
  const plinthGeo = new THREE.CylinderGeometry(0.96, 1.12, 1.2, 16);
  const aSubGeo = new THREE.BoxGeometry(13.6, 0.5, 0.76);
  const lacquerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.lacquerColor,
    roughness: 0.42,
    metalness: 0.1,
  });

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
  const kasagi = new THREE.Mesh(kasagiGeo, deckSideMat);
  kasagi.castShadow = true;
  const beamGeo = new THREE.BoxGeometry(17.0, 0.88, 1.2);
  const beam = new THREE.Mesh(beamGeo, lacquerMat);
  beam.position.set(0, 9.85, 0);
  beam.castShadow = true;
  const sub = new THREE.Mesh(aSubGeo, bronzeMat);
  sub.position.set(0, 8.2, 0);
  const tabletGeo = new THREE.BoxGeometry(1.42, 1.95, 0.36);
  const tablet = new THREE.Mesh(tabletGeo, deckSideMat);
  tablet.position.set(0, 9.15, 0.35);
  archGroup.add(colL, colR, plL, plR, beam, kasagi, sub, tablet);
  group.add(archGroup);
  disposables.push(aColGeo, plinthGeo, aSubGeo, beamGeo, kasagiGeo, tabletGeo, lacquerMat);

  // 4. Realistic Japanese Maple / Mountain Pine Trees with curved TubeGeometry trunks & alpha-tested leaf sprays!
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    roughness: 0.92,
  });
  const leafCardMat = new THREE.MeshStandardMaterial({
    color: 0xb5442b,
    map: textures.foliageSprite,
    alphaTest: 0.42,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const leafCardGeo = new THREE.PlaneGeometry(3.8, 3.2);
  const treeSpots: [number, number, number][] = [
    [-19.5, -10.5, 1.2],
    [-15.2, -16.8, 1.45],
    [16.2, -15.5, 1.35],
    [20.4, -7.8, 1.15],
    [-21.2, 9.2, 1.26],
    [19.5, 11.4, 1.22],
    [-10.8, -21.8, 1.12],
    [10.8, -22.2, 1.18],
    [-27.5, -1.5, 1.5],
    [27.8, 1.8, 1.48],
    [-24.0, -21.0, 1.55],
    [25.0, -20.5, 1.52],
  ];

  const crownCanopies: [number, number, number, number][] = [
    [0.0, 5.2, 0.0, 1.22],
    [-1.4, 4.7, 0.6, 0.96],
    [1.35, 4.9, -0.5, 1.02],
    [-0.4, 5.9, -0.7, 0.86],
    [0.5, 6.2, 0.5, 0.78],
  ];

  treeSpots.forEach(([tx, tz, sc], idx) => {
    const tg = new THREE.Group();
    const lean = (tx > 0 ? -1 : 1) * 0.85;
    tg.position.set(tx, idx >= 8 ? -5.8 : -2.6, tz);
    tg.scale.setScalar(sc);

    // Sculpted gnarled tapering trunk
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(lean * 0.25, 1.7, 0.15 * (idx % 2 === 0 ? 1 : -1)),
      new THREE.Vector3(lean * 0.7, 3.6, -0.15),
      new THREE.Vector3(lean * 0.45, 5.1, 0.1),
    ]);
    const tGeo = new THREE.TubeGeometry(curve, 10, 0.26, 7, false);
    tg.add(new THREE.Mesh(tGeo, trunkMat));
    disposables.push(tGeo);

    // Secondary branch
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lean * 0.52, 2.9, 0),
      new THREE.Vector3(-lean * 0.8, 4.0, 0.5),
      new THREE.Vector3(-lean * 1.4, 4.6, 0.65),
    ]);
    const bGeo = new THREE.TubeGeometry(bCurve, 6, 0.12, 6, false);
    tg.add(new THREE.Mesh(bGeo, trunkMat));
    disposables.push(bGeo);

    // Layered crossed foliage spray cards (organic dappled silhouette instead of chunky spheres!)
    crownCanopies.forEach(([cx, cy, cz, cs], ci) => {
      for (let a = 0; a < 3; a++) {
        const card = new THREE.Mesh(leafCardGeo, leafCardMat);
        card.position.set(cx + lean * 0.35, cy, cz);
        card.rotation.set(0.28 * (a === 2 ? -1 : 1), idx * 0.7 + ci * 1.2 + a * (Math.PI / 3), (a - 1) * 0.18);
        card.scale.setScalar(cs);
        tg.add(card);
      }
    });
    group.add(tg);
  });
  disposables.push(trunkMat, leafCardMat, leafCardGeo);

  // 5. Instanced Mossy Cliff Boulders & Alpha-Tested Tufted Mountain Grass around the rim
  const boulderGeo = new THREE.IcosahedronGeometry(1, 1);
  const boulderPos = boulderGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < boulderPos.count; i++) {
    const vx = boulderPos.getX(i);
    const vy = boulderPos.getY(i);
    const vz = boulderPos.getZ(i);
    const d = 0.8 + noise2(vx * 2.1 + 1.3, vz * 2.1 + vy * 1.7) * 0.42;
    boulderPos.setXYZ(i, vx * d, vy * d * 0.78, vz * d);
  }
  boulderGeo.computeVertexNormals();
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0x6c6860,
    roughness: 0.94,
    metalness: 0.02,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });
  const bCount = 26;
  const bInst = new THREE.InstancedMesh(boulderGeo, boulderMat, bCount);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < bCount; i++) {
    const ang = (i / bCount) * Math.PI * 2 + 0.15;
    const dist = ARENA_RADIUS + 2.2 + (i % 4) * 1.4;
    const sx = 1.1 + (i % 3) * 0.65;
    const sy = 0.65 + (i % 4) * 0.4;
    dummy.position.set(Math.cos(ang) * dist, -1.6 + sy * 0.4, Math.sin(ang) * dist);
    dummy.scale.set(sx, sy, sx * 0.88);
    dummy.rotation.set((i % 3) * 0.25, ang * 1.3, ((i + 1) % 3) * 0.18);
    dummy.updateMatrix();
    bInst.setMatrixAt(i, dummy.matrix);
    const t = 0.82 + (i % 5) * 0.06;
    col.setRGB(t * 0.82, t * 0.79, t * 0.73);
    bInst.setColorAt(i, col);
  }
  bInst.instanceMatrix.needsUpdate = true;
  if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
  bInst.computeBoundingSphere();
  group.add(bInst);
  disposables.push(boulderGeo, boulderMat);

  // Tufted grass blades hugging the outer stone curb seams
  const grassGeo = new THREE.PlaneGeometry(1.15, 0.78);
  grassGeo.translate(0, 0.36, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grassSprite,
    alphaTest: 0.45,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const grassCount = 72;
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  for (let i = 0; i < grassCount; i++) {
    const ang = (i / grassCount) * Math.PI * 2;
    const dist = ARENA_RADIUS - 0.58 + ((i % 3) - 1) * 0.24;
    dummy.position.set(Math.cos(ang) * dist, 0.02, Math.sin(ang) * dist);
    dummy.rotation.set(0, ang + (i % 5) * 0.7, 0);
    const sc = 0.65 + (i % 4) * 0.18;
    dummy.scale.set(sc, sc * (0.85 + (i % 3) * 0.15), 1);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);
  disposables.push(grassGeo, grassMat);

  // 6. Soft Low-Altitude Drifting Valley Mist Wisps (mountain sanctuary depth!)
  const mistSprites: THREE.Sprite[] = [];
  const mistMat = new THREE.SpriteMaterial({
    map: textures.cloudSprite,
    color: cfg.skyHorizon,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const mistCount = 16;
  const mistSeeds: { ang: number; r: number; y: number; spd: number; sc: number }[] = [];
  for (let i = 0; i < mistCount; i++) {
    const ang = (i / mistCount) * Math.PI * 2;
    const r = 34 + (i % 4) * 14;
    const y = -2.8 - (i % 3) * 2.2;
    const sc = 28 + (i % 4) * 10;
    const sp = new THREE.Sprite(mistMat);
    sp.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
    sp.scale.set(sc, sc * 0.38, 1);
    group.add(sp);
    mistSprites.push(sp);
    mistSeeds.push({ ang, r, y, spd: 0.015 + (i % 3) * 0.008, sc });
  }
  disposables.push(mistMat);

  // 7. Delicate Drifting Sakura Petals / Sunlit Motes
  const moteCount = 120;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * (ARENA_RADIUS + 5);
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 0.4 + Math.random() * 9.0;
    motePos[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: cfg.petalColor,
    map: textures.petalSprite,
    size: 0.28,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);
  disposables.push(moteGeo, moteMat);

  const bannerBase = banners.map((b) =>
    Float32Array.from((b.geometry.getAttribute('position') as THREE.BufferAttribute).array as Float32Array)
  );

  const setStage = (stageId: StageId, scene: THREE.Scene) => {
    const s = STAGE_CONFIGS[stageId];
    const sd = new THREE.Vector3(...s.sunPos).normalize();
    skyUniforms.topColor.value.setHex(s.skyTop);
    skyUniforms.midColor.value.setHex(s.skyMid);
    skyUniforms.horizonColor.value.setHex(s.skyHorizon);
    skyUniforms.sunColor.value.setHex(s.sunDiscColor);
    skyUniforms.sunDir.value.copy(sd);
    sunMat.color.setHex(s.sunDiscColor);
    haloMat.color.setHex(s.sunColor);
    sunDisc.position.copy(sd).multiplyScalar(195);
    sunDisc.lookAt(0, 0, 0);
    haloDisc.position.copy(sd).multiplyScalar(198);
    haloDisc.lookAt(0, 0, 0);
    moteMat.color.setHex(s.petalColor);
    mistMat.color.setHex(s.skyHorizon);
    leafCardMat.color.setHex(stageId === 'dawn' ? 0x3b725e : stageId === 'dusk' ? 0xae3424 : 0xb5442b);
    scene.background = new THREE.Color(s.fogColor);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(s.fogColor);
      scene.fog.density = s.fogDensity;
    }
  };

  let lastBannerTime = -1;
  let lastMoteTime = 0;

  const update = (time: number) => {
    const mDt = lastMoteTime > 0 ? Math.min(0.05, Math.max(0.001, time - lastMoteTime)) : 0.016;
    lastMoteTime = time;
    skyUniforms.uTime.value = time;

    // Gentle valley mist drift
    for (let i = 0; i < mistCount; i++) {
      const sd = mistSeeds[i];
      const a = sd.ang + time * sd.spd;
      mistSprites[i].position.set(Math.cos(a) * sd.r, sd.y + Math.sin(time * 0.35 + i) * 0.35, Math.sin(a) * sd.r);
    }

    // Throttle cloth vertex uploads to ~30 Hz for smooth FPS
    if (lastBannerTime < 0 || time - lastBannerTime >= 0.032) {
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

    const mAttr = motes.geometry.getAttribute('position') as THREE.BufferAttribute;
    const mArr = mAttr.array as Float32Array;
    const step = mDt * 60;
    for (let i = 0; i < moteCount; i++) {
      const idx = i * 3;
      mArr[idx] += Math.sin(time * 0.65 + i * 0.9) * 0.012 * step;
      mArr[idx + 1] -= (0.0085 + Math.sin(time * 1.45 + i) * 0.003) * step;
      mArr[idx + 2] += 0.017 * step;
      if (mArr[idx + 1] < 0.25) mArr[idx + 1] = 8.9;
      if (mArr[idx + 2] > ARENA_RADIUS + 5) mArr[idx + 2] = -(ARENA_RADIUS + 5);
    }
    mAttr.needsUpdate = true;
  };

  return {
    group,
    pillars,
    setStage,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
