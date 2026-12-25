import * as THREE from 'three';
import { loadPicture } from '../rendering/scans';
import { PropHider } from '../rendering/seeThrough';
import { LIGHT_GLSL, stageLight } from '../rendering/stageLight';
import { at, StageKit, StageSet } from './stageKit';

export type Rng = () => number;

export function createRng(seed: number): Rng {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TreeSpot {
  /** Compass angle and distance from the middle of the terrace. */
  angle: number;
  distance: number;
  /** Height of the ground it stands on, and of the picture. */
  y: number;
  height: number;
}

/**
 * Pictures of trees in one file, `COLS` x `ROWS`. Each column shows a tree with the sun a step farther round:
 * straight behind it, behind and beside, beside and in front, and behind the viewer. Each row is another tree.
 * Rendered by tools/stage/bake/trees.ts from scanned models, then turned into paint by tools/stage/paint/trees.cjs.
 */
const COLS = 4;
const ROWS = 2;

const VERT = /* glsl */ `
  attribute vec4 aPlace; // foot x, y, z and height
  attribute vec4 aLook; // column, row, mirrored, sway phase
  uniform vec4 uProps[PROP_COUNT];
  uniform float uTime;
  varying vec2 vUv;
  varying float vHidden;
  varying float vDist;
  void main() {
    vHidden = 0.0;
    for (int i = 0; i < PROP_COUNT; i++) if (distance(aPlace.xz, uProps[i].xy) < 0.2) vHidden = max(vHidden, uProps[i].w);
    vec2 toEye = cameraPosition.xz - aPlace.xz;
    float away = length(toEye);
    // A crown the camera has moved into would fill the screen
    vHidden = max(vHidden, 1.0 - smoothstep(6.0, 10.0, away));
    vec2 side = vec2(toEye.y, -toEye.x) / max(away, 0.01);
    float up = position.y;
    float sway = (sin(uTime * 0.7 + aLook.w) * 0.6 + sin(uTime * 1.7 + aLook.w * 2.3 + position.x * 3.0) * 0.25) * up * up * 0.022;
    vec3 p = aPlace.xyz + vec3(side.x, 0.0, side.y) * (position.x + sway) * aPlace.w + vec3(0.0, (up - 0.03) * aPlace.w, 0.0);
    vUv = vec2((aLook.x + 0.5 + position.x * aLook.z) / COLS, (aLook.y + up) / ROWS);
    vDist = distance(p, cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D tTrees;
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec2 vUv;
  varying float vHidden;
  varying float vDist;
  ${LIGHT_GLSL}
  void main() {
    if (vHidden > 0.0 && vHidden > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.98 + 0.01) discard;
    vec4 tree = texture2D(tTrees, vUv);
    float a = clamp((tree.a - 0.42) / max(fwidth(tree.a), 1e-3) + 0.5, 0.0, 1.0);
    if (a < 0.1) discard;
    vec3 col = tree.rgb / (1.004 - tree.rgb) * uDim;
    col = mix(fogColor, col, exp(-pow(fogDensity * vDist, 2.0)));
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Stands trees round the terrace, turned so that their light side faces the sun. One draw call. */
export function addTrees(kit: StageKit, set: StageSet, file: string, sunAngle: number, spots: TreeSpot[], seed: number): THREE.Mesh {
  const { texture, ready } = loadPicture(`${import.meta.env?.BASE_URL ?? '/'}assets/env/${file}`, true);
  texture.anisotropy = 4;
  kit.keep(texture);
  (set.loaded ??= []).push(ready);
  const rnd = createRng(seed);
  const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const geo = kit.keep(new THREE.InstancedBufferGeometry());
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const place: number[] = [];
  const look: number[] = [];
  // The nearest first, so the ones behind them are hidden before they are drawn
  for (const t of [...spots].sort((a, b) => a.distance - b.distance)) {
    const [x, z] = at(t.angle, t.distance);
    const turn = THREE.MathUtils.euclideanModulo(sunAngle - t.angle + 180, 360) - 180;
    const column = Math.round((Math.abs(turn) / 180) * (COLS - 1));
    place.push(x, t.y, z, t.height);
    look.push(column, rnd() > 0.5 ? 1 : 0, turn < 0 ? -1 : 1, rnd() * 6.28);
    if (t.distance < 35) set.props.push(kit.hider.add(x, z, t.height * 0.42, 5));
  }
  geo.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(place), 4));
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
  geo.instanceCount = spots.length;
  const mat = kit.keep(new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines: { PROP_COUNT: (kit.hider as PropHider).uniforms.uProps.value.length, COLS: COLS.toFixed(1), ROWS: ROWS.toFixed(1) },
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...stageLight.uniforms, ...kit.hider.uniforms, tTrees: { value: texture } },
    side: THREE.DoubleSide,
    alphaToCoverage: true,
    fog: true,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  set.group.add(mesh);
  return mesh;
}
