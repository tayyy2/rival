import * as THREE from 'three';
import { FIGHTER_PROFILES, FighterClass } from '../types';
import { ActiveRagdoll, BONE } from '../physics/ragdoll';
import { getWeaponSpec } from '../weapons/definitions';
import { MOVESETS } from '../animation/movesets';
import { GripState, Pair, Strike } from '../animation/poseTrack';
import { HumanRig, loadHumanModel } from './humanRig';
import { retireMaterial } from './warmUp';
import { SwingTrail } from './swingTrail';
import { lightForm } from './fighterLight';
import { WhipMesh } from './whipMesh';
import { WeaponProp, loadShieldProp, loadWeaponProp } from './weaponProps';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
/** Share of the blade, from the hilt, that leaves no streak. */
const TRAIL_FROM = 0.74;
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _fwd = new THREE.Vector3();
const _shieldUp = new THREE.Vector3();
const _shieldSide = new THREE.Vector3();
const _shieldQuat = new THREE.Quaternion();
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
  armorNormalMap?: THREE.Texture;
  skinNormalMap?: THREE.Texture;
  skinRoughMap?: THREE.Texture;
  contactShadowMap: THREE.Texture;
  fabricBumpMap?: THREE.Texture;
  fabricRoughMap?: THREE.Texture;
  fabricNormalMap?: THREE.Texture;
  leatherBumpMap?: THREE.Texture;
  leatherRoughMap?: THREE.Texture;
  eyeIrisMap?: THREE.Texture;
  woodColorMap?: THREE.Texture;
  bambooColorMap?: THREE.Texture;
  bambooBumpMap?: THREE.Texture;
  lacquerColorMap?: THREE.Texture;
}

/**
 * Helper to create a normalized [y in -0.5..+0.5] LatheGeometry anatomical contour.
 * Profile points are [radius, normalizedY] where -0.5 is bottom (a) and +0.5 is top (b).
 */
function makeContourGeo(
  profile: [number, number][],
  radialSegs = 14,
  scaleX = 1,
  scaleZ = 1
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.004, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  if (scaleX !== 1 || scaleZ !== 1) geo.scale(scaleX, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

export class StickmanVisualRig {
  public group = new THREE.Group();
  public contactShadow: THREE.Mesh;
  public ringMesh: THREE.Mesh;
  public ringMat: THREE.MeshBasicMaterial;
  public shieldMesh: THREE.Group;
  public shieldGlowMat: THREE.MeshStandardMaterial | null = null;
  public weaponGroup: THREE.Group;
  /** Second weapon of a pair, in the left hand. */
  public readonly offhandGroup = new THREE.Group();
  public weaponGlowMat: THREE.MeshStandardMaterial;
  public weaponTipWorld = new THREE.Vector3();
  public weaponBaseWorld = new THREE.Vector3();
  public telegraphRing: THREE.Mesh;
  public telegraphMat: THREE.MeshBasicMaterial;
  public readonly trailGroup = new THREE.Group();
  public scarfMesh: THREE.Mesh | null = null;

  private limbs: LimbVisual[] = [];
  private joints: THREE.Mesh[] = [];
  private footLGroup = new THREE.Group();
  private footRGroup = new THREE.Group();
  private handLGroup = new THREE.Group();
  private handRGroup = new THREE.Group();
  private headGroup = new THREE.Group();
  private tassetL: THREE.Mesh;
  private tassetR: THREE.Mesh;
  private tassetF: THREE.Mesh;
  private tassetB: THREE.Mesh;
  private bodyMaterials: THREE.MeshStandardMaterial[] = [];
  private baseEmissives: THREE.Color[] = [];
  private baseWeaponEmissive: number;
  private readonly trails: SwingTrail[];
  private readonly pair: Pair | undefined;
  private readonly reverseGrip: boolean | undefined;
  private strike: Strike = 'right';
  private weaponLength: number;
  private readonly fighterClass: FighterClass;
  private scale: number;
  private hasEnergyShield: boolean;
  private disposables: { dispose: () => void }[] = [];
  private human: HumanRig | null = null;
  private leftGripBack = 0;
  private leftGripFront = 0;
  private maxLeftGrip = 0.45;
  private readonly props: WeaponProp[] = [];
  /** Blade of a whip sword; its hilt is an ordinary prop. */
  private readonly whip: WhipMesh | null = null;
  private isDisposed = false;
  /** Set by the engine once the player can see this fighter. */
  public shown = false;
  private woodMat: THREE.MeshStandardMaterial;
  /** Resolves once the realistic model is in place (or its download failed and the built-in body is shown). */
  public readonly ready: Promise<void>;

  constructor(opts: StickmanRigOptions) {
    this.scale = opts.scale;
    this.fighterClass = opts.fighterClass;
    ({ pair: this.pair, reverseGrip: this.reverseGrip } = MOVESETS[opts.fighterClass]);
    const s = opts.scale;
    const isP1 = opts.playerSlot === 0;
    const teamColor = isP1 ? 0x2de1c2 : 0xf05d4f;

    const prof = FIGHTER_PROFILES[opts.fighterClass];
    // Grounded realistic warrior material palettes with clear P1/P2 team contrast
    const palette = (() => {
      switch (opts.fighterClass) {
        case 'ronin':
          return {
            cloth: isP1 ? 0x263840 : 0x3b2626,
            clothSec: isP1 ? 0xe5dfd3 : 0xd5c8b6,
            skin: isP1 ? 0xd9ab86 : 0xc89874,
            armor: isP1 ? 0x1e262c : 0x231d1f,
            leather: 0x3b291d,
            accent: isP1 ? 0xd2a458 : 0xc95a46,
            visor: teamColor,
            blade: 0xe3ecf4,
            scarf: isP1 ? 0x1e8a7f : 0xa83228,
            metalArmor: 0.45,
          };
        case 'warden':
          return {
            cloth: isP1 ? 0x2d4354 : 0x4b2a25,
            clothSec: isP1 ? 0xbec8d1 : 0x5c534c,
            skin: isP1 ? 0xd6a682 : 0xc4926f,
            armor: isP1 ? 0x9aa6b0 : 0x494440,
            leather: 0x3f2b1e,
            accent: isP1 ? 0xd6a756 : 0xc47e3c,
            visor: teamColor,
            blade: 0xc9d3dc,
            scarf: teamColor,
            metalArmor: 0.88,
          };
        case 'breaker':
          return {
            cloth: isP1 ? 0x2b3138 : 0x2c201e,
            clothSec: isP1 ? 0x414850 : 0x3d2a26,
            skin: isP1 ? 0xc8946e : 0xb57f5c,
            armor: isP1 ? 0x2d343a : 0x221c1a,
            leather: 0x2d1e15,
            accent: isP1 ? 0x38b6a2 : 0xd95f2b,
            visor: teamColor,
            blade: 0x58504d,
            scarf: teamColor,
            metalArmor: 0.82,
          };
        case 'vanguard':
          return {
            cloth: isP1 ? 0xeee8dd : 0x2a1e22,
            clothSec: isP1 ? 0x1f3d4d : 0x7b2226,
            skin: isP1 ? 0xdba987 : 0xc99674,
            armor: isP1 ? 0x1e2c35 : 0x2c1b1d,
            leather: 0x32221a,
            accent: isP1 ? 0x2899b5 : 0xc43832,
            visor: teamColor,
            blade: 0xdce6f0,
            scarf: isP1 ? 0x1b6d85 : 0xa6262b,
            metalArmor: 0.65,
          };
        case 'shinobi':
          return {
            cloth: isP1 ? 0x1e2133 : 0x271a29,
            clothSec: isP1 ? 0x384066 : 0x4c2440,
            skin: isP1 ? 0xd1a27f : 0xc1906d,
            armor: isP1 ? 0x161926 : 0x1c131d,
            leather: 0x221e26,
            accent: isP1 ? 0x7b6cf6 : 0xd44f7e,
            visor: teamColor,
            blade: 0x9aa4b2,
            scarf: isP1 ? 0x5b4bd6 : 0xa12d54,
            metalArmor: 0.58,
          };
        case 'valiant':
          return {
            cloth: isP1 ? 0x213a5e : 0x591e23,
            clothSec: isP1 ? 0xeae5da : 0xe0d2c2,
            skin: isP1 ? 0xdbb08d : 0xc99a78,
            armor: isP1 ? 0xbec8d4 : 0x8f8884,
            leather: 0x3e271a,
            accent: isP1 ? 0xe0b34c : 0xcf9b42,
            visor: teamColor,
            blade: 0xe6edf4,
            scarf: isP1 ? 0x26548a : 0x8f2428,
            metalArmor: 0.92,
          };
        case 'kensai':
          return {
            cloth: isP1 ? 0x1e3f35 : 0x332b20,
            clothSec: isP1 ? 0xe6e4d5 : 0xdcd2bd,
            skin: isP1 ? 0xdaad8b : 0xc99974,
            armor: isP1 ? 0x233830 : 0x2e261e,
            leather: 0x33261b,
            accent: isP1 ? 0x36c792 : 0xc49c48,
            visor: teamColor,
            blade: 0xdff0e8,
            scarf: isP1 ? 0x208c68 : 0x997028,
            metalArmor: 0.52,
          };
        case 'executioner':
          return {
            cloth: isP1 ? 0x232428 : 0x291818,
            clothSec: isP1 ? 0x453533 : 0x591c1c,
            skin: isP1 ? 0xc29270 : 0xb28060,
            armor: isP1 ? 0x35373c : 0x2c2020,
            leather: 0x241914,
            accent: isP1 ? 0x9e3232 : 0xd63636,
            visor: teamColor,
            blade: 0x80848a,
            scarf: teamColor,
            metalArmor: 0.85,
          };
        case 'monk':
          return {
            cloth: isP1 ? 0xc87d2e : 0x9c4529,
            clothSec: isP1 ? 0xf2e8d4 : 0xdfd0b6,
            skin: isP1 ? 0xd9a882 : 0xc4926c,
            armor: isP1 ? 0x5a402a : 0x4a2f22,
            leather: 0x4a2f1d,
            accent: isP1 ? 0xdca94a : 0xd47e42,
            visor: teamColor,
            blade: 0xc29954,
            scarf: isP1 ? 0x2ba895 : 0xc95f32,
            metalArmor: 0.35,
          };
        case 'asura':
        case 'reaper':
        case 'berserker':
        case 'anubis':
        case 'poseidon':
        case 'surtr':
        case 'raijin':
        case 'fujin':
        case 'gaia':
        case 'blaze':
        case 'krabi':
        case 'nakmuay':
        case 'fencer':
        case 'corsair':
        case 'gladiator':
        case 'jaguar':
        case 'impi':
        case 'crusader':
        case 'ryukyu':
        case 'rajput':
        case 'kalari':
        case 'valkyrie':
        case 'dragoon':
          return {
            cloth: isP1 ? 0x1c3148 : 0x3c1f2b,
            clothSec: isP1 ? 0x8ecae6 : 0xd48b84,
            skin: isP1 ? 0xd8aa87 : 0xc79572,
            armor: isP1 ? 0x315273 : 0x4b2c38,
            leather: 0x292123,
            accent: isP1 ? 0x4cc9f0 : 0xe07a5f,
            visor: teamColor,
            blade: 0xd0e8f5,
            scarf: isP1 ? 0x277da1 : 0xa8323e,
            metalArmor: 0.86,
          };
      }
    })();

    // Crisp, fast PBR MeshStandardMaterials with true tangent-space normal maps
    const clothMat = new THREE.MeshStandardMaterial({
      color: palette.cloth,
      roughness: 0.88,
      metalness: 0.02,
      normalMap: opts.fabricNormalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      bumpMap: opts.fabricBumpMap,
      bumpScale: 0.012,
      roughnessMap: opts.fabricRoughMap,
    });
    const clothSecMat = new THREE.MeshStandardMaterial({
      color: palette.clothSec,
      roughness: 0.84,
      metalness: 0.02,
      normalMap: opts.fabricNormalMap,
      normalScale: new THREE.Vector2(0.38, 0.38),
      bumpMap: opts.fabricBumpMap,
      bumpScale: 0.01,
      roughnessMap: opts.fabricRoughMap,
      side: THREE.DoubleSide,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: palette.skin,
      roughness: 0.56,
      metalness: 0.0,
      normalMap: opts.skinNormalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: opts.skinRoughMap,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: palette.armor,
      roughness: 0.32,
      metalness: palette.metalArmor,
      normalMap: opts.armorNormalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: opts.metalRoughMap,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: palette.leather,
      roughness: 0.62,
      metalness: 0.06,
      bumpMap: opts.leatherBumpMap,
      bumpScale: 0.018,
      roughnessMap: opts.leatherRoughMap,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.24,
      metalness: 0.88,
      normalMap: opts.armorNormalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: opts.metalRoughMap,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: opts.woodColorMap,
      roughness: 0.66,
      metalness: 0.04,
    });
    this.woodMat = woodMat;
    const hairMat = new THREE.MeshStandardMaterial({
      color: isP1 ? 0x1e1a18 : 0x151213,
      roughness: 0.72,
      metalness: 0.05,
    });

    this.baseWeaponEmissive = teamColor;
    this.weaponGlowMat = new THREE.MeshStandardMaterial({
      color: palette.blade,
      metalness: 0.96,
      roughness: 0.16,
      normalMap: opts.armorNormalMap,
      normalScale: new THREE.Vector2(0.26, 0.26),
      emissive: teamColor,
      emissiveIntensity: 0.05,
      roughnessMap: opts.metalRoughMap,
    });

    this.bodyMaterials = [clothMat, clothSecMat, skinMat, armorMat, leatherMat, accentMat];
    this.bodyMaterials.forEach((m) => this.baseEmissives.push(m.emissive.clone()));
    this.disposables.push(
      clothMat,
      clothSecMat,
      skinMat,
      armorMat,
      leatherMat,
      accentMat,
      woodMat,
      hairMat,
      this.weaponGlowMat
    );

    const thScale = prof.isHeavyBody ? 1.28 : prof.isArmored ? 1.08 : opts.fighterClass === 'shinobi' ? 0.94 : 1.0;

    // Sculpted anatomical muscle limb builder (LatheGeometry contour)
    const makeAnatLimb = (
      profile: [number, number][],
      mat: THREE.Material,
      scaleX = 1.0,
      scaleZ = 1.0,
      wrapSpec?: { mat: THREE.Material; y0: number; y1: number; rTop: number; rBot: number }
    ) => {
      const g = new THREE.Group();
      const geo = makeContourGeo(profile, 14, scaleX * s * thScale, scaleZ * s * thScale);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      this.disposables.push(geo);

      if (wrapSpec) {
        const h = wrapSpec.y1 - wrapSpec.y0;
        const wGeo = new THREE.CylinderGeometry(
          wrapSpec.rTop * s * thScale,
          wrapSpec.rBot * s * thScale,
          h,
          12
        );
        if (scaleX !== 1 || scaleZ !== 1) wGeo.scale(scaleX, 1, scaleZ);
        const wm = new THREE.Mesh(wGeo, wrapSpec.mat);
        wm.position.y = (wrapSpec.y0 + wrapSpec.y1) * 0.5;
        wm.castShadow = true;
        g.add(wm);
        this.disposables.push(wGeo);

        const trimGeo = new THREE.TorusGeometry(wrapSpec.rTop * s * thScale * 1.03, 0.011 * s, 6, 14);
        trimGeo.rotateX(Math.PI / 2);
        const tTop = new THREE.Mesh(trimGeo, accentMat);
        tTop.position.y = wrapSpec.y1;
        g.add(tTop);
        this.disposables.push(trimGeo);
      }

      this.group.add(g);
      return g;
    };

    // --- 1. SCULPTED HUMAN TORSO + ARMOR CUIRASS + KIMONO LAPEL + OBI + TASSETS ---
    const torsoGroup = new THREE.Group();
    const torsoGeo = makeContourGeo(
      [
        [0.125, -0.5],  // hip base
        [0.132, -0.34], // waist bottom
        [0.106, -0.14], // athletic waist taper
        [0.118, 0.06],  // lower ribs
        [0.148, 0.28],  // broad chest / lats
        [0.158, 0.42],  // upper chest
        [0.11, 0.5],    // trapezius base
      ],
      16,
      1.18 * s * thScale,
      0.86 * s * thScale
    );
    const torsoCore = new THREE.Mesh(torsoGeo, clothMat);
    torsoCore.castShadow = true;
    torsoCore.receiveShadow = true;
    torsoGroup.add(torsoCore);

    // Sculpted layered chest armor / padded samurai do-cuirass or crossed kimono lapels
    if (prof.isArmored) {
      const cuirassGeo = makeContourGeo(
        [
          [0.126, -0.16],
          [0.146, 0.06],
          [0.174, 0.28],
          [0.18, 0.44],
          [0.122, 0.5],
        ],
        16,
        1.16 * s * thScale,
        0.92 * s * thScale
      );
      const cuirass = new THREE.Mesh(cuirassGeo, armorMat);
      cuirass.castShadow = true;
      torsoGroup.add(cuirass);
      this.disposables.push(cuirassGeo);

      // Sculpted pectoral & sternum ridge trim + throat nodowa collar + rear shoulder bow
      const ridgeCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.12, 0.14 * s * thScale),
        new THREE.Vector3(0, 0.16, 0.168 * s * thScale),
        new THREE.Vector3(0, 0.42, 0.155 * s * thScale),
      ]);
      const ridgeGeo = new THREE.TubeGeometry(ridgeCurve, 8, 0.022 * s, 6, false);
      const ridge = new THREE.Mesh(ridgeGeo, accentMat);
      // Chest armor horizontal lames/rivet trim
      const chestBandGeo = new THREE.TorusGeometry(0.164 * s * thScale, 0.011 * s, 6, 20, Math.PI * 1.15);
      chestBandGeo.rotateX(Math.PI / 2);
      chestBandGeo.rotateZ(-0.08);
      chestBandGeo.scale(1.16, 1, 0.92);
      const cb1 = new THREE.Mesh(chestBandGeo, accentMat);
      cb1.position.set(0, 0.28, 0.01);
      cb1.rotation.y = Math.PI * 0.45;
      const cb2 = new THREE.Mesh(chestBandGeo, accentMat);
      cb2.position.set(0, 0.08, 0.008);
      cb2.rotation.y = Math.PI * 0.45;
      cb2.scale.setScalar(0.92);
      // Sculpted throat gorget collar
      const gorgetGeo = new THREE.TorusGeometry(0.105 * s * thScale, 0.024 * s, 8, 18);
      gorgetGeo.rotateX(Math.PI / 2);
      const gorget = new THREE.Mesh(gorgetGeo, armorMat);
      gorget.position.set(0, 0.47, 0.01);
      // Rear braided agemaki bow ornament
      const bowGeo = new THREE.TorusGeometry(0.056 * s, 0.014 * s, 6, 14);
      const bowL = new THREE.Mesh(bowGeo, accentMat);
      bowL.position.set(-0.045 * s, 0.26, -0.155 * s * thScale);
      bowL.rotation.set(0.15, 0.35, 0);
      const bowR = new THREE.Mesh(bowGeo, accentMat);
      bowR.position.set(0.045 * s, 0.26, -0.155 * s * thScale);
      bowR.rotation.set(0.15, -0.35, 0);
      torsoGroup.add(ridge, cb1, cb2, gorget, bowL, bowR);
      this.disposables.push(ridgeGeo, chestBandGeo, gorgetGeo, bowGeo);
    } else {
      // Contoured kimono collar V-lapel + braided leather chest harness + cloth neck cowl
      const lapLCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.11 * s * thScale, 0.46, 0.05 * s * thScale),
        new THREE.Vector3(-0.08 * s * thScale, 0.22, 0.128 * s * thScale),
        new THREE.Vector3(0.06 * s * thScale, -0.16, 0.122 * s * thScale),
      ]);
      const lapRCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.11 * s * thScale, 0.46, 0.05 * s * thScale),
        new THREE.Vector3(0.08 * s * thScale, 0.22, 0.132 * s * thScale),
        new THREE.Vector3(-0.06 * s * thScale, -0.16, 0.12 * s * thScale),
      ]);
      const lLGeo = new THREE.TubeGeometry(lapLCurve, 8, 0.036 * s * thScale, 6, false);
      const lRGeo = new THREE.TubeGeometry(lapRCurve, 8, 0.036 * s * thScale, 6, false);
      const cowlGeo = new THREE.TorusGeometry(0.098 * s * thScale, 0.026 * s, 8, 18);
      cowlGeo.rotateX(Math.PI / 2);
      const cowl = new THREE.Mesh(cowlGeo, clothSecMat);
      cowl.position.set(0, 0.47, 0.006);
      torsoGroup.add(new THREE.Mesh(lLGeo, clothSecMat), new THREE.Mesh(lRGeo, clothSecMat), cowl);

      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.13 * s * thScale, 0.45, -0.02 * s),
        new THREE.Vector3(0, 0.16, 0.138 * s * thScale),
        new THREE.Vector3(0.12 * s * thScale, -0.28, 0.04 * s),
      ]);
      const strapGeo = new THREE.TubeGeometry(strapCurve, 10, 0.022 * s, 6, false);
      torsoGroup.add(new THREE.Mesh(strapGeo, leatherMat));
      this.disposables.push(lLGeo, lRGeo, cowlGeo, strapGeo);

      // Curved lacquered rear Saya scabbard only on sword-wielding unarmored classes
      if (
        opts.fighterClass === 'ronin' ||
        opts.fighterClass === 'vanguard' ||
        opts.fighterClass === 'shinobi'
      ) {
        const sayaCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.24 * s, -0.26, -0.14 * s * thScale),
          new THREE.Vector3(0.04 * s, 0.12, -0.175 * s * thScale),
          new THREE.Vector3(0.32 * s, 0.56, -0.13 * s * thScale),
        ]);
        const sayaGeo = new THREE.TubeGeometry(sayaCurve, 12, 0.024 * s, 8, false);
        const sayaMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: opts.lacquerColorMap,
          roughness: 0.34,
          metalness: 0.14,
        });
        const saya = new THREE.Mesh(sayaGeo, sayaMat);
        saya.castShadow = true;
        const capSGeo = new THREE.SphereGeometry(0.027 * s, 8, 6);
        const capS = new THREE.Mesh(capSGeo, accentMat);
        capS.position.set(-0.24 * s, -0.26, -0.14 * s * thScale);
        torsoGroup.add(saya, capS);
        this.disposables.push(sayaGeo, sayaMat, capSGeo);
      }
    }

    // Thick woven Obi waist belt + braided rope knot + sculpted bronze medallion
    const beltGeo = new THREE.CylinderGeometry(
      0.134 * s * thScale,
      0.145 * s * thScale,
      0.16,
      18
    );
    beltGeo.scale(1.16, 1, 0.9);
    const belt = new THREE.Mesh(beltGeo, leatherMat);
    belt.position.y = -0.34;
    belt.castShadow = true;
    torsoGroup.add(belt);

    const obiCordGeo = new THREE.TorusGeometry(0.142 * s * thScale, 0.017 * s, 6, 20);
    obiCordGeo.rotateX(Math.PI / 2);
    obiCordGeo.scale(1.16, 1, 0.9);
    const obiCord = new THREE.Mesh(obiCordGeo, accentMat);
    obiCord.position.y = -0.32;
    torsoGroup.add(obiCord);

    const buckleGeo = new THREE.CylinderGeometry(0.056 * s * thScale, 0.052 * s * thScale, 0.032 * s, 12);
    buckleGeo.rotateX(Math.PI / 2);
    const buckle = new THREE.Mesh(buckleGeo, accentMat);
    buckle.position.set(0, -0.34, 0.132 * s * thScale);
    torsoGroup.add(buckle);
    this.disposables.push(obiCordGeo);

    // 4 curved overlapping kusazuri waist armor flaps / contoured hakama skirts
    const flapArcGeo = new THREE.CylinderGeometry(
      0.165 * s * thScale,
      0.225 * s * thScale,
      0.42 * s,
      8,
      1,
      true,
      -0.46,
      0.92
    );
    flapArcGeo.translate(0, -0.21 * s, 0);
    const flapMat = prof.isArmored ? armorMat.clone() : clothSecMat;
    if (flapMat !== clothSecMat) {
      flapMat.side = THREE.DoubleSide;
      this.disposables.push(flapMat);
    }
    this.tassetF = new THREE.Mesh(flapArcGeo, flapMat);
    this.tassetF.position.set(0, -0.35, 0.02 * s);
    this.tassetF.rotation.order = 'YXZ';
    this.tassetF.rotation.x = -0.14;
    this.tassetF.castShadow = true;
    this.tassetB = new THREE.Mesh(flapArcGeo, flapMat);
    this.tassetB.position.set(0, -0.35, -0.02 * s);
    this.tassetB.rotation.order = 'YXZ';
    this.tassetB.rotation.y = Math.PI;
    this.tassetB.rotation.x = -0.14;
    this.tassetB.castShadow = true;
    this.tassetL = new THREE.Mesh(flapArcGeo, flapMat);
    this.tassetL.position.set(-0.03 * s, -0.35, 0);
    this.tassetL.rotation.order = 'YXZ';
    this.tassetL.rotation.y = -Math.PI / 2;
    this.tassetL.rotation.x = -0.16;
    this.tassetL.castShadow = true;
    this.tassetR = new THREE.Mesh(flapArcGeo, flapMat);
    this.tassetR.position.set(0.03 * s, -0.35, 0);
    this.tassetR.rotation.order = 'YXZ';
    this.tassetR.rotation.y = Math.PI / 2;
    this.tassetR.rotation.x = -0.16;
    this.tassetR.castShadow = true;
    // Tiered accent hem trim on each curved kusazuri flap / hakama skirt
    const flapTrimGeo = new THREE.CylinderGeometry(
      0.214 * s * thScale,
      0.228 * s * thScale,
      0.042 * s,
      8,
      1,
      true,
      -0.46,
      0.92
    );
    flapTrimGeo.translate(0, -0.39 * s, 0);
    const flapTrimMat = accentMat.clone();
    flapTrimMat.side = THREE.DoubleSide;
    [this.tassetF, this.tassetB, this.tassetL, this.tassetR].forEach((fl) => {
      fl.add(new THREE.Mesh(flapTrimGeo, flapTrimMat));
    });
    torsoGroup.add(this.tassetL, this.tassetR, this.tassetF, this.tassetB);

    this.group.add(torsoGroup);
    this.disposables.push(torsoGeo, beltGeo, buckleGeo, flapArcGeo, flapTrimGeo, flapTrimMat);

    // --- 2. ANATOMICAL MUSCULAR LIMBS ---
    const neckLimb = makeAnatLimb(
      [
        [0.068, -0.5],
        [0.056, 0.0],
        [0.058, 0.5],
      ],
      skinMat
    );
    const clavicleProfile: [number, number][] = [
      [0.072, -0.5],
      [0.088, 0.0],
      [0.074, 0.5],
    ];
    // Sculpted upper arm: rounded deltoid + bicep belly tapering to elbow
    const upperArmProfile: [number, number][] = [
      [0.072, -0.5], // shoulder end (a=SH)
      [0.082, -0.28],
      [0.074, 0.0],
      [0.068, 0.24],
      [0.052, 0.5],  // elbow end (b=EL)
    ];
    // Sculpted forearm: muscular near elbow, tapering to wrist, wrapped in leather/metal bracer
    const forearmProfile: [number, number][] = [
      [0.056, -0.5], // elbow
      [0.062, -0.22],
      [0.052, 0.08],
      [0.04, 0.44],
      [0.036, 0.5],  // wrist
    ];
    // Sculpted thigh (loose hakama trousers feel for Ronin/Vanguard, fitted armor plates for Warden/Breaker)
    const isBaggy = !prof.isArmored;
    const thighProfile: [number, number][] = isBaggy
      ? [
          [0.105, -0.5],
          [0.125, -0.2],
          [0.118, 0.16],
          [0.088, 0.42],
          [0.072, 0.5],
        ]
      : [
          [0.095, -0.5],
          [0.098, -0.18],
          [0.084, 0.16],
          [0.068, 0.5],
        ];
    // Sculpted calf + shin greave wrap
    const calfProfile: [number, number][] = [
      [0.068, -0.5], // knee
      [0.078, -0.2], // gastrocnemius bulge
      [0.066, 0.08],
      [0.05, 0.36],
      [0.044, 0.5],  // ankle
    ];

    const forearmMat = isBaggy ? skinMat : armorMat;
    const armWrap = { mat: prof.isArmored ? armorMat : leatherMat, y0: -0.02, y1: 0.42, rTop: 0.054, rBot: 0.062 };
    const shinWrap = { mat: prof.isArmored ? armorMat : leatherMat, y0: -0.22, y1: 0.42, rTop: 0.064, rBot: 0.072 };

    this.limbs.push(
      { a: BONE.PELVIS, b: BONE.CHEST, mesh: torsoGroup },
      { a: BONE.CHEST, b: BONE.NECK, mesh: neckLimb },
      { a: BONE.CHEST, b: BONE.SH_L, mesh: makeAnatLimb(clavicleProfile, clothMat, 1.0, 0.85) },
      { a: BONE.SH_L, b: BONE.EL_L, mesh: makeAnatLimb(upperArmProfile, clothMat, 1.0, 1.0) },
      { a: BONE.EL_L, b: BONE.HA_L, mesh: makeAnatLimb(forearmProfile, forearmMat, 1.0, 0.96, armWrap) },
      { a: BONE.CHEST, b: BONE.SH_R, mesh: makeAnatLimb(clavicleProfile, clothMat, 1.0, 0.85) },
      { a: BONE.SH_R, b: BONE.EL_R, mesh: makeAnatLimb(upperArmProfile, clothMat, 1.0, 1.0) },
      { a: BONE.EL_R, b: BONE.HA_R, mesh: makeAnatLimb(forearmProfile, forearmMat, 1.0, 0.96, armWrap) },
      { a: BONE.PELVIS, b: BONE.KN_L, mesh: makeAnatLimb(thighProfile, clothMat, 1.02, 1.06) },
      { a: BONE.KN_L, b: BONE.FT_L, mesh: makeAnatLimb(calfProfile, clothMat, 1.0, 1.04, shinWrap) },
      { a: BONE.PELVIS, b: BONE.KN_R, mesh: makeAnatLimb(thighProfile, clothMat, 1.02, 1.06) },
      { a: BONE.KN_R, b: BONE.FT_R, mesh: makeAnatLimb(calfProfile, clothMat, 1.0, 1.04, shinWrap) }
    );

    // Sculpted Joints & Layered Shoulder Pauldrons (Sode)
    const jointGeo = new THREE.SphereGeometry(1, 14, 10);
    this.disposables.push(jointGeo);
    const hasPauldron = true;
    const jointSizes: [number, number, THREE.Material][] = [
      [BONE.PELVIS, 0.105, clothMat],
      [BONE.CHEST, 0.108, clothMat],
      [BONE.SH_L, hasPauldron ? 0.105 : 0.082, armorMat],
      [BONE.EL_L, 0.056, leatherMat],
      [BONE.SH_R, hasPauldron ? 0.105 : 0.082, armorMat],
      [BONE.EL_R, 0.056, leatherMat],
      [BONE.KN_L, 0.072, leatherMat],
      [BONE.KN_R, 0.072, leatherMat],
    ];
    jointSizes.forEach(([nodeIdx, r, mat]) => {
      const m = new THREE.Mesh(jointGeo, mat);
      m.scale.setScalar(r * s * thScale);
      m.userData.nodeIdx = nodeIdx;
      m.castShadow = true;
      this.group.add(m);
      this.joints.push(m);
    });

    // Curved Layered Shoulder Pauldrons (Sode) & Sculpted Knee Guards
    const sodeGeo = new THREE.SphereGeometry(0.135 * s * thScale, 12, 8, 0, Math.PI * 1.15, 0, Math.PI * 0.56);
    const pauldronMat = prof.isArmored ? armorMat : accentMat;
    this.joints.forEach((jm) => {
      const ni = jm.userData.nodeIdx as number;
      if (ni === BONE.SH_L || ni === BONE.SH_R) {
        const sign = ni === BONE.SH_L ? -1 : 1;
        const pCap = new THREE.Mesh(sodeGeo, pauldronMat);
        pCap.scale.setScalar(1 / (0.105 * s * thScale));
        pCap.position.set(sign * 0.18, 0.25, 0);
        pCap.rotation.set(0, sign < 0 ? Math.PI : 0, sign * -0.58);
        jm.add(pCap);
        const rimCap = new THREE.Mesh(sodeGeo, armorMat);
        rimCap.scale.setScalar(0.95 / (0.105 * s * thScale));
        rimCap.position.set(sign * 0.34, -0.12, 0);
        rimCap.rotation.set(0, sign < 0 ? Math.PI : 0, sign * -0.82);
        jm.add(rimCap);
      } else if (ni === BONE.KN_L || ni === BONE.KN_R) {
        const kCapGeo = new THREE.SphereGeometry(0.068 * s, 10, 8, 0, Math.PI, 0, Math.PI * 0.8);
        const kCap = new THREE.Mesh(kCapGeo, armorMat);
        kCap.scale.setScalar(1 / (0.072 * s * thScale));
        kCap.rotation.y = -Math.PI * 0.5;
        kCap.position.set(0, 0, 0.42);
        jm.add(kCap);
        this.disposables.push(kCapGeo);
      }
    });
    this.disposables.push(sodeGeo);

    // --- 3. SCULPTED ARTICULATED 5-DIGIT HANDS & DETAILED ARMORED BOOTS ---
    const fingerGeo = new THREE.CapsuleGeometry(0.0082 * s, 0.032 * s, 3, 5);
    const thumbGeo = new THREE.CapsuleGeometry(0.011 * s, 0.028 * s, 4, 6);
    const handPalmGeo = new THREE.SphereGeometry(0.042 * s, 10, 8);
    handPalmGeo.scale(0.95, 1.12, 0.68);
    const handCuffGeo = new THREE.CylinderGeometry(0.045 * s, 0.05 * s, 0.068 * s, 10);
    handCuffGeo.translate(0, -0.028 * s, 0);
    const handStrapGeo = new THREE.TorusGeometry(0.047 * s, 0.006 * s, 5, 12);
    handStrapGeo.rotateX(Math.PI / 2);
    const handKnuckGeo = new THREE.CylinderGeometry(0.038 * s, 0.038 * s, 0.022 * s, 8);
    handKnuckGeo.rotateZ(Math.PI / 2);
    handKnuckGeo.translate(0, 0.034 * s, 0.016 * s);

    const makeHand = (isRight: boolean) => {
      const hg = new THREE.Group();
      const palm = new THREE.Mesh(handPalmGeo, prof.isArmored ? leatherMat : skinMat);
      const cuff = new THREE.Mesh(handCuffGeo, prof.isArmored ? armorMat : leatherMat);
      const strap = new THREE.Mesh(handStrapGeo, accentMat);
      strap.position.y = -0.012 * s;
      const knuck = new THREE.Mesh(handKnuckGeo, armorMat);
      const thumb = new THREE.Mesh(thumbGeo, prof.isArmored ? leatherMat : skinMat);
      const sign = isRight ? -1 : 1;
      thumb.position.set(sign * 0.038 * s, 0.01 * s, 0.022 * s);
      thumb.rotation.set(0.32, 0, sign * -0.45);
      hg.add(palm, cuff, strap, knuck, thumb);
      // 4 sculpted curled gripping fingers around weapon hilt
      const fOffsets = [-0.026, -0.009, 0.009, 0.026];
      const fLens = [0.92, 1.08, 1.02, 0.84];
      for (let i = 0; i < 4; i++) {
        const fg = new THREE.Mesh(fingerGeo, prof.isArmored ? leatherMat : skinMat);
        fg.position.set(fOffsets[i] * s, 0.048 * s, 0.019 * s);
        fg.scale.set(1, fLens[i], 1);
        fg.rotation.x = 0.88;
        hg.add(fg);
      }
      this.group.add(hg);
      return hg;
    };
    this.handLGroup = makeHand(false);
    this.handRGroup = makeHand(true);
    this.disposables.push(fingerGeo, thumbGeo, handPalmGeo, handCuffGeo, handStrapGeo, handKnuckGeo);

    const makeBoot = () => {
      const fg = new THREE.Group();
      const soleShape = new THREE.Shape();
      soleShape.moveTo(-0.048 * s, -0.065 * s);
      soleShape.quadraticCurveTo(-0.058 * s, 0.04 * s, -0.044 * s, 0.145 * s);
      soleShape.quadraticCurveTo(0, 0.198 * s, 0.044 * s, 0.145 * s);
      soleShape.quadraticCurveTo(0.058 * s, 0.04 * s, 0.048 * s, -0.065 * s);
      soleShape.quadraticCurveTo(0, -0.088 * s, -0.048 * s, -0.065 * s);
      const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
        depth: 0.028 * s,
        bevelEnabled: true,
        bevelThickness: 0.006 * s,
        bevelSize: 0.005 * s,
        bevelSegments: 2,
      });
      soleGeo.rotateX(Math.PI / 2);
      soleGeo.translate(0, -0.052 * s, 0.01 * s);
      const sole = new THREE.Mesh(soleGeo, leatherMat);
      sole.castShadow = true;

      const upperGeo = new THREE.SphereGeometry(0.058 * s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
      upperGeo.scale(0.88, 1.05, 1.98);
      upperGeo.translate(0, -0.052 * s, 0.052 * s);
      const upper = new THREE.Mesh(upperGeo, prof.isArmored ? armorMat : leatherMat);
      upper.castShadow = true;

      const toeCapGeo = new THREE.SphereGeometry(0.042 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
      toeCapGeo.scale(1.06, 0.78, 1.28);
      const toeCap = new THREE.Mesh(toeCapGeo, armorMat);
      toeCap.position.set(0, -0.048 * s, 0.125 * s);

      const ankleGeo = new THREE.CylinderGeometry(0.053 * s, 0.059 * s, 0.105 * s, 12);
      ankleGeo.translate(0, 0.014 * s, -0.01 * s);
      const ankle = new THREE.Mesh(ankleGeo, leatherMat);

      const bootStrapGeo = new THREE.TorusGeometry(0.057 * s, 0.007 * s, 5, 12);
      bootStrapGeo.rotateX(Math.PI / 2);
      const bs = new THREE.Mesh(bootStrapGeo, accentMat);
      bs.position.set(0, 0.025 * s, -0.008 * s);
      fg.add(sole, upper, toeCap, ankle, bs);
      this.group.add(fg);
      this.disposables.push(soleGeo, upperGeo, toeCapGeo, ankleGeo, bootStrapGeo);
      return fg;
    };
    this.footLGroup = makeBoot();
    this.footRGroup = makeBoot();

    // --- 4. LIFELIKE HUMAN HEAD + PAINTED EYES/EYELIDS + EARS + MEMPO + HEADGEAR ---
    const skullGeo = makeContourGeo(
      [
        [0.052, -0.142], // chin taper
        [0.088, -0.095], // sculpted jawline
        [0.112, -0.02],  // cheekbones
        [0.118, 0.045],  // temples
        [0.112, 0.112],  // forehead
        [0.078, 0.155],
        [0.012, 0.172],
      ],
      22,
      0.98 * s,
      1.08 * s
    );
    const skull = new THREE.Mesh(skullGeo, skinMat);
    skull.castShadow = true;
    this.headGroup.add(skull);

    // Sculpted human ear shells (visible beneath hats/headbands)
    const earGeo = new THREE.SphereGeometry(0.028 * s, 8, 6);
    earGeo.scale(0.45, 1.15, 0.78);
    const earL = new THREE.Mesh(earGeo, skinMat);
    earL.position.set(-0.112 * s, 0.008 * s, -0.008 * s);
    earL.rotation.y = 0.25;
    const earR = new THREE.Mesh(earGeo, skinMat);
    earR.position.set(0.112 * s, 0.008 * s, -0.008 * s);
    earR.rotation.y = -0.25;
    this.headGroup.add(earL, earR);

    // Lower face mask (iron mempo for armored warriors, cloth shinobi/ronin half-mask otherwise)
    const maskMat = prof.isArmored ? armorMat : clothMat;
    const maskGeo = new THREE.CylinderGeometry(0.116 * s, 0.088 * s, 0.112 * s, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
    maskGeo.scale(1.0, 1, 1.1);
    const mask = new THREE.Mesh(maskGeo, maskMat);
    mask.position.set(0, -0.052 * s, 0.015 * s);
    const maskTrimGeo = new THREE.TorusGeometry(0.116 * s, 0.007 * s, 5, 16, Math.PI * 0.88);
    maskTrimGeo.rotateX(Math.PI / 2);
    maskTrimGeo.rotateZ(-Math.PI * 0.06);
    const maskTrim = new THREE.Mesh(maskTrimGeo, accentMat);
    maskTrim.position.set(0, 0.002 * s, 0.016 * s);
    maskTrim.scale.set(1, 1.09, 1);
    this.headGroup.add(mask, maskTrim);

    // Sculpted nasal bridge + rounded nose tip
    const noseBridgeGeo = new THREE.CapsuleGeometry(0.012 * s, 0.036 * s, 4, 6);
    const noseBridge = new THREE.Mesh(noseBridgeGeo, skinMat);
    noseBridge.position.set(0, 0.018 * s, 0.125 * s);
    noseBridge.rotation.x = -0.34;
    const noseTipGeo = new THREE.SphereGeometry(0.016 * s, 8, 6);
    noseTipGeo.scale(1.1, 0.8, 0.95);
    const noseTip = new THREE.Mesh(noseTipGeo, skinMat);
    noseTip.position.set(0, -0.004 * s, 0.136 * s);
    this.headGroup.add(noseBridge, noseTip);

    // Focused eyebrows angled slightly inward for determined martial gaze
    const browGeo = new THREE.CapsuleGeometry(0.0068 * s, 0.038 * s, 3, 6);
    browGeo.rotateZ(Math.PI / 2);
    const browL = new THREE.Mesh(browGeo, hairMat);
    browL.position.set(-0.044 * s, 0.046 * s, 0.124 * s);
    browL.rotation.set(0, 0.22, -0.18);
    const browR = new THREE.Mesh(browGeo, hairMat);
    browR.position.set(0.044 * s, 0.046 * s, 0.124 * s);
    browR.rotation.set(0, -0.22, 0.18);
    this.headGroup.add(browL, browR);

    // Realistic high-detail painted eyes (iris fibers, dark limbal ring, crisp pupil, sky catchlight — zero neon!)
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: opts.eyeIrisMap,
      roughness: 0.12,
      metalness: 0.02,
    });
    const eyeSocketGeo = new THREE.PlaneGeometry(0.046 * s, 0.026 * s);
    const lidGeo = new THREE.CapsuleGeometry(0.0048 * s, 0.034 * s, 3, 5);
    lidGeo.rotateZ(Math.PI / 2);

    const makeEye = (side: -1 | 1) => {
      const eg = new THREE.Group();
      eg.position.set(side * 0.042 * s, 0.024 * s, 0.122 * s);
      eg.rotation.y = side * 0.26;
      const orb = new THREE.Mesh(eyeSocketGeo, eyeMat);
      const uLid = new THREE.Mesh(lidGeo, skinMat);
      uLid.position.set(0, 0.01 * s, 0.004 * s);
      uLid.rotation.z = side * 0.1;
      const lLid = new THREE.Mesh(lidGeo, skinMat);
      lLid.position.set(0, -0.01 * s, 0.002 * s);
      lLid.scale.set(0.92, 0.72, 0.8);
      eg.add(orb, uLid, lLid);
      return eg;
    };
    this.headGroup.add(makeEye(-1), makeEye(1));

    // Sculpted hair cap + tied samurai nape band
    const hairGeo = new THREE.SphereGeometry(0.124 * s, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    hairGeo.scale(1.0, 1.05, 1.09);
    const hairCap = new THREE.Mesh(hairGeo, hairMat);
    hairCap.position.set(0, 0.032 * s, -0.008 * s);
    this.headGroup.add(hairCap);

    const bandGeo = new THREE.TorusGeometry(0.121 * s, 0.014 * s, 8, 22);
    bandGeo.rotateX(Math.PI / 2);
    const band = new THREE.Mesh(bandGeo, accentMat);
    band.position.set(0, 0.068 * s, 0.004 * s);
    this.headGroup.add(band);
    this.disposables.push(
      skullGeo,
      earGeo,
      maskGeo,
      maskTrimGeo,
      noseBridgeGeo,
      noseTipGeo,
      browGeo,
      eyeMat,
      eyeSocketGeo,
      lidGeo,
      hairGeo,
      bandGeo
    );

    // Class-distinct iconic realistic headgear
    if (opts.fighterClass === 'ronin') {
      // Woven bamboo conical Kasa hat with radial weave texture & bound brim!
      const kasaGeo = makeContourGeo(
        [
          [0.36, 0.0],
          [0.25, 0.06],
          [0.145, 0.115],
          [0.052, 0.16],
          [0.012, 0.18],
        ],
        28,
        s,
        s
      );
      const kasaMat = new THREE.MeshStandardMaterial({
        color: isP1 ? 0xd2ba86 : 0x625245,
        map: opts.bambooColorMap,
        bumpMap: opts.bambooBumpMap,
        bumpScale: 0.022,
        roughness: 0.86,
        metalness: 0.03,
        side: THREE.DoubleSide,
      });
      const kasa = new THREE.Mesh(kasaGeo, kasaMat);
      kasa.position.y = 0.078 * s;
      kasa.castShadow = true;
      const brimGeo = new THREE.TorusGeometry(0.355 * s, 0.01 * s, 6, 28);
      brimGeo.rotateX(Math.PI / 2);
      const brim = new THREE.Mesh(brimGeo, leatherMat);
      brim.position.y = 0.078 * s;
      const finialGeo = new THREE.SphereGeometry(0.026 * s, 8, 8);
      const finial = new THREE.Mesh(finialGeo, accentMat);
      finial.position.y = 0.258 * s;
      this.headGroup.add(kasa, brim, finial);
      this.disposables.push(kasaGeo, kasaMat, brimGeo, finialGeo);
    } else if (opts.fighterClass === 'vanguard') {
      // Armored Kabuto dome + 3-tier flared Shikoro neck guard + curved crescent maedate horns!
      const kabGeo = new THREE.SphereGeometry(0.146 * s, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
      const kab = new THREE.Mesh(kabGeo, armorMat);
      kab.position.set(0, 0.045 * s, 0);
      kab.castShadow = true;
      for (let tier = 0; tier < 3; tier++) {
        const rTop = (0.145 + tier * 0.024) * s;
        const rBot = (0.172 + tier * 0.028) * s;
        const tGeo = new THREE.CylinderGeometry(rTop, rBot, 0.046 * s, 14, 1, true, Math.PI * 0.52, Math.PI * 0.96);
        const tMesh = new THREE.Mesh(tGeo, tier === 1 ? accentMat : armorMat);
        tMesh.position.set(0, 0.036 * s - tier * 0.038 * s, -0.02 * s);
        this.headGroup.add(tMesh);
        this.disposables.push(tGeo);
      }
      // Sweeping curved crescent samurai crest (ExtrudeGeometry)
      const cShape = new THREE.Shape();
      cShape.moveTo(0, 0);
      cShape.quadraticCurveTo(0.16 * s, 0.04 * s, 0.22 * s, 0.26 * s);
      cShape.quadraticCurveTo(0.11 * s, 0.09 * s, 0, 0.042 * s);
      cShape.quadraticCurveTo(-0.11 * s, 0.09 * s, -0.22 * s, 0.26 * s);
      cShape.quadraticCurveTo(-0.16 * s, 0.04 * s, 0, 0);
      const crestGeo = new THREE.ExtrudeGeometry(cShape, { depth: 0.014 * s, bevelEnabled: true, bevelThickness: 0.004 * s, bevelSize: 0.004 * s, bevelSegments: 1 });
      const crest = new THREE.Mesh(crestGeo, accentMat);
      crest.position.set(0, 0.135 * s, 0.135 * s);
      crest.rotation.x = -0.18;
      this.headGroup.add(kab, crest);
      this.disposables.push(kabGeo, crestGeo);
    } else if (opts.fighterClass === 'breaker') {
      // Heavy forged iron war helm with curved TubeGeometry bull horns!
      const domeGeo = new THREE.SphereGeometry(0.152 * s, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
      const dome = new THREE.Mesh(domeGeo, armorMat);
      dome.position.set(0, 0.052 * s, 0);
      dome.castShadow = true;
      const browGeo = new THREE.TorusGeometry(0.146 * s, 0.022 * s, 8, 18, Math.PI);
      browGeo.rotateX(Math.PI / 2);
      const brow = new THREE.Mesh(browGeo, accentMat);
      brow.position.set(0, 0.078 * s, 0.008 * s);
      const hornCurveL = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.13 * s, 0.1 * s, 0.02 * s),
        new THREE.Vector3(-0.24 * s, 0.16 * s, 0.05 * s),
        new THREE.Vector3(-0.26 * s, 0.3 * s, 0.12 * s),
      ]);
      const hornCurveR = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.13 * s, 0.1 * s, 0.02 * s),
        new THREE.Vector3(0.24 * s, 0.16 * s, 0.05 * s),
        new THREE.Vector3(0.26 * s, 0.3 * s, 0.12 * s),
      ]);
      const hLGeo = new THREE.TubeGeometry(hornCurveL, 10, 0.022 * s, 8, false);
      const hRGeo = new THREE.TubeGeometry(hornCurveR, 10, 0.022 * s, 8, false);
      this.headGroup.add(dome, brow, new THREE.Mesh(hLGeo, accentMat), new THREE.Mesh(hRGeo, accentMat));
      this.disposables.push(domeGeo, browGeo, hLGeo, hRGeo);
    } else if (opts.fighterClass === 'warden') {
      // Bronze-crested hoplite helm with arched horsehair plume (ExtrudeGeometry!)
      const helmGeo = new THREE.SphereGeometry(0.146 * s, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.64);
      const helm = new THREE.Mesh(helmGeo, armorMat);
      helm.position.set(0, 0.04 * s, 0);
      helm.castShadow = true;
      const pShape = new THREE.Shape();
      pShape.moveTo(0.14 * s, 0.06 * s);
      pShape.quadraticCurveTo(0.1 * s, 0.25 * s, -0.02 * s, 0.27 * s);
      pShape.quadraticCurveTo(-0.24 * s, 0.25 * s, -0.28 * s, 0.02 * s);
      pShape.lineTo(-0.2 * s, 0.02 * s);
      pShape.quadraticCurveTo(-0.16 * s, 0.18 * s, 0, 0.19 * s);
      pShape.quadraticCurveTo(0.08 * s, 0.18 * s, 0.1 * s, 0.06 * s);
      pShape.closePath();
      const plumeGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.036 * s, bevelEnabled: true, bevelThickness: 0.008 * s, bevelSize: 0.006 * s, bevelSegments: 1 });
      plumeGeo.rotateY(Math.PI / 2);
      plumeGeo.translate(-0.018 * s, 0.06 * s, 0.01 * s);
      const plume = new THREE.Mesh(plumeGeo, clothSecMat);
      const crestRimGeo = new THREE.TorusGeometry(0.152 * s, 0.016 * s, 6, 18, Math.PI * 1.15);
      crestRimGeo.rotateY(Math.PI / 2);
      crestRimGeo.rotateX(-0.2);
      const crestRim = new THREE.Mesh(crestRimGeo, accentMat);
      crestRim.position.set(0, 0.06 * s, 0);
      this.headGroup.add(helm, crestRim, plume);
      this.disposables.push(helmGeo, plumeGeo, crestRimGeo);
    } else if (opts.fighterClass === 'shinobi') {
      // Hooded ninja cowl + metallic forehead plate (hachigane)
      const hoodGeo = new THREE.SphereGeometry(0.152 * s, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.72);
      const hood = new THREE.Mesh(hoodGeo, clothMat);
      hood.position.set(0, 0.032 * s, -0.012 * s);
      hood.castShadow = true;
      const tailGeo = new THREE.ConeGeometry(0.088 * s, 0.24 * s, 8);
      tailGeo.rotateX(-Math.PI * 0.65);
      const tail = new THREE.Mesh(tailGeo, clothMat);
      tail.position.set(0, 0.04 * s, -0.18 * s);
      const plateGeo = new THREE.BoxGeometry(0.15 * s, 0.044 * s, 0.022 * s);
      const plate = new THREE.Mesh(plateGeo, armorMat);
      plate.position.set(0, 0.072 * s, 0.132 * s);
      const rivetGeo = new THREE.BoxGeometry(0.162 * s, 0.012 * s, 0.024 * s);
      const rivet = new THREE.Mesh(rivetGeo, accentMat);
      rivet.position.set(0, 0.072 * s, 0.134 * s);
      this.headGroup.add(hood, tail, plate, rivet);
      this.disposables.push(hoodGeo, tailGeo, plateGeo, rivetGeo);
    } else if (opts.fighterClass === 'valiant') {
      // Knightly Greathelm with cross-visor bars & royal crown fin
      const helmGeo = new THREE.CylinderGeometry(0.145 * s, 0.152 * s, 0.26 * s, 16);
      const helm = new THREE.Mesh(helmGeo, armorMat);
      helm.position.set(0, 0.055 * s, 0.005 * s);
      helm.castShadow = true;
      const domeGeo = new THREE.SphereGeometry(0.145 * s, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
      const dome = new THREE.Mesh(domeGeo, armorMat);
      dome.position.set(0, 0.175 * s, 0.005 * s);
      const vBarGeo = new THREE.BoxGeometry(0.028 * s, 0.22 * s, 0.026 * s);
      const vBar = new THREE.Mesh(vBarGeo, accentMat);
      vBar.position.set(0, 0.055 * s, 0.148 * s);
      const hBarGeo = new THREE.BoxGeometry(0.22 * s, 0.024 * s, 0.026 * s);
      const hBar = new THREE.Mesh(hBarGeo, accentMat);
      hBar.position.set(0, 0.068 * s, 0.146 * s);
      const crownGeo = new THREE.TorusGeometry(0.146 * s, 0.015 * s, 6, 18);
      crownGeo.rotateX(Math.PI / 2);
      const crown = new THREE.Mesh(crownGeo, accentMat);
      crown.position.set(0, 0.165 * s, 0.005 * s);
      this.headGroup.add(helm, dome, vBar, hBar, crown);
      this.disposables.push(helmGeo, domeGeo, vBarGeo, hBarGeo, crownGeo);
    } else if (opts.fighterClass === 'kensai') {
      // Sculpted warrior topknot + arched twin bamboo/jade crescent headband
      const capGeo = new THREE.SphereGeometry(0.142 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
      const cap = new THREE.Mesh(capGeo, hairMat);
      cap.position.set(0, 0.048 * s, -0.006 * s);
      const knotGeo = new THREE.CylinderGeometry(0.032 * s, 0.04 * s, 0.11 * s, 10);
      const knot = new THREE.Mesh(knotGeo, hairMat);
      knot.position.set(0, 0.195 * s, -0.055 * s);
      knot.rotation.x = -0.45;
      const tieGeo = new THREE.TorusGeometry(0.04 * s, 0.012 * s, 6, 12);
      tieGeo.rotateX(Math.PI / 2 + 0.45);
      const tie = new THREE.Mesh(tieGeo, accentMat);
      tie.position.set(0, 0.165 * s, -0.04 * s);
      const cShape = new THREE.Shape();
      cShape.moveTo(0, 0);
      cShape.quadraticCurveTo(0.14 * s, 0.03 * s, 0.2 * s, 0.16 * s);
      cShape.quadraticCurveTo(0.09 * s, 0.07 * s, 0, 0.032 * s);
      cShape.quadraticCurveTo(-0.09 * s, 0.07 * s, -0.2 * s, 0.16 * s);
      cShape.quadraticCurveTo(-0.14 * s, 0.03 * s, 0, 0);
      const crestGeo = new THREE.ExtrudeGeometry(cShape, { depth: 0.012 * s, bevelEnabled: true, bevelThickness: 0.004 * s, bevelSize: 0.004 * s, bevelSegments: 1 });
      const crest = new THREE.Mesh(crestGeo, accentMat);
      crest.position.set(0, 0.092 * s, 0.132 * s);
      this.headGroup.add(cap, knot, tie, crest);
      this.disposables.push(capGeo, knotGeo, tieGeo, crestGeo);
    } else if (opts.fighterClass === 'executioner') {
      // Heavy iron executioner hood with jagged brow rim & crown spikes
      const cowlGeo = new THREE.CylinderGeometry(0.136 * s, 0.162 * s, 0.29 * s, 10);
      const cowl = new THREE.Mesh(cowlGeo, armorMat);
      cowl.position.set(0, 0.04 * s, -0.004 * s);
      cowl.castShadow = true;
      const topGeo = new THREE.ConeGeometry(0.14 * s, 0.16 * s, 10);
      const top = new THREE.Mesh(topGeo, armorMat);
      top.position.set(0, 0.255 * s, -0.02 * s);
      top.rotation.x = -0.22;
      const bandEGeo = new THREE.TorusGeometry(0.145 * s, 0.018 * s, 6, 12);
      bandEGeo.rotateX(Math.PI / 2);
      const bandE = new THREE.Mesh(bandEGeo, accentMat);
      bandE.position.set(0, 0.155 * s, -0.004 * s);
      const spkGeo = new THREE.ConeGeometry(0.02 * s, 0.09 * s, 4);
      for (let k = 0; k < 5; k++) {
        const a = ((k - 2) / 2.2) * 1.1;
        const sp = new THREE.Mesh(spkGeo, accentMat);
        sp.position.set(Math.sin(a) * 0.14 * s, 0.195 * s, Math.cos(a) * 0.14 * s);
        sp.rotation.x = -0.15;
        this.headGroup.add(sp);
      }
      this.headGroup.add(cowl, top, bandE);
      this.disposables.push(cowlGeo, topGeo, bandEGeo, spkGeo);
    } else if (opts.fighterClass === 'monk') {
      // Wide woven flat bamboo Sugegasa hat + prayer bead band
      const hatGeo = makeContourGeo(
        [
          [0.39, 0.0],
          [0.29, 0.045],
          [0.18, 0.085],
          [0.08, 0.115],
          [0.015, 0.125],
        ],
        28,
        s,
        s
      );
      const hatMat = new THREE.MeshStandardMaterial({
        color: isP1 ? 0xdec48e : 0xb58d58,
        map: opts.bambooColorMap,
        bumpMap: opts.bambooBumpMap,
        bumpScale: 0.022,
        roughness: 0.85,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      const hat = new THREE.Mesh(hatGeo, hatMat);
      hat.position.y = 0.09 * s;
      hat.castShadow = true;
      const beadGeo = new THREE.SphereGeometry(0.02 * s, 8, 6);
      for (let b = 0; b < 10; b++) {
        const a = (b / 10) * Math.PI * 2;
        const bm = new THREE.Mesh(beadGeo, accentMat);
        bm.position.set(Math.sin(a) * 0.145 * s, -0.1 * s, Math.cos(a) * 0.135 * s);
        this.headGroup.add(bm);
      }
      this.headGroup.add(hat);
      this.disposables.push(hatGeo, hatMat, beadGeo);
    } else if (opts.fighterClass === 'dragoon' || opts.fighterClass === 'valkyrie') {
      // Sleek dragon-crested helm with swept wing fins (ExtrudeGeometry)
      const helmGeo = new THREE.SphereGeometry(0.145 * s, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
      const helm = new THREE.Mesh(helmGeo, armorMat);
      helm.position.set(0, 0.045 * s, 0);
      helm.castShadow = true;
      const snoutGeo = new THREE.ConeGeometry(0.052 * s, 0.15 * s, 4);
      snoutGeo.rotateX(Math.PI * 0.44);
      const snout = new THREE.Mesh(snoutGeo, accentMat);
      snout.position.set(0, 0.14 * s, 0.15 * s);
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(0.08 * s, 0.14 * s, 0.24 * s, 0.26 * s);
      wingShape.lineTo(0.16 * s, 0.1 * s);
      wingShape.lineTo(0.2 * s, 0.16 * s);
      wingShape.lineTo(0.08 * s, 0.02 * s);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.012 * s, bevelEnabled: false });
      const wL = new THREE.Mesh(wingGeo, accentMat);
      wL.position.set(-0.125 * s, 0.08 * s, -0.02 * s);
      wL.rotation.set(-0.2, -0.65, 0.25);
      wL.scale.x = -1;
      const wR = new THREE.Mesh(wingGeo, accentMat);
      wR.position.set(0.125 * s, 0.08 * s, -0.02 * s);
      wR.rotation.set(-0.2, 0.65, -0.25);
      this.headGroup.add(helm, snout, wL, wR);
      this.disposables.push(helmGeo, snoutGeo, wingGeo);
    }
    this.group.add(this.headGroup);

    // --- 5. FORGED REALISTIC WEAPONS (origin = RIGHT HAND grip beneath guard!) ---
    this.weaponGroup = new THREE.Group();
    if (opts.fighterClass === 'breaker') {
      this.weaponLength = 1.38 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.032 * s, 0.028 * s, 1.72 * s, 10);
      // Runs from -0.44 (pommel behind left hand) up to +1.28 (hammer head)
      shaftGeo.translate(0, 0.42 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, woodMat);
      shaft.castShadow = true;
      const headGeo = new THREE.BoxGeometry(0.34 * s, 0.36 * s, 0.54 * s);
      headGeo.translate(0, 1.18 * s, 0);
      const head = new THREE.Mesh(headGeo, this.weaponGlowMat);
      head.castShadow = true;
      const bandWGeo = new THREE.BoxGeometry(0.38 * s, 0.1 * s, 0.58 * s);
      bandWGeo.translate(0, 1.18 * s, 0);
      const bandW = new THREE.Mesh(bandWGeo, accentMat);
      const spikeGeo = new THREE.ConeGeometry(0.085 * s, 0.26 * s, 4);
      spikeGeo.rotateX(Math.PI / 2);
      spikeGeo.translate(0, 1.18 * s, 0.4 * s);
      const spike = new THREE.Mesh(spikeGeo, accentMat);
      const backSpike = new THREE.Mesh(spikeGeo, accentMat);
      backSpike.rotation.y = Math.PI;
      this.weaponGroup.add(shaft, head, bandW, spike, backSpike);
      this.disposables.push(shaftGeo, headGeo, bandWGeo, spikeGeo);
    } else if (opts.fighterClass === 'warden') {
      this.weaponLength = 1.56 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.025 * s, 0.023 * s, 1.88 * s, 10);
      // Balanced counterweight behind hand (-0.54) to spearhead (+1.34)
      shaftGeo.translate(0, 0.4 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, woodMat);
      shaft.castShadow = true;
      const spearShape = new THREE.Shape();
      spearShape.moveTo(0, 0);
      spearShape.quadraticCurveTo(0.08 * s, 0.16 * s, 0, 0.48 * s);
      spearShape.quadraticCurveTo(-0.08 * s, 0.16 * s, 0, 0);
      const tipGeo = new THREE.ExtrudeGeometry(spearShape, {
        depth: 0.018 * s,
        bevelEnabled: true,
        bevelThickness: 0.008 * s,
        bevelSize: 0.008 * s,
        bevelSegments: 2,
      });
      tipGeo.center();
      tipGeo.rotateY(-Math.PI / 2);
      tipGeo.translate(0, 1.38 * s, 0);
      const tip = new THREE.Mesh(tipGeo, this.weaponGlowMat);
      tip.castShadow = true;
      const ferruleGeo = new THREE.CylinderGeometry(0.036 * s, 0.03 * s, 0.14 * s, 10);
      ferruleGeo.translate(0, 1.16 * s, 0);
      const ferrule = new THREE.Mesh(ferruleGeo, accentMat);
      const tasselGeo = new THREE.ConeGeometry(0.048 * s, 0.24 * s, 8);
      tasselGeo.rotateX(Math.PI);
      tasselGeo.translate(0, 1.0 * s, 0);
      const tassel = new THREE.Mesh(tasselGeo, clothSecMat);
      this.weaponGroup.add(shaft, tip, ferrule, tassel);
      this.disposables.push(shaftGeo, tipGeo, ferruleGeo, tasselGeo);
    } else if (opts.fighterClass === 'shinobi') {
      // Straight dark Shadow Ninjato with square tsuba & short agile blade
      const bladeLen = 1.16 * s;
      this.weaponLength = bladeLen + 0.08 * s;
      const hiltGeo = new THREE.CylinderGeometry(0.021 * s, 0.02 * s, 0.31 * s, 8);
      hiltGeo.translate(0, -0.1 * s, 0);
      const tsubaGeo = new THREE.BoxGeometry(0.11 * s, 0.018 * s, 0.11 * s);
      tsubaGeo.translate(0, 0.06 * s, 0);
      const bGeo = new THREE.BoxGeometry(0.016 * s, bladeLen, 0.056 * s);
      bGeo.translate(0, 0.068 * s + bladeLen * 0.5, 0.004 * s);
      const tipGeo = new THREE.ConeGeometry(0.032 * s, 0.12 * s, 4);
      tipGeo.scale(0.32, 1, 1);
      tipGeo.translate(0, 0.068 * s + bladeLen + 0.055 * s, 0.004 * s);
      const blade = new THREE.Mesh(bGeo, this.weaponGlowMat);
      blade.castShadow = true;
      const tip = new THREE.Mesh(tipGeo, this.weaponGlowMat);
      this.weaponGroup.add(new THREE.Mesh(hiltGeo, leatherMat), new THREE.Mesh(tsubaGeo, accentMat), blade, tip);
      this.disposables.push(hiltGeo, tsubaGeo, bGeo, tipGeo);
    } else if (opts.fighterClass === 'valiant') {
      // Broad European Steel Greatsword with wide crossguard & heavy pommel
      const bladeLen = 1.54 * s;
      this.weaponLength = bladeLen + 0.12 * s;
      const hiltGeo = new THREE.CylinderGeometry(0.025 * s, 0.022 * s, 0.42 * s, 10);
      hiltGeo.translate(0, -0.14 * s, 0);
      const pomGeo = new THREE.SphereGeometry(0.042 * s, 10, 8);
      pomGeo.translate(0, -0.35 * s, 0);
      const guardGeo = new THREE.BoxGeometry(0.05 * s, 0.044 * s, 0.42 * s);
      guardGeo.translate(0, 0.075 * s, 0);
      const gShape = new THREE.Shape();
      gShape.moveTo(-0.068 * s, 0);
      gShape.lineTo(0.068 * s, 0);
      gShape.lineTo(0.045 * s, bladeLen * 0.86);
      gShape.lineTo(0, bladeLen);
      gShape.lineTo(-0.045 * s, bladeLen * 0.86);
      gShape.closePath();
      const bGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.018 * s, bevelEnabled: true, bevelThickness: 0.006 * s, bevelSize: 0.006 * s, bevelSegments: 2 });
      bGeo.translate(0, 0.08 * s, -0.009 * s);
      bGeo.rotateY(-Math.PI / 2);
      const blade = new THREE.Mesh(bGeo, this.weaponGlowMat);
      blade.castShadow = true;
      this.weaponGroup.add(new THREE.Mesh(hiltGeo, leatherMat), new THREE.Mesh(pomGeo, accentMat), new THREE.Mesh(guardGeo, accentMat), blade);
      this.disposables.push(hiltGeo, pomGeo, guardGeo, bGeo);
    } else if (opts.fighterClass === 'kensai') {
      // Long Jade Naginata glaive with curved polearm blade & bronze ferrule
      this.weaponLength = 1.72 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.025 * s, 0.023 * s, 1.82 * s, 10);
      shaftGeo.translate(0, 0.36 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, woodMat);
      shaft.castShadow = true;
      const ferGeo = new THREE.CylinderGeometry(0.036 * s, 0.028 * s, 0.14 * s, 10);
      ferGeo.translate(0, 1.24 * s, 0);
      const nShape = new THREE.Shape();
      nShape.moveTo(-0.022 * s, 0);
      nShape.quadraticCurveTo(-0.02 * s, 0.3 * s, -0.08 * s, 0.54 * s);
      nShape.lineTo(0.018 * s, 0.44 * s);
      nShape.quadraticCurveTo(0.068 * s, 0.24 * s, 0.028 * s, 0);
      nShape.closePath();
      const bGeo = new THREE.ExtrudeGeometry(nShape, { depth: 0.014 * s, bevelEnabled: true, bevelThickness: 0.005 * s, bevelSize: 0.005 * s, bevelSegments: 2 });
      bGeo.translate(0, 1.26 * s, -0.007 * s);
      bGeo.rotateY(-Math.PI / 2);
      const blade = new THREE.Mesh(bGeo, this.weaponGlowMat);
      blade.castShadow = true;
      this.weaponGroup.add(shaft, new THREE.Mesh(ferGeo, accentMat), blade);
      this.disposables.push(shaftGeo, ferGeo, bGeo);
    } else if (opts.fighterClass === 'executioner') {
      // Brutal double-bearded Iron Great Axe with spiked finial
      this.weaponLength = 1.48 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.032 * s, 0.029 * s, 1.84 * s, 10);
      shaftGeo.translate(0, 0.44 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, woodMat);
      shaft.castShadow = true;
      const aShape = new THREE.Shape();
      aShape.moveTo(0, -0.06 * s);
      aShape.quadraticCurveTo(0.16 * s, -0.1 * s, 0.29 * s, -0.24 * s);
      aShape.quadraticCurveTo(0.38 * s, 0.04 * s, 0.28 * s, 0.26 * s);
      aShape.quadraticCurveTo(0.14 * s, 0.14 * s, 0, 0.12 * s);
      aShape.quadraticCurveTo(-0.14 * s, 0.14 * s, -0.24 * s, 0.22 * s);
      aShape.quadraticCurveTo(-0.32 * s, 0.02 * s, -0.24 * s, -0.18 * s);
      aShape.quadraticCurveTo(-0.14 * s, -0.08 * s, 0, -0.06 * s);
      const axeGeo = new THREE.ExtrudeGeometry(aShape, { depth: 0.038 * s, bevelEnabled: true, bevelThickness: 0.01 * s, bevelSize: 0.008 * s, bevelSegments: 2 });
      axeGeo.translate(0, 1.2 * s, -0.019 * s);
      axeGeo.rotateY(-Math.PI / 2);
      const axe = new THREE.Mesh(axeGeo, this.weaponGlowMat);
      axe.castShadow = true;
      const spikeGeo = new THREE.ConeGeometry(0.048 * s, 0.24 * s, 4);
      spikeGeo.translate(0, 1.44 * s, 0);
      this.weaponGroup.add(shaft, axe, new THREE.Mesh(spikeGeo, accentMat));
      this.disposables.push(shaftGeo, axeGeo, spikeGeo);
    } else if (opts.fighterClass === 'monk') {
      // Balanced Dragon Bo Staff capped with bronze ferrules & carved rings
      this.weaponLength = 1.66 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.032 * s, 0.032 * s, 2.28 * s, 12);
      shaftGeo.translate(0, 0.56 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, woodMat);
      shaft.castShadow = true;
      const capGeo = new THREE.CylinderGeometry(0.04 * s, 0.038 * s, 0.22 * s, 12);
      const cTop = new THREE.Mesh(capGeo, this.weaponGlowMat);
      cTop.position.y = 1.6 * s;
      const cBot = new THREE.Mesh(capGeo, accentMat);
      cBot.position.y = -0.48 * s;
      const ringBGeo = new THREE.TorusGeometry(0.046 * s, 0.009 * s, 6, 12);
      ringBGeo.rotateX(Math.PI / 2);
      const r1 = new THREE.Mesh(ringBGeo, accentMat);
      r1.position.y = 1.44 * s;
      const r2 = new THREE.Mesh(ringBGeo, accentMat);
      r2.position.y = -0.32 * s;
      this.weaponGroup.add(shaft, cTop, cBot, r1, r2);
      this.disposables.push(shaftGeo, capGeo, ringBGeo);
    } else if (opts.fighterClass === 'dragoon' || opts.fighterClass === 'valkyrie') {
      // Ornate Dragon Halberd: spear point + crescent axe blade + back spike
      this.weaponLength = 1.68 * s;
      const shaftGeo = new THREE.CylinderGeometry(0.026 * s, 0.024 * s, 1.98 * s, 10);
      shaftGeo.translate(0, 0.44 * s, 0);
      const shaft = new THREE.Mesh(shaftGeo, woodMat);
      shaft.castShadow = true;
      const hShape = new THREE.Shape();
      hShape.moveTo(0, 0);
      hShape.quadraticCurveTo(0.24 * s, 0.04 * s, 0.26 * s, -0.14 * s);
      hShape.quadraticCurveTo(0.32 * s, 0.08 * s, 0.16 * s, 0.26 * s);
      hShape.lineTo(0, 0.16 * s);
      hShape.closePath();
      const halGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.02 * s, bevelEnabled: true, bevelThickness: 0.005 * s, bevelSize: 0.005 * s, bevelSegments: 1 });
      halGeo.translate(0, 1.18 * s, -0.01 * s);
      halGeo.rotateY(-Math.PI / 2);
      const halBlade = new THREE.Mesh(halGeo, this.weaponGlowMat);
      halBlade.castShadow = true;
      const tipGeo = new THREE.ConeGeometry(0.048 * s, 0.42 * s, 4);
      tipGeo.scale(0.45, 1, 1);
      tipGeo.translate(0, 1.56 * s, 0);
      const backGeo = new THREE.ConeGeometry(0.036 * s, 0.24 * s, 4);
      backGeo.rotateX(-Math.PI / 2);
      backGeo.translate(0, 1.24 * s, -0.14 * s);
      this.weaponGroup.add(shaft, halBlade, new THREE.Mesh(tipGeo, this.weaponGlowMat), new THREE.Mesh(backGeo, accentMat));
      this.disposables.push(shaftGeo, halGeo, tipGeo, backGeo);
    } else {
      // Curved forged Katana / Odachi via ExtrudeGeometry!
      // Origin (0,0,0) = RIGHT hand grip below tsuba; (0,-0.23,0) = LEFT hand grip above pommel
      // Cutting edge (ha) faces +Z; dull spine (mune) curves gently backward toward -Z!
      const bladeLen = opts.fighterClass === 'vanguard' ? 1.56 * s : 1.36 * s;
      this.weaponLength = bladeLen + 0.08 * s;

      const hiltGeo = new THREE.CylinderGeometry(0.023 * s, 0.021 * s, 0.36 * s, 10);
      hiltGeo.translate(0, -0.12 * s, 0);
      const hilt = new THREE.Mesh(hiltGeo, leatherMat);

      const pommelGeo = new THREE.CylinderGeometry(0.025 * s, 0.023 * s, 0.045 * s, 8);
      pommelGeo.translate(0, -0.31 * s, 0);
      const pommel = new THREE.Mesh(pommelGeo, accentMat);

      const tsubaGeo = new THREE.CylinderGeometry(0.078 * s, 0.078 * s, 0.02 * s, 14);
      tsubaGeo.translate(0, 0.065 * s, 0);
      const tsuba = new THREE.Mesh(tsubaGeo, accentMat);

      const habakiGeo = new THREE.BoxGeometry(0.026 * s, 0.062 * s, 0.064 * s);
      habakiGeo.translate(0, 0.1 * s, 0);
      const habaki = new THREE.Mesh(habakiGeo, accentMat);

      const bShape = new THREE.Shape();
      const curve = opts.fighterClass === 'vanguard' ? 0.11 * s : 0.075 * s;
      // Spine (x < 0) curves gently back (-curve), sharp cutting edge (x > 0) bows outward (+X)
      bShape.moveTo(-0.026 * s, 0);
      bShape.quadraticCurveTo(-0.026 * s - curve * 0.38, bladeLen * 0.56, -curve, bladeLen);
      bShape.lineTo(-curve + 0.04 * s, bladeLen - 0.1 * s);
      bShape.quadraticCurveTo(0.036 * s - curve * 0.32, bladeLen * 0.54, 0.032 * s, 0);
      bShape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(bShape, {
        depth: 0.012 * s,
        bevelEnabled: true,
        bevelThickness: 0.005 * s,
        bevelSize: 0.005 * s,
        bevelSegments: 2,
      });
      bladeGeo.translate(0, 0.075 * s, -0.006 * s);
      // rotateY(-PI/2) maps +X -> +Z so the sharp edge faces +Z and spine curves back toward -Z
      bladeGeo.rotateY(-Math.PI / 2);
      const blade = new THREE.Mesh(bladeGeo, this.weaponGlowMat);
      blade.castShadow = true;

      this.weaponGroup.add(hilt, pommel, tsuba, habaki, blade);
      this.disposables.push(hiltGeo, pommelGeo, tsubaGeo, habakiGeo, bladeGeo);
    }
    this.group.add(this.weaponGroup, this.offhandGroup);

    // --- 6. SHIELD ASSEMBLY ---
    this.shieldMesh = new THREE.Group();
    const { shield } = getWeaponSpec(opts.fighterClass);
    this.hasEnergyShield = !shield;
    if (shield) {
      const shGeo = new THREE.CylinderGeometry(0.49 * s, 0.49 * s, 0.055 * s, 18);
      shGeo.rotateX(Math.PI / 2);
      const core = new THREE.Mesh(shGeo, armorMat);
      core.castShadow = true;
      const bossGeo = new THREE.SphereGeometry(0.135 * s, 12, 10);
      bossGeo.translate(0, 0, 0.04 * s);
      const boss = new THREE.Mesh(bossGeo, accentMat);
      const rimGeo = new THREE.TorusGeometry(0.49 * s, 0.038 * s, 8, 22);
      const rim = new THREE.Mesh(rimGeo, accentMat);
      this.shieldMesh.add(core, boss, rim);
      this.disposables.push(shGeo, bossGeo, rimGeo);
    } else {
      const shGeo = new THREE.CylinderGeometry(0.42 * s, 0.34 * s, 0.036 * s, 6);
      shGeo.rotateX(Math.PI / 2);
      const core = new THREE.Mesh(shGeo, armorMat);
      core.castShadow = true;
      const rimGeo = new THREE.TorusGeometry(0.4 * s, 0.032 * s, 6, 6);
      const rim = new THREE.Mesh(rimGeo, accentMat);
      this.shieldGlowMat = new THREE.MeshStandardMaterial({
        color: teamColor,
        emissive: teamColor,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.36,
        roughness: 0.1,
        metalness: 0.18,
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

    // Marks the moment to parry
    const teleGeo = new THREE.RingGeometry(0.24 * s, 0.35 * s, 28);
    this.telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xff4d4d,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.telegraphRing = new THREE.Mesh(teleGeo, this.telegraphMat);
    this.telegraphRing.visible = false;
    this.group.add(this.telegraphRing);
    this.disposables.push(teleGeo, this.telegraphMat);

    // Soft Ground Contact Shadow
    const shPlaneGeo = new THREE.PlaneGeometry(1.7 * s, 1.7 * s);
    shPlaneGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: opts.contactShadowMap,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shPlaneGeo, shMat);
    this.contactShadow.position.y = 0.025;
    this.group.add(this.contactShadow);
    this.disposables.push(shPlaneGeo, shMat);

    // Crisp P1 / P2 Team Identification Ground Ring
    const ringGeo = new THREE.RingGeometry(0.64 * s, 0.72 * s, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: teamColor,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.position.y = 0.032;
    this.group.add(this.ringMesh);
    this.disposables.push(ringGeo, this.ringMat);

    this.trails = [new SwingTrail(teamColor), new SwingTrail(teamColor)];
    this.trailGroup.add(...this.trails.map((trail) => trail.mesh));

    // Flowing 8-node Verlet cloth scarf ribbon
    if (prof.hasScarf) {
      const scCount = 8;
      const scGeo = new THREE.BufferGeometry();
      const scVerts = new Float32Array(scCount * 2 * 3);
      const scIdx: number[] = [];
      for (let i = 0; i < scCount - 1; i++) {
        const a = i * 2;
        scIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      scGeo.setAttribute('position', new THREE.BufferAttribute(scVerts, 3));
      scGeo.setIndex(scIdx);
      const scMat = new THREE.MeshStandardMaterial({
        color: palette.scarf,
        roughness: 0.78,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      this.scarfMesh = new THREE.Mesh(scGeo, scMat);
      this.scarfMesh.frustumCulled = false;
      this.disposables.push(scGeo, scMat);
    }

    const weapon = getWeaponSpec(opts.fighterClass);
    this.leftGripBack = weapon.twoHanded ? weapon.leftGripBack : 0;
    this.leftGripFront = weapon.leftGripFront;
    if (weapon.whip) {
      this.whip = new WhipMesh(s);
      this.group.add(this.whip.mesh);
      this.disposables.push(this.whip);
    }
    this.setBuiltInBodyVisible(false);
    this.ready = this.loadRealisticModels(opts, accentMat);
  }

  private setBuiltInBodyVisible(visible: boolean): void {
    for (const l of this.limbs) l.mesh.visible = visible;
    for (const j of this.joints) j.visible = visible;
    for (const g of [this.footLGroup, this.footRGroup, this.handLGroup, this.handRGroup, this.headGroup]) g.visible = visible;
    if (this.scarfMesh) this.scarfMesh.visible = visible;
  }

  private async loadRealisticModels(opts: StickmanRigOptions, accentMat: THREE.MeshStandardMaterial): Promise<void> {
    const body = loadHumanModel(opts.fighterClass).then((source) => {
      if (this.isDisposed) return;
      this.human = new HumanRig(source, opts.fighterClass, opts.playerSlot, opts.scale);
      this.group.add(this.human.root);
      // The built-in weapon (shown until the real model arrives) switches from class colours to plain steel and aged wood
      this.weaponGlowMat.color.setHex(0xb9bec4);
      this.woodMat.color.setHex(0x7d6a58);
      accentMat.color.setHex(0x8c7a52);
    });
    const arm = async (hand: THREE.Group) => {
      const prop = await loadWeaponProp(opts.fighterClass, opts.scale);
      hand.clear();
      if (!prop) return;
      if (this.isDisposed) {
        prop.material?.dispose();
        return;
      }
      hand.add(prop.object);
      this.weaponLength = prop.tip;
      this.leftGripBack = Math.min(this.leftGripBack, prop.maxLeftGrip);
      this.maxLeftGrip = prop.maxLeftGrip;
      this.props.push(prop);
    };
    const weapon = arm(this.weaponGroup);
    const offhand = this.pair === 'twin' || this.pair === 'punch' ? arm(this.offhandGroup) : Promise.resolve();
    const { shield: size } = getWeaponSpec(opts.fighterClass);
    const shield = size
      ? loadShieldProp(size, opts.scale).then((prop) => {
          if (this.isDisposed) return;
          this.shieldMesh.clear();
          this.shieldMesh.add(prop);
        })
      : Promise.resolve();

    const [bodyResult, ...propResults] = await Promise.allSettled([body, weapon, offhand, shield]);
    for (const res of propResults) if (res.status === 'rejected') console.warn('Weapon model failed to load', res.reason);
    if (bodyResult.status === 'rejected') {
      console.warn('Fighter model failed to load, using the built-in body', bodyResult.reason);
      if (!this.isDisposed) this.setBuiltInBodyVisible(true);
    }
  }

  /** What the player sees of the loaded models, for building shaders and sending textures ahead of time. */
  public get modelParts(): THREE.Object3D[] {
    const parts: THREE.Object3D[] = [this.weaponGroup, this.offhandGroup, this.shieldMesh];
    if (this.human) parts.push(this.human.root);
    if (this.whip) parts.push(this.whip.mesh);
    return parts;
  }

  public setHitFlash(amount: number, colorHex = 0xffffff): void {
    this.bodyMaterials.forEach((m, i) => {
      if (amount > 0.02) {
        m.emissive.setHex(colorHex);
        m.emissiveIntensity = amount * 1.25;
      } else {
        m.emissive.copy(this.baseEmissives[i]);
        m.emissiveIntensity = 0;
      }
    });
    this.human?.setHitFlash(amount, colorHex);
  }

  /** Colour of the awakened form over clothes, hair and weapon; power 0 = none. */
  public setForm(power: number, color: number, hot: number): void {
    this.human?.setForm(power, color, hot);
    for (const { material } of this.props) if (material) lightForm(material, power, color, hot);
    if (this.whip) lightForm(this.whip.material, power, color, hot);
  }

  public setTrail(active: boolean, colorHex: number, strength = 1): void {
    const { strike } = this;
    const limb = this.pair === 'fists' || strike === 'footL' || strike === 'footR' || strike === 'arm';
    this.trails[0].fade(active && (limb || (strike !== 'left' && strike !== 'shoulder')), colorHex, strength * (limb ? 0.6 : 1));
    this.trails[1].fade(active && !limb && (strike === 'left' || strike === 'both'), colorHex, strength);
  }

  public resetTrailAt(x: number, y: number, z: number): void {
    for (const trail of this.trails) trail.reset(_vA.set(x, y, z));
  }

  /** Holds a weapon in a fist. Leaves its axes in `_right`, `_dir` and `_fwd`. */
  private placeWeapon(weapon: THREE.Group, grip: THREE.Vector3, dir: THREE.Vector3, edge: THREE.Vector3, slide: number): void {
    _dir.copy(dir).normalize();
    _fwd.copy(edge).addScaledVector(_dir, -edge.dot(_dir));
    if (_fwd.lengthSq() < 0.001) _fwd.set(0, 0, 1).addScaledVector(_dir, -_dir.z);
    if (_fwd.lengthSq() < 0.001) _fwd.set(1, 0, 0);
    _fwd.normalize();
    _right.crossVectors(_dir, _fwd).normalize();
    weapon.quaternion.setFromRotationMatrix(_mat.makeBasis(_right, _dir, _fwd));
    weapon.position.copy(grip).addScaledVector(_dir, slide * this.scale);
  }

  /** Ends of whatever strikes right now, for effects and streaks. */
  private followStrike(ragdoll: ActiveRagdoll): void {
    const { pos, strike } = ragdoll;
    this.strike = strike;
    const s = this.scale;
    const kicks = strike === 'footL' || strike === 'footR';
    const both = strike === 'both';
    let left = strike === 'left' || strike === 'footL';
    if (strike === 'arm') {
      this.weaponBaseWorld.lerpVectors(pos[BONE.EL_L], pos[BONE.HA_L], 0.3);
      this.weaponTipWorld.copy(pos[BONE.HA_L]);
    } else if (kicks) {
      const foot = pos[left ? BONE.FT_L : BONE.FT_R];
      this.weaponBaseWorld.copy(foot).lerp(pos[left ? BONE.KN_L : BONE.KN_R], 0.3);
      this.weaponTipWorld.subVectors(foot, this.weaponBaseWorld).normalize().multiplyScalar(0.09 * s).add(foot);
    } else if (this.pair === 'fists') {
      _fwd.subVectors(pos[BONE.CHEST], pos[BONE.PELVIS]).cross(_dir.subVectors(pos[BONE.SH_R], pos[BONE.SH_L]));
      if (both) left = _dir.subVectors(pos[BONE.HA_L], pos[BONE.HA_R]).dot(_fwd) < 0;
      // A punch flies along the forearm, so its streak is as wide as the fist
      const fist = pos[left ? BONE.HA_L : BONE.HA_R];
      const thumb = left ? ragdoll.leftDir : ragdoll.weaponDir;
      this.weaponBaseWorld.copy(fist).addScaledVector(thumb, -0.08 * s);
      this.weaponTipWorld.copy(fist).addScaledVector(thumb, 0.08 * s);
    } else {
      const ends = (group: THREE.Group, base: THREE.Vector3, tip: THREE.Vector3) =>
        tip.copy(base.copy(group.position)).addScaledVector(_dir.set(0, 1, 0).applyQuaternion(group.quaternion), this.weaponLength);
      if (this.pair) {
        ends(this.offhandGroup, _vA, _vB);
        this.trails[1].push(_mid.lerpVectors(_vA, _vB, TRAIL_FROM), _vB);
      }
      ends(left ? this.offhandGroup : this.weaponGroup, this.weaponBaseWorld, this.weaponTipWorld);
      const limber = ragdoll.whip?.pos;
      if (limber) {
        this.weaponTipWorld.copy(limber[limber.length - 1]);
        this.trails[0].push(_mid.copy(limber[Math.floor(limber.length * 0.5)]), this.weaponTipWorld);
        return;
      }
      ends(this.weaponGroup, _vA, _vB);
      this.trails[0].push(_mid.lerpVectors(_vA, _vB, TRAIL_FROM), _vB);
      return;
    }
    this.trails[0].push(this.weaponBaseWorld, this.weaponTipWorld);
  }

  public syncFromRagdoll(
    ragdoll: ActiveRagdoll,
    facingYaw: number,
    guardFactor: number,
    parryFlash: number,
    focusFull: boolean,
    telegraphRatio: number,
    isParryWindow: boolean,
    cameraPos: THREE.Vector3,
    /** Game seconds since the last call, for cloth and hair. */
    dt = 1 / 60
  ): void {
    const p = ragdoll.pos;
    facingYaw += ragdoll.spin;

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
        if (i === 0) {
          // Torso gets full basis rotation facing fighter yaw so armor/lapels/belt face forward!
          _fwd.set(Math.sin(facingYaw), 0, Math.cos(facingYaw));
          _right.crossVectors(_dir, _fwd);
          if (_right.lengthSq() > 0.001) {
            _right.normalize();
            _fwd.crossVectors(_right, _dir).normalize();
            _mat.makeBasis(_right, _dir, _fwd);
            l.mesh.quaternion.setFromRotationMatrix(_mat);
          }
        } else {
          l.mesh.quaternion.setFromUnitVectors(_up, _dir);
        }
        l.mesh.scale.set(1, len, 1);
      }
    }

    // Flare waist kusazuri/hakama tassets naturally with stride angle
    const pelv = p[BONE.PELVIS];
    const lLegZ = p[BONE.KN_L].z - pelv.z;
    const rLegZ = p[BONE.KN_R].z - pelv.z;
    const strideDiff = Math.abs(lLegZ - rLegZ);
    this.tassetL.rotation.x = -(0.18 + strideDiff * 0.38);
    this.tassetR.rotation.x = -(0.18 + strideDiff * 0.38);
    this.tassetF.rotation.x = -(0.14 + strideDiff * 0.46);
    this.tassetB.rotation.x = -(0.16 + strideDiff * 0.42);

    for (let i = 0; i < this.joints.length; i++) {
      const jm = this.joints[i];
      jm.position.copy(p[jm.userData.nodeIdx as number]);
    }

    // Articulated hands aligned with forearms
    const syncHand = (hg: THREE.Group, elIdx: number, haIdx: number) => {
      hg.position.copy(p[haIdx]);
      _dir.subVectors(p[haIdx], p[elIdx]);
      if (_dir.lengthSq() > 0.0001) {
        _dir.normalize();
        hg.quaternion.setFromUnitVectors(_up, _dir);
      }
    };
    syncHand(this.handLGroup, BONE.EL_L, BONE.HA_L);
    syncHand(this.handRGroup, BONE.EL_R, BONE.HA_R);

    // Sculpted boots aligned horizontally forward along facing yaw (or calf angle when ragdolling)
    const syncBoot = (fg: THREE.Group, knIdx: number, ftIdx: number) => {
      fg.position.copy(p[ftIdx]);
      if (ragdoll.poseBlend > 0.45) {
        fg.rotation.set(0, facingYaw, 0);
      } else {
        _dir.subVectors(p[ftIdx], p[knIdx]);
        if (_dir.lengthSq() > 0.0001) {
          _dir.normalize();
          fg.quaternion.setFromUnitVectors(_up, _dir);
        }
      }
    };
    syncBoot(this.footLGroup, BONE.KN_L, BONE.FT_L);
    syncBoot(this.footRGroup, BONE.KN_R, BONE.FT_R);

    // Head aligned to neck direction + fighter yaw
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

    // Weapons sit in the fists: direction is their +Y axis, the sharp edge +Z
    const haR = p[BONE.HA_R];
    const haL = p[BONE.HA_L];
    const { leftGrip, gripSlide = 0 }: GripState = ragdoll;
    this.human?.sync(ragdoll, {
      facingYaw,
      weaponDir: ragdoll.weaponDir,
      weaponEdge: ragdoll.weaponEdge,
      leftGripBack: this.leftGripBack,
      leftGrip:
        leftGrip === null
          ? null
          : THREE.MathUtils.clamp(leftGrip, -this.leftGripFront - gripSlide, this.maxLeftGrip - gripSlide),
      pair: this.pair,
      reverseGrip: this.reverseGrip,
    }, dt);
    const { weaponDir, weaponEdge, leftDir, leftEdge } = this.human ?? ragdoll;
    // A punch dagger points where the knuckles do, its crossbar runs through the fist
    const punch = this.pair === 'punch';
    this.placeWeapon(this.offhandGroup, this.human?.gripL ?? haL, punch ? leftEdge : leftDir, punch ? leftDir : leftEdge, gripSlide);
    this.placeWeapon(this.weaponGroup, this.human?.gripR ?? haR, punch ? weaponEdge : weaponDir, punch ? weaponDir : weaponEdge, gripSlide);
    if (this.whip && ragdoll.whip) this.whip.update(ragdoll.whip.pos, this.weaponGroup.position, _fwd);
    this.followStrike(ragdoll);

    if (focusFull) {
      this.weaponGlowMat.emissive.setHex(0xffb703);
      this.weaponGlowMat.emissiveIntensity = 1.45;
    } else if (this.bodyMaterials[0].emissiveIntensity <= 0.05) {
      this.weaponGlowMat.emissive.setHex(this.baseWeaponEmissive);
      this.weaponGlowMat.emissiveIntensity = this.human ? 0 : 0.05;
    }
    for (const { material } of this.props) {
      material?.emissive.setHex(0xff8a1f);
      if (material) material.emissiveIntensity = focusFull ? 0.22 : 0;
    }

    _dir.copy(weaponDir);
    _fwd.set(Math.sin(facingYaw), 0, Math.cos(facingYaw));
    if (this.hasEnergyShield && this.shieldGlowMat) {
      // For two-handed weapon wielders, hide the floating hex shield when idle so both hands
      // look cleanly clasped on the sword hilt; materialize a sleek parry ward while guarding!
      // Real fighters block with the weapon itself
      const visAmount = this.human ? 0 : Math.max(guardFactor, parryFlash);
      this.shieldMesh.visible = visAmount > 0.04;
      if (this.shieldMesh.visible) {
        this.shieldMesh.position.copy(haR).addScaledVector(_dir, 0.24 * this.scale).addScaledVector(_fwd, 0.14 * this.scale);
        this.shieldMesh.quaternion.setFromUnitVectors(_zAxis, _fwd);
        const targetScale = THREE.MathUtils.lerp(0.42, 1.05 + parryFlash * 0.4, visAmount);
        this.shieldMesh.scale.setScalar(targetScale);
        this.shieldGlowMat.opacity = THREE.MathUtils.lerp(0.0, 0.56 + parryFlash * 0.36, visAmount);
        this.shieldGlowMat.emissive.setHex(parryFlash > 0.1 ? 0xffd166 : this.baseWeaponEmissive);
        this.shieldGlowMat.emissiveIntensity = 0.38 + guardFactor * 0.9 + parryFlash * 2.5;
      }
    } else {
      this.shieldMesh.visible = true;
      this.shieldMesh.position.copy(this.human ? this.human.gripL : haL).addScaledVector(_fwd, this.human ? 0.02 * this.scale : 0);
      // Strapped to the forearm: it faces ahead on guard and goes wherever the arm goes otherwise
      const chest = p[BONE.CHEST];
      const steady = Math.min(1, ragdoll.poseBlend);
      _dir.subVectors(haL, p[BONE.EL_L]).normalize();
      _mid.subVectors(haL, chest).normalize().multiplyScalar(0.35 + (1 - steady)).addScaledVector(_fwd, steady);
      _mid.addScaledVector(_dir, -_mid.dot(_dir) * (1 - steady * 0.75));
      if (_mid.lengthSq() > 0.02) {
        _mid.normalize();
        _shieldUp.subVectors(chest, p[BONE.PELVIS]);
        _shieldSide.crossVectors(_shieldUp, _mid);
        if (_shieldSide.lengthSq() > 0.002) {
          _shieldSide.normalize();
          _shieldUp.crossVectors(_mid, _shieldSide);
          _shieldQuat.setFromRotationMatrix(_mat.makeBasis(_shieldSide, _shieldUp, _mid));
          this.shieldMesh.quaternion.slerp(_shieldQuat, 0.4);
        }
      }
      this.shieldMesh.scale.setScalar(1.0 + guardFactor * 0.14 + parryFlash * 0.2);
    }

    // Only the moment to parry is marked, small enough not to hang over the fight
    if (isParryWindow && telegraphRatio > 0.01) {
      this.telegraphRing.visible = true;
      this.telegraphRing.position.set(head.x, head.y + 0.34 * this.scale, head.z);
      this.telegraphRing.lookAt(cameraPos);
      this.telegraphRing.scale.setScalar(0.24 + Math.sin(telegraphRatio * 14) * 0.03);
      this.telegraphMat.opacity = 0.75;
    } else {
      this.telegraphRing.visible = false;
      this.telegraphMat.opacity = 0;
    }

    this.contactShadow.position.set(pelv.x, 0.025, pelv.z);
    this.ringMesh.position.set(pelv.x, 0.032, pelv.z);
    this.ringMat.opacity = focusFull ? 0.8 : 0.46 + guardFactor * 0.2;
    const heightScale = Math.max(0.45, 1 - Math.max(0, pelv.y - 0.92 * this.scale) * 0.14);
    this.contactShadow.scale.setScalar(heightScale);
    (this.contactShadow.material as THREE.MeshBasicMaterial).opacity = 0.62 * heightScale;

    if (this.scarfMesh && ragdoll.hasScarf) {
      const attr = this.scarfMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const scP = ragdoll.scarfPos;
      for (let i = 0; i < scP.length; i++) {
        const width = (0.11 - i * 0.009) * this.scale;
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
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.human?.dispose();
    for (const { material } of this.props) if (material) retireMaterial(`${this.fighterClass}/weapon`, material);
    if (this.whip) retireMaterial(`${this.fighterClass}/whip`, this.whip.material);
    for (const trail of this.trails) trail.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}
