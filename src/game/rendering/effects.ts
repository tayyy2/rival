import * as THREE from 'three';
import { onWater, ripple } from './waterSurface';
import { createImpactMaterial, createRingMaterial, createRockGeometry, createRockMaterial, vfxTextures } from './vfxShaders';

const SPARK = 0;
const DUST = 1;
const PETAL = 2;
type Kind = typeof SPARK | typeof DUST | typeof PETAL;

interface Particle {
  active: boolean;
  kind: Kind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  gravity: number;
  /** Share of the speed lost per second. */
  drag: number;
  stretch: number;
  glow: number;
  alpha: number;
  seed: number;
  color: THREE.Color;
}

interface ShockRing {
  active: boolean;
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  opacity: number;
  billboard: boolean;
}

interface Chunk {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  spin: number;
  size: number;
  life: number;
}

const MAX_PARTICLES = 420;
const MAX_CHUNKS = 48;
const DUST_COLOR = new THREE.Color(0xa89c8b);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();

/** Velocity-stretched sparks, sunlit dust and tumbling petals, drawn as camera-facing quads in one call. */
const PARTICLE_VERT = /* glsl */ `
  attribute vec3 iPos;
  attribute vec3 iVel;
  attribute vec3 iColor;
  attribute vec3 iShape; // size, stretch, alpha
  attribute vec3 iLook; // glow, kind, seed
  varying vec2 vQuad;
  varying vec4 vColor;
  varying vec3 vLook;
  varying float vWorldY;
  varying float vDepth;
  void main() {
    vec4 c = viewMatrix * vec4(iPos, 1.0);
    vec2 dir = (viewMatrix * vec4(iVel, 0.0)).xy;
    float speed = length(dir);
    dir = speed > 0.001 ? dir / speed : vec2(0.0, 1.0);
    float len = iShape.x * (1.0 + iShape.y * speed);
    float wide = 1.0;
    if (iLook.y > 0.5) {
      dir = vec2(cos(iLook.z), sin(iLook.z));
      len = iShape.x;
      if (iLook.y > 1.5) wide = 0.62 * abs(cos(iLook.z * 1.7));
    }
    c.xy += dir * position.y * len + vec2(-dir.y, dir.x) * position.x * iShape.x * wide;
    vQuad = position.xy;
    vColor = vec4(iColor, iShape.z);
    vLook = iLook;
    vDepth = -c.z;
    vWorldY = cameraPosition.y + dot(viewMatrix[1].xyz, c.xyz);
    gl_Position = projectionMatrix * c;
  }
`;
const PARTICLE_FRAG = /* glsl */ `
  varying vec2 vQuad;
  varying vec4 vColor;
  varying vec3 vLook;
  varying float vWorldY;
  varying float vDepth;
  uniform sampler2D tNoise;
  uniform vec3 uSunView;
  uniform vec3 uSun;
  uniform vec3 uSky;
  void main() {
    float d = max(0.0, 1.0 - dot(vQuad, vQuad));
    if (vLook.y < 0.5) {
      float a = vColor.a * d * d;
      gl_FragColor = vec4(vColor.rgb * a * (1.0 + vLook.x * 3.0), a * (1.0 - vLook.x));
      return;
    }
    if (vLook.y > 1.5) {
      float a = smoothstep(0.0, 0.25, d - abs(vQuad.x) * 0.25) * vColor.a;
      gl_FragColor = vec4(vColor.rgb * (uSky + uSun * (0.45 + 0.4 * abs(uSunView.z))) * a, a);
      return;
    }
    vec2 uv = vQuad * 0.21 + vLook.z * 0.37;
    float n1 = textureLod(tNoise, uv, 0.0).r;
    float n2 = textureLod(tNoise, uv * 2.6 + 0.3, 0.0).g;
    float puff = smoothstep(0.28, 0.95, d * 0.85 + (n1 - 0.5) * 0.9 + (n2 - 0.5) * 0.35) * d;
    float a = puff * vColor.a * smoothstep(0.0, 0.3, vWorldY) * smoothstep(0.7, 2.6, vDepth);
    // The quad turns with the seed; its shading must not
    float s = sin(vLook.z);
    float c = cos(vLook.z);
    vec3 n = vec3(c * vQuad.y - s * vQuad.x + (n1 - 0.5) * 1.4, s * vQuad.y + c * vQuad.x + (n2 - 0.5) * 1.4, sqrt(d));
    float wrap = clamp(dot(normalize(n), uSunView) * 0.5 + 0.5, 0.0, 1.0);
    vec3 lit = vColor.rgb * (uSky + uSun * wrap * wrap + vLook.x * 2.0);
    gl_FragColor = vec4(lit * a, a * (1.0 - vLook.x * 0.6));
  }
`;

export class CombatEffects {
  public group = new THREE.Group();
  /** Lowered with the render quality so busy moments stay cheap. */
  public density = 1;
  private particles: Particle[] = [];
  private cursor = 0;
  private geo: THREE.InstancedBufferGeometry;
  private attrs: THREE.InstancedBufferAttribute[];
  private readonly pMat: THREE.ShaderMaterial;
  private rings: ShockRing[] = [];
  private readonly impacts: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; age: number; life: number }[] = [];
  private readonly chunkMesh: THREE.InstancedMesh;
  private readonly chunks: Chunk[] = [];
  private chunksLive = false;
  private readonly viewQuat = new THREE.Quaternion();
  private disposables: { dispose: () => void }[] = [];

  constructor() {
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.geo.instanceCount = 0;
    this.attrs = ['iPos', 'iVel', 'iColor', 'iShape', 'iLook'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
      a.setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(name, a);
      return a;
    });
    this.pMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: {
        tNoise: { value: vfxTextures().noise },
        uSunView: { value: new THREE.Vector3(0, 1, 0) },
        uSun: { value: new THREE.Color(1, 1, 1) },
        uSky: { value: new THREE.Color(0.35, 0.35, 0.35) },
      },
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      side: THREE.DoubleSide,
    });
    const points = new THREE.Mesh(this.geo, this.pMat);
    points.frustumCulled = false;
    points.renderOrder = 3;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: SPARK,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        scale: 1,
        gravity: -16,
        drag: 0,
        stretch: 0,
        glow: 0,
        alpha: 1,
        seed: 0,
        color: new THREE.Color(0xffffff),
      });
    }
    this.group.add(points);
    this.disposables.push(this.geo, this.pMat);

    // Pre-allocated expanding shockwave rings
    const ringGeo = new THREE.PlaneGeometry(2, 2);
    this.disposables.push(ringGeo);
    for (let i = 0; i < 14; i++) {
      const mat = createRingMaterial();
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.rings.push({
        active: false,
        mesh,
        uniforms: mat.uniforms,
        life: 0,
        maxLife: 0.4,
        startScale: 0.5,
        endScale: 4,
        opacity: 0.6,
        billboard: false,
      });
      this.disposables.push(mat);
    }

    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(ringGeo, createImpactMaterial());
      mesh.visible = false;
      mesh.renderOrder = 4;
      this.group.add(mesh);
      this.impacts.push({ mesh, age: 1, life: 1 });
      this.disposables.push(mesh.material);
    }

    const chunkGeo = createRockGeometry(3, false);
    const chunkMat = createRockMaterial();
    this.chunkMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, MAX_CHUNKS);
    this.chunkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chunkMesh.frustumCulled = false;
    this.chunkMesh.visible = false;
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < MAX_CHUNKS; i++) {
      this.chunkMesh.setMatrixAt(i, _m);
      this.chunks.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        spin: 0,
        size: 0.1,
        life: 0,
      });
    }
    this.group.add(this.chunkMesh);
    this.disposables.push(chunkGeo, chunkMat, this.chunkMesh);
  }

  public setCompileWarmup(visible: boolean): void {
    const r = this.rings[0];
    if (r && !r.active) {
      r.mesh.visible = visible;
    }
    this.chunkMesh.visible = visible;
    if (this.impacts[0].age >= this.impacts[0].life) this.impacts[0].mesh.visible = visible;
  }

  /** Dust takes the colour of the stage light, so it also darkens when an ultimate dims the arena. */
  public syncView(camera: THREE.Camera, sun: THREE.DirectionalLight, skyLevel: number): void {
    this.viewQuat.copy(camera.quaternion);
    const u = this.pMat.uniforms;
    u.uSunView.value.copy(sun.position).normalize().transformDirection(camera.matrixWorldInverse);
    u.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.2);
    u.uSky.value.setRGB(0.4, 0.42, 0.46).multiplyScalar(skyLevel);
  }

  private take(kind: Kind): Particle | null {
    for (let n = 0; n < MAX_PARTICLES; n++) {
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      const p = this.particles[this.cursor];
      if (p.active) continue;
      p.active = true;
      p.kind = kind;
      p.drag = 0;
      p.stretch = 0.55;
      p.alpha = 1;
      p.glow = 0;
      p.seed = Math.random() * 6.28;
      return p;
    }
    return null;
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 7.5,
    gravity = -16,
    lifeBase = 0.36,
    scaleBase = 1.0
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.take(SPARK);
      if (!p) return;
      p.x = x;
      p.y = y;
      p.z = z;
      const theta = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.15) * Math.PI * 0.7;
      const sp = speed * (0.45 + Math.random() * 0.85);
      p.vx = Math.cos(theta) * Math.cos(elev) * sp;
      p.vy = Math.abs(Math.sin(elev)) * sp + 1.8;
      p.vz = Math.sin(theta) * Math.cos(elev) * sp;
      // Already spread out on the first frame: a tight clump would bloom into a white flash
      const head = 0.008 + Math.random() * 0.03;
      p.x += p.vx * head;
      p.y += p.vy * head;
      p.z += p.vz * head;
      p.maxLife = lifeBase * (0.7 + Math.random() * 0.65);
      p.life = p.maxLife;
      p.scale = scaleBase * (0.65 + Math.random() * 0.85);
      p.gravity = gravity;
      p.color.setHex(colorHex);
      p.glow = Math.min(1, p.color.g * 2); // Bright and warm colours burn, deep reds do not
    }
  }

  /** Sparks thrown in a narrow cone, as off a thrust or a blade that cuts through. */
  public spawnSpray(at: THREE.Vector3, dir: THREE.Vector3, count: number, colorHex: number, speed: number, spread = 0.25): void {
    for (let i = 0; i < count * this.density; i++) {
      const p = this.take(SPARK);
      if (!p) return;
      const sp = speed * (0.3 + Math.random() * 0.9);
      p.x = at.x;
      p.y = at.y;
      p.z = at.z;
      p.vx = (dir.x + (Math.random() - 0.5) * 2 * spread) * sp;
      p.vy = (dir.y + (Math.random() - 0.5) * 2 * spread) * sp;
      p.vz = (dir.z + (Math.random() - 0.5) * 2 * spread) * sp;
      p.maxLife = p.life = 0.25 + Math.random() * 0.4;
      p.scale = 0.6 + Math.random() * 0.9;
      p.gravity = -9;
      p.drag = 1.6;
      p.color.setHex(colorHex);
      p.glow = 1;
    }
  }

  private puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number): Particle | null {
    const p = this.take(DUST);
    if (!p) return null;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.maxLife = p.life = life;
    p.scale = size;
    p.gravity = -1.6;
    p.drag = 3.7;
    p.alpha = 0.42;
    p.color.copy(DUST_COLOR);
    return p;
  }

  /** Drops thrown up in a crown where something meets the water; `reach` is their speed outwards. */
  public spawnSplash(x: number, z: number, count: number, reach: number, radius = 0.2): void {
    ripple(x, z, Math.min(1.6, 0.4 + reach * 0.14));
    for (let i = 0; i < count * this.density; i++) {
      const p = this.take(SPARK);
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const sp = reach * (0.25 + Math.random() * 0.6);
      p.x = x + Math.cos(a) * radius;
      p.y = 0.08;
      p.z = z + Math.sin(a) * radius;
      p.vx = Math.cos(a) * sp;
      p.vy = 1 + Math.random() * (1 + reach * 0.75);
      p.vz = Math.sin(a) * sp;
      p.maxLife = p.life = 0.3 + Math.random() * 0.3;
      p.scale = 1.5 + Math.random() * 2;
      p.gravity = -13;
      p.stretch = 0.12;
      p.color.setHex(Math.random() < 0.6 ? 0xe8fbf6 : 0x8fdde0);
    }
  }

  /** Spawns soft billowing sandstone dust puffs on slams, dodges, and sprints. */
  public spawnDust(x: number, z: number, count = 7, spread = 2.6): void {
    if (onWater()) return this.spawnSplash(x, z, count * 2, spread);
    for (let i = 0; i < count * this.density; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = spread * (0.4 + Math.random() * 0.8);
      this.puff(
        x + Math.cos(a) * 0.25, 0.12 + Math.random() * 0.1, z + Math.sin(a) * 0.25,
        Math.cos(a) * sp, 0.9 + Math.random() * 1.4, Math.sin(a) * sp,
        1.5 + Math.random() * 1.2, 0.45 + Math.random() * 0.3
      );
    }
  }

  /** A low wall of dust rolling outwards from a heavy impact. */
  public spawnDustRing(x: number, z: number, count: number, speed: number, startRadius = 0.6, life = 1): void {
    if (onWater()) return this.spawnSplash(x, z, count * 2.5, speed, startRadius);
    const n = Math.ceil(count * this.density);
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random() * 0.7) / n) * Math.PI * 2;
      const sp = speed * (0.75 + Math.random() * 0.5);
      const p = this.puff(
        x + Math.cos(a) * startRadius, 0.15 + Math.random() * 0.2, z + Math.sin(a) * startRadius,
        Math.cos(a) * sp, 0.6 + Math.random() * 1.2, Math.sin(a) * sp,
        2.4 + Math.random() * 1.6, life * (0.7 + Math.random() * 0.5)
      );
      if (!p) return;
      p.drag = 2.8;
      p.gravity = -0.5;
      p.alpha = 0.5;
    }
  }

  /** Slow smoke or mist; glow 0..1 lets energy light it from within. */
  public spawnSmoke(
    x: number, y: number, z: number,
    count: number, colorHex: number, spread: number, rise: number, size = 2.4, life = 1, glow = 0
  ): void {
    for (let i = 0; i < count * this.density; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread * 0.4;
      const p = this.puff(
        x + Math.cos(a) * r, y + (Math.random() - 0.3) * 0.4, z + Math.sin(a) * r,
        Math.cos(a) * spread, rise * (0.5 + Math.random()), Math.sin(a) * spread,
        size * (0.7 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.7)
      );
      if (!p) return;
      p.gravity = 0.4;
      p.drag = 2.2;
      p.color.setHex(colorHex);
      p.glow = glow;
      p.alpha = 0.36;
    }
  }

  /** Points of light drawn in towards a spot over `time` seconds. */
  public spawnGather(x: number, y: number, z: number, count: number, colorHex: number, radius: number, time: number): void {
    for (let i = 0; i < count * this.density; i++) {
      const p = this.take(SPARK);
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const r = radius * (0.5 + Math.random() * 0.5);
      const life = time * (0.6 + Math.random() * 0.4);
      const ox = Math.cos(a) * r;
      const oy = Math.max((Math.random() - 0.35) * r, 0.1 - y);
      const oz = Math.sin(a) * r;
      p.x = x + ox;
      p.y = y + oy;
      p.z = z + oz;
      p.vx = -ox / life - oz * 1.2;
      p.vy = -oy / life;
      p.vz = -oz / life + ox * 1.2;
      p.maxLife = p.life = life * 0.92;
      p.scale = 0.55 + Math.random() * 0.8;
      p.gravity = 0;
      p.stretch = 0.35;
      p.color.setHex(colorHex);
      p.glow = 0.8;
    }
  }

  /** Lazy glowing cinders or light motes that hang in the air after a strike. */
  public spawnEmbers(x: number, y: number, z: number, count: number, colorHex: number, spread: number, life = 1.4): void {
    for (let i = 0; i < count * this.density; i++) {
      const p = this.take(SPARK);
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const sp = spread * (0.2 + Math.random());
      p.x = x + Math.cos(a) * 0.3;
      p.y = y + Math.random() * 0.4;
      p.z = z + Math.sin(a) * 0.3;
      p.vx = Math.cos(a) * sp;
      p.vy = 0.8 + Math.random() * spread * 1.1;
      p.vz = Math.sin(a) * sp;
      p.maxLife = p.life = life * (0.5 + Math.random() * 0.8);
      p.scale = 0.5 + Math.random() * 0.7;
      p.gravity = -0.9;
      p.drag = 2.4;
      p.stretch = 0.2;
      p.color.setHex(colorHex);
      p.glow = 0.9;
    }
  }

  /** Blossom or leaves torn loose and left tumbling. */
  public spawnPetals(x: number, y: number, z: number, count: number, colorHex: number, spread: number, life = 2): void {
    for (let i = 0; i < count * this.density; i++) {
      const p = this.take(PETAL);
      if (!p) return;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random();
      const sp = spread * (0.35 + Math.random());
      p.x = x + Math.cos(a) * r * 0.9;
      p.y = Math.max(0.1, y + (Math.random() - 0.5) * 1.4);
      p.z = z + Math.sin(a) * r * 0.9;
      p.vx = Math.cos(a) * sp;
      p.vy = (Math.random() - 0.1) * spread * 0.9;
      p.vz = Math.sin(a) * sp;
      p.maxLife = p.life = life * (0.6 + Math.random() * 0.6);
      p.scale = 0.7 + Math.random() * 0.6;
      p.gravity = -1.1;
      p.drag = 2.6;
      p.color.setHex(colorHex).multiplyScalar(0.8 + Math.random() * 0.35);
    }
  }

  /** Paving stone broken loose by a slam, thrown mostly along (dirX, dirZ). */
  public spawnDebris(x: number, z: number, count: number, speed: number, size = 0.09, dirX = 0, dirZ = 0): void {
    let left = Math.ceil(count * this.density);
    for (const c of this.chunks) {
      if (left <= 0) return;
      if (c.active) continue;
      left--;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.25 + Math.random() * 0.75);
      c.active = true;
      c.pos.set(x + Math.cos(a) * 0.4, 0.05, z + Math.sin(a) * 0.4);
      c.vel.set((Math.cos(a) * 0.6 + dirX) * sp, sp * (0.7 + Math.random() * 0.8), (Math.sin(a) * 0.6 + dirZ) * sp);
      c.rot.set(Math.random() * 6, Math.random() * 6, 0);
      c.spin = (Math.random() - 0.5) * 24;
      c.size = size * (0.35 + Math.random() ** 2 * 1.5);
      c.life = 1.5 + Math.random() * 0.8;
      this.chunksLive = true;
    }
  }

  /** A smear of the body left behind by a blink. */
  public spawnAfterimage(nodes: THREE.Vector3[], dirX: number, dirZ: number, colorHex: number): void {
    for (let n = 0; n < nodes.length * 2; n++) {
      const at = nodes[n >> 1];
      const speed = n % 2 === 0 ? 1.5 : 6.5;
      const p = this.puff(at.x, at.y, at.z, dirX * speed, 0, dirZ * speed, 1.1, 0.26 + Math.random() * 0.1);
      if (!p) return;
      p.gravity = 0;
      p.color.setHex(colorHex).lerp(DUST_COLOR, 0.55);
    }
  }

  /** Star at the point of contact, `size` metres from its middle to its longest ray. */
  public spawnImpact(x: number, y: number, z: number, colorHex: number, size: number, cut = true): void {
    let hit = this.impacts[0];
    for (const i of this.impacts) if (i.life - i.age < hit.life - hit.age) hit = i;
    hit.age = 0;
    hit.life = 0.13 + size * 0.07;
    const u = hit.mesh.material.uniforms;
    u.uColor.value.setHex(colorHex);
    u.uSeed.value = Math.random();
    u.uAge.value = 0;
    u.uCut.value = cut ? 1 : 0;
    // Pulled a little towards the camera, out of the body it lands on
    hit.mesh.position.set(0, 0, 0.35).applyQuaternion(this.viewQuat).add(_s.set(x, y, z));
    hit.mesh.quaternion.copy(this.viewQuat).multiply(_q.setFromAxisAngle(_s.set(0, 0, 1), (Math.random() - 0.5) * 1.6));
    hit.mesh.scale.setScalar(size);
    hit.mesh.visible = true;
  }

  public spawnRing(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    duration = 0.38,
    vertical = false,
    opacity = 0.5
  ): void {
    const r = this.rings.find((ring) => !ring.active);
    if (!r) return;
    r.active = true;
    r.life = duration;
    r.maxLife = duration;
    r.startScale = startScale;
    r.endScale = endScale;
    r.opacity = opacity;
    r.billboard = vertical;
    r.uniforms.uColor.value.setHex(colorHex);
    r.uniforms.uSeed.value = Math.random();
    r.uniforms.uOpacity.value = opacity;
    r.mesh.position.set(x, y, z);
    if (vertical) r.mesh.quaternion.copy(this.viewQuat);
    else r.mesh.rotation.set(-Math.PI / 2, 0, 0);
    r.mesh.scale.setScalar(startScale);
    r.mesh.visible = true;
  }

  /** Clears the stage, e.g. when a match restarts in the middle of a finisher. */
  public reset(): void {
    for (const p of this.particles) p.active = false;
    for (const c of this.chunks) c.life = 0;
    for (const i of this.impacts) {
      i.age = i.life;
      i.mesh.visible = false;
    }
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    this.geo.instanceCount = 0;
  }

  public update(dt: number): void {
    this.updateParticles(dt);
    if (this.chunksLive) this.updateChunks(dt);
    for (const i of this.impacts) {
      if (i.age >= i.life) continue;
      i.age += dt;
      i.mesh.material.uniforms.uAge.value = Math.min(1, i.age / i.life);
      i.mesh.visible = i.age < i.life;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(r.startScale, r.endScale, ease));
      if (r.billboard) r.mesh.quaternion.copy(this.viewQuat);
      r.uniforms.uOpacity.value = (1 - t) * r.opacity;
      r.uniforms.uWidth.value = THREE.MathUtils.lerp(0.26, 0.1, t);
    }
  }

  private updateParticles(dt: number): void {
    let live = 0;
    const [iPos, iVel, iColor, iShape, iLook] = this.attrs;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      if (p.drag > 0) {
        const keep = Math.exp(-p.drag * dt);
        p.vx *= keep;
        p.vz *= keep;
        if (p.kind !== SPARK) p.vy *= keep;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.25;
        const grip = Math.pow(0.72, dt * 60);
        p.vx *= grip;
        p.vz *= grip;
      }
      const ratio = p.life / p.maxLife;
      iPos.setXYZ(live, p.x, p.y, p.z);
      iVel.setXYZ(live, p.vx, p.vy, p.vz);
      iColor.setXYZ(live, p.color.r, p.color.g, p.color.b);
      if (p.kind === SPARK) {
        iShape.setXYZ(live, 0.017 * p.scale * (0.4 + ratio * 0.6), p.stretch, Math.min(1, ratio * 2));
      } else if (p.kind === DUST) {
        p.seed += dt * 0.35;
        const age = 1 - ratio;
        iShape.setXYZ(live, p.scale * (0.2 + (1 - ratio * ratio) * 0.34), 0, p.alpha * ratio * Math.min(1, age * 9 + 0.25));
      } else {
        p.seed += dt * (2.5 + p.scale * 3);
        p.vx += Math.sin(p.seed * 1.3) * dt * 2.2;
        p.vz += Math.cos(p.seed * 0.9) * dt * 2.2;
        iShape.setXYZ(live, 0.045 * p.scale, 0, Math.min(1, ratio * 4));
      }
      iLook.setXYZ(live, p.glow, p.kind, p.seed);
      live++;
    }
    this.geo.instanceCount = live;
    if (live === 0) return;
    for (let i = 0; i < this.attrs.length; i++) {
      const a = this.attrs[i];
      a.clearUpdateRanges();
      a.addUpdateRange(0, live * 3);
      a.needsUpdate = true;
    }
  }

  private updateChunks(dt: number): void {
    this.chunksLive = false;
    for (let i = 0; i < MAX_CHUNKS; i++) {
      const c = this.chunks[i];
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        _m.makeScale(0, 0, 0);
        this.chunkMesh.setMatrixAt(i, _m);
        continue;
      }
      this.chunksLive = true;
      c.vel.y -= 17 * dt;
      c.pos.addScaledVector(c.vel, dt);
      const floor = c.size * 0.55;
      if (c.pos.y < floor && c.vel.y < 0 && onWater()) {
        // Stones go under
        this.spawnSplash(c.pos.x, c.pos.z, 3, 1.2, 0.05);
        c.life = 0;
        c.size = 0;
      } else if (c.pos.y < floor && c.vel.y < 0) {
        c.pos.y = floor;
        c.vel.y = c.vel.y < -1.2 ? c.vel.y * -0.32 : 0;
        c.vel.x *= 0.62;
        c.vel.z *= 0.62;
        c.spin *= 0.5;
      }
      c.rot.x += c.spin * dt;
      c.rot.z += c.spin * 0.6 * dt;
      _m.compose(c.pos, _q.setFromEuler(c.rot), _s.setScalar(c.size * Math.min(1, c.life * 4)));
      this.chunkMesh.setMatrixAt(i, _m);
    }
    this.chunkMesh.visible = this.chunksLive;
    this.chunkMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
