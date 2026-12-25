import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA_RADIUS } from '../types';
import { addBoulders } from './boulders';
import { addMesh, addSolid, at, block, PILLARS, StageKit, StageSet, stoneLantern, tinted, TINT, turned } from './stageKit';
import { addHalo, clothMaterial, createFlock } from './stageLife';
import { addTorii } from './torii';
import { addWater } from './water';

/** Level of the sea: the fighters' soles just touch it. */
const SEA_Y = -0.02;
const ROPE_R = ARENA_RADIUS - 0.35;
/** The great gate stands in the open water, and the sea mirrors it, so both use these numbers. */
const GATE = { z: -43, leg: 6.4, legR: 0.95, top: 13.2 };

/** Rice-straw rope: three strands laid round each other. */
function rope(points: THREE.Vector3[], radius: number, turnsPerMetre: number, closed: boolean): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3(points, closed);
  const steps = Math.round(path.getLength() * turnsPerMetre * 5);
  const frames = path.computeFrenetFrames(steps, closed);
  const strands = [0, 1, 2].map((k) => {
    const wound = Array.from({ length: closed ? steps : steps + 1 }, (_, i) => {
      const a = (i / steps) * Math.round(path.getLength() * turnsPerMetre) * Math.PI * 2 + (k / 3) * Math.PI * 2;
      return path.getPointAt(i / steps).addScaledVector(frames.normals[i], Math.cos(a) * radius * 0.5).addScaledVector(frames.binormals[i], Math.sin(a) * radius * 0.5);
    });
    return tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wound, closed), steps, radius * 0.56, 5, closed), TINT.rope);
  });
  return mergeGeometries(strands)!;
}

export function buildOcean(kit: StageKit): StageSet {
  const { hider, keep, materials } = kit;
  const set: StageSet = { group: new THREE.Group(), props: [], ownTerrace: true };

  // ---------------------------------------------------------------- ring of water
  // Shadows of the fighters and pillars, laid over the sea
  const shade = addMesh(kit, set.group, new THREE.CircleGeometry(ARENA_RADIUS + 4, 64).rotateX(-Math.PI / 2), keep(new THREE.ShadowMaterial({ color: 0x04161c, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
  shade.position.y = -0.006;
  shade.receiveShadow = true;
  // Rope on floats from pillar to pillar
  const circle = Array.from({ length: 48 }, (_, i) => new THREE.Vector3(...[at(i * 7.5, ROPE_R)].flatMap(([x, z]) => [x, 0.05, z]) as [number, number, number]));
  const floats: THREE.BufferGeometry[] = [rope(circle, 0.05, 2.2, true)];
  for (let i = 0; i < 48; i++) {
    const [x, z] = at(i * 7.5 + 3.75, ROPE_R);
    floats.push(tinted(new THREE.SphereGeometry(i % 6 ? 0.12 : 0.21, 16, 12).scale(1, 0.88, 1).translate(x, 0.05, z), i % 6 ? 0xb9b2a4 : TINT.vermilion));
  }
  const line = addMesh(kit, set.group, mergeGeometries(floats)!, materials.stone);

  // ---------------------------------------------------------------- pillars
  const stones: THREE.BufferGeometry[] = [];
  const posts: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const flags: THREE.BufferGeometry[] = [];
  const panes: THREE.BufferGeometry[] = [];
  PILLARS.forEach(({ x, z, turn, tall, shaft }, i) => {
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate(x, 0, z);
    if (!tall) {
      const l = stoneLantern(shaft, TINT.granite, TINT.graniteDark);
      stones.push(...l.stone.map(place));
      panes.push(place(l.panes));
      hider.attach(i, addHalo(kit, set.group, x, l.lamp, z, 1.7, 0xffa04a, 0.08));
      return;
    }
    const h = shaft + 0.2;
    const band = (r: number, y: number) => turned([[r - 0.03, y - 0.05], [r, y - 0.03], [r, y + 0.03], [r - 0.03, y + 0.05]], 28, TINT.bronze);
    stones.push(...[turned([[0.92, -0.3], [0.9, 0.2], [0.82, 0.32], [0.72, 0.36], [0.7, 0.58], [0.5, 0.62]], 28, TINT.granite)].map(place));
    posts.push(...[
      turned([[0.49, 0.5], [0.47, 1.6], [0.4, 0.4 + h]], 28, TINT.vermilion), turned([[0.5, 0.58], [0.53, 0.6], [0.52, 1.18], [0.49, 1.2]], 28, TINT.ink),
      turned([[0.4, h - 0.1], [0.45, h - 0.08], [0.45, h + 0.42], [0.3, h + 0.46]], 28, TINT.ink), block(0.09, 0.09, 1.0, 0, 4.36, -0.5, TINT.ink, 0.01),
      tinted(new THREE.CylinderGeometry(0.035, 0.035, 1.16, 10).rotateZ(Math.PI / 2).translate(0, 4.36, -0.84), TINT.ink),
    ].map(place));
    // Bronze cap in the shape of an onion, as on temple bridges
    metal.push(...[
      band(0.54, 1.2), band(0.47, h - 0.1),
      turned([[0.47, h + 0.38], [0.5, h + 0.44], [0.3, h + 0.5], [0.28, h + 0.6], [0.38, h + 0.72], [0.4, h + 0.88], [0.3, h + 1.06], [0.1, h + 1.22], [0.02, h + 1.4]], 28, TINT.bronze),
    ].map(place));
    const wound = Array.from({ length: 24 }, (_, k) => new THREE.Vector3(Math.cos((k / 24) * 6.2832) * 0.51, 3.0 - 0.05 * Math.sin((k / 24) * 6.2832), Math.sin((k / 24) * 6.2832) * 0.51));
    stones.push(place(rope(wound, 0.09, 3, true)));
    flags.push(place(new THREE.PlaneGeometry(1.0, 2.75, 14, 12).rotateY(Math.PI).translate(0, 4.36 - 1.375, -0.86)));
  });
  addSolid(kit, set.group, mergeGeometries(stones)!, materials.stone);
  addSolid(kit, set.group, mergeGeometries(posts)!, materials.lacquer);
  addMesh(kit, set.group, mergeGeometries(metal)!, materials.bronze);
  addMesh(kit, set.group, mergeGeometries(panes)!, materials.paper);
  const banners = addMesh(kit, set.group, mergeGeometries(flags)!, keep(clothMaterial(hider, 0.3, /* glsl */ `
    // Indigo dye with waves left white
    vec2 wv = vec2(vClothUv.x, vClothUv.y * 2.75);
    vec2 sw = wv * 3.0;
    float base = floor((sw.y - 0.5) / 0.25) + 1.0;
    float d = 1.0;
    for (int k = 0; k < 3; k++) {
      float line = base + float(k);
      float r = length(vec2(fract(sw.x + 0.5 * mod(line, 2.0)) - 0.5, sw.y - line * 0.25)) * 2.0;
      if (r < 1.0) { d = r; break; }
    }
    float waves = max(edge(0.80, d), edge(0.42, d) * (1.0 - edge(0.58, d)));
    float moon = 1.0 - edge(0.27, length((vClothUv - vec2(0.5, 0.70)) * vec2(1.0, 2.75)));
    float white = max(moon, waves * (1.0 - edge(0.42, vClothUv.y)));
    albedo = mix(vec3(0.030, 0.058, 0.110), vec3(0.52, 0.51, 0.46), white * 0.9);
  `)));
  banners.castShadow = true;

  // ---------------------------------------------------------------- the great gate and the rocks
  addTorii(kit, set.group, GATE.z, { leg: GATE.leg, legR: GATE.legR, top: GATE.top, braced: true, foot: -0.6 });
  const rocks = addBoulders(kit, set, [
    [41, 24, 1.3], [33, 28, 2.1], [-57, 25, 1.5], [79, 28, 2.2], [146, 26, 1.7], [-148, 27, 2.1], [-104, 24, 1.2], [168, 40, 3.4], [-34, 60, 5.2], [62, 58, 5],
  ], SEA_Y, 0x86807a, 'albedo = mix(albedo, vec3(0.32, 0.30, 0.27) * texel * 2.0, 0.6 * up * smoothstep(0.5, 0.7, sFbm(at.xz * 1.1)));', 29);
  const legs = [-1, 1].flatMap((s) => [-3, 0, 3].map((z) => new THREE.Vector3(s * GATE.leg, GATE.z + z, z ? 0.55 : GATE.legR * 1.15)));

  addWater(kit, set, SEA_Y, 0.01, {
    waves: 0.42, deep: [0.004, 0.030, 0.040], bed: [0.42, 0.36, 0.26], clear: 4.2, trodden: true,
    hems: [...PILLARS.map(({ x, z }) => new THREE.Vector3(x, z, 0.92)), ...rocks, ...legs],
    // A sand bank under the ring, falling away towards the open sea
    depth: `depth = 0.55 + 0.35 * sNoise(p * 0.2) + 5.5 * smoothstep(13.0, 46.0, r + (sNoise(p * 0.07) - 0.5) * 11.0);
    depth = min(depth, 0.12 + max(hem, 0.0) * 0.9);`,
    reflect: `if (up.z < -0.05 && p.y > ${GATE.z.toFixed(1)}) {
      vec2 hit = vec2(p.x, 0.0) + up.xy * ((${GATE.z.toFixed(1)} - p.y) / up.z);
      float ax = abs(hit.x);
      float soft = 0.05 + dist * 0.004 + 0.55 * exp(-dist * 0.05);
      float post = 1.0 - smoothstep(${GATE.legR.toFixed(2)} - soft, ${GATE.legR.toFixed(2)} + soft, abs(ax - ${GATE.leg.toFixed(2)}));
      float beam = (1.0 - smoothstep(0.5 - soft, 0.5 + soft, abs(hit.y - ${(GATE.top * 0.73).toFixed(2)}))) * step(ax, ${(GATE.leg + 2.6).toFixed(2)});
      float roof = (1.0 - smoothstep(0.9 - soft, 0.9 + soft, abs(hit.y - ${(GATE.top + 0.15).toFixed(2)} - ax * ax * 0.006))) * step(ax, ${(GATE.leg + 5).toFixed(2)});
      float gate = max(max(post, beam) * step(hit.y, ${GATE.top.toFixed(2)}), roof);
      mirror = mix(mirror, vec3(0.38, 0.035, 0.014) * (uSkyLight * 0.5 + uSunLight * 0.05) * mix(1.0, 0.25, roof), gate);
    }`,
  });
  set.group.add(createFlock(kit, { count: 9, seed: 12, near: 34, far: 70, low: 9, high: 18, size: 0.55 }));

  set.update = (time) => {
    line.position.y = Math.sin(time * 1.3) * 0.02;
  };
  return set;
}
