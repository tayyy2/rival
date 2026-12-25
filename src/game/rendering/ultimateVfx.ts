import * as THREE from 'three';
import { FIGHTER_PROFILES, FighterClass } from '../types';
import { BONE } from '../physics/ragdoll';
import { Fighter } from '../entities/player';

const _dir = new THREE.Vector3();
const _edge = new THREE.Vector3();
const _right = new THREE.Vector3();
const _mat = new THREE.Matrix4();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _tint = new THREE.Color();
const _tintLite = new THREE.Color();
const _white = new THREE.Color(0xffffff);

function ss(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function buildCurvedGreatblade(length: number, width: number, curve: number, color: number, edgeColor: number): {
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  auraMat: THREE.MeshBasicMaterial;
  hiltMat: THREE.MeshBasicMaterial;
  disposables: { dispose: () => void }[];
} {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // Glowing forged katana/odachi silhouette (+Y axis, sharp edge toward +Z)
  const shape = new THREE.Shape();
  shape.moveTo(-width * 0.42, 0);
  shape.quadraticCurveTo(-width * 0.42 - curve * 0.36, length * 0.56, -curve, length);
  shape.lineTo(-curve + width * 0.65, length - length * 0.08);
  shape.quadraticCurveTo(width * 0.58 - curve * 0.3, length * 0.52, width * 0.52, 0);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0.16, -0.02);
  bladeGeo.rotateY(-Math.PI / 2);

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreMesh = new THREE.Mesh(bladeGeo, coreMat);
  coreMesh.scale.set(1.0, 1.0, 0.72);
  group.add(coreMesh);

  // Outer elemental aura shell around the blade
  const auraMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const auraMesh = new THREE.Mesh(bladeGeo, auraMat);
  auraMesh.scale.set(2.4, 1.04, 1.32);
  group.add(auraMesh);

  // Glowing cutting-edge ridge trim
  const edgeGeo = new THREE.BoxGeometry(0.03, length * 0.88, 0.07);
  edgeGeo.translate(0, length * 0.52, width * 0.56 - curve * 0.25);
  const edgeMat = new THREE.MeshBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
  group.add(edgeMesh);

  // Ornate spectral tsuba guard & hilt wrap
  const hiltMat = new THREE.MeshBasicMaterial({
    color: edgeColor,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const tsubaGeo = new THREE.CylinderGeometry(width * 2.2, width * 2.2, 0.07, 14);
  tsubaGeo.translate(0, 0.14, 0);
  const tsuba = new THREE.Mesh(tsubaGeo, hiltMat);
  const hiltGeo = new THREE.CylinderGeometry(width * 0.42, width * 0.36, 0.85, 8);
  hiltGeo.translate(0, -0.32, 0);
  const hilt = new THREE.Mesh(hiltGeo, hiltMat);
  group.add(tsuba, hilt);

  disposables.push(bladeGeo, edgeGeo, tsubaGeo, hiltGeo, coreMat, auraMat, edgeMat, hiltMat);
  return { group, coreMat, auraMat, hiltMat, disposables };
}

function buildSkyLance(length: number, radius: number, color: number): {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  disposables: { dispose: () => void }[];
} {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const shaftGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.25, length * 0.78, 8);
  shaftGeo.translate(0, length * 0.39, 0);
  const headGeo = new THREE.ConeGeometry(radius * 1.6, length * 0.36, 6);
  headGeo.translate(0, length * 0.9, 0);
  const guardGeo = new THREE.TorusGeometry(radius * 1.9, radius * 0.26, 6, 12);
  guardGeo.rotateX(Math.PI / 2);
  guardGeo.translate(0, length * 0.72, 0);
  const coreGeo = new THREE.CylinderGeometry(radius * 0.22, radius * 0.14, length * 0.96, 6);
  coreGeo.translate(0, length * 0.48, 0);

  group.add(
    new THREE.Mesh(shaftGeo, mat),
    new THREE.Mesh(headGeo, mat),
    new THREE.Mesh(guardGeo, mat),
    new THREE.Mesh(coreGeo, coreMat)
  );
  disposables.push(shaftGeo, headGeo, guardGeo, coreGeo, mat, coreMat);
  return { group, mat, coreMat, disposables };
}

interface SlotVfx {
  root: THREE.Group;
  // Ronin: Moonbreaker Iajutsu (Giant cyan-white curved blade + crescent wave + 3 echo cuts)
  roninBlade: ReturnType<typeof buildCurvedGreatblade>;
  roninWave: THREE.Mesh;
  roninWaveMat: THREE.MeshBasicMaterial;
  roninEchoes: THREE.Mesh[];
  roninEchoMats: THREE.MeshBasicMaterial[];
  roninChargeRing: THREE.Mesh;
  roninChargeMat: THREE.MeshBasicMaterial;
  // Vanguard: Crimson World Cleave (Colossal 6m crimson odachi + fissure + sky pillar)
  vanBlade: ReturnType<typeof buildCurvedGreatblade>;
  vanFissure: THREE.Mesh;
  vanFissureMat: THREE.MeshBasicMaterial;
  vanSkyBeam: THREE.Mesh;
  vanSkyBeamMat: THREE.MeshBasicMaterial;
  // Warden: Solar Phalanx (6 orbiting golden spears + grand judgment lance + impact pillar)
  wardenSpears: ReturnType<typeof buildSkyLance>[];
  wardenGrandLance: ReturnType<typeof buildSkyLance>;
  wardenPillar: THREE.Mesh;
  wardenPillarMat: THREE.MeshBasicMaterial;
  wardenTargetRing: THREE.Mesh;
  wardenTargetMat: THREE.MeshBasicMaterial;
  // Breaker: Titan Earthshaker (Colossal molten hammer + 5 erupting magma spires + crack disk)
  breakerHammer: THREE.Group;
  breakerHammerMat: THREE.MeshBasicMaterial;
  breakerCoreMat: THREE.MeshBasicMaterial;
  breakerSpires: THREE.Mesh[];
  breakerSpireMat: THREE.MeshStandardMaterial;
  breakerGlowMat: THREE.MeshBasicMaterial;
  breakerCrackDisk: THREE.Mesh;
  breakerCrackMat: THREE.MeshBasicMaterial;
  disposables: { dispose: () => void }[];
}

function createSlotVfx(): SlotVfx {
  const root = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // --- RONIN ---
  const roninBlade = buildCurvedGreatblade(5.1, 0.22, 0.42, 0x2de1c2, 0x99fff2);
  roninBlade.group.visible = false;
  root.add(roninBlade.group);
  disposables.push(...roninBlade.disposables);

  const waveGeo = new THREE.RingGeometry(2.4, 4.9, 32, 1, -Math.PI * 0.48, Math.PI * 0.96);
  waveGeo.rotateX(-Math.PI / 2);
  const roninWaveMat = new THREE.MeshBasicMaterial({
    color: 0x5ff7e3,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const roninWave = new THREE.Mesh(waveGeo, roninWaveMat);
  roninWave.visible = false;
  root.add(roninWave);
  disposables.push(waveGeo, roninWaveMat);

  const echoGeo = new THREE.PlaneGeometry(8.2, 0.28);
  const roninEchoes: THREE.Mesh[] = [];
  const roninEchoMats: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const em = new THREE.MeshBasicMaterial({
      color: i === 1 ? 0xffffff : 0x38f2dc,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(echoGeo, em);
    m.visible = false;
    root.add(m);
    roninEchoes.push(m);
    roninEchoMats.push(em);
    disposables.push(em);
  }
  disposables.push(echoGeo);

  const chargeGeo = new THREE.RingGeometry(0.45, 0.62, 32);
  chargeGeo.rotateX(-Math.PI / 2);
  const roninChargeMat = new THREE.MeshBasicMaterial({
    color: 0x6dfbe7,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const roninChargeRing = new THREE.Mesh(chargeGeo, roninChargeMat);
  roninChargeRing.visible = false;
  root.add(roninChargeRing);
  disposables.push(chargeGeo, roninChargeMat);

  // --- VANGUARD ---
  const vanBlade = buildCurvedGreatblade(6.2, 0.34, 0.56, 0xff2b38, 0xffb703);
  vanBlade.group.visible = false;
  root.add(vanBlade.group);
  disposables.push(...vanBlade.disposables);

  // Jagged forward ground fissure
  const fissShape = new THREE.Shape();
  fissShape.moveTo(0, -0.18);
  fissShape.lineTo(2.0, -0.52);
  fissShape.lineTo(4.2, -0.3);
  fissShape.lineTo(6.2, -0.58);
  fissShape.lineTo(8.1, 0);
  fissShape.lineTo(6.2, 0.58);
  fissShape.lineTo(4.0, 0.32);
  fissShape.lineTo(1.9, 0.54);
  fissShape.lineTo(0, 0.18);
  fissShape.closePath();
  const fissGeo = new THREE.ShapeGeometry(fissShape);
  fissGeo.rotateX(-Math.PI / 2);
  fissGeo.rotateY(-Math.PI / 2); // points forward along +Z
  const vanFissureMat = new THREE.MeshBasicMaterial({
    color: 0xff3b3b,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const vanFissure = new THREE.Mesh(fissGeo, vanFissureMat);
  vanFissure.visible = false;
  root.add(vanFissure);
  disposables.push(fissGeo, vanFissureMat);

  const skyGeo = new THREE.PlaneGeometry(0.95, 11.5);
  skyGeo.translate(0, 5.75, 0);
  const vanSkyBeamMat = new THREE.MeshBasicMaterial({
    color: 0xff5245,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const vanSkyBeam = new THREE.Mesh(skyGeo, vanSkyBeamMat);
  vanSkyBeam.visible = false;
  root.add(vanSkyBeam);
  disposables.push(skyGeo, vanSkyBeamMat);

  // --- WARDEN ---
  const wardenSpears: ReturnType<typeof buildSkyLance>[] = [];
  for (let i = 0; i < 6; i++) {
    const sp = buildSkyLance(3.4, 0.14, 0xffcc4d);
    sp.group.visible = false;
    root.add(sp.group);
    wardenSpears.push(sp);
    disposables.push(...sp.disposables);
  }
  const wardenGrandLance = buildSkyLance(7.8, 0.34, 0xffd86b);
  wardenGrandLance.group.visible = false;
  root.add(wardenGrandLance.group);
  disposables.push(...wardenGrandLance.disposables);

  const pilGeo = new THREE.CylinderGeometry(0.35, 1.35, 11, 14, 1, true);
  pilGeo.translate(0, 5.5, 0);
  const wardenPillarMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const wardenPillar = new THREE.Mesh(pilGeo, wardenPillarMat);
  wardenPillar.visible = false;
  root.add(wardenPillar);
  disposables.push(pilGeo, wardenPillarMat);

  const tRingGeo = new THREE.RingGeometry(1.75, 2.2, 32);
  tRingGeo.rotateX(-Math.PI / 2);
  const wardenTargetMat = new THREE.MeshBasicMaterial({
    color: 0xffc847,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const wardenTargetRing = new THREE.Mesh(tRingGeo, wardenTargetMat);
  wardenTargetRing.visible = false;
  root.add(wardenTargetRing);
  disposables.push(tRingGeo, wardenTargetMat);

  // --- BREAKER ---
  const breakerHammer = new THREE.Group();
  const hHeadGeo = new THREE.BoxGeometry(0.95, 1.05, 1.52);
  hHeadGeo.translate(0, 2.2, 0);
  const breakerHammerMat = new THREE.MeshBasicMaterial({
    color: 0xff5e1a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const breakerCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffd275,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const hShaftGeo = new THREE.CylinderGeometry(0.09, 0.08, 3.1, 8);
  hShaftGeo.translate(0, 0.85, 0);
  const hBandGeo = new THREE.BoxGeometry(1.06, 0.28, 1.64);
  hBandGeo.translate(0, 2.2, 0);
  const hSpikeGeo = new THREE.ConeGeometry(0.24, 0.72, 4);
  hSpikeGeo.rotateX(Math.PI / 2);
  hSpikeGeo.translate(0, 2.2, 1.1);
  const hSpikeBack = new THREE.Mesh(hSpikeGeo, breakerCoreMat);
  hSpikeBack.rotation.y = Math.PI;
  breakerHammer.add(
    new THREE.Mesh(hShaftGeo, breakerHammerMat),
    new THREE.Mesh(hHeadGeo, breakerHammerMat),
    new THREE.Mesh(hBandGeo, breakerCoreMat),
    new THREE.Mesh(hSpikeGeo, breakerCoreMat),
    hSpikeBack
  );
  breakerHammer.visible = false;
  root.add(breakerHammer);
  disposables.push(hHeadGeo, hShaftGeo, hBandGeo, hSpikeGeo, breakerHammerMat, breakerCoreMat);

  const spireGeo = new THREE.ConeGeometry(0.58, 3.2, 5);
  spireGeo.translate(0, 1.55, 0);
  const breakerSpireMat = new THREE.MeshStandardMaterial({
    color: 0x3b2c26,
    emissive: 0xff4d12,
    emissiveIntensity: 1.35,
    roughness: 0.7,
    metalness: 0.2,
  });
  const breakerGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff7b29,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const breakerSpires: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const sp = new THREE.Mesh(spireGeo, breakerSpireMat);
    sp.castShadow = false;
    sp.visible = false;
    root.add(sp);
    breakerSpires.push(sp);
  }
  disposables.push(spireGeo, breakerSpireMat, breakerGlowMat);

  const crackGeo = new THREE.RingGeometry(0.5, 4.4, 16);
  crackGeo.rotateX(-Math.PI / 2);
  const breakerCrackMat = new THREE.MeshBasicMaterial({
    color: 0xff6b2b,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const breakerCrackDisk = new THREE.Mesh(crackGeo, breakerCrackMat);
  breakerCrackDisk.visible = false;
  root.add(breakerCrackDisk);
  disposables.push(crackGeo, breakerCrackMat);

  return {
    root,
    roninBlade,
    roninWave,
    roninWaveMat,
    roninEchoes,
    roninEchoMats,
    roninChargeRing,
    roninChargeMat,
    vanBlade,
    vanFissure,
    vanFissureMat,
    vanSkyBeam,
    vanSkyBeamMat,
    wardenSpears,
    wardenGrandLance,
    wardenPillar,
    wardenPillarMat,
    wardenTargetRing,
    wardenTargetMat,
    breakerHammer,
    breakerHammerMat,
    breakerCoreMat,
    breakerSpires,
    breakerSpireMat,
    breakerGlowMat,
    breakerCrackDisk,
    breakerCrackMat,
    disposables,
  };
}

function hideSlot(v: SlotVfx): void {
  v.roninBlade.group.visible = false;
  v.roninWave.visible = false;
  v.roninChargeRing.visible = false;
  for (let i = 0; i < v.roninEchoes.length; i++) v.roninEchoes[i].visible = false;
  v.vanBlade.group.visible = false;
  v.vanFissure.visible = false;
  v.vanSkyBeam.visible = false;
  for (let i = 0; i < v.wardenSpears.length; i++) v.wardenSpears[i].group.visible = false;
  v.wardenGrandLance.group.visible = false;
  v.wardenPillar.visible = false;
  v.wardenTargetRing.visible = false;
  v.breakerHammer.visible = false;
  for (let i = 0; i < v.breakerSpires.length; i++) v.breakerSpires[i].visible = false;
  v.breakerCrackDisk.visible = false;
}

function orientToWeapon(obj: THREE.Object3D, f: Fighter): void {
  const haR = f.ragdoll.pos[BONE.HA_R];
  obj.position.copy(haR);
  _dir.copy(f.ragdoll.weaponDir).normalize();
  _edge.copy(f.ragdoll.weaponEdge);
  _edge.addScaledVector(_dir, -_edge.dot(_dir));
  if (_edge.lengthSq() < 0.001) {
    _edge.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    _edge.addScaledVector(_dir, -_edge.dot(_dir));
  }
  if (_edge.lengthSq() < 0.001) _edge.set(0, 0, 1);
  _edge.normalize();
  _right.crossVectors(_dir, _edge).normalize();
  _mat.makeBasis(_right, _dir, _edge);
  obj.quaternion.setFromRotationMatrix(_mat);
}

/**
 * Zero-allocation pre-built 3D VFX system for each warrior class's signature Ultimate:
 * - Ronin:    Moonbreaker Iajutsu (giant cyan spectral blade + crescent wave + echo cuts)
 * - Vanguard: Crimson World Cleave (6m crimson odachi + ground fissure + sky-splitter beam)
 * - Warden:   Solar Phalanx (6 orbiting golden sky-lances + grand judgment lance pillar)
 * - Breaker:  Titan Earthshaker (colossal molten war-hammer + 5 erupting basalt magma spires)
 */
export class UltimateVfxSystem {
  public group = new THREE.Group();
  private slots: [SlotVfx, SlotVfx];

  constructor() {
    this.slots = [createSlotVfx(), createSlotVfx()];
    this.group.add(this.slots[0].root, this.slots[1].root);
  }

  /** Briefly show key meshes for shader pre-warm at boot to prevent runtime lag spikes. */
  public setCompileWarmup(visible: boolean): void {
    const v = this.slots[0];
    if (visible) {
      v.roninBlade.group.visible = true;
      v.roninWave.visible = true;
      v.roninEchoes[0].visible = true;
      v.vanBlade.group.visible = true;
      v.vanFissure.visible = true;
      v.vanSkyBeam.visible = true;
      v.wardenSpears[0].group.visible = true;
      v.wardenGrandLance.group.visible = true;
      v.wardenPillar.visible = true;
      v.breakerHammer.visible = true;
      v.breakerSpires[0].visible = true;
      v.breakerCrackDisk.visible = true;
    } else {
      hideSlot(v);
    }
  }

  public update(fighters: [Fighter, Fighter], cameraPos: THREE.Vector3): void {
    for (let s = 0; s < 2; s++) {
      const f = fighters[s];
      const v = this.slots[s];
      hideSlot(v);
      if (!f.attack || f.attack.id !== 'ultimate' || f.dead) continue;

      const t = f.attackTime;
      const dur = f.attack.duration;
      const p = Math.min(1, t / dur);
      const cls: FighterClass = f.fighterClass;
      const arch = FIGHTER_PROFILES[cls].ultimateArchetype;
      const sinY = Math.sin(f.ultYaw);
      const cosY = Math.cos(f.ultYaw);

      _tint.setHex(f.attack.trailColor);
      _tintLite.copy(_tint).lerp(_white, 0.55);

      if (arch === 'iajutsu') {
        this.updateRonin(f, v, t, p, sinY, cosY, cameraPos);
      } else if (arch === 'cleave') {
        this.updateVanguard(f, v, t, p, sinY, cosY, cameraPos);
      } else if (arch === 'phalanx') {
        this.updateWarden(f, v, t, p, sinY, cosY);
      } else {
        this.updateBreaker(f, v, t, p, sinY, cosY);
      }
    }
  }

  private updateRonin(
    f: Fighter,
    v: SlotVfx,
    t: number,
    p: number,
    sinY: number,
    cosY: number,
    _cameraPos: THREE.Vector3
  ): void {
    // 1. Giant spectral blade materializes from waist sheath -> explodes to full 5.1m on draw!
    const drawFade = p < 0.38 ? ss(p / 0.32) : p < 0.86 ? 1 : 1 - ss((p - 0.86) / 0.14);
    const bladeScale = t < 0.44 ? 0.35 + ss(t / 0.44) * 0.52 : 1.05 + Math.sin(Math.min(1, (t - 0.44) * 4) * Math.PI) * 0.14;
    v.roninBlade.auraMat.color.copy(_tint);
    v.roninBlade.hiltMat.color.copy(_tintLite);
    v.roninWaveMat.color.copy(_tintLite);
    v.roninChargeMat.color.copy(_tintLite);
    for (let i = 0; i < 3; i++) {
      v.roninEchoMats[i].color.copy(i === 1 ? _white : _tint);
    }
    orientToWeapon(v.roninBlade.group, f);
    v.roninBlade.group.scale.set(bladeScale, bladeScale, bladeScale);
    v.roninBlade.coreMat.opacity = drawFade * 0.92;
    v.roninBlade.auraMat.opacity = drawFade * 0.72;
    v.roninBlade.hiltMat.opacity = drawFade * 0.88;
    v.roninBlade.group.visible = drawFade > 0.02;

    // 2. Coiling iajutsu floor ring during charge
    if (t < 0.5) {
      const c = ss(t / 0.46);
      v.roninChargeRing.visible = true;
      v.roninChargeRing.position.set(f.x, 0.12, f.z);
      v.roninChargeRing.scale.setScalar(3.2 - c * 2.1);
      v.roninChargeMat.opacity = 0.25 + c * 0.65;
    }

    // 3. Sweeping crescent moon slash wave racing forward
    if (t >= 0.46 && t <= 1.06) {
      const wt = (t - 0.46) / 0.6;
      const dist = wt * 5.2;
      v.roninWave.visible = true;
      v.roninWave.position.set(f.x + sinY * dist, 1.15 * f.scale, f.z + cosY * dist);
      v.roninWave.rotation.set(0, f.ultYaw - Math.PI * 0.5, 0.12);
      const sc = 0.7 + wt * 1.15;
      v.roninWave.scale.set(sc, 1, sc);
      v.roninWaveMat.opacity = (1 - wt) * 0.92;
    }

    // 4. Three delayed dimensional slash echo planes flashing across target zone
    if (t >= 0.62 && t <= 1.18) {
      const et = (t - 0.62) / 0.56;
      const cx = f.x + sinY * 3.8;
      const cz = f.z + cosY * 3.8;
      const flash = t >= 0.84 && t <= 0.98 ? 1.0 : 0.42;
      const angles = [0.18, -0.45, 0.82];
      const heights = [1.0, 1.42, 0.75];
      for (let i = 0; i < 3; i++) {
        const em = v.roninEchoes[i];
        em.visible = true;
        em.position.set(cx, heights[i] * f.scale, cz);
        em.rotation.set(0, f.ultYaw, angles[i]);
        const wide = t >= 0.84 ? 1.35 + (t - 0.84) * 3.0 : 0.5 + et * 1.1;
        em.scale.set(1.0 + et * 0.45, wide, 1);
        v.roninEchoMats[i].opacity = (1 - et) * 0.95 * flash;
      }
    }
  }

  private updateVanguard(
    f: Fighter,
    v: SlotVfx,
    t: number,
    p: number,
    sinY: number,
    cosY: number,
    _cameraPos: THREE.Vector3
  ): void {
    // 1. Towering 6.2m Crimson Spirit Odachi growing overhead then cleaving straight down!
    const grow = t < 0.48 ? 0.3 + ss(t / 0.44) * 0.78 : 1.08;
    const fade = p < 0.8 ? 1 : 1 - ss((p - 0.8) / 0.2);
    v.vanBlade.auraMat.color.copy(_tint);
    v.vanBlade.hiltMat.color.copy(_tintLite);
    v.vanFissureMat.color.copy(_tint);
    v.vanSkyBeamMat.color.copy(_tintLite);
    orientToWeapon(v.vanBlade.group, f);
    v.vanBlade.group.scale.set(grow, grow, grow);
    v.vanBlade.coreMat.opacity = fade * 0.92;
    v.vanBlade.auraMat.opacity = fade * 0.8;
    v.vanBlade.hiltMat.opacity = fade * 0.88;
    v.vanBlade.group.visible = fade > 0.02;

    // 2. Forward ground fissure crack erupting on slam (t >= 0.58)
    if (t >= 0.58 && t <= 1.28) {
      const ft = (t - 0.58) / 0.7;
      const stretch = ss(Math.min(1, ft * 3.4));
      v.vanFissure.visible = true;
      v.vanFissure.position.set(f.x + sinY * 0.6, 0.08, f.z + cosY * 0.6);
      v.vanFissure.rotation.set(0, f.ultYaw, 0);
      v.vanFissure.scale.set(0.65 + ft * 0.65, 1, Math.max(0.1, stretch));
      v.vanFissureMat.opacity = (1 - ft * ft) * 0.95;
    }

    // 3. Tall crimson vertical sky-splitter light ribbon on cleave impact
    if (t >= 0.58 && t <= 1.08) {
      const bt = (t - 0.58) / 0.5;
      v.vanSkyBeam.visible = true;
      v.vanSkyBeam.position.set(f.x + sinY * 3.6, 0.05, f.z + cosY * 3.6);
      v.vanSkyBeam.rotation.set(0, f.ultYaw + Math.PI * 0.5, 0);
      v.vanSkyBeam.scale.set(1.0 + (1 - bt) * 1.4, 0.5 + ss(bt * 2.2) * 0.85, 1);
      v.vanSkyBeamMat.opacity = (1 - bt) * 0.88;
    }
  }

  private updateWarden(
    f: Fighter,
    v: SlotVfx,
    t: number,
    p: number,
    sinY: number,
    cosY: number
  ): void {
    const targetX = f.ultAimX;
    const targetZ = f.ultAimZ;

    // 1. Target warning halo on ground so opponents can read & dodge
    v.wardenTargetMat.color.copy(_tint);
    v.wardenPillarMat.color.copy(_tintLite);
    v.wardenGrandLance.mat.color.copy(_tint);
    for (let i = 0; i < 6; i++) v.wardenSpears[i].mat.color.copy(_tint);
    if (t <= 1.24) {
      v.wardenTargetRing.visible = true;
      v.wardenTargetRing.position.set(targetX, 0.09, targetZ);
      const pulse = 1.0 + Math.sin(t * 22) * 0.08;
      v.wardenTargetRing.scale.setScalar((t < 0.44 ? 1.5 - ss(t / 0.44) * 0.5 : 1.05) * pulse);
      v.wardenTargetMat.opacity = p < 0.85 ? 0.78 : (1 - p) * 4.5;
    }

    // 2. Six floating golden spirit-spears fanned above Warden, launching sequentially at target!
    const launchStarts = [0.38, 0.44, 0.54, 0.6, 0.7, 0.76];
    const sideOffsets = [-2.2, 2.2, -1.5, 1.5, -0.78, 0.78];
    const heightOffsets = [3.4, 3.4, 4.3, 4.3, 4.9, 4.9];
    const perpX = cosY;
    const perpZ = -sinY;

    for (let i = 0; i < 6; i++) {
      const sp = v.wardenSpears[i];
      const appear = ss(Math.min(1, t / 0.28));
      const ls = launchStarts[i];
      const flightDur = 0.2;

      const ox = f.x + perpX * sideOffsets[i] - sinY * 1.1;
      const oy = heightOffsets[i];
      const oz = f.z + perpZ * sideOffsets[i] - cosY * 1.1;

      const tx = targetX + perpX * ((i % 2 === 0 ? -1 : 1) * 0.55);
      const ty = 0.0;
      const tz = targetZ + perpZ * ((i % 2 === 0 ? -1 : 1) * 0.55);

      if (t <= ls + flightDur + 0.3) {
        sp.group.visible = true;
        const ft = t > ls ? Math.min(1, (t - ls) / flightDur) : 0;
        const eased = ft * ft;
        sp.group.position.set(
          ox + (tx - ox) * eased,
          oy + (ty - oy) * eased,
          oz + (tz - oz) * eased
        );
        _vA.set(tx - ox, ty - oy, tz - oz).normalize();
        // Spear geometry points +Y toward tip
        sp.group.quaternion.setFromUnitVectors(_vB.set(0, 1, 0), _vA);
        const fade = t > ls + flightDur ? 1 - (t - (ls + flightDur)) / 0.3 : appear;
        sp.mat.opacity = fade * 0.85;
        sp.coreMat.opacity = fade * 0.92;
        sp.group.scale.setScalar(0.5 + appear * 0.5);
      }
    }

    // 3. Grand Judgment Lance slamming straight vertically onto target center!
    if (t >= 0.88 && t <= 1.44) {
      const gt = Math.min(1, (t - 0.88) / 0.2);
      const fade = t > 1.1 ? 1 - (t - 1.1) / 0.34 : 1;
      v.wardenGrandLance.group.visible = true;
      const dropY = (1 - gt * gt) * 9.0;
      v.wardenGrandLance.group.position.set(targetX, 7.6 + dropY, targetZ);
      // Point straight down (-Y)
      v.wardenGrandLance.group.rotation.set(Math.PI, 0, 0);
      v.wardenGrandLance.mat.opacity = fade * 0.92;
      v.wardenGrandLance.coreMat.opacity = fade;
      v.wardenGrandLance.group.scale.setScalar(1.0 + (1 - fade) * 0.15);

      if (t >= 1.04) {
        const pt = (t - 1.04) / 0.4;
        v.wardenPillar.visible = true;
        v.wardenPillar.position.set(targetX, 0.05, targetZ);
        v.wardenPillar.scale.set(0.65 + pt * 1.4, 1, 0.65 + pt * 1.4);
        v.wardenPillarMat.opacity = (1 - pt) * 0.9;
      }
    }
  }

  private updateBreaker(
    f: Fighter,
    v: SlotVfx,
    t: number,
    p: number,
    sinY: number,
    cosY: number
  ): void {
    // 1. Colossal glowing molten war-hammer enveloping Breaker's weapon
    const grow = t < 0.5 ? 0.5 + ss(t / 0.46) * 0.88 : 1.38;
    const fade = p < 0.84 ? 1 : 1 - ss((p - 0.84) / 0.16);
    v.breakerHammerMat.color.copy(_tint);
    v.breakerGlowMat.color.copy(_tintLite);
    v.breakerCrackMat.color.copy(_tint);
    v.breakerSpireMat.emissive.copy(_tint);
    orientToWeapon(v.breakerHammer, f);
    v.breakerHammer.scale.setScalar(grow);
    v.breakerHammerMat.opacity = fade * 0.78;
    v.breakerCoreMat.opacity = fade * 0.9;
    v.breakerHammer.visible = fade > 0.02;

    // 2. Molten crack shock disk on slam (t >= 0.62)
    if (t >= 0.62 && t <= 1.36) {
      const ct = (t - 0.62) / 0.74;
      v.breakerCrackDisk.visible = true;
      v.breakerCrackDisk.position.set(f.x + sinY * 2.4, 0.08, f.z + cosY * 2.4);
      v.breakerCrackDisk.scale.setScalar(0.35 + ss(Math.min(1, ct * 2.6)) * 1.25);
      v.breakerCrackMat.opacity = (1 - ct * ct) * 0.88;
    }

    // 3. Five erupting molten basalt stone spires bursting upward in a forward cone!
    const perpX = cosY;
    const perpZ = -sinY;
    const spireCfg: [number, number, number, number][] = [
      // [forwardDist, sideOffset, delay, heightScale]
      [2.5, 0.0, 0.62, 1.0],
      [3.9, -1.25, 0.7, 1.18],
      [3.9, 1.25, 0.7, 1.18],
      [5.6, -0.78, 0.8, 1.42],
      [5.6, 0.78, 0.8, 1.42],
    ];
    for (let i = 0; i < 5; i++) {
      const [fwd, side, delay, hMul] = spireCfg[i];
      if (t >= delay && t <= 1.4) {
        const st = t - delay;
        const rise = st < 0.14 ? ss(st / 0.14) : 1 - ss((st - 0.34) / 0.36);
        if (rise > 0.02) {
          const sp = v.breakerSpires[i];
          sp.visible = true;
          sp.position.set(
            f.x + sinY * fwd + perpX * side,
            -0.35 + rise * 0.35,
            f.z + cosY * fwd + perpZ * side
          );
          sp.rotation.set(0.14 * (i % 2 === 0 ? 1 : -1), f.ultYaw + i * 0.9, side * 0.08);
          sp.scale.set(0.8 + rise * 0.35, Math.max(0.05, rise * hMul), 0.8 + rise * 0.35);
        }
      }
    }
  }

  public dispose(): void {
    for (const s of this.slots) {
      s.disposables.forEach((d) => d.dispose());
    }
  }
}
