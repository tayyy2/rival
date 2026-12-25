import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PropHider } from '../rendering/seeThrough';
import { paint, PAINT_GLSL } from '../rendering/stagePaint';

export type Species = 'blossom' | 'maple' | 'pine';

export interface TreeSpec {
  x: number;
  z: number;
  /** Height of the ground the tree stands on. */
  y: number;
  scale: number;
  species: Species;
  /** Which of the palette's colour ramps the leaves use. */
  ramp: number;
  /** Shares an island with this larger tree and disappears together with it. */
  partner?: TreeSpec;
}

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

const CELL = 512;

/** Four painted clumps: round blossoms, pointed leaves, pine needles and a grass tuft. Red holds the brush tone, alpha the shape. */
export function createLeafAtlas(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL * 2;
  const g = canvas.getContext('2d')!;
  const rnd = createRng(77);
  const tone = (v: number) => {
    const k = Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
    return `rgb(${k},${k},${k})`;
  };
  const clump = (cx: number, cy: number, count: number, reach: number, dab: (size: number) => void) => {
    for (let i = 0; i < count; i++) {
      const k = i / count;
      const a = rnd() * Math.PI * 2;
      // Outline first, middle last, so the clump looks like a dome of overlapping leaves
      const r = reach * Math.sqrt(1 - k * 0.92) * (0.82 + rnd() * 0.18);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      g.save();
      g.translate(cx + x, cy + y);
      g.rotate(a + (rnd() - 0.5) * 1.6);
      g.fillStyle = tone(0.24 + k * 0.42 - (y / reach) * 0.24 + (rnd() - 0.5) * 0.3);
      dab(0.75 + rnd() * 0.6);
      g.restore();
    }
  };
  clump(256, 256, 170, 196, (s) => {
    g.beginPath();
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      g.moveTo(0, 0);
      g.ellipse(Math.cos(a) * 14 * s, Math.sin(a) * 14 * s, 15 * s, 11 * s, a, 0, Math.PI * 2);
    }
    g.fill();
  });
  clump(768, 256, 190, 192, (s) => {
    g.beginPath();
    for (let p = -2; p <= 2; p++) {
      const a = p * 0.62;
      const l = (44 - Math.abs(p) * 8) * s;
      g.moveTo(-6 * s, 0);
      g.quadraticCurveTo(Math.cos(a - 0.3) * l * 0.55, Math.sin(a - 0.3) * l * 0.55, Math.cos(a) * l, Math.sin(a) * l);
      g.quadraticCurveTo(Math.cos(a + 0.3) * l * 0.55, Math.sin(a + 0.3) * l * 0.55, -6 * s, 0);
    }
    g.fill();
  });
  clump(256, 768, 150, 178, (s) => {
    g.beginPath();
    for (let p = -4; p <= 4; p++) {
      const a = p * 0.24;
      g.moveTo(-10 * s, -4 * s);
      g.lineTo(Math.cos(a) * 62 * s, Math.sin(a) * 62 * s);
      g.lineTo(-10 * s, 4 * s);
    }
    g.fill();
  });
  for (let i = 0; i < 46; i++) {
    const k = i / 46;
    const x = 768 + (rnd() - 0.5) * 300 * (1 - k * 0.4);
    const h = (190 + rnd() * 250) * (1 - Math.abs(x - 768) / 330) * (1 - k * 0.35);
    const lean = (x - 768) * 0.55 + (rnd() - 0.5) * 70;
    const w = 9 + rnd() * 8;
    g.fillStyle = tone(0.3 + k * 0.4 + (rnd() - 0.5) * 0.2);
    g.beginPath();
    g.moveTo(x - w, 1020);
    g.quadraticCurveTo(x - w * 0.6 + lean * 0.3, 1020 - h * 0.6, x + lean, 1020 - h);
    g.quadraticCurveTo(x + w * 0.8 + lean * 0.3, 1020 - h * 0.55, x + w, 1020);
    g.fill();
  }
  // Colour under the transparent parts keeps small mip levels from darkening at the outline
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] === 0) img.data[i] = 110;
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

const LEAF_VERT = /* glsl */ `
  attribute vec3 aCenter;
  attribute vec4 aShape; // width, height, roll, atlas cell
  attribute vec3 aNormal;
  attribute vec4 aTree; // trunk x and z, sway phase, colour ramp
  uniform vec4 uProps[PROP_COUNT];
  uniform float uPaintTime;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPos;
  varying float vHidden;
  varying float vRamp;
  void main() {
    vHidden = 0.0;
    for (int i = 0; i < PROP_COUNT; i++) {
      if (distance(aTree.xy, uProps[i].xy) < 0.2) vHidden = max(vHidden, uProps[i].w);
    }
    float grass = step(2.5, aShape.w);
    // A crown the camera has moved into would fill the screen
    vHidden = max(vHidden, (1.0 - smoothstep(6.0, 10.0, distance(aCenter, cameraPosition))) * (1.0 - grass));
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = mix(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), vec3(0.0, 1.0, 0.0), grass);
    vec3 toEye = normalize(cross(right, up));
    float sway = sin(uPaintTime * 0.9 + aTree.z + aCenter.y * 0.35) * 0.6 + sin(uPaintTime * 2.1 + aTree.z * 2.3 + aCenter.x) * 0.25;
    float roll = aShape.z + sway * 0.045 * (1.0 - grass);
    vec2 q = position.xy;
    vec2 r = vec2(q.x * cos(roll) - q.y * sin(roll), q.x * sin(roll) + q.y * cos(roll)) * aShape.xy;
    vec3 p = aCenter + right * r.x + up * r.y;
    p.xz += vec2(0.09, 0.05) * sway * mix(1.0, step(0.0, q.y) * 0.8, grass);
    vNormalW = normalize(aNormal + right * r.x / aShape.x * 0.9 + up * r.y / aShape.y * 0.9 + toEye * 0.25);
    vNormalW = mix(vNormalW, vec3(0.0, 1.0, 0.0), grass);
    vPos = p;
    vRamp = aTree.w;
    vec2 cell = vec2(mod(aShape.w, 2.0), 1.0 - floor(aShape.w * 0.5));
    vUv = (cell + q + 0.5) * 0.5;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const LEAF_FRAG = /* glsl */ `
  uniform sampler2D tLeaves;
  uniform vec3 uRamp[RAMP_SIZE];
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPos;
  varying float vHidden;
  varying float vRamp;
  ${PAINT_GLSL}
  void main() {
    if (vHidden > 0.0 && vHidden > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.98 + 0.01) discard;
    vec4 leaf = texture2D(tLeaves, vUv);
    float alpha = clamp((leaf.a - 0.5) / max(fwidth(leaf.a), 1e-3) + 0.5, 0.0, 1.0);
    if (alpha < 0.35) discard;
    float t = dot(normalize(vNormalW), uSunDir) * 0.36 + 0.44 + (leaf.r - 0.5) * 0.62;
    int base = int(vRamp + 0.5) * 4;
    vec3 col = uRamp[base];
    vec3 c1 = uRamp[base + 1];
    vec3 c2 = uRamp[base + 2];
    vec3 c3 = uRamp[base + 3];
    col = mix(col, c1, smoothstep(0.27, 0.33, t));
    col = mix(col, c2, smoothstep(0.45, 0.51, t));
    col = mix(col, c3, smoothstep(0.66, 0.72, t));
    vec3 eye = vPos - cameraPosition;
    float dist = length(eye);
    // Thin leaves light up when the sun stands behind them
    float through = pow(max(dot(eye / dist, uSunDir), 0.0), 3.0);
    col += uRimTint * through * 0.22 * smoothstep(0.35, 0.7, leaf.r);
    gl_FragColor = vec4(paintToHdr(min(pAir(col, dist), vec3(0.84))), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface LeafCard {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  width: number;
  height: number;
  roll: number;
  cell: number;
  trunkX: number;
  trunkZ: number;
  phase: number;
  ramp: number;
}

const SPECIES_CELL: Record<Species, number> = { blossom: 0, maple: 1, pine: 2 };

/** Leaf cards of one tree plus the clump centres its branches have to reach. */
function growCrown(t: TreeSpec, rnd: Rng, cards: LeafCard[]): THREE.Vector3[] {
  const s = t.scale;
  const phase = rnd() * 6.28;
  const lobes: { c: THREE.Vector3; r: number; flat: number }[] = [];
  if (t.species === 'pine') {
    const lean = rnd() * 6.28;
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      const a = lean + i * 2.4;
      const out = (1 - k) * 2.3 + 0.25;
      lobes.push({
        c: new THREE.Vector3(t.x + (Math.cos(a) * out + Math.cos(lean) * k * 0.9) * s, t.y + (3.0 + k * 3.9) * s, t.z + (Math.sin(a) * out + Math.sin(lean) * k * 0.9) * s),
        r: (1.75 - k * 0.55) * s,
        flat: 0.36,
      });
    }
  } else {
    const wide = t.species === 'blossom' ? 1.18 : 1;
    const turn = rnd() * 6.28;
    lobes.push({ c: new THREE.Vector3(t.x, t.y + 6.1 * s, t.z), r: 2.05 * s, flat: 0.8 });
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * 6.28 + rnd() * 0.5;
      const out = (2.0 + rnd() * 0.7) * wide * s;
      lobes.push({ c: new THREE.Vector3(t.x + Math.cos(a) * out, t.y + (4.4 + rnd() * 1.1) * s, t.z + Math.sin(a) * out), r: (1.35 + rnd() * 0.45) * s, flat: 0.74 });
    }
  }
  const crown = lobes.reduce((m, l) => m.add(l.c), new THREE.Vector3()).multiplyScalar(1 / lobes.length);
  for (const lobe of lobes) {
    const n = t.species === 'pine' ? 9 : 11;
    for (let i = 0; i < n; i++) {
      const u = 1 - (i + 0.5) / n * 1.55;
      const a = i * 2.39996 + rnd();
      const ring = Math.sqrt(Math.max(0, 1 - u * u));
      const dir = new THREE.Vector3(Math.cos(a) * ring, u, Math.sin(a) * ring);
      const center = lobe.c.clone().add(new THREE.Vector3(dir.x, dir.y * lobe.flat, dir.z).multiplyScalar(lobe.r * 0.72));
      const normal = dir.clone().multiplyScalar(0.75).add(center.clone().sub(crown).normalize().multiplyScalar(0.7)).normalize();
      const size = lobe.r * (t.species === 'pine' ? 1.35 : 1.3) * (0.85 + rnd() * 0.35);
      cards.push({
        center, normal, width: size, height: size * (t.species === 'pine' ? 0.62 : 1), roll: t.species === 'pine' ? (rnd() - 0.5) * 0.7 : rnd() * 6.28,
        cell: SPECIES_CELL[t.species], trunkX: (t.partner ?? t).x, trunkZ: (t.partner ?? t).z, phase, ramp: t.ramp,
      });
    }
  }
  return lobes.map((l) => l.c);
}

function branch(from: THREE.Vector3, to: THREE.Vector3, thick: number, thin: number, rnd: Rng, sides: number): THREE.BufferGeometry {
  const steps = 5;
  const mid = from.clone().lerp(to, 0.5);
  mid.x += (rnd() - 0.5) * from.distanceTo(to) * 0.28;
  mid.z += (rnd() - 0.5) * from.distanceTo(to) * 0.28;
  mid.y += (to.y - from.y) * -0.06;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  const geo = new THREE.TubeGeometry(curve, steps, 1, sides, false);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const c = curve.getPointAt(i / steps);
    const r = THREE.MathUtils.lerp(thick, thin, Math.pow(i / steps, 0.7)) * (i === 0 ? 1.3 : 1);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return geo;
}

function growTrunk(t: TreeSpec, clumps: THREE.Vector3[], rnd: Rng): THREE.BufferGeometry[] {
  const s = t.scale;
  const foot = new THREE.Vector3(t.x, t.y - 0.4, t.z);
  const top = t.species === 'pine' ? clumps[clumps.length - 1] : new THREE.Vector3(t.x + (rnd() - 0.5) * 0.8 * s, t.y + 3.1 * s, t.z + (rnd() - 0.5) * 0.8 * s);
  const parts = [branch(foot, top, 0.4 * s, (t.species === 'pine' ? 0.1 : 0.24) * s, rnd, 8)];
  for (const c of clumps) {
    const start = t.species === 'pine' ? foot.clone().lerp(top, THREE.MathUtils.clamp((c.y - foot.y) / (top.y - foot.y) - 0.12, 0.2, 0.95)) : top;
    parts.push(branch(start, c, 0.17 * s, 0.05 * s, rnd, 5));
  }
  return parts;
}

/** All leaf cards of a stage in one draw call. `ramps` holds four colours, dark to light, per ramp. */
export function buildLeaves(cards: LeafCard[], ramps: number[][], atlas: THREE.Texture, hider: PropHider): THREE.Mesh {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const n = cards.length;
  const center = new Float32Array(n * 3);
  const normal = new Float32Array(n * 3);
  const shape = new Float32Array(n * 4);
  const tree = new Float32Array(n * 4);
  cards.forEach((card, i) => {
    card.center.toArray(center, i * 3);
    card.normal.toArray(normal, i * 3);
    shape.set([card.width, card.height, card.roll, card.cell], i * 4);
    tree.set([card.trunkX, card.trunkZ, card.phase, card.ramp], i * 4);
  });
  geo.setAttribute('aCenter', new THREE.InstancedBufferAttribute(center, 3));
  geo.setAttribute('aNormal', new THREE.InstancedBufferAttribute(normal, 3));
  geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(shape, 4));
  geo.setAttribute('aTree', new THREE.InstancedBufferAttribute(tree, 4));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    vertexShader: LEAF_VERT,
    fragmentShader: LEAF_FRAG,
    defines: { PROP_COUNT: hider.uniforms.uProps.value.length, RAMP_SIZE: ramps.length * 4 },
    uniforms: {
      ...paint.uniforms,
      ...hider.uniforms,
      tLeaves: { value: atlas },
      uRamp: { value: ramps.flat().map((hex) => new THREE.Color(hex)) },
    },
    side: THREE.DoubleSide,
    alphaToCoverage: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function growTrees(trees: TreeSpec[], seed: number): { cards: LeafCard[]; trunks: THREE.BufferGeometry } {
  const rnd = createRng(seed);
  const cards: LeafCard[] = [];
  const parts: THREE.BufferGeometry[] = [];
  for (const t of trees) parts.push(...growTrunk(t, growCrown(t, rnd, cards), rnd));
  const trunks = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return { cards, trunks };
}

/** Clumps of painted grass standing upright. */
export function sowGrass(spots: { x: number; z: number; y: number; size: number; ramp: number }[], rnd: Rng): LeafCard[] {
  return spots.map((p) => ({
    center: new THREE.Vector3(p.x, p.y + p.size * 0.46, p.z), normal: new THREE.Vector3(0, 1, 0),
    width: p.size * (rnd() > 0.5 ? 1.5 : -1.5), height: p.size, roll: 0, cell: 3, trunkX: 1e5, trunkZ: 1e5, phase: p.x * 0.4 + p.z * 0.3, ramp: p.ramp,
  }));
}
