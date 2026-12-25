import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Half-size copy of the depth buffer in metres; everything below reads this small one instead of the full one. */
const DEPTH_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform vec2 uNearFar;
  void main() {
    float z = texture2D(tDepth, vUv).r * 2.0 - 1.0;
    gl_FragColor = vec4(2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)), 0.0, 0.0, 1.0);
  }
`;

/** Horizon-style ambient occlusion: a wide search for the shade between things and a narrow one for where they touch. */
const AO_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDist;
  uniform vec2 uLens; // tangent of half the field of view, x and y
  uniform vec2 uTexel;
  uniform float uRadius;

  vec3 viewPos(vec2 uv) {
    float d = texture2D(tDist, uv).r;
    return vec3((uv * 2.0 - 1.0) * uLens * d, -d);
  }

  void main() {
    vec3 p = viewPos(vUv);
    if (p.z < -60.0) { gl_FragColor = vec4(1.0); return; }
    // Use the smaller neighbour step on each axis so silhouettes keep clean normals
    vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p;
    vec3 l = p - viewPos(vUv - vec2(uTexel.x, 0.0));
    vec3 u = viewPos(vUv + vec2(0.0, uTexel.y)) - p;
    vec3 d = p - viewPos(vUv - vec2(0.0, uTexel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));

    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec2 scale = 0.5 * uRadius / (uLens * -p.z);
    float occ = 0.0;
    for (int i = 0; i < SAMPLES; i++) {
      float t = (float(i) + noise) / float(SAMPLES);
      float a = (float(i) + noise) * 2.39996;
      vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * t * t * scale) - p;
      float d2 = dot(v, v);
      float falloff = max(0.0, 1.0 - d2 / (uRadius * uRadius));
      occ += max(0.0, dot(v, n) / sqrt(d2 + 1e-5) - 0.1) * falloff;
    }
    gl_FragColor = vec4(vec3(clamp(1.0 - occ / float(SAMPLES) * 2.3, 0.0, 1.0)), 1.0);
  }
`;

const AO_BLUR_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tAo;
  uniform sampler2D tDist;
  uniform vec2 uDir;
  void main() {
    float c = texture2D(tDist, vUv).r;
    float sum = 0.0;
    float w = 0.0;
    for (int i = -2; i <= 2; i++) {
      vec2 uv = vUv + uDir * float(i);
      float k = exp(-float(i * i) * 0.22) * max(0.0, 1.0 - abs(texture2D(tDist, uv).r - c) * 5.0 / (1.0 + c * 0.1));
      sum += texture2D(tAo, uv).r * k;
      w += k;
    }
    gl_FragColor = vec4(vec3(sum / max(w, 1e-4)), 1.0);
  }
`;

/** Glow of a lens: what is brighter than white paper, made smaller step by step and laid back over itself. */
const BLOOM_DOWN_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform vec2 uTexel;
  uniform float uThreshold;
  vec3 tap(vec2 o) {
    vec3 c = min(texture2D(tColor, vUv + o * uTexel).rgb, vec3(24.0));
    float l = max(c.r, max(c.g, c.b));
    return uThreshold > 0.0 ? c * max(l - uThreshold, 0.0) / max(l, 1e-3) / (1.0 + l * 0.08) : c;
  }
  void main() {
    gl_FragColor = vec4(tap(vec2(0.0)) * 0.5 + (tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0))) * 0.125, 1.0);
  }
`;

const BLOOM_UP_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform vec2 uTexel;
  vec3 tap(vec2 o) { return texture2D(tColor, vUv + o * uTexel).rgb; }
  void main() {
    vec3 c = tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, 2.0)) + tap(vec2(0.0, -2.0));
    c += 2.0 * (tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)));
    gl_FragColor = vec4(c / 12.0, 1.0);
  }
`;

const FOCUS_GLSL = /* glsl */ `
  uniform sampler2D tDist;
  uniform float uFocus;
  float blurAt(vec2 uv) {
    float off = 1.0 - uFocus / texture2D(tDist, uv).r;
    return off > 0.0 ? smoothstep(0.22, 0.8, off) : 0.6 * smoothstep(0.3, 1.0, -off);
  }
`;

/** One golden-angle disc at half size. Samples count by their own blur, so sharp fighters do not bleed outwards. */
const DOF_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform vec2 uTexel;
  ${FOCUS_GLSL}
  void main() {
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 22; i++) {
      float a = float(i) * 2.39996;
      vec2 uv = vUv + vec2(cos(a), sin(a)) * sqrt(float(i) / 22.0) * uTexel;
      float w = blurAt(uv) + 0.002;
      sum += vec4(min(texture2D(tColor, uv).rgb, vec3(6.0)) * w, w);
    }
    gl_FragColor = vec4(sum.rgb / sum.a, 1.0);
  }
`;

/** Develops the picture: contact shade, lens glow, a light sharpening and a film-like tone curve (AgX by Troy Sobotka). */
const FINAL_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tAo;
  uniform sampler2D tBloom;
  uniform sampler2D tBlur;
  uniform vec2 uTexel;
  uniform float uAo;
  uniform float uBloom;
  uniform float uSharp;
  uniform float uBlur;
  uniform float uExposure;
  uniform float uTime;
  uniform vec3 uGrade; // contrast, saturation, warmth
  ${FOCUS_GLSL}

  vec3 agx(vec3 color) {
    const mat3 inset = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859);
    const mat3 outset = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
    const mat3 toWide = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956);
    const mat3 fromWide = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
    vec3 v = inset * (toWide * color);
    v = clamp((log2(max(v, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
    vec3 v2 = v * v;
    vec3 v4 = v2 * v2;
    v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
    // The plain curve is flat and grey on purpose; this is the print made from that negative
    v = pow(max(v, 0.0), vec3(uGrade.x));
    float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
    v = l + (v - l) * uGrade.y;
    v = pow(max(outset * v, 0.0), vec3(2.2));
    return clamp(fromWide * v, 0.0, 1.0);
  }
  vec3 squeeze(vec2 uv) { vec3 c = texture2D(tColor, uv).rgb; return c / (1.0 + c); }

  void main() {
    vec3 c = squeeze(vUv);
    if (uSharp > 0.0) {
      vec3 n = squeeze(vUv + vec2(0.0, uTexel.y));
      vec3 s = squeeze(vUv - vec2(0.0, uTexel.y));
      vec3 e = squeeze(vUv + vec2(uTexel.x, 0.0));
      vec3 w = squeeze(vUv - vec2(uTexel.x, 0.0));
      vec3 lo = min(c, min(min(n, s), min(e, w)));
      vec3 hi = max(c, max(max(n, s), max(e, w)));
      // Less where the contrast is strong already, so edges get no halo
      float room = 1.0 - smoothstep(0.05, 0.4, dot(hi - lo, vec3(0.333)));
      c = clamp(c + (c - (n + s + e + w) * 0.25) * uSharp * (0.35 + 0.65 * room), lo - 0.03, hi + 0.03);
    }
    c = clamp(c, 0.0, 0.995);
    vec3 hdr = c / (1.0 - c);
    if (uAo > 0.0) {
      // Bright, directly lit surfaces keep more light than shaded ones
      float ao = mix(1.0, texture2D(tAo, vUv).r, uAo);
      ao = mix(ao, 1.0, clamp(dot(hdr, vec3(0.2126, 0.7152, 0.0722)) * 0.3, 0.0, 0.45));
      hdr *= ao;
    }
    if (uBlur > 0.0) hdr = mix(hdr, texture2D(tBlur, vUv).rgb, blurAt(vUv) * uBlur);
    if (uBloom > 0.0) hdr += texture2D(tBloom, vUv).rgb * uBloom;
    hdr *= uExposure * vec3(1.0 + uGrade.z, 1.0, 1.0 - uGrade.z);
    vec2 q = vUv - 0.5;
    hdr *= 1.0 - smoothstep(0.15, 0.6, dot(q, q)) * 0.3;
    c = agx(hdr);
    c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    gl_FragColor = vec4(c + grain * 0.012, 1.0);
  }
`;

function quadMaterial(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
}

interface QualityLevel {
  /** Most pixels that are drawn; a larger window is scaled up from that. Counts real pixels, whatever the zoom of Windows is. */
  pixels: number;
  samples: number;
  ao: boolean;
  bloom: boolean;
}

/** Steps down in this order when the GPU cannot keep up. The first two are full HD or better. */
const QUALITY: QualityLevel[] = [
  { pixels: 2560 * 1440, samples: 4, ao: true, bloom: true },
  { pixels: 1920 * 1088, samples: 4, ao: true, bloom: true },
  { pixels: 1920 * 1088, samples: 2, ao: false, bloom: true },
  { pixels: 1600 * 900, samples: 2, ao: false, bloom: false },
];

/** A frame time in the middle of the sample above this is no longer 60 fps. */
const TARGET_FRAME_MS = 19;
const SAMPLE_FRAMES = 60;
/** Late samples in a row before quality drops, so that a short hitch does not blur the picture for good. */
const PATIENCE = 3;
/** Good samples in a row before a higher level gets another chance. */
const RECOVER_SAMPLES = 14;
const BLOOM_STEPS = 5;

/** HDR scene -> ambient occlusion and glow -> developed picture. */
export class CinematicPipeline {
  public exposure = 1;
  /** Contrast, saturation and warmth of the finished picture. */
  public readonly grade = new THREE.Vector3(1.15, 1.18, 0);
  /** Depth of field: strength 0..1 and the distance that stays sharp. Skipped at the lower quality levels. */
  public focus = 0;
  public focusDistance = 5;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly quad = new FullScreenQuad();
  private readonly depthMat = quadMaterial(DEPTH_FRAG, { tDepth: { value: null }, uNearFar: { value: new THREE.Vector2(0.1, 100) } });
  private readonly aoMat = quadMaterial(AO_FRAG, {
    tDist: { value: null }, uLens: { value: new THREE.Vector2() }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 0.6 },
  }, { defines: { SAMPLES: 10 } });
  private readonly blurMat = quadMaterial(AO_BLUR_FRAG, { tAo: { value: null }, tDist: { value: null }, uDir: { value: new THREE.Vector2() } });
  private readonly downMat = quadMaterial(BLOOM_DOWN_FRAG, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0 } });
  private readonly upMat = quadMaterial(BLOOM_UP_FRAG, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
  private readonly dofMat = quadMaterial(DOF_FRAG, { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, tDist: { value: null }, uFocus: { value: 5 } });
  private readonly finalMat = quadMaterial(FINAL_FRAG, {
    tColor: { value: null }, tAo: { value: null }, tBloom: { value: null }, tBlur: { value: null }, tDist: { value: null },
    uTexel: { value: new THREE.Vector2() }, uAo: { value: 1 }, uBloom: { value: 0 }, uSharp: { value: 0 }, uBlur: { value: 0 },
    uExposure: { value: 1 }, uTime: { value: 0 }, uGrade: { value: this.grade }, uFocus: { value: 5 },
  });
  private sceneRT!: THREE.WebGLRenderTarget;
  private distRT!: THREE.WebGLRenderTarget;
  private aoRT!: THREE.WebGLRenderTarget;
  private aoBlurRT!: THREE.WebGLRenderTarget;
  private dofRT!: THREE.WebGLRenderTarget;
  private bloomRT: THREE.WebGLRenderTarget[] = [];
  private level = 0;
  private width = 1;
  private height = 1;
  private lastFrame = 0;
  private readonly frameMs: number[] = [];
  private skipFrames = 120; // Start-up is all loading hitches and says nothing about the GPU
  private lateSamples = 0;
  private goodSamples = 0;
  private readonly failures = QUALITY.map(() => 0);

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;
    this.setSize(width, height);
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.level = Math.max(this.level, this.topLevel);
    this.allocate();
  }

  /** In a window of full HD or less the first level looks no better than the second. */
  private get topLevel(): number {
    return this.pixelRatio(0) > this.pixelRatio(1) ? 0 : 1;
  }

  private pixelRatio(level: number): number {
    return Math.min(window.devicePixelRatio, Math.sqrt(QUALITY[level].pixels / (this.width * this.height)));
  }

  private allocate(): void {
    this.releaseTargets();
    const q = QUALITY[this.level];
    this.renderer.setPixelRatio(this.pixelRatio(this.level));
    this.renderer.setSize(this.width, this.height, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const hw = Math.max(1, Math.ceil(size.x / 2));
    const hh = Math.max(1, Math.ceil(size.y / 2));
    // Three small floats in 32 bits: half the memory traffic of the usual HDR format
    const hdr = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } as const;
    this.sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, {
      ...hdr, samples: q.samples, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType),
    });
    const small = { depthBuffer: false } as const;
    this.distRT = new THREE.WebGLRenderTarget(hw, hh, { ...small, type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.aoRT = new THREE.WebGLRenderTarget(hw, hh, { ...small, format: THREE.RedFormat });
    this.aoBlurRT = new THREE.WebGLRenderTarget(hw, hh, { ...small, format: THREE.RedFormat });
    this.dofRT = new THREE.WebGLRenderTarget(hw, hh, { ...small, ...hdr });
    this.bloomRT = Array.from({ length: BLOOM_STEPS }, (_, i) => new THREE.WebGLRenderTarget(Math.max(1, hw >> (i + 1)), Math.max(1, hh >> (i + 1)), { ...small, ...hdr }));
  }

  /** 1 at full quality; extras such as particles and light volumes scale down or drop out with it. */
  public get effectsBudget(): number {
    return this.level < 2 ? 1 : this.level === 2 ? 0.5 : 0.3;
  }

  private releaseTargets(): void {
    this.sceneRT?.depthTexture?.dispose();
    for (const rt of [this.sceneRT, this.distRT, this.aoRT, this.aoBlurRT, this.dofRT, ...this.bloomRT]) rt?.dispose();
  }

  private draw(material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  /** Lowers quality one step when frames keep running late, and carefully tries again after a long smooth stretch. */
  private watchFrameRate(): void {
    const now = performance.now();
    const ms = now - this.lastFrame;
    this.lastFrame = now;
    if (ms > 120 || --this.skipFrames > 0) return; // Tab switch or a loading hitch, not a slow GPU
    this.frameMs.push(ms);
    if (this.frameMs.length < SAMPLE_FRAMES) return;
    // The middle of the frames: a few hitches among them are not the GPU's fault
    const middle = this.frameMs.sort((a, b) => a - b)[SAMPLE_FRAMES >> 1];
    this.frameMs.length = 0;
    if (middle > TARGET_FRAME_MS) {
      this.goodSamples = 0;
      if (++this.lateSamples >= PATIENCE && this.level < QUALITY.length - 1) {
        this.failures[this.level]++;
        this.setLevel(this.level + 1);
      }
      return;
    }
    this.lateSamples = 0;
    const up = this.level - 1;
    if (up < this.topLevel) return;
    if (++this.goodSamples >= RECOVER_SAMPLES * (1 + this.failures[up] * 3)) this.setLevel(up);
  }

  private setLevel(level: number): void {
    this.level = level;
    this.goodSamples = this.lateSamples = 0;
    this.frameMs.length = 0;
    this.skipFrames = 15; // Let the new buffers settle before judging them
    this.allocate();
  }

  /** Builds shaders for the HDR target up front so the first special move does not stutter. */
  public compile(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.compile(scene, camera);
    this.draw(this.dofMat, this.dofRT);
    this.renderer.setRenderTarget(null);
  }

  /** Draws all that is visible, wherever the camera looks, into a picture that nobody sees. */
  public drawUnseen(scene: THREE.Scene, camera: THREE.Camera): void {
    const restore: (() => void)[] = [];
    scene.traverseVisible((o) => {
      const mesh = o as THREE.InstancedMesh<THREE.InstancedBufferGeometry>;
      const body = o as THREE.SkinnedMesh;
      if (body.isSkinnedMesh && !body.skeleton) {
        o.visible = false; // An after-image that has not been given a fighter yet
        restore.push(() => (o.visible = true));
      }
      if (o.frustumCulled) {
        o.frustumCulled = false;
        restore.push(() => (o.frustumCulled = true));
      }
      for (const [holder, key] of [[mesh, 'count'], [mesh.geometry, 'instanceCount']] as const) {
        const counted = holder as unknown as Record<string, number> | undefined;
        if (counted?.[key] !== 0) continue;
        counted[key] = 1;
        restore.push(() => (counted[key] = 0));
      }
    });
    const target = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(target);
    for (const undo of restore) undo();
  }

  /** Builds the shaders of objects about to join the scene in the background; resolves when they can be drawn without a wait. */
  public async prepare(objects: THREE.Object3D[], scene: THREE.Scene, camera: THREE.Camera): Promise<void> {
    const target = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.sceneRT);
    const pending = objects.map((o) => this.renderer.compileAsync(o, camera, scene));
    this.renderer.setRenderTarget(target);
    await Promise.all(pending);
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number): void {
    this.watchFrameRate();
    const q = QUALITY[this.level];
    const r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);

    const autoClear = r.autoClear;
    r.autoClear = false;
    const f = this.finalMat.uniforms;
    const blur = this.effectsBudget === 1 && this.focus > 0.02 ? this.focus : 0;
    const dist = this.distRT.texture;
    if (q.ao || blur > 0) {
      this.depthMat.uniforms.tDepth.value = this.sceneRT.depthTexture;
      this.depthMat.uniforms.uNearFar.value.set(camera.near, camera.far);
      this.draw(this.depthMat, this.distRT);
    }
    if (q.ao) {
      const a = this.aoMat.uniforms;
      a.tDist.value = dist;
      a.uLens.value.set(camera.projectionMatrixInverse.elements[0], camera.projectionMatrixInverse.elements[5]);
      a.uTexel.value.set(1 / this.aoRT.width, 1 / this.aoRT.height);
      this.draw(this.aoMat, this.aoRT);

      const b = this.blurMat.uniforms;
      b.tDist.value = dist;
      b.tAo.value = this.aoRT.texture;
      b.uDir.value.set(1 / this.aoRT.width, 0);
      this.draw(this.blurMat, this.aoBlurRT);
      b.tAo.value = this.aoBlurRT.texture;
      b.uDir.value.set(0, 1 / this.aoRT.height);
      this.draw(this.blurMat, this.aoRT);
    }
    if (q.bloom) this.drawBloom();
    if (blur > 0) {
      const d = this.dofMat.uniforms;
      d.tColor.value = this.sceneRT.texture;
      d.uTexel.value.set(0.011 * (this.height / this.width), 0.011).multiplyScalar(this.focus);
      d.tDist.value = f.tDist.value = dist;
      d.uFocus.value = f.uFocus.value = this.focusDistance;
      this.draw(this.dofMat, this.dofRT);
      f.tBlur.value = this.dofRT.texture;
    }
    f.uBlur.value = blur;
    f.uAo.value = q.ao ? 1 : 0;
    f.tAo.value = this.aoRT.texture;
    f.uBloom.value = q.bloom ? 0.16 : 0;
    f.tBloom.value = this.bloomRT[0].texture;
    f.uSharp.value = 0.55;
    f.uTexel.value.set(1 / this.sceneRT.width, 1 / this.sceneRT.height);
    f.tColor.value = this.sceneRT.texture;
    f.uExposure.value = this.exposure;
    f.uTime.value = time;
    this.draw(this.finalMat, null);
    r.autoClear = autoClear;
  }

  private drawBloom(): void {
    const steps = this.bloomRT;
    const down = this.downMat.uniforms;
    const up = this.upMat.uniforms;
    let from = this.sceneRT;
    steps.forEach((rt, i) => {
      down.tColor.value = from.texture;
      down.uTexel.value.set(i === 0 ? 1.5 / from.width : 1 / from.width, i === 0 ? 1.5 / from.height : 1 / from.height);
      down.uThreshold.value = i === 0 ? 1.6 / this.exposure : 0;
      this.draw(this.downMat, rt);
      from = rt;
    });
    for (let i = steps.length - 1; i > 0; i--) {
      up.tColor.value = steps[i].texture;
      up.uTexel.value.set(0.5 / steps[i].width, 0.5 / steps[i].height);
      this.draw(this.upMat, steps[i - 1]);
    }
  }

  public dispose(): void {
    this.releaseTargets();
    for (const m of [this.depthMat, this.aoMat, this.blurMat, this.downMat, this.upMat, this.finalMat, this.dofMat]) m.dispose();
    this.quad.dispose();
  }
}
