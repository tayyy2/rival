import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { StageId } from '../types';
import { LIGHT_GLSL, PANORAMA_GLSL, stageLight } from './stageLight';

interface StageLook {
  /** Sun or moon in the painting: compass angle from the gate (clockwise, seen from above) and height, in degrees. */
  sunAngle: number;
  sunHeight: number;
  sunColor: number;
  sunIntensity: number;
  /** Light of the painted sky, times what its picture holds. */
  sky: number;
  /** Soft light from behind that lifts the fighters off the background. */
  rimColor: number;
  rimIntensity: number;
  /** Exposure, and contrast, saturation and warmth of the finished picture. The paint was mixed for these: see tools/stage/paint/looks.cjs. */
  exposure: number;
  grade: [number, number, number];
  haze: number;
  hazeDensity: number;
  wet: number;
  /** Degrees per second that far clouds, high clouds and the clouds at one's feet drift. */
  wind: [number, number, number];
}

const LOOKS: Record<StageId, StageLook> = {
  courtyard: {
    sunAngle: 128, sunHeight: 44, sunColor: 0xfff0dc, sunIntensity: 5.2, sky: 1.3, rimColor: 0xdcebff, rimIntensity: 0.5,
    exposure: 1.15, grade: [1.12, 1.12, 0.01], haze: 0x9fc0cc, hazeDensity: 0.003, wet: 0.12, wind: [0.44, 0.84, 0],
  },
  dusk: {
    sunAngle: -23, sunHeight: 13, sunColor: 0xff9a5c, sunIntensity: 3.2, sky: 1.3, rimColor: 0xffb98a, rimIntensity: 0.6,
    exposure: 1, grade: [1.12, 1, 0], haze: 0xa8707a, hazeDensity: 0.005, wet: 0.5, wind: [0.32, 0.6, 0],
  },
  dawn: {
    sunAngle: 25, sunHeight: 26, sunColor: 0xcfe0ff, sunIntensity: 2.6, sky: 1.25, rimColor: 0xbcd4ff, rimIntensity: 1,
    exposure: 1.4, grade: [1.12, 1.05, -0.02], haze: 0x5f7fa8, hazeDensity: 0.005, wet: 0.65, wind: [0.36, 0.68, 0],
  },
  sky: {
    sunAngle: 118, sunHeight: 36, sunColor: 0xffeed8, sunIntensity: 4.4, sky: 1, rimColor: 0xe4eeff, rimIntensity: 0.5,
    exposure: 1, grade: [1.1, 1.1, 0], haze: 0xc6d4ee, hazeDensity: 0.003, wet: 0.2, wind: [0.4, 0.84, 1.1],
  },
  ocean: {
    sunAngle: -145, sunHeight: 38, sunColor: 0xfff2de, sunIntensity: 4.8, sky: 1.5, rimColor: 0xd8ecff, rimIntensity: 0.5,
    exposure: 1, grade: [1.1, 1.12, 0], haze: 0xa5cdd2, hazeDensity: 0.0025, wet: 0.6, wind: [0.48, 0.9, 0],
  },
};

const ENV_ROOT = `${import.meta.env?.BASE_URL ?? '/'}assets/env/`;
const SKY_RADIUS = 300;
/** Stages whose surroundings stay on the graphics card (about 85 MB each): the one on show and the one before it. */
const KEEP_STAGES = 2;
/** The picture is sent over in strips of this many rows, so that no single frame has to wait for all of it. */
const STRIP_ROWS = 125;

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 4));

interface LoadedStage {
  envRT: THREE.WebGLRenderTarget;
  soft: THREE.Texture;
  panorama: THREE.Texture;
  cloudsFar: THREE.Texture;
  cloudsNear: THREE.Texture;
}

/** Unit vector for a compass angle (0 = towards the gate, 90 = right of it) and a height in degrees. */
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

const DOME_FRAG = /* glsl */ `
  varying vec3 vDir;
  ${LIGHT_GLSL}
  ${PANORAMA_GLSL}
  void main() {
    gl_FragColor = vec4(min(panorama(vDir), vec3(30.0)) * uDim, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Painted surroundings that move, and the light of the same sky. */
export class StageEnvironment {
  public exposure = 1;
  /** Contrast, saturation and warmth for the pipeline. */
  public readonly grade = new THREE.Vector3(1.12, 1.1, 0);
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
  // Kept for all stages: building it anew would compile its shaders at every change
  private readonly pmrem: THREE.PMREMGenerator;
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
    this.scene = scene;
    this.sun = lights.sun;
    this.hemi = lights.hemi;
    this.rim = lights.rim;
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(SKY_RADIUS, 48, 24),
      new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, uniforms: stageLight.uniforms, side: THREE.BackSide, depthWrite: false })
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
    stageLight.uniforms.uDim.value = 1 - 0.72 * dim;
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.color.copy(this.baseHaze).multiplyScalar(1 - 0.68 * dim);
  }

  private load(stage: StageId): Promise<LoadedStage> {
    let pending = this.cache.get(stage);
    if (!pending) {
      pending = this.loadPictures(stage).then(({ soft, ...pictures }) => {
        soft.wrapS = THREE.RepeatWrapping;
        const envRT = this.pmrem.fromEquirectangular(soft);
        soft.dispose();
        soft.minFilter = THREE.LinearMipmapLinearFilter; // Water near the camera reads the blurred copies
        soft.generateMipmaps = true;
        soft.needsUpdate = true;
        return { ...pictures, soft, envRT };
      });
      pending.catch(() => this.cache.delete(stage));
    }
    // Most recently used last
    this.cache.delete(stage);
    this.cache.set(stage, pending);
    return pending;
  }

  private async loadPictures(stage: StageId): Promise<Omit<LoadedStage, 'envRT'>> {
    const [panorama, cloudsFar, cloudsNear, soft] = await Promise.all([
      this.loadPanorama(`${ENV_ROOT}${stage}.webp`),
      this.loadPanorama(`${ENV_ROOT}${stage}_far.webp`),
      this.loadPanorama(`${ENV_ROOT}${stage}_near.webp`),
      new HDRLoader().loadAsync(`${ENV_ROOT}${stage}.hdr`),
    ]);
    return { panorama, cloudsFar, cloudsNear, soft };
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
    const scenery = stageLight.prepareStage?.(stage);
    if (!scenery) return;
    await scenery.loaded;
    if (this.prepared.has(stage)) return;
    this.prepared.add(stage);
    await nextTask();
    // Everything is drawn into a linear target first, which is part of what a shader is compiled for
    const before = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.linearTarget);
    const ready = this.renderer.compileAsync(scenery.objects, this.warmCamera, this.scene);
    this.renderer.setRenderTarget(before);
    await ready;
  }

  private forgetOldStages(): void {
    for (const [stage, pending] of this.cache) {
      if (this.cache.size <= KEEP_STAGES) return;
      if (stage === this.current) continue;
      this.cache.delete(stage);
      pending.then(StageEnvironment.free, () => undefined);
    }
  }

  private static free(this: void, s: LoadedStage): void {
    s.envRT.dispose();
    s.soft.dispose();
    s.panorama.dispose();
    s.cloudsFar.dispose();
    s.cloudsNear.dispose();
  }

  public async setStage(stage: StageId): Promise<void> {
    this.setDim(0);
    this.current = stage;
    this.rememberLevels();
    const look = LOOKS[stage];
    let loaded: LoadedStage;
    try {
      [loaded] = await Promise.all([this.load(stage), this.prepareScenery(stage)]);
    } catch (err) {
      console.warn('Stage backdrop failed to load, keeping the simple sky', err);
      return;
    }
    if (this.disposed || this.current !== stage) return;

    this.scene.environment = loaded.envRT.texture;
    this.scene.environmentIntensity = look.sky;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(look.haze);
      this.scene.fog.density = look.hazeDensity;
    }
    this.dome.visible = true;

    const sunDir = direction(look.sunAngle, look.sunHeight);
    this.sun.position.copy(sunDir).multiplyScalar(38);
    this.sun.color.setHex(look.sunColor);
    this.sun.intensity = look.sunIntensity;
    this.hemi.intensity = 0; // The painted sky lights from all sides already
    this.rim.position.copy(direction(look.sunAngle + 180, 28)).multiplyScalar(22);
    this.rim.color.setHex(look.rimColor);
    this.rim.intensity = look.rimIntensity;
    this.exposure = look.exposure;
    this.grade.set(...look.grade);

    const u = stageLight.uniforms;
    stageLight.stage = stage;
    u.uSunDir.value.copy(sunDir);
    u.uSunLight.value.copy(this.sun.color).multiplyScalar(look.sunIntensity);
    u.uSkyLight.value.setHex(look.rimColor).multiplyScalar(look.sky);
    u.uWet.value = look.wet;
    u.tPanorama.value = loaded.panorama;
    u.tCloudsFar.value = loaded.cloudsFar;
    u.tCloudsNear.value = loaded.cloudsNear;
    u.uTwinkle.value = stage === 'dawn' ? 1 : 0;
    u.uMeadow.value = stage === 'courtyard' ? 1 : 0;
    u.tPanoramaSoft.value = loaded.soft;
    this.forgetOldStages();
    this.rememberLevels();
    this.applyDim();
    this.onReady?.();
  }

  /** Lets the wind move the clouds. `time` in seconds. */
  public update(time: number): void {
    if (!this.current) return;
    const { wind } = LOOKS[this.current];
    stageLight.uniforms.uDrift.value.fromArray(wind).multiplyScalar(time / 360);
  }

  public dispose(): void {
    this.disposed = true;
    this.scene.remove(this.dome);
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.linearTarget.dispose();
    this.pmrem.dispose();
    for (const pending of this.cache.values()) pending.then(StageEnvironment.free, () => undefined);
  }
}
