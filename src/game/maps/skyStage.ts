import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS } from '../types';
import { ENV_ROOT, PANORAMA_GLSL } from '../rendering/stageEnvironment';
import { paint, PAINT_GLSL, paintedMaterial } from '../rendering/stagePaint';
import { createRng, Rng, sowGrass, TreeSpec } from './foliage';
import { addHalo, createFlock, windblown } from './stageLife';
import { addMesh, addTerrace, addTrees, at, box, DISC_VERT, hall, pagoda, PILLARS, StageKit, StageSet, tinted } from './stageKit';

/** Level of the cloud sea far below the terrace. */
const CLOUDS_Y = -27;

const IVORY = 0xe6dcc9;
const PALE = 0xc9cbd6;
const GOLD = 0xd9a441;
const AZURE = 0x5f8fd0;

/** Polished marble with a compass rose, azure and gold inlays. */
const MARBLE_FLOOR = /* glsl */ `
  vec2 fp = vPaintPos.xz;
  float fr = length(fp);
  float fa = atan(fp.y, fp.x) / 6.2831853 + 0.5;
  float px = max(fwidth(fr), 0.004);
  float far = smoothstep(0.12, 0.03, px);
  vec3 gold = vec3(0.74, 0.49, 0.17);
  vec3 azure = vec3(0.17, 0.32, 0.62);
  vec3 azurePale = vec3(0.36, 0.52, 0.76);
  float ring = fr < 3.7 ? 0.0 : fr < 6.8 ? 1.0 : fr < 7.9 ? 2.0 : floor((fr - 7.9) / 2.15) + 3.0;
  float inner = ring < 0.5 ? 0.0 : ring < 1.5 ? 3.7 : ring < 2.5 ? 6.8 : 7.9 + (ring - 3.0) * 2.15;
  float outer = ring < 0.5 ? 3.7 : ring < 1.5 ? 6.8 : ring < 2.5 ? 7.9 : inner + 2.15;
  float slabs = ring < 0.5 ? 1.0 : ring < 1.5 ? 16.0 : ring < 2.5 ? 48.0 : 24.0 + (ring - 3.0) * 8.0;
  float turn = fa * slabs + mod(ring, 2.0) * 0.5;
  float slab = mod(floor(turn), slabs);
  float along = fract(turn);
  float edgeA = min(along, 1.0 - along) * 6.2831853 * fr / slabs;
  float edgeR = min(fr - inner, outer - fr);
  float edge = ring < 0.5 ? edgeR : min(edgeA, edgeR);
  float id = pHash(vec2(ring * 5.0 + 2.0, slab + 1.0));
  float checker = mod(slab + ring, 2.0);
  vec3 stone = mix(uStone, uStoneAlt, ring < 0.5 ? 0.0 : checker);
  stone *= 0.95 + 0.09 * step(0.6, id) - 0.05 * step(0.85, fract(id * 9.0));
  // Veins: thin lines where two slow noises meet, each slab cut from another block
  vec2 vp = fp * 0.62 + (ring < 0.5 ? vec2(0.0) : vec2(id * 31.0, fract(id * 77.0) * 23.0));
  vp += (vec2(pNoise(vp * 1.7), pNoise(vp.yx * 1.7 + 5.0)) - 0.5) * 1.3;
  float vein = abs(pNoise(vp) - 0.5);
  float hair = abs(pNoise(vp * 2.3 + 8.0) - 0.5);
  stone = mix(stone, uJoint * 1.25, (1.0 - smoothstep(0.004, 0.022, vein)) * 0.30 * far + (1.0 - smoothstep(0.004, 0.02, hair)) * 0.14 * far);
  stone *= 1.0 - 0.07 * pStep(0.55, pNoise(vp * 0.8 + 3.0), 0.03);
  // Azure band with gold lozenges
  if (ring > 1.5 && ring < 2.5) {
    stone = mix(azure, azurePale, checker * 0.55);
    vec2 lz = vec2((along - 0.5) * 6.2831853 * fr / slabs, fr - 7.35);
    float loz = abs(lz.x) * 1.35 + abs(lz.y);
    stone = mix(stone, gold, 1.0 - smoothstep(0.24, 0.24 + px, loz));
    stone = mix(stone, azure * 0.8, 1.0 - smoothstep(0.10, 0.10 + px, loz));
  }
  // Compass rose of two-toned points
  if (fr < 3.75) {
    float lay = 0.0;
    for (int k = 0; k < 2; k++) {
      float n = 8.0;
      float beta = 3.14159265 / n;
      float phi = fa * 6.2831853 + (k == 0 ? beta : 0.0);
      float seg = floor(phi / (2.0 * beta) + 0.5);
      float w = phi - seg * 2.0 * beta;
      float R1 = k == 0 ? 2.55 : 3.45;
      float R2 = k == 0 ? 1.5 : 1.05;
      vec2 q = fr * vec2(cos(w), abs(sin(w)));
      vec2 nn = vec2(R2 * sin(beta), R1 - R2 * cos(beta));
      float sd = (dot(q, nn) - R1 * R2 * sin(beta)) / length(nn);
      float side = step(0.0, w);
      vec3 facet = k == 0 ? mix(gold * 1.12, gold * 0.78, side) : mix(azurePale, azure, side);
      if (k == 1 && mod(seg, 2.0) > 0.5) facet = mix(uStone * 1.02, azurePale * 0.9, side);
      stone = mix(stone, facet, 1.0 - smoothstep(0.0, px, sd));
      stone = mix(stone, gold * 0.72, (1.0 - smoothstep(0.022, 0.022 + px, abs(sd))) * 0.85);
    }
    stone = mix(stone, uStone, 1.0 - smoothstep(0.46, 0.46 + px, fr));
    stone = mix(stone, gold, 1.0 - smoothstep(0.045, 0.045 + px, abs(fr - 0.46)));
  }
  float jointLine = (1.0 - smoothstep(0.016, 0.016 + px * 1.2, edge)) * step(3.7, fr);
  stone = mix(stone, uJoint, jointLine * mix(0.3, 0.85, far));
  // Gold rings let into the marble
  float gilt = 1.0 - smoothstep(0.05, 0.05 + px, abs(fr - 3.7));
  gilt = max(gilt, 1.0 - smoothstep(0.05, 0.05 + px, abs(fr - 7.9)));
  gilt = max(gilt, 1.0 - smoothstep(0.075, 0.075 + px, abs(fr - 14.35)));
  stone = mix(stone, gold * (0.92 + 0.25 * pStep(0.5, pNoise(fp * 1.3), 0.02)), gilt);
  // Broad soft reflection of the bright sky on polished stone
  float sheen = pStep(0.62, pNoise(vec2(dot(fp, vec2(0.83, 0.56)) * 0.42, dot(fp, vec2(-0.56, 0.83)) * 0.07)), 0.05);
  stone *= 1.0 + 0.055 * sheen;
  vec2 lp = fp * 1.5;
  vec2 lc = floor(lp);
  float lh = pHash(lc + 31.0);
  vec2 lq = fract(lp) - 0.3 - 0.4 * vec2(pHash(lc + 7.0), pHash(lc + 13.0));
  float la = lh * 40.0;
  lq = vec2(lq.x * cos(la) - lq.y * sin(la), lq.x * sin(la) + lq.y * cos(la)) * vec2(1.0, 2.0 + lh);
  float leaf = 1.0 - smoothstep(0.08, 0.08 + px * 2.2, length(lq) + lq.x * 0.25);
  stone = mix(stone, uLitterTint * (0.86 + 0.28 * fract(lh * 91.0)), leaf * step(1.0 - uLitter * (0.1 + 0.9 * smoothstep(7.0, 16.0, fr)), fract(lh * 17.0)) * smoothstep(0.09, 0.03, px));
  diffuseColor.rgb = stone;
`;

/** Marble courses with a gold line; `u` blocks around, `v` courses up. */
const marbleCourses = (u: number, v: number, gilt: number) => /* glsl */ `
  vec2 mb = vUv * vec2(${u.toFixed(1)}, ${v.toFixed(1)});
  mb.x += step(1.0, mod(mb.y, 2.0)) * 0.5;
  vec2 mf = fwidth(vUv) * vec2(${u.toFixed(1)}, ${v.toFixed(1)});
  vec2 mc = fract(mb);
  vec2 me = smoothstep(vec2(0.012), vec2(0.012) + mf * 1.4, min(mc, 1.0 - mc));
  float mh = pHash(vec2(mod(floor(mb.x), ${u.toFixed(1)}), floor(mb.y)) + 5.0);
  diffuseColor.rgb = mix(uStone, uStoneAlt, step(0.55, mh)) * (0.96 + 0.08 * step(0.7, fract(mh * 9.0)));
  diffuseColor.rgb = mix(uJoint, diffuseColor.rgb, mix(1.0, me.x * me.y, 0.7));
  ${gilt > 0 ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.49, 0.17), 1.0 - pStep(0.035, abs(vUv.y - ${gilt.toFixed(3)}), 0.004));` : ''}
`;

/** Cumulus tops seen from above: heaps of round billows, lit from one side, drifting slowly. */
const CLOUD_SEA_FRAG = /* glsl */ `
  varying vec3 vPos;
  ${PAINT_GLSL}
  ${PANORAMA_GLSL}
  float billow(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    float h = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = vec2(pHash(i + g), pHash(i + g + 17.0)) * 0.8 + 0.1;
      vec2 d = g + o - f;
      float r = 0.72 + 0.3 * pHash(i + g + 41.0);
      h = max(h, (1.0 - dot(d, d) / (r * r)) * (0.6 + 0.4 * r));
    }
    return h;
  }
  float heap(vec2 p) {
    float big = pNoise(p * 0.35);
    return big * 1.1 + billow(p) * 0.55 + billow(p * 2.7 + 4.0) * 0.2;
  }
  void main() {
    vec3 eye = vPos - cameraPosition;
    float dist = length(eye);
    vec2 p = vPos.xz * 0.075 + vec2(uPaintTime * 0.010, uPaintTime * 0.004);
    float h = heap(p);
    float slope = h - heap(p + normalize(uSunDir.xz) * 0.16);
    float t = h * 0.52 + slope * 1.25 - 0.12;
    vec3 col = mix(vec3(0.175, 0.265, 0.665), vec3(0.32, 0.43, 0.80), smoothstep(0.10, 0.17, t));
    col = mix(col, vec3(0.55, 0.62, 0.89), smoothstep(0.30, 0.37, t));
    col = mix(col, vec3(0.86, 0.80, 0.80), smoothstep(0.50, 0.57, t));
    col = mix(col, vec3(0.95, 0.88, 0.73), smoothstep(0.68, 0.76, t));
    // The shadow of the floating terrace
    vec2 q = vPos.xz + uSunDir.xz / uSunDir.y * 26.0;
    col = mix(col, col * vec3(0.62, 0.70, 0.90), 1.0 - pStep(17.5, length(q) + (h - 0.6) * 3.0, 0.4));
    vec3 far = panorama(vec3(eye.x, min(eye.y, -0.02 * dist), eye.z));
    col = mix(col, far, smoothstep(55.0, 150.0, dist));
    gl_FragColor = vec4(paintToHdr(min(col, vec3(0.8))), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Rock torn out of the ground: a meadow on top, strata and hanging points below. The top lies at y = 0. */
function floatingIsle(rnd: Rng, radius: number, depth: number, grass: [number, number], stone: [number, number, number]): THREE.BufferGeometry {
  const around = radius > 20 ? 48 : 30;
  const seed = rnd() * 60;
  const wave = (a: number, k: number) => Math.sin(a * 2 + seed + k) * 0.5 + Math.sin(a * 3 + seed * 1.7 - k * 0.6) * 0.3 + Math.sin(a * 7 + seed * 2.3 + k * 2) * 0.2;
  const rim = (a: number) => radius * (1 + wave(a, 0) * 0.2);
  const rows: { r: (a: number) => number; y: (a: number) => number }[] = [
    { r: () => 0.001, y: () => radius * 0.05 },
    { r: (a) => rim(a) * 0.55, y: (a) => radius * 0.035 + wave(a, 4) * 0.12 },
    { r: (a) => rim(a) * 0.93, y: () => 0 },
    { r: (a) => rim(a), y: () => -radius * 0.03 },
    { r: (a) => rim(a) * 0.985, y: (a) => -radius * (0.075 + 0.045 * Math.abs(Math.sin(a * 11 + seed))) },
  ];
  const tiers = 8;
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers;
    const ledge = i % 2 ? 1.05 : 0.9;
    rows.push({
      r: (a) => Math.max(0.001, rim(a) * (Math.pow(1 - t, 0.72) * ledge * (1 + wave(a, i * 1.3) * 0.2)) * (i === tiers ? 0 : 1)),
      y: (a) => -radius * 0.07 - depth * (Math.pow(t, 1.25) * (0.82 + 0.3 * wave(a, 9 + (i === tiers ? 0 : i * 0.35)) * (i === tiers ? 0 : 1))),
    });
  }
  const pos: number[] = [];
  const col: number[] = [];
  const paintFace = new THREE.Color();
  const cols = { g0: new THREE.Color(grass[0]), g1: new THREE.Color(grass[1]), s0: new THREE.Color(stone[0]), s1: new THREE.Color(stone[1]), s2: new THREE.Color(stone[2]) };
  const point = (row: number, i: number) => {
    const a = ((i % around) / around) * Math.PI * 2;
    const r = rows[row].r(a);
    return [Math.cos(a) * r, rows[row].y(a), Math.sin(a) * r];
  };
  for (let row = 0; row < rows.length - 1; row++) {
    for (let i = 0; i < around; i++) {
      if (row < 2) paintFace.copy(cols.g1).lerp(cols.g0, rnd() > 0.72 ? 0.6 : 0);
      else if (row < 4) paintFace.copy(cols.g0);
      else {
        const t = (row - 4) / tiers;
        paintFace.copy(row % 2 ? cols.s0 : cols.s1).lerp(cols.s2, t * 0.85).multiplyScalar(0.93 + rnd() * 0.12);
      }
      const [a, b, c, d] = [point(row, i), point(row, i + 1), point(row + 1, i), point(row + 1, i + 1)];
      pos.push(...a, ...b, ...c, ...b, ...d, ...c);
      for (let k = 0; k < 6; k++) col.push(paintFace.r, paintFace.g, paintFace.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Fluted column standing on y = 0. A broken one ends in a slanted, ragged top. */
function column(height: number, r: number, broken: boolean, rnd: Rng): THREE.BufferGeometry[] {
  const shaft = new THREE.CylinderGeometry(r * 0.86, r, height, 20, 1);
  const pos = shaft.getAttribute('position') as THREE.BufferAttribute;
  const turn = rnd() * 6.28;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const flute = 1 - 0.07 * (Math.round((a / Math.PI) * 10) & 1);
    const top = pos.getY(i) > height / 2 - 0.01;
    pos.setXYZ(i, pos.getX(i) * flute, pos.getY(i) - (broken && top ? r * (0.7 + 0.8 * Math.sin(a + turn) + 0.35 * Math.sin(a * 5 + turn)) : 0), pos.getZ(i) * flute);
  }
  shaft.translate(0, height / 2 + r * 0.8, 0);
  const flat = shaft.toNonIndexed();
  flat.computeVertexNormals();
  const parts = [
    tinted(flat, IVORY),
    box(r * 2.9, r * 0.5, r * 2.9, 0, r * 0.25, 0, PALE),
    tinted(new THREE.CylinderGeometry(r * 1.12, r * 1.3, r * 0.4, 20).translate(0, r * 0.68, 0), IVORY),
    tinted(new THREE.TorusGeometry(r * 1.1, r * 0.09, 4, 16).rotateX(Math.PI / 2).translate(0, r * 0.92, 0), GOLD),
  ];
  if (!broken) {
    const y = height + r * 0.8;
    parts.push(
      tinted(new THREE.TorusGeometry(r * 0.92, r * 0.12, 4, 16).rotateX(Math.PI / 2).translate(0, y - r * 0.15, 0), GOLD),
      tinted(new THREE.CylinderGeometry(r * 1.5, r * 0.88, r * 0.75, 20).translate(0, y + r * 0.35, 0), IVORY),
      box(r * 3.2, r * 0.42, r * 3.2, 0, y + r * 0.92, 0, PALE),
    );
  }
  return parts;
}

/** Part of a round arch in the xy plane, square in section, angles in degrees from +x. */
function archBand(r0: number, r1: number, depth: number, from: number, to: number, hex: number): THREE.BufferGeometry {
  const a0 = THREE.MathUtils.degToRad(from);
  const a1 = THREE.MathUtils.degToRad(to);
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r1, a0, a1, false);
  shape.absarc(0, 0, r0, a1, a0, true);
  shape.closePath();
  return tinted(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: Math.max(4, Math.round((to - from) / 9)) }).translate(0, 0, -depth / 2), hex);
}

/** Two columns and what is left of the arches they carried. */
function ruin(rnd: Rng, spans: number, broken: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const gap = 4.6;
  for (let i = 0; i <= spans; i++) {
    const x = (i - spans / 2) * gap;
    const cut = i === broken;
    parts.push(...column(cut ? 2.4 + rnd() * 1.2 : 5.2, 0.46, cut, rnd).map((g) => g.translate(x, 0, 0)));
  }
  for (let i = 0; i < spans; i++) {
    const x = (i + 0.5 - spans / 2) * gap;
    const [from, to] = i === broken ? [0, 62] : i + 1 === broken ? [105, 180] : [0, 180];
    parts.push(archBand(1.78, 2.5, 1.0, from, to, IVORY).translate(x, 6.05, 0), archBand(2.5, 2.68, 1.14, from, to, GOLD).translate(x, 6.05, 0));
  }
  return mergeGeometries(parts)!;
}

interface Fall {
  /** Lip of the fall in world space and the direction the water leaves the island. */
  x: number;
  y: number;
  z: number;
  out: number;
  width: number;
  drop: number;
}

function waterfalls(falls: Fall[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const info: number[] = [];
  const index: number[] = [];
  const steps = 16;
  const across = 4;
  falls.forEach((f, n) => {
    const dx = Math.sin(f.out);
    const dz = -Math.cos(f.out);
    const first = pos.length / 3;
    for (let j = 0; j <= steps; j++) {
      const s = j / steps;
      // A short run over the grass, then over the edge
      const lead = f.width * 0.9;
      const run = s < 0.12 ? (s / 0.12 - 1) * lead : Math.min(1.2, (s - 0.12) * 9) * f.width * 0.28;
      const down = s < 0.12 ? -0.1 : ((s - 0.12) / 0.88) * f.drop;
      const w = f.width * (0.82 + 0.5 * Math.pow(s, 1.4));
      for (let i = 0; i <= across; i++) {
        const u = i / across - 0.5;
        const bulge = (0.25 - u * u) * f.width * 0.7;
        pos.push(f.x + dx * (run + bulge) - dz * u * w, f.y - down, f.z + dz * (run + bulge) + dx * u * w);
        uv.push(u * f.width, down);
        info.push(s, u + 0.5, n * 3.7);
        if (i < across && j < steps) {
          const k = first + j * (across + 1) + i;
          index.push(k, k + 1, k + across + 1, k + 1, k + across + 2, k + across + 1);
        }
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 3));
  geo.setIndex(index);
  return geo;
}

const FALL_VERT = /* glsl */ `
  attribute vec3 aInfo;
  varying vec2 vUv;
  varying vec3 vInfo;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vInfo = aInfo;
    vPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  }
`;

const FALL_FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vInfo;
  varying vec3 vPos;
  ${PAINT_GLSL}
  void main() {
    float t = uPaintTime;
    float y = vUv.y * 0.32 - t * 1.5;
    float strand = pNoise(vec2(vUv.x * 4.2 + vInfo.z, y * 0.55)) * 0.62 + pNoise(vec2(vUv.x * 10.0 + vInfo.z, y)) * 0.38;
    vec3 col = mix(vec3(0.33, 0.62, 0.83), vec3(0.58, 0.82, 0.92), pStep(0.40, strand, 0.03));
    col = mix(col, vec3(0.93, 0.96, 0.95), pStep(0.56, strand, 0.03));
    // White where it breaks over the lip
    col = mix(col, vec3(0.95, 0.97, 0.95), smoothstep(0.17, 0.12, abs(vInfo.x - 0.15) * 2.0) * 0.6);
    float side = min(vInfo.y, 1.0 - vInfo.y);
    float shape = smoothstep(0.02, 0.10, side - (1.0 - strand) * 0.10);
    float end = 1.0 - smoothstep(0.52, 0.98, vInfo.x + (0.5 - strand) * 0.55);
    float a = shape * end * smoothstep(0.0, 0.05, vInfo.x);
    if (a < 0.02) discard;
    float dist = distance(vPos, cameraPosition);
    gl_FragColor = vec4(paintToHdr(min(pAir(col, dist), vec3(0.82))), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CARD_VERT = /* glsl */ `
  attribute vec4 aPlace; // angle, distance, height of the base, width
  attribute vec3 aLook;  // atlas cell, mirror, drift speed
  uniform float uPaintTime;
  varying vec2 vUv;
  varying float vDist;
  varying float vUp;
  void main() {
    float a = aPlace.x + uPaintTime * aLook.z;
    vec3 c = vec3(sin(a) * aPlace.y, aPlace.z + sin(uPaintTime * 0.12 + aPlace.x * 9.0) * 0.5, -cos(a) * aPlace.y);
    vec3 toEye = cameraPosition - c;
    vec2 side = normalize(vec2(toEye.z, -toEye.x));
    vec3 p = c + vec3(side.x, 0.0, side.y) * position.x * aPlace.w + vec3(0.0, (position.y + 0.38) * aPlace.w, 0.0);
    vec2 q = vec2(position.x * aLook.y, position.y) + 0.5;
    vUv = (vec2(mod(aLook.x, 4.0), floor(aLook.x / 4.0)) + q) / vec2(4.0, 2.0);
    vUp = position.y + 0.5;
    vDist = distance(p, cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const CARD_FRAG = /* glsl */ `
  uniform sampler2D tClouds;
  varying vec2 vUv;
  varying float vDist;
  varying float vUp;
  ${PAINT_GLSL}
  void main() {
    vec4 c = texture2D(tClouds, vUv);
    float a = c.a * smoothstep(0.09, 0.24, vUp) * smoothstep(9.0, 22.0, vDist);
    if (a < 0.01) discard;
    // Heaps stand in the lavender shade of the sea they rise from
    vec3 col = mix(vec3(0.33, 0.42, 0.79), c.rgb, smoothstep(0.02, 0.62, vUp + (dot(c.rgb, vec3(0.33)) - 0.6) * 0.35));
    gl_FragColor = vec4(paintToHdr(min(mix(col, uAir, 0.22 * (1.0 - exp2(-vDist / uAirDistance))), vec3(0.8))), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Painted cumulus standing round the terrace below its rim, in front of and behind the islands. */
function cloudCards(kit: StageKit, set: StageSet): void {
  const rnd = createRng(88);
  const cards: { a: number; r: number; y: number; w: number }[] = [];
  const ring = (n: number, r: [number, number], y: [number, number], w: [number, number]) => {
    for (let i = 0; i < n; i++) cards.push({ a: ((i + rnd() * 0.7) / n) * 6.283, r: r[0] + rnd() * (r[1] - r[0]), y: y[0] + rnd() * (y[1] - y[0]), w: w[0] + rnd() * (w[1] - w[0]) });
  };
  ring(13, [120, 150], [-26, -17], [44, 70]);
  ring(13, [74, 104], [-22, -15], [30, 48]);
  ring(11, [38, 56], [-16.5, -11.5], [17, 26]);
  cards.sort((p, q) => q.r - p.r);
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = kit.keep(new THREE.InstancedBufferGeometry());
  geo.index = quad.index;
  geo.setAttribute('position', quad.getAttribute('position'));
  const sunX = paint.uniforms.uSunDir.value.x;
  const sunZ = paint.uniforms.uSunDir.value.z;
  geo.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(cards.flatMap((c) => [c.a, c.r, c.y, c.w])), 4));
  // The clouds are painted with light from the upper right; mirror those that have the sun on their left
  geo.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(cards.flatMap((c) => [Math.floor(rnd() * 8), Math.cos(c.a) * sunX + Math.sin(c.a) * sunZ < 0 ? -1 : 1, 0.35 / c.r])), 3));
  geo.instanceCount = cards.length;
  const picture = kit.keep(new THREE.TextureLoader().load(`${ENV_ROOT}clouds.webp`));
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 2;
  (set.textures ??= []).push(picture);
  const mat = kit.keep(new THREE.ShaderMaterial({ vertexShader: CARD_VERT, fragmentShader: CARD_FRAG, uniforms: { ...paint.uniforms, tClouds: { value: picture } }, transparent: true, depthWrite: false }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  set.group.add(mesh);
}

export function buildSky(kit: StageKit): StageSet {
  const { hider, keep } = kit;
  const set: StageSet = { group: new THREE.Group(), props: [], ownTerrace: true };
  const rnd = createRng(17);
  const cut = <T extends THREE.Material>(m: T): T => {
    hider.patch(m);
    return keep(m);
  };
  const withUv = (m: THREE.MeshLambertMaterial) => {
    m.defines = { USE_UV: '' };
    return m;
  };

  // ---------------------------------------------------------------- terrace
  const goldMat = keep(paintedMaterial({ color: GOLD, mottle: 0.12, rim: 0.8 }));
  addTerrace(keep, set.group, {
    floor: keep(paintedMaterial({ surface: MARBLE_FLOOR, mottle: 0, rim: 0 })),
    wall: keep(withUv(paintedMaterial({ surface: marbleCourses(48, 3, 0.9), mottle: 0.06 }))),
    curb: keep(withUv(paintedMaterial({ surface: marbleCourses(48, 1, 0), mottle: 0.05, rim: 0.35 }))),
    inlay: goldMat,
  });
  // Gold cord along the outer foot of the rim
  addMesh(kit, set.group, new THREE.TorusGeometry(ARENA_RADIUS + 0.36, 0.1, 6, 96).rotateX(Math.PI / 2).translate(0, 0.02, 0), goldMat);
  // The rock the terrace stands on
  addMesh(kit, set.group, floatingIsle(rnd, ARENA_RADIUS + 1.9, 20, [0x7fb069, 0x9cc877], [0xb7a99a, 0x9d94a0, 0x6a72a8]).translate(0, -3, 0), kit.stone);

  // ---------------------------------------------------------------- pillars
  const dressing = cut(paintedMaterial({ vertexColors: true, mottle: 0.06, rim: 0.5 }));
  const cloth = cut(windblown(withUv(paintedMaterial({
    side: THREE.DoubleSide, mottle: 0.05, rim: 0.15,
    surface: /* glsl */ `
      vec2 bn = (vUv - vec2(0.5, 0.62)) * vec2(0.86, 2.7);
      float br = length(bn);
      float ba = atan(bn.x, bn.y);
      float star = 0.13 + 0.17 * pow(abs(cos(ba * 2.0)), 6.0) + 0.07 * pow(abs(sin(ba * 2.0)), 8.0);
      float mark = max(1.0 - pStep(star, br, 0.004), 1.0 - pStep(0.012, abs(br - 0.35), 0.004));
      float hem = max(pStep(0.45, abs(vUv.x - 0.5), 0.004), max(1.0 - pStep(0.03, vUv.y, 0.002), pStep(0.06, vUv.y, 0.002) * (1.0 - pStep(0.075, vUv.y, 0.002))));
      vec3 field = mix(vec3(0.115, 0.27, 0.62), vec3(0.17, 0.36, 0.72), pStep(0.36, vUv.y, 0.003));
      diffuseColor.rgb = mix(field, vec3(0.86, 0.62, 0.24), max(mark, hem));
    `,
  })), 0.3));
  const solid: THREE.BufferGeometry[] = [];
  const flags: THREE.BufferGeometry[] = [];
  const crystals: { x: number; y: number; z: number; halo: THREE.Sprite }[] = [];
  PILLARS.forEach(({ x, z, turn, tall, shaft }, i) => {
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
    solid.push(place(tinted(new THREE.CylinderGeometry(1.0, 1.12, 0.3, 8).rotateY(Math.PI / 8).translate(0, 0.15, 0), PALE)));
    if (tall) {
      solid.push(...column(shaft - 0.2, 0.46, false, rnd).map((g) => place(g.translate(0, 0.28, 0))));
      const top = 0.28 + shaft - 0.2 + 0.46 * 1.94;
      solid.push(
        place(tinted(new THREE.SphereGeometry(0.34, 16, 12).translate(0, top + 0.44, 0), GOLD)),
        place(tinted(new THREE.TorusGeometry(0.62, 0.045, 6, 28).rotateX(1.15).translate(0, top + 0.44, 0), GOLD)),
        place(tinted(new THREE.CylinderGeometry(0.12, 0.3, 0.2, 10).translate(0, top + 0.08, 0), GOLD)),
        place(tinted(new THREE.CylinderGeometry(0.035, 0.035, 1.16, 6).rotateZ(Math.PI / 2).translate(0, 4.3, -0.72), GOLD)),
        place(box(0.06, 0.06, 0.4, 0, 4.3, -0.55, GOLD)),
      );
      flags.push(place(new THREE.PlaneGeometry(0.86, 2.7, 4, 10).rotateY(Math.PI).translate(0, 4.3 - 1.35, -0.74)));
    } else {
      solid.push(...column(shaft - 0.35, 0.5, true, rnd).map((g) => place(g.translate(0, 0.28, 0))));
      const bowl = new THREE.LatheGeometry([[0.05, -0.32], [0.16, -0.3], [0.2, -0.12], [0.5, 0.02], [0.72, 0.28], [0.66, 0.3], [0.45, 0.1], [0.02, 0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 20);
      solid.push(place(tinted(bowl.translate(0, shaft + 0.5, 0), GOLD)));
      const halo = addHalo(kit, set.group, x, shaft + 1.35, z, 2.4, 0x7fc8ff, 0.2);
      hider.attach(i, halo);
      crystals.push({ x, y: shaft + 1.35, z, halo });
    }
  });
  const pillars = addMesh(kit, set.group, mergeGeometries(solid)!, dressing);
  pillars.castShadow = pillars.receiveShadow = true;
  addMesh(kit, set.group, mergeGeometries(flags)!, cloth);
  // Sky crystals hovering over the bowls
  const crystalMat = cut(paintedMaterial({ color: 0x7ec4f2, emissive: 0x2f8fe0, emissiveIntensity: 0.35, mottle: 0, rim: 1.2 }));
  const crystal = keep(new THREE.InstancedMesh(keep(new THREE.OctahedronGeometry(0.32, 0).scale(0.72, 1.35, 0.72)), crystalMat, crystals.length));
  crystal.frustumCulled = false;
  set.group.add(crystal);

  // ---------------------------------------------------------------- moon gate, one shoulder broken off
  const gateZ = -ARENA_RADIUS - 2.4;
  const gate: THREE.BufferGeometry[] = [];
  const hoop = (from: number, to: number) => {
    for (let a = from; a < to - 1; a += 15) {
      const end = Math.min(to, a + 15);
      const odd = Math.round(a / 15) % 2 === 0;
      gate.push(archBand(4.9, 6.1, 1.3, a + 0.35, end - 0.35, odd ? IVORY : 0xdcd2c2));
    }
    gate.push(archBand(4.72, 4.92, 1.5, from, to, GOLD), archBand(6.08, 6.24, 1.46, from, to, GOLD), archBand(5.42, 5.58, 1.42, from, to, AZURE));
  };
  hoop(75, 389);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (i === 1 || i === 2) continue;
    gate.push(tinted(new THREE.OctahedronGeometry(0.34).scale(0.8, 1.3, 2.4).rotateZ(a - Math.PI / 2).translate(Math.cos(a) * 5.5, Math.sin(a) * 5.5, 0), GOLD));
  }
  gate.push(tinted(new THREE.SphereGeometry(0.5, 14, 10).translate(Math.cos(1.31) * 5.5, Math.sin(1.31) * 5.5 + 0.1, 0), GOLD));
  gate.forEach((g) => g.translate(0, 5.0, 0));
  gate.push(box(9.2, 1.0, 3.6, 0, -0.62, 0, PALE), box(7.0, 0.5, 2.8, 0, -0.02, 0, IVORY), box(9.4, 0.14, 3.8, 0, -0.14, 0, GOLD));
  for (const s of [-1, 1]) gate.push(...column(3.1, 0.5, s > 0, rnd).map((g) => g.translate(s * 7.4, -0.5, 0.2)));
  const gateMesh = addMesh(kit, set.group, mergeGeometries(gate.map((g) => g.translate(0, 0, gateZ)))!, dressing);
  gateMesh.castShadow = gateMesh.receiveShadow = true;
  // Slim gold ring turning inside the gate
  const orbit = addMesh(kit, set.group, mergeGeometries([
    new THREE.TorusGeometry(4.25, 0.055, 6, 72).toNonIndexed(),
    ...[0, 1, 2, 3].map((i) => new THREE.OctahedronGeometry(0.16).translate(Math.cos(i * 1.5708) * 4.25, Math.sin(i * 1.5708) * 4.25, 0)),
  ])!, cut(paintedMaterial({ color: GOLD, mottle: 0.08, rim: 0.8 })));
  orbit.position.set(0, 5.0, gateZ);
  set.props.push(hider.add(0, gateZ, 5.4, 8.4));

  // Pieces that never fell, hanging in the air, and a broken stair of slabs towards the temple
  const drift: { m: THREE.Mesh; y: number; k: number }[] = [];
  const hover = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const m = addMesh(kit, set.group, geo, dressing);
    m.position.set(x, y, z);
    m.castShadow = Math.hypot(x, z) < 21;
    drift.push({ m, y, k: drift.length * 1.9 });
  };
  hover(archBand(4.9, 6.1, 1.3, 33, 45, IVORY).translate(-4.2, -3.4, 0).rotateZ(0.25), 4.9, 9.0, gateZ);
  hover(mergeGeometries([archBand(4.9, 6.1, 1.3, 50, 70, 0xdcd2c2).translate(-2.8, -4.7, 0).rotateZ(-0.2), archBand(6.08, 6.24, 1.46, 50, 70, GOLD).translate(-2.8, -4.7, 0).rotateZ(-0.2)])!, 2.9, 10.9, gateZ);
  for (let i = 0; i < 7; i++) {
    const s = 2.6 - i * 0.12;
    hover(mergeGeometries([box(s * 1.5, 0.4, s, 0, 0, 0, i % 2 ? PALE : IVORY), box(s * 1.54, 0.12, s * 1.04, 0, 0.1, 0, GOLD), tinted(new THREE.ConeGeometry(s * 0.62, 1.2, 7).rotateX(Math.PI).translate(0, -0.75, 0), 0xa79c9c)])!, Math.sin(i * 1.3) * 1.5, -0.7 + i * 0.32, gateZ - 4.4 - i * 4.3);
  }

  // ---------------------------------------------------------------- islands
  const grass: [number, number][] = [[0x5c9a5c, 0x8cc46a], [0x4f9468, 0x7fbf74], [0x74a855, 0xa9cf6c]];
  const stone: [number, number, number] = [0xcfc0ac, 0xb3a8ae, 0x7079b4];
  const isles: { a: number; r: number; y: number; size: number; depth: number }[] = [
    { a: 27, r: 47, y: -2.6, size: 8.5, depth: 13 },
    { a: -31, r: 54, y: 1.5, size: 9.5, depth: 16 },
    { a: 58, r: 66, y: 5, size: 12, depth: 19 },
    { a: -64, r: 45, y: -4, size: 8, depth: 12 },
    { a: 92, r: 48, y: -1.5, size: 9, depth: 14 },
    { a: -96, r: 68, y: 6.5, size: 13, depth: 22 },
    { a: 126, r: 60, y: 3, size: 11, depth: 18 },
    { a: -128, r: 48, y: -2.5, size: 9, depth: 14 },
    { a: 158, r: 48, y: -3, size: 8.5, depth: 13 },
    { a: -160, r: 62, y: 4.5, size: 12, depth: 20 },
    // Farther out, higher and paler
    { a: -14, r: 118, y: 24, size: 11, depth: 18 },
    { a: 42, r: 128, y: 20, size: 15, depth: 24 },
    { a: -48, r: 132, y: 13, size: 19, depth: 28 },
    { a: 78, r: 135, y: 27, size: 14, depth: 22 },
    { a: 110, r: 130, y: 12, size: 20, depth: 30 },
    { a: 172, r: 126, y: 22, size: 17, depth: 27 },
    { a: -112, r: 138, y: 26, size: 15, depth: 24 },
    { a: -145, r: 130, y: 16, size: 19, depth: 28 },
  ];
  const land: THREE.BufferGeometry[] = [];
  const built: THREE.BufferGeometry[] = [];
  const falls: Fall[] = [];
  const trees: TreeSpec[] = [];
  const tufts: { x: number; z: number; y: number; size: number; ramp: number }[] = [];
  isles.forEach((o, i) => {
    const [x, z] = at(o.a, o.r);
    land.push(floatingIsle(rnd, o.size, o.depth, grass[i % 3], stone).translate(x, o.y, z));
    const near = o.r < 100;
    const home = THREE.MathUtils.degToRad(o.a) + Math.PI; // Towards the terrace
    // Every other island sheds a stream on the side one can see
    if (i % 2 === 0 || i > 11) {
      const out = home + (rnd() - 0.5) * 0.9;
      const lip = o.size * 0.86;
      falls.push({ x: x + Math.sin(out) * lip, y: o.y + 0.12, z: z - Math.cos(out) * lip, out, width: o.size * 0.26, drop: near ? 30 : 46 });
    }
    const crowd = near ? 3 : 2;
    for (let k = 0; k < crowd; k++) {
      const b = home + 1.1 + k * (4.2 / crowd) + rnd() * 0.4;
      const d = o.size * (0.34 + rnd() * 0.3);
      trees.push({ x: x + Math.sin(b) * d, z: z - Math.cos(b) * d, y: o.y + 0.2, scale: (near ? 0.62 : 1.05) + rnd() * 0.35, species: k % 3 === 2 ? 'maple' : 'blossom', ramp: (i + (k === 1 ? 1 : 0)) % 3 });
    }
    if (near) for (let k = 0; k < 26; k++) {
      const b = rnd() * 6.283;
      const d = o.size * (0.3 + rnd() * 0.6);
      tufts.push({ x: x + Math.cos(b) * d, z: z + Math.sin(b) * d, y: o.y - 0.05, size: 0.7 + rnd() * 0.7, ramp: 3 });
    }
  });
  const faceHome = (g: THREE.BufferGeometry, a: number, r: number, y: number, spin = 0) => {
    const [x, z] = at(a, r);
    return g.rotateY(-THREE.MathUtils.degToRad(a) + spin).translate(x, y, z);
  };
  // Ruined arcades on the nearer islands
  built.push(faceHome(ruin(rnd, 2, 2), -31, 54, 1.4, 0.35), faceHome(ruin(rnd, 1, 0), 27, 47.5, -2.7, -0.5), faceHome(ruin(rnd, 2, 0), 92, 48, -1.6, 0.5), faceHome(ruin(rnd, 1, 1), -128, 48, -2.6, -0.3), faceHome(ruin(rnd, 2, 1), 158, 48.5, -3.1, 0.2));

  // The heavenly palace, framed by the moon gate
  const palace = { roof: 0x3f86b8, trim: 0xe3b04f, post: 0xc9a35a, wall: 0xf6eedd, base: 0xe4dccd };
  const big = (g: THREE.BufferGeometry, s: number, x: number, y: number, z: number) => g.scale(s, s, s).translate(x, y, z);
  const temple = mergeGeometries([
    floatingIsle(rnd, 30, 44, grass[0], stone),
    tinted(new THREE.CylinderGeometry(19, 20.5, 2.6, 40).translate(0, 1.2, 0), 0xe4dccd),
    tinted(new THREE.CylinderGeometry(19.3, 19.3, 0.4, 40).translate(0, 2.4, 0), GOLD),
    tinted(new THREE.CylinderGeometry(14.5, 15.5, 2.4, 40).translate(0, 3.6, 0), 0xf1e9da),
    big(hall(palace), 1.05, 0, 4.7, 0),
    big(hall(palace), 0.62, 0, 11.6, 0),
    big(pagoda(palace, 4), 1.1, -15.5, 1.6, 3),
    big(pagoda(palace, 4), 1.1, 15.5, 1.6, 3),
    ...[-1, 0, 1].map((i) => box(4.2, 0.5, 2.2, 0, 2.1 - i * 1.2, 20.5 + i * 1.6, 0xf1e9da)),
  ])!;
  built.push(faceHome(temple, 1.5, 150, 5.5));
  for (const s of [-1, 1]) {
    const [x, z] = at(1.5, 150);
    falls.push({ x: x + s * 17, y: 5.6, z: z + 22.5, out: Math.PI + s * -0.5, width: 5.4, drop: 50 });
    for (let k = 0; k < 3; k++) trees.push({ x: x + s * (21 + k * 1.6), z: z + 10 - k * 7, y: 5.6, scale: 1.1 + rnd() * 0.3, species: 'blossom', ramp: k % 3 });
  }
  addMesh(kit, set.group, mergeGeometries(land)!, kit.stone);
  addMesh(kit, set.group, mergeGeometries(built)!, kit.building);

  const bark = cut(paintedMaterial({ color: 0x8a6a5c, mottle: 0.2, rim: 0.3, air: true }));
  addTrees(kit, set, trees, sowGrass(tufts, rnd), [
    [0xc98a3c, 0xe8b04a, 0xf7d36a, 0xffeda6],
    [0x3f8f66, 0x5fb163, 0x97d06a, 0xcdea88],
    [0xb7a2d6, 0xd6bfe6, 0xeed9ee, 0xfff1f0],
    [0x4a9a5c, 0x74b95e, 0xa6d66c, 0xd0ec8c],
  ], 61, bark);
  const fallMat = keep(new THREE.ShaderMaterial({ vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, uniforms: { ...paint.uniforms }, side: THREE.DoubleSide, alphaToCoverage: true }));
  addMesh(kit, set.group, waterfalls(falls), fallMat);

  // ---------------------------------------------------------------- clouds and birds
  const sea = addMesh(kit, set.group, new THREE.RingGeometry(12, 175, 64, 4).rotateX(-Math.PI / 2), keep(new THREE.ShaderMaterial({ vertexShader: DISC_VERT, fragmentShader: CLOUD_SEA_FRAG, uniforms: { ...paint.uniforms } })));
  sea.position.y = CLOUDS_Y;
  cloudCards(kit, set);
  set.group.add(createFlock(kit, { count: 26, seed: 4, near: 30, far: 74, low: 5, high: 17, size: 1.15, white: 0xfbf4e4, shade: 0xa9b6e2, tips: 0x4a5a86 }));

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();
  set.update = (time) => {
    crystals.forEach((c, i) => {
      const y = c.y + Math.sin(time * 1.1 + i * 1.7) * 0.09;
      crystal.setMatrixAt(i, m.compose(v.set(c.x, y, c.z), q.setFromEuler(e.set(0, time * 0.5 + i, 0)), one));
      c.halo.position.y = y;
    });
    crystal.instanceMatrix.needsUpdate = true;
    orbit.rotation.set(0.12, time * 0.16, 0);
    for (const d of drift) {
      d.m.position.y = d.y + Math.sin(time * 0.5 + d.k) * 0.16;
      d.m.rotation.set(Math.sin(time * 0.31 + d.k) * 0.03, Math.sin(time * 0.17 + d.k) * 0.05, Math.cos(time * 0.27 + d.k) * 0.03);
    }
  };
  set.update(0);
  return set;
}
