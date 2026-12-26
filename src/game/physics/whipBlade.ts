import * as THREE from 'three';

/** Links of the blade; there is one point more than links. */
export const WHIP_LINKS = 21;
/** Seconds the tip runs behind the hand, in a full swing and hanging loose. */
const LAG_SWUNG = 0.095;
const LAG_LOOSE = 0.24;
const MEMORY = 24;
const STEP = 1 / 60;
const FLOOR = 0.025;

const _dir = new THREE.Vector3();
const _flat = new THREE.Vector3();

/**
 * A sword of thin spring steel. Every part of it points where the hand pointed a moment ago, later the further out,
 * so a swing runs down the blade as a wave and cracks at the tip. Left alone it falls to the ground in an arc.
 */
export class WhipBlade {
  public readonly pos = Array.from({ length: WHIP_LINKS + 1 }, () => new THREE.Vector3());
  /** 0 = hanging, 1 = stretched by the swing. */
  public pull = 0;
  private readonly heading = Array.from({ length: MEMORY }, () => new THREE.Vector3(0, 1, 0));
  private readonly lastHand = new THREE.Vector3();
  private time = 0;
  private fresh = true;

  constructor(private readonly length: number) {}

  public reset(): void {
    this.fresh = true;
  }

  /** Direction of the hand `ago` seconds before now. */
  private headingAt(ago: number, out: THREE.Vector3): THREE.Vector3 {
    const k = Math.min(MEMORY - 1.001, ago / STEP);
    const i = Math.floor(k);
    return out.lerpVectors(this.heading[i], this.heading[i + 1], k - i);
  }

  /** One step of the simulation, a sixtieth of a second. */
  public step(hand: THREE.Vector3, dir: THREE.Vector3, floor = 0): void {
    if (this.fresh) {
      for (const h of this.heading) h.copy(dir);
      this.lastHand.copy(hand);
      this.pull = 0;
      this.fresh = false;
    }
    this.time += STEP;
    const turn = this.heading[0].angleTo(dir) / STEP;
    const travel = Math.min(12, this.lastHand.distanceTo(hand) / STEP);
    this.lastHand.copy(hand);
    const oldest = this.heading.pop()!;
    this.heading.unshift(oldest.copy(dir));

    const wanted = THREE.MathUtils.smoothstep(turn + travel * 0.7, 2.5, 9);
    this.pull += (wanted - this.pull) * (wanted > this.pull ? 0.42 : 0.07);

    const loose = 1 - this.pull;
    const link = this.length / WHIP_LINKS;
    this.pos[0].copy(hand);
    for (let i = 1; i <= WHIP_LINKS; i++) {
      const s = i / WHIP_LINKS;
      this.headingAt(THREE.MathUtils.lerp(LAG_LOOSE, LAG_SWUNG, this.pull) * s, _dir);
      if (_dir.lengthSq() < 0.05) _dir.copy(dir); // Halfway between two opposite directions
      _dir.normalize();
      const fall = loose * THREE.MathUtils.smoothstep(s, -0.1, 0.75);
      const sway = loose * s * 0.16;
      _dir.x += Math.sin(this.time * 2.1 - s * 5) * sway;
      _dir.z += Math.cos(this.time * 1.7 - s * 4.2) * sway;
      _dir.multiplyScalar(1 - fall * 0.86);
      _dir.y -= fall;
      if (_dir.lengthSq() < 1e-4) _dir.y = -1;
      _dir.normalize().multiplyScalar(link);
      const from = this.pos[i - 1];
      const low = floor + FLOOR;
      if (from.y + _dir.y < low) {
        // Lies along the ground, the way it was already going
        const dy = Math.min(link, Math.max(-link, low - from.y));
        _flat.set(_dir.x, 0, _dir.z);
        if (_flat.lengthSq() < 1e-5 && i > 1) _flat.set(from.x - this.pos[i - 2].x, 0, from.z - this.pos[i - 2].z);
        if (_flat.lengthSq() < 1e-5) _flat.set(dir.x, 0, dir.z);
        if (_flat.lengthSq() < 1e-5) _flat.set(1, 0, 0);
        _flat.normalize().multiplyScalar(Math.sqrt(Math.max(0, link * link - dy * dy)));
        _dir.set(_flat.x, dy, _flat.z);
      }
      this.pos[i].addVectors(from, _dir);
    }
  }
}
