import * as THREE from 'three';

/** How a chain hangs, chosen by a word in its name (`dyn_<name>_<index>`). */
interface Feel {
  match: RegExp;
  /** Pull towards the modelled shape, per second. */
  stiffness: number;
  gravity: number;
  /** Speed lost to the air, per second. */
  drag: number;
  /** Share of the fighter's own movement the cloth simply goes along with. */
  follow: number;
  /** Furthest one link turns away from the modelled shape, in radians. */
  bend: number;
  /** Stays behind the body even in fast turns. */
  behind?: boolean;
}

const FEELS: Feel[] = [
  { match: /cape|cloak|mantle|coat|tail/i, stiffness: 6, gravity: 13, drag: 5, follow: 0.72, bend: 0.42, behind: true },
  { match: /scarf|ribbon|sash|knot|band/i, stiffness: 3, gravity: 7, drag: 3.6, follow: 0.4, bend: 0.8 },
  { match: /hair|pony|braid|plume|crest|mane/i, stiffness: 8, gravity: 5, drag: 4.5, follow: 0.5, bend: 0.5 },
  { match: /skirt|tasset|flap|tabard|apron|hakama|hem/i, stiffness: 10, gravity: 6, drag: 5.5, follow: 0.55, bend: 0.6 },
];
const DEFAULT_FEEL: Feel = { match: /./, stiffness: 8, gravity: 5, drag: 4.5, follow: 0.5, bend: 0.6 };

/** Faster than this the cloth is carried along instead of being stretched out behind (blinks, round resets). */
const MAX_CARRY_SPEED = 7;

interface Capsule {
  a: THREE.Object3D;
  b: THREE.Object3D;
  /** Moves each end towards a third bone, to keep the torso capsules inside the shoulders. */
  mix: THREE.Object3D | null;
  radius: number;
  pa: THREE.Vector3;
  pb: THREE.Vector3;
}

interface Joint {
  bone: THREE.Object3D;
  restQ: THREE.Quaternion;
  /** Direction to the next joint in the bone's own space. */
  axis: THREE.Vector3;
  length: number;
  /** The far end of this bone. */
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  /** Collision radius per capsule, never more than the distance in the modelled pose. */
  radii: number[];
}

interface Chain {
  feel: Feel;
  phase: number;
  parent: THREE.Object3D;
  joints: Joint[];
}

const _head = new THREE.Vector3();
const _rest = new THREE.Vector3();
const _next = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _seg = new THREE.Vector3();
const _near = new THREE.Vector3();
const _shift = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _parentQ = new THREE.Quaternion();
const _q = new THREE.Quaternion();
const _turn = new THREE.Quaternion();

function nearestOnSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  _seg.subVectors(b, a);
  const len2 = _seg.lengthSq();
  const t = len2 > 1e-8 ? THREE.MathUtils.clamp(out.subVectors(p, a).dot(_seg) / len2, 0, 1) : 0;
  return out.copy(a).addScaledVector(_seg, t);
}

/** Capes, hair, scarves and skirts: bone chains named `dyn_<name>_0..n` plus `_end`, moved by a small Verlet solver. */
export class ClothChains {
  private readonly chains: Chain[] = [];
  private readonly capsules: Capsule[] = [];
  private readonly lastOrigin = new THREE.Vector3();
  private lastDt = 1 / 60;
  private time = 0;
  private settled = false;

  /** Call while the model stands in its bind pose with world matrices up to date. */
  constructor(model: THREE.Object3D, private readonly body: THREE.Object3D, private readonly scale: number) {
    const found = new Map<string, Map<number, THREE.Object3D>>();
    model.traverse((o) => {
      const m = /^dyn_(.+)_(\d+|end)$/.exec(o.name);
      if (!m) return;
      const links = found.get(m[1]) ?? new Map<number, THREE.Object3D>();
      links.set(m[2] === 'end' ? Infinity : Number(m[2]), o);
      found.set(m[1], links);
    });
    if (found.size === 0) return;

    this.buildCapsules(model);
    let phase = 0;
    for (const [name, links] of found) {
      const ordered = [...links.entries()].sort((p, q) => p[0] - q[0]).map(([, o]) => o);
      if (ordered.length < 2 || !ordered[0].parent) continue;
      const joints: Joint[] = [];
      for (let i = 0; i + 1 < ordered.length; i++) {
        const tip = ordered[i + 1].getWorldPosition(new THREE.Vector3());
        const length = tip.distanceTo(ordered[i].getWorldPosition(_head));
        if (length < 1e-4) continue;
        joints.push({
          bone: ordered[i],
          restQ: ordered[i].quaternion.clone(),
          axis: ordered[i + 1].position.clone().normalize(),
          length,
          pos: tip,
          prev: tip.clone(),
          radii: this.capsules.map((c) => Math.min(c.radius, tip.distanceTo(nearestOnSegment(tip, c.pa, c.pb, _near)) * 0.97)),
        });
      }
      if (joints.length === 0) continue;
      phase += 1.7;
      this.chains.push({ feel: FEELS.find((f) => f.match.test(name)) ?? DEFAULT_FEEL, phase, parent: ordered[0].parent, joints });
    }
  }

  private buildCapsules(model: THREE.Object3D): void {
    const bone = (n: string) => model.getObjectByName(`Bip01_${n}`);
    const add = (a: string, b: string, radius: number, mix?: string) => {
      const from = bone(a);
      const to = bone(b);
      if (from && to) {
        this.capsules.push({
          a: from, b: to, mix: (mix && bone(mix)) || null, radius: radius * this.scale, pa: new THREE.Vector3(), pb: new THREE.Vector3(),
        });
      }
    };
    for (const s of ['L', 'R']) {
      add(`${s}_Thigh`, `${s}_UpperArm`, 0.125, 'Neck');
      add(`${s}_Thigh`, `${s}_Calf`, 0.09);
      add(`${s}_Calf`, `${s}_Foot`, 0.065);
    }
    add('Neck', 'Head', 0.08);
    this.placeCapsules();
  }

  private placeCapsules(): void {
    for (const c of this.capsules) {
      c.pa.setFromMatrixPosition(c.a.matrixWorld);
      c.pb.setFromMatrixPosition(c.b.matrixWorld);
      if (c.mix) c.pb.lerp(_near.setFromMatrixPosition(c.mix.matrixWorld), 0.4);
    }
  }

  /** Runs after the skeleton is posed. `forward` is where the hips face. */
  public update(dt: number, forward: THREE.Vector3): void {
    if (this.chains.length === 0) return;
    this.placeCapsules();
    this.time += dt;

    // Blinks and round resets take the cloth with them
    _origin.setFromMatrixPosition(this.body.matrixWorld);
    _shift.subVectors(_origin, this.lastOrigin);
    this.lastOrigin.copy(_origin);
    const moved = _shift.length();
    const limit = MAX_CARRY_SPEED * dt;
    const swept = !this.settled || moved > 1 ? 1 : moved > limit && moved > 0.02 ? 1 - limit / moved : 0;

    const step = Math.min(dt, 1 / 30);
    const ratio = step > 0 ? Math.min(2, step / this.lastDt) : 0;
    _fwd.copy(forward);

    for (const chain of this.chains) {
      const { feel, joints } = chain;
      const carry = Math.max(swept, feel.follow);
      const keep = ratio * Math.exp(-feel.drag * step);
      chain.parent.updateWorldMatrix(true, false);
      chain.parent.matrixWorld.decompose(_near, _parentQ, _seg);
      joints.forEach((j, i) => {
        _head.copy(j.bone.position).applyMatrix4(j.bone.parent!.matrixWorld);
        _q.copy(_parentQ).multiply(j.restQ);
        _rest.copy(j.axis).applyQuaternion(_q);

        if (!this.settled) {
          j.pos.copy(_head).addScaledVector(_rest, j.length);
          j.prev.copy(j.pos);
        } else {
          j.pos.addScaledVector(_shift, carry);
          j.prev.addScaledVector(_shift, carry);
        }

        // Free flight, then the pull back to the modelled shape; the ends of a chain are looser than its root
        _next.copy(j.pos);
        if (step > 0) {
          _next.addScaledVector(_dir.subVectors(j.pos, j.prev), keep);
          _next.y -= feel.gravity * step * step;
          const sway = Math.sin(this.time * 1.7 + chain.phase + i * 0.6) * 0.35 * step * step;
          _next.x += sway;
          _next.z += sway * 0.7;
          const pull = 1 - Math.exp((-feel.stiffness * step) / (1 + i * 0.35));
          _next.lerp(_dir.copy(_head).addScaledVector(_rest, j.length), pull);
        }

        for (let pass = 0; pass < 2; pass++) {
          for (let c = 0; c < this.capsules.length; c++) {
            const cap = this.capsules[c];
            const r = j.radii[c];
            nearestOnSegment(_next, cap.pa, cap.pb, _near);
            _dir.subVectors(_next, _near);
            const d = _dir.length();
            if (d < r && d > 1e-5) _next.addScaledVector(_dir, (r - d) / d);
          }
          if (feel.behind) {
            const ahead = _dir.subVectors(_next, _origin).dot(_fwd);
            const most = Math.min(0.02, _dir.copy(_head).addScaledVector(_rest, j.length).sub(_origin).dot(_fwd) + 0.03);
            if (ahead > most) _next.addScaledVector(_fwd, most - ahead);
          }
          if (_next.y < 0.025) _next.y = 0.025;
          _dir.subVectors(_next, _head);
          const len = _dir.length();
          if (len < 1e-5) continue;
          _dir.divideScalar(len);
          const off = _dir.angleTo(_rest);
          if (off > feel.bend) _dir.lerpVectors(_rest, _dir, feel.bend / off).normalize();
          _next.copy(_head).addScaledVector(_dir, j.length);
        }

        if (step > 0) j.prev.copy(j.pos);
        j.pos.copy(_next);

        _dir.subVectors(_next, _head).normalize();
        _turn.setFromUnitVectors(_rest, _dir).multiply(_q); // World rotation of this link
        j.bone.quaternion.copy(_parentQ.invert()).multiply(_turn);
        j.bone.updateMatrix();
        j.bone.matrixWorld.multiplyMatrices(j.bone.parent!.matrixWorld, j.bone.matrix);
        _parentQ.copy(_turn);
      });
    }
    if (step > 0) this.lastDt = step;
    this.settled = true;
  }
}
