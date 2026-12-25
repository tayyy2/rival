import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { FighterClass } from '../types';
import type { Pair } from '../animation/poseTrack';
import { ActiveRagdoll, BONE } from '../physics/ragdoll';
import { ClothChains } from './cloth';
import { lightFighter } from './fighterLight';
import { createOutfitMaterial, loadOutfit } from './outfits';
import { retireMaterial } from './warmUp';

const ASSET_ROOT = `${import.meta.env?.BASE_URL ?? '/'}assets/`;
const loader = new GLTFLoader();
const gltfCache = new Map<string, Promise<THREE.Group>>();

export function loadModel(path: string): Promise<THREE.Group> {
  let pending = gltfCache.get(path);
  if (!pending) {
    pending = loader.loadAsync(ASSET_ROOT + path).then((g) => g.scene);
    pending.catch(() => gltfCache.delete(path)); // Allow a retry after a failed download
    gltfCache.set(path, pending);
  }
  return pending;
}

/** Scanned-style human dressed for the class (see public/assets/CREDITS.md). */
export async function loadHumanModel(cls: FighterClass): Promise<THREE.Group> {
  const [model] = await Promise.all([loadModel(`fighters/${cls}.glb`), loadOutfit(cls)]);
  return model;
}

type Side = 'L' | 'R';

interface BindBone {
  bone: THREE.Object3D;
  quat: THREE.Quaternion;
  pos: THREE.Vector3;
}

interface LimbBind {
  upper: BindBone;
  lower: BindBone;
  end: BindBone;
  upperLen: number;
  lowerLen: number;
  /** Inverse of the bind-pose bone frames built from (bone direction, hinge axis). */
  upperInv: THREE.Quaternion;
  lowerInv: THREE.Quaternion;
}

interface HandBind {
  /** Inverse of the bind frame built from (finger direction, grip axis). */
  inv: THREE.Quaternion;
  /** Wrist to centre of the closed fist, in bind orientation. */
  grip: THREE.Vector3;
  fingers: { bone: THREE.Object3D; open: THREE.Quaternion; fist: THREE.Quaternion }[];
  /** How far they are open now. */
  open: number;
}

const HIP_HEIGHT = 0.895;
const MODEL_FWD = new THREE.Vector3(0, 0, 1);
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WING_AXIS = new THREE.Vector3(0, 0, 1);
/** Turn of the shoulder, wrist and tip joints between folded and fully spread. */
const WING_SPREAD = [25, 50, 68].map(THREE.MathUtils.degToRad);
/** How far folded wings sweep back behind the fighter; they come round flat as they open. */
const WING_SWEEP = THREE.MathUtils.degToRad(42);

/** Bend of the ankle in a kick, radians. */
const POINTED_TOES = 0.75;

const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();

/** Rotation whose X axis is `primary` and whose Y axis is `secondary` made perpendicular to it. */
function frame(primary: THREE.Vector3, secondary: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _x.copy(primary).normalize();
  _y.copy(secondary).addScaledVector(_x, -secondary.dot(_x));
  if (_y.lengthSq() < 1e-6) {
    _y.set(Math.abs(_x.y) < 0.9 ? 0 : 1, Math.abs(_x.y) < 0.9 ? 1 : 0, 0);
    _y.addScaledVector(_x, -_y.dot(_x));
  }
  _y.normalize();
  _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

/** Body rotation from an up vector and an approximate left (+X) vector. The bind pose faces +Z. */
function bodyFrame(up: THREE.Vector3, left: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  _y.copy(up).normalize();
  _x.copy(left).addScaledVector(_y, -left.dot(_y));
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  _x.normalize();
  _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

export interface HumanPoseInput {
  facingYaw: number;
  weaponDir: THREE.Vector3;
  weaponEdge: THREE.Vector3;
  /** Distance behind the right hand where the left hand holds the weapon; 0 = one-handed. */
  leftGripBack: number;
  /** Set by the pose: metres from right to left hand along the weapon, + towards the butt, null = left hand free. */
  leftGrip?: number | null;
  /** Something of its own in each hand, or nothing but fists. */
  pair?: Pair;
}

/** Drives a skinned human skeleton from the 14-node combat ragdoll using analytic IK. */
export class HumanRig {
  public readonly root = new THREE.Group();
  /** Where the fists really ended up, so the weapon always stays in the hands. */
  public readonly gripR = new THREE.Vector3();
  public readonly gripL = new THREE.Vector3();
  /** Weapon axes after the pose was solved (follows the hand when knocked out). */
  public readonly weaponDir = new THREE.Vector3(0, 1, 0);
  public readonly weaponEdge = new THREE.Vector3(0, 0, 1);
  /** The same for the left hand: a second weapon, or thumb side and fingers. */
  public readonly leftDir = new THREE.Vector3(0, 1, 0);
  public readonly leftEdge = new THREE.Vector3(0, 0, 1);

  /** 0 = wings folded, 1 = fully spread; the wings follow with a little delay. */
  public wingTarget = 0;
  private readonly wings: { bone: THREE.Object3D; rest: THREE.Quaternion; up: THREE.Vector3; sweep: number; spread: number; joint: number }[] = [];
  private wingOpen = 0;
  private wingClock = 0;
  private readonly cloth: ClothChains;
  private readonly scale: number;
  private readonly fighterClass: FighterClass;
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly skeletons = new Set<THREE.Skeleton>();
  private readonly bones = new Map<string, BindBone>();
  private readonly arms: Record<Side, LimbBind>;
  private readonly legs: Record<Side, LimbBind>;
  private readonly hands: Record<Side, HandBind>;

  private readonly torsoQ = new THREE.Quaternion();
  private readonly hipsQ = new THREE.Quaternion();
  private readonly headQ = new THREE.Quaternion();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly handQ: Record<Side, THREE.Quaternion> = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
  private readonly up = new THREE.Vector3();
  private readonly left = new THREE.Vector3();
  private readonly facing = new THREE.Vector3();
  private readonly facingLeft = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private readonly limbStart = new THREE.Vector3();
  private readonly limbDir = new THREE.Vector3();
  private readonly pole = new THREE.Vector3();
  private readonly joint = new THREE.Vector3();
  private readonly hinge = new THREE.Vector3();
  private readonly upperDir = new THREE.Vector3();
  private readonly lowerDir = new THREE.Vector3();

  constructor(source: THREE.Group, fighterClass: FighterClass, playerSlot: 0 | 1, scale: number) {
    this.scale = scale;
    this.fighterClass = fighterClass;
    const model = cloneSkinned(source) as THREE.Group;
    this.root.add(model);
    this.root.updateMatrixWorld(true);

    // Normalise every model to the hip height the combat poses were authored for
    const pelvisY = this.find('Pelvis').getWorldPosition(_v).y;
    this.root.scale.setScalar((HIP_HEIGHT * scale) / pelvisY);
    this.root.updateMatrixWorld(true);

    this.setupMaterials(model, fighterClass, playerSlot);

    model.traverse((o) => {
      if (o.name.startsWith('Bip01')) {
        this.bones.set(o.name.replace(/^Bip01_?/, ''), {
          bone: o,
          quat: o.getWorldQuaternion(new THREE.Quaternion()),
          pos: o.getWorldPosition(new THREE.Vector3()),
        });
      }
    });

    for (const side of ['L', 'R']) {
      WING_SPREAD.forEach((spread, joint) => {
        const bone = model.getObjectByName(`wing_${side}_${joint}`);
        if (!bone) return;
        const up = new THREE.Vector3(0, 1, 0);
        if (bone.parent) up.applyQuaternion(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
        const sweep = joint > 0 ? 0 : side === 'L' ? WING_SWEEP : -WING_SWEEP;
        this.wings.push({ bone, rest: bone.quaternion.clone(), up, sweep, spread, joint });
      });
    }
    this.cloth = new ClothChains(model, this.bind('Pelvis').bone, scale);
    this.arms = { L: this.bindArm('L'), R: this.bindArm('R') };
    this.legs = { L: this.bindLeg('L'), R: this.bindLeg('R') };
    this.hands = { L: this.bindHand('L'), R: this.bindHand('R') };
  }

  private find(name: string): THREE.Object3D {
    const o = this.root.getObjectByName(`Bip01_${name}`);
    if (!o) throw new Error(`Human model is missing bone ${name}`);
    return o;
  }

  private bind(name: string): BindBone {
    const b = this.bones.get(name);
    if (!b) throw new Error(`Human model is missing bone ${name}`);
    return b;
  }

  private setupMaterials(model: THREE.Object3D, cls: FighterClass, slot: 0 | 1): void {
    const seen = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    model.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // Bind-pose bounds do not follow the ragdoll
      if (mesh.isSkinnedMesh) {
        this.skeletons.add(mesh.skeleton);
        // Only used to sort by distance; left out, three.js would skin every vertex on the CPU to find it
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        mesh.boundingSphere = mesh.geometry.boundingSphere!.clone();
      }
      const src = mesh.material as THREE.MeshStandardMaterial;
      let mat = seen.get(src);
      if (!mat) {
        const garment = createOutfitMaterial(cls, src.name, slot);
        mat = garment ?? src.clone();
        for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) if (t) t.anisotropy = 8;
        if (/opacity/i.test(src.name)) {
          mat.alphaToCoverage = true; // Multisampled hair and lash edges
          mat.alphaTest = 0.25;
        }
        lightFighter(mat, mat.alphaTest > 0 ? 'hair' : !garment ? 'skin' : garment.metalness > 0.5 ? 'metal' : 'cloth');
        seen.set(src, mat);
        this.materials.push(mat);
      }
      mesh.material = mat;
    });
  }

  private limb(upper: string, lower: string, end: string, pole: THREE.Vector3): LimbBind {
    const u = this.bind(upper);
    const l = this.bind(lower);
    const e = this.bind(end);
    const du = l.pos.clone().sub(u.pos);
    const dl = e.pos.clone().sub(l.pos);
    const hinge = new THREE.Vector3().crossVectors(pole, e.pos.clone().sub(u.pos)).normalize();
    return {
      upper: u,
      lower: l,
      end: e,
      upperLen: du.length(),
      lowerLen: dl.length(),
      upperInv: frame(du, hinge, new THREE.Quaternion()).invert(),
      lowerInv: frame(dl, hinge, new THREE.Quaternion()).invert(),
    };
  }

  private bindArm(side: Side): LimbBind {
    const u = this.bind(`${side}_UpperArm`).pos;
    const l = this.bind(`${side}_Forearm`).pos;
    const h = this.bind(`${side}_Hand`).pos;
    const dir = h.clone().sub(u).normalize();
    const pole = l.clone().sub(u);
    pole.addScaledVector(dir, -pole.dot(dir));
    return this.limb(`${side}_UpperArm`, `${side}_Forearm`, `${side}_Hand`, pole);
  }

  private bindLeg(side: Side): LimbBind {
    return this.limb(`${side}_Thigh`, `${side}_Calf`, `${side}_Foot`, MODEL_FWD);
  }

  /** Measures the grip frame and closes the fingers into a fist. */
  private bindHand(side: Side): HandBind {
    const hand = this.bind(`${side}_Hand`);
    const f = (n: string) => this.bind(`${side}_Finger${n}`);
    const fingers = f('2').pos.clone().sub(hand.pos);
    const reach = fingers.length();
    fingers.normalize();
    const across = f('1').pos.clone().sub(f('4').pos);
    across.addScaledVector(fingers, -across.dot(fingers)).normalize();
    // Palm normal: relaxed fingers already bend slightly towards the palm
    const palm = f('22').pos.clone().sub(f('2').pos).normalize().sub(fingers);
    palm.addScaledVector(fingers, -palm.dot(fingers));
    palm.addScaledVector(across, -palm.dot(across)).normalize();

    const joints: HandBind['fingers'] = [];
    const curlAxis = new THREE.Vector3().crossVectors(fingers, palm).normalize();
    const curl = (names: string[], axis: THREE.Vector3, angles: number[]) => {
      let total = 0;
      let parent = hand.quat.clone();
      names.forEach((n, i) => {
        total += angles[i];
        const b = f(n);
        const world = new THREE.Quaternion().setFromAxisAngle(axis, total).multiply(b.quat);
        const open = b.bone.quaternion.clone();
        b.bone.quaternion.copy(parent.clone().invert().multiply(world));
        joints.push({ bone: b.bone, open, fist: b.bone.quaternion.clone() });
        parent = world;
      });
    };
    for (const n of ['1', '2', '3', '4']) curl([n, `${n}1`, `${n}2`], curlAxis, [1.05, 1.35, 0.7]);
    const thumbDir = f('02').pos.clone().sub(f('0').pos).normalize();
    curl(['0', '01', '02'], new THREE.Vector3().crossVectors(thumbDir, palm).normalize(), [0.45, 0.4, 0.35]);

    return {
      inv: frame(fingers, across, new THREE.Quaternion()).invert(),
      grip: fingers.multiplyScalar(reach * 0.92).addScaledVector(palm, 0.036 * this.scale),
      fingers: joints,
      open: 0,
    };
  }

  private openHand(side: Side, wanted: number, dt: number): void {
    const hand = this.hands[side];
    if (Math.abs(wanted - hand.open) < 0.004) return;
    hand.open = THREE.MathUtils.damp(hand.open, wanted, 22, dt);
    for (const f of hand.fingers) f.bone.quaternion.slerpQuaternions(f.fist, f.open, hand.open);
  }

  /** Sets a bone so that it equals `rotation` applied on top of its bind orientation (world space). */
  private setWorld(b: BindBone, rotation: THREE.Quaternion): void {
    b.bone.parent!.updateWorldMatrix(true, false);
    b.bone.parent!.getWorldQuaternion(_q).invert();
    b.bone.quaternion.copy(_q.multiply(_q2.copy(rotation).multiply(b.quat)));
    b.bone.updateWorldMatrix(false, false);
  }

  /** Two-bone IK. Leaves limbDir/lowerDir/hinge describing the solution. */
  private solveLimb(limb: LimbBind, target: THREE.Vector3, poleHint: THREE.Vector3): void {
    limb.upper.bone.updateWorldMatrix(true, false);
    limb.upper.bone.getWorldPosition(this.limbStart);
    const { upperLen, lowerLen } = limb;
    this.limbDir.subVectors(target, this.limbStart);
    const dist = THREE.MathUtils.clamp(this.limbDir.length(), Math.abs(upperLen - lowerLen) + 0.02, (upperLen + lowerLen) * 0.997);
    this.limbDir.normalize();
    this.pole.copy(poleHint).addScaledVector(this.limbDir, -poleHint.dot(this.limbDir));
    if (this.pole.lengthSq() < 1e-6) this.pole.set(0, -1, 0).addScaledVector(this.limbDir, this.limbDir.y);
    if (this.pole.lengthSq() < 1e-6) this.pole.copy(this.facing);
    this.pole.normalize();

    const along = (upperLen * upperLen - lowerLen * lowerLen + dist * dist) / (2 * dist);
    const out = Math.sqrt(Math.max(0, upperLen * upperLen - along * along));
    this.joint.copy(this.limbStart).addScaledVector(this.limbDir, along).addScaledVector(this.pole, out);
    this.upperDir.subVectors(this.joint, this.limbStart);
    this.lowerDir.copy(this.limbStart).addScaledVector(this.limbDir, dist).sub(this.joint);
    this.hinge.crossVectors(this.pole, this.limbDir).normalize();

    this.setWorld(limb.upper, frame(this.upperDir, this.hinge, this.tmpQ).multiply(limb.upperInv));
    this.setWorld(limb.lower, frame(this.lowerDir, this.hinge, this.tmpQ).multiply(limb.lowerInv));
  }

  private solveArm(
    side: Side,
    ragdoll: ActiveRagdoll,
    grip: THREE.Vector3,
    active: boolean,
    outGrip: THREE.Vector3,
    axis: THREE.Vector3,
    edge: THREE.Vector3,
    /** Nothing in the hand: the fingers point exactly where the edge says. */
    empty: boolean
  ): void {
    const arm = this.arms[side];
    const hand = this.hands[side];
    const p = ragdoll.pos;
    const elbow = p[side === 'L' ? BONE.EL_L : BONE.EL_R];
    const wrist = p[side === 'L' ? BONE.HA_L : BONE.HA_R];
    const sideSign = side === 'L' ? 1 : -1;
    const handQ = this.handQ[side];

    // Raised hands pull the collarbone up with them
    const clav = this.bind(`${side}_Clavicle`);
    const lift = active ? THREE.MathUtils.clamp((grip.y - arm.upper.bone.getWorldPosition(this.a).y) / this.scale * 0.75, -0.08, 0.5) : 0;
    this.b.copy(MODEL_FWD).applyQuaternion(this.torsoQ);
    this.tmpQ.setFromAxisAngle(this.b, lift * sideSign).multiply(this.torsoQ);
    this.setWorld(clav, this.tmpQ);

    if (active) {
      // Knuckles line up with the cutting edge; ease off so the wrist never over-bends
      this.a.subVectors(grip, elbow).normalize();
      frame(this.a, axis, handQ);
      this.b.copy(this.a).multiplyScalar(empty ? 0 : 0.8).addScaledVector(edge, 0.55);
      this.b.addScaledVector(axis, -this.b.dot(axis));
      if (this.b.lengthSq() > 1e-4) {
        // Build from the grip axis first so the fist closes around the handle
        this.b.normalize();
        _z.crossVectors(this.b, axis);
        this.tmpQ.setFromRotationMatrix(_m.makeBasis(this.b, axis, _z));
        handQ.slerp(this.tmpQ, empty ? 1 : 0.72);
      }
      handQ.multiply(hand.inv);
      this.target.copy(grip).sub(this.a.copy(hand.grip).applyQuaternion(handQ));
    } else {
      this.target.copy(wrist);
    }

    this.c.lerpVectors(p[side === 'L' ? BONE.SH_L : BONE.SH_R], wrist, 0.5);
    this.pole.subVectors(elbow, this.c).multiplyScalar(4 / this.scale);
    this.pole.y -= 0.45;
    this.pole.addScaledVector(this.left, sideSign * 0.28);
    this.c.copy(this.pole);
    this.solveLimb(arm, this.target, this.c);

    // World rotation of the forearm relative to bind = what an un-twisted hand would follow
    this.tmpQ.copy(frame(this.lowerDir, this.hinge, new THREE.Quaternion()).multiply(arm.lowerInv));
    if (active) {
      // Share the wrist twist with the forearm so the skin does not pinch
      this.a.copy(this.lowerDir).normalize();
      _q.copy(handQ).multiply(_q2.copy(this.tmpQ).invert());
      const d = _q.x * this.a.x + _q.y * this.a.y + _q.z * this.a.z;
      const angle = 2 * Math.atan2(d, _q.w);
      const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle));
      const half = new THREE.Quaternion().setFromAxisAngle(this.a, wrapped * 0.5);
      this.setWorld(arm.lower, half.multiply(this.tmpQ));
      this.setWorld(arm.end, handQ);
    } else {
      handQ.copy(this.tmpQ);
      this.setWorld(arm.end, handQ);
    }
    arm.end.bone.getWorldPosition(outGrip).add(this.a.copy(hand.grip).applyQuaternion(handQ));
  }

  private solveLeg(side: Side, ragdoll: ActiveRagdoll, active: boolean): void {
    const s = this.scale;
    const leg = this.legs[side];
    const p = ragdoll.pos;
    const knee = p[side === 'L' ? BONE.KN_L : BONE.KN_R];
    const foot = p[side === 'L' ? BONE.FT_L : BONE.FT_R];
    const ankle = leg.end.pos.y;

    this.target.copy(foot);
    if (active) this.target.y += ankle - 0.085 * s;
    else this.target.y = Math.max(this.target.y, 0.07 * s);

    leg.upper.bone.getWorldPosition(this.a);
    this.c.lerpVectors(this.a, foot, 0.5);
    this.pole.subVectors(knee, this.c).multiplyScalar(3 / s);
    this.b.copy(MODEL_FWD).applyQuaternion(this.hipsQ);
    this.c.copy(this.pole).addScaledVector(this.b, 0.5);
    this.solveLimb(leg, this.target, this.c);

    if (active) {
      const lift = Math.max(0, foot.y / s - 0.095);
      this.a.subVectors(foot, p[BONE.PELVIS]);
      const ahead = this.a.dot(this.facing) / s;
      const out = (side === 'L' ? 1 : -1) * (ahead < -0.05 && lift < 0.02 ? 0.5 : 0.16);
      const pitch = ahead < 0 ? Math.min(1.0, lift * 4.5) : -Math.min(0.35, lift * 1.4);
      const yaw = Math.atan2(this.facing.x, this.facing.z);
      this.tmpQ.setFromEuler(new THREE.Euler(pitch, yaw + out, 0, 'YXZ'));
      const kick = side === 'L' ? ragdoll.kickL : ragdoll.kickR;
      if (kick > 0) {
        // The foot leaves the ground with the shin, toes stretched
        frame(this.lowerDir, this.hinge, _q).multiply(leg.lowerInv);
        this.tmpQ.slerp(_q2.setFromAxisAngle(this.hinge, POINTED_TOES).multiply(_q), kick);
      }
    } else {
      this.tmpQ.copy(frame(this.lowerDir, this.hinge, new THREE.Quaternion()).multiply(leg.lowerInv));
    }
    this.setWorld(leg.end, this.tmpQ);
  }

  /** The weapon lies flat beside the fallen fighter. */
  private layDown(side: Side, grip: THREE.Vector3, dir: THREE.Vector3, edge: THREE.Vector3): void {
    dir.set(0, 1, 0).applyQuaternion(_q.copy(this.handQ[side]).multiply(_q2.copy(this.hands[side].inv).invert()));
    const room = Math.max(0, grip.y - 0.05 * this.scale);
    dir.y = THREE.MathUtils.clamp(dir.y, -room / (1.3 * this.scale), 0.35);
    dir.normalize();
    edge.crossVectors(dir, WORLD_UP).normalize();
  }

  private poseWings(dt: number): void {
    if (this.wings.length === 0) return;
    this.wingOpen = THREE.MathUtils.damp(this.wingOpen, this.wingTarget, this.wingTarget > this.wingOpen ? 13 : 5, dt);
    this.wingClock += dt;
    const beat = Math.sin(this.wingClock * 4.2) * 0.12 * this.wingOpen;
    for (const { bone, rest, up, sweep, spread, joint } of this.wings) {
      const angle = spread * this.wingOpen + (joint === 0 ? beat : beat * 0.35);
      bone.quaternion.copy(rest).multiply(_q.setFromAxisAngle(WING_AXIS, angle));
      if (sweep !== 0) bone.quaternion.premultiply(_q.setFromAxisAngle(up, sweep * (1 - this.wingOpen)));
    }
  }

  public sync(ragdoll: ActiveRagdoll, input: HumanPoseInput, dt = 1 / 60): void {
    const p = ragdoll.pos;
    const s = this.scale;
    const active = ragdoll.poseBlend > 0.35;
    this.root.updateWorldMatrix(true, false);

    this.facing.set(Math.sin(input.facingYaw), 0, Math.cos(input.facingYaw));
    this.facingLeft.set(this.facing.z, 0, -this.facing.x);
    this.up.subVectors(p[BONE.CHEST], p[BONE.PELVIS]).normalize();
    this.left.subVectors(p[BONE.SH_L], p[BONE.SH_R]).normalize();
    bodyFrame(this.up, this.left, this.torsoQ);

    // Hips stay between the legs and the ribcage, so leaning bends the spine instead of tipping a plank
    this.a.addVectors(p[BONE.KN_L], p[BONE.KN_R]).multiplyScalar(0.5);
    this.a.subVectors(p[BONE.PELVIS], this.a).normalize();
    this.b.copy(this.up).lerp(active ? this.a.lerp(WORLD_UP, 0.6 * (1 - ragdoll.headLoose)) : this.a, 0.5);
    this.c.copy(this.left);
    const steady = 1 - ragdoll.headLoose;
    if (active) this.c.lerp(this.facingLeft, 0.5 * steady);
    bodyFrame(this.b, this.c, this.hipsQ);

    const hip = this.bind('');
    this.target.copy(p[BONE.PELVIS]);
    if (active) this.target.y -= 0.045 * s;
    else this.target.y = Math.max(this.target.y, 0.13 * s);
    hip.bone.parent!.updateWorldMatrix(true, false);
    hip.bone.position.copy(hip.bone.parent!.worldToLocal(this.target));
    this.setWorld(hip, this.hipsQ);
    this.setWorld(this.bind('Pelvis'), this.hipsQ);
    this.setWorld(this.bind('Spine'), this.tmpQ.slerpQuaternions(this.hipsQ, this.torsoQ, 0.35));
    this.setWorld(this.bind('Spine1'), this.tmpQ.slerpQuaternions(this.hipsQ, this.torsoQ, 0.75));
    this.setWorld(this.bind('Spine2'), this.torsoQ);

    // Eyes stay on the rival unless knocked out
    this.a.subVectors(p[BONE.HEAD], p[BONE.NECK]).normalize();
    if (active) {
      this.a.lerp(WORLD_UP, 0.6 * steady).addScaledVector(this.facing, 0.1 * steady);
      bodyFrame(this.a, this.b.copy(this.facingLeft).lerp(this.left, ragdoll.headLoose), this.headQ);
    } else {
      bodyFrame(this.a.lerp(this.up, 0.45), this.left, this.headQ);
    }
    this.setWorld(this.bind('Neck'), this.tmpQ.slerpQuaternions(this.torsoQ, this.headQ, 0.5));
    this.setWorld(this.bind('Head'), this.headQ);

    this.solveLeg('L', ragdoll, active);
    this.solveLeg('R', ragdoll, active);

    if (active) {
      this.weaponDir.copy(input.weaponDir).normalize();
      this.weaponEdge.copy(input.weaponEdge).addScaledVector(this.weaponDir, -input.weaponEdge.dot(this.weaponDir));
      if (this.weaponEdge.lengthSq() < 1e-4) {
        this.weaponEdge.copy(this.facing).addScaledVector(this.weaponDir, -this.facing.dot(this.weaponDir));
      }
      this.weaponEdge.normalize();
    }
    this.openHand('R', active ? ragdoll.openR : 0.3, dt);
    this.solveArm('R', ragdoll, p[BONE.HA_R], active, this.gripR, this.weaponDir, this.weaponEdge, input.pair === 'fists');

    if (!active) this.layDown('R', this.gripR, this.weaponDir, this.weaponEdge);

    const posed = input.leftGrip !== undefined;
    const offset = input.leftGrip ?? input.leftGripBack;
    const behind = this.b.copy(this.gripR).addScaledVector(this.weaponDir, -offset * s);
    const inReach = behind.distanceTo(p[BONE.HA_L]) < 0.42 * s;
    const twoHanded = active && inReach && (posed ? input.leftGrip !== null : input.leftGripBack > 0);
    const grip = twoHanded ? new THREE.Vector3().copy(behind) : p[BONE.HA_L];
    if (active) {
      // An empty hand turns over with a little delay, a weapon goes exactly where the pose says
      const follow = input.pair ? 1 : 1 - Math.exp(-28 * dt);
      this.leftDir.lerp(twoHanded ? this.weaponDir : ragdoll.leftDir, twoHanded ? 1 : follow).normalize();
      this.leftEdge.lerp(twoHanded ? this.weaponEdge : ragdoll.leftEdge, twoHanded ? 1 : follow).normalize();
    }
    this.openHand('L', !active ? 0.3 : twoHanded ? 0 : ragdoll.openL, dt);
    this.solveArm('L', ragdoll, grip, active, this.gripL, this.leftDir, this.leftEdge, !twoHanded && input.pair !== 'twin');
    if (!active) this.layDown('L', this.gripL, this.leftDir, this.leftEdge);
    this.poseWings(dt);
    this.cloth.update(dt, this.a.copy(MODEL_FWD).applyQuaternion(this.hipsQ));
  }

  public setHitFlash(amount: number, colorHex: number): void {
    for (const m of this.materials) {
      m.emissive.setHex(amount > 0.02 ? colorHex : 0x000000);
      m.emissiveIntensity = amount * 0.016; // A brief glint; scanned skin and cloth blow out easily
    }
  }

  public dispose(): void {
    // Geometry and textures belong to the shared model cache
    this.materials.forEach((m, i) => retireMaterial(`${this.fighterClass}/${i}`, m));
    this.skeletons.forEach((sk) => sk.dispose());
  }
}
