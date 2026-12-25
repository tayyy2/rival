import * as THREE from 'three';
import { ATTACK_DEFS, AttackDef, AttackKind, FIGHTER_CLASSES, FIGHTER_PROFILES, FighterClass, HeavyVariant } from '../types';
import { BONE } from '../physics/ragdoll';
import { contactTime } from '../combat/attack';
import { getAttackDef } from '../weapons/attacks';
import { BLINKS, writeBlink } from './blinks';
import { MANNERS, breathe, linger, weave } from './manners';
import { MOVESETS, Moveset } from './movesets';
import { ULTIMATE_MOVES } from './ultimateMoves';
import { getWeaponSpec } from '../weapons/definitions';
import {
  HitLevel, Planter, clearFloor, dressPair, ReactionInput, createPlanter, plantFeet, reactionFeet, writeBlockHit, writeGetup, writeHit,
  writeRecoil, writeStagger,
} from './reactions';
import { CH, GripState, LEFT, Pair, Pose, POSE_SIZE, PoseKey, PoseTrack, RIGHT, Strike, V3, applyKey, createPose, hump, knuckled, mixPose, smooth } from './poseTrack';

type Anim =
  | 'idle'
  | 'run'
  | 'dodge'
  | 'jump'
  | 'land'
  | 'blink'
  | 'air_light'
  | 'air_heavy'
  | HeavyVariant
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
  | 'throw'
  | 'throw_miss'
  | 'thrown'
  | 'hit'
  | 'getup'
  | 'block_hit'
  | 'recoil'
  | 'stagger'
  | 'exhausted'
  | 'victory';

const ATTACKS: ReadonlySet<string> = new Set<AttackKind>([
  'light1',
  'light2',
  'light3',
  'heavy1',
  'rising_fang',
  'meteor_breaker',
  'phantom_thrust',
  'riposte',
  'air_light',
  'air_heavy',
  'ultimate',
  'dash_heavy',
  'charged',
  'heavy_forward',
  'heavy_back',
  'heavy_side',
]);

const UPPER_ARM = 0.31;
const FOREARM = 0.29;
const ARM_REACH = 0.585;
const LEG = 0.45;
const LEG_REACH = 0.885;
const SHOULDER = 0.22;
const SPINE = 0.45;
const FOOT_Y = 0.085;
/** Point in the throw at which an empty grab turns into 'throw_miss'. */
const MISS_FROM = 0.25;

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

interface CompiledMoveset {
  set: Moveset;
  ready: Pose;
  carry: Pose;
  sprint: Pose;
  guard: Pose;
  tired: Pose;
  victory: Pose;
  parry: PoseTrack;
  throw: PoseTrack;
  cheer: PoseTrack | null;
  attacks: Record<AttackKind, PoseTrack>;
}

function compile(cls: FighterClass): CompiledMoveset {
  const set = MOVESETS[cls];
  const still = (key: PoseKey): Pose => {
    const p = createPose();
    p[CH.Y] = 0.86;
    applyKey(p, key);
    return p;
  };
  const ready = still(set.ready);
  const carry = still(set.carry);
  const blade = getWeaponSpec(cls).bladeLength;
  const attacks = Object.fromEntries(
    (Object.keys(ATTACK_DEFS) as AttackKind[]).map((kind) => {
      const def = getAttackDef(cls, kind);
      const air = kind.startsWith('air_');
      const swing = { mass: set.mass, blade, butt: set.butt, contact: contactTime(def), grounded: !air, pair: set.pair };
      return [kind, new PoseTrack(kind === 'ultimate' ? ULTIMATE_MOVES[cls] : set.attacks[kind], air ? carry : ready, ready, set.stance, def, kind === 'ultimate' ? null : swing)];
    })
  ) as Record<AttackKind, PoseTrack>;
  return {
    set,
    ready,
    carry,
    sprint: still(set.sprint),
    guard: still(set.guard),
    tired: still(set.tired),
    victory: still(set.victory),
    parry: new PoseTrack(set.parry, ready, ready, set.stance, null),
    throw: new PoseTrack(set.throw, ready, ready, set.stance, null),
    cheer: set.cheer ? new PoseTrack(set.cheer[1], ready, ready, set.stance, null) : null,
    attacks,
  };
}

const compiled = Object.fromEntries(FIGHTER_CLASSES.map((c) => [c, compile(c)])) as Record<FighterClass, CompiledMoveset>;

/** What the writer remembers per fighter so that changing animation never snaps. */
interface Memory {
  time: number;
  anim: Anim;
  t: number;
  x: number;
  z: number;
  /** Ground velocity in the fighter's own frame (right, forward), metres per second. */
  vx: number;
  vz: number;
  gait: number;
  /** Speeding up and slowing down in the fighter's own frame, m/s². */
  ax: number;
  az: number;
  current: Pose;
  from: Pose;
  blendStart: number;
  blendFor: number;
  startX: number;
  startZ: number;
  /** Time the current animation began, and which blow it answers. */
  since: number;
  hitSeq: number;
  planter: Planter;
  /** Extra metres the current blow is stretched towards the rival. */
  stretch: number;
  /** How far the swing has to come down to meet the rival, and over what length of weapon. */
  aimDrop: number;
  aimLever: number;
}

const memories = new WeakMap<THREE.Vector3[], Memory>();

/** Rough length of the reactions, for callers that jump straight into the middle of one. */
const REACTION_TIME: Partial<Record<Anim, number>> = { hit: 0.45, block_hit: 0.25, recoil: 0.42, stagger: 1.2, getup: 0.7 };

/** Seconds needed to flow from any pose into the given animation. */
function blendTime(anim: Anim): number {
  if (anim === 'hit' || anim === 'block_hit' || anim === 'recoil') return 0.035;
  if (anim === 'getup') return 0;
  if (anim === 'blink' || anim === 'parry' || anim === 'thrown') return 0.05;
  if (anim === 'jump' || anim === 'land' || anim === 'dodge' || anim === 'stagger' || anim.startsWith('throw')) return 0.08;
  if (ATTACKS.has(anim)) return 0.1;
  if (anim === 'victory') return 0.5;
  return anim === 'guard' ? 0.11 : 0.2;
}

const _pose = createPose();
const _carry = createPose();
const _foot: V3 = [0, 0, 0];
const _hip: V3 = [0, 0, 0];
const _chest: V3 = [0, 0, 0];
const _r: V3 = [0, 0, 0];
const _l: V3 = [0, 0, 0];
const _sr: V3 = [0, 0, 0];
const _sl: V3 = [0, 0, 0];
const _joint: V3 = [0, 0, 0];

/** Feet on the ground, before kicks lift them off it. */
function trackFeet(p: Pose, track: PoseTrack, sec: number, lunge: number): void {
  track.footAt('L', sec, lunge, _foot);
  for (let i = 0; i < 3; i++) p[CH.FL + i] = _foot[i];
  track.footAt('R', sec, lunge, _foot);
  for (let i = 0; i < 3; i++) p[CH.FR + i] = _foot[i];
}

function liftKicks(p: Pose): void {
  for (const [foot, kick, weight] of [[CH.FL, CH.KL, CH.WL], [CH.FR, CH.KR, CH.WR]]) {
    const w = p[weight];
    if (w <= 0) continue;
    for (let i = 0; i < 3; i++) p[foot + i] = lerp(p[foot + i], p[kick + i] + (i === 2 ? p[CH.Z] : 0), w);
  }
}

/** Commits more or less body to the blow, depending on where the rival will be when it lands. */
function stretchToTarget(p: Pose, mem: Memory, track: PoseTrack, sec: number, contact: number, lunge: number, dist: number, dt: number): void {
  if (sec < contact) {
    let want = 0;
    if (dist > 0 && track.reach > 0) {
      const left = Math.max(0, contact - Math.max(sec, 0)) * lunge;
      // Edge a hand deep in the body, not merely touching it
      want = clamp(dist - left - 0.1 - track.reach, -0.16, 0.42);
    }
    mem.stretch = dt < 0 || sec < 0.02 ? want : mem.stretch + (want - mem.stretch) * Math.min(1, dt * 16);
  }
  const more = mem.stretch * track.drive(sec);
  if (more === 0) return;
  p[CH.Z] += more * 0.8;
  p[CH.LN] += more * 0.28;
  p[CH.Y] -= Math.max(0, more) * 0.2;
  const front = p[CH.FL + 2] > p[CH.FR + 2] ? CH.FL : CH.FR;
  p[front + 2] += more * 0.75;
}

const _aim = createPose();

/** Turns the plane of the swing down onto a rival below or on the floor, or up to one in the air. */
function aimAtHeight(p: Pose, mem: Memory, track: PoseTrack, def: AttackDef, sec: number, left: number, dist: number, height: number, weapon: { blade: number; pair?: Pair }, grounded: boolean, dt: number): void {
  const contact = contactTime(def);
  track.sample(contact, _aim);
  const q = _aim;
  const strike = track.strikeOf(contact);
  const kick = strike === 'footL' ? CH.KL : strike === 'footR' ? CH.KR : -1;
  const { hand, d } = strike === 'left' || strike === 'arm' ? LEFT : RIGHT;
  const bare = kick >= 0 || strike === 'arm' || knuckled(weapon.pair);
  const blade = bare ? 0 : weapon.blade;
  const flat = Math.hypot(q[d], q[d + 2]) || 1e-3;
  if (sec < contact || dt < 0) {
    // Where the weapon would pass the rival, had nothing been changed
    const handX = q[hand];
    const handY = kick >= 0 ? q[kick + 1] + FOOT_Y : q[CH.Y] + SPINE * 0.97 + q[hand + 1];
    const handZ = q[CH.Z] + q[CH.LN] * 0.75 + q[hand + 2];
    const ahead = Math.max(0.35, dist - left) - handZ;
    const along = clamp((-handX * q[d] + ahead * q[d + 2]) / (flat * flat), 0, blade);
    const y = handY + q[d + 1] * along;
    // A lying body is a thin target, a standing one spans the whole trunk
    const lying = smooth((0.75 - height) / 0.35) * (grounded ? 1 : 0);
    const over = y - clamp(y, height - lerp(def.isLow ? 0.95 : 0.35, 0.06, lying), height + lerp(0.32, 0.08, lying));
    const want = clamp(over, -0.6, 1.5);
    const rate = dt < 0 ? 1 : Math.min(1, dt * 24);
    mem.aimDrop += (want - mem.aimDrop) * rate;
    mem.aimLever += (Math.max(0.45, along * flat) - mem.aimLever) * rate;
  }
  const w = hump(sec, contact - 0.14, contact - 0.012, def.activeEnd, def.activeEnd + 0.26);
  const drop = mem.aimDrop * w;
  if (Math.abs(drop) < 0.02) return;

  // Knees and back take the first share, the arms the next, the angle of the swing the rest
  const down = Math.max(0, drop);
  const crouch = grounded ? Math.min(0.3, down * (kick >= 0 ? 0.2 : 0.42)) : 0;
  p[CH.Y] -= crouch;
  if (kick >= 0) {
    p[kick + 1] = Math.max(0.02, p[kick + 1] - drop);
    return;
  }
  const fold = Math.min(0.24, down * 0.28);
  p[CH.LN] += fold;
  if (bare) {
    const rest = clamp(drop - crouch - fold * 0.3, -0.45, 0.6);
    p[hand + 1] -= rest;
    p[(hand === CH.R ? CH.L : CH.R) + 1] -= rest * 0.4;
    return;
  }
  const arms = clamp(drop * 0.3, -0.18, 0.24);
  p[CH.R + 1] -= arms;
  p[CH.L + 1] -= arms * 0.8;
  const turn = clamp(Math.atan((drop - crouch - fold * 0.3 - arms) / mem.aimLever), -0.6, 1.15);
  const kx = q[d + 2] / flat;
  const kz = -q[d] / flat;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  for (const o of [CH.D, CH.E, CH.LD, CH.LE]) {
    const x = p[o];
    const y = p[o + 1];
    const z = p[o + 2];
    const k = (kx * x + kz * z) * (1 - cos);
    p[o] = x * cos - kz * y * sin + kx * k;
    p[o + 1] = y * cos + (kz * x - kx * z) * sin;
    p[o + 2] = z * cos + kx * y * sin + kz * k;
  }
  if (grounded) clearFloor(p, blade);
}

function setFeet(p: Pose, lx: number, ly: number, lz: number, rx: number, ry: number, rz: number): void {
  p[CH.FL] = lx;
  p[CH.FL + 1] = ly;
  p[CH.FL + 2] = lz;
  p[CH.FR] = rx;
  p[CH.FR + 1] = ry;
  p[CH.FR + 2] = rz;
}

function standOn(p: Pose, m: Moveset, spread = 1): void {
  const { L, R } = m.stance;
  setFeet(p, L[0], 0, L[1] * spread, R[0], 0, R[1] * spread);
}

interface Gait {
  phase: number;
  dirX: number;
  dirZ: number;
  stride: number;
  lift: number;
  /** How much of the fighting stance survives, 1 = shuffling in guard, 0 = feet under the hips. */
  keep: number;
  /** Extra heel kick and knee drive of a sprint, 0..1. */
  drive: number;
}

/** Legs walk in the direction the body really travels, so strafing and backing off do not moonwalk. */
function stepFeet(p: Pose, m: Moveset, g: Gait): void {
  const { L, R } = m.stance;
  const foot = (phi: number, base: [number, number], o: number) => {
    const s = Math.sin(phi);
    const c = Math.cos(phi);
    // The heel kicks up early in the swing, then the knee carries the foot through
    const up = Math.max(0, c) * (1 + g.drive * Math.max(0, -s) * 0.8);
    const forward = s * g.stride + (s > 0 ? s * 0.06 * g.drive : 0);
    p[o] = base[0] * lerp(0.75, 1, g.keep) * (1 - g.drive * 0.3) + g.dirX * forward;
    p[o + 1] = up * g.lift;
    p[o + 2] = base[1] * g.keep + g.dirZ * forward - (1 - g.keep) * 0.05;
  };
  foot(g.phase, L, CH.FL);
  foot(g.phase + Math.PI, R, CH.FR);
}

/** Knees drawn up on the way, legs reaching for the ground just before touching it. */
function airborneFeet(p: Pose, m: Moveset, height: number, vy: number, strike: number): void {
  const off = smooth(height / 0.3);
  if (off <= 0) return;
  const tuck = clamp(0.55 + vy * 0.05, 0.3, 0.8) * (1 - strike * 0.55);
  const lead = [0.12, tuck * 0.48, 0.2 + strike * 0.12];
  const rear = [0.12, tuck * 0.3 + 0.1, -0.22 - strike * 0.1];
  const leftLeads = m.stance.L[1] > m.stance.R[1];
  const left = leftLeads ? lead : rear;
  const right = leftLeads ? rear : lead;
  for (let i = 0; i < 3; i++) {
    p[CH.FL + i] = lerp(p[CH.FL + i], i === 0 ? -left[0] : left[i], off);
    p[CH.FR + i] = lerp(p[CH.FR + i], right[i], off);
  }
}

/** Muscles at their limit: the body sinks in and starts to shake the longer the blow is held. */
function strain(p: Pose, held: number, time: number): void {
  const load = smooth(held / 0.9);
  const shake = 0.0035 + 0.006 * load;
  p[CH.Y] -= 0.035 * load;
  p[CH.TW] *= 1 + 0.1 * load;
  p[CH.R] += Math.sin(time * 71) * shake;
  p[CH.R + 1] += Math.sin(time * 83 + 1) * shake;
  p[CH.L] += Math.sin(time * 77 + 2) * shake;
  p[CH.L + 1] += Math.sin(time * 67) * shake;
  p[CH.LN] += 0.02 * load + Math.sin(time * 59) * shake * 0.4;
}

/** One spring off both feet, out of reach again. `since` counts from the moment of contact. */
function hopBack(p: Pose, since: number): void {
  const u = clamp((since - 0.02) / 0.28, 0, 1);
  const up = Math.sin(u * Math.PI);
  const land = Math.sin(clamp((since - 0.28) / 0.22, 0, 1) * Math.PI);
  p[CH.Y] += up * 0.05 - land * 0.1;
  p[CH.LN] += up * 0.12 + land * 0.06;
  p[CH.FL + 1] += up * 0.13;
  p[CH.FR + 1] += Math.sin(clamp(u * 1.25, 0, 1) * Math.PI) * 0.1;
  p[CH.FL + 2] += up * 0.12;
  p[CH.FR + 2] += up * 0.12;
}

/**
 * Writes the target pose of one fighter in world space. The moves themselves live in movesets.ts; this turns
 * them into 14 joint targets with solid footwork, arms that always reach, and smooth changes between moves.
 */
export function writeMartialPose(
  out: THREE.Vector3[],
  rootX: number,
  rootY: number,
  rootZ: number,
  yaw: number,
  scale: number,
  state: {
    anim: Anim;
    t: number;
    /** 1 = full jog, up to 1.6 in a sprint. */
    speedRatio: number;
    time: number;
    isBrute?: boolean;
    twoHanded?: boolean;
    fighterClass?: FighterClass;
    /** Vertical speed in m/s while airborne (positive = rising). */
    verticalSpeed?: number;
    weaponDirOut?: THREE.Vector3;
    weaponEdgeOut?: THREE.Vector3;
    /** The fighter's ragdoll: receives how hands and feet are held in this pose. */
    ragdollOut?: GripState;
    /** How hard the blow was, 0..1, and where it came from (+1 = this fighter's right, 0 = front). */
    hitPower?: number;
    hitSide?: number;
    hitLevel?: HitLevel;
    hitBack?: boolean;
    /** Changes with every blow, so that a new one restarts the reaction. */
    hitSeq?: number;
    /** Distance to the rival in metres; attacks step in deeper or hold back to land on them. */
    targetDist?: number;
    /** Height of the rival's chest above this fighter's root, metres. Strikes reach down or up to it. */
    targetHeight?: number;
    getupFrom?: 'back' | 'front';
    /** Seconds a heavy blow has been held back. */
    charge?: number;
  }
): void {
  const cls = state.fighterClass ?? (state.twoHanded === false ? 'warden' : 'ronin');
  const c = compiled[cls];
  const m = c.set;
  const { shield } = getWeaponSpec(cls);
  const { anim, time } = state;
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  // ---- What happened since the last call for this fighter
  let mem = memories.get(out);
  const dt = mem ? time - mem.time : -1;
  const continuous = mem !== undefined && dt >= 0 && dt < 0.06 && Math.hypot(rootX - mem.x, rootZ - mem.z) < 0.6;
  if (!mem) {
    mem = {
      time, anim, t: state.t, x: rootX, z: rootZ, vx: 0, vz: 0, gait: 0, ax: 0, az: 0,
      current: createPose(), from: createPose(), blendStart: -1, blendFor: 0, startX: rootX, startZ: rootZ,
      since: time, hitSeq: 0, planter: createPlanter(), stretch: 0, aimDrop: 0, aimLever: 1,
    };
    memories.set(out, mem);
  }
  const hitSeq = state.hitSeq ?? 0;
  const reactionTime = REACTION_TIME[anim];
  if (!continuous) {
    mem.since = time - (reactionTime ? state.t * reactionTime : 0);
    mem.planter.on = false;
    mem.vx = 0;
    mem.vz = state.speedRatio * 4;
    mem.ax = 0;
    mem.az = 0;
    mem.gait = time * 11;
    mem.blendFor = 0;
    mem.startX = rootX;
    mem.startZ = rootZ;
  } else if (dt > 1e-5) {
    const wx = (rootX - mem.x) / dt;
    const wz = (rootZ - mem.z) / dt;
    const k = Math.min(1, dt * 14);
    const dvx = (-wx * cosY + wz * sinY - mem.vx) * k;
    const dvz = (wx * sinY + wz * cosY - mem.vz) * k;
    mem.vx += dvx;
    mem.vz += dvz;
    mem.ax += (dvx / dt - mem.ax) * Math.min(1, dt * 12);
    mem.az += (dvz / dt - mem.az) * Math.min(1, dt * 12);
  }
  const struckAgain = reactionTime !== undefined && hitSeq !== mem.hitSeq;
  if (continuous && (anim !== mem.anim || state.t < mem.t - 0.25 || struckAgain)) {
    mem.since = time;
    mem.from.set(mem.current);
    mem.blendStart = time;
    mem.blendFor = blendTime(anim);
    mem.startX = rootX;
    mem.startZ = rootZ;
  }
  mem.time = time;
  mem.anim = anim;
  mem.hitSeq = hitSeq;
  mem.t = state.t;
  mem.x = rootX;
  mem.z = rootZ;
  const speed = Math.hypot(mem.vx, mem.vz);
  const dirX = speed > 0.2 ? mem.vx / speed : 0;
  const dirZ = speed > 0.2 ? mem.vz / speed : 1;

  // ---- The pose
  const p = _pose;
  p.fill(0, CH.HX);
  let planted = 0;
  const manner = MANNERS[cls];
  const vy = state.verticalSpeed ?? 0;
  const reaction = (): ReactionInput => {
    // A square hit still turns the body a little, and not twice the same way
    const side = clamp(state.hitSide ?? 0, -1, 1);
    return {
      sec: time - mem!.since,
      t: clamp(state.t, 0, 1),
      power: clamp(state.hitPower ?? 0.4, 0, 1),
      side: Math.abs(side) < 0.2 ? (hitSeq % 2 ? -0.3 : 0.3) : side,
      level: state.hitLevel ?? 'mid',
      back: state.hitBack === true,
      ready: c.ready,
      guard: c.guard,
      tired: c.tired,
      stance: m.stance,
      blade: getWeaponSpec(cls).bladeLength,
      butt: m.butt,
      pair: m.pair,
    };
  };
  let strike: Strike = 'right';
  const attack = ATTACKS.has(anim) ? (anim as AttackKind) : anim.startsWith('enemy_') ? 'light1' : null;
  if (attack) {
    const def = getAttackDef(cls, attack);
    let sec = state.t * def.duration;
    if (anim === 'enemy_windup') sec = state.t * def.windup * 0.8;
    else if (anim === 'enemy_slash') sec = def.windup * 0.8 + state.t * (def.activeEnd - def.windup * 0.8);
    const track = c.attacks[attack];
    track.sample(sec, p);
    strike = track.strikeOf(sec);
    // Feet stay planted for as much of the lunge as the body has really covered (rivals block the way)
    let lunge = attack === 'ultimate' || attack.startsWith('air_') ? 0 : (Math.max(0, def.lungeSpeed) * FIGHTER_PROFILES[cls].speedMul) / scale;
    if (continuous && lunge > 0) {
      const expected = (clamp(sec, def.windup * 0.5, def.activeEnd) - def.windup * 0.5) * lunge * scale;
      const moved = (rootX - mem.startX) * sinY + (rootZ - mem.startZ) * cosY;
      if (expected > 0.05) lunge *= clamp(moved / expected, 0, 1);
    }
    trackFeet(p, track, sec, lunge);
    if (attack === 'ultimate' && rootY <= 0.02 && speed > 2) {
      // The legs run for as long as the body is carried at the rival
      const run = smooth((speed - 2) / 3);
      mem.gait += clamp(dt, 0, 0.05) * 14;
      _carry.set(p);
      stepFeet(_carry, m, { phase: mem.gait, dirX, dirZ, stride: 0.5, lift: 0.24, keep: 0.12, drive: 0.7 });
      for (let i = 0; i < 3; i++) {
        p[CH.FL + i] = lerp(p[CH.FL + i], _carry[CH.FL + i], run);
        p[CH.FR + i] = lerp(p[CH.FR + i], _carry[CH.FR + i], run);
      }
    }
    const reachFor = (state.targetDist ?? 0) / scale;
    if (state.targetHeight !== undefined && attack !== 'ultimate') {
      const left = Math.max(0, contactTime(def) - Math.max(sec, def.windup * 0.5)) * lunge;
      aimAtHeight(p, mem, track, def, sec, left, reachFor, state.targetHeight / scale, { blade: getWeaponSpec(cls).bladeLength, pair: m.pair }, rootY <= 0.02, continuous ? dt : -1);
    }
    stretchToTarget(p, mem, track, sec, contactTime(def), lunge, reachFor, continuous ? dt : -1);
    if (rootY > 0) {
      airborneFeet(p, m, rootY, vy, smooth((sec - def.windup * 0.8) / (def.activeEnd - def.windup)));
    }
    if (attack !== 'heavy_side') liftKicks(p);
    if (state.charge !== undefined) strain(p, state.charge, time);
    if (attack === 'heavy_side') planted = 0.08;
    else if (attack === 'heavy_back') hopBack(p, sec - contactTime(def));
  } else if (anim === 'parry') {
    c.parry.sample(state.t, p);
    standOn(p, m, 1.2);
  } else if (anim === 'throw') {
    c.throw.sample(state.t, p);
    trackFeet(p, c.throw, state.t, 0);
    liftKicks(p);
  } else if (anim === 'throw_miss') {
    // Hands close on nothing and the weight carries on over the front foot
    const u = clamp(state.t, 0, 1);
    c.throw.sample(MISS_FROM, _carry);
    mixPose(_carry, c.ready, smooth((u - 0.35) / 0.65), p);
    const fall = Math.sin(Math.min(1, u * 1.15) * Math.PI);
    p[CH.LN] += 0.16 * fall;
    p[CH.SD] = Math.sin(u * Math.PI * 2) * 0.06;
    p[CH.Y] -= 0.08 * fall;
    p[CH.TW] -= 26 * fall;
    p[CH.L + 1] -= 0.16 * fall;
    trackFeet(p, c.throw, MISS_FROM, 0);
    const back = smooth((u - 0.5) / 0.5);
    const { L, R } = m.stance;
    const stumble = Math.sin(clamp(u / 0.4, 0, 1) * Math.PI) * 0.09;
    setFeet(p, lerp(p[CH.FL], L[0], back), Math.sin(back * Math.PI) * 0.05, lerp(p[CH.FL + 2], L[1], back),
      lerp(p[CH.FR], R[0], smooth(u / 0.4)), stumble, lerp(p[CH.FR + 2], R[1] + 0.2 * (1 - back), smooth(u / 0.4)));
  } else if (anim === 'thrown') {
    // Collar goes forward, hips stay behind, toes scrape along
    const pull = smooth(state.t / 0.35);
    const lift = smooth((state.t - 0.35) / 0.65);
    p.set(c.tired);
    p[CH.Y] = lerp(0.84, 0.72, pull) + lift * 0.1;
    p[CH.LN] = lerp(0.05, 0.38, pull);
    p[CH.SD] = 0.1 * lift;
    p[CH.TW] = lerp(0, 34, pull);
    p[CH.HOLD] = 0;
    p[CH.R] = 0.4;
    p[CH.R + 1] = -0.34 + lift * 0.1;
    p[CH.R + 2] = 0.12;
    p[CH.L] = -0.26;
    p[CH.L + 1] = -0.12 - 0.1 * pull;
    p[CH.L + 2] = 0.46;
    // Weapon trails wide and level, clear of the ground
    p[CH.D] = 0.9;
    p[CH.D + 1] = 0.3;
    p[CH.D + 2] = 0.3;
    dressPair(p, m.pair, c.ready);
    setFeet(p, -0.13, 0.04 + lift * 0.1, lerp(0.15, -0.26, pull), 0.15, lift * 0.05, lerp(-0.2, -0.42, pull));
  } else if (anim === 'guard') {
    p.set(c.guard);
    breathe(p, manner, time, 0.5);
    weave(p, manner, time);
    const walk = state.speedRatio > 0.06 ? clamp(speed / 0.8, 0, 1) : 0;
    standOn(p, m, 1.18);
    if (walk > 0) {
      mem.gait += clamp(dt, 0, 0.05) * (4.5 + speed * 2.4);
      stepFeet(p, m, { phase: mem.gait, dirX, dirZ, stride: 0.17 * walk, lift: 0.06 * walk, keep: 1, drive: 0 });
    }
  } else if (anim === 'run') {
    const sp = clamp(state.speedRatio, 0, 1);
    const sprint = smooth((state.speedRatio - 1.1) / 0.4) * clamp(dirZ, 0, 1);
    mixPose(c.carry, c.sprint, sprint, p);
    mem.gait += clamp(dt, 0, 0.05) * (6.5 + sp * 6 + sprint * 1.5) * manner.cadence;
    stepFeet(p, m, {
      phase: mem.gait,
      dirX,
      dirZ,
      stride: (0.2 + sp * 0.26 + sprint * 0.1) / manner.cadence,
      lift: (0.05 + sp * 0.15 + sprint * 0.14) * manner.lift,
      keep: 1 - sp * 0.85 - sprint * 0.12,
      drive: sprint,
    });
    const bob = Math.abs(Math.sin(mem.gait));
    p[CH.Y] += 0.02 - (0.015 + bob * 0.045 * manner.bob) * sp + (1 - bob) * 0.03 * sprint * manner.bob;
    p[CH.LN] = lerp(c.ready[CH.LN], p[CH.LN] + manner.lean, sp * Math.max(0, dirZ)) - Math.max(0, -dirZ) * 0.04;
    p[CH.SD] = dirX * 0.07 * sp + Math.sin(mem.gait) * 0.018 * manner.roll * sp;
    // Shoulders counter the legs, and a free arm swings with them
    const swing = Math.sin(mem.gait);
    p[CH.TW] += swing * (7 + sprint * 8) * manner.roll * sp;
    p[CH.R + 1] += (bob - 0.5) * (0.02 + 0.03 * m.mass) * sp;
    if (p[CH.HOLD] < 0.5 && !shield) {
      p[CH.L + 2] -= swing * (0.16 + sprint * 0.12) * sp;
      p[CH.L + 1] -= swing * 0.1 * sprint;
      if (m.pair) {
        p[CH.R + 2] += swing * (0.16 + sprint * 0.12) * sp;
        p[CH.R + 1] += swing * 0.1 * sprint;
      }
    }
  } else if (anim === 'jump') {
    p.set(c.carry);
    const rising = clamp(vy / 5, -1, 1);
    p[CH.LN] = lerp(0.14, 0.03, (rising + 1) / 2);
    p[CH.Y] = 0.88;
    p[CH.R + 1] += 0.06 - rising * 0.05;
    if (p[CH.HOLD] < 0.5 && !shield) {
      p[CH.L] = -0.42;
      p[CH.L + 1] = -0.02 - rising * 0.1;
      p[CH.L + 2] = 0.2;
    }
    standOn(p, m);
    airborneFeet(p, m, Math.max(rootY, 0.12), vy, vy < -2 ? 0.3 : 0);
  } else if (anim === 'land') {
    // Knees give way first, then push back up to the ready stance
    const down = Math.sin(clamp(state.t, 0, 1) ** 0.6 * Math.PI);
    mixPose(c.carry, c.ready, smooth(state.t), p);
    p[CH.Y] = lerp(c.ready[CH.Y], 0.62 - 0.06 * m.mass, down);
    p[CH.LN] = lerp(c.ready[CH.LN], 0.25 + 0.05 * m.mass, down);
    // The weapon arrives a moment after the body
    p[CH.R + 1] -= (0.03 + 0.09 * m.mass) * Math.sin(clamp(state.t * 1.4 - 0.15, 0, 1) * Math.PI);
    standOn(p, m, 1.25);
  } else if (anim === 'blink') {
    const style = BLINKS[cls];
    p.set(c[style.base]);
    standOn(p, m);
    writeBlink(p, style, clamp(state.t, 0, 1), dirX, dirZ);
  } else if (anim === 'dodge') {
    // One long low step in the direction of travel, weapon pulled in close
    const burst = Math.sin(clamp(state.t, 0, 1) * Math.PI);
    p.set(c.carry);
    p[CH.Y] = lerp(0.76, 0.65, burst);
    p[CH.LN] = 0.12 + dirZ * 0.16 * burst;
    p[CH.SD] = dirX * 0.17 * burst;
    if (shield) for (let i = 0; i < 3; i++) p[CH.L + i] = c.guard[CH.L + i];
    // The foot on the side of travel reaches out, the other one pushes off
    const reach = 0.24 + burst * 0.22;
    const rightLeads = Math.abs(dirX) > 0.4 ? dirX > 0 : m.stance.R[1] > m.stance.L[1];
    const lead = rightLeads ? CH.FR : CH.FL;
    const push = rightLeads ? CH.FL : CH.FR;
    const leadSide = rightLeads ? 1 : -1;
    p[lead] = leadSide * 0.12 + dirX * reach;
    p[lead + 1] = 0.05 * burst;
    p[lead + 2] = dirZ * reach;
    p[push] = -leadSide * 0.12 - dirX * reach * 0.6;
    p[push + 1] = 0;
    p[push + 2] = -dirZ * reach;
  } else if (anim === 'getup') {
    writeGetup(p, reaction(), state.getupFrom ?? 'back');
  } else if (anim === 'block_hit') {
    // The shove carries the braced feet along the stone
    writeBlockHit(p, reaction());
    standOn(p, m, 1.3);
  } else if (anim === 'hit' || anim === 'recoil' || anim === 'stagger') {
    const r = reaction();
    if (anim === 'hit') writeHit(p, r);
    else if (anim === 'recoil') writeRecoil(p, r);
    else writeStagger(p, r);
    // Feet go looking for the falling weight, then for the stance
    const settle = anim === 'stagger' ? 0 : smooth((r.t - 0.5) / 0.4);
    const reach = (1 - settle) * 0.8;
    reactionFeet(p, m.stance, lerp(1.2, 1, settle), p[CH.SD] * reach, (p[CH.Z] + p[CH.LN] * 0.35) * reach);
    planted = anim === 'stagger' ? 0.085 : lerp(0.09, 0.06, settle);
  } else if (anim === 'exhausted') {
    const pant = Math.sin(time * 6.5);
    p.set(c.tired);
    p[CH.Y] += pant * 0.012;
    p[CH.LN] += pant * 0.012;
    standOn(p, m);
  } else if (anim === 'victory') {
    if (c.cheer) c.cheer.sample(Math.min(1, (time - mem.since) / m.cheer![0]), p);
    else p.set(c.victory);
    breathe(p, manner, time);
    standOn(p, m, 0.45);
  } else {
    p.set(c.ready);
    standOn(p, m);
    linger(p, manner, time, time - mem.since);
  }
  if (anim === 'run' || anim === 'idle' || anim === 'guard') {
    // Starting, stopping and turning: the chest is late, and the knees take what is left
    const push = clamp(mem.az * 0.005, -0.13, 0.1);
    p[CH.LN] += push;
    p[CH.SD] += clamp(mem.ax * 0.003, -0.07, 0.07);
    p[CH.Y] -= Math.max(0, -push) * 0.45 + Math.abs(mem.ax) * 0.0006;
    if (anim === 'idle') p[m.stance.L[1] > m.stance.R[1] ? CH.FL + 2 : CH.FR + 2] += Math.max(0, -push);
  }

  if (planted > 0 && continuous) {
    const ground = { x: rootX, z: rootZ, sin: sinY, cos: cosY, scale, vx: mem.vx / scale, vz: mem.vz / scale };
    plantFeet(mem.planter, p, mem.current, ground, dt, planted, anim === 'stagger' ? 0.2 : anim === 'heavy_side' ? 0.11 : 0.13);
    // The foot that kicks out of a side step leaves the ground it was walking on
    liftKicks(p);
  } else {
    mem.planter.on = false;
  }

  // ---- Flow out of whatever the fighter was doing before
  const blend = mem.blendFor > 0 ? (time - mem.blendStart) / mem.blendFor : 1;
  if (blend < 1) {
    mixPose(mem.from, p, smooth(blend), mem.current);
    if (mem.planter.on) for (let i = CH.FL; i < CH.HX; i++) mem.current[i] = p[i];
  } else {
    for (let i = 0; i < POSE_SIZE; i++) mem.current[i] = p[i];
    mem.blendFor = 0;
  }
  const spin = (mem.current[CH.SPIN] * Math.PI) / 180;
  if (spin !== 0) {
    // Feet skim over the ground while the body whirls round
    const lift = Math.abs(Math.sin(spin / 2)) * 0.05;
    mem.current[CH.FL + 1] += lift;
    mem.current[CH.FR + 1] += lift;
  }
  solve(out, mem.current, rootX, rootY, rootZ, Math.sin(yaw + spin), Math.cos(yaw + spin), scale, m, state);
  if (state.ragdollOut) {
    state.ragdollOut.spin = spin;
    state.ragdollOut.strike = strike;
    if (shield) state.ragdollOut.openL = 0;
  }
}

function pullWithin(target: V3, from: V3, reach: number): number {
  const dx = target[0] - from[0];
  const dy = target[1] - from[1];
  const dz = target[2] - from[2];
  const len = Math.hypot(dx, dy, dz);
  if (len <= reach) return 0;
  const k = reach / len;
  target[0] = from[0] + dx * k;
  target[1] = from[1] + dy * k;
  target[2] = from[2] + dz * k;
  return len - reach;
}

/** Middle joint of a two-bone limb bending towards the pole direction. */
function bend(a: V3, b: V3, la: number, lb: number, px: number, py: number, pz: number, out: V3): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz) || 1e-4;
  const d = clamp(len, Math.abs(la - lb) + 0.02, la + lb - 0.002);
  const nx = dx / len;
  const ny = dy / len;
  const nz = dz / len;
  const k = px * nx + py * ny + pz * nz;
  const qx = px - k * nx;
  const qy = py - k * ny;
  const qz = pz - k * nz;
  const along = (la * la - lb * lb + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, la * la - along * along)) / (Math.hypot(qx, qy, qz) || 1);
  out[0] = a[0] + nx * along + qx * off;
  out[1] = a[1] + ny * along + qy * off;
  out[2] = a[2] + nz * along + qz * off;
}

/** An empty hand: fingers along the forearm, thumb on the asked side, or up and inwards the way arms hang. */
function turnHand(p: Pose, d: number, e: number, elbow: THREE.Vector3, hand: THREE.Vector3, sinY: number, cosY: number, sideSign: number, palm: number): void {
  const wx = hand.x - elbow.x;
  const wz = hand.z - elbow.z;
  const f = _joint;
  f[0] = -wx * cosY + wz * sinY;
  f[1] = hand.y - elbow.y;
  f[2] = wx * sinY + wz * cosY;
  const n = Math.hypot(f[0], f[1], f[2]) || 1;
  for (let i = 0; i < 3; i++) f[i] /= n;
  const own = 1 - Math.min(1, Math.hypot(p[d], p[d + 1], p[d + 2]));
  p[d] -= sideSign * 0.35 * own;
  p[d + 1] += own;
  // The palm leads when the wrist is bent back
  const bent = palm * 0.85;
  f[0] *= 1 - bent;
  f[1] = f[1] * (1 - bent) + bent;
  f[2] *= 1 - bent;
  const len = Math.hypot(f[0], f[1], f[2]) || 1;
  const k = (p[d] * f[0] + p[d + 1] * f[1] + p[d + 2] * f[2]) / len;
  for (let i = 0; i < 3; i++) {
    p[e + i] = f[i] / len;
    p[d + i] -= k * p[e + i];
  }
}

/** A blade held in reverse lies along the outside of the forearm, not through it. */
function layAlong(p: Pose, d: number, elbow: THREE.Vector3, hand: THREE.Vector3, sinY: number, cosY: number, sideSign: number): void {
  const wx = elbow.x - hand.x;
  const wz = elbow.z - hand.z;
  const f = _joint;
  f[0] = -wx * cosY + wz * sinY;
  f[1] = elbow.y - hand.y;
  f[2] = wx * sinY + wz * cosY;
  const n = Math.hypot(f[0], f[1], f[2]) || 1;
  for (let i = 0; i < 3; i++) f[i] /= n;
  const w = smooth((p[d] * f[0] + p[d + 1] * f[1] + p[d + 2] * f[2] - 0.35) / 0.35);
  if (w <= 0) return;
  const k = sideSign * 0.7 * f[0] - 0.7 * f[1];
  const off = [sideSign * 0.7 - k * f[0], -0.7 - k * f[1], -k * f[2]];
  const tilt = 0.24 / (Math.hypot(off[0], off[1], off[2]) || 1);
  for (let i = 0; i < 3; i++) p[d + i] = lerp(p[d + i], f[i] + off[i] * tilt, w);
}

function solve(
  out: THREE.Vector3[],
  p: Pose,
  rootX: number,
  rootY: number,
  rootZ: number,
  sinY: number,
  cosY: number,
  scale: number,
  { pair, reverseGrip }: Moveset,
  state: { weaponDirOut?: THREE.Vector3; weaponEdgeOut?: THREE.Vector3; ragdollOut?: GripState }
): void {
  const put = (idx: number, x: number, y: number, z: number) => {
    out[idx].set(rootX + (-x * cosY + z * sinY) * scale, rootY + y * scale, rootZ + (x * sinY + z * cosY) * scale);
  };
  const putV = (idx: number, v: V3) => put(idx, v[0], v[1], v[2]);

  // ---- Spine
  const lean = p[CH.LN];
  const sideLean = p[CH.SD];
  _hip[0] = -sideLean * 0.3;
  _hip[1] = p[CH.Y];
  _hip[2] = p[CH.Z] - lean * 0.25; // Hips go back as the chest goes forward, which keeps the balance
  const lie = p[CH.LIE];
  const rise = Math.sqrt(Math.max(lerp(0.05, 0.001, lie), SPINE * SPINE - lean * lean - sideLean * sideLean));
  _chest[0] = _hip[0] + sideLean;
  _chest[1] = _hip[1] + rise;
  _chest[2] = _hip[2] + lean;
  putV(BONE.PELVIS, _hip);
  putV(BONE.CHEST, _chest);
  // Upright, the neck stays level over the shoulders; on the ground it lies in line with the spine
  const along = (from: number, upright: number, spine: number, length: number) => from + lerp(upright, (spine / SPINE) * length, lie);
  const neckX = along(_chest[0], sideLean * 0.25, sideLean, 0.155);
  const neckY = along(_chest[1], 0.155, rise, 0.155);
  const neckZ = along(_chest[2], lean * 0.25, lean, 0.155);
  const jerk = Math.hypot(p[CH.HX], p[CH.HZ]);
  put(BONE.NECK, neckX + p[CH.HX] * 0.25, neckY, neckZ + p[CH.HZ] * 0.25);
  put(
    BONE.HEAD,
    along(neckX, sideLean * 0.1, sideLean, 0.205) + p[CH.HX],
    along(neckY, 0.205, rise, 0.205) - jerk * 0.3,
    along(neckZ, lean * 0.15 + 0.02, lean, 0.205) + p[CH.HZ]
  );

  // ---- Shoulders and hands
  const turn = (p[CH.TW] * Math.PI) / 180;
  const sx = Math.cos(turn) * SHOULDER;
  const sz = Math.sin(turn) * SHOULDER;
  const drop = sideLean * 0.35;
  _sr[0] = _chest[0] + sx;
  _sr[1] = _chest[1] - drop;
  _sr[2] = _chest[2] - sz;
  _sl[0] = _chest[0] - sx;
  _sl[1] = _chest[1] + drop;
  _sl[2] = _chest[2] + sz;

  const hold = p[CH.HOLD] > 0.5;
  const grip = p[CH.G];
  for (let i = 0; i < 3; i++) {
    _r[i] = _chest[i] + p[CH.R + i];
    _l[i] = _chest[i] + p[CH.L + i];
  }
  // Both hands have to reach: shift the whole weapon rather than stretching an arm off the grip
  if (hold) {
    for (let k = 0; k < 3; k++) {
      pullWithin(_r, _sr, ARM_REACH);
      for (let i = 0; i < 3; i++) _l[i] = _r[i] - p[CH.D + i] * grip;
      const bx = _l[0];
      const by = _l[1];
      const bz = _l[2];
      if (pullWithin(_l, _sl, ARM_REACH) <= 0) break;
      _r[0] += _l[0] - bx;
      _r[1] += _l[1] - by;
      _r[2] += _l[2] - bz;
    }
    for (let i = 0; i < 3; i++) _l[i] = _r[i] - p[CH.D + i] * grip;
  }
  pullWithin(_r, _sr, ARM_REACH);
  pullWithin(_l, _sl, ARM_REACH);
  putV(BONE.SH_L, _sl);
  putV(BONE.SH_R, _sr);
  putV(BONE.HA_L, _l);
  putV(BONE.HA_R, _r);

  // ---- Elbows hang below the hands, or lift out to the side for high guards
  const elbow = (idx: number, sh: V3, hand: V3, sideSign: number, lift: number) => {
    const high = clamp((hand[1] - sh[1]) * 1.6, 0, 0.7);
    const side = Math.min(1, lift);
    const front = Math.max(0, lift - 1);
    bend(sh, hand, UPPER_ARM, FOREARM, sideSign * (0.35 + side * 0.9 + high * 0.5 - front * 0.9), -1 + side * 1.1, -0.25 + high * 1.1 + front * 1.6, _joint);
    putV(idx, _joint);
  };
  elbow(BONE.EL_R, _sr, _r, 1, p[CH.ER]);
  elbow(BONE.EL_L, _sl, _l, -1, p[CH.EL]);

  // ---- What the hands hold, or how they are turned when empty
  const fists = knuckled(pair);
  if (reverseGrip) {
    layAlong(p, CH.D, out[BONE.EL_R], out[BONE.HA_R], sinY, cosY, 1);
    layAlong(p, CH.LD, out[BONE.EL_L], out[BONE.HA_L], sinY, cosY, -1);
  }
  if (fists) turnHand(p, CH.D, CH.E, out[BONE.EL_R], out[BONE.HA_R], sinY, cosY, 1, p[CH.OR]);
  if (fists || (!hold && !pair)) turnHand(p, CH.LD, CH.LE, out[BONE.EL_L], out[BONE.HA_L], sinY, cosY, -1, p[CH.OL]);
  const world = (v: THREE.Vector3, o: number) =>
    v.set(-p[o] * cosY + p[o + 2] * sinY, p[o + 1], p[o] * sinY + p[o + 2] * cosY).normalize();
  if (state.weaponDirOut) world(state.weaponDirOut, CH.D);
  if (state.weaponEdgeOut) world(state.weaponEdgeOut, CH.E);
  const grips = state.ragdollOut;
  if (grips) {
    grips.leftGrip = hold ? grip : null;
    grips.gripSlide = p[CH.S];
    grips.headLoose = clamp(p[CH.LOOSE], 0, 1);
    world(grips.leftDir, hold ? CH.D : CH.LD);
    world(grips.leftEdge, hold ? CH.E : CH.LE);
    grips.openR = p[CH.OR];
    // A hand with nothing in it is never clenched for long
    grips.openL = hold || pair ? p[CH.OL] : Math.max(0.45, p[CH.OL]);
    grips.kickL = p[CH.WL];
    grips.kickR = p[CH.WR];
  }

  // ---- Legs
  const leg = (kn: number, ft: number, o: number, sideSign: number) => {
    _foot[0] = p[o];
    _foot[1] = p[o + 1];
    _foot[2] = p[o + 2];
    const kick = p[o === CH.FL ? CH.WL : CH.WR];
    // A body thrown into the air by the move itself takes its feet along
    _foot[1] += Math.max(0, _hip[1] - 0.98) * 1.25 * (1 - kick);
    // The heel comes up as the foot trails behind
    const behind = _hip[2] - _foot[2];
    if (p[o + 1] < 0.02 && behind > 0.26) _foot[1] += Math.min(0.1, (behind - 0.26) * 0.4);
    _foot[1] += FOOT_Y;
    const height = _hip[1] - _foot[1];
    if (Math.abs(height) > LEG_REACH - 0.02) _foot[1] = _hip[1] - Math.sign(height) * (LEG_REACH - 0.02);
    const max = Math.sqrt(Math.max(0.01, LEG_REACH * LEG_REACH - height * height));
    const dx = _foot[0] - _hip[0];
    const dz = _foot[2] - _hip[2];
    const dist = Math.hypot(dx, dz);
    if (dist > max) {
      _foot[0] = _hip[0] + (dx * max) / dist;
      _foot[2] = _hip[2] + (dz * max) / dist;
    }
    bend(_hip, _foot, LEG, LEG, sideSign * 0.28, 0.1 + lie * 1.2 * (lean < 0 ? 1 : 0), 1, _joint);
    putV(kn, _joint);
    putV(ft, _foot);
  };
  leg(BONE.KN_L, BONE.FT_L, CH.FL, -1);
  leg(BONE.KN_R, BONE.FT_R, CH.FR, 1);
}
