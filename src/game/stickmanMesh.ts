import * as THREE from 'three';
import { FighterClass } from './types';
import { ActiveRagdoll, BONE } from './ragdoll';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mat = new THREE.Matrix4();

interface LimbVisual {
  a: number;
  b: number;
  mesh: THREE.Object3D;
}

export interface StickmanRigOptions {
  playerSlot: 0 | 1;
  fighterClass: FighterClass;
  scale: number;
  metalRoughMap: THREE.Texture;
  contactShadowMap: THREE.Texture;
}

export class StickmanVisualRig {
  public group = new THREE.Group();
  public contactShadow: THREE.Mesh;
  public ringMesh: THREE.Mesh;
  public ringMat: THREE.MeshBasicMaterial;
  public shieldMesh: THREE.Group;
  public shieldGlowMat: THREE.MeshStandardMaterial | null = null;
  public weaponGroup: THREE.Group;
  public weaponGlowMat: THREE.MeshStandardMaterial;
  public weaponTipWorld = new THREE.Vector3();
  public weaponBaseWorld = new THREE.Vector3();
  public telegraphRing: THREE.Mesh;
  public telegraphMat: THREE.MeshBasicMaterial;
  public trailMesh: THREE.Mesh;
  public scarfMesh: THREE.Mesh | null = null;

  private limbs: LimbVisual[] = [];
  private joints: THREE.Mesh[] = [];
  private headGroup = new THREE.Group();
  private bodyMaterials: THREE.MeshStandardMaterial[] = [];
  private baseEmissives: THREE.Color[] = [];
  private baseWeaponEmissive: number;
  private trailHistory: { base: THREE.Vector3; tip: THREE.Vector3 }[] = [];
  private trailGeo: THREE.BufferGeometry;
  private trailMat: THREE.MeshBasicMaterial;
  private trailAlpha = 0;
  private weaponLength: number;
  private scale: number;
  private hasEnergyShield: boolean;
  private disposables: { dispose: () => void }[] = [];

  constructor(opts: StickmanRigOptions) {
    this.scale = opts.scale;
    const s = opts.scale;
    const isP1 = opts.playerSlot === 0;
    const teamColor = isP1 ? 0x2de1c2 : 0xf05d4f; // Crisp teal-jade vs vermilion-coral!

    // Distinct silhouette palettes per fighter class + clear P1/P2 team read
    const palette = (() => {
      switch (opts.fighterClass) {
        case 'ronin':
          return {
            limb: isP1 ? 0xeee9df : 0x2f292c,
            joint: 0x171b21,
            accent: isP1 ? 0xc99c52 : 0xc45646,
            visor: teamColor,
            blade: 0xdce8f2,
            emissive: teamColor,
            scarf: isP1 ? 0xc23b2b : 0x26737c,
            roughLimb: 0.36,
            metalLimb: 0.28,
          };
        case 'warden':
          return {
            limb: isP1 ? 0xcdd6de : 0x3f3c3a,
            joint: 0x191d22,
            accent: isP1 ? 0xd4a455 : 0xb8763e,
            visor: teamColor,
            blade: 0xaab4be,
            emissive: teamColor,
            scarf: teamColor,
            roughLimb: 0.38,
            metalLimb: 0.68,
          };
        case 'breaker':
          return {
            limb: isP1 ? 0x3a4048 : 0x241d1c,
            joint: 0x110f0e,
            accent: isP1 ? 0x38b6a2 : 0xd95f2b,
            visor: teamColor,
            blade: 0x5c5350,
            emissive: teamColor,
            scarf: teamColor,
            roughLimb: 0.48,
            metalLimb: 0.56,
          };
        case 'vanguard':
          return {
            limb: isP1 ? 0xf2ece2 : 0xded2c3,
            joint: 0x191416,
            accent: isP1 ? 0x219ebc : 0xa3262a,
            visor: teamColor,
            blade: 0xc9d5df,
            emissive: teamColor,
            scarf: isP1 ? 0x1b6d85 : 0x991f24,
            roughLimb: 0.32,
            metalLimb: 0.38,
          };
      }
    })();

    const limbMat = new THREE.MeshStandardMaterial({
      color: palette.limb,
      roughness: palette.roughLimb,
      metalness: palette.metalLimb,
      roughnessMap: opts.metalRoughMap,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: palette.joint,
      roughness: 0.32,
      metalness: 0.76,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.24,
      metalness: 0.88,
      roughnessMap: opts.metalRoughMap,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: palette.visor,
      emissive: palette.visor,
      emissiveIntensity: 1.9,
      roughness: 0.16,
      metalness: 0.1,
    });
    this.baseWeaponEmissive = palette.emissive;
    this.weaponGlowMat = new THREE.MeshStandardMaterial({
      color: palette.blade,
      metalness: 0.94,
      roughness: 0.14,
      emissive: palette.emissive,
      emissiveIntensity: 0.22,
      roughnessMap: opts.metalRoughMap,
    });

    this.bodyMaterials = [limbMat, jointMat, accentMat];
    this.bodyMaterials.forEach((m) => {
      this.baseEmissives.push(m.emissive.clone());
    });
    this.disposables.push(limbMat, jointMat, accentMat, visorMat, this.weaponGlowMat);

    const thScale = opts.fighterClass === 'breaker' ? 1.35 : opts.fighterClass === 'warden' ? 1.1 : 1.0;

    const makeLimb = (rTop: number, rBot: number, hasCollar: boolean) => {
      const g = new THREE.Group();
      const cylGeo = new THREE.CylinderGeometry(rTop * s, rBot * s, 1, 12);
      const cyl = new THREE.Mesh(cylGeo, limbMat);
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      g.add(cyl);
      this.disposables.push(cylGeo);

      if (hasCollar) {
        const ringGeo = new THREE.TorusGeometry(Math.max(rTop, rBot) * s * 1.06, 0.012 * s, 6, 14);
        ringGeo.rotateX(Math.PI / 2);
        const r1 = new THREE.Mesh(ringGeo, accentMat);
        r1.position.y = 0.24;
        const r2 = new THREE.Mesh(ringGeo, accentMat);
        r2.position.y = -0.24;
        g.add(r1, r2);
        this.disposables.push(ringGeo);
      }
      this.group.add(g);
      return g;
    };

    // Sculpted Athletic Torso + Harness + Waist Hakama Flaps
    const torsoGroup = new THREE.Group();
    const torsoGeo = new THREE.CylinderGeometry(0.125 * s * thScale, 0.088 * s * thScale, 1, 12);
    const torsoCore = new THREE.Mesh(torsoGeo, limbMat);
    torsoCore.castShadow = true;
    torsoCore.receiveShadow = true;
    torsoGroup.add(torsoCore);

    const chestGeo = new THREE.BoxGeometry(0.26 * s * thScale, 0.52, 0.17 * s * thScale);
    const chest = new THREE.Mesh(chestGeo, isP1 ? jointMat : accentMat);
    chest.position.set(0, 0.14, 0.028 * s);
    chest.castShadow = true;
    torsoGroup.add(chest);

    const beltGeo = new THREE.TorusGeometry(0.115 * s * thScale, 0.026 * s, 8, 16);
    beltGeo.rotateX(Math.PI / 2);
    const belt = new THREE.Mesh(beltGeo, accentMat);
    belt.position.y = -0.34;
    torsoGroup.add(belt);

    // Subtle samurai tassets (waist armor panels) for richer silhouette in motion
    const tassetGeo = new THREE.BoxGeometry(0.14 * s * thScale, 0.36, 0.03 * s);
    const tL = new THREE.Mesh(tassetGeo, accentMat);
    tL.position.set(-0.12 * s * thScale, -0.5, 0.01);
    tL.rotation.z = 0.2;
    const tR = new THREE.Mesh(tassetGeo, accentMat);
    tR.position.set(0.12 * s * thScale, -0.5, 0.01);
    tR.rotation.z = -0.2;
    torsoGroup.add(tL, tR);

    this.group.add(torsoGroup);
    this.disposables.push(torsoGeo, chestGeo, beltGeo, tassetGeo);

    this.limbs.push(
      { a: BONE.PELVIS, b: BONE.CHEST, mesh: torsoGroup },
      { a: BONE.CHEST, b: BONE.NECK, mesh: makeLimb(0.056 * thScale, 0.072 * thScale, false) },
      { a: BONE.CHEST, b: BONE.SH_L, mesh: makeLimb(0.062 * thScale, 0.072 * thScale, false) },
      { a: BONE.SH_L, b: BONE.EL_L, mesh: makeLimb(0.058 * thScale, 0.048 * thScale, true) },
      { a: BONE.EL_L, b: BONE.HA_L, mesh: makeLimb(0.048 * thScale, 0.04 * thScale, true) },
      { a: BONE.CHEST, b: BONE.SH_R, mesh: makeLimb(0.062 * thScale, 0.072 * thScale, false) },
      { a: BONE.SH_R, b: BONE.EL_R, mesh: makeLimb(0.058 * thScale, 0.048 * thScale, true) },
      { a: BONE.EL_R, b: BONE.HA_R, mesh: makeLimb(0.048 * thScale, 0.04 * thScale, true) },
      { a: BONE.PELVIS, b: BONE.KN_L, mesh: makeLimb(0.076 * thScale, 0.058 * thScale, true) },
      { a: BONE.KN_L, b: BONE.FT_L, mesh: makeLimb(0.058 * thScale, 0.044 * thScale, true) },
      { a: BONE.PELVIS, b: BONE.KN_R, mesh: makeLimb(0.076 * thScale, 0.058 * thScale, true) },
      { a: BONE.KN_R, b: BONE.FT_R, mesh: makeLimb(0.058 * thScale, 0.044 * thScale, true) }
    );

    const jointGeo = new THREE.SphereGeometry(1, 12, 10);
    this.disposables.push(jointGeo);
    const hasBigPauldron = opts.fighterClass === 'breaker' || opts.fighterClass === 'warden' || opts.fighterClass === 'vanguard';
    const jointSizes: [number, number][] = [
      [BONE.PELVIS, 0.098],
      [BONE.CHEST, 0.098],
      [BONE.SH_L, hasBigPauldron ? 0.118 : 0.078],
      [BONE.EL_L, 0.056],
      [BONE.HA_L, 0.06],
      [BONE.SH_R, hasBigPauldron ? 0.118 : 0.078],
      [BONE.EL_R, 0.056],
      [BONE.HA_R, 0.06],
      [BONE.KN_L, 0.068],
      [BONE.FT_L, 0.074],
      [BONE.KN_R, 0.068],
      [BONE.FT_R, 0.074],
    ];
    jointSizes.forEach(([nodeIdx, r]) => {
      const useAccent = hasBigPauldron && (nodeIdx === BONE.SH_L || nodeIdx === BONE.SH_R);
      const m = new THREE.Mesh(jointGeo, useAccent ? accentMat : jointMat);
      m.scale.setScalar(r * s * thScale);
      m.userData.nodeIdx = nodeIdx;
      m.castShadow = true;
      this.group.add(m);
      this.joints.push(m);
    });

    // Sculpted Head + Team Visor + Class Helm Crest
    const skullGeo = new THREE.SphereGeometry(0.168 * s, 18, 14);
    const skull = new THREE.Mesh(skullGeo, limbMat);
    skull.scale.set(0.95, 1.07, 1.02);
    skull.castShadow = true;
    this.headGroup.add(skull);

    const visorGeo = new THREE.BoxGeometry(0.23 * s, 0.038 * s, 0.09 * s);
    const visor = new THREE.Mesh(visorGeo, visorMat);
    visor.position.set(0, 0.016 * s, 0.132 * s);
    this.headGroup.add(visor);

    const bandGeo = new THREE.TorusGeometry(0.164 * s, 0.019 * s, 8, 20);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, accentMat);
    band.position.y = 0.045 * s;
    this.headGroup.add(band);
    this.disposables.push(skullGeo, visorGeo, bandGeo);

    if (opts.fighterClass === 'ronin') {
      const finGeo = new THREE.ConeGeometry(0.032 * s, 0.18 * s, 4);
      finGeo.rotateX(-0.48);
      const fin = new THREE.Mesh(finGeo, accentMat);
      fin.position.set(0, 0.19 * s, 0.02 * s);
      this.headGroup.add(fin);
      this.disposables.push(finGeo);
    } else if (opts.fighterClass === 'vanguard') {
      const hornGeo = new THREE.ConeGeometry(0.032 * s, 0.3 * s, 6);
      const hL = new THREE.Mesh(hornGeo, accentMat);
      hL.position.set(-0.14 * s, 0.17 * s, 0.08 * s);
      hL.rotation.set(0.22, 0, 0.65);
      const hR = new THREE.Mesh(hornGeo, accentMat);
      hR.position.set(0.14 * s, 0.17 * s, 0.08 * s);
      hR.rotation.set(0.22, 0, -0.65);
      this.headGroup.add(hL, hR);
      this.disposables.push(hornGeo);
    } else if (opts.fighterClass === 'breaker') {
      const browGeo = new THREE.BoxGeometry(0.3 * s, 0.1 * s, 0.22 * s);
      const brow = new THREE.Mesh(browGeo, accentMat);
      brow.position.set(0, 0.11 * s, 0.04 * s);
      this.headGroup.add(brow);
      this.disposables.push(browGeo);
    } else if (opts.fighterClass === 'warden') {
      const crestGeo = new THREE.BoxGeometry(0.048 * s, 0.16 * s, 0.28 * s);
      const crest = new THREE.Mesh(crestGeo, accentMat);
      crest.position.set(0, 0.18 * s, 0);
      this.headGroup.add(crest);
      this.disposables.push(crestGeo);
    }
    this.group.add(this.headGroup);

    // Weapon Assembly per class
    this.weaponGroup = new THREE.Group();
    if (opts.fighterClass === 'breaker') {
      this.weaponLength = 1.68 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.032 * s, 0.032 * s, 1.56 * s, 8);
      shaftGeo.translate(0, 0.66 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, jointMat);
      shaft.castShadow = true;
      const headGeo = new THREE.BoxGeometry(0.38 * s, 0.4 * s, 0.56 * s);
      headGeo.translate(0, 1.38 * s, 0);
      const head = new THREE.Mesh(headGeo, this.weaponGlowMat);
      head.castShadow = true;
      const capGeo = new THREE.BoxGeometry(0.42 * s, 0.13 * s, 0.6 * s);
      capGeo.translate(0, 1.38 * s, 0);
      const cap = new THREE.Mesh(capGeo, accentMat);
      this.weaponGroup.add(shaft, head, cap);
      this.disposables.push(shaftGeo, headGeo, capGeo);
    } else if (opts.fighterClass === 'warden') {
      this.weaponLength = 1.92 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 1.68 * s, 8);
      shaftGeo.translate(0, 0.66 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, jointMat);
      shaft.castShadow = true;
      const tipGeo = new THREE.ConeGeometry(0.082 * s, 0.45 * s, 4);
      tipGeo.scale(0.55, 1, 1);
      tipGeo.translate(0, 1.68 * s, 0);
      const tip = new THREE.Mesh(tipGeo, this.weaponGlowMat);
      tip.castShadow = true;
      const guardGeo = new THREE.TorusGeometry(0.068 * s, 0.015 * s, 6, 12);
      guardGeo.rotateX(Math.PI / 2);
      guardGeo.translate(0, 1.44 * s, 0);
      const grd = new THREE.Mesh(guardGeo, accentMat);
      this.weaponGroup.add(shaft, tip, grd);
      this.disposables.push(shaftGeo, tipGeo, guardGeo);
    } else {
      const bladeLen = opts.fighterClass === 'vanguard' ? 1.64 * s : 1.44 * s;
      this.weaponLength = bladeLen + 0.18 * s;

      const hiltGeo = new THREE.CylinderGeometry(0.023 * s, 0.023 * s, 0.36 * s, 8);
      hiltGeo.translate(0, -0.02 * s, 0);
      const hilt = new THREE.Mesh(hiltGeo, jointMat);

      const tsubaGeo = new THREE.CylinderGeometry(0.084 * s, 0.084 * s, 0.022 * s, 8);
      tsubaGeo.translate(0, 0.15 * s, 0);
      const tsuba = new THREE.Mesh(tsubaGeo, accentMat);

      const bladeGeo = new THREE.BoxGeometry(0.022 * s, bladeLen, 0.076 * s);
      bladeGeo.translate(0, 0.16 * s + bladeLen / 2, 0);
      const blade = new THREE.Mesh(bladeGeo, this.weaponGlowMat);
      blade.castShadow = true;

      const tipGeo = new THREE.ConeGeometry(0.044 * s, 0.2 * s, 4);
      tipGeo.scale(0.32, 1, 1.12);
      tipGeo.translate(0, 0.16 * s + bladeLen + 0.1 * s, 0);
      const tip = new THREE.Mesh(tipGeo, this.weaponGlowMat);

      this.weaponGroup.add(hilt, tsuba, blade, tip);
      this.disposables.push(hiltGeo, tsubaGeo, bladeGeo, tipGeo);
    }
    this.group.add(this.weaponGroup);

    // Shield Assembly (energy hex shield for all classes when guarding/parrying, larger physical boss for Warden)
    this.shieldMesh = new THREE.Group();
    this.hasEnergyShield = opts.fighterClass !== 'warden';
    if (opts.fighterClass === 'warden') {
      const shGeo = new THREE.CylinderGeometry(0.48 * s, 0.48 * s, 0.055 * s, 12);
      shGeo.rotateX(Math.PI / 2);
      const core = new THREE.Mesh(shGeo, limbMat);
      core.castShadow = true;
      const bossGeo = new THREE.SphereGeometry(0.13 * s, 10, 8);
      bossGeo.translate(0, 0, 0.04 * s);
      const boss = new THREE.Mesh(bossGeo, accentMat);
      const rimGeo = new THREE.TorusGeometry(0.48 * s, 0.036 * s, 8, 16);
      const rim = new THREE.Mesh(rimGeo, accentMat);
      this.shieldMesh.add(core, boss, rim);
      this.disposables.push(shGeo, bossGeo, rimGeo);
    } else {
      const shGeo = new THREE.CylinderGeometry(0.42 * s, 0.34 * s, 0.034 * s, 6);
      shGeo.rotateX(Math.PI / 2);
      const core = new THREE.Mesh(shGeo, jointMat);
      core.castShadow = true;
      const rimGeo = new THREE.TorusGeometry(0.4 * s, 0.032 * s, 6, 6);
      const rim = new THREE.Mesh(rimGeo, accentMat);
      this.shieldGlowMat = new THREE.MeshStandardMaterial({
        color: teamColor,
        emissive: teamColor,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.38,
        roughness: 0.1,
        metalness: 0.2,
      });
      const glassGeo = new THREE.CylinderGeometry(0.56 * s, 0.56 * s, 0.014 * s, 6);
      glassGeo.rotateX(Math.PI / 2);
      const energy = new THREE.Mesh(glassGeo, this.shieldGlowMat);
      energy.position.z = 0.03 * s;
      this.shieldMesh.add(core, rim, energy);
      this.shieldMesh.scale.setScalar(0.3);
      this.disposables.push(shGeo, rimGeo, glassGeo, this.shieldGlowMat);
    }
    this.group.add(this.shieldMesh);

    // Parry/Windup Telegraph Halo
    const teleGeo = new THREE.RingGeometry(0.24 * s, 0.35 * s, 24);
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xffb703,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.telegraphRing = new THREE.Mesh(teleGeo, this.telegraphMat);
    this.group.add(this.telegraphRing);
    this.disposables.push(teleGeo, this.telegraphMat);

    // Soft Ground Contact Shadow
    const shPlaneGeo = new THREE.PlaneGeometry(1.62 * s, 1.62 * s);
    shPlaneGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: opts.contactShadowMap,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shPlaneGeo, shMat);
    this.contactShadow.position.y = 0.026;
    this.group.add(this.contactShadow);
    this.disposables.push(shPlaneGeo, shMat);

    // Crisp P1 / P2 Team Identification Ground Ring
    const ringGeo = new THREE.RingGeometry(0.62 * s, 0.72 * s, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.position.y = 0.032;
    this.group.add(this.ringMesh);
    this.disposables.push(ringGeo, this.ringMat);

    // Longer 18-segment glowing slash crescent ribbon trail
    const segs = 18;
    for (let i = 0; i < segs; i++) {
      this.trailHistory.push({ base: new THREE.Vector3(), tip: new THREE.Vector3() });
    }
    this.trailGeo = new THREE.BufferGeometry();
    const verts = new Float32Array(segs * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < segs - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    this.trailGeo.setIndex(indices);
    this.trailMat = new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailMesh = new THREE.Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;
    this.disposables.push(this.trailGeo, this.trailMat);

    // Flowing Verlet Scarf Mesh for Ronin & Vanguard
    if (opts.fighterClass === 'ronin' || opts.fighterClass === 'vanguard') {
      const scGeo = new THREE.BufferGeometry();
      const scVerts = new Float32Array(6 * 2 * 3);
      const scIdx: number[] = [];
      for (let i = 0; i < 5; i++) {
        const a = i * 2;
        scIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      scGeo.setAttribute('position', new THREE.BufferAttribute(scVerts, 3));
      scGeo.setIndex(scIdx);
      const scMat = new THREE.MeshStandardMaterial({
        color: palette.scarf,
        roughness: 0.72,
        metalness: 0.08,
        side: THREE.DoubleSide,
      });
      this.scarfMesh = new THREE.Mesh(scGeo, scMat);
      this.scarfMesh.castShadow = true;
      this.scarfMesh.frustumCulled = false;
      this.disposables.push(scGeo, scMat);
    }
  }

  public setHitFlash(amount: number, colorHex = 0xffffff): void {
    this.bodyMaterials.forEach((m, i) => {
      if (amount > 0.02) {
        m.emissive.setHex(colorHex);
        m.emissiveIntensity = amount * 1.45;
      } else {
        m.emissive.copy(this.baseEmissives[i]);
        m.emissiveIntensity = 0;
      }
    });
  }

  public setTrail(active: boolean, colorHex: number): void {
    if (active) {
      this.trailMat.color.setHex(colorHex);
      this.trailAlpha = Math.min(0.84, this.trailAlpha + 0.42);
    } else {
      this.trailAlpha = Math.max(0, this.trailAlpha - 0.11);
    }
  }

  public resetTrailAt(x: number, y: number, z: number): void {
    for (let i = 0; i < this.trailHistory.length; i++) {
      this.trailHistory[i].base.set(x, y, z);
      this.trailHistory[i].tip.set(x, y, z);
    }
    this.trailAlpha = 0;
  }

  public syncFromRagdoll(
    ragdoll: ActiveRagdoll,
    facingYaw: number,
    guardFactor: number,
    parryFlash: number,
    focusFull: boolean,
    telegraphRatio: number,
    isParryWindow: boolean,
    cameraPos: THREE.Vector3
  ): void {
    const p = ragdoll.pos;

    for (let i = 0; i < this.limbs.length; i++) {
      const l = this.limbs[i];
      _vA.copy(p[l.a]);
      _vB.copy(p[l.b]);
      _mid.addVectors(_vA, _vB).multiplyScalar(0.5);
      _dir.subVectors(_vB, _vA);
      const len = _dir.length();
      l.mesh.position.copy(_mid);
      if (len > 0.0001) {
        _dir.multiplyScalar(1 / len);
        l.mesh.quaternion.setFromUnitVectors(_up, _dir);
        l.mesh.scale.set(1, len, 1);
      }
    }

    for (let i = 0; i < this.joints.length; i++) {
      const jm = this.joints[i];
      jm.position.copy(p[jm.userData.nodeIdx as number]);
    }

    const neck = p[BONE.NECK];
    const head = p[BONE.HEAD];
    this.headGroup.position.copy(head);
    _dir.subVectors(head, neck).normalize();
    _fwd.set(Math.sin(facingYaw), 0, Math.cos(facingYaw));
    _right.crossVectors(_dir, _fwd);
    if (_right.lengthSq() > 0.001) {
      _right.normalize();
      _fwd.crossVectors(_right, _dir).normalize();
      _mat.makeBasis(_right, _dir, _fwd);
      this.headGroup.quaternion.setFromRotationMatrix(_mat);
    }

    const elR = p[BONE.EL_R];
    const haR = p[BONE.HA_R];
    this.weaponGroup.position.copy(haR);
    _dir.subVectors(haR, elR);
    if (_dir.lengthSq() < 0.0001) {
      _dir.set(Math.sin(facingYaw), 0.2, Math.cos(facingYaw));
    }
    _dir.normalize();
    _dir.y += 0.3;
    _dir.normalize();
    this.weaponGroup.quaternion.setFromUnitVectors(_up, _dir);
    this.weaponBaseWorld.copy(haR);
    this.weaponTipWorld.copy(haR).addScaledVector(_dir, this.weaponLength);

    if (focusFull) {
      this.weaponGlowMat.emissive.setHex(0xffb703);
      this.weaponGlowMat.emissiveIntensity = 1.35;
    } else if (this.bodyMaterials[0].emissiveIntensity <= 0.05) {
      this.weaponGlowMat.emissive.setHex(this.baseWeaponEmissive);
      this.weaponGlowMat.emissiveIntensity = 0.22;
    }

    const haL = p[BONE.HA_L];
    this.shieldMesh.position.copy(haL);
    _fwd.set(Math.sin(facingYaw), 0, Math.cos(facingYaw));
    this.shieldMesh.quaternion.setFromUnitVectors(_zAxis, _fwd);
    if (this.hasEnergyShield && this.shieldGlowMat) {
      const targetScale = THREE.MathUtils.lerp(0.28, 1.12 + parryFlash * 0.45, guardFactor);
      this.shieldMesh.scale.setScalar(targetScale);
      this.shieldGlowMat.opacity = THREE.MathUtils.lerp(0.08, 0.56 + parryFlash * 0.36, guardFactor);
      this.shieldGlowMat.emissive.setHex(parryFlash > 0.1 ? 0xffd166 : this.baseWeaponEmissive);
      this.shieldGlowMat.emissiveIntensity = 0.35 + guardFactor * 0.9 + parryFlash * 2.4;
    } else {
      this.shieldMesh.scale.setScalar(1.0 + guardFactor * 0.14 + parryFlash * 0.2);
    }

    if (telegraphRatio > 0.01) {
      this.telegraphRing.position.set(head.x, head.y + 0.48 * this.scale, head.z);
      this.telegraphRing.lookAt(cameraPos);
      const sc = isParryWindow ? 0.85 + Math.sin(telegraphRatio * 14) * 0.18 : 1.7 - telegraphRatio * 0.7;
      this.telegraphRing.scale.setScalar(sc);
      this.telegraphMat.color.setHex(isParryWindow ? 0xff4d4d : 0xffb703);
      this.telegraphMat.opacity = isParryWindow ? 0.92 : 0.65;
    } else {
      this.telegraphMat.opacity = 0;
    }

    const pelv = p[BONE.PELVIS];
    this.contactShadow.position.set(pelv.x, 0.026, pelv.z);
    this.ringMesh.position.set(pelv.x, 0.032, pelv.z);
    this.ringMat.opacity = focusFull ? 0.92 : 0.52 + guardFactor * 0.25;
    const heightScale = Math.max(0.45, 1 - Math.max(0, pelv.y - 0.9 * this.scale) * 0.14);
    this.contactShadow.scale.setScalar(heightScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.56 * heightScale;

    for (let i = this.trailHistory.length - 1; i > 0; i--) {
      this.trailHistory[i].base.copy(this.trailHistory[i - 1].base);
      this.trailHistory[i].tip.copy(this.trailHistory[i - 1].tip);
    }
    this.trailHistory[0].base.copy(this.weaponBaseWorld);
    this.trailHistory[0].tip.copy(this.weaponTipWorld);

    this.trailMat.opacity = this.trailAlpha;
    this.trailMesh.visible = this.trailAlpha > 0.02;
    if (this.trailMesh.visible) {
      const attr = this.trailGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < this.trailHistory.length; i++) {
        const h = this.trailHistory[i];
        const idx = i * 6;
        arr[idx] = h.base.x;
        arr[idx + 1] = h.base.y;
        arr[idx + 2] = h.base.z;
        arr[idx + 3] = h.tip.x;
        arr[idx + 4] = h.tip.y;
        arr[idx + 5] = h.tip.z;
      }
      attr.needsUpdate = true;
    }

    if (this.scarfMesh && ragdoll.hasScarf) {
      const attr = this.scarfMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const scP = ragdoll.scarfPos;
      for (let i = 0; i < scP.length; i++) {
        const width = (0.105 - i * 0.012) * this.scale;
        const curr = scP[i];
        const next = scP[Math.min(i + 1, scP.length - 1)];
        const prev = scP[Math.max(i - 1, 0)];
        _dir.subVectors(next, prev).normalize();
        _right.crossVectors(_dir, _up);
        if (_right.lengthSq() < 0.001) _right.set(1, 0, 0);
        _right.normalize();

        const idx = i * 6;
        arr[idx] = curr.x - _right.x * width;
        arr[idx + 1] = curr.y - _right.y * width;
        arr[idx + 2] = curr.z - _right.z * width;
        arr[idx + 3] = curr.x + _right.x * width;
        arr[idx + 4] = curr.y + _right.y * width;
        arr[idx + 5] = curr.z + _right.z * width;
      }
      attr.needsUpdate = true;
      this.scarfMesh.geometry.computeVertexNormals();
    }
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
