import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Horizon-style ambient occlusion reconstructed from the depth buffer alone. */
const AO_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform mat4 uProj;
  uniform mat4 uProjInv;
  uniform vec2 uTexel;
  uniform float uRadius;

  vec3 viewPos(vec2 uv) {
    vec4 c = uProjInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return c.xyz / c.w;
  }

  void main() {
    if (texture2D(tDepth, vUv).r >= 1.0) { gl_FragColor = vec4(1.0); return; }
    vec3 p = viewPos(vUv);
    // Use the smaller neighbour step on each axis so silhouettes keep clean normals
    vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p;
    vec3 l = p - viewPos(vUv - vec2(uTexel.x, 0.0));
    vec3 u = viewPos(vUv + vec2(0.0, uTexel.y)) - p;
    vec3 d = p - viewPos(vUv - vec2(0.0, uTexel.y));
    vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));

    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec2 scale = vec2(uProj[0][0], uProj[1][1]) * 0.5 * uRadius / -p.z;
    float occ = 0.0;
    for (int i = 0; i < 16; i++) {
      float t = (float(i) + noise) / 16.0;
      float a = (float(i) + noise) * 2.39996;
      vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * t * scale) - p;
      float d2 = dot(v, v);
      float falloff = max(0.0, 1.0 - d2 / (uRadius * uRadius));
      occ += max(0.0, dot(v, n) / sqrt(d2 + 1e-5) - 0.12) * falloff;
    }
    gl_FragColor = vec4(vec3(clamp(1.0 - occ / 16.0 * 2.6, 0.0, 1.0)), 1.0);
  }
`;

const AO_BLUR_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tAo;
  uniform sampler2D tDepth;
  uniform vec2 uDir;
  uniform vec2 uNearFar;
  float lin(vec2 uv) {
    float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
    return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
  }
  void main() {
    float c = lin(vUv);
    float sum = 0.0;
    float w = 0.0;
    for (int i = -3; i <= 3; i++) {
      vec2 uv = vUv + uDir * float(i);
      float k = exp(-float(i * i) * 0.16) * max(0.0, 1.0 - abs(lin(uv) - c) * 5.0 / (1.0 + c * 0.1));
      sum += texture2D(tAo, uv).r * k;
      w += k;
    }
    gl_FragColor = vec4(vec3(sum / max(w, 1e-4)), 1.0);
  }
`;

const COMBINE_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tAo;
  uniform float uAo;
  void main() {
    vec4 c = texture2D(tColor, vUv);
    float ao = mix(1.0, texture2D(tAo, vUv).r, uAo);
    // Bright, directly lit surfaces keep more light than shaded ones; tint shadows slightly warm
    float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
    ao = mix(ao, 1.0, clamp(lum * 0.3, 0.0, 0.45));
    gl_FragColor = vec4(c.rgb * pow(vec3(ao), vec3(0.94, 1.0, 1.05)), 1.0);
  }
`;

const FOCUS_GLSL = /* glsl */ `
  uniform sampler2D tDepth;
  uniform vec2 uNearFar;
  uniform float uFocus;
  float blurAt(vec2 uv) {
    float z = texture2D(tDepth, uv).r * 2.0 - 1.0;
    z = 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
    float off = 1.0 - uFocus / z;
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

/** Filmic ACES tone curve and a light colour grade that leaves the painted backdrop its clean colours. */
const FINAL_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform float uExposure;
  uniform float uTime;
  uniform vec3 uShadowTint;
  uniform vec3 uHighlightTint;
  uniform sampler2D tBlur;
  uniform float uBlur;
  ${FOCUS_GLSL}

  vec3 aces(vec3 color) {
    const mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    vec3 v = inM * (color / 0.6);
    v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
    return clamp(outM * v, 0.0, 1.0);
  }

  void main() {
    vec3 hdr = texture2D(tColor, vUv).rgb;
    if (uBlur > 0.0) hdr = mix(hdr, texture2D(tBlur, vUv).rgb, blurAt(vUv) * uBlur);
    vec3 c = aces(hdr * uExposure);
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(uShadowTint, uHighlightTint, smoothstep(0.05, 0.75, lum));
    c = mix(vec3(lum), c, 1.06);
    vec2 q = vUv - 0.5;
    c *= 1.0 - smoothstep(0.2, 0.62, dot(q, q)) * 0.28;
    c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
    float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    gl_FragColor = vec4(c + grain * 0.005, 1.0);
  }
`;

function quadMaterial(fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });
}

interface QualityLevel {
  pixelRatio: number;
  samples: number;
  ao: boolean;
  bloom: boolean;
}

/** Steps down in this order when the GPU cannot keep up. */
const QUALITY: QualityLevel[] = [
  { pixelRatio: 1.5, samples: 4, ao: true, bloom: true },
  { pixelRatio: 1, samples: 4, ao: true, bloom: true },
  { pixelRatio: 1, samples: 2, ao: false, bloom: true },
  { pixelRatio: 0.8, samples: 0, ao: false, bloom: false },
];

/** Average frame time that still counts as 60 fps; anything above drops one level. */
const TARGET_FRAME_MS = 18.2;
const SAMPLE_FRAMES = 45;
/** Good samples in a row before a higher level gets another chance. */
const RECOVER_SAMPLES = 16;

/** HDR scene -> ambient occlusion -> bloom -> filmic grade. */
export class CinematicPipeline {
  public exposure = 1;
  /** Depth of field: strength 0..1 and the distance that stays sharp. Skipped at the lower quality levels. */
  public focus = 0;
  public focusDistance = 5;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly quad = new FullScreenQuad();
  private readonly aoMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly combineMat: THREE.ShaderMaterial;
  private readonly finalMat: THREE.ShaderMaterial;
  private readonly dofMat: THREE.ShaderMaterial;
  private readonly bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.26, 0.55, 1.45); // Just above the brightest paint, so clouds stay crisp
  private sceneRT!: THREE.WebGLRenderTarget;
  private hdrRT!: THREE.WebGLRenderTarget;
  private aoRT!: THREE.WebGLRenderTarget;
  private aoBlurRT!: THREE.WebGLRenderTarget;
  private dofRT!: THREE.WebGLRenderTarget;
  private level = 0;
  private width = 1;
  private height = 1;
  private lastFrame = 0;
  private sampleMs = 0;
  private sampleCount = -120; // Start-up is all loading hitches and says nothing about the GPU
  private goodSamples = 0;
  private readonly failures = QUALITY.map(() => 0);

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;
    this.aoMat = quadMaterial(AO_FRAG, {
      tDepth: { value: null },
      uProj: { value: new THREE.Matrix4() },
      uProjInv: { value: new THREE.Matrix4() },
      uTexel: { value: new THREE.Vector2() },
      uRadius: { value: 0.55 },
    });
    this.blurMat = quadMaterial(AO_BLUR_FRAG, {
      tAo: { value: null },
      tDepth: { value: null },
      uDir: { value: new THREE.Vector2() },
      uNearFar: { value: new THREE.Vector2() },
    });
    this.combineMat = quadMaterial(COMBINE_FRAG, {
      tColor: { value: null },
      tAo: { value: null },
      uAo: { value: 1 },
    });
    this.finalMat = quadMaterial(FINAL_FRAG, {
      tColor: { value: null },
      uExposure: { value: 1 },
      uTime: { value: 0 },
      uShadowTint: { value: new THREE.Vector3(0.98, 1.0, 1.03) },
      uHighlightTint: { value: new THREE.Vector3(1.01, 1.0, 0.99) },
      tBlur: { value: null },
      uBlur: { value: 0 },
      tDepth: { value: null },
      uNearFar: { value: new THREE.Vector2(0.1, 100) },
      uFocus: { value: 5 },
    });
    this.dofMat = quadMaterial(DOF_FRAG, {
      tColor: { value: null },
      uTexel: { value: new THREE.Vector2() },
      tDepth: { value: null },
      uNearFar: { value: new THREE.Vector2(0.1, 100) },
      uFocus: { value: 5 },
    });
    this.setSize(width, height);
  }

  public setSize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.allocate();
  }

  private allocate(): void {
    this.releaseTargets();
    const q = QUALITY[this.level];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pixelRatio));
    this.renderer.setSize(this.width, this.height, false);
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const hw = Math.max(1, Math.ceil(size.x / 2));
    const hh = Math.max(1, Math.ceil(size.y / 2));
    this.sceneRT = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType,
      samples: q.samples,
      depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType),
    });
    this.hdrRT = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false });
    this.aoRT = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.aoBlurRT = new THREE.WebGLRenderTarget(hw, hh, { depthBuffer: false });
    this.dofRT = new THREE.WebGLRenderTarget(hw, hh, { type: THREE.HalfFloatType, depthBuffer: false });
    this.bloom.setSize(size.x, size.y);
  }

  /** 1 at full quality; extras such as particles and light volumes scale down or drop out with it. */
  public get effectsBudget(): number {
    return this.level < 2 ? 1 : this.level === 2 ? 0.5 : 0.3;
  }

  private releaseTargets(): void {
    this.sceneRT?.depthTexture?.dispose();
    for (const rt of [this.sceneRT, this.hdrRT, this.aoRT, this.aoBlurRT, this.dofRT]) rt?.dispose();
  }

  private draw(material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.quad.render(this.renderer);
  }

  /** Lowers quality one step when frames run late, and carefully tries again after a long smooth stretch. */
  private watchFrameRate(): void {
    const now = performance.now();
    const ms = now - this.lastFrame;
    this.lastFrame = now;
    if (ms > 120) return; // Tab switch or a loading hitch, not a slow GPU
    if (++this.sampleCount <= 0) return;
    this.sampleMs += ms;
    if (this.sampleCount < SAMPLE_FRAMES) return;
    const average = this.sampleMs / this.sampleCount;
    this.sampleMs = 0;
    this.sampleCount = 0;
    if (average > TARGET_FRAME_MS) {
      this.goodSamples = 0;
      if (this.level < QUALITY.length - 1) {
        this.failures[this.level]++;
        this.setLevel(this.level + 1);
      }
    } else if (this.level > 0 && this.failures[this.level - 1] < 2 && ++this.goodSamples >= RECOVER_SAMPLES) {
      this.setLevel(this.level - 1);
    }
  }

  private setLevel(level: number): void {
    this.level = level;
    this.goodSamples = 0;
    this.sampleCount = -15; // Let the new buffers settle before judging them
    this.allocate();
  }

  /** Builds shaders for the HDR target up front so the first special move does not stutter. */
  public compile(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.compile(scene, camera);
    this.draw(this.dofMat, this.dofRT);
    this.renderer.setRenderTarget(null);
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
    if (q.ao) {
      const depth = this.sceneRT.depthTexture;
      this.aoMat.uniforms.tDepth.value = depth;
      this.aoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
      this.aoMat.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
      this.aoMat.uniforms.uTexel.value.set(1 / this.aoRT.width, 1 / this.aoRT.height);
      this.draw(this.aoMat, this.aoRT);

      const b = this.blurMat.uniforms;
      b.tDepth.value = depth;
      b.uNearFar.value.set(camera.near, camera.far);
      b.tAo.value = this.aoRT.texture;
      b.uDir.value.set(1 / this.aoRT.width, 0);
      this.draw(this.blurMat, this.aoBlurRT);
      b.tAo.value = this.aoBlurRT.texture;
      b.uDir.value.set(0, 1 / this.aoRT.height);
      this.draw(this.blurMat, this.aoRT);
    }
    this.combineMat.uniforms.tColor.value = this.sceneRT.texture;
    this.combineMat.uniforms.tAo.value = this.aoRT.texture;
    this.combineMat.uniforms.uAo.value = q.ao ? 1 : 0;
    this.draw(this.combineMat, this.hdrRT);
    // Blends its glow additively into hdrRT
    if (q.bloom) this.bloom.render(r, this.hdrRT, this.hdrRT, 0, false);

    const f = this.finalMat.uniforms;
    f.uBlur.value = this.effectsBudget === 1 && this.focus > 0.02 ? this.focus : 0;
    if (f.uBlur.value > 0) {
      const d = this.dofMat.uniforms;
      d.tColor.value = this.hdrRT.texture;
      d.uTexel.value.set(0.011 * (this.height / this.width), 0.011).multiplyScalar(this.focus);
      for (const u of [d, f]) {
        u.tDepth.value = this.sceneRT.depthTexture;
        u.uNearFar.value.set(camera.near, camera.far);
        u.uFocus.value = this.focusDistance;
      }
      this.draw(this.dofMat, this.dofRT);
      f.tBlur.value = this.dofRT.texture;
    }
    f.tColor.value = this.hdrRT.texture;
    this.finalMat.uniforms.uExposure.value = this.exposure;
    this.finalMat.uniforms.uTime.value = time;
    this.draw(this.finalMat, null);
    r.autoClear = autoClear;
  }

  public dispose(): void {
    this.releaseTargets();
    for (const m of [this.aoMat, this.blurMat, this.combineMat, this.finalMat, this.dofMat]) m.dispose();
    this.bloom.dispose();
    this.quad.dispose();
  }
}
