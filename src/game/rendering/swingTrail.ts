import * as THREE from 'three';

const SEGMENTS = 9;
const WHITE = new THREE.Color(0xffffff);

/** Short streak that follows the outer part of a blade, or a fist or foot. */
export class SwingTrail {
  public readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.MeshBasicMaterial;
  private readonly history = Array.from({ length: SEGMENTS }, () => ({ base: new THREE.Vector3(), tip: new THREE.Vector3() }));
  private alpha = 0;

  constructor(color: number) {
    const indices: number[] = [];
    for (let i = 0; i < SEGMENTS - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEGMENTS * 6), 3));
    // The arc fades with age and towards the hilt, like motion blur off the blade tip
    const fade = new Float32Array(SEGMENTS * 8).fill(1);
    for (let i = 0; i < SEGMENTS; i++) {
      fade[i * 8 + 3] = 0;
      fade[i * 8 + 7] = Math.pow(1 - i / (SEGMENTS - 1), 2) * 0.4;
    }
    this.geometry.setAttribute('color', new THREE.BufferAttribute(fade, 4));
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshBasicMaterial({
      color,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  public fade(active: boolean, colorHex: number, strength = 1): void {
    if (active) {
      this.material.color.setHex(colorHex).lerp(WHITE, 0.6);
      this.alpha = Math.min(0.82 * strength, this.alpha + 0.42 * strength);
    } else {
      this.alpha = Math.max(0, this.alpha - 0.11);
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

    this.material.opacity = this.alpha;
    this.mesh.visible = this.alpha > 0.02;
    if (!this.mesh.visible) return;
    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.history.forEach((h, i) => {
      h.base.toArray(attr.array, i * 6);
      h.tip.toArray(attr.array, i * 6 + 3);
    });
    attr.needsUpdate = true;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
