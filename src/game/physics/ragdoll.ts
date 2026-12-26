import * as THREE from 'three';
import type { Strike } from '../animation/poseTrack';
import { ARENA_RADIUS, PillarObstacle } from '../types';
import type { WhipBlade } from './whipBlade';

// 14-node Verlet active humanoid ragdoll skeleton indices
export const BONE = {
  PELVIS: 0,
  CHEST: 1,
  NECK: 2,
  HEAD: 3,
  SH_L: 4,
  EL_L: 5,
  HA_L: 6,
  SH_R: 7,
  EL_R: 8,
  HA_R: 9,
  KN_L: 10,
  FT_L: 11,
  KN_R: 12,
  FT_R: 13,
} as const;

export const NODE_COUNT = 14;

export interface BoneLink {
  a: number;
  b: number;
  len: number;
  stiff: number;
}

const BASE_LINKS: [number, number, number, number][] = [
  [BONE.PELVIS, BONE.CHEST, 0.45, 0.98],
  [BONE.CHEST, BONE.NECK, 0.16, 0.98],
  [BONE.NECK, BONE.HEAD, 0.21, 0.96],
  [BONE.CHEST, BONE.SH_L, 0.23, 0.96],
  [BONE.SH_L, BONE.EL_L, 0.31, 0.95],
  [BONE.EL_L, BONE.HA_L, 0.29, 0.95],
  [BONE.CHEST, BONE.SH_R, 0.23, 0.96],
  [BONE.SH_R, BONE.EL_R, 0.31, 0.95],
  [BONE.EL_R, BONE.HA_R, 0.29, 0.95],
  [BONE.PELVIS, BONE.KN_L, 0.45, 0.97],
  [BONE.KN_L, BONE.FT_L, 0.45, 0.97],
  [BONE.PELVIS, BONE.KN_R, 0.45, 0.97],
  [BONE.KN_R, BONE.FT_R, 0.45, 0.97],
  // Anatomical cross-bracing constraints for lifelike ribcage/hip solidity
  [BONE.SH_L, BONE.SH_R, 0.44, 0.42],
  [BONE.SH_L, BONE.PELVIS, 0.49, 0.36],
  [BONE.SH_R, BONE.PELVIS, 0.49, 0.36],
  [BONE.KN_L, BONE.KN_R, 0.26, 0.18],
  // Soft neck-to-shoulder trapezius braces so heads don't snap backwards wildly
  [BONE.HEAD, BONE.SH_L, 0.39, 0.2],
  [BONE.HEAD, BONE.SH_R, 0.39, 0.2],
  // Soft waist-to-knee hip stability
  [BONE.CHEST, BONE.KN_L, 0.85, 0.08],
  [BONE.CHEST, BONE.KN_R, 0.85, 0.08],
];

// Inverse mass weighting (lower = heavier core, higher = nimble extremities)
const NODE_INV_MASS = [
  0.52, // PELVIS (heavy center of gravity)
  0.55, // CHEST
  0.9,  // NECK
  0.88, // HEAD
  0.82, // SH_L
  1.12, // EL_L
  1.32, // HA_L
  0.82, // SH_R
  1.12, // EL_R
  1.32, // HA_R
  0.96, // KN_L
  1.18, // FT_L
  0.96, // KN_R
  1.18, // FT_R
];

const NODE_RADIUS = [
  0.155, 0.175, 0.085, 0.145, // pelvis, chest, neck, head
  0.09, 0.072, 0.078, // L arm
  0.09, 0.072, 0.078, // R arm
  0.095, 0.085, // L leg
  0.095, 0.085, // R leg
];

// Core pairs checked for fighter-to-fighter body collision (fast & solid)
const COLLISION_NODES = [BONE.PELVIS, BONE.CHEST, BONE.HEAD];

const _tmp = new THREE.Vector3();

export interface PoseTargets {
  positions: THREE.Vector3[];
}

export function createPoseBuffer(): THREE.Vector3[] {
  const arr: THREE.Vector3[] = [];
  for (let i = 0; i < NODE_COUNT; i++) {
    arr.push(new THREE.Vector3());
  }
  return arr;
}

export class ActiveRagdoll {
  public pos: THREE.Vector3[] = [];
  public prev: THREE.Vector3[] = [];
  public target: THREE.Vector3[] = [];
  public links: BoneLink[] = [];
  public scale: number;
  public poseBlend = 0.92; // 1 = pure kinematic animation, 0 = pure floppy ragdoll
  public gravity = -16.5;
  public drag = 0.985;
  public groundFriction = 0.8;

  // Weapon grip orientation targets (world-space unit vectors)
  public weaponDir = new THREE.Vector3(0, 0.56, 0.82);
  public weaponEdge = new THREE.Vector3(0, -0.82, 0.56);
  public useTwoHandGrip = true;
  /**
   * Where the left hand holds the weapon, in metres at fighter scale 1 measured from the right hand:
   * positive = towards the pommel/butt, negative = towards the tip, null = left hand free.
   */
  public leftGrip: number | null = null;
  /** Metres the weapon is pushed forward through the right hand, at scale 1. */
  public gripSlide = 0;
  /** 0 = eyes on the rival, 1 = the head hangs and turns with the body (hit, reeling, lying down). */
  public headLoose = 0;

  /** Weapon axes of the left hand, or thumb side and fingers of an empty one. */
  public leftDir = new THREE.Vector3(0, 1, 0);
  public leftEdge = new THREE.Vector3(0, 0, 1);
  /** 0 = clenched, 1 = open hand. */
  public openL = 0;
  public openR = 0;
  /** 0 = standing foot, 1 = foot follows the shin. */
  public kickL = 0;
  public kickR = 0;
  /** Radians the body is turned away from where the fighter faces, in spinning moves. */
  public spin = 0;
  /** Limb that does the hitting in the current move. */
  public strike: Strike = 'right';

  /** The blade of a whip sword, which goes its own way behind the hand. */
  public whip: WhipBlade | null = null;

  // Flowing 8-node Verlet scarf ribbon
  public hasScarf: boolean;
  public scarfPos: THREE.Vector3[] = [];
  public scarfPrev: THREE.Vector3[] = [];
  public readonly scarfLen = 0.175;

  constructor(scale = 1, hasScarf = false) {
    this.scale = scale;
    this.hasScarf = hasScarf;
    for (let i = 0; i < NODE_COUNT; i++) {
      this.pos.push(new THREE.Vector3());
      this.prev.push(new THREE.Vector3());
      this.target.push(new THREE.Vector3());
    }
    this.links = BASE_LINKS.map(([a, b, len, stiff]) => ({ a, b, len: len * scale, stiff }));

    if (hasScarf) {
      for (let i = 0; i < 8; i++) {
        this.scarfPos.push(new THREE.Vector3());
        this.scarfPrev.push(new THREE.Vector3());
      }
    }
  }

  public resetAt(x: number, y: number, z: number): void {
    this.whip?.reset();
    const s = this.scale;
    const layout: [number, number, number][] = [
      [0, 0.92 * s, 0], // pelvis
      [0, 1.37 * s, 0], // chest
      [0, 1.53 * s, 0], // neck
      [0, 1.74 * s, 0], // head
      [-0.23 * s, 1.37 * s, 0], // shL
      [-0.37 * s, 1.09 * s, 0.08 * s], // elL
      [-0.3 * s, 0.93 * s, 0.3 * s], // haL
      [0.23 * s, 1.37 * s, 0], // shR
      [0.37 * s, 1.09 * s, 0.08 * s], // elR
      [0.32 * s, 0.97 * s, 0.3 * s], // haR
      [-0.14 * s, 0.49 * s, 0.06 * s], // knL
      [-0.16 * s, 0.085 * s, 0], // ftL
      [0.14 * s, 0.49 * s, -0.04 * s], // knR
      [0.16 * s, 0.085 * s, 0], // ftR
    ];
    for (let i = 0; i < NODE_COUNT; i++) {
      this.pos[i].set(x + layout[i][0], y + layout[i][1], z + layout[i][2]);
      this.prev[i].copy(this.pos[i]);
      this.target[i].copy(this.pos[i]);
    }
    if (this.hasScarf) {
      for (let i = 0; i < this.scarfPos.length; i++) {
        this.scarfPos[i].set(x, y + 1.49 * s, z - i * this.scarfLen);
        this.scarfPrev[i].copy(this.scarfPos[i]);
      }
    }
  }

  public stopMotion(): void {
    for (let i = 0; i < NODE_COUNT; i++) this.prev[i].copy(this.pos[i]);
  }

  /** Moves the whole body without adding velocity (used by the blink step). */
  public translate(dx: number, dy: number, dz: number): void {
    for (let i = 0; i < NODE_COUNT; i++) {
      this.pos[i].x += dx;
      this.pos[i].y += dy;
      this.pos[i].z += dz;
      this.prev[i].x += dx;
      this.prev[i].y += dy;
      this.prev[i].z += dz;
    }
  }

  public applyImpulse(
    vx: number,
    vy: number,
    vz: number,
    nodeIndex = -1,
    dtRef = 0.016,
    spinX = 0,
    spinY = 0
  ): void {
    const scaleStep = dtRef;
    for (let i = 0; i < NODE_COUNT; i++) {
      let weight = 1;
      if (nodeIndex >= 0) {
        if (i === nodeIndex) weight = 1.65;
        else if (i === BONE.CHEST || i === BONE.HEAD) weight = 1.12;
        else if (i === BONE.FT_L || i === BONE.FT_R) weight = 0.42;
        else weight = 0.82;
      }
      weight *= NODE_INV_MASS[i] * 1.1;
      const relY = this.pos[i].y - this.pos[BONE.PELVIS].y;
      const sx = spinX * relY * scaleStep;
      const sy = spinY * (i === BONE.HEAD ? 0.65 : 0.12) * scaleStep;
      this.prev[i].x -= vx * weight * scaleStep + sx;
      this.prev[i].y -= vy * weight * scaleStep + sy;
      this.prev[i].z -= vz * weight * scaleStep;
    }
  }

  /** Sends the whole body off at one velocity in m/s. */
  public launch(vx: number, vy: number, vz: number, dt = 1 / 60): void {
    for (let i = 0; i < NODE_COUNT; i++) {
      this.prev[i].set(this.pos[i].x - vx * dt, this.pos[i].y - vy * dt, this.pos[i].z - vz * dt);
    }
  }

  /** Topples the body head first towards (nx, nz), `rate` in radians per second. */
  public topple(nx: number, nz: number, rate: number, dt = 1 / 60): void {
    const hip = this.pos[BONE.PELVIS];
    for (let i = 0; i < NODE_COUNT; i++) {
      const up = this.pos[i].y - hip.y;
      const ahead = (this.pos[i].x - hip.x) * nx + (this.pos[i].z - hip.z) * nz;
      this.prev[i].x -= nx * up * rate * dt;
      this.prev[i].z -= nz * up * rate * dt;
      this.prev[i].y += ahead * rate * dt;
    }
  }

  /**
   * Resolves direct physical limb/torso collisions between two active ragdolls
   * so clinches, tackles, and downed bodies feel grounded and solid.
   */
  public collideWith(other: ActiveRagdoll): void {
    const sA = this.scale;
    const sB = other.scale;
    for (let i = 0; i < COLLISION_NODES.length; i++) {
      const idxA = COLLISION_NODES[i];
      const pA = this.pos[idxA];
      const rA = NODE_RADIUS[idxA] * sA;
      const wA = NODE_INV_MASS[idxA];
      for (let j = 0; j < COLLISION_NODES.length; j++) {
        const idxB = COLLISION_NODES[j];
        const pB = other.pos[idxB];
        const rB = NODE_RADIUS[idxB] * sB;
        const minD = (rA + rB) * 0.92;
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const dz = pB.z - pA.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq >= minD * minD || dSq < 0.00001) continue;
        const d = Math.sqrt(dSq);
        const wB = NODE_INV_MASS[idxB];
        const wSum = wA + wB;
        const overlap = (minD - d) * 0.45;
        const nx = dx / d;
        const ny = dy / d;
        const nz = dz / d;
        const fA = (wA / wSum) * overlap;
        const fB = (wB / wSum) * overlap;
        pA.x -= nx * fA;
        pA.y -= ny * fA * 0.45;
        pA.z -= nz * fA;
        pB.x += nx * fB;
        pB.y += ny * fB * 0.45;
        pB.z += nz * fB;
      }
    }
  }

  public step(
    dt: number,
    pillars: PillarObstacle[],
    time: number,
    windDirX: number,
    windDirZ: number,
    onPillarBounce?: (x: number, y: number, z: number, speed: number) => void,
    onGroundSlam?: (x: number, y: number, z: number, speed: number) => void
  ): void {
    const dt2 = dt * dt;
    const blend = this.poseBlend;
    const s = this.scale;

    // 1. Mass-aware Verlet integration
    for (let i = 0; i < NODE_COUNT; i++) {
      const p = this.pos[i];
      const pr = this.prev[i];

      let vx = (p.x - pr.x) * this.drag;
      let vy = (p.y - pr.y) * this.drag;
      let vz = (p.z - pr.z) * this.drag;

      // Clamp extreme velocities so constraints stay stable and never explode
      const maxStep = 0.52;
      const stepSq = vx * vx + vy * vy + vz * vz;
      if (stepSq > maxStep * maxStep) {
        const inv = maxStep / Math.sqrt(stepSq);
        vx *= inv;
        vy *= inv;
        vz *= inv;
      }

      pr.copy(p);

      // Gravity fades smoothly as active muscle pose control ramps in
      const gravFactor = 1 - blend * 0.94;
      p.x += vx;
      p.y += vy + this.gravity * gravFactor * dt2;
      p.z += vz;

      // Active ragdoll PD muscle pull (stronger on core, more whip on arms/head)
      if (blend > 0.001) {
        const coreBoost =
          i === BONE.PELVIS || i === BONE.CHEST ? 0.66 : i === BONE.FT_L || i === BONE.FT_R ? 0.58 : 0.46;
        const stiffness = blend * coreBoost;
        const t = this.target[i];
        p.x += (t.x - p.x) * stiffness;
        p.y += (t.y - p.y) * stiffness;
        p.z += (t.z - p.z) * stiffness;
      }
    }

    // 2. Mass-weighted constraint relaxation (4 iterations for smooth FPS + solid joints)
    for (let iter = 0; iter < 4; iter++) {
      for (let k = 0; k < this.links.length; k++) {
        const link = this.links[k];
        const pa = this.pos[link.a];
        const pb = this.pos[link.b];
        _tmp.subVectors(pb, pa);
        const dist = _tmp.length();
        if (dist < 0.0001) continue;
        const wA = NODE_INV_MASS[link.a];
        const wB = NODE_INV_MASS[link.b];
        const wSum = wA + wB;
        const diff = ((dist - link.len) / dist) * link.stiff;
        const mA = (wA / wSum) * diff;
        const mB = (wB / wSum) * diff;
        pa.x += _tmp.x * mA;
        pa.y += _tmp.y * mA;
        pa.z += _tmp.z * mA;
        pb.x -= _tmp.x * mB;
        pb.y -= _tmp.y * mB;
        pb.z -= _tmp.z * mB;
      }

      // Ground & arena boundary collisions
      for (let i = 0; i < NODE_COUNT; i++) {
        const p = this.pos[i];
        const pr = this.prev[i];
        const rad = NODE_RADIUS[i] * s;

        if (p.y < rad) {
          const vy = p.y - pr.y;
          p.y = rad;
          // Realistic weighted thud instead of rubbery bounce
          if (vy < -0.1 && blend < 0.45) {
            pr.y = p.y + vy * 0.18;
            if (iter === 0 && (i === BONE.CHEST || i === BONE.PELVIS) && onGroundSlam) {
              const impactSp = Math.abs(vy) / Math.max(dt, 0.001);
              if (impactSp > 5.0) onGroundSlam(p.x, 0.08, p.z, impactSp);
            }
          } else {
            pr.y = p.y;
          }
          // Ground friction tuned so ragdolls slide slightly then stop firmly
          const fric = blend < 0.45 ? this.groundFriction : 0.92;
          const vx = p.x - pr.x;
          const vz = p.z - pr.z;
          pr.x = p.x - vx * fric;
          pr.z = p.z - vz * fric;
        }

        // Outer circular arena stone curb collision
        const rDistSq = p.x * p.x + p.z * p.z;
        const maxR = ARENA_RADIUS - 0.55 - rad;
        if (rDistSq > maxR * maxR) {
          const rDist = Math.sqrt(rDistSq);
          const nx = p.x / rDist;
          const nz = p.z / rDist;
          p.x = nx * maxR;
          p.z = nz * maxR;
          if (blend < 0.45) {
            const vx = p.x - pr.x;
            const vz = p.z - pr.z;
            const vn = vx * nx + vz * nz;
            if (vn > 0) {
              pr.x = p.x - (vx - 1.28 * vn * nx) * 0.72;
              pr.z = p.z - (vz - 1.28 * vn * nz) * 0.72;
            }
          }
        }

        // Stone pillar cylinder collision
        for (let pi = 0; pi < pillars.length; pi++) {
          const pil = pillars[pi];
          if (p.y > pil.height) continue;
          const dx = p.x - pil.x;
          const dz = p.z - pil.z;
          const minD = pil.radius + rad;
          const dSq = dx * dx + dz * dz;
          if (dSq < minD * minD && dSq > 0.00001) {
            const d = Math.sqrt(dSq);
            const nx = dx / d;
            const nz = dz / d;
            p.x = pil.x + nx * minD;
            p.z = pil.z + nz * minD;
            if (blend < 0.45 && iter === 0 && i === BONE.CHEST && onPillarBounce) {
              const vx = p.x - pr.x;
              const vz = p.z - pr.z;
              const speed = Math.hypot(vx, vz) / Math.max(dt, 0.001);
              if (speed > 4.2) {
                onPillarBounce(p.x, p.y, p.z, speed);
              }
            }
          }
        }
      }
    }

    this.whip?.step(this.pos[BONE.HA_R], this.weaponDir);

    // 3. Flowing 8-node Verlet cloth scarf physics
    if (this.hasScarf) {
      const anchor = this.pos[BONE.NECK];
      this.scarfPos[0].copy(anchor);
      this.scarfPrev[0].copy(anchor);
      for (let i = 1; i < this.scarfPos.length; i++) {
        const sp = this.scarfPos[i];
        const spr = this.scarfPrev[i];
        const vx = (sp.x - spr.x) * 0.91;
        const vy = (sp.y - spr.y) * 0.91;
        const vz = (sp.z - spr.z) * 0.91;
        spr.copy(sp);
        const flutter = Math.sin(time * 9.0 + i * 0.95) * 0.65;
        const gust = 0.8 + Math.sin(time * 1.9 + i * 0.3) * 0.35;
        sp.x += vx + (windDirX * 2.1 * gust + flutter * 0.72) * dt2;
        sp.y += vy + (-6.8 + Math.cos(time * 6.8 + i * 0.8) * 1.1) * dt2;
        sp.z += vz + (windDirZ * 2.1 * gust + flutter * 0.44) * dt2;
      }
      for (let iter = 0; iter < 2; iter++) {
        this.scarfPos[0].copy(anchor);
        for (let i = 0; i < this.scarfPos.length - 1; i++) {
          const a = this.scarfPos[i];
          const b = this.scarfPos[i + 1];
          _tmp.subVectors(b, a);
          const d = _tmp.length();
          if (d < 0.0001) continue;
          const diff = (d - this.scarfLen) / d;
          if (i === 0) {
            b.x -= _tmp.x * diff;
            b.y -= _tmp.y * diff;
            b.z -= _tmp.z * diff;
          } else {
            a.x += _tmp.x * diff * 0.5;
            a.y += _tmp.y * diff * 0.5;
            a.z += _tmp.z * diff * 0.5;
            b.x -= _tmp.x * diff * 0.5;
            b.y -= _tmp.y * diff * 0.5;
            b.z -= _tmp.z * diff * 0.5;
          }
          if (b.y < 0.07) b.y = 0.07;
        }
      }
    }
  }
}
