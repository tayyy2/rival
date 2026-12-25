import * as THREE from 'three';
import { ARENA_RADIUS, PillarObstacle, STAGE_CONFIGS, StageId } from './types';
import { ArenaTextures } from './textures';

export interface ArenaBuild {
  group: THREE.Group;
  pillars: PillarObstacle[];
  setStage: (stageId: StageId, scene: THREE.Scene) => void;
  update: (time: number) => void;
  dispose: () => void;
}

export function buildArena(textures: ArenaTextures, initialStage: StageId): ArenaBuild {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const cfg = STAGE_CONFIGS[initialStage];

  // 1. Dynamic atmospheric sky dome gradient
  const skyGeo = new THREE.SphereGeometry(230, 32, 20);
  const skyUniforms = {
    topColor: { value: new THREE.Color(cfg.skyTop) },
    midColor: { value: new THREE.Color(cfg.skyMid) },
    horizonColor: { value: new THREE.Color(cfg.skyHorizon) },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.25, h));
        col = mix(col, topColor, smoothstep(0.25, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // Soft glowing sun disc + corona halo
  const sunGeo = new THREE.CircleGeometry(19, 32);
  const sunMat = new THREE.MeshBasicMaterial({
    color: cfg.sunDiscColor,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    fog: false,
  });
  const sunDisc = new THREE.Mesh(sunGeo, sunMat);
  sunDisc.position.set(cfg.sunPos[0] * 4.5, cfg.sunPos[1] * 2.1, cfg.sunPos[2] * 5.0);
  sunDisc.lookAt(0, 0, 0);
  group.add(sunDisc);
  disposables.push(sunGeo, sunMat);

  const haloGeo = new THREE.CircleGeometry(42, 32);
  const haloMat = new THREE.MeshBasicMaterial({
    color: cfg.sunColor,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const haloDisc = new THREE.Mesh(haloGeo, haloMat);
  haloDisc.position.copy(sunDisc.position).multiplyScalar(1.01);
  haloDisc.lookAt(0, 0, 0);
  group.add(haloDisc);
  disposables.push(haloGeo, haloMat);

  // 2. Main Circular Sandstone Dueling Terrace with Subtle Metallic Inlay Sheen
  const deckGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 1.8, 2.8, 64);
  deckGeo.translate(0, -1.4, 0);
  const deckTopMat = new THREE.MeshStandardMaterial({
    map: textures.floorColor,
    roughnessMap: textures.floorRough,
    bumpMap: textures.floorBump,
    bumpScale: 0.05,
    roughness: 0.74,
    metalness: 0.14,
  });
  const deckSideMat = new THREE.MeshStandardMaterial({
    map: textures.stoneColor,
    roughnessMap: textures.stoneRough,
    roughness: 0.9,
    metalness: 0.06,
  });
  const deck = new THREE.Mesh(deckGeo, [deckSideMat, deckTopMat, deckSideMat]);
  deck.receiveShadow = true;
  group.add(deck);
  disposables.push(deckGeo, deckTopMat, deckSideMat);

  // Inner carved bronze dueling ring raised slightly for specular glints
  const innerRingGeo = new THREE.TorusGeometry(6.8, 0.055, 8, 64);
  innerRingGeo.rotateX(Math.PI / 2);
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0xc99c52,
    roughness: 0.28,
    metalness: 0.88,
    roughnessMap: textures.metalRough,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, bronzeMat);
  innerRing.position.y = 0.015;
  innerRing.receiveShadow = true;
  group.add(innerRing);
  disposables.push(innerRingGeo, bronzeMat);

  // Outer carved stone rim curb (low so Duel Cam never clips!)
  const curbGeo = new THREE.TorusGeometry(ARENA_RADIUS - 0.18, 0.42, 10, 64);
  curbGeo.rotateX(Math.PI / 2);
  curbGeo.scale(1, 0.65, 1);
  curbGeo.translate(0, 0.14, 0);
  const curb = new THREE.Mesh(curbGeo, deckSideMat);
  curb.receiveShadow = true;
  curb.castShadow = true;
  group.add(curb);
  disposables.push(curbGeo);

  // Subtle recessed moat/valley floor extending into horizon fog
  const valleyGeo = new THREE.CircleGeometry(210, 48);
  valleyGeo.rotateX(-Math.PI / 2);
  valleyGeo.translate(0, -15, 0);
  const valleyMat = new THREE.MeshStandardMaterial({
    color: 0x7c766c,
    roughness: 0.96,
    metalness: 0.02,
  });
  const valley = new THREE.Mesh(valleyGeo, valleyMat);
  group.add(valley);
  disposables.push(valleyGeo, valleyMat);

  // 3. Outer Ring Pillars (moved back to perimeter so 1v1 Duel Cam stays 100% clear!)
  const pillars: PillarObstacle[] = [];
  const pillarCount = 8;
  const pillarRingR = ARENA_RADIUS - 1.15;

  const baseGeo = new THREE.BoxGeometry(1.58, 0.5, 1.58);
  const shaftGeo = new THREE.CylinderGeometry(0.48, 0.56, 4.2, 12);
  const capGeo = new THREE.BoxGeometry(1.42, 0.36, 1.42);
  const bandGeo = new THREE.TorusGeometry(0.55, 0.05, 8, 16);
  bandGeo.rotateX(Math.PI / 2);
  const lanternBodyGeo = new THREE.BoxGeometry(0.7, 0.62, 0.7);
  const lanternRoofGeo = new THREE.ConeGeometry(0.84, 0.52, 4);
  lanternRoofGeo.rotateY(Math.PI / 4);
  const flameGeo = new THREE.OctahedronGeometry(0.18, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd07a });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x9b2c25,
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const bannerGeo = new THREE.PlaneGeometry(0.86, 2.85, 4, 8);
  bannerGeo.translate(0, -1.42, 0);

  disposables.push(
    baseGeo,
    shaftGeo,
    capGeo,
    bandGeo,
    lanternBodyGeo,
    lanternRoofGeo,
    flameGeo,
    flameMat,
    bannerMat,
    bannerGeo
  );

  const banners: THREE.Mesh[] = [];
  const flames: THREE.Mesh[] = [];

  for (let i = 0; i < pillarCount; i++) {
    const angle = (i / pillarCount) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(angle) * pillarRingR;
    const z = Math.sin(angle) * pillarRingR;

    const pGroup = new THREE.Group();
    pGroup.position.set(x, 0, z);
    pGroup.rotation.y = -angle + Math.PI / 2;

    const base = new THREE.Mesh(baseGeo, deckSideMat);
    base.position.y = 0.25;
    base.castShadow = true;
    base.receiveShadow = true;
    pGroup.add(base);

    const isTall = i % 2 === 0;
    const shaftH = isTall ? 4.3 : 2.1;
    const shaft = new THREE.Mesh(shaftGeo, deckSideMat);
    shaft.scale.y = shaftH / 4.2;
    shaft.position.y = 0.5 + shaftH * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pGroup.add(shaft);

    const band = new THREE.Mesh(bandGeo, bronzeMat);
    band.position.y = 0.5 + shaftH * 0.72;
    pGroup.add(band);

    const cap = new THREE.Mesh(capGeo, deckSideMat);
    cap.position.y = 0.5 + shaftH + 0.18;
    cap.castShadow = true;
    cap.receiveShadow = true;
    pGroup.add(cap);

    if (isTall) {
      const barGeo = new THREE.CylinderGeometry(0.036, 0.036, 1.15, 6);
      barGeo.rotateZ(Math.PI / 2);
      const bar = new THREE.Mesh(barGeo, bronzeMat);
      bar.position.set(0, 4.35, 0.72);
      pGroup.add(bar);
      disposables.push(barGeo);

      const bMesh = new THREE.Mesh(bannerGeo.clone(), bannerMat);
      bMesh.position.set(0, 4.35, 0.72);
      bMesh.castShadow = true;
      pGroup.add(bMesh);
      banners.push(bMesh);
      disposables.push(bMesh.geometry);
    } else {
      const lBody = new THREE.Mesh(lanternBodyGeo, deckSideMat);
      lBody.position.y = 0.5 + shaftH + 0.68;
      pGroup.add(lBody);
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.y = 0.5 + shaftH + 0.7;
      pGroup.add(flame);
      flames.push(flame);
      const lRoof = new THREE.Mesh(lanternRoofGeo, deckSideMat);
      lRoof.position.y = 0.5 + shaftH + 1.24;
      lRoof.castShadow = true;
      pGroup.add(lRoof);
    }

    group.add(pGroup);
    pillars.push({ x, z, radius: 0.72, height: shaftH + 1.0 });
  }

  // Grand Torii Entrance Gate behind north edge
  const archGroup = new THREE.Group();
  archGroup.position.set(0, 0, -ARENA_RADIUS - 0.8);
  const aColGeo = new THREE.CylinderGeometry(0.54, 0.72, 10.6, 12);
  const aBeamGeo = new THREE.BoxGeometry(16.2, 0.85, 1.15);
  const aCapGeo = new THREE.BoxGeometry(18.6, 0.65, 1.55);
  const aSubGeo = new THREE.BoxGeometry(12.6, 0.44, 0.65);
  const lacquerMat = new THREE.MeshStandardMaterial({
    color: 0x802520,
    roughness: 0.48,
    metalness: 0.16,
  });
  const colL = new THREE.Mesh(aColGeo, lacquerMat);
  colL.position.set(-5.2, 5.3, 0);
  colL.castShadow = true;
  const colR = new THREE.Mesh(aColGeo, lacquerMat);
  colR.position.set(5.2, 5.3, 0);
  colR.castShadow = true;
  const beam = new THREE.Mesh(aBeamGeo, lacquerMat);
  beam.position.set(0, 10.2, 0);
  beam.castShadow = true;
  const cap = new THREE.Mesh(aCapGeo, deckSideMat);
  cap.position.set(0, 10.9, 0);
  cap.castShadow = true;
  const sub = new THREE.Mesh(aSubGeo, bronzeMat);
  sub.position.set(0, 8.6, 0);
  archGroup.add(colL, colR, beam, cap, sub);
  group.add(archGroup);
  disposables.push(aColGeo, aBeamGeo, aCapGeo, aSubGeo, lacquerMat);

  // Stylized Pine/Maple Trees on outer cliff shelves for living depth
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 4.2, 7);
  const crownGeo = new THREE.DodecahedronGeometry(1.85, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x423328, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x9b3e2b, roughness: 0.85, flatShading: true });
  const treeSpots: [number, number, number][] = [
    [-19, -11, 1.1],
    [-15, -16, 1.35],
    [16, -15, 1.25],
    [20, -8, 1.05],
    [-21, 9, 1.2],
    [19, 11, 1.15],
  ];
  treeSpots.forEach(([tx, tz, sc]) => {
    const tg = new THREE.Group();
    tg.position.set(tx, -2.5, tz);
    tg.scale.setScalar(sc);
    const tr = new THREE.Mesh(trunkGeo, trunkMat);
    tr.position.y = 2.1;
    tr.rotation.z = (tx > 0 ? -1 : 1) * 0.14;
    const c1 = new THREE.Mesh(crownGeo, leafMat);
    c1.position.set(tx > 0 ? -0.4 : 0.4, 4.5, 0);
    c1.scale.set(1.3, 0.62, 1.1);
    const c2 = new THREE.Mesh(crownGeo, leafMat);
    c2.position.set(0, 5.4, 0.35);
    c2.scale.set(0.95, 0.55, 0.95);
    tg.add(tr, c1, c2);
    group.add(tg);
  });
  disposables.push(trunkGeo, crownGeo, trunkMat, leafMat);

  // 4. Instanced Towering Basalt Cliffs & Mountain Silhouettes
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x6f6c66,
    roughness: 0.94,
    metalness: 0.04,
    flatShading: true,
  });
  const rockCount = 52;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < rockCount; i++) {
    const isFar = i >= 20;
    const ang = (i / (isFar ? 32 : 20)) * Math.PI * 2 + (isFar ? 0.12 : 0.25);
    const dist = isFar ? 72 + (i % 5) * 16 : 26 + (i % 4) * 5.2;
    const h = isFar ? 30 + (i % 7) * 11 : 7.5 + (i % 5) * 4.5;
    const w = isFar ? 15 + (i % 4) * 7 : 4.2 + (i % 3) * 2.4;
    dummy.position.set(Math.cos(ang) * dist, -12 + h * 0.42, Math.sin(ang) * dist);
    dummy.scale.set(w, h, w * 0.85);
    dummy.rotation.set((i % 3) * 0.14, ang * 1.7, ((i + 1) % 3) * 0.11);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);

    const tone = isFar ? 0.72 + (i % 4) * 0.04 : 0.84 + (i % 4) * 0.05;
    color.setRGB(tone * 0.56, tone * 0.53, tone * 0.48);
    rockInst.setColorAt(i, color);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // 5. Drifting sunlit petals / embers across the courtyard
  const moteCount = 190;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * (ARENA_RADIUS + 4);
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = 0.4 + Math.random() * 8.5;
    motePos[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: cfg.petalColor,
    size: 0.13,
    transparent: true,
    opacity: 0.72,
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
    skyUniforms.topColor.value.setHex(s.skyTop);
    skyUniforms.midColor.value.setHex(s.skyMid);
    skyUniforms.horizonColor.value.setHex(s.skyHorizon);
    sunMat.color.setHex(s.sunDiscColor);
    haloMat.color.setHex(s.sunColor);
    sunDisc.position.set(s.sunPos[0] * 4.5, s.sunPos[1] * 2.1, s.sunPos[2] * 5.0);
    sunDisc.lookAt(0, 0, 0);
    haloDisc.position.copy(sunDisc.position).multiplyScalar(1.01);
    haloDisc.lookAt(0, 0, 0);
    moteMat.color.setHex(s.petalColor);
    leafMat.color.setHex(stageId === 'dawn' ? 0x3b6e5c : stageId === 'dusk' ? 0xa33326 : 0x9b3e2b);
    scene.background = new THREE.Color(s.fogColor);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(s.fogColor);
      scene.fog.density = s.fogDensity;
    }
  };

  const update = (time: number) => {
    for (let i = 0; i < banners.length; i++) {
      const attr = banners[i].geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const base = bannerBase[i];
      for (let v = 0; v < arr.length; v += 3) {
        const drop = Math.max(0, -base[v + 1] / 2.85);
        arr[v + 2] = base[v + 2] + Math.sin(time * 4.0 + i * 1.4 + base[v + 1] * 1.65) * 0.32 * drop;
        arr[v] = base[v] + Math.cos(time * 2.7 + i + base[v + 1]) * 0.08 * drop;
      }
      attr.needsUpdate = true;
    }

    for (let i = 0; i < flames.length; i++) {
      const fl = flames[i];
      const sc = 0.86 + Math.sin(time * 10.2 + i * 2.1) * 0.16;
      fl.scale.set(sc, sc * 1.32, sc);
    }

    const mAttr = motes.geometry.getAttribute('position') as THREE.BufferAttribute;
    const mArr = mAttr.array as Float32Array;
    for (let i = 0; i < moteCount; i++) {
      const idx = i * 3;
      mArr[idx] += Math.sin(time * 0.6 + i * 0.9) * 0.014;
      mArr[idx + 1] -= 0.008 + Math.sin(time * 1.4 + i) * 0.004;
      mArr[idx + 2] += 0.018;
      if (mArr[idx + 1] < 0.25) mArr[idx + 1] = 8.4;
      if (mArr[idx + 2] > ARENA_RADIUS + 4) mArr[idx + 2] = -(ARENA_RADIUS + 4);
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
