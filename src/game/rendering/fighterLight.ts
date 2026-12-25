import * as THREE from 'three';
import { paint } from './stagePaint';

export type Surface = 'skin' | 'cloth' | 'hair' | 'metal';

/** How much light each surface gathers at its edges, and how much spreads through or across it. */
const LOOKS: Record<Surface, { rim: number; sheen: number; fill: number; scatter: number }> = {
  skin: { rim: 0.5, sheen: 0.1, fill: 0.12, scatter: 0.5 },
  cloth: { rim: 0.85, sheen: 0.8, fill: 0.4, scatter: 0 },
  hair: { rim: 0.6, sheen: 0.6, fill: 0.2, scatter: 0 },
  metal: { rim: 0.95, sheen: 0, fill: 0.2, scatter: 0 },
};

/**
 * Adds what a plain physical material lacks on a fighter: a rim of sky light that lifts the figure off the background,
 * the soft bloom of cloth seen at an angle, colour in the shaded side, and blood under the skin where light turns to shade.
 */
export function lightFighter(material: THREE.MeshStandardMaterial, surface: Surface): void {
  const { rim, sheen, fill, scatter } = LOOKS[surface];
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const { uSunDir, uRimTint, uShadeTint, uPaintDim } = paint.uniforms;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { uSunDir, uRimTint, uShadeTint, uPaintDim });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uRimTint;
        uniform vec3 uShadeTint;
        uniform float uPaintDim;`)
      .replace('#include <opaque_fragment>', /* glsl */ `{
        vec3 toEye = normalize(vViewPosition);
        vec3 sun = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        float turn = 1.0 - clamp(dot(normal, toEye), 0.0, 1.0);
        float facing = dot(normal, sun);
        float above = smoothstep(-0.5, 0.7, dot(normal, viewMatrix[1].xyz));
        float shaded = 1.0 - smoothstep(-0.1, 0.5, facing);
        vec3 extra = uRimTint * smoothstep(0.5, 0.95, turn) * (0.25 + 0.75 * above) * ${rim.toFixed(3)} * (0.45 + diffuseColor.rgb);
        extra += diffuseColor.rgb * uRimTint * turn * turn * ${sheen.toFixed(3)} * (1.0 - metalnessFactor);
        extra += (diffuseColor.rgb + 0.03) * uShadeTint * shaded * ${fill.toFixed(3)};
        extra += diffuseColor.rgb * vec3(0.95, 0.2, 0.09) * smoothstep(-0.45, 0.1, facing) * (1.0 - smoothstep(0.1, 0.6, facing)) * ${scatter.toFixed(3)};
        // What is bright already gains little, so white armour keeps its shape
        float bright = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)) / max(uPaintDim, 0.05);
        outgoingLight += extra * uPaintDim / (1.0 + 3.5 * bright * bright + 1.5 * bright);
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${key}|${surface}`;
}
