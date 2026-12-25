import * as THREE from 'three';
import { Fighter } from '../entities/player';
import { BONE } from '../physics/ragdoll';
import { stageLight } from './stageLight';

/** Rings alive at once, and how long each one runs. */
export const RIPPLES = 16;
export const RIPPLE_LIFE = 1.7;

/** What the sea shader needs to know about whoever walks on it. */
export const waterUniforms = {
  /** x, z, time of birth, strength */
  uRipples: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0)) },
  /** x, z, how firmly the foot presses on the water 0..1 */
  uFeet: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, 0)) },
};

let next = 0;

/** The fighters stand on the sea itself on this stage. */
export const onWater = (): boolean => stageLight.stage === 'ocean';

export function ripple(x: number, z: number, strength: number): void {
  waterUniforms.uRipples.value[next].set(x, z, stageLight.uniforms.uTime.value, strength);
  next = (next + 1) % RIPPLES;
}

const FEET = [BONE.FT_L, BONE.FT_R];
const STRIDE = 0.8;
const STILL_EVERY = 1.5;

/** Follows both fighters' feet over the water: rings under every step and slow ones while they stand. */
export class Wading {
  private readonly last = Array.from({ length: 4 }, () => ({ x: 0, z: 0, wet: false }));
  private readonly rested = [0, 0.7];

  /** `onStep` hears each step with its speed over the water. */
  public update(fighters: readonly Fighter[], dt: number, onStep: (x: number, z: number, speed: number) => void): void {
    if (!onWater()) return;
    fighters.forEach((f, side) => {
      const speed = Math.hypot(f.vx, f.vz);
      let stepped = false;
      FEET.forEach((node, k) => {
        const p = f.ragdoll.pos[node];
        const foot = this.last[side * 2 + k];
        const press = THREE.MathUtils.clamp(1 - (p.y - 0.14) / 0.16, 0, 1);
        waterUniforms.uFeet.value[side * 2 + k].set(p.x, p.z, press);
        const wet = press > 0.35;
        if (wet && (!foot.wet || Math.hypot(p.x - foot.x, p.z - foot.z) > STRIDE)) {
          foot.x = p.x;
          foot.z = p.z;
          stepped = true;
          ripple(p.x, p.z, Math.min(0.85, 0.35 + speed * 0.08));
          if (speed > 0.8) onStep(p.x, p.z, speed);
        }
        foot.wet = wet;
      });
      this.rested[side] = stepped ? 0 : this.rested[side] + dt;
      if (this.rested[side] > STILL_EVERY && !f.airborne) {
        this.rested[side] = 0;
        ripple(f.x, f.z, 0.4);
      }
    });
  }
}
