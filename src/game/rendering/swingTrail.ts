import * as THREE from 'three';
import { createSlashMaterial } from './vfxShaders';

/** Frames remembered, and sections drawn between two of them so that fast swings stay round. */
const FRAMES = 11;
const STEPS = 4;
const SECTIONS = (FRAMES - 1) * STEPS + 1;

const _p = new THREE.Vector3();

function curve(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number): THREE.Vector3 {
  const t2 = t * t;
  const t3 = t2 * t;
  return out.set(0, 0, 0)
    .addScaledVector(a, -0.5 * t3 + t2 - 0.5 * t)
    .addScaledVector(b, 1.5 * t3 - 2.5 * t2 + 1)
    .addScaledVector(c, -1.5 * t3 + 2 * t2 + 0.5 * t)
    .addScaledVector(d, 0.5 * t3 - 0.5 * t2);
}

/** Streak that follows the outer part of a blade, or a fist or foot: a bright cutting edge that frays as it ages. */
export class SwingTrail {
  public readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material = createSlashMaterial();
  private readonly history = Array.from({ length: FRAMES }, () => ({ base: new THREE.Vector3(), tip: new THREE.Vector3() }));
  private alpha = 0;

  constructor(color: number) {
    const indices: number[] = [];
    const slash = new Float32Array(SECTIONS * 4);
    for (let i = 0; i < SECTIONS; i++) {
      const age = i / (SECTIONS - 1);
      slash.set([age, 0, age, 1], i * 4);
      const a = i * 2;
      if (i < SECTIONS - 1) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SECTIONS * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aSlash', new THREE.BufferAttribute(slash, 2));
    this.geometry.setIndex(indices);
    this.material.uniforms.uColor.value.setHex(color);
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  public fade(active: boolean, colorHex: number, strength = 1): void {
    if (active) {
      if (this.alpha < 0.02) this.material.uniforms.uSeed.value = Math.random();
      this.material.uniforms.uColor.value.setHex(colorHex);
      this.alpha = Math.min(strength, this.alpha + 0.4 * strength);
    } else {
      this.alpha = Math.max(0, this.alpha - 0.1);
    }
  }

  public reset(at: THREE.Vector3): void {
    for (const h of this.history) {
      h.base.copy(at);
      h.tip.copy(at);
    }
    this.alpha = 0;
  }

  public push(base: THREE.Vector3, tip: THREE.Vector3): void {
    const oldest = this.history.pop()!;
    oldest.base.copy(base);
    oldest.tip.copy(tip);
    this.history.unshift(oldest);

    this.material.uniforms.uOpacity.value = this.alpha;
    this.mesh.visible = this.alpha > 0.02;
    if (!this.mesh.visible) return;
    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const h = this.history;
    for (let i = 0; i < SECTIONS; i++) {
      const k = Math.min(FRAMES - 2, Math.floor(i / STEPS));
      const t = i / STEPS - k;
      const [a, b, c, d] = [h[Math.max(0, k - 1)], h[k], h[k + 1], h[Math.min(FRAMES - 1, k + 2)]];
      curve(_p, a.base, b.base, c.base, d.base, t).toArray(attr.array, i * 6);
      curve(_p, a.tip, b.tip, c.tip, d.tip, t).toArray(attr.array, i * 6 + 3);
    }
    attr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
