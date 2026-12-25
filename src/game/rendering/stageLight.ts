import * as THREE from 'three';
import { StageId } from '../types';

/** Random greys: one look into this picture does the work of four hashes. */
function noisePicture(size: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(size * size).map((_, i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1) * 128 + 128), size, size, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** State and shader values that the sky, ground, water, plants and fighters of the current stage share. */
export const stageLight = {
  /** The stage whose sky is up. Scenery follows it. */
  stage: null as StageId | null,
  /** Provided by the arena: builds a stage's scenery before it is shown, so its shaders can be compiled in time. */
  prepareStage: null as ((stage: StageId) => { objects: THREE.Object3D; loaded: Promise<unknown> }) | null,
  uniforms: {
    /** 1 = normal light; an ultimate may darken the stage. */
    uDim: { value: 1 },
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    /** Light of the sun or moon and of the whole sky on a surface facing it. */
    uSunLight: { value: new THREE.Color(1, 1, 1) },
    uSkyLight: { value: new THREE.Color(1, 1, 1) },
    /** How damp the ground is, 0..1. */
    uWet: { value: 0 },
    /** Petals or leaves on the ground: colour, and how much of it they cover, 0..1. */
    uLitterTint: { value: new THREE.Color(1, 1, 1) },
    uLitter: { value: 0 },
    tNoise: { value: noisePicture(256) },
    /** The painted surroundings, the clouds that drift over them, and a small blurred copy for rough reflections. */
    tPanorama: { value: null as THREE.Texture | null },
    tCloudsFar: { value: null as THREE.Texture | null },
    tCloudsNear: { value: null as THREE.Texture | null },
    /** How far the clouds have gone round, in turns: far ones, high ones, and those at one's feet. */
    uDrift: { value: new THREE.Vector3() },
    /** 1 = the small bright spots high in the sky are stars. */
    uTwinkle: { value: 0 },
    /** 1 = what is painted below the horizon is grass. */
    uMeadow: { value: 0 },
    tPanoramaSoft: { value: null as THREE.Texture | null },
  },
};

export const LIGHT_GLSL = /* glsl */ `
  uniform float uDim;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunLight;
  uniform vec3 uSkyLight;
  uniform float uWet;
  uniform vec3 uLitterTint;
  uniform float uLitter;
`;

export const NOISE_GLSL = /* glsl */ `
  uniform sampler2D tNoise;
  float sHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float sNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    return texture2D(tNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 256.0).r;
  }
  /** Three octaves, about 0..1. */
  float sFbm(vec2 p) { return sNoise(p) * 0.55 + sNoise(p * 2.13 + 7.1) * 0.29 + sNoise(p * 4.31 + 3.7) * 0.16; }
`;

/**
 * Zones of a painted panorama from its bottom to its top: height in degrees where each ends, and its rows of picture.
 * Below them, the bands of height that the two pictures of clouds cover. Keep in step with tools/stage/paint/bake.cjs.
 */
const ZONES = { low: -16, middle: 38, high: 90, rows: [1229, 300] };
const V1 = ZONES.rows[0] / (ZONES.rows[0] + ZONES.rows[1]);
const FAR_BAND = [-3, 33];
const NEAR_BAND = [-16, 54];
const n = (v: number) => v.toFixed(6);
const band = ([from, to]: number[]) => `(h - ${n(from)}) * ${n(1 / (to - from))}`;

/** Looks up the surroundings in a direction. The pictures hold light squeezed into 0..1, so the sun stays brighter than a cloud. */
export const PANORAMA_GLSL = /* glsl */ `
  uniform sampler2D tPanorama;
  uniform sampler2D tPanoramaSoft;
  uniform sampler2D tCloudsFar;
  uniform sampler2D tCloudsNear;
  uniform vec3 uDrift;
  uniform float uTwinkle;
  uniform float uMeadow;
  vec3 unsqueeze(vec3 c) { return c / (1.004 - c); }
  vec3 panorama(vec3 dir) {
    vec3 d = normalize(dir);
    float h = degrees(asin(clamp(d.y, -1.0, 1.0)));
    float turn = atan(d.x, -d.z) / 6.2831853;
    float v = h < ${n(ZONES.middle)} ? (h - ${n(ZONES.low)}) * ${n(V1 / (ZONES.middle - ZONES.low))} : ${n(V1)} + (h - ${n(ZONES.middle)}) * ${n((1 - V1) / (ZONES.high - ZONES.middle))};
    vec4 base = texture2D(tPanorama, vec2(turn, clamp(v, 0.0005, 0.9995)));
    vec3 c = unsqueeze(base.rgb);
    float open = clamp(base.a * 2.0 - 1.0, 0.0, 1.0); // 0 = land, which hides the clouds behind it
    if (uMeadow > 0.0 && h < -0.6) {
      // Wind runs over the grass
      vec2 p = d.xz * (3.2 / -d.y);
      float gust = sin(p.x * 0.42 + p.y * 0.27 - uTime * 1.25 + 1.7 * sin(p.y * 0.21 - p.x * 0.13 + uTime * 0.23));
      c *= 1.0 + 0.22 * smoothstep(0.35, 1.0, gust) * smoothstep(-0.6, -3.0, h);
    }
    if (open < 0.004) return c;
    if (uTwinkle > 0.0) {
      float star = smoothstep(0.10, 0.45, c.g) * smoothstep(22.0, 26.0, h);
      c *= 1.0 + star * 0.75 * sin(uTime * 1.9 + dot(floor(d * 46.0), vec3(3.1, 5.7, 9.3)));
    }
    // The outlines breathe a little, as in a drawing that is made anew for every picture. Whole waves round the horizon, so there is no seam.
    float a = turn * 6.2831853;
    vec2 sway = vec2(sin(a * 31.0 + h * 0.5 + uTime * 0.42) + 0.6 * sin(a * 53.0 - h * 0.9 - uTime * 0.57), sin(a * 37.0 - h * 0.4 - uTime * 0.36) + 0.6 * sin(a * 61.0 + h * 0.8 + uTime * 0.5));
    turn += sway.x * 0.00030;
    h += sway.y * 0.085;
    // High wisps pass behind the great clouds, the sea of clouds at one's feet lies in front of them
    float far = ${band(FAR_BAND)};
    float near = ${band(NEAR_BAND)};
    vec4 nearCloud = near < 1.0 ? texture2D(tCloudsNear, vec2(turn - (h < 6.0 ? uDrift.z : uDrift.y), max(near, 0.002))) : vec4(0.0);
    vec4 farCloud = far > 0.0 && far < 1.0 ? texture2D(tCloudsFar, vec2(turn - uDrift.x, far)) : vec4(0.0);
    vec2 cover = clamp(vec2(farCloud.a, nearCloud.a) * 1.1112 - 0.1112, 0.0, 1.0) * open;
    if (h > 6.0) c = mix(c, unsqueeze(nearCloud.rgb), cover.y);
    c = mix(c, unsqueeze(farCloud.rgb), cover.x);
    if (h <= 6.0) c = mix(c, unsqueeze(nearCloud.rgb), cover.y);
    return c;
  }
  /** blur 0 is the soft picture itself; each step more doubles the blur. */
  vec3 panoramaSoft(vec3 dir, float blur) {
    vec3 d = normalize(dir);
    return textureLod(tPanoramaSoft, vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5), blur).rgb;
  }
`;
