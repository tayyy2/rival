import * as THREE from 'three';
import { LIGHT_GLSL, NOISE_GLSL, stageLight } from '../rendering/stageLight';
import { PropHider } from '../rendering/seeThrough';
import { createRng } from './trees';
import { StageKit } from './stageKit';

/**
 * Hanging cloth that swings on the graphics card. Expects uv.y = 1 at the top edge and folds along the width.
 * `surface` sets `albedo` from `vClothUv`.
 */
export function clothMaterial(hider: PropHider, strength: number, surface: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.88 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stageLight.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vClothUv;')
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vClothUv = uv;
        float drop = 1.0 - uv.y;
        float phase = position.x * 0.31 + position.z * 0.47;
        vec3 outward = normalize(vec3(position.x, 0.0, position.z));
        float beat = uTime * 2.3 + phase + position.y * 1.65;
        float swing = (sin(beat) * 0.7 + sin(beat * 2.3 + uv.x * 4.0) * 0.3) * ${strength.toFixed(3)} * drop;
        float bend = (cos(beat) * 1.15 + cos(beat * 2.3 + uv.x * 4.0) * 1.1) * ${strength.toFixed(3)} * drop;
        // Soft folds that hang from the rod and grow towards the hem
        float fold = uv.x * 21.0 + sin(uv.y * 3.0 + phase) * 1.3;
        vec3 sideways = normalize(cross(normal, vec3(0.0, 1.0, 0.0)));
        vec3 objectNormal = normalize(normal - vec3(0.0, bend * dot(normal, outward), 0.0) + sideways * cos(fold) * 0.42 * (0.35 + drop));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + outward * swing + normal * sin(fold) * 0.022 * (0.35 + drop);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vClothUv;\n${LIGHT_GLSL}\n${NOISE_GLSL}
        float edge(float at, float x) { float w = max(fwidth(x), 1e-4); return smoothstep(at - w, at + w, x); }`)
      .replace('#include <color_fragment>', /* glsl */ `
        vec3 albedo = vec3(0.5);
        ${surface}
        float thread = sNoise(vClothUv * vec2(420.0, 1100.0)) * 0.6 + sNoise(vClothUv * vec2(60.0, 140.0)) * 0.4;
        // Sun-bleached above, dirty below, with a thin weave the light comes through
        albedo *= (0.80 + 0.34 * thread) * mix(0.62, 1.08, smoothstep(0.0, 0.35, vClothUv.y + (sNoise(vClothUv * vec2(6.0, 14.0)) - 0.5) * 0.25));
        diffuseColor.rgb = albedo;`)
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * uSunLight * uDim * 0.10 * max(0.0, -dot(normal, normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)));
        #include <opaque_fragment>`);
  };
  hider.patch(mat);
  mat.customProgramCacheKey = () => `cloth|${strength}|${surface}`;
  return mat;
}

export interface FlockOptions {
  count: number;
  seed: number;
  /** Distance of the flight circles from the terrace, and their height range. */
  near: number;
  far: number;
  low: number;
  high: number;
  size: number;
}

/** Gulls gliding in wide circles, a few wing beats at a time. One draw call. */
export function createFlock(kit: StageKit, o: FlockOptions): THREE.Mesh {
  const geo = new THREE.InstancedBufferGeometry();
  // Nose points along +x. The third number per corner is how far out on the wing it sits (sign = side)
  const corner: Record<string, [number, number, number, number]> = {
    nose: [0.62, 0.02, 0, 0], back: [-0.42, 0.03, 0, 0], tailL: [-0.72, 0.02, -0.13, 0], tailR: [-0.72, 0.02, 0.13, 0], belly: [0.05, -0.12, 0, 0],
    inFL: [0.24, 0.05, -0.08, 0], inBL: [-0.2, 0.05, -0.08, 0], midFL: [0.3, 0.05, -0.62, -0.5], midBL: [-0.1, 0.05, -0.62, -0.5], tipL: [-0.12, 0.05, -1.34, -1],
    inFR: [0.24, 0.05, 0.08, 0], inBR: [-0.2, 0.05, 0.08, 0], midFR: [0.3, 0.05, 0.62, 0.5], midBR: [-0.1, 0.05, 0.62, 0.5], tipR: [-0.12, 0.05, 1.34, 1],
  };
  const faces = [
    'nose', 'inFL', 'belly', 'nose', 'belly', 'inFR', 'inFL', 'back', 'belly', 'inFR', 'belly', 'back', 'nose', 'inFR', 'inFL', 'inFL', 'inFR', 'back', 'back', 'tailR', 'tailL',
    'inFL', 'midFL', 'inBL', 'midFL', 'midBL', 'inBL', 'midFL', 'tipL', 'midBL', 'inFR', 'inBR', 'midFR', 'midFR', 'inBR', 'midBR', 'midFR', 'midBR', 'tipR',
  ];
  geo.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap((f) => corner[f].slice(0, 3)), 3));
  geo.setAttribute('aWing', new THREE.Float32BufferAttribute(faces.map((f) => corner[f][3]), 1));
  const rnd = createRng(o.seed);
  const orbit: number[] = [];
  const flight: number[] = [];
  const groups = Math.max(1, Math.round(o.count / 6));
  const lead = Array.from({ length: groups }, () => {
    const r = o.near + rnd() * (o.far - o.near);
    return { r, y: o.low + rnd() * (o.high - o.low), a: rnd() * 6.283, v: ((rnd() > 0.5 ? 1 : -1) * (2.6 + rnd() * 1.6)) / r, x: (rnd() - 0.5) * 16, z: (rnd() - 0.5) * 16 };
  });
  for (let i = 0; i < o.count; i++) {
    const g = lead[i % groups];
    const row = Math.floor(i / groups);
    orbit.push(g.x, g.y + (rnd() - 0.5) * 2.2, g.z, g.r + (row % 2 ? 1 : -1) * Math.ceil(row / 2) * 2.1 + rnd());
    flight.push(g.a - Math.sign(g.v) * Math.ceil(row / 2) * (2.4 / g.r) - rnd() * 0.02, g.v, o.size * (0.85 + rnd() * 0.35), 5 + rnd() * 1.6);
  }
  geo.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(new Float32Array(orbit), 4));
  geo.setAttribute('aFlight', new THREE.InstancedBufferAttribute(new Float32Array(flight), 4));
  geo.instanceCount = o.count;
  const mat = new THREE.ShaderMaterial({
    uniforms: stageLight.uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aWing;
      attribute vec4 aOrbit;
      attribute vec4 aFlight; // angle, angular speed, size, beat
      uniform float uTime;
      varying float vWing;
      varying vec3 vPos;
      void main() {
        float t = uTime;
        float a = aFlight.x + t * aFlight.y;
        vec2 out2 = vec2(cos(a), sin(a));
        vec2 ahead = vec2(-out2.y, out2.x) * sign(aFlight.y);
        // Glide, then a burst of beats
        float beat = smoothstep(-0.1, 0.5, sin(t * 0.55 + aFlight.x * 7.0));
        float w = abs(aWing);
        float lift = w * w * 0.16 + sin(t * aFlight.w + aFlight.x * 9.0 - w * 0.9) * w * 0.62 * beat;
        vec3 p = position;
        p.y += lift;
        p.z *= 1.0 - 0.16 * abs(lift);
        // Lean into the turn
        float lean = 0.32;
        p.yz = mat2(cos(lean), sin(lean), -sin(lean), cos(lean)) * p.yz;
        p *= aFlight.z;
        vec3 c = vec3(aOrbit.x + out2.x * aOrbit.w, aOrbit.y + sin(t * 0.3 + aFlight.x * 5.0) * 0.9, aOrbit.z + out2.y * aOrbit.w);
        vPos = c + vec3(ahead.x * p.x + out2.x * p.z, p.y, ahead.y * p.x + out2.y * p.z);
        vWing = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vWing;
      varying vec3 vPos;
      ${LIGHT_GLSL}
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 eye = vPos - cameraPosition;
        if (dot(n, eye) > 0.0) n = -n;
        vec3 albedo = mix(vec3(0.62, 0.62, 0.60), vec3(0.09, 0.09, 0.10), smoothstep(0.80, 0.92, vWing));
        vec3 col = albedo * (uSunLight * max(dot(n, uSunDir), 0.0) * 0.32 + uSkyLight * (0.55 + 0.35 * n.y));
        gl_FragColor = vec4(col * uDim, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  kit.keep(geo);
  kit.keep(mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** Bright core with a soft halo, for lamps and crystals. */
export function addHalo(kit: StageKit, parent: THREE.Object3D, x: number, y: number, z: number, size: number, color: number, opacity: number): THREE.Sprite {
  const mat = kit.keep(new THREE.SpriteMaterial({ map: kit.glow, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  const s = new THREE.Sprite(mat);
  s.position.set(x, y, z);
  s.scale.set(size, size, 1);
  parent.add(s);
  return s;
}
