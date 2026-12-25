import * as THREE from 'three';
import { paint, PAINT_GLSL } from '../rendering/stagePaint';
import { createRng } from './foliage';
import { StageKit } from './stageKit';

/** Makes hanging cloth of a painted material swing on the graphics card. Expects uv.y = 1 at the top edge and cloth hanging along local z. */
export function windblown(mat: THREE.MeshLambertMaterial, strength: number): THREE.MeshLambertMaterial {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uPaintTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float drop = 1.0 - uv.y;
        float phase = position.x * 0.31 + position.z * 0.47;
        transformed += normalize(vec3(position.x, 0.0, position.z)) * sin(uPaintTime * 3.4 + phase + position.y * 1.65) * ${strength.toFixed(3)} * drop;`
      );
  };
  mat.customProgramCacheKey = ((key) => () => key.call(mat) + '|wind')(mat.customProgramCacheKey);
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
  white: number;
  shade: number;
  tips: number;
}

/** White birds gliding in wide circles, a few wing beats at a time. One draw call. */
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
    uniforms: { ...paint.uniforms, uWhite: { value: new THREE.Color(o.white) }, uShade: { value: new THREE.Color(o.shade) }, uTips: { value: new THREE.Color(o.tips) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float aWing;
      attribute vec4 aOrbit;
      attribute vec4 aFlight; // angle, angular speed, size, beat
      uniform float uPaintTime;
      varying float vWing;
      varying vec3 vPos;
      void main() {
        float t = uPaintTime;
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
      uniform vec3 uWhite;
      uniform vec3 uShade;
      uniform vec3 uTips;
      ${PAINT_GLSL}
      void main() {
        vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
        vec3 eye = vPos - cameraPosition;
        if (dot(n, eye) > 0.0) n = -n;
        vec3 col = mix(uShade, uWhite, pStep(0.1, dot(n, uSunDir), 0.05));
        col = mix(col, uTips, pStep(0.86, vWing, 0.03));
        gl_FragColor = vec4(paintToHdr(min(pAir(col, length(eye)), vec3(0.84))), 1.0);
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
