import * as THREE from 'three';
import { FIGHTER_PROFILES, FighterClass } from '../types';
import { BONE } from '../physics/ragdoll';

/**
 * Generates an anatomical martial-arts pose in world space with realistic
 * human swordsmanship (two-handed tsuka grip, proper blade pitch, edge alignment,
 * hip-driven cuts, and natural footwork).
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
    t: number;
    speedRatio: number;
    time: number;
    isBrute?: boolean;
    twoHanded?: boolean;
    fighterClass?: FighterClass;
    weaponDirOut?: THREE.Vector3;
    weaponEdgeOut?: THREE.Vector3;
  }
): void {
  const s = scale;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const twoHand = state.twoHanded !== false;

  const setLocal = (idx: number, lx: number, ly: number, lz: number) => {
    const wx = rootX + (-lx * cosY + lz * sinY) * s;
    const wy = rootY + ly * s;
    const wz = rootZ + (lx * sinY + lz * cosY) * s;
    out[idx].set(wx, wy, wz);
  };

  // Smooth step helper for natural acceleration / deceleration
  const ss = (x: number) => {
    const c = Math.max(0, Math.min(1, x));
    return c * c * (3 - 2 * c);
  };
  const lp = (a: number, b: number, t: number) => a + (b - a) * t;

  // Grounded Chūdan-no-kamae (Middle Guard) — natural human dueling posture
  const breath = Math.sin(state.time * 2.2) * 0.016;
  const sway = Math.sin(state.time * 1.15) * 0.018;
  let hipY = 0.89 + breath;
  let leanZ = 0.06;
  let twistX = sway * 0.45;

  // Right hand holds upper hilt near tsuba at center-right in front of navel/solar plexus
  let lShX = -0.22, lShY = 1.34, lShZ = 0.05;
  let lElX = -0.32, lElY = 1.11, lElZ = 0.25;
  let lHaX = -0.22, lHaY = 1.16, lHaZ = 0.44;

  let rShX = 0.22, rShY = 1.34, rShZ = 0.05;
  let rElX = 0.28, rElY = 1.12, rElZ = 0.22;
  let rHaX = twoHand ? 0.06 : 0.28;
  let rHaY = twoHand ? 1.07 + breath * 0.5 : 1.06 + breath * 0.5;
  let rHaZ = twoHand ? 0.41 : 0.27;

  // Blade local direction (grip -> tip) and cutting-edge normal (+Z on blade geometry)
  let wDx = twoHand ? -0.05 : -0.06;
  let wDy = twoHand ? 0.56 + breath * 0.4 : 0.14;
  let wDz = twoHand ? 0.82 : 0.99;

  // Edge faces forward/downward in Chūdan (ready to slice downward along the centerline)
  let wEx = 0;
  let wEy = -0.82;
  let wEz = 0.56;

  // Right foot forward in classic sword stance (for spear+shield: left foot slightly forward)
  let lKnX = -0.15, lKnY = 0.48, lKnZ = twoHand ? -0.08 : 0.16;
  let lFtX = -0.17, lFtY = 0.085, lFtZ = twoHand ? -0.24 : 0.22;
  let rKnX = 0.15, rKnY = 0.48, rKnZ = twoHand ? 0.16 : -0.06;
  let rFtX = 0.17, rFtY = 0.085, rFtZ = twoHand ? 0.22 : -0.24;

  const p = state.t;

  if (state.anim === 'run') {
    const cyc = state.time * (6.6 + state.speedRatio * 2.8);
    const sp = Math.min(1, state.speedRatio);
    const bob = Math.abs(Math.sin(cyc)) * 0.055 * sp;
    hipY = 0.86 + bob;
    leanZ = 0.18 * sp;
    const stride = Math.sin(cyc) * 0.39 * sp;
    const liftL = Math.max(0, Math.cos(cyc)) * 0.2 * sp;
    const liftR = Math.max(0, -Math.cos(cyc)) * 0.2 * sp;

    lKnZ = stride * 0.7 + 0.1;
    lFtZ = stride - 0.06;
    lFtY = 0.085 + liftL;
    lKnY = 0.47 + liftL * 0.52;

    rKnZ = -stride * 0.7 + 0.1;
    rFtZ = -stride - 0.06;
    rFtY = 0.085 + liftR;
    rKnY = 0.47 + liftR * 0.52;

    // Ready athletic carry — sword held diagonally across right flank forward, NEVER behind back
    if (twoHand) {
      rHaX = 0.18;
      rHaY = 1.04 + bob * 0.5;
      rHaZ = 0.38;
      rElX = 0.34;
      rElY = 1.1;
      rElZ = 0.14;
      wDx = 0.38;
      wDy = 0.44;
      wDz = 0.81;
      wEx = 0.22;
      wEy = -0.84;
      wEz = 0.49;
    } else {
      // Warden jogs with spear pointed forward & shield up
      rHaX = 0.28;
      rHaY = 1.04;
      rHaZ = 0.24;
      rElX = 0.36;
      rElY = 1.08;
      rElZ = 0.02;
      lHaX = -0.24;
      lHaY = 1.16;
      lHaZ = 0.46;
      lElX = -0.34;
      lElY = 1.12;
      lElZ = 0.28;
      wDx = -0.05;
      wDy = 0.22;
      wDz = 0.97;
      wEx = 0;
      wEy = -0.97;
      wEz = 0.22;
    }
    twistX = stride * 0.08;
  } else if (state.anim === 'dodge') {
    const roll = Math.sin(p * Math.PI);
    hipY = 0.62 - roll * 0.12;
    leanZ = 0.44;
    lFtZ = -0.34;
    rFtZ = 0.18;
    lFtY = 0.18;
    rFtY = 0.12;
    // Tuck weapon safely in front across ribs during combat sidestep
    rHaX = 0.24;
    rHaY = 0.98;
    rHaZ = 0.34;
    rElX = 0.38;
    rElY = 1.05;
    rElZ = 0.14;
    wDx = -0.58;
    wDy = 0.34;
    wDz = 0.74;
    wEx = 0;
    wEy = -0.88;
    wEz = 0.44;
    if (!twoHand) {
      lHaX = -0.28;
      lHaY = 1.04;
      lHaZ = 0.42;
    }
  } else if (state.anim === 'guard') {
    // Uke-nagashi: solid cross-diagonal two-handed ward catching steel on the forte
    hipY = 0.8;
    leanZ = -0.02;
    if (twoHand) {
      rHaX = -0.04;
      rHaY = 1.32;
      rHaZ = 0.42;
      rElX = 0.26;
      rElY = 1.18;
      rElZ = 0.26;
      wDx = 0.68;
      wDy = 0.64;
      wDz = 0.36;
      wEx = -0.24;
      wEy = 0.56;
      wEz = 0.79;
    } else {
      lHaX = -0.06;
      lHaY = 1.26;
      lHaZ = 0.56;
      lElX = -0.26;
      lElY = 1.18;
      lElZ = 0.34;
      rHaX = 0.32;
      rHaY = 1.14;
      rHaZ = 0.18;
      rElX = 0.4;
      rElY = 1.02;
      rElZ = -0.02;
      wDx = -0.14;
      wDy = 0.12;
      wDz = 0.98;
      wEx = 0;
      wEy = -0.98;
      wEz = 0.12;
    }
    rFtZ = 0.32;
    lFtZ = -0.34;
  } else if (state.anim === 'parry') {
    // Suriage deflection beat: sharp diagonal intercept driving upward-across centerline
    const beat = ss(Math.min(1, p * 2.2));
    hipY = 0.81;
    leanZ = 0.14;
    twistX = lp(0.14, -0.16, beat);
    if (twoHand) {
      rHaX = lp(-0.18, 0.22, beat);
      rHaY = lp(1.18, 1.48, beat);
      rHaZ = lp(0.38, 0.52, beat);
      rElX = lp(0.18, 0.34, beat);
      rElY = lp(1.12, 1.28, beat);
      rElZ = 0.26;
      wDx = lp(-0.56, 0.36, beat);
      wDy = lp(0.62, 0.84, beat);
      wDz = lp(0.55, 0.4, beat);
      wEx = lp(0.4, -0.35, beat);
      wEy = 0.24;
      wEz = 0.88;
    } else {
      lHaX = 0.04;
      lHaY = 1.32;
      lHaZ = 0.68;
      lElX = -0.22;
      lElY = 1.22;
      lElZ = 0.44;
      rHaX = 0.34;
      rHaY = 1.2;
      rHaZ = 0.22;
      wDx = -0.12;
      wDy = 0.22;
      wDz = 0.96;
      wEx = 0;
      wEy = -0.96;
      wEz = 0.22;
    }
    rFtZ = 0.36;
    lFtZ = -0.32;
  } else if (state.anim === 'light1') {
    // Kesa-giri: authentic two-handed high-right to low-left diagonal cut
    if (p < 0.34) {
      const w = ss(p / 0.34);
      hipY = lp(0.89, 0.94, w);
      leanZ = lp(0.06, -0.09, w);
      twistX = lp(0, 0.24, w);
      rHaX = lp(0.06, 0.3, w);
      rHaY = lp(1.07, 1.62, w);
      rHaZ = lp(0.41, 0.2, w);
      rElX = lp(0.28, 0.42, w);
      rElY = lp(1.12, 1.48, w);
      rElZ = lp(0.22, 0.12, w);
      wDx = lp(-0.05, 0.22, w);
      wDy = lp(0.56, 0.82, w);
      wDz = lp(0.82, -0.52, w);
      wEx = lp(0, -0.2, w);
      wEy = lp(-0.82, 0.52, w);
      wEz = lp(0.56, 0.83, w);
      rFtZ = lp(0.22, 0.3, w);
      lFtZ = -0.28;
    } else if (p < 0.64) {
      const sw = ss((p - 0.34) / 0.3);
      hipY = lp(0.94, 0.78, sw);
      leanZ = lp(-0.09, 0.24, sw);
      twistX = lp(0.24, -0.22, sw);
      rHaX = lp(0.3, -0.28, sw);
      rHaY = lp(1.62, 0.94, sw);
      rHaZ = lp(0.2, 0.54, sw);
      rElX = lp(0.42, -0.04, sw);
      rElY = lp(1.48, 1.06, sw);
      rElZ = lp(0.12, 0.34, sw);
      wDx = lp(0.22, -0.52, sw);
      wDy = lp(0.82, -0.24, sw);
      wDz = lp(-0.52, 0.82, sw);
      // Edge slices cleanly forward-down-left
      wEx = -0.62;
      wEy = -0.68;
      wEz = 0.38;
      rFtZ = lp(0.3, 0.42, sw);
      lFtZ = -0.34;
    } else {
      const rec = ss((p - 0.64) / 0.36);
      hipY = lp(0.78, 0.84, rec);
      leanZ = lp(0.24, 0.14, rec);
      twistX = lp(-0.22, -0.1, rec);
      rHaX = lp(-0.28, -0.18, rec);
      rHaY = lp(0.94, 0.98, rec);
      rHaZ = lp(0.54, 0.46, rec);
      rElX = -0.02;
      rElY = 1.08;
      rElZ = 0.3;
      wDx = lp(-0.52, -0.38, rec);
      wDy = lp(-0.24, 0.08, rec);
      wDz = lp(0.82, 0.92, rec);
      wEx = -0.4;
      wEy = -0.78;
      wEz = 0.42;
      rFtZ = 0.38;
      lFtZ = -0.32;
    }
  } else if (state.anim === 'light2') {
    // Gyaku-kesa: crisp low-left to high-right diagonal return slash
    if (p < 0.3) {
      const w = ss(p / 0.3);
      hipY = lp(0.84, 0.78, w);
      leanZ = lp(0.1, 0.18, w);
      twistX = lp(-0.08, -0.26, w);
      rHaX = lp(-0.18, -0.36, w);
      rHaY = lp(0.98, 0.88, w);
      rHaZ = lp(0.46, 0.24, w);
      rElX = -0.12;
      rElY = 1.02;
      rElZ = 0.24;
      wDx = lp(-0.38, -0.74, w);
      wDy = lp(0.08, -0.32, w);
      wDz = lp(0.92, 0.58, w);
      wEx = 0.52;
      wEy = 0.68;
      wEz = 0.52;
      rFtZ = 0.3;
      lFtZ = -0.28;
    } else if (p < 0.64) {
      const sw = ss((p - 0.3) / 0.34);
      hipY = lp(0.78, 0.88, sw);
      leanZ = lp(0.18, 0.2, sw);
      twistX = lp(-0.26, 0.24, sw);
      rHaX = lp(-0.36, 0.34, sw);
      rHaY = lp(0.88, 1.44, sw);
      rHaZ = lp(0.24, 0.52, sw);
      rElX = lp(-0.12, 0.44, sw);
      rElY = lp(1.02, 1.28, sw);
      rElZ = lp(0.24, 0.28, sw);
      wDx = lp(-0.74, 0.56, sw);
      wDy = lp(-0.32, 0.54, sw);
      wDz = lp(0.58, 0.62, sw);
      // Edge flipped upward-right!
      wEx = 0.58;
      wEy = 0.72;
      wEz = 0.36;
      rFtZ = 0.4;
      lFtZ = -0.32;
    } else {
      const rec = ss((p - 0.64) / 0.36);
      hipY = lp(0.88, 0.86, rec);
      leanZ = lp(0.2, 0.1, rec);
      twistX = lp(0.24, 0.1, rec);
      rHaX = lp(0.34, 0.22, rec);
      rHaY = lp(1.44, 1.26, rec);
      rHaZ = lp(0.52, 0.42, rec);
      rElX = 0.36;
      rElY = 1.2;
      rElZ = 0.24;
      wDx = lp(0.56, 0.24, rec);
      wDy = lp(0.54, 0.58, rec);
      wDz = lp(0.62, 0.77, rec);
      wEx = 0.35;
      wEy = 0.45;
      wEz = 0.82;
      rFtZ = 0.34;
      lFtZ = -0.3;
    }
  } else if (state.anim === 'light3') {
    // Ichimonji / Do-giri: heavy hip-driven horizontal cleave (NO impossible 360° arm spin!)
    if (p < 0.36) {
      const w = ss(p / 0.36);
      hipY = lp(0.86, 0.82, w);
      leanZ = lp(0.08, -0.06, w);
      twistX = lp(0, 0.36, w);
      rHaX = lp(0.18, 0.46, w);
      rHaY = lp(1.18, 1.24, w);
      rHaZ = lp(0.4, 0.08, w);
      rElX = lp(0.32, 0.54, w);
      rElY = 1.2;
      rElZ = lp(0.22, -0.06, w);
      wDx = lp(0.24, 0.86, w);
      wDy = lp(0.5, 0.16, w);
      wDz = lp(0.82, -0.48, w);
      wEx = -0.48;
      wEy = 0.04;
      wEz = 0.87;
      rFtZ = 0.26;
      lFtZ = -0.34;
    } else if (p < 0.66) {
      const sw = ss((p - 0.36) / 0.3);
      hipY = lp(0.82, 0.76, sw);
      leanZ = lp(-0.06, 0.28, sw);
      twistX = lp(0.36, -0.34, sw);
      const arc = lp(-0.95, 1.38, sw);
      rHaX = Math.sin(arc) * -0.42 + 0.06;
      rHaY = 1.18;
      rHaZ = Math.cos(arc) * 0.48 + 0.08;
      rElX = lp(0.54, -0.1, sw);
      rElY = 1.16;
      rElZ = lp(-0.06, 0.36, sw);
      wDx = lp(0.86, -0.84, sw);
      wDy = lp(0.16, -0.04, sw);
      wDz = lp(-0.48, 0.54, sw);
      // Edge slices dead-level left-across!
      wEx = -0.9;
      wEy = 0;
      wEz = 0.44;
      rFtZ = 0.48;
      lFtZ = -0.38;
    } else {
      const rec = ss((p - 0.66) / 0.34);
      hipY = lp(0.76, 0.84, rec);
      leanZ = lp(0.28, 0.12, rec);
      twistX = lp(-0.34, -0.12, rec);
      rHaX = lp(-0.34, -0.16, rec);
      rHaY = 1.12;
      rHaZ = lp(0.2, 0.38, rec);
      rElX = -0.12;
      rElY = 1.14;
      rElZ = 0.26;
      wDx = lp(-0.84, -0.38, rec);
      wDy = lp(-0.04, 0.28, rec);
      wDz = lp(0.54, 0.88, rec);
      wEx = -0.5;
      wEy = -0.4;
      wEz = 0.76;
      rFtZ = 0.38;
      lFtZ = -0.32;
    }
  } else if (state.anim === 'heavy1' || state.anim === 'meteor_breaker') {
    // Jōdan-no-kamae: committed two-handed high overhead vertical cleave
    if (p < 0.42) {
      const w = ss(p / 0.42);
      hipY = lp(0.89, 1.0, w);
      leanZ = lp(0.06, -0.18, w);
      rHaX = lp(0.06, 0.04, w);
      rHaY = lp(1.07, 1.88, w);
      rHaZ = lp(0.41, -0.02, w);
      rElX = lp(0.28, 0.26, w);
      rElY = lp(1.12, 1.62, w);
      rElZ = lp(0.22, 0.08, w);
      wDx = 0;
      wDy = lp(0.56, 0.76, w);
      wDz = lp(0.82, -0.64, w);
      wEx = 0;
      wEy = lp(-0.82, 0.64, w);
      wEz = lp(0.56, 0.76, w);
      rFtZ = 0.32;
      lFtZ = -0.36;
    } else if (p < 0.64) {
      const slam = ss((p - 0.42) / 0.22);
      hipY = lp(1.0, 0.72, slam);
      leanZ = lp(-0.18, 0.4, slam);
      rHaX = 0.02;
      rHaY = lp(1.88, 0.78, slam);
      rHaZ = lp(-0.02, 0.62, slam);
      rElX = 0.2;
      rElY = lp(1.62, 0.96, slam);
      rElZ = lp(0.08, 0.4, slam);
      wDx = 0;
      wDy = lp(0.76, -0.32, slam);
      wDz = lp(-0.64, 0.94, slam);
      wEx = 0;
      wEy = -0.94;
      wEz = -0.32;
      rFtZ = 0.48;
      lFtZ = -0.4;
    } else {
      const rec = ss((p - 0.64) / 0.36);
      hipY = lp(0.72, 0.85, rec);
      leanZ = lp(0.4, 0.14, rec);
      rHaX = 0.04;
      rHaY = lp(0.78, 1.0, rec);
      rHaZ = lp(0.62, 0.44, rec);
      rElX = 0.24;
      rElY = lp(0.96, 1.08, rec);
      rElZ = 0.28;
      wDx = 0;
      wDy = lp(-0.32, 0.26, rec);
      wDz = lp(0.94, 0.96, rec);
      wEx = 0;
      wEy = -0.96;
      wEz = 0.26;
      rFtZ = 0.36;
      lFtZ = -0.32;
    }
  } else if (state.anim === 'rising_fang') {
    // Kiri-age: low grounded coil exploding upward along centerline
    if (p < 0.32) {
      const w = ss(p / 0.32);
      hipY = lp(0.86, 0.68, w);
      leanZ = lp(0.08, 0.3, w);
      rHaX = lp(0.06, 0.22, w);
      rHaY = lp(1.07, 0.66, w);
      rHaZ = lp(0.41, 0.3, w);
      rElX = 0.3;
      rElY = 0.86;
      rElZ = 0.22;
      wDx = 0.14;
      wDy = lp(0.56, -0.58, w);
      wDz = lp(0.82, 0.8, w);
      wEx = 0;
      wEy = 0.8;
      wEz = 0.58;
      rFtZ = 0.34;
      lFtZ = -0.32;
    } else if (p < 0.66) {
      const up = ss((p - 0.32) / 0.34);
      hipY = lp(0.68, 1.04, up);
      leanZ = lp(0.3, -0.1, up);
      rHaX = lp(0.22, 0.04, up);
      rHaY = lp(0.66, 1.82, up);
      rHaZ = lp(0.3, 0.44, up);
      rElX = 0.22;
      rElY = lp(0.86, 1.56, up);
      rElZ = 0.3;
      wDx = lp(0.14, 0, up);
      wDy = lp(-0.58, 0.84, up);
      wDz = lp(0.8, 0.54, up);
      wEx = 0;
      wEy = 0.54;
      wEz = -0.84;
      rFtZ = 0.38;
      lFtZ = -0.3;
    } else {
      const rec = ss((p - 0.66) / 0.34);
      hipY = lp(1.04, 0.89, rec);
      leanZ = lp(-0.1, 0.08, rec);
      rHaX = 0.04;
      rHaY = lp(1.82, 1.24, rec);
      rHaZ = 0.42;
      wDx = 0;
      wDy = lp(0.84, 0.58, rec);
      wDz = lp(0.54, 0.81, rec);
      wEx = 0;
      wEy = -0.81;
      wEz = 0.58;
    }
  } else if (state.anim === 'phantom_thrust' || state.anim === 'riposte') {
    // Tsuki: crisp horizontal lunge thrust — blade DEAD LEVEL straight toward opponent!
    if (p < 0.28) {
      const w = ss(p / 0.28);
      hipY = lp(0.86, 0.78, w);
      leanZ = lp(0.06, -0.06, w);
      rHaX = lp(0.06, 0.14, w);
      rHaY = lp(1.07, 1.18, w);
      rHaZ = lp(0.41, 0.08, w);
      rElX = 0.3;
      rElY = 1.14;
      rElZ = lp(0.22, -0.14, w);
      wDx = 0;
      wDy = 0.05;
      wDz = 0.99;
      wEx = 0;
      wEy = -0.99;
      wEz = 0.05;
      rFtZ = 0.28;
      lFtZ = -0.34;
    } else if (p < 0.62) {
      const tr = ss((p - 0.28) / 0.34);
      hipY = lp(0.78, 0.72, tr);
      leanZ = lp(-0.06, 0.36, tr);
      rHaX = twoHand ? 0.04 : 0.16;
      rHaY = 1.24;
      rHaZ = lp(0.08, 0.8, tr);
      rElX = twoHand ? 0.18 : 0.22;
      rElY = 1.24;
      rElZ = lp(-0.14, 0.52, tr);
      wDx = 0;
      wDy = 0.03;
      wDz = 1.0;
      wEx = 0;
      wEy = -1.0;
      wEz = 0.03;
      if (!twoHand) {
        lHaX = -0.36;
        lHaY = 1.12;
        lHaZ = 0.14;
      }
      rFtZ = 0.56;
      lFtZ = -0.46;
    } else {
      const rec = ss((p - 0.62) / 0.38);
      hipY = lp(0.72, 0.86, rec);
      leanZ = lp(0.36, 0.08, rec);
      rHaX = twoHand ? 0.06 : 0.22;
      rHaY = lp(1.24, 1.12, rec);
      rHaZ = lp(0.8, 0.42, rec);
      rElX = 0.26;
      rElY = 1.14;
      rElZ = lp(0.52, 0.22, rec);
      wDx = 0;
      wDy = lp(0.03, 0.46, rec);
      wDz = lp(1.0, 0.88, rec);
      wEx = 0;
      wEy = -0.88;
      wEz = 0.46;
      rFtZ = 0.36;
      lFtZ = -0.32;
    }
  } else if (state.anim === 'ultimate') {
    const cls = state.fighterClass ?? 'ronin';
    const arch = FIGHTER_PROFILES[cls].ultimateArchetype;
    if (arch === 'iajutsu') {
      // MOONBREAKER IAJUTSU: deep coiled battōjutsu crouch -> lightning wide horizontal draw -> still follow-through!
      if (p < 0.38) {
        const w = ss(p / 0.38);
        hipY = lp(0.89, 0.62, w);
        leanZ = lp(0.06, 0.36, w);
        twistX = lp(0, -0.38, w);
        rHaX = lp(0.06, -0.32, w);
        rHaY = lp(1.07, 0.86, w);
        rHaZ = lp(0.41, 0.28, w);
        rElX = lp(0.28, -0.02, w);
        rElY = lp(1.12, 0.98, w);
        rElZ = lp(0.22, 0.26, w);
        wDx = lp(-0.05, -0.78, w);
        wDy = lp(0.56, 0.04, w);
        wDz = lp(0.82, -0.62, w);
        wEx = -0.3;
        wEy = 0.0;
        wEz = 0.95;
        rFtZ = 0.44;
        lFtZ = -0.44;
      } else if (p < 0.56) {
        const draw = ss((p - 0.38) / 0.18);
        hipY = lp(0.62, 0.72, draw);
        leanZ = lp(0.36, 0.26, draw);
        twistX = lp(-0.38, 0.4, draw);
        rHaX = lp(-0.32, 0.46, draw);
        rHaY = lp(0.86, 1.14, draw);
        rHaZ = lp(0.28, 0.22, draw);
        rElX = lp(-0.02, 0.5, draw);
        rElY = 1.12;
        rElZ = lp(0.26, 0.02, draw);
        wDx = lp(-0.78, 0.92, draw);
        wDy = lp(0.04, 0.06, draw);
        wDz = lp(-0.62, -0.38, draw);
        wEx = 0.45;
        wEy = 0;
        wEz = 0.89;
        rFtZ = 0.56;
        lFtZ = -0.48;
      } else {
        // Heroic dead-still iajutsu follow-through while delayed echo slices detonate!
        const rec = ss((p - 0.56) / 0.44);
        hipY = lp(0.72, 0.8, rec);
        leanZ = lp(0.26, 0.12, rec);
        twistX = lp(0.4, 0.24, rec);
        rHaX = lp(0.46, 0.34, rec);
        rHaY = lp(1.14, 1.06, rec);
        rHaZ = lp(0.22, 0.32, rec);
        rElX = 0.42;
        rElY = 1.12;
        rElZ = 0.12;
        wDx = lp(0.92, 0.78, rec);
        wDy = lp(0.06, -0.14, rec);
        wDz = lp(-0.38, 0.6, rec);
        wEx = 0.36;
        wEy = -0.4;
        wEz = 0.84;
        rFtZ = 0.46;
        lFtZ = -0.4;
      }
    } else if (arch === 'cleave') {
      // CRIMSON WORLD CLEAVE: soaring skyward apex holding 6.2m odachi overhead -> catastrophic ground slam!
      if (p < 0.38) {
        const rise = ss(p / 0.38);
        hipY = lp(0.89, 1.48, rise);
        leanZ = lp(0.06, -0.22, rise);
        twistX = 0;
        rHaX = 0.02;
        rHaY = lp(1.07, 2.28, rise);
        rHaZ = lp(0.41, -0.12, rise);
        rElX = 0.2;
        rElY = lp(1.12, 1.98, rise);
        rElZ = 0.04;
        wDx = 0;
        wDy = lp(0.56, 0.94, rise);
        wDz = lp(0.82, -0.34, rise);
        wEx = 0;
        wEy = lp(-0.82, 0.34, rise);
        wEz = lp(0.56, 0.94, rise);
        lKnY = lp(0.48, 0.96, rise);
        lFtY = lp(0.085, 0.62, rise);
        rKnY = lp(0.48, 1.06, rise);
        rFtY = lp(0.085, 0.74, rise);
      } else if (p < 0.52) {
        const cleave = ss((p - 0.38) / 0.14);
        hipY = lp(1.48, 0.68, cleave);
        leanZ = lp(-0.22, 0.46, cleave);
        rHaX = 0.02;
        rHaY = lp(2.28, 0.74, cleave);
        rHaZ = lp(-0.12, 0.68, cleave);
        rElX = 0.2;
        rElY = lp(1.98, 0.92, cleave);
        rElZ = 0.42;
        wDx = 0;
        wDy = lp(0.94, -0.36, cleave);
        wDz = lp(-0.34, 0.93, cleave);
        wEx = 0;
        wEy = -0.93;
        wEz = -0.36;
        rFtZ = 0.52;
        lFtZ = -0.44;
      } else {
        const rec = ss((p - 0.52) / 0.48);
        hipY = lp(0.68, 0.84, rec);
        leanZ = lp(0.46, 0.16, rec);
        rHaX = 0.04;
        rHaY = lp(0.74, 0.98, rec);
        rHaZ = lp(0.68, 0.46, rec);
        rElX = 0.24;
        rElY = lp(0.92, 1.08, rec);
        rElZ = 0.3;
        wDx = 0;
        wDy = lp(-0.36, 0.18, rec);
        wDz = lp(0.93, 0.98, rec);
        wEx = 0;
        wEy = -0.98;
        wEz = 0.18;
        rFtZ = 0.42;
        lFtZ = -0.36;
      }
    } else if (arch === 'phalanx') {
      // SOLAR PHALANX: brace shield & spear skyward summoning halo -> sharp forward command thrust!
      if (p < 0.34) {
        const raise = ss(p / 0.34);
        hipY = lp(0.89, 0.84, raise);
        leanZ = lp(0.06, -0.1, raise);
        rHaX = lp(0.28, 0.34, raise);
        rHaY = lp(1.06, 1.72, raise);
        rHaZ = lp(0.27, 0.22, raise);
        rElX = 0.38;
        rElY = lp(1.12, 1.44, raise);
        rElZ = 0.12;
        lHaX = -0.1;
        lHaY = 1.24;
        lHaZ = 0.54;
        wDx = 0.08;
        wDy = lp(0.14, 0.96, raise);
        wDz = lp(0.99, 0.24, raise);
        wEx = 0;
        wEy = -0.24;
        wEz = 0.96;
        rFtZ = -0.28;
        lFtZ = 0.38;
      } else {
        const cmd = ss(Math.min(1, (p - 0.34) / 0.2));
        hipY = 0.8;
        leanZ = lp(-0.1, 0.26, cmd);
        rHaX = lp(0.34, 0.2, cmd);
        rHaY = lp(1.72, 1.28, cmd);
        rHaZ = lp(0.22, 0.72, cmd);
        rElX = lp(0.38, 0.28, cmd);
        rElY = lp(1.44, 1.22, cmd);
        rElZ = 0.38;
        lHaX = -0.22;
        lHaY = 1.2;
        lHaZ = 0.52;
        wDx = 0;
        wDy = lp(0.96, 0.08, cmd);
        wDz = lp(0.24, 0.99, cmd);
        wEx = 0;
        wEy = -0.99;
        wEz = 0.08;
        rFtZ = -0.26;
        lFtZ = 0.42;
      }
    } else {
      // BREAKER — TITAN EARTHSHAKER: deep charge -> soaring overhead hammer meteor slam!
      if (p < 0.28) {
        const coil = ss(p / 0.28);
        hipY = lp(0.89, 0.68, coil);
        leanZ = lp(0.06, 0.28, coil);
        rHaX = 0.06;
        rHaY = lp(1.07, 1.56, coil);
        rHaZ = lp(0.41, 0.04, coil);
        wDx = 0;
        wDy = lp(0.56, 0.72, coil);
        wDz = lp(0.82, -0.68, coil);
        wEx = 0;
        wEy = 0.68;
        wEz = 0.72;
      } else if (p < 0.44) {
        const jump = ss((p - 0.28) / 0.16);
        hipY = lp(0.68, 1.62, jump);
        leanZ = lp(0.28, -0.26, jump);
        rHaX = 0.04;
        rHaY = lp(1.56, 2.38, jump);
        rHaZ = lp(0.04, -0.14, jump);
        wDx = 0;
        wDy = lp(0.72, 0.88, jump);
        wDz = lp(-0.68, -0.46, jump);
        wEx = 0;
        wEy = 0.46;
        wEz = 0.88;
        lKnY = lp(0.48, 1.15, jump);
        lFtY = lp(0.085, 0.8, jump);
        rKnY = lp(0.48, 1.15, jump);
        rFtY = lp(0.085, 0.8, jump);
      } else if (p < 0.54) {
        const smash = ss((p - 0.44) / 0.1);
        hipY = lp(1.62, 0.64, smash);
        leanZ = lp(-0.26, 0.5, smash);
        rHaX = 0.02;
        rHaY = lp(2.38, 0.68, smash);
        rHaZ = lp(-0.14, 0.72, smash);
        wDx = 0;
        wDy = lp(0.88, -0.4, smash);
        wDz = lp(-0.46, 0.91, smash);
        wEx = 0;
        wEy = -0.91;
        wEz = -0.4;
        rFtZ = 0.5;
        lFtZ = -0.42;
      } else {
        const rec = ss((p - 0.54) / 0.46);
        hipY = lp(0.64, 0.82, rec);
        leanZ = lp(0.5, 0.16, rec);
        rHaX = 0.04;
        rHaY = lp(0.68, 0.94, rec);
        rHaZ = lp(0.72, 0.48, rec);
        wDx = 0;
        wDy = lp(-0.4, 0.14, rec);
        wDz = lp(0.91, 0.99, rec);
        wEx = 0;
        wEy = -0.99;
        wEz = 0.14;
      }
    }
  } else if (state.anim === 'enemy_windup') {
    const w = ss(Math.min(1, p));
    hipY = lp(0.89, 0.98, w);
    leanZ = -0.18 * w;
    twistX = 0.22 * w;
    rHaX = lp(0.08, 0.24, w);
    rHaY = lp(1.12, 1.8, w);
    rHaZ = lp(0.4, -0.06, w);
    rElX = 0.36;
    rElY = 1.56 + w * 0.12;
    rElZ = 0.04;
    wDx = lp(0, 0.2, w);
    wDy = lp(0.56, 0.8, w);
    wDz = lp(0.82, -0.56, w);
    wEx = 0;
    wEy = 0.56;
    wEz = 0.82;
    rFtZ = 0.3;
    lFtZ = -0.34;
  } else if (state.anim === 'enemy_slash') {
    const sl = ss(Math.min(1, p));
    hipY = lp(0.92, 0.78, sl);
    leanZ = lp(-0.18, 0.34, sl);
    twistX = lp(0.22, -0.22, sl);
    rHaX = lp(0.24, -0.24, sl);
    rHaY = lp(1.8, 0.88, sl);
    rHaZ = lp(-0.06, 0.56, sl);
    rElX = lp(0.36, 0.06, sl);
    rElY = lp(1.56, 1.04, sl);
    rElZ = lp(0.04, 0.36, sl);
    wDx = lp(0.2, -0.44, sl);
    wDy = lp(0.8, -0.28, sl);
    wDz = lp(-0.56, 0.85, sl);
    wEx = -0.4;
    wEy = -0.84;
    wEz = 0.32;
    rFtZ = 0.42;
    lFtZ = -0.34;
  } else if (state.anim === 'stagger') {
    const swayS = Math.sin(state.time * 9) * 0.035;
    hipY = 0.72;
    leanZ = -0.14;
    rElX = 0.44 + swayS;
    rElY = 1.06;
    rElZ = -0.1;
    rHaX = 0.5 + swayS;
    rHaY = 0.94;
    rHaZ = 0.14;
    wDx = 0.42;
    wDy = -0.68;
    wDz = 0.6;
    wEx = 0;
    wEy = -0.6;
    wEz = -0.68;
    lElX = -0.4 - swayS;
    lElY = 1.08;
    lElZ = -0.06;
    lHaX = -0.46 - swayS;
    lHaY = 0.96;
    lHaZ = 0.16;
    rFtZ = 0.28;
    lFtZ = -0.3;
  } else if (state.anim === 'exhausted') {
    const pant = Math.sin(state.time * 6.5) * 0.035;
    hipY = 0.76 + pant * 0.5;
    leanZ = 0.3;
    rHaX = 0.18;
    rHaY = 0.78;
    rHaZ = 0.32;
    wDx = 0.18;
    wDy = -0.78;
    wDz = 0.58;
    wEx = 0;
    wEy = -0.58;
    wEz = -0.78;
    lHaX = -0.22;
    lHaY = 0.78;
    lHaZ = 0.28;
  } else if (state.anim === 'victory') {
    // Dignified samurai / duelist rest stance — sword lowered diagonally at ease
    const breathV = Math.sin(state.time * 2.2) * 0.018;
    hipY = 0.92 + breathV;
    leanZ = -0.03;
    rHaX = 0.24;
    rHaY = 1.02 + breathV;
    rHaZ = 0.28;
    rElX = 0.34;
    rElY = 1.1;
    rElZ = 0.08;
    wDx = 0.44;
    wDy = 0.58;
    wDz = 0.68;
    wEx = 0.25;
    wEy = -0.76;
    wEz = 0.58;
    lElX = -0.32;
    lElY = 1.08;
    lElZ = 0.12;
    lHaX = -0.2;
    lHaY = 0.96;
    lHaZ = 0.28;
    rFtZ = 0.18;
    lFtZ = -0.18;
  }

  // Normalize local weapon direction vector
  const wdLen = Math.hypot(wDx, wDy, wDz) || 1;
  wDx /= wdLen;
  wDy /= wdLen;
  wDz /= wdLen;

  // Snap left hand onto the weapon hilt for authentic two-handed grip!
  const allowTwoHandSnap =
    twoHand &&
    state.anim !== 'stagger' &&
    state.anim !== 'exhausted' &&
    state.anim !== 'victory' &&
    state.anim !== 'dodge';

  if (allowTwoHandSnap) {
    const gripBack = state.isBrute ? 0.3 : 0.23;
    lHaX = rHaX - wDx * gripBack;
    lHaY = rHaY - wDy * gripBack;
    lHaZ = rHaZ - wDz * gripBack;
    // Place left elbow naturally outward/downward between left shoulder and grip hand
    lElX = (lShX + lHaX) * 0.5 - 0.14;
    lElY = (lShY + lHaY) * 0.5 - 0.14;
    lElZ = (lShZ + lHaZ) * 0.5 + 0.06;
  }

  // Output world-space weapon axis & cutting edge direction
  if (state.weaponDirOut) {
    state.weaponDirOut.set(-wDx * cosY + wDz * sinY, wDy, wDx * sinY + wDz * cosY).normalize();
  }
  if (state.weaponEdgeOut) {
    const ex = wEx, ey = wEy, ez = wEz;
    const weLen = Math.hypot(ex, ey, ez) || 1;
    const nx = ex / weLen;
    const ny = ey / weLen;
    const nz = ez / weLen;
    state.weaponEdgeOut.set(-nx * cosY + nz * sinY, ny, nx * sinY + nz * cosY).normalize();
  }

  const chestY = hipY + 0.45;
  const chestZ = leanZ * 0.7;
  const neckY = chestY + 0.16;
  const neckZ = leanZ * 0.95;
  const headY = neckY + 0.21;
  const headZ = leanZ * 1.1;

  setLocal(BONE.PELVIS, 0, hipY, 0);
  setLocal(BONE.CHEST, twistX, chestY, chestZ);
  setLocal(BONE.NECK, twistX * 1.1, neckY, neckZ);
  setLocal(BONE.HEAD, twistX * 1.1, headY, headZ);

  setLocal(BONE.SH_L, lShX + twistX, lShY - (0.9 - hipY) * 0.9, lShZ + chestZ * 0.7);
  setLocal(BONE.EL_L, lElX + twistX, lElY - (0.9 - hipY) * 0.85, lElZ + chestZ * 0.6);
  setLocal(BONE.HA_L, lHaX + twistX, lHaY - (0.9 - hipY) * 0.8, lHaZ + chestZ * 0.6);

  setLocal(BONE.SH_R, rShX + twistX, rShY - (0.9 - hipY) * 0.9, rShZ + chestZ * 0.7);
  setLocal(BONE.EL_R, rElX + twistX, rElY - (0.9 - hipY) * 0.85, rElZ + chestZ * 0.6);
  setLocal(BONE.HA_R, rHaX + twistX, rHaY - (0.9 - hipY) * 0.8, rHaZ + chestZ * 0.6);

  setLocal(BONE.KN_L, lKnX, lKnY, lKnZ);
  setLocal(BONE.FT_L, lFtX, lFtY, lFtZ);
  setLocal(BONE.KN_R, rKnX, rKnY, rKnZ);
  setLocal(BONE.FT_R, rFtX, rFtY, rFtZ);
}
