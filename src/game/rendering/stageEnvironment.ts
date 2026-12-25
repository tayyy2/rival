import * as THREE from 'three';
import { StageId } from '../types';
import { applyPaintLook, paint, PAINT_GLSL, PaintLook } from './stagePaint';

interface StageLook {
  /** Key light: compass angle from the torii (clockwise, seen from above) and height, both in degrees. */
  sunAngle: number;
  sunHeight: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  /** Where the bright spot of the painted sky is; the rim light and the reflections come from there. */
  glowAngle: number;
  glowHeight: number;
  rimColor: number;
  rimIntensity: number;
  envIntensity: number;
  /** How much brighter than painted the sky counts as a light source. */
  envGain: number;
  glowGain: number;
  exposure: number;
  /** Brightest value the sky may show; keeps clouds below the bloom while a low sun may glow. */
  skyCap: number;
  haze: number;
  hazeDensity: number;
  paint: Omit<PaintLook, 'sun'>;
}

const LOOKS: Record<StageId, StageLook> = {
  courtyard: {
    sunAngle: 128, sunHeight: 50, sunColor: 0xfff1d8, sunIntensity: 5.2,
    hemiSky: 0xbfe0ff, hemiGround: 0xc9c08f, hemiIntensity: 0.55,
    glowAngle: 128, glowHeight: 50, rimColor: 0xcfe8ff, rimIntensity: 1.1,
    envIntensity: 0.9, envGain: 1.5, glowGain: 5, exposure: 0.95, skyCap: 0.8,
    haze: 0xb9e2ee, hazeDensity: 0.0014,
    paint: {
      lit: 0xfffaf0, shade: 0x93a5d6, rim: 0xfff2cf, stone: 0xcdbb9f, stoneAlt: 0xb5aa9c, joint: 0x77707c,
      lantern: 0, litter: 0xf4a3bb, litterAmount: 0.5, air: 0xbfe4ea, airDistance: 210,
    },
  },
  dusk: {
    sunAngle: -64, sunHeight: 27, sunColor: 0xffb27c, sunIntensity: 6.6,
    hemiSky: 0xd98ab0, hemiGround: 0x9a5a5a, hemiIntensity: 1.6,
    glowAngle: -23, glowHeight: 9, rimColor: 0xffb45e, rimIntensity: 2.6,
    envIntensity: 1.1, envGain: 1.4, glowGain: 9, exposure: 0.95, skyCap: 0.94,
    haze: 0xe39a72, hazeDensity: 0.0018,
    paint: {
      lit: 0xffd3a4, shade: 0x8a5f94, rim: 0xffb45c, stone: 0xc49a8c, stoneAlt: 0xb0858a, joint: 0x6a4560,
      lantern: 0.6, litter: 0xe8603c, litterAmount: 0.3, air: 0xf0a070, airDistance: 260,
    },
  },
  dawn: {
    sunAngle: 58, sunHeight: 40, sunColor: 0xcfeaff, sunIntensity: 4.6,
    hemiSky: 0xa5c8f2, hemiGround: 0x7d8fb0, hemiIntensity: 1.0,
    glowAngle: 25, glowHeight: 10, rimColor: 0xbff5ee, rimIntensity: 2.0,
    envIntensity: 1.05, envGain: 1.6, glowGain: 5, exposure: 0.95, skyCap: 0.79,
    haze: 0x86abca, hazeDensity: 0.002,
    paint: {
      lit: 0xd6ebf7, shade: 0x6a7cbc, rim: 0xb4e2ea, stone: 0x8499b6, stoneAlt: 0x748aae, joint: 0x3d4a78,
      lantern: 1.0, litter: 0x9fc8d8, litterAmount: 0, air: 0x8fb4d0, airDistance: 170,
    },
  },
  sky: {
    sunAngle: 118, sunHeight: 46, sunColor: 0xfff0d2, sunIntensity: 5.4,
    hemiSky: 0xcfe2ff, hemiGround: 0xd9cfe0, hemiIntensity: 0.9,
    glowAngle: 118, glowHeight: 46, rimColor: 0xffe6b8, rimIntensity: 1.5,
    envIntensity: 0.95, envGain: 1.35, glowGain: 5, exposure: 0.95, skyCap: 0.8,
    haze: 0xdfe8f4, hazeDensity: 0.0012,
    paint: {
      lit: 0xfff8e8, shade: 0x96a4dc, rim: 0xfff0c8, stone: 0xddd3c2, stoneAlt: 0xc3c8d6, joint: 0x8f8fa8,
      lantern: 0, litter: 0xf2cf74, litterAmount: 0.22, air: 0xd8e6f4, airDistance: 250,
    },
  },
  ocean: {
    sunAngle: -148, sunHeight: 43, sunColor: 0xfff6dc, sunIntensity: 5.4,
    hemiSky: 0xc4f0f2, hemiGround: 0x9fcfc0, hemiIntensity: 0.75,
    glowAngle: -148, glowHeight: 43, rimColor: 0xc8fbf2, rimIntensity: 1.5,
    envIntensity: 0.9, envGain: 1.5, glowGain: 5, exposure: 0.95, skyCap: 0.8,
    haze: 0xc8eee6, hazeDensity: 0.0012,
    paint: {
      lit: 0xfffaea, shade: 0x86a9cc, rim: 0xe6fff0, stone: 0xd8c6a4, stoneAlt: 0xc2b49c, joint: 0x77736c,
      lantern: 0, litter: 0xfff4e2, litterAmount: 0, air: 0xc4ece6, airDistance: 260,
    },
  },
};

export const ENV_ROOT = `${import.meta.env?.BASE_URL ?? '/'}assets/env/`;
const SKY_RADIUS = 300;
/** Heights in degrees that the bottom and top edge of a panorama show. */
const PANO_LOW = -10;
const PANO_HIGH = 90;

/** Stages whose sky stays on the graphics card (75 MB each): the one on show and the one before it. */
const KEEP_STAGES = 2;
/** The sky is sent over in strips of this many rows, so that no single frame has to wait for all of it. */
const STRIP_ROWS = 190;

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 4));

interface LoadedStage {
  envRT: THREE.WebGLRenderTarget;
  panorama: THREE.Texture;
}

/** Unit vector for a compass angle (0 = towards the torii, 90 = right of it) and a height in degrees. */
function direction(angle: number, height: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(angle);
  const h = THREE.MathUtils.degToRad(height);
  return new THREE.Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
}

const DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Panorama lookup shared by the dome, the light probe and the lake. */
export const PANORAMA_GLSL = /* glsl */ `
  uniform sampler2D tPanorama;
  vec3 panorama(vec3 dir) {
    vec3 d = normalize(dir);
    vec2 uv = vec2(atan(d.x, -d.z) / 6.2831853, (degrees(asin(clamp(d.y, -1.0, 1.0))) - (${PANO_LOW.toFixed(1)})) / ${(PANO_HIGH - PANO_LOW).toFixed(1)});
    return texture2D(tPanorama, vec2(fract(uv.x), clamp(uv.y, 0.001, 0.999))).rgb;
  }
`;

const DOME_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform float uCap;
  uniform float uTwinkle;
  ${PAINT_GLSL}
  ${PANORAMA_GLSL}
  void main() {
    vec3 col = panorama(vDir);
    // Stars are the only small bright spots high in the night sky
    float glint = smoothstep(0.35, 0.75, col.g) * smoothstep(0.24, 0.36, normalize(vDir).y) * uTwinkle;
    col *= 1.0 + glint * 0.5 * sin(uPaintTime * 1.7 + dot(floor(vDir * 0.35), vec3(3.1, 5.7, 9.3)));
    gl_FragColor = vec4(paintToHdr(min(col, vec3(uCap))), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The same sky as a light source: brighter than paint, hottest round the sun, with the terrace's bounce from below. */
const PROBE_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uGlowDir;
  uniform vec3 uGlowColor;
  uniform float uGain;
  uniform float uGlow;
  uniform vec3 uFloor;
  ${PANORAMA_GLSL}
  void main() {
    vec3 d = normalize(vDir);
    vec3 col = panorama(d);
    col *= uGain * (0.55 + 1.1 * dot(col, vec3(0.33)));
    float g = max(dot(d, uGlowDir), 0.0);
    col += uGlowColor * (pow(g, 90.0) * uGlow + pow(g, 9.0) * uGlow * 0.06);
    gl_FragColor = vec4(mix(col, uFloor, smoothstep(0.02, -0.22, d.y)), 1.0);
  }
`;

/** Painted surroundings: the sky dome, light that matches it, and the colours the scenery is painted in. */
export class StageEnvironment {
  public exposure = 1;
  /** Called once a stage's light is in place, when materials get their final shaders. */
  public onReady: (() => void) | null = null;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly rim: THREE.DirectionalLight;
  private readonly cache = new Map<StageId, Promise<LoadedStage>>();
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly prepared = new Set<StageId>();
  private readonly linearTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  private readonly warmCamera = new THREE.PerspectiveCamera();
  // Kept for all stages: building these anew would compile their shaders at every change
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly probe = new THREE.Scene();
  private readonly probeBall = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 24),
    new THREE.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: PROBE_FRAG,
      uniforms: {
        tPanorama: { value: null },
        uGlowDir: { value: new THREE.Vector3() },
        uGlowColor: { value: new THREE.Color() },
        uGain: { value: 1 },
        uGlow: { value: 1 },
        uFloor: { value: new THREE.Color() },
      },
      side: THREE.BackSide,
    })
  );
  private current: StageId | null = null;
  private disposed = false;
  private dim = 0;
  /** Undimmed light levels of the current stage. */
  private readonly base = { sun: 1, hemi: 1, rim: 1, env: 1 };
  private readonly baseHaze = new THREE.Color();

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    lights: { sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; rim: THREE.DirectionalLight }
  ) {
    this.renderer = renderer;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.probe.add(this.probeBall);
    this.scene = scene;
    this.sun = lights.sun;
    this.hemi = lights.hemi;
    this.rim = lights.rim;
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(SKY_RADIUS, 48, 24),
      new THREE.ShaderMaterial({
        vertexShader: DOME_VERT,
        fragmentShader: DOME_FRAG,
        uniforms: { ...paint.uniforms, uCap: { value: 1 }, uTwinkle: { value: 0 } },
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    this.dome.renderOrder = 5; // After the opaque scenery, so hidden sky costs nothing
    this.dome.frustumCulled = false;
    this.dome.visible = false;
    this.dome.onBeforeRender = (_r, _s, camera) => {
      this.dome.position.setFromMatrixPosition(camera.matrixWorld);
      this.dome.updateMatrixWorld();
      this.dome.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, this.dome.matrixWorld);
    };
    scene.add(this.dome);
  }

  /** 0 = normal light, 1 = almost night. Only changes light levels, so nothing has to be recompiled. */
  public setDim(amount: number): void {
    if (Math.abs(amount - this.dim) < 0.002 && (amount !== 0 || this.dim === 0)) return;
    this.dim = amount;
    this.applyDim();
  }

  private rememberLevels(): void {
    this.base.sun = this.sun.intensity;
    this.base.hemi = this.hemi.intensity;
    this.base.rim = this.rim.intensity;
    this.base.env = this.scene.environmentIntensity;
    if (this.scene.fog instanceof THREE.FogExp2) this.baseHaze.copy(this.scene.fog.color);
  }

  private applyDim(): void {
    const { base, dim } = this;
    this.sun.intensity = base.sun * (1 - 0.72 * dim);
    this.hemi.intensity = base.hemi * (1 - 0.6 * dim);
    this.rim.intensity = base.rim * (1 - 0.4 * dim);
    this.scene.environmentIntensity = base.env * (1 - 0.62 * dim);
    paint.uniforms.uPaintDim.value = 1 - 0.72 * dim;
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.color.copy(this.baseHaze).multiplyScalar(1 - 0.68 * dim);
  }

  private load(stage: StageId): Promise<LoadedStage> {
    let pending = this.cache.get(stage);
    if (!pending) {
      pending = this.loadPanorama(`${ENV_ROOT}${stage}.webp`).then((panorama) => ({ envRT: this.lightProbe(LOOKS[stage], panorama), panorama }));
      pending.catch(() => this.cache.delete(stage));
    }
    // Most recently used last
    this.cache.delete(stage);
    this.cache.set(stage, pending);
    return pending;
  }

  /** Decodes the picture outside the main thread and uploads it piece by piece. */
  private async loadPanorama(url: string): Promise<THREE.Texture> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const { width, height } = bitmap;
    const source = new THREE.Texture(bitmap);
    source.flipY = false; // Already done by the decoder
    const panorama = new THREE.DataTexture(null, width, height);
    for (const t of [source, panorama]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
    }
    panorama.needsUpdate = true;
    this.renderer.initTexture(panorama);
    const region = new THREE.Box2();
    const target = new THREE.Vector2();
    for (let y = 0; y < height; y += STRIP_ROWS) {
      if (this.disposed) break;
      region.min.set(0, y);
      region.max.set(width, Math.min(height, y + STRIP_ROWS));
      this.renderer.copyTextureToTexture(source, panorama, region, target.set(0, y));
      await nextTask();
    }
    bitmap.close();
    source.dispose();
    return panorama;
  }

  /** Builds the scenery that goes with the sky and has its shaders compiled in the background. */
  private async prepareScenery(stage: StageId): Promise<void> {
    const scenery = paint.prepareStage?.(stage);
    if (!scenery || this.prepared.has(stage)) return;
    this.prepared.add(stage);
    await nextTask();
    // Everything is drawn into a linear target first, which is part of what a shader is compiled for
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.linearTarget);
    const ready = this.renderer.compileAsync(scenery, this.warmCamera, this.scene);
    this.renderer.setRenderTarget(before);
    await ready;
  }

  private forgetOldStages(): void {
    for (const [stage, pending] of this.cache) {
      if (this.cache.size <= KEEP_STAGES) return;
      if (stage === this.current) continue;
      this.cache.delete(stage);
      paint.releaseStage?.(stage);
      pending.then(StageEnvironment.free, () => undefined);
    }
  }

  private static free(this: void, s: LoadedStage): void {
    s.envRT.dispose();
    s.panorama.dispose();
  }

  private lightProbe(look: StageLook, panorama: THREE.Texture): THREE.WebGLRenderTarget {
    const u = this.probeBall.material.uniforms;
    u.tPanorama.value = panorama;
    u.uGlowDir.value.copy(direction(look.glowAngle, look.glowHeight));
    u.uGlowColor.value.setHex(look.rimColor).lerp(new THREE.Color(look.sunColor), 0.5);
    u.uGain.value = look.envGain;
    u.uGlow.value = look.glowGain;
    u.uFloor.value.setHex(look.paint.stone).multiply(new THREE.Color(look.paint.lit)).multiplyScalar(0.55 * look.envGain);
    const envRT = this.pmrem.fromScene(this.probe, 0.015);
    u.tPanorama.value = null;
    return envRT;
  }

  public async setStage(stage: StageId): Promise<void> {
    this.setDim(0);
    this.current = stage;
    this.rememberLevels();
    const look = LOOKS[stage];
    let loaded: LoadedStage;
    try {
      loaded = await this.load(stage);
      if (this.disposed || this.current !== stage) return;
      await this.prepareScenery(stage);
    } catch (err) {
      console.warn('Stage backdrop failed to load, keeping the simple sky', err);
      return;
    }
    if (this.disposed || this.current !== stage) return;

    this.scene.environment = loaded.envRT.texture;
    this.scene.environmentIntensity = look.envIntensity;
    this.scene.environmentRotation.set(0, 0, 0);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(look.haze);
      this.scene.fog.density = look.hazeDensity;
    }

    const sky = this.dome.material.uniforms;
    sky.uCap.value = look.skyCap;
    sky.uTwinkle.value = stage === 'dawn' ? 1 : 0;
    this.dome.visible = true;

    const sunDir = direction(look.sunAngle, look.sunHeight);
    this.sun.position.copy(sunDir).multiplyScalar(38);
    this.sun.color.setHex(look.sunColor);
    this.sun.intensity = look.sunIntensity;
    this.hemi.color.setHex(look.hemiSky);
    this.hemi.groundColor.setHex(look.hemiGround);
    this.hemi.intensity = look.hemiIntensity;
    const across = look.glowHeight > 20 ? direction(look.sunAngle + 180, 26) : direction(look.glowAngle, look.glowHeight + 12);
    this.rim.position.copy(across).multiplyScalar(22);
    this.rim.color.setHex(look.rimColor);
    this.rim.intensity = look.rimIntensity;
    this.exposure = look.exposure;
    applyPaintLook(stage, { sun: sunDir, ...look.paint }, look.exposure);
    paint.uniforms.tPanorama.value = loaded.panorama;
    this.forgetOldStages();
    this.rememberLevels();
    this.applyDim();
    this.onReady?.();
  }

  public dispose(): void {
    this.disposed = true;
    this.scene.remove(this.dome);
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.linearTarget.dispose();
    this.pmrem.dispose();
    this.probeBall.geometry.dispose();
    this.probeBall.material.dispose();
    for (const pending of this.cache.values()) pending.then(StageEnvironment.free, () => undefined);
  }
}
