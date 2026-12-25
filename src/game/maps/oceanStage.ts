import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS } from '../types';
import { PANORAMA_GLSL } from '../rendering/stageEnvironment';
import { paint, PAINT_GLSL, paintedMaterial } from '../rendering/stagePaint';
import { RIPPLE_LIFE, RIPPLES, waterUniforms } from '../rendering/waterSurface';
import { createRng, Rng, sowGrass, TreeSpec } from './foliage';
import { addHalo, createFlock, windblown } from './stageLife';
import { addMesh, addTrees, at, box, DISC_VERT, PILLARS, rock, StageKit, StageSet, tinted } from './stageKit';

const VERMILION = 0xdb4a2e;
const INK = 0x2f3a4c;
const BRASS = 0xcf9a45;
const SAND = 0xe0cba4;
const WORN = 0xb9ab95;
const MOSS = 0x6f9a5a;

/** The great gate stands in the open water; the sea shader mirrors it, so both use these numbers. */
const GATE = { z: -43, leg: 6.4, legR: 0.95, top: 13.2 };

/**
 * Clear tropical water in flat tones, which the fighters walk on: a sunken shrine crest under their feet, a net of
 * light on top, rings running out from every step, foam lapping round everything that stands in it, and the great gate mirrored upside down.
 */
const SEA_FRAG = /* glsl */ `
  varying vec3 vPos;
  uniform vec3 uRocks[ROCKS]; // x, z, radius
  uniform vec4 uSplash; // x, z, radius, strength
  uniform vec4 uRipples[RIPPLES]; // x, z, birth, strength
  uniform vec3 uFeet[4]; // x, z, pressure
  ${PAINT_GLSL}
  ${PANORAMA_GLSL}
  float net(vec2 p, float t) {
    vec2 i = floor(p);
    vec2 f = p - i;
    float a = 2.0;
    float b = 2.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 h = vec2(pHash(i + g), pHash(i + g + 19.0));
      vec2 d = g + 0.5 + 0.36 * sin(t + h * 6.2831853) - f;
      float r = dot(d, d);
      if (r < a) { b = a; a = r; } else if (r < b) b = r;
    }
    return sqrt(b) - sqrt(a);
  }
  float inBox(vec2 p, vec2 c, vec2 h, float s) { vec2 d = abs(p - c) - h; return 1.0 - smoothstep(-s, s, max(d.x, d.y)); }
  void main() {
    vec3 eye = vPos - cameraPosition;
    float dist = length(eye);
    vec3 dir = eye / dist;
    vec2 p = vPos.xz;
    float t = uPaintTime;
    float r = length(p);
    float near = exp(-dist * 0.016);
    vec2 swell = vec2(pNoise(p * 0.32 + vec2(t * 0.22, t * 0.15)), pNoise(p.yx * 0.32 - vec2(t * 0.18, t * 0.2))) - 0.5;
    float ringed = 0.0; // light and dark side of the rings running over the water
    vec2 push = vec2(0.0);
    if (r < 20.0) for (int i = 0; i < RIPPLES; i++) {
      float age = (t - uRipples[i].z) / RIPPLE_LIFE;
      if (age < 0.0 || age > 1.0) continue;
      vec2 away = p - uRipples[i].xy;
      float d = length(away);
      float big = uRipples[i].w;
      float front = 0.14 + (1.2 + 1.5 * big) * (1.0 - (1.0 - age) * (1.0 - age));
      float w = 0.045 + 0.05 * age;
      float fade = (1.0 - age) * big;
      float h = (exp(-pow((d - front) / w, 2.0)) + 0.6 * exp(-pow((d - front * 0.62) / w, 2.0)) * step(0.12, age)) * fade;
      ringed = max(ringed, h);
      push += away / max(d, 0.05) * h;
    }
    vec2 bed = p + swell * 1.6 - push * 0.5;
    float ring0 = 1.0 - smoothstep(12.5, 20.0, r); // the duelling water: deeper and quieter than the rest
    // Depth in steps, like washes laid over each other
    float depth = smoothstep(17.0, 150.0, r + (pNoise(p * 0.045) - 0.5) * 60.0 + (pNoise(p * 0.17 + 7.0) - 0.5) * 9.0);
    float hem = 1e3;
    float bank = 1e3;
    for (int i = 0; i < ROCKS; i++) {
      float away = distance(p, uRocks[i].xy);
      hem = min(hem, away - uRocks[i].z);
      bank = min(bank, away / uRocks[i].z);
    }
    depth = mix(depth, 0.62 + (pNoise(bed * 0.16 + 5.0) - 0.5) * 0.8, ring0);
    depth = min(depth, smoothstep(0.8, 3.4, bank) * 0.9 + 0.08);
    vec3 col = vec3(0.30, 0.74, 0.58);
    col = mix(col, vec3(0.125, 0.65, 0.61), pStep(0.07, depth, 0.03));
    col = mix(col, vec3(0.05, 0.56, 0.64), pStep(0.24, depth, 0.03));
    col = mix(col, vec3(0.055, 0.49, 0.65), pStep(0.56, depth, 0.03));
    col = mix(col, vec3(0.035, 0.36, 0.57), pStep(0.84, depth, 0.03));
    // Coral heads and weed on the sand
    float shallow = (1.0 - smoothstep(0.25, 0.75, depth)) * (1.0 - 0.75 * ring0);
    float reef = pNoise(bed * 0.34 + 3.0) * 0.6 + pNoise(bed * 1.05) * 0.4;
    float kind = pNoise(bed * 0.11 + 40.0);
    vec3 coral = kind > 0.56 ? vec3(0.50, 0.17, 0.20) : kind > 0.42 ? vec3(0.04, 0.30, 0.28) : vec3(0.46, 0.36, 0.10);
    float heads = pStep(0.60, reef, 0.02);
    col = mix(col, mix(coral, col, 0.42), heads * shallow * 0.75);
    col = mix(col, mix(coral * 1.35, col, 0.4), pStep(0.70, reef, 0.02) * shallow * 0.6);
    // Crest of the sunken shrine: a whirlpool of three waves inside two rings
    if (r < 8.0) {
      vec2 e = p + swell * 0.45 - push * 0.3;
      float er = length(e);
      float ex = max(fwidth(r), 0.01) * 1.5;
      float arm = fract((atan(e.y, e.x) + log(max(er, 0.08)) * 1.55) / 6.2831853 * 3.0);
      float blade = 1.0 - smoothstep(-ex, ex, (abs(arm - 0.74) - 0.22) * er * 2.0944);
      float crestIn = blade * smoothstep(0.3, 0.3 + ex, er) * (1.0 - smoothstep(2.6, 2.6 + ex, er));
      crestIn = max(crestIn, 1.0 - smoothstep(0.05, 0.05 + ex, abs(er - 2.95)));
      crestIn = max(crestIn, 1.0 - smoothstep(0.07, 0.07 + ex, abs(er - 6.8)));
      col = mix(col, vec3(0.36, 0.80, 0.76), crestIn * 0.42);
    }
    // The gate and the sky upside down in the swell
    vec3 up = vec3(dir.x + swell.x * 0.10 + push.x * 0.12, max(-dir.y, 0.004) + abs(swell.y) * 0.05 + abs(push.y) * 0.1, dir.z);
    float graze = pow(1.0 - clamp(-dir.y, 0.0, 1.0), 5.0);
    vec3 sky = panorama(up);
    float bands = pNoise(p * vec2(0.35, 1.15) + vec2(t * 0.2, t * 0.5)) * 0.6 + pNoise(p * vec2(0.9, 2.6) - vec2(t * 0.24, t * 0.4)) * 0.4;
    col = mix(col, sky, graze * (0.05 + 0.34 * pStep(0.54, bands, 0.05)));
    if (dir.z < -0.02 && p.y > GATE_Z) {
      float k = (GATE_Z - p.y) / dir.z;
      vec2 hit = vec2(p.x + dir.x * k + (bands - 0.5) * (2.2 + k * 0.05), max(-dir.y, 0.0) * k + (swell.y + (bands - 0.5)) * 1.1);
      float s = 0.06 + k * 0.004;
      float gate = max(inBox(vec2(abs(hit.x), hit.y), vec2(GATE_LEG, 5.5), vec2(GATE_R, 6.5), s), inBox(hit, vec2(0.0, 9.6), vec2(9.4, 0.5), s));
      gate = max(gate, inBox(hit, vec2(0.0, 12.3), vec2(11.4, 0.6), s));
      gate = max(gate, inBox(vec2(abs(hit.x), hit.y), vec2(GATE_LEG, 1.4), vec2(3.4, 0.4), s));
      col = mix(col, vec3(0.62, 0.20, 0.17), gate * (0.35 + 0.4 * pStep(0.45, bands, 0.04)) * smoothstep(2.0, 12.0, r));
    }
    // Net of light in two sizes
    float lace = net(bed * 0.42 + vec2(t * 0.07, 0.0), t * 0.8);
    float line = 1.0 - pStep(0.022 + 0.045 * pNoise(p * 0.6 + t * 0.1), lace, 0.012);
    col = mix(col, vec3(0.80, 0.95, 0.83), line * near * near * (0.22 + 0.30 * shallow) * (1.0 - 0.45 * ring0));
    // Little crests farther out
    float crest = pNoise(p * vec2(0.30, 1.0) + vec2(t * 0.35, t * 0.55)) * 0.6 + pNoise(p * vec2(1.0, 2.8) - vec2(t * 0.3, t * 0.35)) * 0.4;
    col = mix(col, col * 1.22 + 0.03, pStep(0.60, crest, 0.02) * 0.6);
    col = mix(col, vec3(0.93, 0.97, 0.90), pStep(0.755 - 0.03 * depth, crest, 0.015) * smoothstep(24.0, 40.0, r) * 0.8);
    // Foam: one lace that stays, one ring that runs out and thins
    hem = min(hem, abs(r - ROPE_R) + 0.12); // the rope round the ring
    hem = min(hem, (distance(vec2(abs(p.x), p.y), vec2(GATE_LEG, GATE_Z)) - GATE_R - 0.25));
    hem = min(hem, distance(vec2(abs(p.x), abs(p.y - GATE_Z)), vec2(GATE_LEG, 3.0)) - 0.85);
    float ragged = (pNoise(p * 1.25 + vec2(t * 0.24, -t * 0.17)) - 0.5) * 1.25 + (pNoise(p * 3.4 - t * 0.2) - 0.5) * 0.5;
    float lap = 0.5 + 0.5 * sin(t * 0.9 + pNoise(p * 0.18) * 7.0);
    float foam = 1.0 - pStep(0.34 + 0.34 * lap, hem + ragged * 0.55, 0.03);
    float run = fract(t * 0.13 + pNoise(p * 0.12) * 0.7);
    float ring = 1.0 - pStep(0.13 * (1.0 - run), abs(hem - 0.6 - run * 2.9 + ragged * 0.7), 0.025);
    float holes = pStep(0.42, net(p * 1.35 + 5.0, t * 0.5), 0.05);
    foam = max(foam * (1.0 - 0.55 * holes), ring * (1.0 - run) * 0.9);
    float splash = distance(p, uSplash.xy) / max(uSplash.z, 0.01);
    foam = max(foam, uSplash.w * (1.0 - pStep(1.0, splash + ragged * 0.35, 0.05)) * (0.35 + 0.65 * pStep(0.45, crest, 0.03)));
    col = mix(col, vec3(0.95, 0.985, 0.93), foam);
    // Rings and the dimple under each foot
    float lift = pStep(0.2, ringed, 0.04);
    col = mix(col, col * 0.80, pStep(0.05, ringed, 0.02) * (1.0 - lift) * 0.7);
    col = mix(col, vec3(0.86, 0.97, 0.93), lift * min(0.7, 0.22 + ringed * 0.6));
    if (r < 18.0) for (int i = 0; i < 4; i++) {
      float d = distance(p, uFeet[i].xy) + ragged * 0.05;
      float lace2 = (1.0 - pStep(0.035, abs(d - 0.23 - 0.03 * sin(t * 3.0 + float(i))), 0.012)) * uFeet[i].z;
      col = mix(col, vec3(0.93, 0.985, 0.94), lace2 * 0.8);
    }
    // Sun sparkles
    vec3 h = normalize(uSunDir - dir);
    float path = pow(max(h.y, 0.0), 14.0);
    vec2 sg = floor(p * 2.1);
    float tw = pHash(sg + 3.0);
    float star = 1.0 - smoothstep(0.05, 0.20, length(fract(p * 2.1) - 0.5));
    col = mix(col, vec3(1.0, 0.99, 0.92), star * step(0.965 - 0.05 * path, tw) * pow(0.5 + 0.5 * sin(t * 2.2 + tw * 90.0), 4.0) * near);
    vec3 far = panorama(vec3(dir.x, min(dir.y, -0.006), dir.z));
    col = mix(col, far, smoothstep(75.0, 190.0, dist));
    gl_FragColor = vec4(paintToHdr(min(col, vec3(0.80))), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The water is the ground here, a hair under the soles so that marks on the ground lie on top of it. */
const SEA_Y = -0.015;
/** Where the floating rope marks the end of the ring. */
const ROPE_R = ARENA_RADIUS - 0.1;

/** Torii whose crossbeams sweep up at the ends, on two great trunks with four smaller legs. */
function greatGate(): THREE.BufferGeometry {
  const { leg, legR, top } = GATE;
  const parts: THREE.BufferGeometry[] = [];
  const lintel = (w: number, h: number, d: number, y: number, rise: number, hex: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, y + rise);
    shape.quadraticCurveTo(0, y - rise * 0.35, w / 2, y + rise);
    shape.lineTo(w / 2 + h * 0.35, y + rise + h);
    shape.quadraticCurveTo(0, y - rise * 0.35 + h, -w / 2 - h * 0.35, y + rise + h);
    shape.closePath();
    parts.push(tinted(new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 18 }).translate(0, 0, -d / 2), hex));
  };
  for (const s of [-1, 1]) {
    parts.push(
      tinted(new THREE.CylinderGeometry(legR * 0.8, legR * 1.12, top + 2, 18).translate(s * leg, (top - 2) / 2, 0), VERMILION),
      tinted(new THREE.CylinderGeometry(legR * 1.18, legR * 1.3, 2.1, 18).translate(s * leg, 0.1, 0), INK),
      tinted(new THREE.CylinderGeometry(legR * 0.93, legR * 0.93, 0.34, 18).translate(s * leg, top - 1.0, 0), INK),
    );
    for (const f of [-1, 1]) {
      parts.push(
        tinted(new THREE.CylinderGeometry(0.42, 0.52, 7.4, 12).translate(s * leg, 2.6, f * 3.0), VERMILION),
        tinted(new THREE.CylinderGeometry(0.6, 0.66, 1.8, 12).translate(s * leg, 0, f * 3.0), INK),
        tinted(new THREE.ConeGeometry(0.8, 0.5, 4).rotateY(Math.PI / 4).translate(s * leg, 6.5, f * 3.0), INK),
      );
    }
    for (const y of [2.6, 5.0]) parts.push(box(0.42, 0.62, 7.4, s * leg, y, 0, VERMILION));
    parts.push(box(0.9, 1.5, 0.95, s * (leg + 0.2), 9.6 + 1.7, 0, VERMILION));
  }
  parts.push(box(leg * 2 + 5.2, 1.0, 0.72, 0, 9.6, 0, VERMILION), box(1.3, 2.3, 0.6, 0, 11.3, 0, VERMILION), box(1.75, 2.0, 0.34, 0, 11.35, 0.36, INK), box(1.35, 1.6, 0.36, 0, 11.35, 0.4, BRASS), box(1.1, 1.35, 0.38, 0, 11.35, 0.43, INK));
  lintel(21.5, 0.85, 1.3, top - 0.55, 0.75, VERMILION);
  lintel(23.4, 0.62, 1.7, top + 0.32, 0.9, INK);
  lintel(24.4, 0.3, 2.3, top + 0.94, 0.98, 0x54707a);
  return mergeGeometries(parts)!;
}

/** Tapered cord wound round a post, with folded paper streamers. */
function shimenawa(r: number, y: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const turns = 22;
  const pts = Array.from({ length: 67 }, (_, i) => {
    const a = (i / 66) * Math.PI * 2;
    const w = a * turns;
    return new THREE.Vector3(Math.cos(a) * (r + 0.03 * Math.cos(w)), y + 0.03 * Math.sin(w) - 0.05 * Math.sin(a), Math.sin(a) * (r + 0.03 * Math.cos(w)));
  });
  parts.push(tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 66, 0.1, 6), 0xe4d3a2));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    for (let k = 0; k < 3; k++) {
      parts.push(box(0.17, 0.2, 0.015, (k % 2 ? 0.07 : -0.03), y - 0.2 - k * 0.17, 0, 0xf6f1e2).translate(0, 0, r + 0.12).rotateY(a));
    }
  }
  return parts;
}

/** Six-sided stone lantern of about the pillar's height, standing on y = 0. */
function stoneLantern(shaft: number): { stone: THREE.BufferGeometry[]; panes: THREE.BufferGeometry; lamp: number } {
  const stone: THREE.BufferGeometry[] = [];
  const hex6 = (r0: number, r1: number, h: number, y: number, c: number) => stone.push(tinted(new THREE.CylinderGeometry(r0, r1, h, 6).toNonIndexed().translate(0, y + h / 2, 0), c));
  hex6(0.86, 1.02, 0.34, 0, WORN);
  hex6(0.6, 0.8, 0.24, 0.34, SAND);
  stone.push(tinted(new THREE.CylinderGeometry(0.34, 0.42, shaft - 0.35, 14).translate(0, 0.58 + (shaft - 0.35) / 2, 0), SAND));
  stone.push(tinted(new THREE.TorusGeometry(0.4, 0.07, 6, 14).rotateX(Math.PI / 2).translate(0, 0.58 + shaft * 0.42, 0), WORN));
  const y = 0.58 + shaft - 0.35;
  hex6(0.86, 0.42, 0.34, y, SAND);
  hex6(0.86, 0.86, 0.12, y + 0.34, WORN);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    stone.push(box(0.13, 0.66, 0.13, Math.sin(a) * 0.56, y + 0.79, Math.cos(a) * 0.56, WORN));
  }
  const panes = new THREE.CylinderGeometry(0.5, 0.5, 0.64, 6).translate(0, y + 0.78, 0);
  // Roof with corners curling up
  const roof = new THREE.ConeGeometry(1.24, 0.72, 6, 5);
  const pos = roof.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i)) / 1.24;
    pos.setY(i, pos.getY(i) - Math.sin(r * Math.PI) * 0.13 + Math.pow(r, 5) * 0.16);
  }
  const top = roof.toNonIndexed().translate(0, y + 1.42, 0);
  top.computeVertexNormals();
  const tiles = tinted(top, WORN);
  const col = tiles.getAttribute('color') as THREE.BufferAttribute;
  const moss = new THREE.Color(MOSS);
  for (let i = 0; i < col.count; i += 3) if ((i * 7) % 11 < 5) for (let k = 0; k < 3; k++) col.setXYZ(i + k, moss.r, moss.g, moss.b);
  stone.push(tiles, tinted(new THREE.SphereGeometry(0.19, 10, 8).scale(1, 1.25, 1).translate(0, y + 1.86, 0), SAND));
  return { stone, panes, lamp: y + 0.8 };
}

function sailboat(hull: number, sail: number, stripe: number): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(1.15, 0.7, 1.1, 16, 1).scale(3.1, 1, 1);
  const pos = body.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + Math.pow(Math.abs(pos.getX(i)) / 3.5, 2.4) * 0.75);
  body.computeVertexNormals();
  const cloth = (pts: [number, number][], z: number, hex: number) => {
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ShapeGeometry(shape, 8);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, z);
    return tinted(g, hex);
  };
  return mergeGeometries([
    tinted(body.translate(0, 0.45, 0), hull),
    tinted(new THREE.CylinderGeometry(0.07, 0.1, 9, 6).translate(0.35, 5, 0), 0x8a5b3c),
    cloth([[0.2, 1.7], [0.2, 9.1], [-1.4, 5.4], [-3.4, 1.9]], 0.05, sail),
    cloth([[0.2, 3.4], [0.2, 4.5], [-2.0, 4.5], [-2.65, 3.4]], 0.09, stripe),
    cloth([[0.2, 3.4], [0.2, 4.5], [-2.0, 4.5], [-2.65, 3.4]], 0.01, stripe),
    cloth([[0.65, 1.8], [0.55, 8.2], [3.5, 1.7]], -0.03, 0xfaf4e2),
  ])!;
}

/** A whale lying on a circle, so that turning the circle carries it out of the water and back. */
function whale(radius: number): THREE.BufferGeometry {
  const along = 26;
  const around = 12;
  const arc = 1.55;
  const pos: number[] = [];
  const col: number[] = [];
  const back = new THREE.Color(0x35587c);
  const belly = new THREE.Color(0xdce8e4);
  const girth = (s: number) => 1.75 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + Math.pow(s, 0.72) * 0.94)), 0.75) * (1 - 0.35 * s) + 0.13;
  const point = (i: number, j: number): [number[], number] => {
    const s = i / along;
    const a = s * arc;
    const b = (j / around) * Math.PI * 2;
    const r = radius + Math.cos(b) * girth(s) * 0.86;
    return [[Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * girth(s)], Math.cos(b)];
  };
  for (let i = 0; i < along; i++) for (let j = 0; j < around; j++) {
    const [a, u] = point(i, j);
    const [b] = point(i + 1, j);
    const [c, w] = point(i, j + 1);
    const [d] = point(i + 1, j + 1);
    pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    const tone = (u + w) / 2 < -0.45 && i < along * 0.62 ? belly : back;
    for (let k = 0; k < 6; k++) col.push(tone.r, tone.g, tone.b);
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  body.computeVertexNormals();
  const fluke = (s: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.3, 0);
    shape.quadraticCurveTo(0.5, 1.4, 2.0, 3.1);
    shape.quadraticCurveTo(1.35, 1.2, 1.15, 0);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false, curveSegments: 8 });
    // Lies flat across the body at the end of the tail
    g.rotateX(s * Math.PI / 2).rotateZ(Math.PI / 2).translate(radius, 0, 0).rotateZ(arc);
    return tinted(g, 0x2f4f72);
  };
  const fin = (s: number) => tinted(new THREE.SphereGeometry(1, 10, 6).scale(0.18, 0.55, 1.9).rotateX(s * -0.5).translate(radius - 0.7, 0, s * 2.4).rotateZ(arc * 0.27), 0x3f678c);
  return mergeGeometries([body, fluke(1), fluke(-1), fin(1), fin(-1)])!;
}

export function buildOcean(kit: StageKit): StageSet {
  const { hider, keep } = kit;
  const set: StageSet = { group: new THREE.Group(), props: [], ownTerrace: true };
  const rnd: Rng = createRng(29);
  const cut = <T extends THREE.Material>(m: T): T => {
    hider.patch(m);
    return keep(m);
  };
  const withUv = (m: THREE.MeshLambertMaterial) => {
    m.defines = { USE_UV: '' };
    return m;
  };

  // ---------------------------------------------------------------- ring of water
  const dressing = cut(paintedMaterial({ vertexColors: true, mottle: 0.1, rim: 0.4 }));
  // Shadows of the fighters and pillars, laid over the sea
  const shade = addMesh(kit, set.group, new THREE.CircleGeometry(ARENA_RADIUS + 4, 64).rotateX(-Math.PI / 2), keep(new THREE.ShadowMaterial({ color: 0x05384f, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
  shade.position.y = -0.006;
  shade.receiveShadow = true;
  shade.renderOrder = -1;
  // Rope on floats from pillar to pillar
  const rope: THREE.BufferGeometry[] = [tinted(new THREE.TorusGeometry(ROPE_R, 0.055, 6, 160).rotateX(Math.PI / 2).translate(0, 0.05, 0), 0xe4d3a2)];
  for (let i = 0; i < 48; i++) {
    const [x, z] = at(i * 7.5, ROPE_R);
    rope.push(tinted(new THREE.SphereGeometry(i % 3 ? 0.13 : 0.2, 12, 8).scale(1, 0.85, 1).translate(x, 0.06, z), i % 3 ? 0xf6f1e2 : VERMILION));
  }
  const floats = addMesh(kit, set.group, mergeGeometries(rope)!, dressing);
  const skiff = addMesh(kit, set.group, mergeGeometries([
    tinted(new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(0.72, 0.62, 2.3), 0xc9573f),
    tinted(new THREE.TorusGeometry(1, 0.07, 5, 24).rotateX(Math.PI / 2).scale(0.72, 1, 2.3), 0xf3e6c6),
    ...[-0.9, 0.2, 1.1].map((z) => box(1.25, 0.07, 0.3, 0, -0.1, z, 0xb58a5e)),
  ])!, keep(paintedMaterial({ vertexColors: true, mottle: 0.05, side: THREE.DoubleSide })));

  // ---------------------------------------------------------------- pillars
  const cloth = cut(windblown(withUv(paintedMaterial({
    side: THREE.DoubleSide, mottle: 0.05, rim: 0.15,
    surface: /* glsl */ `
      vec2 wv = vec2(vUv.x, vUv.y * 2.75);
      float d = 1.0;
      vec2 sw = wv * vec2(3.0, 3.0);
      float base = floor((sw.y - 0.5) / 0.25) + 1.0;
      for (int k = 0; k < 3; k++) {
        float line = base + float(k);
        float r = length(vec2(fract(sw.x + 0.5 * mod(line, 2.0)) - 0.5, sw.y - line * 0.25)) * 2.0;
        if (r < 1.0) { d = r; break; }
      }
      float waves = max(pStep(0.78, d, 0.03), pStep(0.36, d, 0.03) * (1.0 - pStep(0.56, d, 0.03)));
      vec3 white = vec3(0.88, 0.86, 0.76);
      vec3 blue = vec3(0.07, 0.30, 0.44);
      // Moon over the sea
      vec2 mq = (vUv - vec2(0.5, 0.70)) * vec2(1.0, 2.75);
      float moon = (1.0 - pStep(0.29, length(mq), 0.006)) * pStep(0.23, length(mq - vec2(0.10, 0.09)), 0.006);
      diffuseColor.rgb = mix(white, vec3(0.75, 0.24, 0.13), moon);
      float low = 1.0 - pStep(0.40, vUv.y + 0.02 * sin(vUv.x * 18.0), 0.004);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(blue, white, waves * 0.85), low);
      diffuseColor.rgb = mix(diffuseColor.rgb, blue, max(pStep(0.462, abs(vUv.x - 0.5), 0.004), pStep(0.975, vUv.y, 0.002)));
    `,
  })), 0.34));
  const solid: THREE.BufferGeometry[] = [];
  const flags: THREE.BufferGeometry[] = [];
  const panes: THREE.BufferGeometry[] = [];
  PILLARS.forEach(({ x, z, turn, tall, shaft }, i) => {
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
    if (tall) {
      const h = shaft + 0.2;
      solid.push(...[
        box(1.6, 0.36, 1.6, 0, 0.18, 0, WORN),
        tinted(new THREE.CylinderGeometry(0.72, 0.8, 0.3, 16).translate(0, 0.5, 0), SAND),
        tinted(new THREE.CylinderGeometry(0.4, 0.5, h, 18).translate(0, 0.5 + h / 2, 0), VERMILION),
        tinted(new THREE.CylinderGeometry(0.55, 0.57, 0.62, 18).translate(0, 0.9, 0), INK),
        tinted(new THREE.TorusGeometry(0.555, 0.04, 6, 18).rotateX(Math.PI / 2).translate(0, 1.22, 0), BRASS),
        tinted(new THREE.CylinderGeometry(0.46, 0.46, 0.4, 18).translate(0, 0.4 + h - 0.1, 0), INK),
        tinted(new THREE.TorusGeometry(0.46, 0.035, 6, 18).rotateX(Math.PI / 2).translate(0, 0.4 + h - 0.32, 0), BRASS),
        tinted(new THREE.SphereGeometry(0.4, 16, 10).scale(1, 0.8, 1).translate(0, 0.5 + h + 0.26, 0), BRASS),
        tinted(new THREE.ConeGeometry(0.17, 0.5, 12).translate(0, 0.5 + h + 0.72, 0), BRASS),
        box(0.09, 0.09, 1.0, 0, 4.36, -0.5, INK),
        tinted(new THREE.CylinderGeometry(0.04, 0.04, 1.16, 6).rotateZ(Math.PI / 2).translate(0, 4.36, -0.84), INK),
        ...shimenawa(0.5, 3.0),
      ].map(place));
      flags.push(place(new THREE.PlaneGeometry(1.0, 2.75, 4, 10).rotateY(Math.PI).translate(0, 4.36 - 1.375, -0.86)));
    } else {
      const l = stoneLantern(shaft);
      solid.push(...l.stone.map(place));
      panes.push(place(l.panes));
      hider.attach(i, addHalo(kit, set.group, x, l.lamp, z, 1.7, 0xffb860, 0.12));
    }
  });
  for (const m of [addMesh(kit, set.group, mergeGeometries(solid)!, dressing)]) m.castShadow = m.receiveShadow = true;
  addMesh(kit, set.group, mergeGeometries(flags)!, cloth);
  addMesh(kit, set.group, mergeGeometries(panes)!, cut(paintedMaterial({ color: 0xf8dfa8, emissive: 0xff9a45, emissiveIntensity: 0.25, mottle: 0, rim: 0 })));

  // ---------------------------------------------------------------- the great gate, rocks and pine islets
  const gate = addMesh(kit, set.group, greatGate(), keep(paintedMaterial({ vertexColors: true, mottle: 0.1, rim: 0.45 })));
  gate.position.set(0, SEA_Y, GATE.z);
  const stacks: [number, number, number][] = [
    [41, 23, 1.0], [33, 26.5, 1.7], [-57, 24, 1.2], [79, 27, 1.9], [146, 24.5, 1.4], [-148, 26, 1.8], [-104, 22.5, 0.9],
    [47, 56, 6.2], [-46, 50, 5.2], [-88, 60, 7.0], [122, 52, 5.6], [168, 60, 6.6], [-137, 66, 6.4], [88, 74, 7.5],
  ];
  const parts: THREE.BufferGeometry[] = [];
  // Foam also laps round the pillars of the ring
  const hems: THREE.Vector3[] = PILLARS.map(({ x, z, tall }) => new THREE.Vector3(x, z, tall ? 0.95 : 0.98));
  for (const [a, r, size] of stacks) {
    const [x, z] = at(a, r);
    const big = size > 3;
    parts.push(rock(rnd, 0x9c9a94, big ? 0x8fb865 : 0xb9b4a4).scale(size * 1.15, size * (big ? 0.62 : 0.85), size).rotateY(rnd() * 6).translate(x, SEA_Y + size * (big ? 0.06 : 0.1), z));
    hems.push(new THREE.Vector3(x, z, size * 1.12));
    // Sea stacks leaning beside the islets
    if (big) for (let k = 0; k < 2; k++) {
      const b = rnd() * 6.283;
      const s = size * (0.24 + rnd() * 0.16);
      const [dx, dz] = [Math.cos(b) * size * 1.35, Math.sin(b) * size * 1.35];
      parts.push(rock(rnd, 0x8d8f92, 0x9cc070).scale(s * 0.9, s * 2.1, s * 0.9).rotateZ((rnd() - 0.5) * 0.24).translate(x + dx, SEA_Y + s * 0.5, z + dz));
      hems.push(new THREE.Vector3(x + dx, z + dz, s * 1.05));
    }
  }
  addMesh(kit, set.group, mergeGeometries(parts)!, kit.stone);
  const trees: TreeSpec[] = [];
  const tufts: { x: number; z: number; y: number; size: number; ramp: number }[] = [];
  stacks.filter(([, , size]) => size > 3).forEach(([a, r, size], i) => {
    const [x, z] = at(a, r);
    const crown = SEA_Y + size * 0.36;
    trees.push({ x, z, y: crown, scale: 0.95 + (i % 3) * 0.14, species: 'pine', ramp: i % 2 });
    const [x2, z2] = at(a + 4.4, r + 1.5);
    trees.push({ x: x2, z: z2, y: crown - 0.2, scale: 0.7, species: 'pine', ramp: (i + 1) % 2 });
    if (i % 2) {
      const [x3, z3] = at(a - 4.2, r - 1.2);
      trees.push({ x: x3, z: z3, y: crown - 0.25, scale: 0.62, species: 'maple', ramp: 2 });
    }
    for (let k = 0; k < 16; k++) {
      const b = rnd() * 6.283;
      const d = size * (0.3 + rnd() * 0.55);
      tufts.push({ x: x + Math.cos(b) * d, z: z + Math.sin(b) * d, y: crown - 0.25, size: 0.7 + rnd() * 0.6, ramp: 3 });
    }
  });
  const bark = cut(paintedMaterial({ color: 0x7d5540, mottle: 0.2, rim: 0.3, air: true }));
  addTrees(kit, set, trees, sowGrass(tufts, rnd), [
    [0x1d6a5a, 0x2f8f62, 0x62b566, 0xa8d878],
    [0x1f6f68, 0x349a76, 0x6fc07a, 0xb4e08a],
    [0x3b8a4c, 0x66b24f, 0xa5d25c, 0xdcef86],
    [0x3f8f55, 0x68b25a, 0x9ed068, 0xcfea8c],
  ], 73, bark);

  // ---------------------------------------------------------------- water and what moves on it
  const splash = new THREE.Vector4(0, 0, 1, 0);
  const water = keep(new THREE.ShaderMaterial({
    vertexShader: DISC_VERT,
    fragmentShader: SEA_FRAG,
    defines: { ROCKS: hems.length, RIPPLES, RIPPLE_LIFE: RIPPLE_LIFE.toFixed(2), ROPE_R: ROPE_R.toFixed(2), GATE_Z: GATE.z.toFixed(1), GATE_LEG: GATE.leg.toFixed(2), GATE_R: GATE.legR.toFixed(2) },
    uniforms: { ...paint.uniforms, ...waterUniforms, uRocks: { value: hems }, uSplash: { value: splash } },
  }));
  const sea = addMesh(kit, set.group, new THREE.RingGeometry(0.01, 230, 72, 8).rotateX(-Math.PI / 2), water);
  sea.position.y = SEA_Y;

  const sailMat = keep(paintedMaterial({ vertexColors: true, mottle: 0.04, rim: 0.2, air: true, side: THREE.DoubleSide }));
  const boats = ([[-20, 96, 1.5, 0x8a4a3a, 0xfaf1da, 0xd9503a], [21, 124, 1.7, 0x3f6d8a, 0xfbf3de, 0x3f8fb0], [64, 108, 1.4, 0x9a5b3c, 0xf6dfb4, 0xe08a3c], [150, 92, 1.4, 0x2f6a72, 0xfaf1da, 0xd9503a], [-118, 112, 1.6, 0x8a4a3a, 0xfaf1da, 0x3f8fb0]] as const).map(([a, r, s, hull, sail, stripe], i) => {
    const m = addMesh(kit, set.group, sailboat(hull, sail, stripe), sailMat);
    m.scale.setScalar(s);
    return { m, a, r, k: i * 2.1, way: i % 2 ? 1 : -1 };
  });
  const [wx, wz] = at(-33, 82);
  const jumper = new THREE.Group();
  jumper.position.set(wx, SEA_Y - 6.2, wz);
  jumper.rotation.y = 0.35;
  const body = addMesh(kit, jumper, whale(8.4), keep(paintedMaterial({ vertexColors: true, mottle: 0.05, rim: 0.4, side: THREE.DoubleSide })));
  jumper.scale.setScalar(1.25);
  set.group.add(jumper);
  set.group.add(createFlock(kit, { count: 20, seed: 12, near: 24, far: 62, low: 5, high: 15, size: 0.85, white: 0xfbfaf0, shade: 0x9fcbd2, tips: 0x5b6670 }));

  const berth = new THREE.Vector3(2.4, 0, -ARENA_RADIUS - 6.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), -1.95);
  set.update = (time) => {
    for (const b of boats) {
      const [x, z] = at(b.a + b.way * ((time * 0.16) % 360), b.r);
      b.m.position.set(x, SEA_Y - 0.1 + Math.sin(time * 0.8 + b.k) * 0.14, z);
      // Bow along the course, heeling a little
      b.m.rotation.set(Math.sin(time * 0.6 + b.k) * 0.04 - 0.07 * b.way, -THREE.MathUtils.degToRad(b.a + b.way * time * 0.16) + (b.way > 0 ? 0 : Math.PI), Math.sin(time * 0.7 + b.k) * 0.035);
    }
    floats.position.y = Math.sin(time * 1.3) * 0.02;
    skiff.position.set(berth.x, SEA_Y + 0.22 + Math.sin(time * 1.1) * 0.05, berth.z);
    skiff.rotation.set(Math.sin(time * 0.9) * 0.03, -1.95 + Math.sin(time * 0.3) * 0.05, Math.sin(time * 1.2) * 0.05);
    // One leap every 27 seconds
    const leap = ((time + 19) % 27) / 7;
    body.visible = leap < 1;
    body.rotation.z = THREE.MathUtils.lerp(3.5, -1.75, leap);
    const inWater = Math.exp(-Math.pow((leap - 0.22) * 6, 2)) + Math.exp(-Math.pow((leap - 0.76) * 9, 2));
    splash.set(wx, wz, 9 + leap * 4, Math.min(1, inWater));
  };
  set.update(0);
  return set;
}
