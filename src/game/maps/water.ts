import * as THREE from 'three';
import { loadPicture } from '../rendering/scans';
import { LIGHT_GLSL, NOISE_GLSL, PANORAMA_GLSL, stageLight } from '../rendering/stageLight';
import { RIPPLE_LIFE, RIPPLES, waterUniforms } from '../rendering/waterSurface';
import { DISC_VERT, StageKit, StageSet } from './stageKit';

export interface WaterOptions {
  /** Height of the waves; 1 is a breeze on open water. */
  waves: number;
  /** What one sees looking straight down into deep water, and the bed where it is shallow. */
  deep: [number, number, number];
  bed: [number, number, number];
  /** Metres one can see down. */
  clear: number;
  /** x, z and radius of everything that stands in the water. */
  hems: THREE.Vector3[];
  /** The fighters stand on it: rings run out from their feet. */
  trodden: boolean;
  /** GLSL: sets `depth` in metres from `p`; may change `mirror`, what the water reflects in direction `up`. */
  depth: string;
  /** GLSL: metres from `p` to a shore, less than 0 on land. There the painting shows. */
  shore?: string;
  reflect?: string;
}

const FRAG = /* glsl */ `
  varying vec3 vPos;
  uniform sampler2D tWaves;
  uniform sampler2D tHems;
  uniform vec3 uDeep;
  uniform vec3 uBed;
  uniform vec4 uRipples[RIPPLES]; // x, z, birth, strength
  uniform vec3 uFeet[4]; // x, z, pressure
  ${LIGHT_GLSL}
  ${NOISE_GLSL}
  ${PANORAMA_GLSL}
  vec2 wave(vec2 uv) { return texture2D(tWaves, uv).rg * 2.0 - 1.0; }
  void main() {
    vec3 eye = vPos - cameraPosition;
    float dist = length(eye);
    vec3 dir = eye / dist;
    vec2 p = vPos.xz;
    float r = length(p);
    float t = uTime;
    // Swell, waves and ripples of the wind, all from one picture. Far away only their average is left.
    float gust = 0.55 + 0.9 * smoothstep(0.3, 0.75, sNoise(p * 0.05 + t * 0.03));
    vec2 slope = wave(p / 11.0 + vec2(0.021, 0.013) * t) * 0.55 + wave(p.yx / 4.3 + vec2(-0.034, 0.027) * t) * 0.42;
    float fine = exp(-dist * 0.045);
    slope += (wave(p / 1.7 + vec2(0.06, -0.05) * t) * 0.34 + wave(p.yx / 0.71 + vec2(0.09, 0.11) * t) * 0.16) * fine;
    slope *= WAVES * gust;
    #ifdef TRODDEN
      if (r < 17.5) for (int i = 0; i < RIPPLES; i++) {
        float age = (t - uRipples[i].z) / RIPPLE_LIFE;
        if (age < 0.0 || age > 1.0) continue;
        vec2 away = p - uRipples[i].xy;
        float d = length(away);
        float big = uRipples[i].w;
        float front = 0.14 + (1.2 + 1.5 * big) * (1.0 - (1.0 - age) * (1.0 - age));
        float behind = (front - d) / (0.10 + 0.10 * age);
        if (behind < -1.5 || behind > 7.0) continue;
        slope += away / max(d, 0.05) * sin(behind * 2.6) * exp(-abs(behind) * 0.42) * (1.0 - age) * big * 0.42;
      }
    #endif
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    // Waves that lean away are hidden behind those that lean towards the eye
    n = normalize(n - dir * max(0.0, dot(n, dir) + 0.02));
    float facing = max(-dot(n, dir), 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
    float far = smoothstep(18.0, 120.0, dist);
    fresnel *= mix(1.0, 0.72, far * WAVES);
    vec3 up = reflect(dir, n);
    up.y = abs(up.y) + 0.015 + 0.10 * far * WAVES;
    // Close by, every little wave shows another piece of the shore: only its colour is left, no edges
    float near = exp(-dist * 0.03);
    vec3 mirror = mix(min(panorama(up), vec3(6.0)), panoramaSoft(up, 3.2 * near), mix(0.65, 1.0, smoothstep(0.1, 0.45, near)));
    REFLECT
    // Light that goes down, is lost with depth, and comes back from the bed or the water itself
    float hem = texture2D(tHems, p / HEM_SPAN + 0.5).r;
    float shore = 1e3;
    if (r > 25.0) {
      SHORE
      hem = min(hem, shore);
    }
    float depth = 10.0;
    DEPTH
    vec3 light = uSunLight * uSunDir.y * 0.32 + uSkyLight * 0.55;
    vec2 seen = p + slope * 1.4;
    float grain = sNoise(seen * 1.3) * 0.6 + sNoise(seen * 5.0) * 0.4;
    // Bright net the waves cast on the bed: two sheets sliding over each other
    float caustic = min(texture2D(tWaves, seen / 3.3 + vec2(0.017, -0.011) * t).b, texture2D(tWaves, seen.yx / 2.7 + vec2(-0.013, 0.019) * t).b) * 5.0;
    float path = depth / max(-dir.y * 0.75 + 0.25, 0.25);
    vec3 pass = exp(-path / CLEAR * vec3(2.6, 0.72, 0.62));
    vec3 body = mix(uDeep, uBed * (0.55 + 0.75 * grain) * mix(1.0, 0.45 + 0.85 * caustic, exp(-dist * 0.035) * smoothstep(0.0, 0.4, depth)), pass) * light;
    vec3 col = mix(body, mirror, fresnel);
    // Sun or moon on the waves: many small mirrors, close together only along its path
    float rough = mix(0.0035, 0.03, smoothstep(4.0, 90.0, dist)) * (0.6 + WAVES);
    float nh = max(dot(n, normalize(uSunDir - dir)), 0.0);
    float spread = nh * nh * (rough - 1.0) + 1.0;
    col += uSunLight * min(rough / (3.14159 * spread * spread), 60.0) * fresnel * 0.12 * (1.0 - 0.6 * far);
    // Foam where it laps against something
    float lace = sNoise(p * 7.0 + t * 0.35) * 0.55 + sNoise(p * 19.0 - t * 0.5) * 0.45;
    float lap = 0.10 + 0.10 * sin(t * 0.9 + sNoise(p * 0.6) * 6.0) + 0.16 * WAVES;
    float foam = hem > 1.0 ? 0.0 : smoothstep(lap + 0.22, lap * 0.2, hem + (sNoise(p * 2.1 + t * 0.1) - 0.5) * 0.3) * smoothstep(0.42, 0.66, lace + 0.18 * smoothstep(0.25, 0.0, hem));
    #ifdef TRODDEN
      if (r < 18.0) for (int i = 0; i < 4; i++) {
        float d = distance(p, uFeet[i].xy);
        foam = max(foam, uFeet[i].z * smoothstep(0.30, 0.14, d + (lace - 0.5) * 0.10) * smoothstep(0.44, 0.60, lace) * 0.7);
      }
    #endif
    foam = max(foam, smoothstep(0.66, 0.80, lace * 0.35 + gust * 0.42) * smoothstep(0.5, 1.0, WAVES) * 0.35 * smoothstep(20.0, 40.0, r));
    col = mix(col, vec3(0.62, 0.66, 0.66) * (uSunLight * uSunDir.y * 0.30 + uSkyLight * 0.6), foam * 0.75);
    // The last stretch before the horizon melts into the painting
    col = mix(col, panorama(vec3(dir.x, max(dir.y, -0.004), dir.z)), smoothstep(160.0, 420.0, dist) * 0.75);
    if (shore < 0.35) col = mix(col, panorama(dir), smoothstep(0.35, -0.25, shore));
    gl_FragColor = vec4(col * uDim, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Metres of water that the picture of the hems covers. */
const HEM_SPAN = 150;

/** How far it is from anywhere on the water to the nearest thing standing in it. */
function hemPicture(hems: THREE.Vector3[]): THREE.DataTexture {
  const size = 256;
  const data = new Float32Array(size * size);
  for (let i = 0; i < data.length; i++) {
    const x = (((i % size) + 0.5) / size - 0.5) * HEM_SPAN;
    const z = ((Math.floor(i / size) + 0.5) / size - 0.5) * HEM_SPAN;
    let near = 1e3;
    for (const h of hems) near = Math.min(near, Math.hypot(x - h.x, z - h.y) - h.z);
    data[i] = near;
  }
  const t = new THREE.DataTexture(Uint16Array.from(data, THREE.DataUtils.toHalfFloat), size, size, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

let waves: ReturnType<typeof loadPicture> | null = null;

/** Water out to the horizon, in the light of the stage. */
export function addWater(kit: StageKit, set: StageSet, y: number, inner: number, o: WaterOptions): THREE.Mesh {
  if (!waves) {
    waves = loadPicture(`${import.meta.env?.BASE_URL ?? '/'}assets/surfaces/waves_n.jpg`, false);
    waves.texture.wrapS = waves.texture.wrapT = THREE.RepeatWrapping;
    waves.texture.anisotropy = 2;
  }
  (set.loaded ??= []).push(waves.ready);
  const mat = kit.keep(new THREE.ShaderMaterial({
    vertexShader: DISC_VERT,
    fragmentShader: FRAG.replace('SHORE\n', `${o.shore ?? ''}\n`).replace('DEPTH\n', `${o.depth}\n`).replace('REFLECT\n', `${o.reflect ?? ''}\n`),
    defines: { HEM_SPAN: HEM_SPAN.toFixed(1), RIPPLES, RIPPLE_LIFE: RIPPLE_LIFE.toFixed(2), WAVES: o.waves.toFixed(3), CLEAR: o.clear.toFixed(2), ...(o.trodden ? { TRODDEN: 1 } : {}) },
    uniforms: {
      ...stageLight.uniforms, ...waterUniforms, tWaves: { value: waves.texture }, tHems: { value: kit.keep(hemPicture(o.hems)) },
      uDeep: { value: new THREE.Vector3(...o.deep) }, uBed: { value: new THREE.Vector3(...o.bed) },
    },
  }));
  const mesh = new THREE.Mesh(kit.keep(new THREE.RingGeometry(inner, 900, 72, 6).rotateX(-Math.PI / 2)), mat);
  mesh.position.y = y;
  mesh.renderOrder = 4; // After everything that stands in it
  set.group.add(mesh);
  return mesh;
}
