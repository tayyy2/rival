import * as THREE from 'three';
import { LIGHT_GLSL, NOISE_GLSL, stageLight } from './stageLight';

/** Scanned surfaces, see public/assets/CREDITS.md. Each is a colour picture with a middle of 0.5 and one of slopes and roughness. */
export type ScanName = 'stone' | 'rock' | 'wood' | 'gravel' | 'marble';

const ROOT = `${import.meta.env?.BASE_URL ?? '/'}assets/surfaces/`;

export interface Scan {
  color: THREE.Texture;
  relief: THREE.Texture;
  ready: Promise<void>;
}

const scans = new Map<ScanName, Scan>();

/** Fills a texture from a file decoded outside the main thread. It stays grey until then. */
export function loadPicture(url: string, srgb: boolean, options: ImageBitmapOptions = {}): { texture: THREE.Texture; ready: Promise<void> } {
  const texture = new THREE.Texture();
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.flipY = false;
  const ready = fetch(url)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(`${url}: ${r.status}`))))
    .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...options }))
    .then((bitmap) => {
      texture.image = bitmap;
      texture.needsUpdate = true;
    });
  return { texture, ready };
}

export function scan(name: ScanName): Scan {
  let s = scans.get(name);
  if (!s) {
    const color = loadPicture(`${ROOT}${name}_c.jpg`, true);
    const relief = loadPicture(`${ROOT}${name}_n.jpg`, false);
    for (const t of [color.texture, relief.texture]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = t === color.texture ? 6 : 3; // The slopes blur unseen where the ground is seen from the side
    }
    s = { color: color.texture, relief: relief.texture, ready: Promise.all([color.ready, relief.ready]).then(() => undefined) };
    scans.set(name, s);
  }
  return s;
}

export interface ScannedOptions extends THREE.MeshStandardMaterialParameters {
  scan: ScanName;
  /** Metres that one copy of the scan covers. */
  size: number;
  /** Strength of the scanned slopes. */
  relief?: number;
  /** Which way the grain of wood runs. */
  grain?: 'x' | 'y' | 'z';
  /**
   * `props` are wrapped from all three sides; a `floor` is laid from above and its shader calls `lay(uv)` or `laySlab(uv, id)` itself,
   * which sets `texel` and `slope`.
   */
  as?: 'prop' | 'floor';
  /**
   * GLSL that may change `albedo`, `rough`, `metal`, `slope` (floors: tilt towards x and z) and `shade`
   * (0..1, how much light reaches it). `at` is the local position, `facing` the local normal, `texel` the scan.
   */
  surface?: string;
}

/** Real light on a scanned surface: the maps are laid on by position, so any shape can wear them. */
export function scannedMaterial(options: ScannedOptions): THREE.MeshStandardMaterial {
  const { scan: name, size, relief = 1, grain = 'y', as = 'prop', surface = '', ...params } = options;
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params });
  const pictures = scan(name);
  const turn = grain === 'x' ? 'yxz' : grain === 'z' ? 'xzy' : 'xyz';
  const wrap = as === 'floor' ? (/lay(Slab)?\(/.test(surface) ? '' : 'lay(at.xz);') : /* glsl */ `
    vec3 q = at.${turn} / ${size.toFixed(3)};
    vec3 qn = facing.${turn};
    vec3 w = pow(abs(qn), vec3(6.0));
    w /= w.x + w.y + w.z;
    vec3 dx = dFdx(q), dy = dFdy(q);
    vec3 lean = vec3(0.0);
    texel = vec3(0.0);
    rough = 0.0;
    if (w.x > 0.02) { vec3 s = textureGrad(tRelief, q.zy, dx.zy, dy.zy).rgb; texel += w.x * textureGrad(tScan, q.zy, dx.zy, dy.zy).rgb; rough += w.x * s.b; lean += w.x * vec3(0.0, s.g - 0.5, s.r - 0.5); }
    if (w.y > 0.02) { vec3 s = textureGrad(tRelief, q.xz, dx.xz, dy.xz).rgb; texel += w.y * textureGrad(tScan, q.xz, dx.xz, dy.xz).rgb; rough += w.y * s.b; lean += w.y * vec3(s.r - 0.5, 0.0, s.g - 0.5); }
    if (w.z > 0.02) { vec3 s = textureGrad(tRelief, q.xy, dx.xy, dy.xy).rgb; texel += w.z * textureGrad(tScan, q.xy, dx.xy, dy.xy).rgb; rough += w.z * s.b; lean += w.z * vec3(s.r - 0.5, s.g - 0.5, 0.0); }
    tilt = lean.${turn} * ${(relief * 2).toFixed(3)};`;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stageLight.uniforms, { tScan: { value: pictures.color }, tRelief: { value: pictures.relief } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec3 vFacing;\nvarying vec3 vShift;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vAt = transformed;
        vFacing = objectNormal;
        // The same shape in another place shows another part of the scan
        vShift = fract(modelMatrix[3].xyz * vec3(0.37, 0.0, 0.53)) * ${size.toFixed(3)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAt;
        varying vec3 vFacing;
        varying vec3 vShift;
        uniform mat3 normalMatrix;
        uniform sampler2D tScan;
        uniform sampler2D tRelief;
        ${LIGHT_GLSL}
        ${NOISE_GLSL}
        vec3 texel;
        vec2 slope;
        float rough;
        void lay(vec2 p, vec2 dx, vec2 dy) {
          texel = textureGrad(tScan, p / ${size.toFixed(3)}, dx / ${size.toFixed(3)}, dy / ${size.toFixed(3)}).rgb;
          vec3 s = textureGrad(tRelief, p / ${size.toFixed(3)}, dx / ${size.toFixed(3)}, dy / ${size.toFixed(3)}).rgb;
          slope = (s.rg - 0.5) * ${(relief * 2).toFixed(3)};
          rough = s.b;
        }
        void lay(vec2 p) { lay(p, dFdx(p), dFdy(p)); }
        /** One slab of a floor: each shows its own piece of the scan and sits a little askew. */
        void laySlab(vec2 p, float id) {
          float a = id * 40.0;
          mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a));
          lay(m * p + vec2(id * 31.0, fract(id * 77.0) * 23.0), m * dFdx(p), m * dFdy(p));
          slope = slope * m + (vec2(fract(id * 13.0), fract(id * 29.0)) - 0.5) * 0.022;
        }`)
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 at = vAt + vShift;
        vec3 facing = normalize(vFacing);
        vec3 tilt = vec3(0.0);
        float metal = metalness;
        float shade = 1.0;
        slope = vec2(0.0);
        ${wrap}
        vec3 albedo = diffuseColor.rgb * texel * 2.0;
        rough *= roughness;
        ${surface}
        ${as === 'floor' ? 'tilt = vec3(slope.x, 0.0, slope.y);' : ''}
        diffuseColor.rgb = max(albedo, 0.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', `normal = normalize(normalMatrix * (facing + tilt)) * faceDirection;`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= shade;
        reflectedLight.indirectSpecular *= shade;
        reflectedLight.directDiffuse *= mix(1.0, shade, 0.6);
        reflectedLight.directSpecular *= shade;`);
  };
  // Materials made here share one callback, so the shader cache has to be told what differs
  const key = `scan|${size}|${relief}|${grain}|${as}|${surface}`;
  mat.customProgramCacheKey = () => key + (mat.userData.programKey ?? '');
  mat.userData.scan = name;
  return mat;
}
