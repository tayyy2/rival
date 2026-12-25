import * as THREE from 'three';
import { Fighter } from '../entities/player';
import { BONE } from '../physics/ragdoll';
import { getWeaponSpec } from '../weapons/definitions';
import { MoteName, createMoteShapes } from './ultimateShapes';
import { vfxTextures } from './vfxShaders';

export type ElementId = 'water' | 'fire' | 'lightning' | 'wind' | 'earth';

/** Fighters who carry an element. */
export const ELEMENT_OF: Record<string, ElementId | undefined> = {
  poseidon: 'water',
  surtr: 'fire',
  raijin: 'lightning',
  fujin: 'wind',
  gaia: 'earth',
};

interface Nature {
  mote: MoteName;
  /** Main colour, shadows and outline, highlights. */
  look: [number, number, number];
  gravity: number;
  drag: number;
  /** Turns per second of loose pieces; without it they point where they fly. */
  tumble: number;
  /** Pieces given off per second at rest. */
  rate: number;
  /** Ribbon texture: repeats along and across, flow, number of separate lines. */
  weave: [number, number, number, number];
  /** Brightness of the hottest parts; past 1.45 they glow. */
  glow: number;
}

const NATURES: Record<ElementId, Nature> = {
  water: { mote: 'drop', look: [0x1787e8, 0x05204f, 0xc9f4ff], gravity: -9, drag: 0.6, tumble: 0, rate: 42, weave: [0.55, 0.16, 1.1, 0], glow: 1.15 },
  fire: { mote: 'flame', look: [0xff5a0c, 0x641004, 0xffd848], gravity: 3.4, drag: 2.2, tumble: 0, rate: 74, weave: [0.4, 0.22, 1.5, 0], glow: 2.1 },
  lightning: { mote: 'spark', look: [0x7a55ff, 0x3a1fb0, 0xfff27a], gravity: 0, drag: 5, tumble: 0, rate: 36, weave: [0.75, 0.42, 2.4, 0], glow: 2.2 },
  wind: { mote: 'leaf', look: [0x2fd08e, 0x0c6a50, 0xecfff2], gravity: -0.5, drag: 0.9, tumble: 1.6, rate: 28, weave: [0.35, 0.3, 1.9, 2], glow: 1.1 },
  earth: { mote: 'chip', look: [0xa9763f, 0x2b190d, 0xffc05a], gravity: -12, drag: 0.2, tumble: 1.2, rate: 20, weave: [0.7, 0.5, 0.4, 0], glow: 1.1 },
};

const ELEMENTS = Object.keys(NATURES) as ElementId[];
const MOTES = 260;
const PAIRS = 760;
const HISTORY = 12;
const TRAIL_LIFE = 0.17;
const RINGS = 6;
const TAU = Math.PI * 2;

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _side = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();

const smooth = THREE.MathUtils.smoothstep;
const spread = (n: number) => (Math.random() - 0.5) * n;
const dice = (i: number) => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

const PAINT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uDark;
  uniform vec3 uHot;
  uniform float uGlow;
  /** Step whose border is one pixel wide. */
  float cut(float edge, float x) {
    float w = max(fwidth(x), 0.0005) * 0.75;
    return smoothstep(edge - w, edge + w, x);
  }
`;

const MOTE_VERT = /* glsl */ `
  attribute vec3 aOut;
  attribute float aTone;
  attribute float aHull;
  attribute vec4 iAt;
  attribute vec4 iWay;
  varying vec3 vN;
  varying float vTone;
  varying float vHull;
  void main() {
    vec3 y = iWay.xyz;
    vec3 x = normalize(cross(y, abs(y.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 z = cross(x, y);
    float c = cos(iWay.w);
    float s = sin(iWay.w);
    mat3 turn = mat3(c * x + s * z, y, c * z - s * x);
    vTone = aTone;
    vHull = aHull;
    vN = mat3(viewMatrix) * turn * normal;
    vec4 mv = viewMatrix * vec4(iAt.xyz + turn * position * iAt.w, 1.0);
    mv.xyz += mat3(viewMatrix) * turn * aOut * aHull * min(0.0017 * -mv.z, iAt.w * 0.07);
    gl_Position = projectionMatrix * mv;
  }
`;

const MOTE_FRAG = /* glsl */ `
  ${PAINT}
  varying vec3 vN;
  varying float vTone;
  varying float vHull;
  void main() {
    float light = dot(normalize(vN), vec3(-0.35, 0.75, 0.56));
    float hot = smoothstep(0.3, 0.75, vTone);
    vec3 c = vTone < 0.0 ? mix(uColor, uDark, -vTone) : mix(uColor, uHot * uGlow, hot);
    c = mix(mix(c, uDark, 0.4), c, smoothstep(-0.35, 0.25, light));
    c = mix(c, uHot, 0.7 * smoothstep(0.74, 0.92, light));
    gl_FragColor = vec4(vHull > 0.5 ? mix(uDark, uColor, 0.3) : c * 1.1, 1.0);
  }
`;

const RIBBON_VERT = /* glsl */ `
  attribute vec4 aRib;
  varying vec4 vRib;
  void main() {
    vRib = aRib;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

/** Painted bands with torn ends: no blending, so they read on any background; multisampling smooths their edges. */
const RIBBON_FRAG = /* glsl */ `
  ${PAINT}
  varying vec4 vRib; // along in metres, across -1..1, gone 0..1, seed
  uniform sampler2D tNoise;
  uniform float uTime;
  uniform vec4 uWeave;
  void main() {
    float v = abs(vRib.y);
    float n = texture2D(tNoise, vec2(vRib.x * uWeave.x - uTime * uWeave.z, vRib.y * uWeave.y + vRib.w)).r;
    float fine = texture2D(tNoise, vec2(vRib.x * uWeave.x * 2.7 - uTime * uWeave.z * 1.6, vRib.y * uWeave.y * 2.3 + vRib.w * 3.0)).g;
    float edge = 1.0 - v * v * 0.35;
    float left = (n * 0.86 + fine * 0.14) * edge - mix(0.06, 0.95, vRib.z);
    float cover = cut(0.0, left);
    if (uWeave.w > 0.0) {
      v = abs(fract((vRib.y * 0.5 + 0.5) * uWeave.w + (n - 0.5) * 0.35) * 2.0 - 1.0);
      cover *= 1.0 - cut(0.8, v);
      v *= 1.18;
    }
    if (cover < 0.04) discard;
    float ink = max(cut(0.9, v), 1.0 - cut(0.024, left));
    // Three washes with soft borders, brightest along the middle
    vec3 c = mix(mix(uColor, uDark, 0.45), uColor, smoothstep(0.3, 0.48, n + (1.0 - v) * 0.2));
    float hot = max(smoothstep(0.5, 0.62, n * 0.8 + fine * 0.2), smoothstep(0.5, 0.12, v));
    c = mix(c, uHot, hot);
    c *= 1.1 + (uGlow - 1.0) * smoothstep(0.45, 0.0, v) * smoothstep(0.35, 0.6, n);
    gl_FragColor = vec4(mix(c, mix(uDark, uColor, 0.25), ink * 0.85), cover);
  }
`;

/** Ground set alight; `life` runs down to nothing. */
export interface FirePatch {
  owner: number;
  x: number;
  z: number;
  life: number;
}

type Uniforms = Record<string, THREE.IUniform>;

function paint(id: ElementId): Uniforms {
  const [color, dark, hot] = NATURES[id].look;
  return { uColor: { value: new THREE.Color(color) }, uDark: { value: new THREE.Color(dark) }, uHot: { value: new THREE.Color(hot) }, uGlow: { value: NATURES[id].glow } };
}

/** Outline and body of a small shape in one geometry, so that a whole swarm is a single draw. */
function withHull(shape: THREE.BufferGeometry): THREE.InstancedBufferGeometry {
  const count = shape.attributes.position.count;
  const geo = new THREE.InstancedBufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['aOut', 3], ['aTone', 1]] as const) {
    const from = shape.attributes[name].array;
    const to = new Float32Array(count * size * 2);
    to.set(from);
    // The hull is turned inside out, so only its far side shows round the edge
    for (let i = 0; i < count; i++) {
      const k = i - (i % 3) + 2 - (i % 3);
      for (let c = 0; c < size; c++) to[(count + i) * size + c] = from[k * size + c];
    }
    geo.setAttribute(name, new THREE.BufferAttribute(to, size));
  }
  geo.setAttribute('aHull', new THREE.BufferAttribute(new Float32Array(count * 2).fill(1, count), 1));
  shape.dispose();
  return geo;
}

/** Loose pieces of one element: drops, flames, sparks, leaves, stones. */
class Swarm {
  public readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly nature: Nature;
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(MOTES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly way = new THREE.InstancedBufferAttribute(new Float32Array(MOTES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  /** x, y, z, vx, vy, vz, age, life, size, seed */
  private readonly data = new Float32Array(MOTES * 10);
  private live = 0;
  private shown = 0;

  constructor(id: ElementId, shape: THREE.BufferGeometry) {
    this.nature = NATURES[id];
    const geo = withHull(shape);
    geo.setAttribute('iAt', this.at);
    geo.setAttribute('iWay', this.way);
    geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG, uniforms: paint(id) }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  public add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number): void {
    // Full: the newcomer takes the place of one already flying
    const i = (this.live < MOTES ? this.live++ : Math.floor(Math.random() * MOTES)) * 10;
    const { data: d } = this;
    d[i] = x;
    d[i + 1] = y;
    d[i + 2] = z;
    d[i + 3] = vx;
    d[i + 4] = vy;
    d[i + 5] = vz;
    d[i + 6] = 0;
    d[i + 7] = life;
    d[i + 8] = size;
    d[i + 9] = Math.random() * TAU;
  }

  public advance(dt: number): void {
    const { data: d, nature } = this;
    const slow = Math.exp(-nature.drag * dt);
    this.shown = 0;
    for (let n = 0; n < this.live; n++) {
      const i = n * 10;
      d[i + 6] += dt;
      const k = d[i + 6] / d[i + 7];
      if (k >= 1) {
        d.copyWithin(i, --this.live * 10, this.live * 10 + 10);
        n--;
        continue;
      }
      d[i + 3] *= slow;
      d[i + 4] = d[i + 4] * slow + nature.gravity * dt;
      d[i + 5] *= slow;
      for (let c = 0; c < 3; c++) d[i + c] += d[i + 3 + c] * dt;
      if (d[i + 1] < 0.03) {
        d[i + 1] = 0.03;
        d[i + 4] *= -0.35;
        d[i + 3] *= 0.6;
        d[i + 5] *= 0.6;
      }
      const spin = d[i + 9] + d[i + 6] * nature.tumble * TAU;
      if (nature.tumble > 0) _aim.set(Math.sin(spin * 0.7), Math.cos(spin * 0.7), Math.sin(d[i + 9]) * 0.6);
      else _aim.set(d[i + 3], d[i + 4] + (nature.gravity > 0 ? 1.2 : 0.01), d[i + 5]);
      this.put(d[i], d[i + 1], d[i + 2], _aim, spin, d[i + 8] * Math.min(1, k * 7 + 0.3) * (1 - k * k));
    }
  }

  /** One more piece for this frame only. */
  public put(x: number, y: number, z: number, way: THREE.Vector3, spin: number, size: number): void {
    if (this.shown >= MOTES) return;
    const i = this.shown++;
    way.normalize();
    this.at.setXYZW(i, x, y, z, size);
    this.way.setXYZW(i, way.x, way.y, way.z, spin);
  }

  public finish(): void {
    this.mesh.geometry.instanceCount = this.shown;
    this.mesh.visible = this.shown > 0;
    if (this.shown > 0) this.at.needsUpdate = this.way.needsUpdate = true;
  }

  public clear(): void {
    this.live = this.shown = 0;
    this.mesh.visible = false;
  }
}

/** All bands of one fighter in a single draw, laid anew every frame. */
class Ribbons {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pos = new THREE.BufferAttribute(new Float32Array(PAIRS * 6), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly rib = new THREE.BufferAttribute(new Float32Array(PAIRS * 8), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly index = new THREE.BufferAttribute(new Uint16Array(PAIRS * 6), 1).setUsage(THREE.DynamicDrawUsage);
  private pairs = 0;
  private corners = 0;
  private joined = false;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.pos);
    geo.setAttribute('aRib', this.rib);
    geo.setIndex(this.index);
    const uniforms = { ...paint('water'), tNoise: { value: vfxTextures().noise }, uTime: { value: 0 }, uWeave: { value: new THREE.Vector4() } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: RIBBON_VERT, fragmentShader: RIBBON_FRAG, uniforms, side: THREE.DoubleSide, alphaToCoverage: true }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  public begin(id: ElementId, time: number): void {
    const { uniforms: u } = this.mesh.material;
    const { look, weave, glow } = NATURES[id];
    u.uGlow.value = glow;
    u.uColor.value.setHex(look[0]);
    u.uDark.value.setHex(look[1]);
    u.uHot.value.setHex(look[2]);
    u.uWeave.value.fromArray(weave);
    u.uTime.value = time;
    this.pairs = this.corners = 0;
    this.joined = false;
  }

  public lift(): void {
    this.joined = false;
  }

  /** Next cross-section of the band: its middle and half its width. */
  public point(at: THREE.Vector3, half: THREE.Vector3, along: number, gone: number, seed: number): void {
    if (this.pairs >= PAIRS) return;
    const i = this.pairs++ * 2;
    this.pos.setXYZ(i, at.x - half.x, at.y - half.y, at.z - half.z);
    this.pos.setXYZ(i + 1, at.x + half.x, at.y + half.y, at.z + half.z);
    this.rib.setXYZW(i, along, -1, gone, seed);
    this.rib.setXYZW(i + 1, along, 1, gone, seed);
    if (this.joined) {
      const c = this.index.array;
      let k = this.corners;
      c[k++] = i - 2;
      c[k++] = i - 1;
      c[k++] = i;
      c[k++] = i - 1;
      c[k++] = i + 1;
      c[k++] = i;
      this.corners = k;
    }
    this.joined = true;
  }

  public finish(): void {
    this.mesh.visible = this.corners > 0;
    this.mesh.geometry.setDrawRange(0, this.corners);
    if (this.corners > 0) this.pos.needsUpdate = this.rib.needsUpdate = this.index.needsUpdate = true;
  }
}

/** A band closing round a point: opens after a hit, a block, a parry or a step. */
interface Ring {
  age: number;
  life: number;
  at: THREE.Vector3;
  u: THREE.Vector3;
  v: THREE.Vector3;
  from: number;
  to: number;
  width: number;
  /** Part of the full circle. */
  arc: number;
}

/** One weapon and the way it has just come. */
interface Edge {
  base: THREE.Vector3;
  tip: THREE.Vector3;
  last: THREE.Vector3;
  past: Float32Array;
  age: Float32Array;
  heat: number;
}

type Marker = 'fx_chest' | 'fx_head' | 'fx_hand_L' | 'fx_hand_R' | 'fx_back';
const MARKERS: Marker[] = ['fx_chest', 'fx_head', 'fx_hand_L', 'fx_hand_R', 'fx_back'];

interface Slot {
  element: ElementId | null;
  rig: Fighter['rig'] | null;
  marks: Partial<Record<Marker, THREE.Object3D>>;
  tips: (THREE.Object3D | undefined)[];
  searchIn: number;
  chest: THREE.Vector3;
  head: THREE.Vector3;
  handL: THREE.Vector3;
  handR: THREE.Vector3;
  back: THREE.Vector3;
  /** Middle of the stance on the floor. */
  feet: THREE.Vector3;
  footL: THREE.Vector3;
  footR: THREE.Vector3;
  /** Smoothed movement, which the aura hangs behind. */
  drift: THREE.Vector3;
  edges: [Edge, Edge];
  rings: Ring[];
  lifted: [boolean, boolean];
  owed: number;
  /** 0 while standing or walking, so arms and weapon can be read; 1 in an attack. */
  power: number;
  /** Seconds for which arcs still run over the rival. */
  shock: number;
  ribbons: Ribbons;
}

const v3 = () => new THREE.Vector3();
const edge = (): Edge => ({ base: v3(), tip: v3(), last: v3(), past: new Float32Array(HISTORY * 6), age: new Float32Array(HISTORY).fill(9), heat: 0 });

/** What fighters who wield an element carry about them and leave behind: aura, weapon, steps, hits, blocks and parries. */
export class ElementVfx {
  public readonly group = new THREE.Group();
  /** Off at the lowest render quality: half as many loose pieces. */
  public rich = true;
  private readonly swarms: Record<ElementId, Swarm>;
  private readonly slots: [Slot, Slot];
  private readonly eye = v3();
  /** Where the wind of the movement carries tongues of flame. */
  private blowX = 0;
  private blowZ = 0;
  private time = 0;

  constructor() {
    const shapes = createMoteShapes();
    this.swarms = Object.fromEntries(ELEMENTS.map((id) => [id, new Swarm(id, shapes[NATURES[id].mote])])) as Record<ElementId, Swarm>;
    this.slots = [this.createSlot(), this.createSlot()];
    for (const id of ELEMENTS) this.group.add(this.swarms[id].mesh);
    for (const s of this.slots) this.group.add(s.ribbons.mesh);
  }

  private createSlot(): Slot {
    return {
      element: null, rig: null, marks: {}, tips: [], searchIn: 0,
      chest: v3(), head: v3(), handL: v3(), handR: v3(), back: v3(), feet: v3(), footL: v3(), footR: v3(), drift: v3(),
      edges: [edge(), edge()],
      rings: Array.from({ length: RINGS }, () => ({ age: 9, life: 0, at: v3(), u: v3(), v: v3(), from: 0, to: 0, width: 0, arc: 1 })),
      lifted: [false, false], owed: 0, power: 0, shock: 0, ribbons: new Ribbons(),
    };
  }

  /** Shows one of each while shaders are built. */
  public setCompileWarmup(visible: boolean): void {
    for (const id of ELEMENTS) this.swarms[id].mesh.visible = visible;
    this.slots[0].ribbons.mesh.visible = visible;
  }

  public reset(): void {
    for (const id of ELEMENTS) this.swarms[id].clear();
    for (const s of this.slots) {
      s.ribbons.mesh.visible = false;
      s.drift.set(0, 0, 0);
      s.shock = 0;
      for (const r of s.rings) r.age = r.life;
      for (const e of s.edges) e.age.fill(9);
    }
  }

  // ---------------------------------------------------------------- Moments, set off by the engine

  /** A clean hit by fighter `id`, thrown along (nx, nz). */
  public hit(id: 0 | 1, x: number, y: number, z: number, nx: number, nz: number, heavy: boolean): void {
    const s = this.slots[id];
    if (!s.element) return;
    this.scatter(s.element, x, y, z, nx, nz, heavy ? 26 : 13, heavy ? 7.5 : 5.2);
    _a.set(-nz, 0, nx);
    _b.set(0, 1, 0);
    this.open(s, x, y, z, heavy ? 0.4 : 0.28, 0.15, heavy ? 1.15 : 0.7, heavy ? 0.34 : 0.2, 1);
    if (heavy) this.lay(s, x, z, 0.42, 0.3, 1.9, 0.3);
  }

  /** Fighter `id` takes a blow coming along (nx, nz) on the guard. */
  public block(id: 0 | 1, x: number, y: number, z: number, nx: number, nz: number): void {
    const s = this.slots[id];
    if (!s.element) return;
    this.scatter(s.element, x, y, z, -nx, -nz, 9, 3.6);
    _a.set(-nx * 0.35 - nz, 0, -nz * 0.35 + nx).normalize();
    _b.set(0, 1, 0);
    this.open(s, x, y - 0.1, z, 0.3, 0.55, 0.8, 0.26, 1);
  }

  public perfectParry(id: 0 | 1, x: number, y: number, z: number, nx: number, nz: number): void {
    const s = this.slots[id];
    if (!s.element) return;
    this.scatter(s.element, x, y, z, -nx, -nz, 30, 8);
    _a.set(-nz, 0, nx);
    _b.set(0, 1, 0);
    this.open(s, x, y, z, 0.5, 0.2, 1.7, 0.4, 1);
    _a.set(-nz, 0.5, nx).normalize();
    _b.set(nx * 0.4, 1, nz * 0.4).normalize();
    this.open(s, x, y, z, 0.42, 0.1, 1.1, 0.22, 0.8);
    this.lay(s, s.feet.x, s.feet.z, 0.55, 0.4, 2.6, 0.4);
  }

  /** Lightning left running over the rival of fighter `id`. */
  public shock(id: 0 | 1, seconds: number): void {
    this.slots[id].shock = seconds;
  }

  /** Where fighter `id` darts off along (dx, dz); wind tears the air open. */
  public gust(id: 0 | 1, x: number, y: number, z: number, dx: number, dz: number): void {
    const s = this.slots[id];
    if (!s.element) return;
    this.scatter(s.element, x, y, z, -dx, -dz, 12, 3.4);
    if (s.element !== 'wind') return;
    for (let i = 0; i < 3; i++) {
      _a.set(-dz, 0, dx);
      _b.set(0, 1, 0);
      this.open(s, x + dx * i * 0.55, y, z + dz * i * 0.55, 0.36 + i * 0.07, 0.25, 1.15 - i * 0.22, 0.3, 1);
    }
  }

  private scatter(id: ElementId, x: number, y: number, z: number, nx: number, nz: number, count: number, speed: number): void {
    const n = this.rich ? count : count >> 1;
    for (let i = 0; i < n; i++) {
      const go = speed * (0.35 + Math.random() * 0.75);
      this.swarms[id].add(x, y, z, nx * go + spread(speed * 0.9), spread(speed * 0.9) + speed * 0.25, nz * go + spread(speed * 0.9), 0.3 + Math.random() * 0.35, 0.09 + Math.random() * 0.12);
    }
  }

  /** Starts a ring in the plane of `_a` and `_b`. */
  private open(s: Slot, x: number, y: number, z: number, life: number, from: number, to: number, width: number, arc: number): void {
    let ring = s.rings[0];
    for (const r of s.rings) if (r.life - r.age < ring.life - ring.age) ring = r;
    ring.age = 0;
    ring.life = life;
    ring.at.set(x, y, z);
    ring.u.copy(_a);
    ring.v.copy(_b);
    ring.from = from;
    ring.to = to;
    ring.width = width;
    ring.arc = arc;
  }

  /** The same flat on the floor. */
  private lay(s: Slot, x: number, z: number, life: number, from: number, to: number, width: number): void {
    _a.set(1, 0, 0);
    _b.set(0, 0, 1);
    this.open(s, x, 0.05, z, life, from, to, width, 1);
  }

  // ---------------------------------------------------------------- Every frame

  public update(fighters: readonly [Fighter, Fighter], fires: readonly FirePatch[], camera: THREE.Camera, dt: number): void {
    this.time += dt;
    this.eye.copy(camera.position);
    for (const id of ELEMENTS) this.swarms[id].advance(dt);
    for (let i = 0; i < 2; i++) this.updateSlot(this.slots[i], fighters[i], fighters[1 - i], fires, dt);
    for (const id of ELEMENTS) this.swarms[id].finish();
  }

  private updateSlot(s: Slot, f: Fighter, rival: Fighter, fires: readonly FirePatch[], dt: number): void {
    s.element = ELEMENT_OF[f.fighterClass] ?? null;
    if (!s.element) {
      s.ribbons.mesh.visible = false;
      return;
    }
    this.follow(s, f, dt);
    const busy = !!f.attack || f.blinkTimer > 0 || f.parryWindow > 0 || f.throwTime > 0;
    s.power += ((busy ? 1 : 0) - s.power) * (1 - Math.exp(-dt * (busy ? 16 : 5)));
    s.ribbons.begin(s.element, this.time);
    // Out of sight in the middle of a blink
    if (f.rig.weaponGroup.visible) {
      this.emit(s, f, dt);
      this[s.element](s, f.scale);
      for (const e of s.edges) this.trail(s, e);
    }
    for (const r of s.rings) this.ring(s, r, dt);
    if (s.shock > 0) this.shocked(s, rival, dt);
    if (s.element === 'fire') for (const p of fires) if (p.owner === f.id) this.burn(s, p);
    s.ribbons.finish();
  }

  /** Reads where everything is, from the model's markers or else from the bones. */
  private follow(s: Slot, f: Fighter, dt: number): void {
    const { rig, ragdoll } = f;
    const { pos } = ragdoll;
    s.searchIn -= dt;
    if (s.rig !== rig || (s.searchIn < 0 && !s.marks.fx_chest)) {
      s.rig = rig;
      s.searchIn = 1;
      for (const name of MARKERS) s.marks[name] = rig.group.getObjectByName(name);
      s.tips = [rig.weaponGroup.getObjectByName('fx_tip'), rig.offhandGroup.getObjectByName('fx_tip')];
    }
    _v.copy(s.chest);
    this.place(s, s.chest, 'fx_chest', pos[BONE.CHEST]);
    this.place(s, s.head, 'fx_head', pos[BONE.HEAD]);
    this.place(s, s.handL, 'fx_hand_L', pos[BONE.HA_L]);
    this.place(s, s.handR, 'fx_hand_R', pos[BONE.HA_R]);
    this.place(s, s.back, 'fx_back', pos[BONE.CHEST]);
    if (!s.marks.fx_back) {
      s.back.x -= Math.sin(f.yaw) * 0.18;
      s.back.z -= Math.cos(f.yaw) * 0.18;
    }
    s.footL.copy(pos[BONE.FT_L]);
    s.footR.copy(pos[BONE.FT_R]);
    s.feet.set(pos[BONE.PELVIS].x, Math.min(pos[BONE.FT_L].y, pos[BONE.FT_R].y), pos[BONE.PELVIS].z);
    const leap = _v.distanceTo(s.chest);
    if (dt > 0 && leap < 1) s.drift.lerp(_v.subVectors(s.chest, _v).divideScalar(dt).clampLength(0, 8), Math.min(1, dt * 9));

    const long = getWeaponSpec(f.fighterClass).bladeLength * f.scale;
    for (let i = 0; i < 2; i++) {
      const e = s.edges[i];
      const hold = i === 0 ? rig.weaponGroup : rig.offhandGroup;
      const paired = i === 0 || hold.children.length > 0;
      e.base.copy(paired ? hold.position : s.handL);
      const tip = s.tips[i];
      if (tip) {
        tip.updateWorldMatrix(true, false);
        e.tip.setFromMatrixPosition(tip.matrixWorld);
      }
      else e.tip.copy(e.base).addScaledVector(_w.set(0, 1, 0).applyQuaternion(hold.quaternion), paired ? long : 0.1);
      this.record(e, s, f, dt, leap);
    }
    this.steps(s, f);
  }

  /** The matrices of this frame are only worked out when it is drawn, so a marker brings its own up to date. */
  private place(s: Slot, to: THREE.Vector3, name: Marker, bone: THREE.Vector3): void {
    const mark = s.marks[name];
    if (!mark) {
      to.copy(bone);
      return;
    }
    mark.updateWorldMatrix(true, false);
    to.setFromMatrixPosition(mark.matrixWorld);
  }

  private record(e: Edge, s: Slot, f: Fighter, dt: number, leap: number): void {
    if (dt <= 0) return;
    const speed = leap > 1 ? 0 : _v.subVectors(e.tip, e.last).divideScalar(dt).sub(s.drift).length();
    e.last.copy(e.tip);
    const want = f.attack && f.attack.id !== 'ultimate' ? smooth(speed, 3.5, 8) : 0;
    e.heat = Math.max(want, e.heat - dt * 7);
    for (let i = 0; i < HISTORY; i++) e.age[i] += dt / TRAIL_LIFE;
    if (leap > 1) e.age.fill(9);
    e.past.copyWithin(6, 0, (HISTORY - 1) * 6);
    e.age.copyWithin(1, 0, HISTORY - 1);
    e.base.toArray(e.past, 0);
    e.tip.toArray(e.past, 3);
    e.age[0] = 1 - e.heat;
  }

  /** The blade's way through the air, freshest at the blade. */
  private trail(s: Slot, e: Edge): void {
    if (e.base.distanceTo(e.tip) < 0.25) return;
    s.ribbons.lift();
    let along = 0;
    for (let i = 0; i < HISTORY; i++) {
      if (e.age[i] >= 1) break;
      _a.fromArray(e.past, i * 6);
      _b.fromArray(e.past, i * 6 + 3);
      if (i > 0) along += _b.distanceTo(_w);
      _w.copy(_b);
      _side.subVectors(_b, _a);
      _side.multiplyScalar(Math.min(0.36, 0.3 / _side.length()) * (1 - e.age[i] * 0.45));
      _v.copy(_b).addScaledVector(_side, -0.72);
      s.ribbons.point(_v, _side, along, e.age[i] * 0.85, 0.3);
    }
  }

  private steps(s: Slot, f: Fighter): void {
    const { pos } = f.ragdoll;
    const speed = Math.hypot(s.drift.x, s.drift.z);
    for (let i = 0; i < 2; i++) {
      const foot = pos[i ? BONE.FT_R : BONE.FT_L];
      const up = foot.y > 0.16 * f.scale;
      if (s.lifted[i] && !up && speed > 1.4 && s.element) {
        const run = f.sprinting || speed > 4.5;
        this.lay(s, foot.x, foot.z, run ? 0.42 : 0.32, 0.08, run ? 0.75 : 0.42, run ? 0.2 : 0.11);
        const n = run ? 6 : 2;
        for (let k = 0; k < n; k++) {
          this.swarms[s.element].add(foot.x + spread(0.2), 0.06, foot.z + spread(0.2), -s.drift.x * 0.2 + spread(1.6), 1.2 + Math.random() * 1.6, -s.drift.z * 0.2 + spread(1.6), 0.35 + Math.random() * 0.2, 0.06 + Math.random() * 0.07);
        }
      }
      s.lifted[i] = up;
    }
  }

  /** Loose pieces that the body, the hands and above all the weapon give off. */
  private emit(s: Slot, f: Fighter, dt: number): void {
    const id = s.element!;
    const swarm = this.swarms[id];
    const wild = f.attack?.id === 'ultimate' ? 2 : f.attack ? 1.4 : 1;
    s.owed = Math.min(8, s.owed + NATURES[id].rate * wild * (this.rich ? 1 : 0.5) * (id === 'fire' || id === 'lightning' ? 0.45 + 0.55 * s.power : 1) * dt);
    for (; s.owed >= 1; s.owed--) {
      const from = Math.random();
      const e = s.edges[Math.random() < 0.5 ? 0 : 1];
      const size = (0.6 + Math.random() * 0.8) * f.scale;
      if (from < 0.45) _v.lerpVectors(e.base, e.tip, 0.25 + Math.random() * 0.75);
      else if (from < 0.75) _v.lerpVectors(Math.random() < 0.5 ? s.handL : s.handR, s.chest, Math.random() * 0.4);
      else _v.copy(Math.random() < 0.5 ? s.footL : s.footR).add(_w.set(spread(0.24), 0.04, spread(0.24)));
      const { x: dx, z: dz } = s.drift;
      if (id === 'fire') swarm.add(_v.x + spread(0.06), _v.y, _v.z + spread(0.06), dx * 0.4 + spread(0.4), 0.5 + Math.random() * 0.6, dz * 0.4 + spread(0.4), 0.3 + Math.random() * 0.35, 0.13 * size);
      else if (id === 'water') swarm.add(_v.x, _v.y, _v.z, dx * 0.5 + spread(1.2), 0.6 + Math.random(), dz * 0.5 + spread(1.2), 0.5 + Math.random() * 0.25, 0.09 * size);
      else if (id === 'lightning') swarm.add(_v.x, _v.y, _v.z, dx * 0.5 + spread(4), spread(4), dz * 0.5 + spread(4), 0.14 + Math.random() * 0.14, 0.2 * size);
      else if (id === 'wind') {
        // Carried round the body, slowly drifting outwards
        const a = Math.random() * TAU;
        const r = 0.4 + Math.random() * 0.25;
        swarm.add(s.feet.x + Math.cos(a) * r, s.feet.y + 0.3 + Math.random() * 1.4, s.feet.z + Math.sin(a) * r, dx * 0.6 - Math.sin(a) * 2.4, 0.7 + Math.random() * 0.5, dz * 0.6 + Math.cos(a) * 2.4, 0.7 + Math.random() * 0.4, 0.15 * size);
      } else swarm.add(_v.x, _v.y, _v.z, dx * 0.4 + spread(0.7), 0.5, dz * 0.4 + spread(0.7), 0.5 + Math.random() * 0.3, 0.045 * size);
    }
  }

  // ---------------------------------------------------------------- Auras

  /** Point on a coil round the body, `u` from the feet to the top; hangs back when the body moves. */
  private coil(s: Slot, u: number, angle: number, radius: number, scale: number): void {
    const tall = THREE.MathUtils.clamp(s.head.y - s.feet.y, 0.5, 2.2);
    const lag = 0.05 * u;
    _v.set(s.feet.x + Math.cos(angle) * radius * scale - s.drift.x * lag, s.feet.y + 0.12 + u * tall, s.feet.z + Math.sin(angle) * radius * scale - s.drift.z * lag);
  }

  protected water(s: Slot, scale: number): void {
    // One long band round the body, two more down the arms, the rest runs along the weapon
    s.ribbons.lift();
    for (let i = 0; i < 26; i++) {
      const u = i / 25;
      const a = u * 7.4 - this.time * 2.1;
      this.coil(s, u * 0.76 + 0.03 * Math.sin(this.time * 2.6 + u * 8), a, 0.5 - 0.1 * Math.sin(u * Math.PI), scale);
      _side.set(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).multiplyScalar(0.105 * scale * Math.sin(Math.PI * Math.min(1, u * 1.02 + 0.02)) + 0.008);
      s.ribbons.point(_v, _side, u * 3.4, 0.16 + 0.3 * smooth(u, 0.75, 1), 0);
    }
    for (const e of s.edges) this.sheath(s, e.base, e.tip, 0.075 * scale, 2);
    this.sleeves(s, 0.13 * scale, 2.6);
    for (const foot of [s.footL, s.footR]) {
      s.ribbons.lift();
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * TAU;
        const r = (0.26 + 0.035 * Math.sin(a * 3 + this.time * 4)) * scale;
        _v.set(foot.x + Math.cos(a) * r, Math.max(0.03, foot.y - 0.06), foot.z + Math.sin(a) * r);
        s.ribbons.point(_v, _side.set(Math.cos(a) * 0.065, 0.015, Math.sin(a) * 0.065), a * r * 2, 0.24, 0.8);
      }
    }
  }

  /** Bands wound round both forearms. */
  private sleeves(s: Slot, radius: number, speed: number): void {
    this.sheath(s, _p.lerpVectors(s.handR, s.chest, 0.62), s.handR, radius, speed);
    this.sheath(s, _p.lerpVectors(s.handL, s.chest, 0.62), s.handL, radius, -speed);
  }

  protected fire(s: Slot, scale: number): void {
    this.blowX = s.drift.x * 0.09;
    this.blowZ = s.drift.z * 0.09;
    const calm = 0.5 + 0.5 * s.power;
    for (let k = 0; k < 2; k++) {
      const hand = k ? s.handL : s.handR;
      // Up the forearm only in an attack
      for (let b = 0; b < 3; b++) {
        const grow = b === 0 ? calm : s.power;
        if (grow > 0.08) this.tongue(s, _a.lerpVectors(hand, s.chest, b * 0.2), (0.54 - b * 0.09) * scale * grow * this.lick(k * 3 + b), 0.135 * scale * (0.4 + 0.6 * grow), k * 3 + b);
      }
      const foot = k ? s.footL : s.footR;
      for (let b = 0; b < 2; b++) this.tongue(s, _a.copy(foot).add(_w.set(b * 0.14 - 0.07, -0.02, 0.07 - b * 0.14)), 0.34 * scale * this.lick(20 + k * 2 + b), 0.09 * scale, 20 + k * 2 + b);
      const e = s.edges[k];
      if (e.base.distanceTo(e.tip) < 0.25) continue;
      for (let b = 0; b < 7; b++) this.tongue(s, _a.lerpVectors(e.base, e.tip, 0.25 + b * 0.125), (0.3 + 0.1 * (b % 2)) * scale * calm * this.lick(8 + k * 7 + b), 0.105 * scale * (0.3 + 0.7 * calm), 8 + k * 7 + b);
    }
    this.tongue(s, s.back, 0.55 * scale * calm * this.lick(30), 0.12 * scale * calm, 30);
  }

  /** How high a tongue of flame stands just now, about 1. */
  private lick(seed: number): number {
    return 0.95 + 0.22 * Math.sin(this.time * 7 + seed * 2);
  }

  private tongue(s: Slot, from: THREE.Vector3, long: number, wide: number, seed: number): void {
    s.ribbons.lift();
    for (let i = 0; i < 7; i++) {
      const u = i / 6;
      const sway = Math.sin(this.time * 9 - u * 5 + seed * 1.7) * 0.18 * u * long;
      _v.set(from.x - this.blowX * u + sway, from.y + long * u - 0.05, from.z - this.blowZ * u + sway * 0.6);
      this.across(_v, _w.set(-this.blowX, long, -this.blowZ), wide * (0.55 + 1.2 * u) * (1 - u) ** 0.8 + 0.004);
      s.ribbons.point(_v, _side, u * long * 1.6, 0.05 + u * 0.45, seed * 0.37);
    }
  }

  /** Burning ground: low flames round the edge, taller ones inside. Exactly as wide as it hurts. */
  private burn(s: Slot, p: FirePatch): void {
    const strong = smooth(p.life, 0, 0.5);
    this.blowX = this.blowZ = 0;
    for (let i = 0; i < 17; i++) {
      const inner = i >= 11;
      const a = inner ? i * 2.4 : (i / 11) * TAU + dice(i) * 0.25;
      const r = inner ? 0.25 + 0.5 * dice(i + 5) : 1.08 + 0.1 * dice(i + 5);
      _a.set(p.x + Math.cos(a) * r, 0.05, p.z + Math.sin(a) * r);
      this.tongue(s, _a, (inner ? 0.75 : 0.45) * (0.75 + 0.5 * dice(i + 9)) * this.lick(i) * strong + 0.02, 0.17 * strong + 0.01, 40 + i);
    }
    s.ribbons.lift();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * TAU;
      _v.set(p.x + Math.cos(a) * 1.13, 0.035, p.z + Math.sin(a) * 1.13);
      s.ribbons.point(_v, _side.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12), a * 1.2, 0.2 + 0.6 * (1 - strong), 0.4);
    }
  }

  /** `_side`, set across a line and square to the view. */
  private across(at: THREE.Vector3, along: THREE.Vector3, half: number): void {
    _side.subVectors(this.eye, at).cross(along).normalize().multiplyScalar(half);
  }

  protected lightning(s: Slot, scale: number): void {
    const [r, l] = s.edges;
    // One thin arc along each club while nothing happens; the second, and those up the arms, come with the attack
    const p = s.power;
    this.arc(s, r.base, r.tip, 0.1 * scale, 0, 0.55 + 0.65 * p);
    this.arc(s, l.base, l.tip, 0.1 * scale, 2, 0.55 + 0.65 * p);
    if (p > 0.1) {
      this.arc(s, r.tip, r.base, 0.13 * scale, 1, p);
      this.arc(s, l.tip, l.base, 0.13 * scale, 3, p);
      this.arc(s, s.handR, s.chest, 0.17 * scale, 4, 1.25 * p);
      this.arc(s, s.handL, s.chest, 0.17 * scale, 5, 1.25 * p);
    }
    this.arc(s, s.footL, s.footR, 0.12 * scale, 6);
    for (let i = 7; i < 11; i++) {
      // From the feet and shins into the floor, or a short way down when in the air
      const foot = i % 2 ? s.footL : s.footR;
      const a = dice(Math.floor(this.time * 7 + i * 0.37) + i * 9) * TAU;
      _a.set(foot.x + Math.cos(a) * 0.42 * scale, Math.max(0.03, foot.y - 0.35), foot.z + Math.sin(a) * 0.42 * scale);
      _b.copy(foot).setY(foot.y + (i < 9 ? 0.32 : 0.05) * scale);
      this.arc(s, _b, _a, 0.13 * scale, i, 0.65 + 0.35 * p);
    }
  }

  private shocked(s: Slot, rival: Fighter, dt: number): void {
    s.shock -= dt;
    const { pos } = rival.ragdoll;
    this.arc(s, pos[BONE.HEAD], pos[BONE.PELVIS], 0.24, 11, 1.5);
    this.arc(s, pos[BONE.HA_L], pos[BONE.CHEST], 0.2, 12, 1.4);
    this.arc(s, pos[BONE.HA_R], pos[BONE.CHEST], 0.2, 13, 1.4);
    this.arc(s, pos[BONE.PELVIS], pos[BONE.FT_L], 0.2, 14, 1.4);
    this.arc(s, pos[BONE.CHEST], pos[BONE.FT_R], 0.26, 15, 1.4);
  }

  /** Crooked line that jumps to a new course a few times a second. */
  private arc(s: Slot, from: THREE.Vector3, to: THREE.Vector3, wild: number, seed: number, thick = 1): void {
    const beat = this.time * 7 + seed * 0.37;
    const roll = Math.floor(beat) * 31 + seed * 7;
    const old = beat - Math.floor(beat);
    s.ribbons.lift();
    for (let i = 0; i < 8; i++) {
      const u = i / 7;
      const off = Math.sin(u * Math.PI) ** 0.5 * wild;
      _v.lerpVectors(from, to, u);
      _v.x += (dice(roll + i * 3) - 0.5) * 2 * off;
      _v.y += (dice(roll + i * 3 + 1) - 0.5) * 2 * off;
      _v.z += (dice(roll + i * 3 + 2) - 0.5) * 2 * off;
      this.across(_v, _w.subVectors(to, from), (0.066 - 0.028 * u) * (1 - old * 0.35) * thick);
      s.ribbons.point(_v, _side, u, 0, seed * 0.13);
    }
  }

  protected wind(s: Slot, scale: number): void {
    for (let b = 0; b < 2; b++) {
      const turn = this.time * 4.2 + b * 2.8;
      const rise = (this.time * 0.35 + b / 2) % 1;
      s.ribbons.lift();
      for (let i = 0; i < 18; i++) {
        const u = i / 17;
        const a = turn + u * 3.6;
        this.coil(s, rise * 0.72 + u * 0.16, a, 0.48 + 0.08 * b, scale);
        _side.set(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).multiplyScalar(0.13 * scale * Math.sin(Math.PI * Math.min(1, u + 0.03)) + 0.003);
        s.ribbons.point(_v, _side, u * 2.6, 0.1 + 0.5 * Math.abs(rise * 2 - 1) ** 3, b * 0.31);
      }
    }
    for (const e of s.edges) this.sheath(s, e.base, e.tip, 0.09 * scale, 5);
    this.sleeves(s, 0.12 * scale, 5);
  }

  /** A band wound round a weapon or an arm. */
  private sheath(s: Slot, from: THREE.Vector3, to: THREE.Vector3, radius: number, speed: number): void {
    const long = from.distanceTo(to);
    if (long < 0.15) return;
    _aim.subVectors(to, from).divideScalar(long);
    _a.set(0, 1, 0).cross(_aim);
    if (_a.lengthSq() < 0.01) _a.set(1, 0, 0);
    _a.normalize();
    _b.crossVectors(_aim, _a);
    s.ribbons.lift();
    for (let i = 0; i < 16; i++) {
      const u = i / 15;
      const a = u * 9 - this.time * speed;
      const r = radius * (1.25 - 0.5 * u);
      _v.copy(from).addScaledVector(_aim, long * (0.25 + 0.8 * u)).addScaledVector(_a, Math.cos(a) * r).addScaledVector(_b, Math.sin(a) * r);
      _side.copy(_aim).multiplyScalar(Math.min(0.09, long * 0.2) * Math.sin(Math.PI * Math.min(1, u + 0.04)) + 0.004);
      s.ribbons.point(_v, _side, u * long * 1.5, 0.14, 0.6);
    }
  }

  protected earth(s: Slot, scale: number): void {
    const swarm = this.swarms.earth;
    for (let i = 0; i < 5; i++) {
      const a = this.time * 0.9 + (i / 5) * TAU + dice(i) * 0.6;
      this.coil(s, 0.1 + 0.6 * dice(i + 3) + 0.03 * Math.sin(this.time * 1.7 + i), a, 0.52 + 0.1 * dice(i + 7), scale);
      swarm.put(_v.x, _v.y, _v.z, _aim.set(Math.sin(i), 1, Math.cos(i * 2)), this.time * (0.5 + dice(i)) + i, (0.1 + 0.06 * dice(i + 11)) * scale);
    }
    for (let i = 0; i < 16; i++) {
      // Four to each hand and foot
      const limb = i & 3;
      const at = limb === 0 ? s.handL : limb === 1 ? s.handR : limb === 2 ? s.footL : s.footR;
      const a = this.time * (limb % 2 ? 2.2 : -2.2) + (i >> 2) * (TAU / 4);
      _v.set(at.x + Math.cos(a) * 0.17 * scale, Math.max(0.05, at.y + 0.05 * Math.sin(a * 2 + limb)), at.z + Math.sin(a) * 0.17 * scale);
      swarm.put(_v.x, _v.y, _v.z, _aim.set(Math.sin(i), 1, 0.4), a + i, (0.075 + 0.035 * dice(i + 2)) * scale);
    }
    // Shards clinging to the weapon
    for (const e of s.edges) {
      if (e.base.distanceTo(e.tip) < 0.25) continue;
      _aim.subVectors(e.tip, e.base).normalize();
      for (let i = 0; i < 4; i++) {
        const a = this.time * 1.8 + i * 1.6;
        _v.lerpVectors(e.base, e.tip, 0.7 + i * 0.13).add(_w.set(Math.cos(a), Math.sin(a * 0.7), Math.sin(a)).multiplyScalar(0.2 * scale));
        swarm.put(_v.x, _v.y, _v.z, _side.copy(_aim), a, (0.045 + 0.02 * (i % 2)) * scale);
      }
    }
    // Sand running round the feet
    s.ribbons.lift();
    for (let i = 0; i < 22; i++) {
      const u = i / 21;
      const a = u * 5.2 - this.time * 1.3;
      _v.set(s.feet.x + Math.cos(a) * 0.5 * scale, s.feet.y + 0.07 + 0.05 * Math.sin(u * 9 + this.time * 2), s.feet.z + Math.sin(a) * 0.5 * scale);
      _side.set(Math.cos(a) * 0.05, 0.075 * Math.sin(u * Math.PI) + 0.004, Math.sin(a) * 0.05);
      s.ribbons.point(_v, _side, u * 3, 0.28, 0.2);
    }
  }

  private ring(s: Slot, r: Ring, dt: number): void {
    if (r.age >= r.life) return;
    r.age += dt;
    const k = Math.min(1, r.age / r.life);
    const radius = r.from + (r.to - r.from) * (1 - (1 - k) ** 3);
    const width = r.width * 0.5 * (1 - k * 0.7);
    s.ribbons.lift();
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * TAU * r.arc;
      // Lightning has corners
      const kink = s.element === 'lightning' ? 1 + (dice(i % 22) - 0.5) * 0.45 : 1;
      _side.copy(r.u).multiplyScalar(Math.cos(a)).addScaledVector(r.v, Math.sin(a));
      _v.copy(r.at).addScaledVector(_side, radius * kink);
      s.ribbons.point(_v, _side.multiplyScalar(width), a * r.to, 0.05 + k * 0.8, 0.5);
    }
  }

  public dispose(): void {
    for (const id of ELEMENTS) {
      this.swarms[id].mesh.geometry.dispose();
      this.swarms[id].mesh.material.dispose();
    }
    for (const s of this.slots) {
      s.ribbons.mesh.geometry.dispose();
      s.ribbons.mesh.material.dispose();
    }
  }
}
