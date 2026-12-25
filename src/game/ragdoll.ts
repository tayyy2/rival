import * as THREE from 'three';
import { ARENA_RADIUS, PillarObstacle } from './types';

// 14-node Verlet active ragdoll skeleton indices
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
}

const BASE_LINKS: [number, number, number][] = [
  [BONE.PELVIS, BONE.CHEST, 0.44],
  [BONE.CHEST, BONE.NECK, 0.16],
  [BONE.NECK, BONE.HEAD, 0.2],
  [BONE.CHEST, BONE.SH_L, 0.22],
  [BONE.SH_L, BONE.EL_L, 0.3],
  [BONE.EL_L, BONE.HA_L, 0.28],
  [BONE.CHEST, BONE.SH_R, 0.22],
  [BONE.SH_R, BONE.EL_R, 0.3],
  [BONE.EL_R, BONE.HA_R, 0.28],
  [BONE.PELVIS, BONE.KN_L, 0.44],
  [BONE.KN_L, BONE.FT_L, 0.44],
  [BONE.PELVIS, BONE.KN_R, 0.44],
  [BONE.KN_R, BONE.FT_R, 0.44],
  // Cross-bracing soft constraints for natural torso/hip stability
  [BONE.SH_L, BONE.SH_R, 0.42],
  [BONE.SH_L, BONE.PELVIS, 0.48],
  [BONE.SH_R, BONE.PELVIS, 0.48],
  [BONE.KN_L, BONE.KN_R, 0.28],
];

const NODE_RADIUS = [
  0.14, 0.16, 0.08, 0.16, // pelvis, chest, neck, head
  0.08, 0.07, 0.08, // L arm
  0.08, 0.07, 0.08, // R arm
  0.09, 0.08, // L leg
  0.09, 0.08, // R leg
];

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
  public gravity = -24;
  public drag = 0.992;
  public groundFriction = 0.84;

  // Flowing 6-node scarf ribbon (optional)
  public hasScarf: boolean;
  public scarfPos: THREE.Vector3[] = [];
  public scarfPrev: THREE.Vector3[] = [];
  public readonly scarfLen = 0.22;

  constructor(scale = 1, hasScarf = false) {
    this.scale = scale;
    this.hasScarf = hasScarf;
    for (let i = 0; i < NODE_COUNT; i++) {
      this.pos.push(new THREE.Vector3());
      this.prev.push(new THREE.Vector3());
      this.target.push(new THREE.Vector3());
    }
    this.links = BASE_LINKS.map(([a, b, len]) => ({ a, b, len: len * scale }));

    if (hasScarf) {
      for (let i = 0; i < 6; i++) {
        this.scarfPos.push(new THREE.Vector3());
        this.scarfPrev.push(new THREE.Vector3());
      }
    }
  }

  public resetAt(x: number, y: number, z: number): void {
    const s = this.scale;
    const layout: [number, number, number][] = [
      [0, 0.9 * s, 0], // pelvis
      [0, 1.34 * s, 0], // chest
      [0, 1.5 * s, 0], // neck
      [0, 1.7 * s, 0], // head
      [-0.22 * s, 1.34 * s, 0], // shL
      [-0.36 * s, 1.07 * s, 0.08 * s], // elL
      [-0.3 * s, 0.92 * s, 0.3 * s], // haL
      [0.22 * s, 1.34 * s, 0], // shR
      [0.36 * s, 1.07 * s, 0.08 * s], // elR
      [0.32 * s, 0.96 * s, 0.3 * s], // haR
      [-0.14 * s, 0.48 * s, 0.06 * s], // knL
      [-0.16 * s, 0.08 * s, 0], // ftL
      [0.14 * s, 0.48 * s, -0.04 * s], // knR
      [0.16 * s, 0.08 * s, 0], // ftR
    ];
    for (let i = 0; i < NODE_COUNT; i++) {
      this.pos[i].set(x + layout[i][0], y + layout[i][1], z + layout[i][2]);
      this.prev[i].copy(this.pos[i]);
      this.target[i].copy(this.pos[i]);
    }
    if (this.hasScarf) {
      for (let i = 0; i < this.scarfPos.length; i++) {
        this.scarfPos[i].set(x, y + 1.46 * s, z - i * this.scarfLen);
        this.scarfPrev[i].copy(this.scarfPos[i]);
      }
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
        else if (i === BONE.CHEST || i === BONE.HEAD) weight = 1.1;
        else if (i === BONE.FT_L || i === BONE.FT_R) weight = 0.55;
        else weight = 0.85;
      }
      // Subtle tumble torque so ragdolls cartwheel satisfyingly
      const relY = this.pos[i].y - this.pos[BONE.PELVIS].y;
      const sx = spinX * relY * scaleStep;
      const sy = spinY * (i === BONE.HEAD ? 0.6 : 0.1) * scaleStep;
      this.prev[i].x -= vx * weight * scaleStep + sx;
      this.prev[i].y -= vy * weight * scaleStep + sy;
      this.prev[i].z -= vz * weight * scaleStep;
    }
  }

  public step(
    dt: number,
    pillars: PillarObstacle[],
    time: number,
    windDirX: number,
    windDirZ: number,
    onPillarBounce?: (x: number, y: number, z: number, speed: number) => void
  ): void {
    const dt2 = dt * dt;
    const blend = this.poseBlend;
    const s = this.scale;

    // 1. Verlet integration
    for (let i = 0; i < NODE_COUNT; i++) {
      const p = this.pos[i];
      const pr = this.prev[i];

      let vx = (p.x - pr.x) * this.drag;
      let vy = (p.y - pr.y) * this.drag;
      let vz = (p.z - pr.z) * this.drag;

      // Clamp extreme velocities so constraints stay explosive-free
      const maxStep = 0.55;
      const stepSq = vx * vx + vy * vy + vz * vz;
      if (stepSq > maxStep * maxStep) {
        const inv = maxStep / Math.sqrt(stepSq);
        vx *= inv;
        vy *= inv;
        vz *= inv;
      }

      pr.copy(p);

      // Gravity fades out as active pose control takes over
      const gravFactor = 1 - blend * 0.92;
      p.x += vx;
      p.y += vy + this.gravity * gravFactor * dt2;
      p.z += vz;

      // Active ragdoll PD pose pull
      if (blend > 0.001) {
        const stiffness = blend * (i === BONE.PELVIS || i === BONE.CHEST ? 0.62 : 0.48);
        const t = this.target[i];
        p.x += (t.x - p.x) * stiffness;
        p.y += (t.y - p.y) * stiffness;
        p.z += (t.z - p.z) * stiffness;
      }
    }

    // 2. Constraint relaxation (4 iterations)
    for (let iter = 0; iter < 4; iter++) {
      for (let k = 0; k < this.links.length; k++) {
        const link = this.links[k];
        const pa = this.pos[link.a];
        const pb = this.pos[link.b];
        _tmp.subVectors(pb, pa);
        const dist = _tmp.length();
        if (dist < 0.0001) continue;
        // Soft cross-brace links (index >= 13) have lower stiffness
        const stiff = k >= 13 ? 0.28 : 0.92;
        const diff = ((dist - link.len) / dist) * 0.5 * stiff;
        const ox = _tmp.x * diff;
        const oy = _tmp.y * diff;
        const oz = _tmp.z * diff;
        pa.x += ox;
        pa.y += oy;
        pa.z += oz;
        pb.x -= ox;
        pb.y -= oy;
        pb.z -= oz;
      }

      // Ground & arena boundary collisions
      for (let i = 0; i < NODE_COUNT; i++) {
        const p = this.pos[i];
        const pr = this.prev[i];
        const rad = NODE_RADIUS[i] * s;

        if (p.y < rad) {
          const vy = p.y - pr.y;
          p.y = rad;
          // Bounce softly on hard ragdoll slams
          if (vy < -0.09 && blend < 0.4) {
            pr.y = p.y + vy * 0.32;
          } else {
            pr.y = p.y;
          }
          // Ground friction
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
          // Reflect outward velocity when ragdolling
          if (blend < 0.4) {
            const vx = p.x - pr.x;
            const vz = p.z - pr.z;
            const vn = vx * nx + vz * nz;
            if (vn > 0) {
              pr.x = p.x - (vx - 1.45 * vn * nx) * 0.8;
              pr.z = p.z - (vz - 1.45 * vn * nz) * 0.8;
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
            if (blend < 0.4 && iter === 0 && i === BONE.CHEST && onPillarBounce) {
              const vx = p.x - pr.x;
              const vz = p.z - pr.z;
              const speed = Math.hypot(vx, vz) / Math.max(dt, 0.001);
              if (speed > 4.5) {
                onPillarBounce(p.x, p.y, p.z, speed);
              }
            }
          }
        }
      }
    }

    // 3. Flowing scarf ribbon physics
    if (this.hasScarf) {
      const anchor = this.pos[BONE.NECK];
      this.scarfPos[0].copy(anchor);
      this.scarfPrev[0].copy(anchor);
      for (let i = 1; i < this.scarfPos.length; i++) {
        const sp = this.scarfPos[i];
        const spr = this.scarfPrev[i];
        const vx = (sp.x - spr.x) * 0.92;
        const vy = (sp.y - spr.y) * 0.92;
        const vz = (sp.z - spr.z) * 0.92;
        spr.copy(sp);
        const flutter = Math.sin(time * 8.5 + i * 1.15) * 0.55;
        sp.x += vx + (windDirX * 1.8 + flutter * 0.7) * dt2;
        sp.y += vy + (-6.5 + Math.cos(time * 6.2 + i) * 0.9) * dt2;
        sp.z += vz + (windDirZ * 1.8 + flutter * 0.4) * dt2;
      }
      for (let iter = 0; iter < 3; iter++) {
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
          if (b.y < 0.08) b.y = 0.08;
        }
      }
    }
  }
}

/**
 * Generates an anatomical martial-arts pose in world space for the target node array.
 */
export function writeMartialPose(
  out: THREE.Vector3[],
  rootX: number,
  rootY: number,
  rootZ: number,
  yaw: number,
  scale: number,
  state: {
    anim:
      | 'idle'
      | 'run'
      | 'dodge'
      | 'guard'
      | 'parry'
      | 'light1'
      | 'light2'
      | 'light3'
      | 'heavy1'
      | 'rising_fang'
      | 'meteor_breaker'
      | 'phantom_thrust'
      | 'riposte'
      | 'ultimate'
      | 'enemy_windup'
      | 'enemy_slash'
      | 'stagger'
      | 'exhausted'
      | 'victory';
    t: number; // elapsed time or normalized 0..1 phase
    speedRatio: number;
    time: number;
    isBrute?: boolean;
  }
): void {
  const s = scale;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // Transform local (lx, ly, lz) where +Z is forward, +X is right-hand?
  // With Three.js right-handed coords: facing (sinY, 0, cosY), right is (cosY, 0, -sinY)
  // Wait: cross(forward(sin,0,cos), up(0,1,0)) = (-cos, 0, sin) -> screen right when behind is (-cos, 0, sin)
  const setLocal = (idx: number, lx: number, ly: number, lz: number) => {
    const wx = rootX + (-lx * cosY + lz * sinY) * s;
    const wy = rootY + ly * s;
    const wz = rootZ + (lx * sinY + lz * cosY) * s;
    out[idx].set(wx, wy, wz);
  };

  // Base breathing martial stance
  const breath = Math.sin(state.time * 2.8) * 0.025;
  let hipY = 0.88 + breath;
  let leanZ = 0.06;
  let twistX = 0;

  let lShX = -0.22, lShY = 1.32, lShZ = 0.06;
  let lElX = -0.34, lElY = 1.07, lElZ = 0.22;
  let lHaX = -0.26, lHaY = 1.02, lHaZ = 0.44;

  let rShX = 0.22, rShY = 1.32, rShZ = 0.06;
  let rElX = 0.36, rElY = 1.06, rElZ = 0.16;
  let rHaX = 0.32, rHaY = 0.96, rHaZ = 0.42;

  let lKnX = -0.15, lKnY = 0.47, lKnZ = 0.16;
  let lFtX = -0.17, lFtY = 0.08, lFtZ = 0.18;
  let rKnX = 0.15, rKnY = 0.47, rKnZ = -0.06;
  let rFtX = 0.17, rFtY = 0.08, rFtZ = -0.22;

  const p = state.t;

  if (state.anim === 'run') {
    const cyc = state.time * (9.5 + state.speedRatio * 4.5);
    const sp = Math.min(1, state.speedRatio);
    const bob = Math.abs(Math.sin(cyc)) * 0.07 * sp;
    hipY = 0.86 + bob;
    leanZ = 0.22 * sp;
    const stride = Math.sin(cyc) * 0.42 * sp;
    const liftL = Math.max(0, Math.cos(cyc)) * 0.22 * sp;
    const liftR = Math.max(0, -Math.cos(cyc)) * 0.22 * sp;

    lKnZ = stride * 0.72 + 0.14;
    lFtZ = stride - 0.08;
    lFtY = 0.08 + liftL;
    lKnY = 0.46 + liftL * 0.55;

    rKnZ = -stride * 0.72 + 0.14;
    rFtZ = -stride - 0.08;
    rFtY = 0.08 + liftR;
    rKnY = 0.46 + liftR * 0.55;

    // Counter-swing arms with blade drawn back stylishly
    lShZ = 0.16 - stride * 0.15;
    lElX = -0.36;
    lElY = 1.05;
    lElZ = 0.32 - stride * 0.28;
    lHaX = -0.28;
    lHaY = 1.08;
    lHaZ = 0.52 - stride * 0.32;

    rElX = 0.38;
    rElY = 1.08;
    rElZ = -0.05 + stride * 0.25;
    rHaX = 0.42;
    rHaY = 0.94;
    rHaZ = -0.18 + stride * 0.22;
    twistX = stride * 0.1;
  } else if (state.anim === 'dodge') {
    const roll = Math.sin(p * Math.PI);
    hipY = 0.58 - roll * 0.14;
    leanZ = 0.55;
    lFtZ = -0.35;
    rFtZ = -0.1;
    lFtY = 0.24;
    rFtY = 0.18;
    lHaX = -0.35;
    lHaY = 0.95;
    lHaZ = 0.35;
    rHaX = 0.38;
    rHaY = 0.95;
    rHaZ = -0.12;
  } else if (state.anim === 'guard') {
    hipY = 0.76;
    leanZ = -0.04;
    lShZ = 0.12;
    lElX = -0.24;
    lElY = 1.18;
    lElZ = 0.38;
    lHaX = -0.08;
    lHaY = 1.24;
    lHaZ = 0.58;
    rHaX = 0.34;
    rHaY = 1.12;
    rHaZ = 0.16;
    rElX = 0.42;
    rElY = 1.02;
    rElZ = 0.0;
    lFtZ = 0.3;
    rFtZ = -0.34;
  } else if (state.anim === 'parry') {
    hipY = 0.8;
    leanZ = 0.14;
    // Left shield punches forward sharply while blade snaps across
    lElX = -0.2;
    lElY = 1.22;
    lElZ = 0.5;
    lHaX = 0.05;
    lHaY = 1.28;
    lHaZ = 0.82;
    rHaX = 0.48;
    rHaY = 1.38;
    rHaZ = 0.12;
    lFtZ = 0.34;
    rFtZ = -0.32;
  } else if (state.anim === 'light1') {
    const sw = Math.min(1, Math.max(0, (p - 0.18) / 0.35));
    const ease = sw * sw * (3 - 2 * sw);
    const arc = THREE.MathUtils.lerp(-1, 1, ease);
    hipY = 0.8;
    leanZ = 0.24 * Math.sin(p * Math.PI);
    twistX = -arc * 0.16;
    rElX = THREE.MathUtils.lerp(0.55, -0.18, ease);
    rElY = 1.22;
    rElZ = THREE.MathUtils.lerp(-0.15, 0.55, ease);
    rHaX = THREE.MathUtils.lerp(0.72, -0.45, ease);
    rHaY = THREE.MathUtils.lerp(1.24, 1.14, ease);
    rHaZ = THREE.MathUtils.lerp(0.08, 0.72, ease);
    lHaX = -0.32;
    lHaY = 1.02;
    lHaZ = -0.1;
    lFtZ = 0.38;
    rFtZ = -0.32;
  } else if (state.anim === 'light2') {
    const sw = Math.min(1, Math.max(0, (p - 0.18) / 0.36));
    const ease = sw * sw * (3 - 2 * sw);
    hipY = 0.82;
    leanZ = 0.26 * Math.sin(p * Math.PI);
    twistX = THREE.MathUtils.lerp(-0.16, 0.16, ease);
    rElX = THREE.MathUtils.lerp(-0.26, 0.52, ease);
    rElY = THREE.MathUtils.lerp(1.0, 1.38, ease);
    rElZ = THREE.MathUtils.lerp(0.32, 0.36, ease);
    rHaX = THREE.MathUtils.lerp(-0.48, 0.62, ease);
    rHaY = THREE.MathUtils.lerp(0.92, 1.56, ease);
    rHaZ = THREE.MathUtils.lerp(0.45, 0.42, ease);
    lFtZ = -0.25;
    rFtZ = 0.42;
  } else if (state.anim === 'light3') {
    const sw = Math.min(1, Math.max(0, (p - 0.15) / 0.5));
    hipY = 0.86 + Math.sin(p * Math.PI) * 0.22;
    leanZ = 0.22;
    const ang = sw * Math.PI * 2;
    rElX = Math.sin(ang) * 0.45;
    rElY = 1.24;
    rElZ = Math.cos(ang) * 0.4;
    rHaX = Math.sin(ang) * 0.78;
    rHaY = 1.22;
    rHaZ = Math.cos(ang) * 0.72;
    lHaX = -Math.sin(ang) * 0.42;
    lHaY = 1.1;
    lHaZ = -Math.cos(ang) * 0.36;
  } else if (state.anim === 'heavy1' || state.anim === 'meteor_breaker') {
    const wind = Math.min(1, p / 0.36);
    const slam = Math.min(1, Math.max(0, (p - 0.36) / 0.22));
    if (p < 0.36) {
      hipY = 0.92 + wind * 0.18;
      leanZ = -0.18 * wind;
      rElX = 0.26;
      rElY = 1.62 + wind * 0.18;
      rElZ = -0.05;
      rHaX = 0.12;
      rHaY = 1.98 + wind * 0.16;
      rHaZ = -0.24;
      lHaX = -0.14;
      lHaY = 1.84;
      lHaZ = -0.1;
    } else {
      hipY = THREE.MathUtils.lerp(1.06, 0.7, slam);
      leanZ = THREE.MathUtils.lerp(-0.18, 0.48, slam);
      rElX = 0.18;
      rElY = THREE.MathUtils.lerp(1.75, 0.88, slam);
      rElZ = THREE.MathUtils.lerp(-0.02, 0.56, slam);
      rHaX = 0.08;
      rHaY = THREE.MathUtils.lerp(2.05, 0.62, slam);
      rHaZ = THREE.MathUtils.lerp(-0.18, 0.88, slam);
      lHaX = -0.35;
      lHaY = 0.95;
      lHaZ = -0.15;
    }
    lFtZ = 0.42;
    rFtZ = -0.36;
  } else if (state.anim === 'rising_fang') {
    const up = Math.min(1, Math.max(0, (p - 0.22) / 0.26));
    hipY = THREE.MathUtils.lerp(0.68, 1.08, up);
    leanZ = THREE.MathUtils.lerp(0.32, -0.14, up);
    rElX = 0.18;
    rElY = THREE.MathUtils.lerp(0.76, 1.66, up);
    rElZ = THREE.MathUtils.lerp(0.28, 0.48, up);
    rHaX = 0.14;
    rHaY = THREE.MathUtils.lerp(0.56, 2.02, up);
    rHaZ = THREE.MathUtils.lerp(0.42, 0.66, up);
  } else if (state.anim === 'phantom_thrust' || state.anim === 'riposte') {
    const thrust = Math.min(1, Math.max(0, (p - 0.18) / 0.24));
    hipY = 0.72;
    leanZ = THREE.MathUtils.lerp(-0.08, 0.48, thrust);
    rElX = 0.18;
    rElY = 1.24;
    rElZ = THREE.MathUtils.lerp(-0.18, 0.54, thrust);
    rHaX = 0.06;
    rHaY = 1.26;
    rHaZ = THREE.MathUtils.lerp(-0.28, 0.94, thrust);
    lHaX = -0.44;
    lHaY = 1.1;
    lHaZ = -0.22;
    lFtZ = 0.48;
    rFtZ = -0.44;
  } else if (state.anim === 'ultimate') {
    const spin = p * Math.PI * 6;
    hipY = 0.92 + Math.sin(p * Math.PI) * 0.42;
    leanZ = 0.18;
    rElX = Math.sin(spin) * 0.46;
    rElY = 1.26;
    rElZ = Math.cos(spin) * 0.46;
    rHaX = Math.sin(spin) * 0.84;
    rHaY = 1.22;
    rHaZ = Math.cos(spin) * 0.84;
    lHaX = -Math.sin(spin) * 0.58;
    lHaY = 1.22;
    lHaZ = -Math.cos(spin) * 0.58;
  } else if (state.anim === 'enemy_windup') {
    // High dramatic overhead/side telegraph so player can read & parry!
    const w = Math.min(1, p);
    hipY = 0.88 + w * 0.14;
    leanZ = -0.22 * w;
    twistX = 0.14 * w;
    rElX = 0.46;
    rElY = 1.56 + w * 0.18;
    rElZ = -0.18;
    rHaX = 0.52;
    rHaY = 1.88 + w * 0.18;
    rHaZ = -0.34;
    lFtZ = 0.28;
    rFtZ = -0.32;
    if (state.isBrute) {
      lHaX = 0.2;
      lHaY = 1.82 + w * 0.16;
      lHaZ = -0.28;
    }
  } else if (state.anim === 'enemy_slash') {
    const sl = Math.min(1, p);
    hipY = 0.78;
    leanZ = THREE.MathUtils.lerp(-0.2, 0.42, sl);
    rElX = THREE.MathUtils.lerp(0.42, -0.12, sl);
    rElY = THREE.MathUtils.lerp(1.62, 0.92, sl);
    rElZ = THREE.MathUtils.lerp(-0.1, 0.55, sl);
    rHaX = THREE.MathUtils.lerp(0.45, -0.26, sl);
    rHaY = THREE.MathUtils.lerp(1.9, 0.78, sl);
    rHaZ = THREE.MathUtils.lerp(-0.18, 0.82, sl);
    lFtZ = 0.36;
    rFtZ = -0.3;
  } else if (state.anim === 'stagger') {
    // Kneeling / open wide vulnerable posture after Parry!
    const sway = Math.sin(state.time * 10) * 0.04;
    hipY = 0.68;
    leanZ = -0.12;
    rElX = 0.48 + sway;
    rElY = 1.02;
    rElZ = -0.22;
    rHaX = 0.62 + sway;
    rHaY = 0.94;
    rHaZ = -0.36;
    lElX = -0.44 - sway;
    lElY = 1.04;
    lElZ = -0.16;
    lHaX = -0.56 - sway;
    lHaY = 0.96;
    lHaZ = -0.26;
    lFtZ = 0.3;
    rFtZ = -0.26;
  } else if (state.anim === 'exhausted') {
    const pant = Math.sin(state.time * 7.2) * 0.045;
    hipY = 0.74 + pant * 0.5;
    leanZ = 0.32;
    lHaX = -0.22;
    lHaY = 0.72;
    lHaZ = 0.28;
    rHaX = 0.24;
    rHaY = 0.72;
    rHaZ = 0.24;
  } else if (state.anim === 'victory') {
    const breathV = Math.sin(state.time * 2.4) * 0.025;
    hipY = 0.94 + breathV;
    leanZ = -0.06;
    // Raise weapon heroically toward the sky while resting shield hand at hip
    rElX = 0.32;
    rElY = 1.62 + breathV;
    rElZ = 0.14;
    rHaX = 0.24;
    rHaY = 2.02 + breathV;
    rHaZ = 0.18;
    lElX = -0.34;
    lElY = 1.08;
    lElZ = 0.04;
    lHaX = -0.22;
    lHaY = 0.94;
    lHaZ = 0.14;
    lFtZ = 0.18;
    rFtZ = -0.18;
  }

  const chestY = hipY + 0.44;
  const chestZ = leanZ * 0.7;
  const neckY = chestY + 0.16;
  const neckZ = leanZ * 0.95;
  const headY = neckY + 0.2;
  const headZ = leanZ * 1.1;

  setLocal(BONE.PELVIS, 0, hipY, 0);
  setLocal(BONE.CHEST, twistX, chestY, chestZ);
  setLocal(BONE.NECK, twistX * 1.1, neckY, neckZ);
  setLocal(BONE.HEAD, twistX * 1.1, headY, headZ);

  setLocal(BONE.SH_L, lShX + twistX, lShY - (0.88 - hipY) * 0.9, lShZ + chestZ * 0.7);
  setLocal(BONE.EL_L, lElX + twistX, lElY - (0.88 - hipY) * 0.85, lElZ + chestZ * 0.6);
  setLocal(BONE.HA_L, lHaX + twistX, lHaY - (0.88 - hipY) * 0.8, lHaZ + chestZ * 0.6);

  setLocal(BONE.SH_R, rShX + twistX, rShY - (0.88 - hipY) * 0.9, rShZ + chestZ * 0.7);
  setLocal(BONE.EL_R, rElX + twistX, rElY - (0.88 - hipY) * 0.85, rElZ + chestZ * 0.6);
  setLocal(BONE.HA_R, rHaX + twistX, rHaY - (0.88 - hipY) * 0.8, rHaZ + chestZ * 0.6);

  setLocal(BONE.KN_L, lKnX, lKnY, lKnZ);
  setLocal(BONE.FT_L, lFtX, lFtY, lFtZ);
  setLocal(BONE.KN_R, rKnX, rKnY, rKnZ);
  setLocal(BONE.FT_R, rFtX, rFtY, rFtZ);
}
