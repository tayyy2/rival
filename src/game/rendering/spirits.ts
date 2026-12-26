import * as THREE from 'three';
import { vfxTextures } from './vfxShaders';

/*
 * Apparitions of light: weapons many times life size, the emblem behind an awakened fighter, columns, flames behind
 * the body and seals on the ground. All of them are handed out afresh every frame, so nothing is ever left behind.
 */

const SPIRIT_VERT = /* glsl */ `
  attribute float aAlong;
  attribute float aRim;
  varying float vRim;
  varying vec2 vSeed;
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vObj;
  varying float vAlong;
  void main() {
    vObj = position;
    vSeed = modelMatrix[3].xz * 0.37;
    vAlong = aAlong;
    vRim = aRim;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalMatrix * normal;
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

/** Clear inside, bright at the edges, with light running along it. */
const SPIRIT_FRAG = /* glsl */ `
  varying vec3 vN;
  varying vec3 vView;
  varying vec3 vObj;
  varying float vAlong;
  varying float vRim;
  varying vec2 vSeed;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform vec3 uHot;
  uniform float uPower;
  uniform float uGone;
  uniform float uTime;
  void main() {
    float n = texture2D(tNoise, vObj.xy * 0.55 + vec2(0.0, -uTime * 0.7) + vObj.z * 0.3 + vSeed).r;
    float burn = n - uGone * 1.05;
    if (uGone > 0.0 && burn < 0.0) discard;
    float edge = 1.0 - abs(dot(normalize(vN), normalize(vView)));
    float run = pow(0.5 + 0.5 * sin(vAlong * 9.0 - uTime * 11.0), 6.0);
    // The edges of a blade gleam, its flat stays deep
    float keen = pow(vRim, 5.0);
    float glow = 0.42 + 0.3 * n + 1.3 * keen + 0.5 * run + 1.5 * pow(edge, 2.2);
    glow += uGone > 0.0 ? 2.0 * smoothstep(0.13, 0.0, burn) : 0.0;
    // A deep colour, so that it stays a colour in front of a bright sky
    vec3 c = mix(pow(uColor, vec3(1.4)), uHot, clamp(pow(edge, 3.5) * 0.6 + run * 0.18 + keen * 0.6, 0.0, 1.0));
    float a = uPower * smoothstep(0.7, 1.8, length(vView));
    gl_FragColor = vec4(c * glow * a, a * (0.62 + 0.25 * edge));
  }
`;

const BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vFace;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;

/** A column of light. Only its far wall is drawn, so it stands behind whoever is inside. */
const BEAM_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying float vFace;
  varying float vDepth;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform vec3 uHot;
  uniform float uPower;
  uniform float uTime;
  void main() {
    float up = vUv.y;
    float streak = smoothstep(0.35, 0.8, texture2D(tNoise, vec2(vUv.x * 6.0, up * 0.12 - uTime * 1.3)).r);
    float a = (0.4 + 0.8 * streak) * (1.0 - up) * pow(vFace, 1.4) * uPower * smoothstep(0.8, 2.2, vDepth);
    vec3 c = mix(pow(uColor, vec3(1.4)), uHot, pow(vFace, 5.0) * 0.35 + streak * 0.15);
    gl_FragColor = vec4(c * a * 1.25, a * 0.55);
  }
`;

/** Flames that stand behind a body and lick up round its outline. */
const AURA_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform vec3 uHot;
  uniform float uPower;
  uniform float uTime;
  void main() {
    float up = vUv.y;
    float x = (vUv.x - 0.5) * 2.0;
    float slow = texture2D(tNoise, vec2(x * 0.45, up * 0.5 - uTime * 0.6)).r;
    float fine = texture2D(tNoise, vec2(x * 1.3 + 0.3, up * 1.1 - uTime * 1.25)).g;
    float torn = (slow - 0.5) * 0.9 + (fine - 0.5) * 0.55;
    // Broad at the hips, drawn to a point above the head
    float width = 0.62 * smoothstep(-0.12, 0.16, up) * (1.0 - smoothstep(0.3, 1.0, up) * 0.95);
    float in_ = width + torn * (0.2 + up * 0.5) - abs(x);
    float body = smoothstep(0.0, 0.22, in_);
    float rim = body * (1.0 - smoothstep(0.1, 0.42, in_));
    float a = (body * 0.42 + rim * 0.55) * smoothstep(0.0, 0.05, up) * smoothstep(1.0, 0.85, up) * smoothstep(1.0, 0.86, abs(x)) * uPower;
    vec3 c = mix(pow(uColor, vec3(1.4)), uHot, smoothstep(0.45, 0.85, fine) * rim * 0.7);
    gl_FragColor = vec4(c * a * (0.95 + rim * 0.95), a * 0.62);
  }
`;

const FLAT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** A seal drawn on the ground: rings that turn against each other, with as many points as uPoints. */
const SEAL_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform vec3 uHot;
  uniform float uPower;
  uniform float uOpen;
  uniform float uPoints;
  uniform float uTime;
  float line(float d, float w) { float px = fwidth(d) * 1.3; return smoothstep(w + px, w - px, abs(d)); }
  void main() {
    vec2 q = (vUv - 0.5) * 2.0;
    float r = length(q);
    if (r > 1.0) discard;
    float a = atan(q.y, q.x);
    float turn = 6.2831853 / uPoints;
    float spin = uTime * 0.7;
    float ink = line(r - 0.95, 0.012) + line(r - 0.88, 0.005) + line(r - 0.5, 0.008);
    // Star polygon between the two rings
    float s1 = mod(a + spin, turn) - turn * 0.5;
    ink += line(r * cos(s1) - 0.86 * cos(turn * 0.5), 0.007) * step(r, 0.88);
    float s2 = mod(a - spin * 1.4, turn) - turn * 0.5;
    ink += line(r * cos(s2) - 0.5 * cos(turn * 0.5) , 0.006) * step(r, 0.51);
    // Short strokes round the rim
    float t = fract((a - spin * 0.6) / 6.2831853 * uPoints * 6.0);
    ink += smoothstep(0.32, 0.24, abs(t - 0.5)) * line(r - 0.915, 0.018);
    float ray = pow(max(0.0, cos((a + spin * 0.5) * uPoints)), 10.0) * smoothstep(0.88, 0.2, r) * 0.35;
    float n = texture2D(tNoise, q * 0.8 + uTime * 0.05).r;
    float wash = smoothstep(1.0, 0.55, r) * 0.16 * (0.5 + n);
    float shown = smoothstep(uOpen, uOpen - 0.12, r);
    float v = (min(ink, 1.3) * (0.65 + 0.6 * n) + ray + wash) * shown * uPower;
    gl_FragColor = vec4(mix(pow(uColor, vec3(1.4)), uHot, clamp(ink * 0.3, 0.0, 0.35)) * v * 1.3, min(v * 0.5, 0.8));
  }
`;

function additive(vertexShader: string, fragmentShader: string, more: Record<string, THREE.IUniform>, side: THREE.Side): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      tNoise: { value: vfxTextures().noise },
      uColor: { value: new THREE.Color() },
      uHot: { value: new THREE.Color() },
      uPower: { value: 0 },
      uTime: { value: 0 },
      ...more,
    },
    side,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
  });
}

// ---------------------------------------------------------------- Shapes: along +Y, point up, one metre long unless noted

type V3 = [number, number, number];

/** Joins parts and writes how far along Y every point lies. */
function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const rim: number[] = [];
  for (const part of parts) {
    const g = part.index ? part.toNonIndexed() : part;
    g.computeVertexNormals();
    pos.push(...(g.getAttribute('position').array as Float32Array));
    nor.push(...(g.getAttribute('normal').array as Float32Array));
    const count = g.getAttribute('position').count;
    const edge = g.getAttribute('aRim');
    for (let i = 0; i < count; i++) rim.push(edge ? edge.getX(i) : 0);
    if (g !== part) g.dispose();
    part.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 1));
  geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 === 1), 1));
  return geo;
}

const move = (g: THREE.BufferGeometry, at: V3, turn: V3 = [0, 0, 0]) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1)));
  return g;
};
const box = (x: number, y: number, z: number, at: V3, turn?: V3) => move(new THREE.BoxGeometry(x, y, z), at, turn);

/** Four-sided blade through [height, half width] points, `thick` half as deep as wide. */
function blade(profile: [number, number][], thick: number, bend = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  profile.forEach(([y, w], i) => {
    const x = bend * y * y;
    pos.push(x - w, y, 0, x, y, w * thick, x + w, y, 0, x, y, -w * thick);
    if (i === 0) return;
    const b = i * 4;
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      index.push(b - 4 + k, b - 4 + n, b + k, b - 4 + n, b + n, b + k);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Two cutting edges, two ridges
  geo.setAttribute('aRim', new THREE.Float32BufferAttribute(profile.flatMap(() => [1, 0, 1, 0]), 1));
  geo.setIndex(index);
  return geo;
}

const SHAPES = {
  sword: () => join([
    blade([[0.2, 0.034], [0.26, 0.04], [0.84, 0.032], [1, 0.001]], 0.3),
    blade([[-0.02, 0.012], [0.0, 0.017], [0.19, 0.014]], 1),
    box(0.2, 0.022, 0.04, [0, 0.195, 0]),
  ]),
  spear: () => join([
    blade([[-0.1, 0.004], [0.0, 0.009], [0.76, 0.009]], 1),
    blade([[0.73, 0.004], [0.79, 0.034], [0.86, 0.026], [1, 0.001]], 0.3),
    box(0.075, 0.012, 0.02, [0, 0.755, 0]),
  ]),
  hammer: () => join([
    blade([[-0.08, 0.018], [0, 0.022], [0.8, 0.02]], 1),
    box(0.42, 0.22, 0.24, [0, 0.86, 0]),
    box(0.06, 0.27, 0.29, [-0.2, 0.86, 0]),
    box(0.06, 0.27, 0.29, [0.2, 0.86, 0]),
  ]),
  /** Half moon, horns at +X and -X, bulging towards +Y. */
  moon: () => {
    const rows = 26;
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= rows; i++) {
      const a = (i / rows - 0.5) * Math.PI * 1.12;
      pts.push([Math.sin(a), Math.cos(a), Math.sin((i / rows) * Math.PI)]);
    }
    const pos: number[] = [];
    const index: number[] = [];
    pts.forEach(([x, y, k], i) => {
      const inner = 1 - 0.36 * k;
      const mid = 1 - 0.16 * k;
      pos.push(x, y, 0, x * mid, y * mid, 0.045 * k, x * inner, y * inner, 0, x * mid, y * mid, -0.045 * k);
      if (i === 0) return;
      const b = i * 4;
      for (let q = 0; q < 4; q++) {
        const n = (q + 1) % 4;
        index.push(b - 4 + q, b - 4 + n, b + q, b - 4 + n, b + n, b + q);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aRim', new THREE.Float32BufferAttribute(pts.flatMap(() => [1, 0, 0.6, 0]), 1));
    geo.setIndex(index);
    return join([geo]);
  },
  /** Closed fist, knuckles towards +Y, about one metre across. */
  fist: () => {
    const finger = (x: number, r: number, y: number) => [
      move(new THREE.CapsuleGeometry(r, 0.3, 3, 8), [x, y - 0.16, 0.16]),
      move(new THREE.CapsuleGeometry(r * 0.96, 0.2, 3, 8), [x, y - 0.02, 0.0], [Math.PI / 2, 0, 0]),
    ];
    return join([
      box(0.78, 0.62, 0.36, [0, 0.28, -0.05]),
      ...finger(-0.3, 0.115, 0.68),
      ...finger(-0.1, 0.125, 0.72),
      ...finger(0.1, 0.122, 0.7),
      ...finger(0.3, 0.105, 0.64),
      move(new THREE.CapsuleGeometry(0.105, 0.36, 3, 8), [-0.12, 0.3, 0.24], [0, 0, 1.15]),
      box(0.46, 0.4, 0.3, [0, -0.2, -0.03]),
    ]);
  },
  /** Tongue of flame, or a feather of a wing. */
  flame: () => join([blade([[0, 0.02], [0.14, 0.1], [0.32, 0.125], [0.55, 0.09], [0.8, 0.036], [1, 0.001]], 0.5, 0.16)]),
  /** Splinter thrown up out of the ground. */
  shard: () => join([blade([[-0.1, 0.13], [0.2, 0.15], [0.66, 0.095], [1, 0.002]], 0.85, 0.08)]),
};

export type SpiritShape = keyof typeof SHAPES;

interface Ghost {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  used: boolean;
}

/** How many of each may be on screen at once. */
const COUNT = { spirit: 34, beam: 4, aura: 2, seal: 4 } as const;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();

export interface Paint {
  color: number;
  hot: number;
}

export class Spirits {
  public readonly group = new THREE.Group();
  private readonly shapes: Record<SpiritShape, THREE.BufferGeometry>;
  private readonly pools: Record<keyof typeof COUNT, Ghost[]>;
  private readonly extra: THREE.BufferGeometry[] = [];
  private time = 0;
  /** Along the ground: to the right of the picture, and away from whoever looks at it. */
  public readonly right = new THREE.Vector3(1, 0, 0);
  public readonly away = new THREE.Vector3(0, 0, -1);
  private readonly eye = new THREE.Vector3(0, 1.5, 5);

  constructor() {
    this.shapes = Object.fromEntries(Object.entries(SHAPES).map(([k, make]) => [k, make()])) as Record<SpiritShape, THREE.BufferGeometry>;
    const beam = new THREE.CylinderGeometry(0.8, 1, 1, 28, 6, true).translate(0, 0.5, 0);
    const seal = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const aura = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0);
    this.extra.push(beam, aura, seal);
    const make = (kind: keyof typeof COUNT, geo: THREE.BufferGeometry, mat: () => THREE.ShaderMaterial, order: number) =>
      Array.from({ length: COUNT[kind] }, () => {
        const mesh = new THREE.Mesh(geo, mat());
        mesh.visible = false;
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        mesh.matrixAutoUpdate = false;
        this.group.add(mesh);
        return { mesh, used: false };
      });
    this.pools = {
      spirit: make('spirit', this.shapes.sword, () => additive(SPIRIT_VERT, SPIRIT_FRAG, { uGone: { value: 0 } }, THREE.FrontSide), 6),
      beam: make('beam', beam, () => additive(BEAM_VERT, BEAM_FRAG, {}, THREE.BackSide), 3),
      aura: make('aura', aura, () => additive(FLAT_VERT, AURA_FRAG, {}, THREE.FrontSide), 4),
      seal: make('seal', seal, () => {
        const m = additive(FLAT_VERT, SEAL_FRAG, { uOpen: { value: 1.2 }, uPoints: { value: 6 } }, THREE.FrontSide);
        m.polygonOffset = true;
        m.polygonOffsetFactor = -3;
        m.polygonOffsetUnits = -3;
        return m;
      }, 2),
    };
  }

  /** Before anything is placed for a new frame. */
  public clear(dt: number, camera?: THREE.Camera): void {
    this.time += dt;
    if (camera) {
      this.eye.copy(camera.position);
      camera.getWorldDirection(this.away).setY(0).normalize();
      this.right.set(-this.away.z, 0, this.away.x);
    }
    for (const pool of Object.values(this.pools)) for (const g of pool) g.mesh.visible = g.used = false;
  }

  public setCompileWarmup(visible: boolean): void {
    for (const pool of Object.values(this.pools)) pool[0].mesh.visible = visible;
  }

  private take(kind: keyof typeof COUNT, paint: Paint, power: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null {
    if (power <= 0.01) return null;
    const free = this.pools[kind].find((g) => !g.used);
    if (!free) return null;
    free.used = true;
    const { mesh } = free;
    mesh.visible = true;
    const u = mesh.material.uniforms;
    u.uColor.value.setHex(paint.color);
    u.uHot.value.setHex(paint.hot);
    u.uPower.value = power;
    u.uTime.value = this.time;
    return mesh;
  }

  /** A shape with its foot at `at`, pointing along `dir`, its broad side to the camera unless turned by `roll`. */
  public shape(shape: SpiritShape, paint: Paint, at: THREE.Vector3, dir: THREE.Vector3, size: number, power: number, gone = 0, roll = 0): void {
    if (gone >= 1 || size < 0.01) return;
    const mesh = this.take('spirit', paint, power);
    if (!mesh) return;
    mesh.geometry = this.shapes[shape];
    mesh.material.uniforms.uGone.value = gone;
    _y.copy(dir).normalize();
    _x.crossVectors(_y, _z.subVectors(this.eye, at)).normalize();
    _z.crossVectors(_x, _y);
    _quat.setFromRotationMatrix(_basis.makeBasis(_x, _y, _z));
    if (roll) _quat.multiply(_turn.setFromAxisAngle(_pos.set(0, 1, 0), roll));
    mesh.matrix.compose(at, _quat, _scale.setScalar(size));
    mesh.matrixWorldNeedsUpdate = true;
  }

  /** A column of light. */
  public beam(paint: Paint, at: THREE.Vector3, radius: number, height: number, power: number): void {
    const mesh = this.take('beam', paint, power);
    if (!mesh) return;
    mesh.matrix.compose(at, _quat.identity(), _scale.set(radius, height, radius));
    mesh.matrixWorldNeedsUpdate = true;
  }

  /** Flames behind a body that stands at `at`. */
  public aura(paint: Paint, at: THREE.Vector3, size: number, power: number): void {
    const mesh = this.take('aura', paint, power);
    if (!mesh) return;
    _basis.makeBasis(this.right, _y.set(0, 1, 0), _z.copy(this.away).negate());
    mesh.matrix.compose(_pos.copy(at).addScaledVector(this.away, 0.5 * size), _quat.setFromRotationMatrix(_basis), _scale.set(1.25 * size, 3 * size, 1));
    mesh.matrixWorldNeedsUpdate = true;
  }

  /** A seal on the ground; `open` 0..1 draws it from the middle outwards. */
  public seal(paint: Paint, x: number, z: number, radius: number, open: number, points: number, power: number): void {
    const mesh = this.take('seal', paint, power);
    if (!mesh) return;
    mesh.material.uniforms.uOpen.value = open * 1.15;
    mesh.material.uniforms.uPoints.value = points;
    mesh.matrix.compose(_pos.set(x, 0.045, z), _quat.identity(), _scale.set(radius, 1, radius));
    mesh.matrixWorldNeedsUpdate = true;
  }

  public dispose(): void {
    for (const g of [...Object.values(this.shapes), ...this.extra]) g.dispose();
    for (const pool of Object.values(this.pools)) for (const { mesh } of pool) mesh.material.dispose();
  }
}
