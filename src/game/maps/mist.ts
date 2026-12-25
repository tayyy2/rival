import * as THREE from 'three';
import { LIGHT_GLSL, NOISE_GLSL, PANORAMA_GLSL, stageLight } from '../rendering/stageLight';
import { addMesh, DISC_VERT, StageKit, StageSet } from './stageKit';

/** Bank of mist or cloud lying round the terrace: thin at its foot, dense far out, drifting slowly. */
const FRAG = /* glsl */ `
  varying vec3 vPos;
  uniform vec4 uBank; // where it begins, where it ends, density, height
  ${LIGHT_GLSL}
  ${NOISE_GLSL}
  ${PANORAMA_GLSL}
  void main() {
    vec3 eye = vPos - cameraPosition;
    float dist = length(eye);
    float r = length(vPos.xz);
    vec2 p = vPos.xz * 0.055 + uBank.w;
    p += (vec2(sNoise(p * 0.9), sNoise(p.yx * 0.9 + 7.0)) - 0.5) * 1.4;
    vec2 drift = vec2(uTime * 0.010, uTime * 0.004);
    float n = sFbm(p + drift) * 0.65 + sFbm(p * 2.7 - drift * 1.7) * 0.35;
    float lit = n - sFbm(p + drift + uSunDir.xz * 0.25) * 0.65 - 0.17;
    vec3 sky = panoramaSoft(vec3(eye.x, dist * LOW, eye.z), 0.0);
    vec3 col = sky * (0.62 + 0.55 * n) + uSunLight * (0.020 + 0.10 * max(lit, 0.0));
    // Far out it is the mist of the painting
    col = mix(col, panorama(eye), smoothstep(26.0, 80.0, r));
    float a = smoothstep(uBank.x, uBank.x + 7.0, r + (n - 0.5) * 6.0) * smoothstep(0.18, 0.55, n + smoothstep(20.0, 60.0, r) * 0.5);
    a *= 1.0 - smoothstep(uBank.y * 0.55, uBank.y, r);
    gl_FragColor = vec4(col * uDim, a * uBank.z);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** `low`: how far up or down the painting is asked for the colour of the mist. */
export function addMist(kit: StageKit, set: StageSet, y: number, inner: number, outer: number, density: number, low = 0.06): void {
  const mat = kit.keep(new THREE.ShaderMaterial({
    vertexShader: DISC_VERT,
    fragmentShader: FRAG,
    defines: { LOW: low.toFixed(3) },
    uniforms: { ...stageLight.uniforms, uBank: { value: new THREE.Vector4(inner, outer, density, y) } },
    transparent: true,
    depthWrite: false,
  }));
  addMesh(kit, set.group, new THREE.RingGeometry(inner, outer, 64, 3).rotateX(-Math.PI / 2).translate(0, y, 0), mat);
}
