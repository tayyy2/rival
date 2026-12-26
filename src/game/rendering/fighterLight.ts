import * as THREE from 'three';
import { stageLight } from './stageLight';

export type Surface = 'skin' | 'cloth' | 'hair' | 'metal';

/** The hottest burning fist: where it is in the world and how strong its light, 0 = none. */
export const fireLight = { value: new THREE.Vector4() };

/**
 * How each surface treats light: the least roughness it may have, light it gathers at its edges, fuzz seen at an angle,
 * and how much spreads under it.
 */
const LOOKS: Record<Surface, { rough: number; rim: number; fuzz: number; scatter: number; /** Awakened: how far the colour of the form takes over, and how much it shines by itself. */ dye: number; shine: number }> = {
  skin: { rough: 0.46, rim: 0.05, fuzz: 0.04, scatter: 0.16, dye: 0.12, shine: 0.02 },
  cloth: { rough: 0.72, rim: 0.05, fuzz: 0.12, scatter: 0, dye: 0.3, shine: 0.04 },
  hair: { rough: 0.5, rim: 0.07, fuzz: 0.05, scatter: 0, dye: 0.9, shine: 0.55 },
  metal: { rough: 0.3, rim: 0.03, fuzz: 0, scatter: 0, dye: 0.55, shine: 0.3 },
};

/**
 * Adds what a plain physical material lacks on a fighter: uneven gloss, the fuzz of cloth, blood under the skin where
 * light turns to shade, and highlights that keep their shape on bright metal.
 */
interface FormLight {
  /** Colour of the awakened form, and how strongly it shows. */
  uForm: { value: THREE.Vector4 };
  uFormHot: { value: THREE.Color };
}

const _c = new THREE.Color();

/** Lets the colour of an awakened form shine through a material that has been through `lightFighter`. */
export function lightForm(material: THREE.Material, power: number, color: number, hot: number): void {
  const form = material.userData.form as FormLight | undefined;
  if (!form) return;
  _c.setHex(color);
  form.uForm.value.set(_c.r, _c.g, _c.b, power);
  form.uFormHot.value.setHex(hot);
}

export function lightFighter(material: THREE.MeshStandardMaterial, surface: Surface): void {
  const { rough, rim, fuzz, scatter, dye, shine } = LOOKS[surface];
  const form: FormLight = { uForm: { value: new THREE.Vector4() }, uFormHot: { value: new THREE.Color() } };
  material.userData.form = form;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const { uSunDir, uSunLight, uSkyLight, uDim } = stageLight.uniforms;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    Object.assign(shader.uniforms, { uSunDir, uSunLight, uSkyLight, uDim, uFire: fireLight }, form);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uSunLight;
        uniform vec3 uSkyLight;
        uniform float uDim;
        uniform vec4 uFire;
        uniform vec4 uForm;
        uniform vec3 uFormHot;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = max(roughnessFactor, ${rough.toFixed(3)});`)
      .replace('#include <opaque_fragment>', /* glsl */ `{
        float turn = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float facing = dot(normal, normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz));
        float above = smoothstep(-0.4, 0.8, dot(normal, viewMatrix[1].xyz));
        vec3 extra = uSkyLight * pow(turn, 4.0) * above * ${rim.toFixed(3)};
        extra += diffuseColor.rgb * (uSkyLight + uSunLight * 0.3 * max(facing, 0.0)) * turn * turn * ${fuzz.toFixed(3)};
        extra += diffuseColor.rgb * uSunLight * vec3(0.60, 0.14, 0.06) * smoothstep(-0.4, 0.05, facing) * (1.0 - smoothstep(0.05, 0.55, facing)) * ${scatter.toFixed(3)};
        outgoingLight += extra * uDim;
        vec3 toFire = (viewMatrix * vec4(uFire.xyz, 1.0)).xyz + vViewPosition;
        float fireNear = uFire.w / (1.0 + 9.0 * dot(toFire, toFire));
        outgoingLight += (diffuseColor.rgb + 0.02) * vec3(1.9, 0.62, 0.13) * fireNear * clamp(dot(normal, normalize(toFire)) * 0.75 + 0.25, 0.0, 1.0);
        if (uForm.a > 0.0) {
          float tone = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
          vec3 dyed = mix(uForm.rgb * (tone * 2.4 + 0.03), uFormHot * tone * 1.6, smoothstep(0.25, 0.9, tone));
          outgoingLight = mix(outgoingLight, dyed, uForm.a * ${dye.toFixed(3)});
          outgoingLight += uForm.rgb * uForm.a * (pow(turn, 2.4) * 1.15 + ${shine.toFixed(3)});
        }
        // Highlights roll off instead of glowing
        float bright = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        float knee = 0.9;
        if (bright > knee) outgoingLight *= (knee + (bright - knee) / (1.0 + (bright - knee) * 0.45)) / bright;
      }
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${key}|${surface}`;
}
