import * as THREE from 'three';
import { StageId } from '../types';

/** What makes one stage's props look painted by the same hand as its sky. All colours are what the player sees. */
export interface PaintLook {
  /** Direction towards the key light. */
  sun: THREE.Vector3;
  lit: number;
  shade: number;
  /** Light wrapped round the edges that face the glow in the sky. */
  rim: number;
  stone: number;
  stoneAlt: number;
  joint: number;
  /** Warm pool round the stone lanterns, 0..1. */
  lantern: number;
  /** Petals or leaves lying on the terrace: colour and how much of it they cover, 0..1. */
  litter: number;
  litterAmount: number;
  /** Colour far things fade into, and the distance at which they are half gone. */
  air: number;
  airDistance: number;
}

const c = (hex = 0xffffff) => ({ value: new THREE.Color(hex) });

/** Shared by the sky, floor, props and trees, so a stage change or an ultimate's darkness reaches all of them at once. */
export const paint = {
  /** The stage whose sky is up. Scenery follows it. */
  stage: null as StageId | null,
  /** Provided by the arena: builds a stage's scenery before it is shown, so its shaders can be compiled in time. */
  prepareStage: null as ((stage: StageId) => THREE.Object3D) | null,
  /** Provided by the arena: frees the pictures of a stage that has not been used lately. */
  releaseStage: null as ((stage: StageId) => void) | null,
  uniforms: {
    uPaintExposure: { value: 1 },
    uPaintDim: { value: 1 },
    uPaintTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uLitTint: c(),
    uShadeTint: c(),
    uRimTint: c(),
    uStone: c(),
    uStoneAlt: c(),
    uJoint: c(),
    uLantern: { value: 0 },
    uLitterTint: c(),
    uLitter: { value: 0 },
    uAir: c(),
    uAirDistance: { value: 100 },
    tPanorama: { value: null as THREE.Texture | null },
  },
};

export function applyPaintLook(stage: StageId, look: PaintLook, exposure: number): void {
  const u = paint.uniforms;
  paint.stage = stage;
  u.uPaintExposure.value = exposure;
  u.uSunDir.value.copy(look.sun).normalize();
  u.uLitTint.value.setHex(look.lit);
  u.uShadeTint.value.setHex(look.shade);
  u.uRimTint.value.setHex(look.rim);
  u.uStone.value.setHex(look.stone);
  u.uStoneAlt.value.setHex(look.stoneAlt);
  u.uJoint.value.setHex(look.joint);
  u.uLantern.value = look.lantern;
  u.uLitterTint.value.setHex(look.litter);
  u.uLitter.value = look.litterAmount;
  u.uAir.value.setHex(look.air);
  u.uAirDistance.value = look.airDistance;
}

const glslMat3 = (m: THREE.Matrix3) => `mat3(${m.elements.map((v) => v.toFixed(7)).join(', ')})`;
const inverse = (...columns: number[]) => glslMat3(new THREE.Matrix3().fromArray(columns).invert());

/**
 * `paintToHdr` undoes the ACES curve of the final grade, so a painted colour arrives on screen as it was
 * mixed while the fighters keep their filmic response.
 */
export const PAINT_GLSL = /* glsl */ `
  uniform float uPaintExposure;
  uniform float uPaintDim;
  uniform float uPaintTime;
  uniform vec3 uSunDir;
  uniform vec3 uLitTint;
  uniform vec3 uShadeTint;
  uniform vec3 uRimTint;
  uniform vec3 uStone;
  uniform vec3 uStoneAlt;
  uniform vec3 uJoint;
  uniform float uLantern;
  uniform vec3 uLitterTint;
  uniform float uLitter;
  uniform vec3 uAir;
  uniform float uAirDistance;

  vec3 paintToHdr(vec3 shown) {
    vec3 f = clamp(${inverse(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602)} * shown, 0.0, 0.95);
    vec3 a = 1.0 - 0.983729 * f;
    vec3 b = 0.0245786 - 0.432951 * f;
    vec3 v = (sqrt(b * b + 4.0 * a * (0.000090537 + 0.238081 * f)) - b) / (2.0 * a);
    vec3 hdr = ${inverse(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777)} * v;
    return max(hdr * 0.6 / uPaintExposure, 0.0) * uPaintDim;
  }

  float pHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float pNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(pHash(i), pHash(i + vec2(1, 0)), f.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), f.x), f.y);
  }
  /** Step with an antialiased edge, like the border of a brush stroke. */
  float pStep(float edge, float x, float soft) {
    float w = max(fwidth(x), soft);
    return smoothstep(edge - w, edge + w, x);
  }
  vec3 pAir(vec3 col, float dist) { return mix(col, uAir, 1.0 - exp2(-dist / uAirDistance)); }
  /** Light pools round the four stone lanterns, which repeat every quarter turn. */
  float pLanternPool(vec2 p) {
    vec2 q = vec2(p.x * 0.38268 + p.y * 0.92388, -p.x * 0.92388 + p.y * 0.38268);
    q = abs(q);
    if (q.x < q.y) q = q.yx;
    float d = distance(q, vec2(15.35, 0.0));
    return exp(-d * d * 0.055) * uLantern;
  }
`;

export interface PaintedOptions extends THREE.MeshLambertMaterialParameters {
  /** GLSL that may change `diffuseColor.rgb`; `vPaintPos` is the world position and `paintDist` the view distance. */
  surface?: string;
  /** Brush blotches, 0..1. */
  mottle?: number;
  rim?: number;
  /** Fade into the air colour with distance; for scenery outside the terrace. */
  air?: boolean;
}

/** Two flat tones with a crisp border, a soft coloured rim, and real shadows: cel shading that ignores light levels. */
export function paintedMaterial(options: PaintedOptions): THREE.MeshLambertMaterial {
  const { surface = '', mottle = 0.12, rim = 0.35, air = false, ...params } = options;
  const mat = new THREE.MeshLambertMaterial({ fog: false, ...params });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, paint.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          vPaintPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vPaintPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vPaintPos;\n${PAINT_GLSL}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float paintDist = length(vViewPosition);
        float paintGlow = 0.0;
        ${mottle > 0 ? `float blot = pNoise(vec2(vPaintPos.x + vPaintPos.z, vPaintPos.y * 0.6 + vPaintPos.z * 0.35) * 1.6) * 0.6 + pNoise(vec2(vPaintPos.x - vPaintPos.z, vPaintPos.y) * 4.3) * 0.4;
        diffuseColor.rgb *= 1.0 + ${mottle.toFixed(3)} * (smoothstep(0.42, 0.5, blot) + smoothstep(0.58, 0.64, blot) - 1.0);` : ''}`
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${surface}`)
      .replace('#include <lights_lambert_fragment>', '')
      .replace(
        '#include <lights_fragment_begin>',
        `float paintLit = 1.0;
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          if (receiveShadow) {
            DirectionalLightShadow s = directionalLightShadows[0];
            paintLit = getShadow(directionalShadowMap[0], s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, vDirectionalShadowCoord[0]);
            // No hard line where the shadow map ends
            vec2 rim = abs(vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w - 0.5) * 2.0;
            paintLit = mix(paintLit, 1.0, smoothstep(0.94, 0.995, max(rim.x, rim.y)));
          }
        #endif
        vec3 paintSun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        float paintFacing = dot(normal, paintSun);
        paintLit *= pStep(0.12, paintFacing, 0.035);
        float paintHalf = pStep(-0.35, paintFacing, 0.05);
        float paintEdge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);`
      )
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', '')
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `vec3 shown = diffuseColor.rgb * mix(uShadeTint * mix(0.84, 1.0, paintHalf), uLitTint, paintLit);
        shown += uRimTint * paintEdge * ${rim.toFixed(3)} * (0.35 + 0.65 * paintLit);
        shown = mix(shown, vec3(0.78, 0.40, 0.17) * (0.35 + 1.3 * dot(diffuseColor.rgb, vec3(0.33))), min(paintGlow, 1.0) * 0.75);
        ${air ? 'shown = pAir(shown, paintDist);' : ''}
        vec3 outgoingLight = paintToHdr(min(shown, vec3(0.8))) + totalEmissiveRadiance;`
      );
  };
  // Materials made here share one callback, so the shader cache has to be told what differs
  const key = `paint|${surface}|${mottle}|${rim}|${air}`;
  mat.customProgramCacheKey = () => key + (mat.userData.programKey ?? '');
  return mat;
}
