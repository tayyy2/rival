import * as THREE from 'three';
import { MOVESETS } from '../animation/movesets';
import { knuckled, type Strike } from '../animation/poseTrack';
import type { Fighter } from '../entities/player';
import { getWeaponSpec } from '../weapons/definitions';
import { BONE } from './ragdoll';
import { WHIP_LINKS } from './whipBlade';

/** Limbs as [from, to, thickness in metres at scale 1]. */
const BODY: [number, number, number][] = [
  [BONE.PELVIS, BONE.CHEST, 0.19],
  [BONE.SH_L, BONE.SH_R, 0.14],
  [BONE.CHEST, BONE.HEAD, 0.13],
  [BONE.SH_L, BONE.EL_L, 0.08],
  [BONE.EL_L, BONE.HA_L, 0.07],
  [BONE.SH_R, BONE.EL_R, 0.08],
  [BONE.EL_R, BONE.HA_R, 0.07],
  [BONE.PELVIS, BONE.KN_L, 0.11],
  [BONE.KN_L, BONE.FT_L, 0.09],
  [BONE.PELVIS, BONE.KN_R, 0.11],
  [BONE.KN_R, BONE.FT_R, 0.09],
];
const SAMPLES = 14;
/** In-between positions checked per step, since a fast tip covers 25 cm in one. */
const SWEEP = 3;
const FIST_RADIUS = 0.09;
const SHIN_RADIUS = 0.08;
const SHOULDER_RADIUS = 0.12;
const DAGGER_RADIUS = 0.02;

/** A straight stretch of whatever does the hitting. */
interface Edge {
  from: THREE.Vector3;
  to: THREE.Vector3;
  radius: number;
}
const edge = (): Edge => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), radius: 0 });

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _p = new THREE.Vector3();

/** Node of the body that carries the blow of the current move. */
export function strikingNode(att: Fighter): number {
  const { strike } = att.ragdoll;
  if (strike === 'footL') return BONE.FT_L;
  if (strike === 'footR') return BONE.FT_R;
  if (strike === 'shoulder') return BONE.SH_L;
  return strike === 'left' || strike === 'shield' || strike === 'arm' ? BONE.HA_L : BONE.HA_R;
}

/** Limb from `a` to `b` and `more` metres beyond. */
function limb(out: Edge, a: THREE.Vector3, b: THREE.Vector3, more: number, radius: number): Edge {
  out.from.copy(a);
  out.to.subVectors(b, a).normalize().multiplyScalar(more).add(b);
  out.radius = radius;
  return out;
}

/** Writes the striking parts into `out` and returns how many there are. */
function strikingEdges(att: Fighter, out: [Edge, Edge]): number {
  const { ragdoll: body, scale } = att;
  const { pos, strike } = body;
  if (strike === 'footL') limb(out[0], pos[BONE.KN_L], pos[BONE.FT_L], 0.1 * scale, SHIN_RADIUS * scale);
  else if (strike === 'footR') limb(out[0], pos[BONE.KN_R], pos[BONE.FT_R], 0.1 * scale, SHIN_RADIUS * scale);
  else if (strike === 'shoulder') limb(out[0], pos[BONE.SH_L], pos[BONE.EL_L], 0, SHOULDER_RADIUS * scale);
  else if (strike === 'arm') limb(out[0], pos[BONE.EL_L], pos[BONE.HA_L], 0.08 * scale, FIST_RADIUS * scale);
  if (strike === 'footL' || strike === 'footR' || strike === 'arm' || strike === 'shoulder') return 1;

  const set = MOVESETS[att.fighterClass];
  const { bladeLength, shield = 0 } = getWeaponSpec(att.fighterClass);
  const hands = strike === 'both' ? ['R', 'L'] : strike === 'left' ? ['L'] : ['R'];
  hands.forEach((side, i) => {
    const hand = pos[side === 'L' ? BONE.HA_L : BONE.HA_R];
    if (knuckled(set.pair)) {
      const [more, radius] = set.pair === 'punch' ? [getWeaponSpec(att.fighterClass).bladeLength, DAGGER_RADIUS] : [0.08, FIST_RADIUS];
      limb(out[i], pos[side === 'L' ? BONE.EL_L : BONE.EL_R], hand, more * scale, radius * scale);
      return;
    }
    const dir = side === 'L' ? body.leftDir : body.weaponDir;
    out[i].from.copy(hand).addScaledVector(dir, (body.gripSlide - set.butt) * scale);
    out[i].to.copy(hand).addScaledVector(dir, (body.gripSlide + bladeLength) * scale);
    out[i].radius = 0;
  });
  if (strike !== 'shield') return hands.length;
  out[1].from.copy(pos[BONE.HA_L]);
  out[1].to.copy(pos[BONE.HA_L]);
  out[1].radius = shield * 0.4 * scale;
  return 2;
}

function distanceToLimb(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): number {
  const ax = b.x - a.x;
  const ay = b.y - a.y;
  const az = b.z - a.z;
  const len = ax * ax + ay * ay + az * az || 1;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * ax + (p.y - a.y) * ay + (p.z - a.z) * az) / len));
  return Math.hypot(p.x - a.x - ax * t, p.y - a.y - ay * t, p.z - a.z - az * t);
}

function distanceToBody(p: THREE.Vector3, def: Fighter): number {
  let best = Infinity;
  for (const [a, b, r] of BODY) {
    best = Math.min(best, distanceToLimb(p, def.ragdoll.pos[a], def.ragdoll.pos[b]) - r * def.scale);
  }
  return best;
}

/** Follows the weapon through a swing and remembers how close it has come to the rival. */
export class WeaponTrace {
  /** Metres between the weapon and the body at the closest moment so far, negative when it bites in. */
  public gap = Infinity;
  /** Where on the weapon that was. */
  public readonly point = new THREE.Vector3();
  private last: [Edge, Edge] = [edge(), edge()];
  private now: [Edge, Edge] = [edge(), edge()];
  /** Limb followed in the step before, null = nothing to sweep from yet. */
  private strike: Strike | null = null;
  /** Where every point of a whip blade was in the step before. */
  private whip: THREE.Vector3[] | null = null;

  public reset(): void {
    this.gap = Infinity;
    this.strike = null;
  }

  private note(gap: number, at: THREE.Vector3): void {
    if (gap >= this.gap) return;
    this.gap = gap;
    this.point.copy(at);
  }

  /** A limber blade is followed point by point, in the shape it really has. */
  private followWhip(points: THREE.Vector3[], def: Fighter, fresh: boolean): void {
    this.whip ??= points.map((p) => p.clone());
    const last = this.whip;
    if (fresh) last.forEach((p, i) => p.copy(points[i]));
    for (let s = 1; s <= SWEEP; s++) {
      for (let i = 0; i < WHIP_LINKS; i++) {
        _from.lerpVectors(last[i], points[i], s / SWEEP);
        _to.lerpVectors(last[i + 1], points[i + 1], s / SWEEP);
        this.note(distanceToBody(_from, def), _from);
        this.note(distanceToBody(_p.lerpVectors(_from, _to, 0.5), def), _p);
      }
      this.note(distanceToBody(_to, def), _to);
    }
    last.forEach((p, i) => p.copy(points[i]));
  }

  public follow(att: Fighter, def: Fighter): void {
    const { whip, strike } = att.ragdoll;
    if (whip && strike === 'right') {
      this.followWhip(whip.pos, def, this.strike !== strike);
      this.strike = strike;
      return;
    }
    const count = strikingEdges(att, this.now);
    const fresh = this.strike !== att.ragdoll.strike;
    this.strike = att.ragdoll.strike;
    for (let n = 0; n < count; n++) {
      const now = this.now[n];
      const last = fresh ? now : this.last[n];
      for (let s = 1; s <= SWEEP; s++) {
        _from.lerpVectors(last.from, now.from, s / SWEEP);
        _to.lerpVectors(last.to, now.to, s / SWEEP);
        for (let i = 0; i <= SAMPLES; i++) {
          _p.lerpVectors(_from, _to, i / SAMPLES);
          this.note(distanceToBody(_p, def) - now.radius, _p);
        }
      }
    }
    [this.last, this.now] = [this.now, this.last];
  }
}
