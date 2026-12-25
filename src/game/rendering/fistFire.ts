import * as THREE from 'three';
import { CHARGE, contactTime } from '../combat/attack';
import { getTrait } from '../combat/traits';
import type { Fighter } from '../entities/player';
import { BONE } from '../physics/ragdoll';
import { fireLight } from './fighterLight';
import { vfxTextures } from './vfxShaders';
import { onWater } from './waterSurface';

const FLAME = 0;
/** Flat on the floor: a scorched streak, and the light a fist throws down. */
const SCORCH = 1;
const GLOW = 2;

const MAX_LICKS = 72;
const MAX_MARKS = 10;
/** Fists, burning clothes, light on the floor. */
const MAX_FIXED = 22;
const MAX = MAX_LICKS + MAX_MARKS + MAX_FIXED;

const VERT = /* glsl */ `
  attribute vec3 iPos;
  attribute vec3 iDir;
  attribute vec4 iLook; // width, heat, age 0..1, seed
  attribute float iKind;
  varying vec2 vQuad;
  varying vec4 vLook;
  varying float vKind;
  varying float vLong;
  void main() {
    vQuad = vec2(position.x, position.y);
    vLook = iLook;
    vKind = iKind;
    vLong = length(iDir);
    if (iKind > 0.5) {
      vec3 side = normalize(vec3(-iDir.z, 0.0, iDir.x));
      vec3 p = iPos + iDir * (iKind > 1.5 ? position.y * 2.0 - 1.0 : position.y) + side * position.x * iLook.x;
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      return;
    }
    // The root sits a little below the middle of the fist, the tongue trails along iDir
    vec4 c = viewMatrix * vec4(iPos, 1.0);
    vec3 along = (viewMatrix * vec4(iDir, 0.0)).xyz;
    float flat_ = length(along.xy);
    vec2 up = flat_ > 0.001 ? along.xy / flat_ : vec2(0.0, 1.0);
    float tall = max(flat_, vLong * 0.45);
    c.xy += up * (position.y - 0.22) * tall + vec2(up.y, -up.x) * position.x * iLook.x;
    c.z += 0.03;
    gl_Position = projectionMatrix * c;
  }
`;

const FRAG = /* glsl */ `
  varying vec2 vQuad;
  varying vec4 vLook;
  varying float vKind;
  varying float vLong;
  uniform sampler2D tNoise;
  uniform float uTime;

  vec3 burning(float t) {
    vec3 c = mix(vec3(0.95, 0.12, 0.0), vec3(1.6, 0.3, 0.015), smoothstep(0.0, 0.4, t));
    c = mix(c, vec3(2.3, 0.86, 0.12), smoothstep(0.38, 0.85, t));
    return mix(c, vec3(2.6, 1.9, 0.95), smoothstep(0.9, 1.35, t));
  }

  void main() {
    float heat = vLook.y;
    float age = vLook.z;
    float seed = vLook.w;
    if (vKind > 1.5) {
      float d = max(0.0, 1.0 - dot(vec2(vQuad.x, vQuad.y * 2.0 - 1.0), vec2(vQuad.x, vQuad.y * 2.0 - 1.0)));
      gl_FragColor = vec4(vec3(1.0, 0.34, 0.06) * d * d * heat * 0.2, 0.0);
      return;
    }
    if (vKind > 0.5) {
      float n = texture2D(tNoise, vec2(vQuad.x * 0.16 + seed, vQuad.y * vLong * 0.35)).r;
      float ends = smoothstep(0.0, 0.18, vQuad.y) * smoothstep(1.0, 0.7, vQuad.y);
      float d = (1.0 - abs(vQuad.x)) * ends + (n - 0.55) * 0.9;
      float soot = smoothstep(0.1, 0.55, d) * (1.0 - smoothstep(0.35, 1.0, age)) * 0.5;
      float rim = smoothstep(0.12, 0.3, d) * smoothstep(0.62, 0.34, d) * smoothstep(0.42, 0.62, n) * (1.0 - smoothstep(0.0, 0.45, age));
      gl_FragColor = vec4(vec3(1.7, 0.32, 0.03) * rim, max(soot, rim * 0.6));
      return;
    }
    float y = vQuad.y;
    float rise = uTime * (1.5 + heat * 0.8);
    // A tall column breaks into several tongues one above the other
    float tall = clamp(vLong / (vLook.x * 4.8), 1.0, 2.6);
    float n1 = texture2D(tNoise, vec2(vQuad.x * 0.17 + seed, y * 0.42 * tall - rise)).r - 0.5;
    float n2 = texture2D(tNoise, vec2(vQuad.x * 0.42 - seed, y * 0.95 * tall - rise * 1.7)).g - 0.5;
    // Broad at the root, drawn out to a tongue that whips from side to side
    float x = vQuad.x + (n1 * 1.5 + n2 * 0.5) * (y + (tall - 1.0) * 0.5);
    // (one that has left the fist tapers at both ends)
    float wide = mix(0.66, 0.1, pow(y, 0.75)) * sqrt(clamp(y / (age > 0.0 ? 0.6 : 0.2), 0.0, 1.0)) + 0.001;
    float body = 1.0 - abs(x) / wide + (n2 * 1.9 + n1 * 1.2) * (0.3 + y + (tall - 1.0) * 0.45) - age * age * 1.5 - y * 0.22;
    float a = smoothstep(0.0, 0.26, body) * smoothstep(1.0, 0.82, y);
    float t = clamp(body, 0.0, 1.1) * 0.75 + heat * 0.52 - y * 0.55 - age * 0.45;
    gl_FragColor = vec4(burning(t) * a, a * 0.8);
  }
`;

interface Lick {
  life: number;
  span: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  /** Which way the tongue points; leans with the draught upwards as it dies. */
  dir: THREE.Vector3;
  size: number;
  /** Length over width. */
  long: number;
  heat: number;
  seed: number;
}

interface Mark {
  life: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  seed: number;
}

/** What each fist remembers from one frame to the next. */
interface Fist {
  at: THREE.Vector3;
  vel: THREE.Vector3;
  heat: number;
  fresh: boolean;
}

const MARK_LIFE = 0.9;
const PILLAR_LIFE = 0.34;
const HANDS = [[BONE.EL_R, BONE.HA_R], [BONE.EL_L, BONE.HA_L]] as const;
/** Where clothes catch fire: node, offset outwards in metres. */
const CATCHES: [node: number, out: number][] = [[BONE.CHEST, 0.12], [BONE.SH_L, 0.05], [BONE.SH_R, 0.05], [BONE.PELVIS, 0.13], [BONE.KN_R, 0.06]];

const _at = new THREE.Vector3();
const _v = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _n = new THREE.Vector3();
const between = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Flames of the one fighter whose fists burn: a flicker at rest, a tongue behind every punch, a burst where it lands.
 * One draw call; nothing at all while nobody burns.
 */
export class FistFire {
  public readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly licks: Lick[] = [];
  private readonly marks: Mark[] = [];
  private readonly fists: Fist[] = [];
  private readonly dash: (Mark | null)[] = [null, null];
  /** Seconds the pillar at the end of an ultimate still burns. */
  private readonly pillar = [0, 0];
  private readonly clock = [0, 0];
  private nextLick = 0;
  private nextMark = 0;
  private count = 0;
  private time = 0;
  /** Frames drawn before the empty mesh may be left out. */
  private unseen = 3;

  constructor() {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    // One empty flame, so that the graphics driver builds the shader long before a fight needs it
    geo.instanceCount = 1;
    this.attrs = [['iPos', 3], ['iDir', 3], ['iLook', 4], ['iKind', 1]].map(([name, size]) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * (size as number)), size as number);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name as string, a);
      return a;
    });
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { tNoise: { value: vfxTextures().noise }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    for (let i = 0; i < MAX_LICKS; i++) this.licks.push({ life: 0, span: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), dir: new THREE.Vector3(), size: 0, long: 1, heat: 0, seed: 0 });
    for (let i = 0; i < MAX_MARKS; i++) this.marks.push({ life: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), seed: 0 });
    for (let i = 0; i < 4; i++) this.fists.push({ at: new THREE.Vector3(), vel: new THREE.Vector3(), heat: 0, fresh: true });
  }

  /** Flames thrown out where a burning fist lands; `power` 0..1. */
  public hit(att: Fighter, x: number, y: number, z: number, nx: number, nz: number, heavy: boolean): void {
    const power = heavy ? (att.attack?.breaksGuard ? 1.25 : 1) : 0.5;
    const n = Math.round(5 + power * 9);
    if (att.attack?.id === 'ultimate') {
      // Judged by the clock, so ask the fist that is out in front
      const [r, l] = HANDS.map(([, ha]) => att.ragdoll.pos[ha]);
      ({ x, y, z } = (r.x - l.x) * nx + (r.z - l.z) * nz > 0 ? r : l);
    }
    for (let i = 0; i < n; i++) {
      // Round the glove like a splash, more up than down, and a little on through the target
      const a = ((i + Math.random() * 0.7) / n) * Math.PI * 2;
      const out = between(1.6, 3.4) * (0.5 + power * 0.6);
      _v.set(-nz * Math.cos(a) * out + nx * 1.1, Math.sin(a) * out + 0.9, nx * Math.cos(a) * out + nz * 1.1);
      this.lick(_at.set(x, y, z).addScaledVector(_v, 0.02), _v, _v, between(0.07, 0.12) * (0.55 + power * 0.6), between(1.9, 2.8), 0.8 + power * 0.3, between(0.1, 0.16) + power * 0.08);
    }
  }

  public reset(): void {
    for (const l of this.licks) l.life = 0;
    for (const m of this.marks) m.life = 0;
    for (const f of this.fists) f.fresh = true;
    this.pillar.fill(0);
    this.dash.fill(null);
  }

  private lick(at: THREE.Vector3, vel: THREE.Vector3, dir: THREE.Vector3, size: number, long: number, heat: number, span: number): void {
    const l = this.licks[this.nextLick];
    this.nextLick = (this.nextLick + 1) % MAX_LICKS;
    l.life = l.span = span;
    l.pos.copy(at);
    l.vel.copy(vel);
    l.dir.copy(dir).normalize();
    l.size = size;
    l.long = long;
    l.heat = heat;
    l.seed = Math.random();
  }

  private put(kind: number, at: THREE.Vector3, dir: THREE.Vector3, width: number, heat: number, age: number, seed: number): void {
    if (this.count >= MAX) return;
    const [iPos, iDir, iLook, iKind] = this.attrs;
    iPos.setXYZ(this.count, at.x, at.y, at.z);
    iDir.setXYZ(this.count, dir.x, dir.y, dir.z);
    iLook.setXYZW(this.count, width, heat, age, seed);
    iKind.setX(this.count, kind);
    this.count++;
  }

  public update(fighters: [Fighter, Fighter], dt: number): void {
    this.time += dt;
    this.count = 0;
    fireLight.value.w = 0;
    for (const f of fighters) {
      if (getTrait(f.fighterClass).fire) this.burnFists(f, dt);
      this.burnClothes(f);
    }
    this.moveLicks(dt);

    const { geometry, material } = this.mesh;
    geometry.instanceCount = Math.max(1, this.count);
    material.uniforms.uTime.value = this.time;
    if (this.unseen > 0) this.unseen--;
    this.mesh.visible = this.count > 0 || this.unseen > 0;
    if (this.count === 0) return;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  /** How hot a fist should be right now. */
  private want(f: Fighter, hand: number): number {
    if (f.dead) return 0;
    if (f.victory) return hand === 0 ? 0.6 : 0.25;
    const atk = f.attack;
    if (!atk) return f.exhaustedTimer > 0 ? 0.06 : f.guardFactor > 0.5 ? 0.12 : 0.17;
    if (atk.multiHit) {
      const last = f.attackTime > atk.multiHit[atk.multiHit.length - 1] - 0.22;
      return last ? (hand === 0 ? 1.25 : 0.25) : Math.min(0.95, 0.4 + this.fists[f.id * 2 + hand].vel.length() * 0.09);
    }
    const { strike } = f.ragdoll;
    if ((strike === 'left') !== (hand === 1)) return 0.2;
    if (f.charging) return 0.5 + 0.75 * Math.min(1, f.charge / CHARGE.full);
    const full = (atk.breaksGuard ? 1.25 : atk.isHeavy ? 1 : 0.72);
    const c = contactTime(atk);
    return f.attackTime < c ? 0.3 + (full - 0.3) * (f.attackTime / c) : f.attackTime < atk.activeEnd ? full * 0.85 : 0.25;
  }

  private burnFists(f: Fighter, dt: number): void {
    const { pos } = f.ragdoll;
    const s = f.scale;
    for (let hand = 0; hand < 2; hand++) {
      const fist = this.fists[f.id * 2 + hand];
      const [el, ha] = HANDS[hand];
      _at.subVectors(pos[ha], pos[el]).normalize().multiplyScalar(0.02 * s).add(pos[ha]);
      if (fist.fresh || fist.at.distanceToSquared(_at) > 1) {
        fist.at.copy(_at);
        fist.vel.set(0, 0, 0);
        fist.fresh = false;
      }
      if (dt > 0) fist.vel.lerp(_v.subVectors(_at, fist.at).divideScalar(dt), Math.min(1, dt * 34));
      const want = this.want(f, hand);
      fist.heat += (want - fist.heat) * Math.min(1, dt * (want > fist.heat ? 16 : 7));
      const { heat, vel } = fist;
      const speed = vel.length();

      // Tongues laid end over end along the way, so that the punch draws one burning line
      if (f.attack && f.attackTime < f.attack.activeEnd && heat > 0.4 && speed > 2.6 && dt > 0) {
        const n = Math.min(3, Math.ceil(fist.at.distanceTo(_at) / 0.12));
        for (let i = 0; i < n; i++) {
          _n.lerpVectors(fist.at, _at, (i + Math.random()) / n);
          _dir.copy(vel).multiplyScalar(-1 / speed);
          _v.copy(vel).multiplyScalar(0.06);
          this.lick(_n, _v, _dir, between(0.05, 0.075) * (0.5 + heat * 0.6) * s, between(3.6, 4.6), heat * 0.8, between(0.08, 0.13) + heat * 0.05);
        }
      }
      fist.at.copy(_at);
      if (heat < 0.04) continue;

      const flicker = 1 + 0.1 * Math.sin(this.time * 23 + hand * 2 + f.id) + 0.07 * Math.sin(this.time * 41 + hand);
      _dir.set(0, 1, 0).addScaledVector(vel, -Math.min(0.13, 1.6 / (speed + 0.1)));
      _dir.normalize().multiplyScalar((0.1 + heat * 0.34) * (1 + Math.min(0.5, speed * 0.05)) * flicker * s);
      const width = (0.07 + heat * 0.075) * s;
      const seed = f.id * 0.31 + hand * 0.17;
      this.put(FLAME, _at, _dir, width, heat, 0, seed);
      if (heat > 0.45) this.put(FLAME, _at, _dir.multiplyScalar(0.62), width * 0.72, heat + 0.35, 0, seed + 0.5);
      if (heat > 0.5) {
        const { value: light } = fireLight;
        if (heat > light.w) light.set(_at.x, _at.y, _at.z, heat);
        const near = Math.max(0, 1 - _at.y / 2.2) * (heat - 0.4);
        if (near > 0.02) this.put(GLOW, _v.set(_at.x, 0.03, _at.z), _dir.set(1.1, 0, 0), 1.1, near, 0, 0);
      }
    }
    this.risePillar(f, dt);
    this.scorchDash(f);
  }

  /** The last blow of the ultimate goes up in one column, off the ground and gone. */
  private risePillar(f: Fighter, dt: number): void {
    const t = f.attack?.id === 'ultimate' ? f.attackTime : 0;
    const blows = f.attack?.multiHit;
    const last = t > 0 && blows ? blows[blows.length - 1] : 0;
    if (last && this.clock[f.id] < last && t >= last) this.pillar[f.id] = PILLAR_LIFE;
    this.clock[f.id] = t;
    if (this.pillar[f.id] <= 0) return;
    this.pillar[f.id] -= dt;
    const k = Math.min(1, 1 - this.pillar[f.id] / PILLAR_LIFE);
    const grown = 1 - (1 - k) ** 3;
    for (let i = 0; i < 3; i++) {
      const side = (i - 1) * 0.13;
      _n.set(f.x + Math.sin(f.ultYaw) * 0.72 + Math.cos(f.ultYaw) * side, 0.7 + 1.2 * k + i * 0.12, f.z + Math.cos(f.ultYaw) * 0.72 - Math.sin(f.ultYaw) * side);
      this.put(FLAME, _n, _dir.set(0, (0.8 + 1.7 * grown) * (1 - 0.18 * i), 0), 0.46 - 0.05 * i, 1.0, 0.05 + 0.8 * k * k, f.id * 0.4 + i * 0.29);
    }
  }

  /** A blink leaves a burnt line on the floor. */
  private scorchDash(f: Fighter): void {
    if (f.blinkTimer <= 0 || onWater()) {
      this.dash[f.id] = null;
      return;
    }
    let mark = this.dash[f.id];
    if (!mark) {
      mark = this.dash[f.id] = this.marks[this.nextMark];
      this.nextMark = (this.nextMark + 1) % MAX_MARKS;
      mark.from.set(f.x, 0.025, f.z);
      mark.seed = Math.random();
    }
    mark.to.set(f.x, 0.025, f.z);
    mark.life = MARK_LIFE;
  }

  /** A few small flames that cling to whoever was hit hard. */
  private burnClothes(f: Fighter): void {
    const { left } = f.ablaze;
    if (left <= 0) return;
    const { pos } = f.ragdoll;
    const fade = Math.min(1, left / 0.6);
    const chest = pos[BONE.CHEST];
    CATCHES.forEach(([node, out], i) => {
      // Each one dies down and comes back in its own time
      const alive = fade * (0.55 + 0.45 * Math.sin(this.time * (5 + i) + i * 2.3));
      if (alive < 0.12) return;
      const side = i * 2.4 + 0.7;
      _at.copy(pos[node]).add(_v.set(Math.sin(side) * out, 0, Math.cos(side) * out));
      if (node !== BONE.CHEST) _at.add(_v.subVectors(pos[node], chest).setY(0).normalize().multiplyScalar(0.05));
      this.put(FLAME, _at, _dir.set(-f.vx * 0.02, 0.15 + 0.13 * alive, -f.vz * 0.02), 0.05 + 0.035 * alive, 0.35 + 0.3 * alive, 0, i * 0.23);
    });
  }

  private moveLicks(dt: number): void {
    const keep = Math.exp(-7 * dt);
    for (const l of this.licks) {
      if (l.life <= 0) continue;
      l.life -= dt;
      if (l.life <= 0) continue;
      l.vel.multiplyScalar(keep);
      l.vel.y += 3 * dt;
      l.dir.y += 4 * dt;
      l.pos.addScaledVector(l.vel, dt);
      const age = 1 - l.life / l.span;
      _dir.copy(l.dir).normalize().multiplyScalar(l.size * l.long * (0.8 + 0.4 * age));
      this.put(FLAME, l.pos, _dir, l.size * (1 - age * 0.25), l.heat, age, l.seed);
    }
    for (const m of this.marks) {
      if (m.life <= 0) continue;
      m.life -= dt;
      _dir.subVectors(m.to, m.from);
      if (m.life > 0 && _dir.lengthSq() > 0.05) this.put(SCORCH, m.from, _dir, 0.2, 0, 1 - m.life / MARK_LIFE, m.seed);
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
