import * as THREE from 'three';
import { ARENA_RADIUS, FIGHTER_PROFILES, FighterClass, PillarObstacle } from '../types';
import { BONE } from '../physics/ragdoll';
import { Fighter } from '../entities/player';
import { CombatAudio } from '../audio/combatAudio';
import { CombatEffects } from './effects';
import { UltimateVfxSystem } from './ultimateVfx';

export type WeaponFamily = 'blade' | 'greatsword' | 'crusher' | 'polearm' | 'staff';

const WEAPON_FAMILY: Record<FighterClass, WeaponFamily> = {
  ronin: 'blade',
  shinobi: 'blade',
  vanguard: 'blade',
  valiant: 'greatsword',
  breaker: 'crusher',
  executioner: 'crusher',
  warden: 'polearm',
  dragoon: 'polearm',
  valkyrie: 'polearm',
  asura: 'crusher',
  reaper: 'polearm',
  berserker: 'crusher',
  anubis: 'blade',
  kensai: 'polearm',
  monk: 'staff',
  poseidon: 'polearm',
  surtr: 'greatsword',
  raijin: 'crusher',
  fujin: 'blade',
  gaia: 'crusher',
};

export const FINISHER_CAPTIONS: Record<FighterClass, string> = {
  ronin: 'One Cut',
  shinobi: 'Gone in the Dark',
  vanguard: 'Crimson Farewell',
  valiant: 'Final Verdict',
  breaker: 'Earth Remembers',
  executioner: 'Sentence Served',
  warden: 'Line Unbroken',
  dragoon: "Dragon's Descent",
  valkyrie: 'Called to Valhalla',
  asura: 'Divine Punishment',
  reaper: 'Collected',
  berserker: 'For the Halls',
  anubis: 'Found Wanting',
  kensai: 'Silent Storm',
  monk: 'Stillness',
  poseidon: 'Lost at Sea',
  surtr: 'Ash',
  raijin: 'Struck Down',
  fujin: 'Scattered',
  gaia: 'Returned to Earth',
};

type Key = [seconds: number, value: number];

interface FinisherStyle {
  /** Screen seconds before the camera moves on to the victory view. */
  duration: number;
  /** Time scale over screen time. */
  time: Key[];
  /** Camera angle around the fighters in degrees: 0 is behind the winner, 90 side-on, 180 facing them. */
  yaw: number;
  /** Extra angle travelled slowly over the whole shot. */
  drift: number;
  dist: number;
  height: [from: number, to: number];
  lookY: number;
}

const STYLES: Record<WeaponFamily, FinisherStyle> = {
  // Almost frozen on the cut, then released at once
  blade: {
    duration: 2.7,
    time: [[0, 0.05], [0.3, 0.07], [1.25, 0.1], [1.6, 0.5], [2.2, 0.6], [2.7, 1]],
    yaw: 80, drift: 24, dist: 3.8, height: [1.0, 0.85], lookY: 1.05,
  },
  // Rises with the follow-through
  greatsword: {
    duration: 2.9,
    time: [[0, 0.06], [0.5, 0.12], [1.3, 0.2], [1.9, 0.4], [2.9, 1]],
    yaw: 62, drift: 16, dist: 4.0, height: [0.55, 1.9], lookY: 1.2,
  },
  // From the paving, looking up through the dust
  crusher: {
    duration: 3.0,
    time: [[0, 0.04], [0.22, 0.05], [0.5, 0.2], [1.5, 0.24], [2.2, 0.5], [3.0, 1]],
    yaw: 98, drift: -14, dist: 4.3, height: [0.45, 0.6], lookY: 1.0,
  },
  // Over the shoulder, down the length of the shaft
  polearm: {
    duration: 2.8,
    time: [[0, 0.05], [0.4, 0.1], [1.2, 0.14], [1.7, 0.45], [2.8, 1]],
    yaw: 42, drift: 14, dist: 3.9, height: [1.55, 1.25], lookY: 1.12,
  },
  // One even, unhurried turn
  staff: {
    duration: 3.0,
    time: [[0, 0.08], [0.4, 0.15], [1.8, 0.22], [2.4, 0.5], [3.0, 1]],
    yaw: 72, drift: 46, dist: 4.1, height: [1.15, 1.35], lookY: 1.1,
  },
};

const VICTORY_HOLD = 1.25;
const SKIP_AFTER = 0.8;
/** Comfort limits for a camera nobody steers: slow turns, hardly any zoom, no shake and no roll. */
const MAX_TURN = (36 * Math.PI) / 180;
const MAX_TRAVEL = 7;
const FINISHER_FOV = 39;

/** The opening beat of an ultimate: about half a second on screen, then full speed again. */
const ULT_TIME: Key[] = [[0, 0.1], [0.12, 0.22], [0.4, 0.4], [0.6, 1]];
const ULT_PUSH = 0.15;

const _look = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _dir = new THREE.Vector3();

function curve(keys: Key[], t: number): number {
  for (let i = 1; i < keys.length; i++) {
    if (t < keys[i][0]) {
      const k = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      return THREE.MathUtils.lerp(keys[i - 1][1], keys[i][1], THREE.MathUtils.smoothstep(k, 0, 1));
    }
  }
  return keys[keys.length - 1][1];
}

/** Critically damped follow: eases in as well as out, so no move starts with a jerk. */
class Spring {
  private value = 0;
  private speed = 0;

  public reset(value: number): void {
    this.value = value;
    this.speed = 0;
  }

  public follow(target: number, time: number, dt: number, maxSpeed = Infinity): number {
    const w = 2 / time;
    const x = w * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const reach = maxSpeed * time;
    const change = THREE.MathUtils.clamp(this.value - target, -reach, reach);
    const temp = (this.speed + w * change) * dt;
    const goal = this.value - change;
    this.speed = (this.speed - w * temp) * decay;
    this.value = goal + (change + temp) * decay;
    return this.value;
  }
}

/** Slow motion and camera work for the last blow of a match and for the opening beat of an ultimate. */
export class CinematicDirector {
  /** Multiplies the simulation speed; 1 whenever nothing is playing. */
  public timeScale = 1;
  /** 0..1, how far the stage lights are down. */
  public dim = 0;
  /** 0..1 strength of the depth of field, sharp at `focusDistance`. */
  public focus = 0;
  public focusDistance = 5;

  private readonly effects: CombatEffects;
  private readonly vfx: UltimateVfxSystem;
  private readonly audio: CombatAudio;
  private readonly pillars: PillarObstacle[];

  private mode: 'idle' | 'ultimate' | 'finisher' = 'idle';
  private t = 0;
  private weight = 0;
  private lead: Fighter | null = null;
  private loser: Fighter | null = null;
  private family: WeaponFamily = 'blade';
  private style = STYLES.blade;
  private thrown = false;
  private skipped = false;
  private captionShown = false;
  private beat = 0;
  private readonly impact = new THREE.Vector3();

  /** Direction from winner to loser at the moment of the hit. */
  private axis = 0;
  /** Which side of that line the camera stays on. */
  private side = 1;
  private yawOffset = 0;
  private readonly yaw = new Spring();
  private readonly dist = new Spring();
  private readonly height = new Spring();
  private readonly focusX = new Spring();
  private readonly focusY = new Spring();
  private readonly focusZ = new Spring();

  private overriding = false;
  private readonly gamePos = new THREE.Vector3();
  private readonly gameQuat = new THREE.Quaternion();
  private gameFov = 0;
  /** The view on screen when the blow landed, which may already include the push-in of an ultimate. */
  private readonly startPos = new THREE.Vector3();
  private readonly startQuat = new THREE.Quaternion();
  /** Which way the finisher view faced last frame, so it can be turned at a limited rate. */
  private readonly facing = new THREE.Quaternion();

  constructor(effects: CombatEffects, vfx: UltimateVfxSystem, audio: CombatAudio, pillars: PillarObstacle[]) {
    this.effects = effects;
    this.vfx = vfx;
    this.audio = audio;
    this.pillars = pillars;
  }

  public get active(): boolean {
    return this.mode !== 'idle';
  }

  public startUltimate(attacker: Fighter): void {
    if (this.mode === 'finisher') return;
    this.mode = 'ultimate';
    this.t = 0;
    this.lead = attacker;
  }

  /** Returns how long the round should stay on screen, in seconds. */
  public startFinisher(winner: Fighter, loser: Fighter, camera: THREE.Camera): number {
    this.mode = 'finisher';
    this.t = 0;
    this.beat = 0;
    this.skipped = false;
    this.captionShown = false;
    this.lead = winner;
    this.loser = loser;
    this.thrown = winner.throwState !== null;
    this.family = WEAPON_FAMILY[winner.fighterClass];
    this.style = STYLES[this.family];
    this.axis = Math.atan2(loser.x - winner.x, loser.z - winner.z);

    const fx = (winner.x + loser.x) / 2;
    const fz = (winner.z + loser.z) / 2;
    const cx = camera.position.x - fx;
    const cz = camera.position.z - fz;
    // Starts where the fight camera already is and never crosses to the other side
    const angle = Math.atan2(cx, cz) - (this.axis + Math.PI);
    const signed = Math.atan2(Math.sin(angle), Math.cos(angle));
    this.side = signed < 0 ? -1 : 1;
    this.yaw.reset(Math.abs(signed));
    this.dist.reset(Math.hypot(cx, cz));
    this.height.reset(camera.position.y);
    this.focusX.reset(fx);
    this.focusY.reset(1.2);
    this.focusZ.reset(fz);
    this.yawOffset = this.clearOffset(fx, fz);
    this.startPos.copy(camera.position);
    this.startQuat.copy(camera.quaternion);
    this.facing.copy(camera.quaternion);
    this.audio.playFinisher(this.family);
    return this.style.duration + VICTORY_HOLD;
  }

  /** Smallest turn away from the planned angle that keeps pillars out of the way. */
  private clearOffset(fx: number, fz: number): number {
    const { yaw, drift, dist } = this.style;
    for (const deg of [0, 20, -20, 40, -40, 60]) {
      const a = this.axis + Math.PI + this.side * THREE.MathUtils.degToRad(yaw + drift * 0.5 + deg);
      const sx = Math.sin(a) * dist;
      const sz = Math.cos(a) * dist;
      const blocked = this.pillars.some((p) => {
        const k = THREE.MathUtils.clamp(((p.x - fx) * sx + (p.z - fz) * sz) / (dist * dist), 0, 1);
        return Math.hypot(fx + sx * k - p.x, fz + sz * k - p.z) < 1.5;
      });
      if (!blocked && Math.hypot(fx + sx, fz + sz) < ARENA_RADIUS - 1) return THREE.MathUtils.degToRad(deg);
    }
    return 0;
  }

  /** True when the skip was accepted: not in the first moments, and only once. */
  public skip(): boolean {
    if (this.mode !== 'finisher' || this.skipped || this.t < SKIP_AFTER || this.t > this.style.duration) return false;
    this.skipped = true;
    this.t = this.style.duration;
    return true;
  }

  /** True once per finisher, when the blow itself has been seen. */
  public takeCaption(): boolean {
    if (this.mode !== 'finisher' || this.captionShown || this.t < 0.85) return false;
    this.captionShown = true;
    return true;
  }

  /** Drops everything at once: a restart, the way back to the menu or the next round. */
  public reset(camera: THREE.PerspectiveCamera): void {
    this.releaseCamera(camera);
    this.mode = 'idle';
    this.timeScale = 1;
    this.weight = 0;
    this.dim = 0;
    this.focus = 0;
    this.lead = null;
    this.loser = null;
  }

  public update(rawDt: number): void {
    if (this.mode === 'idle' || !this.lead) return;
    this.t += rawDt;
    if (this.mode === 'ultimate') {
      this.updateUltimate(this.lead, rawDt);
      return;
    }
    if (!this.loser) return;
    this.timeScale = this.skipped ? THREE.MathUtils.damp(this.timeScale, 1, 7, rawDt) : curve(this.style.time, this.t);
    this.weight = this.skipped ? 1 : THREE.MathUtils.smoothstep(this.t, 0, 0.5);
    this.dim = THREE.MathUtils.damp(this.dim, this.t < this.style.duration - 0.4 ? 0.45 : 0, 4, rawDt);
    this.focus = THREE.MathUtils.damp(this.focus, 1, 4, rawDt);
    if (!this.skipped) this.playBeats(this.lead, this.loser);
  }

  private updateUltimate(lead: Fighter, rawDt: number): void {
    this.timeScale = curve(ULT_TIME, this.t);
    const live = lead.attack?.id === 'ultimate' && lead.attackTime < lead.attack.activeEnd;
    this.dim = THREE.MathUtils.damp(this.dim, live ? 0.85 : 0, live ? 7 : 4, rawDt);
    this.weight = THREE.MathUtils.smoothstep(this.t, 0, 0.45) * (1 - THREE.MathUtils.smoothstep(this.t, 0.6, 1.3));
    if (!live && this.t > 1.3 && this.dim < 0.01) {
      this.mode = 'idle';
      this.dim = 0;
      this.lead = null;
    }
  }

  /** Puts the fight camera back before it is updated, so the two never feed into each other. */
  public releaseCamera(camera: THREE.PerspectiveCamera): void {
    if (!this.overriding) return;
    this.overriding = false;
    camera.position.copy(this.gamePos);
    camera.quaternion.copy(this.gameQuat);
    if (camera.fov !== this.gameFov) {
      camera.fov = this.gameFov;
      camera.updateProjectionMatrix();
    }
  }

  public applyCamera(camera: THREE.PerspectiveCamera, rawDt: number): void {
    if (this.weight <= 0 || !this.lead) return;
    this.overriding = true;
    this.gamePos.copy(camera.position);
    this.gameQuat.copy(camera.quaternion);
    this.gameFov = camera.fov;
    if (this.mode === 'ultimate') this.pushIn(camera, this.lead);
    else if (this.loser) this.finisherCamera(camera, this.lead, this.loser, rawDt);
  }

  /** The same view from a little closer to the attacker: nobody loses their bearings or their steering. */
  private pushIn(camera: THREE.PerspectiveCamera, lead: Fighter): void {
    camera.getWorldDirection(_dir);
    _look.set(lead.x, 1.2 + lead.y * 0.5, lead.z).sub(camera.position);
    const depth = _look.dot(_dir);
    if (depth < 3.2) return;
    _look.addScaledVector(_dir, -depth); // What is left is the sideways part
    camera.position
      .addScaledVector(_dir, Math.min(depth - 3, depth * ULT_PUSH) * this.weight)
      .addScaledVector(_look, 0.12 * this.weight);
    this.keepClear(camera.position);
  }

  private finisherCamera(camera: THREE.PerspectiveCamera, lead: Fighter, loser: Fighter, dt: number): void {
    const s = this.style;
    const body = loser.ragdoll.pos[BONE.PELVIS];
    const gap = Math.hypot(body.x - lead.x, body.z - lead.z);
    const k = Math.min(1, this.t / s.duration);
    const victory = this.t > s.duration - 0.5;

    // Follow the falling rival at first, but stay with the winner
    const share = victory ? 0 : Math.min(0.5, 1.5 / Math.max(gap, 0.01));
    const settle = victory ? 0.75 : 0.45;
    _look.set(
      this.focusX.follow(lead.x + (body.x - lead.x) * share, settle, dt, MAX_TRAVEL),
      this.focusY.follow((victory ? 1.15 * lead.scale : s.lookY + Math.max(0, body.y - 1.1) * 0.3) + lead.y * 0.6, settle, dt),
      this.focusZ.follow(lead.z + (body.z - lead.z) * share, settle, dt, MAX_TRAVEL)
    );
    const yaw = victory ? THREE.MathUtils.degToRad(128) : THREE.MathUtils.degToRad(s.yaw + s.drift * k) + this.yawOffset;
    const dist = victory ? 4.1 : s.dist + THREE.MathUtils.clamp((gap - 1.5) * 0.6, 0, 2.4);
    const height = victory ? 1.3 : THREE.MathUtils.lerp(s.height[0], s.height[1], k);
    const a = this.axis + Math.PI + this.side * this.yaw.follow(yaw, 0.55, dt, MAX_TURN);
    const d = this.dist.follow(dist, 0.5, dt, MAX_TRAVEL);
    _pos.set(_look.x + Math.sin(a) * d, this.height.follow(height, 0.5, dt), _look.z + Math.cos(a) * d);

    // Never inside the falling body
    _dir.subVectors(_pos, body);
    const close = _dir.length();
    if (close < 1.6 && close > 0.01) _pos.addScaledVector(_dir, (1.6 - close) / close);
    this.keepClear(_pos);

    camera.position.lerpVectors(this.startPos, _pos, this.weight);
    camera.lookAt(_look);
    _quat.copy(camera.quaternion);
    camera.quaternion.copy(this.startQuat).slerp(_quat, this.weight);
    camera.quaternion.copy(this.facing.rotateTowards(camera.quaternion, MAX_TURN * dt));
    camera.fov = THREE.MathUtils.lerp(this.gameFov, FINISHER_FOV, THREE.MathUtils.smoothstep(this.t, 0, 1));
    camera.updateProjectionMatrix();
    this.focusDistance = camera.position.distanceTo(_look);
  }

  /** Out of the pillars, above the paving and the kerb. */
  private keepClear(p: THREE.Vector3): void {
    for (const pil of this.pillars) {
      if (p.y > pil.height + 1.2) continue;
      const dx = p.x - pil.x;
      const dz = p.z - pil.z;
      const d = Math.hypot(dx, dz);
      const min = pil.radius + 0.75;
      if (d < min && d > 0.01) {
        p.x = pil.x + (dx / d) * min;
        p.z = pil.z + (dz / d) * min;
      }
    }
    p.y = Math.max(p.y, Math.hypot(p.x, p.z) > ARENA_RADIUS - 1.6 ? 0.95 : 0.35);
  }

  private due(beat: number, at: number): boolean {
    if (this.beat !== beat || this.t < at) return false;
    this.beat++;
    return true;
  }

  private playBeats(winner: Fighter, loser: Fighter): void {
    const fx = this.effects;
    const cls = winner.fighterClass;
    const chest = loser.ragdoll.pos[BONE.CHEST];
    const color = Number.parseInt(FIGHTER_PROFILES[cls].accentHex.slice(1), 16);
    const ax = Math.sin(this.axis);
    const az = Math.cos(this.axis);
    const at = this.impact;
    if (this.beat === 0) at.copy(chest);

    if (this.thrown) {
      if (this.due(0, 0)) fx.spawnDustRing(winner.x, winner.z, 14, 5);
      if (this.due(1, 1.2)) fx.spawnDust(chest.x, chest.z, 10, 3);
      return;
    }

    switch (this.family) {
      case 'blade':
        if (this.due(0, 0)) {
          this.vfx.cutLight(at, this.axis, cls === 'vanguard' ? -0.9 : 0.35, color, 1);
          fx.spawnSpray(at, _dir.set(ax, 0.35, az), 26, 0xfff0d0, 11, 0.3);
          if (cls === 'shinobi') fx.spawnSmoke(winner.x, 0.7, winner.z, 10, 0x231d33, 1.6, 0.8, 2.2, 0.9);
        }
        if (this.due(1, 0.45)) {
          fx.spawnPetals(at.x, at.y, at.z, 34, cls === 'shinobi' ? 0x4a3d66 : 0xf2b8c0, 7, 2.4);
          if (cls === 'shinobi') this.vfx.cutLight(at, this.axis, -0.6, color, 0.8);
        }
        if (this.due(2, 1.45)) fx.spawnDustRing(winner.x, winner.z, 14, 5, 0.5, 0.9);
        break;
      case 'greatsword':
        if (this.due(0, 0)) {
          this.vfx.cutLight(at, this.axis, 0.75, color, 1.25);
          fx.spawnBurst(at.x, at.y, at.z, 24, 0xffe2a0, 9, -10, 0.6, 1.2);
          fx.spawnDustRing(winner.x, winner.z, 16, 6.5);
        }
        if (this.due(1, 0.4)) fx.spawnEmbers(at.x, 0.6, at.z, 34, 0xffd98a, 2.4, 1.8);
        if (this.due(2, 1.5)) this.vfx.lightShaft(winner.x, winner.z, 0xffdf9e, 0.8, 1.2);
        break;
      case 'crusher':
        if (this.due(0, 0)) {
          at.set((winner.x + at.x) / 2, at.y, (winner.z + at.z) / 2);
          this.vfx.breakGround(at.x, at.z, this.axis, 2.6, color, true);
          fx.spawnDebris(at.x, at.z, 24, 6.5, 0.1, ax * 0.6, az * 0.6);
          fx.spawnDustRing(at.x, at.z, 20, 7.5, 0.8, 1.2);
          fx.spawnBurst(at.x, at.y, at.z, 22, 0xffb060, 10, -14, 0.6, 1.3);
        }
        if (this.due(1, 0.5)) fx.spawnEmbers(at.x, 0.3, at.z, 22, 0xff8a3c, 2, 1.6);
        if (this.due(2, 1.6)) fx.spawnSmoke(winner.x, 0.3, winner.z, 10, 0x9b8d7c, 1.8, 0.7, 2.8, 1.4);
        break;
      case 'polearm':
        if (this.due(0, 0)) {
          if (cls === 'kensai') this.vfx.cutLight(at, this.axis, 0.12, color, 1.3);
          else this.vfx.pierceLight(at, _dir.set(ax, 0.06, az), color);
          fx.spawnSpray(at, _dir.set(ax, 0.1, az), 34, 0xffefc8, 15, 0.13);
        }
        if (this.due(1, 0.35)) {
          if (cls === 'kensai') fx.spawnPetals(at.x, at.y, at.z, 32, 0x5f9a4c, 8, 2.4);
          else fx.spawnRing(at.x, at.y, at.z, color, 0.3, 2.4, 0.4, true, 0.4);
        }
        if (this.due(2, 1.4)) fx.spawnDustRing(winner.x, winner.z, 14, 5);
        break;
      case 'staff':
        if (this.due(0, 0)) {
          fx.spawnRing(at.x, at.y, at.z, color, 0.2, 2.2, 0.35, true);
          fx.spawnSpray(at, _dir.set(ax, 0.3, az), 20, 0xe8fff6, 9, 0.35);
        }
        if (this.due(1, 0.55)) {
          fx.spawnRing(at.x, 0.1, at.z, color, 0.4, 5, 0.7, false, 0.45);
          fx.spawnSmoke(at.x, 0.2, at.z, 12, 0xb9cfc8, 2.4, 0.6, 2.8, 1.5);
        }
        if (this.due(2, 1.2)) fx.spawnEmbers(winner.x, 0.4, winner.z, 26, 0x9ff5dd, 1.8, 2);
        break;
    }
  }
}

/**
 * Bodies move in fixed steps, which shows as stutter once time slows down. While it does, this draws them
 * between the last two steps and puts the simulated positions back afterwards.
 */
export class SlowMotionSmoother {
  private readonly before: THREE.Vector3[][];
  private readonly after: THREE.Vector3[][];

  constructor() {
    const buffer = () => [0, 1].map(() => Array.from({ length: 22 }, () => new THREE.Vector3()));
    this.before = buffer();
    this.after = buffer();
  }

  private static node(f: Fighter, i: number): THREE.Vector3 | undefined {
    const n = f.ragdoll.pos.length;
    return i < n ? f.ragdoll.pos[i] : f.ragdoll.scarfPos[i - n];
  }

  /** Call right before a physics step. */
  public capture(f: Fighter): void {
    this.before[f.id].forEach((v, i) => {
      const p = SlowMotionSmoother.node(f, i);
      if (p) v.copy(p);
    });
  }

  public blend(f: Fighter, alpha: number): void {
    this.after[f.id].forEach((v, i) => {
      const p = SlowMotionSmoother.node(f, i);
      if (p) p.lerpVectors(this.before[f.id][i], v.copy(p), alpha);
    });
  }

  public restore(f: Fighter): void {
    this.after[f.id].forEach((v, i) => SlowMotionSmoother.node(f, i)?.copy(v));
  }
}
