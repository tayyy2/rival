import * as THREE from 'three';

/** Shared look development for ultimates, finishers and combat particles. Everything outputs premultiplied HDR. */

const NOISE_SIZE = 128;

function tileNoise(cells: number, seed: number): (u: number, v: number) => number {
  const grid = new Float32Array(cells * cells);
  let s = seed;
  for (let i = 0; i < grid.length; i++) {
    s = (s * 16807) % 2147483647;
    grid[i] = s / 2147483647;
  }
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = (x - x0) ** 2 * (3 - 2 * (x - x0));
    const fy = (y - y0) ** 2 * (3 - 2 * (y - y0));
    const at = (ix: number, iy: number) => grid[(ix % cells) + (iy % cells) * cells];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return top + (low - top) * fy;
  };
}

/** Tileable fractal noise: R and G are independent billows, B is ridged. */
function createNoiseTexture(): THREE.DataTexture {
  const octaves = [0, 1, 2].map((c) => [4, 8, 16, 32].map((n, o) => tileNoise(n, 1013 + c * 977 + o * 131)));
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      const i = (y * NOISE_SIZE + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        let amp = 0.52;
        for (const layer of octaves[c]) {
          const n = layer(x / NOISE_SIZE, y / NOISE_SIZE);
          sum += amp * (c === 2 ? 1 - Math.abs(n * 2 - 1) : n);
          amp *= 0.52;
        }
        data[i + c] = Math.min(255, sum * 255);
      }
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

type Branch = { x: number; y: number; dir: number; width: number; length: number };

/** Jagged forking lines, packed as R = crack, G = heat glow around it, B = scorched or dusty halo. */
function createCrackTexture(kind: 'radial' | 'line', seed: number): THREE.DataTexture {
  const w = kind === 'radial' ? 512 : 256;
  const h = kind === 'radial' ? 512 : 1024;
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lines: { pts: [number, number][]; width: number }[] = [];
  const grow = (b: Branch, depth: number) => {
    const pts: [number, number][] = [[b.x, b.y]];
    let { x, y, dir } = b;
    const steps = Math.max(3, Math.round(b.length / 17));
    for (let i = 0; i < steps; i++) {
      dir += (rnd() - 0.5) * 0.95;
      dir += (b.dir - dir) * 0.42;
      x += Math.cos(dir) * 17;
      y += Math.sin(dir) * 17;
      pts.push([x, y]);
      if (depth < 3 && rnd() < (depth === 0 ? 0.42 : 0.24)) {
        const turn = (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.7);
        grow({ x, y, dir: dir + turn, width: b.width * 0.55, length: (b.length - i * 17) * (0.3 + rnd() * 0.35) }, depth + 1);
      }
    }
    lines.push({ pts, width: b.width });
  };
  if (kind === 'radial') {
    for (let i = 0; i < 9; i++) {
      grow({ x: w / 2, y: h / 2, dir: (i / 9) * Math.PI * 2 + rnd() * 0.4, width: 6 + rnd() * 3, length: 175 + rnd() * 60 }, 0);
    }
  } else {
    grow({ x: w / 2, y: 8, dir: Math.PI / 2, width: 13, length: h - 60 }, 0);
    grow({ x: w / 2 - 6, y: 60, dir: Math.PI / 2 + 0.07, width: 6, length: h * 0.55 }, 1);
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const paint = (passes: [number, number][]) => {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    for (const [grow_, alpha] of passes) {
      for (const l of lines) {
        g.strokeStyle = `rgba(255,255,255,${alpha})`;
        for (let i = 1; i < l.pts.length; i++) {
          g.lineWidth = l.width * (1 - (0.8 * i) / l.pts.length) * (grow_ < 1 ? grow_ : 1) + (grow_ > 1 ? grow_ : 0);
          g.beginPath();
          g.moveTo(...l.pts[i - 1]);
          g.lineTo(...l.pts[i]);
          g.stroke();
        }
      }
    }
    return g.getImageData(0, 0, w, h).data;
  };
  const core = paint([[1, 0.55], [0.6, 0.8]]).slice();
  const glow = paint([[30, 0.05], [18, 0.09], [9, 0.18], [3, 0.35]]).slice();
  const halo = paint([[90, 0.022], [56, 0.035], [30, 0.06]]);
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = core[i];
    data[i + 1] = glow[i];
    data[i + 2] = halo[i];
    data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface VfxTextures {
  noise: THREE.DataTexture;
  crackRadial: THREE.DataTexture;
  crackLine: THREE.DataTexture;
}

let shared: VfxTextures | null = null;

/** Built once per page and kept: a rebuilt engine reuses them. */
export function vfxTextures(): VfxTextures {
  shared ??= {
    noise: createNoiseTexture(),
    crackRadial: createCrackTexture('radial', 7),
    crackLine: createCrackTexture('line', 23),
  };
  return shared;
}

function hdrMaterial(
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform>,
  side: THREE.Side = THREE.DoubleSide,
  defines: Record<string, string> = {}
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    defines,
    side,
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
  });
}

const VOLUME_VERT = /* glsl */ `
  varying vec3 vObj;
  varying vec3 vCam;
  varying float vWorldY;
  varying float vDepth;
  void main() {
    vObj = position;
    vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    vWorldY = (modelMatrix * vec4(position, 1.0)).y;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/**
 * Glowing gas inside a unit sphere (or a unit cylinder along +Y), marched a few steps along the view ray.
 * The density comes from the real thickness, so edges melt away instead of showing the mesh outline.
 */
const VOLUME_FRAG = /* glsl */ `
  varying vec3 vObj;
  varying vec3 vCam;
  varying float vWorldY;
  varying float vDepth;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform float uPower;
  uniform float uCore;
  uniform float uSmoke;
  uniform float uTime;
  uniform float uTurbulence;
  uniform vec2 uGrain;
  uniform float uFlow;
  void main() {
    vec3 rd = normalize(vObj - vCam);
    #ifdef SHAFT
      float a = dot(rd.xz, rd.xz);
      float b = dot(vCam.xz, rd.xz);
      float c = dot(vCam.xz, vCam.xz) - 1.0;
      float h = b * b - a * c;
      if (h <= 0.0 || a < 1e-5) discard;
      h = sqrt(h);
      float t0 = max(0.0, (-b - h) / a);
      float t1 = (-b + h) / a;
    #else
      float b = dot(vCam, rd);
      float h = b * b - dot(vCam, vCam) + 1.0;
      if (h <= 0.0) discard;
      h = sqrt(h);
      float t0 = max(0.0, -b - h);
      float t1 = -b + h;
    #endif
    float sum = 0.0;
    float hot = 0.0;
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 4; i++) {
      vec3 p = vCam + rd * mix(t0, t1, (float(i) + jitter) / 4.0);
      #ifdef SHAFT
        float r2 = dot(p.xz, p.xz);
        float ends = smoothstep(0.0, 0.03, p.y) * smoothstep(1.0, 0.45, p.y);
        if (p.y < 0.0 || p.y > 1.0) ends = 0.0;
        vec2 around = vec2(atan(p.x, p.z) * 0.318 * uGrain.x, p.y * uGrain.y - uTime * uFlow);
      #else
        float r2 = dot(p, p);
        float ends = 1.0;
        vec2 around = vec2((p.x + p.z * 0.7) * uGrain.x, p.y * uGrain.y - uTime * uFlow);
      #endif
      float shell = max(0.0, 1.0 - r2);
      float n = textureLod(tNoise, around, 0.0).r * 0.65 + textureLod(tNoise, around * 2.3 + vec2(p.z * 0.4, uTime * 0.21), 0.0).g * 0.6;
      #ifdef SHAFT
        shell *= sqrt(shell);
      #endif
      float d = shell * shell * mix(1.0, smoothstep(0.35, 0.95, n + shell * 0.35) * 1.7, uTurbulence) * ends;
      sum += d;
      hot += pow(shell, 7.0) * ends;
    }
    #ifdef SHAFT
      float thickness = min(1.0, sqrt(max(0.0, h * h / max(a, 1e-5))));
    #else
      float thickness = h;
    #endif
    sum *= thickness / 4.0;
    hot *= thickness / 4.0;
    float near = smoothstep(0.25, 1.3, vDepth) * smoothstep(0.0, 0.18, vWorldY + 0.05);
    vec3 light = (uColor * sum * 2.4 + mix(uColor, vec3(1.0), 0.72) * hot * uCore * 3.0) * uPower * near;
    gl_FragColor = vec4(light, clamp(sum * uSmoke * near, 0.0, 0.92));
  }
`;

export function createVolumeMaterial(shaft = false): THREE.ShaderMaterial {
  return hdrMaterial(
    VOLUME_VERT,
    VOLUME_FRAG,
    {
      tNoise: { value: vfxTextures().noise },
      uColor: { value: new THREE.Color(1, 1, 1) },
      uPower: { value: 1 },
      uCore: { value: 1 },
      uSmoke: { value: 0 },
      uTime: { value: 0 },
      uTurbulence: { value: 1 },
      uGrain: { value: new THREE.Vector2(0.5, 0.5) },
      uFlow: { value: 1 },
    },
    THREE.FrontSide,
    shaft ? { SHAFT: '' } : {}
  );
}

const STREAK_VERT = /* glsl */ `
  attribute vec3 aStreak; // age 0..1, position along the blade 0..1, edge fade
  varying vec3 vStreak;
  varying float vDepth;
  void main() {
    vStreak = aStreak;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/** Air torn open by a blade: a burning leading edge that frays into streaks. */
const STREAK_FRAG = /* glsl */ `
  varying vec3 vStreak;
  varying float vDepth;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform float uPower;
  uniform float uSeed;
  uniform float uErode;
  uniform vec2 uGrain;
  void main() {
    float age = vStreak.x;
    float along = vStreak.y;
    float fine = texture2D(tNoise, vec2(age * uGrain.x + uSeed, along * uGrain.y + uSeed * 1.7)).r;
    float broad = texture2D(tNoise, vec2(age * uGrain.x * 0.4 - uSeed, along * uGrain.y * 0.3)).g;
    float live = clamp(1.0 - age, 0.0, 1.0);
    float body = smoothstep(uErode + age * 0.55, uErode + age * 0.55 + 0.4, fine * 0.75 + broad * 0.45) * live * live;
    float edge = pow(live, 14.0) * 1.6;
    float a = (body * 0.75 + edge) * vStreak.z * smoothstep(0.3, 1.4, vDepth);
    vec3 col = mix(uColor, vec3(1.0), clamp(edge * 0.75 + body * live * 0.25, 0.0, 0.9));
    gl_FragColor = vec4(col * a * uPower, a * 0.12);
  }
`;

export function createStreakMaterial(): THREE.ShaderMaterial {
  return hdrMaterial(STREAK_VERT, STREAK_FRAG, {
    tNoise: { value: vfxTextures().noise },
    uColor: { value: new THREE.Color(1, 1, 1) },
    uPower: { value: 1 },
    uSeed: { value: 0 },
    uErode: { value: 0.15 },
    uGrain: { value: new THREE.Vector2(0.5, 2) },
  });
}

const SLASH_VERT = /* glsl */ `
  attribute vec2 aSlash; // age 0..1, across 0 (towards the hilt)..1 (tip)
  varying vec2 vSlash;
  varying float vDepth;
  void main() {
    vSlash = aSlash;
    vec4 mv = viewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/** The way of a blade: white at the tip and at the blade itself, torn into thin lines behind it. */
const SLASH_FRAG = /* glsl */ `
  varying vec2 vSlash;
  varying float vDepth;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uSeed;
  void main() {
    // Multisampling can read a little past the mesh
    float age = clamp(vSlash.x, 0.0, 1.0);
    float live = 1.0 - age;
    float v = clamp(vSlash.y, 0.0, 1.0);
    float lines = texture2D(tNoise, vec2(age * 0.35 + uSeed, v * 1.9 + uSeed * 3.0)).r;
    float body = smoothstep(age * 0.75, age * 0.75 + 0.3, lines * (0.35 + 0.65 * v)) * live;
    float rimAt = 1.0 - v;
    float rim = exp(-rimAt * rimAt * 260.0 / (0.25 + live)) * live * sqrt(live);
    float side = smoothstep(0.0, 0.35, v) * smoothstep(0.0, 0.02, rimAt);
    float a = clamp(body * 0.85 * side + rim * 0.95, 0.0, 1.0) * uOpacity * smoothstep(0.4, 1.6, vDepth);
    vec3 c = mix(uColor, vec3(1.0), clamp(rim * 0.85 + body * live * v * 0.2, 0.0, 0.92));
    gl_FragColor = vec4(c * a * (1.0 + 0.7 * rim), a * 0.75);
  }
`;

export function createSlashMaterial(): THREE.ShaderMaterial {
  return hdrMaterial(SLASH_VERT, SLASH_FRAG, {
    tNoise: { value: vfxTextures().noise },
    uColor: { value: new THREE.Color(1, 1, 1) },
    uOpacity: { value: 0 },
    uSeed: { value: 0 },
  });
}

/** Painted star where a blow lands, with the cut running through it. Small, and gone in a sixth of a second. */
const IMPACT_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uAge;
  uniform float uSeed;
  uniform float uCut;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float turn = atan(p.y, p.x) / 6.2831853 + 0.5;
    float ray = turn * 13.0 + uSeed * 7.0;
    float far = fract(sin((mod(floor(ray), 13.0) + 1.0) * (12.9 + uSeed * 9.0)) * 4375.5);
    float spike = pow(1.0 - abs(fract(ray) * 2.0 - 1.0), 1.6);
    float grow = 1.0 - pow(1.0 - uAge, 4.0);
    float reach = (0.16 + (0.22 + 0.6 * far) * spike) * (0.45 + 0.55 * grow);
    float px = fwidth(r) * 1.2;
    float star = smoothstep(-px, px, reach - r) * smoothstep(-px, px, r - reach * 1.05 * smoothstep(0.25, 1.0, uAge));
    float core = smoothstep(-px, px, reach * 0.62 - r);
    float width = 0.05 * (1.0 - p.x * p.x) * (1.0 - uAge) * uCut;
    float cut = smoothstep(-px, px, width - abs(p.y)) * step(0.001, width);
    float a = max(star, cut) * smoothstep(1.0, 0.7, uAge);
    vec3 c = mix(uColor, vec3(1.0, 0.98, 0.92), max(core, cut));
    gl_FragColor = vec4(c * a * 1.25, a * 0.9);
  }
`;

export function createImpactMaterial(): THREE.ShaderMaterial {
  return hdrMaterial(FLAT_VERT, IMPACT_FRAG, {
    uColor: { value: new THREE.Color(1, 1, 1) },
    uAge: { value: 0 },
    uSeed: { value: 0 },
    uCut: { value: 1 },
  });
}

const FLAT_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Broken ground: cracks race outwards white-hot, then cool to a dark scar. */
const CRACK_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tNoise;
  uniform sampler2D tCrack;
  uniform vec3 uColor;
  uniform float uHeat;
  uniform float uScar;
  uniform float uGrow;
  uniform float uRadial;
  void main() {
    vec3 m = texture2D(tCrack, vUv).rgb;
    vec2 q = vUv - 0.5;
    float reach = mix(vUv.y, length(q) * 2.0, uRadial);
    float n = texture2D(tNoise, vUv * 2.7).r;
    float open = smoothstep(uGrow, uGrow - 0.14, reach + (n - 0.5) * 0.12);
    float rim = mix(smoothstep(0.5, 0.2, abs(q.x)), smoothstep(0.5, 0.34, length(q)), uRadial) * smoothstep(1.0, 0.86, reach);
    float core = m.r * open;
    float glow = m.g * open * (0.55 + n * 0.8);
    // Hottest where it opened first
    float hot = uHeat * mix(1.15, 0.45, reach);
    vec3 fire = mix(uColor, vec3(1.0, 0.94, 0.86), clamp(core * hot * hot * 0.6, 0.0, 0.7));
    vec3 light = fire * (core * 2.8 + glow * 0.6) * hot;
    float scar = (core * 0.9 + m.b * 0.75 * smoothstep(0.25, 0.7, n + m.b * 0.4)) * open * uScar;
    gl_FragColor = vec4(light * rim, clamp(scar, 0.0, 0.9) * rim);
  }
`;

export function createCrackMaterial(): THREE.ShaderMaterial {
  const mat = hdrMaterial(FLAT_VERT, CRACK_FRAG, {
    tNoise: { value: vfxTextures().noise },
    tCrack: { value: vfxTextures().crackRadial },
    uColor: { value: new THREE.Color(1, 1, 1) },
    uHeat: { value: 0 },
    uScar: { value: 0 },
    uGrow: { value: 0 },
    uRadial: { value: 1 },
  });
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -2;
  return mat;
}

/** Expanding pressure front, broken up by noise. The quad spans two radii, the crest sits at `uCrest`. */
const RING_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uCrest;
  uniform float uWidth;
  uniform float uBreakup;
  uniform float uSeed;
  uniform float uFill;
  void main() {
    vec2 q = (vUv - 0.5) * 2.0;
    float r = length(q);
    if (r >= 1.0) discard;
    float ang = atan(q.y, q.x) * 0.159155;
    float n = texture2D(tNoise, vec2(ang * 3.0 + uSeed, r * 0.6 - uSeed)).r;
    float fine = texture2D(tNoise, vec2(ang * 8.0 - uSeed, r * 1.7 + uSeed)).g;
    float d = (r - uCrest - (n - 0.5) * uWidth * uBreakup) / uWidth;
    // Steep on the outside, trailing off behind the front
    float crest = d > 0.0 ? exp(-d * d * 14.0) : exp(-d * d * 2.2);
    float tear = mix(1.0, smoothstep(0.3, 0.85, fine + n * 0.45), uBreakup);
    float a = (crest * tear + uFill * r * r * (0.4 + n * 0.5)) * smoothstep(1.0, 0.94, r) * uOpacity;
    gl_FragColor = vec4(mix(uColor, vec3(1.0), crest * crest * 0.35) * a, a * 0.08);
  }
`;

export function createRingMaterial(): THREE.ShaderMaterial {
  return hdrMaterial(FLAT_VERT, RING_FRAG, {
    tNoise: { value: vfxTextures().noise },
    uColor: { value: new THREE.Color(1, 1, 1) },
    uOpacity: { value: 0 },
    uCrest: { value: 0.86 },
    uWidth: { value: 0.16 },
    uBreakup: { value: 1 },
    uSeed: { value: 0 },
    uFill: { value: 0 },
  });
}

const INK_VERT = /* glsl */ `
  attribute vec3 aOut;
  attribute float aTone;
  uniform float uOutline;
  varying vec3 vN;
  varying vec3 vObj;
  varying float vTone;
  varying float vBorn;
  varying float vDepth;
  #ifdef SERPENT
    uniform vec3 uPath[4];
    uniform vec3 uUp;
    uniform vec4 uCoil; // radius at the start and at the end, turns, phase
    uniform vec3 uBody; // where the head is along the path, path length in metres, girth
    uniform float uFlap;
    vec3 spine(float u) {
      float v = 1.0 - u;
      return v * v * v * uPath[0] + 3.0 * v * v * u * uPath[1] + 3.0 * v * u * u * uPath[2] + u * u * u * uPath[3];
    }
    vec3 outwards(float u) {
      vec3 dir = normalize(uPath[3] - uPath[0]);
      vec3 side = normalize(cross(uUp, dir));
      float a = uCoil.z * u + uCoil.w;
      return cos(a) * side + sin(a) * cross(dir, side);
    }
    vec3 along(float u) {
      float k = clamp(u, 0.0, 1.0);
      vec3 onwards = normalize(uPath[3] - uPath[2]) * (max(1.0, u) - 1.0) * uBody.y;
      return spine(k) + onwards + outwards(u) * mix(uCoil.x, uCoil.y, k);
    }
  #endif
  #ifdef CLONE
    #include <skinning_pars_vertex>
  #endif
  void main() {
    vObj = position;
    vTone = aTone;
    vBorn = 1.0;
    #ifdef SERPENT
      vec3 p = position * uBody.z;
      p.y += uFlap * pow(abs(p.x), 1.4) * 0.45;
      float u = uBody.x + min(0.0, p.z) / uBody.y;
      vBorn = u;
      vec3 fwd = normalize(along(u + 0.012) - along(u - 0.012));
      vec3 back = mix(uUp, outwards(u), smoothstep(0.3, 0.8, mix(uCoil.x, uCoil.y, clamp(u, 0.0, 1.0))));
      vec3 side = normalize(cross(back, fwd));
      mat3 frame = mat3(side, cross(fwd, side), fwd);
      vec4 mv = viewMatrix * vec4(along(u) + frame * vec3(p.xy, max(0.0, p.z)), 1.0);
      vN = mat3(viewMatrix) * frame * normal;
      vec3 outer = mat3(viewMatrix) * frame * aOut;
    #elif defined(CLONE)
      vTone = -0.3;
      #include <skinbase_vertex>
      vec3 objectNormal = normal;
      #include <skinnormal_vertex>
      vec3 transformed = position;
      #include <skinning_vertex>
      vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
      vObj = mv.xyz;
      vN = normalMatrix * objectNormal;
      vec3 outer = vN;
    #else
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalMatrix * normal;
      vec3 outer = normalMatrix * (dot(aOut, aOut) > 0.0 ? aOut : normal);
    #endif
    vDepth = -mv.z;
    if (uOutline > 0.0) mv.xyz += normalize(outer) * uOutline * vDepth;
    gl_Position = projectionMatrix * mv;
  }
`;

/** Painted washes that run into each other, with light through the thin edges. */
const INK_FRAG = /* glsl */ `
  varying vec3 vN;
  varying vec3 vObj;
  varying float vTone;
  varying float vBorn;
  varying float vDepth;
  uniform sampler2D tNoise;
  uniform vec3 uColor;
  uniform vec3 uDark;
  uniform vec3 uHot;
  uniform float uGlow;
  uniform float uGone;
  uniform float uOutline;
  void main() {
    if (vBorn < 0.0 || vDepth < 1.3) discard;
    float burn = 1.0;
    if (uGone > 0.0) {
      burn = texture2D(tNoise, vObj.xy * 0.31 + vObj.zx * 0.23).r - mix(0.12, 0.92, uGone);
      if (burn < 0.0) discard;
    }
    if (uOutline > 0.0) {
      // Seen through burnt holes this is the inside, which should not turn black
      gl_FragColor = vec4(mix(mix(uDark, uColor, 0.18), uColor * 0.6, smoothstep(0.0, 0.3, uGone)), 1.0);
      return;
    }
    vec3 n = normalize(vN);
    float light = dot(n, vec3(-0.35, 0.75, 0.56));
    float wash = texture2D(tNoise, vObj.xy * 0.43 + vObj.zx * 0.29).r - 0.5;
    float edge = 1.0 - abs(n.z);
    // Broad steps with soft borders, broken up by the grain of the wash
    float step3 = vTone * 3.0 + wash * 0.9 * step(0.0, vTone);
    float tone = clamp((floor(step3) + smoothstep(0.12, 0.88, fract(step3))) / 3.0, -1.0, 1.0);
    vec3 base = tone < 0.0 ? mix(uColor, uDark, -tone) : mix(uColor, uHot, tone);
    vec3 c = mix(mix(base, uDark, 0.45), base, smoothstep(-0.3, 0.3, light + wash * 0.4));
    c = mix(c, mix(base, uHot, 0.7), 0.6 * smoothstep(0.74, 0.95, light) + 0.55 * smoothstep(0.5, 0.95, edge));
    c = mix(c, uHot * uGlow, max(smoothstep(0.72, 1.0, tone + wash * 0.2), smoothstep(0.09, 0.03, burn)));
    gl_FragColor = vec4(c, 1.0);
  }
`;

export type InkBody = 'solid' | 'serpent' | 'clone';

/** `outline` draws the back faces a little larger in the dark colour, which leaves a line round the shape. */
export function createInkMaterial(body: InkBody, outline: number, shared?: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  const uniforms: Record<string, THREE.IUniform> = {
    tNoise: { value: vfxTextures().noise },
    uColor: { value: new THREE.Color() },
    uDark: { value: new THREE.Color() },
    uHot: { value: new THREE.Color() },
    uGlow: { value: 1.5 },
    uGone: { value: 0 },
    ...(body === 'serpent' && {
      uPath: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
      uUp: { value: new THREE.Vector3(0, 1, 0) },
      uCoil: { value: new THREE.Vector4() },
      uBody: { value: new THREE.Vector3(0, 10, 1) },
      uFlap: { value: 0 },
    }),
    ...shared,
    uOutline: { value: outline },
  };
  return new THREE.ShaderMaterial({
    vertexShader: INK_VERT,
    fragmentShader: INK_FRAG,
    uniforms,
    defines: body === 'solid' ? {} : { [body === 'serpent' ? 'SERPENT' : 'CLONE']: '' },
    side: outline > 0 ? THREE.BackSide : THREE.FrontSide,
  });
}

/** Broken stone lump; `tall` gives a shard that tapers towards the top with its foot at y = 0. */
export function createRockGeometry(seed: number, tall: boolean): THREE.BufferGeometry {
  const hash = (x: number, y: number, z: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 53.3) * 43758.5453;
    return v - Math.floor(v) - 0.5;
  };
  const base = tall ? new THREE.CylinderGeometry(0.32, 1, 1, 7, 6) : new THREE.IcosahedronGeometry(1, 1);
  const pos = base.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Same corner, same offset: the shell stays closed although vertices are duplicated along seams
    const kx = Math.round(x * 50);
    const ky = Math.round(y * 50);
    const kz = Math.round(z * 50);
    if (tall) {
      const k = y + 0.5;
      const ledge = Math.floor(k * 3.2 + hash(kx > 0 ? 1 : 0, 0, kz > 0 ? 1 : 0)) * 0.07;
      const j = 0.34 * (1 - k * 0.5);
      pos.setXYZ(i, x * (1 - ledge) + hash(kx, ky, kz) * j + k * k * 0.22, k + hash(ky, kx, kz) * 0.13, z * (1 - ledge) + hash(kz, ky, kx) * j);
    } else {
      const k = 1 + hash(kx, ky, kz) * 0.62;
      pos.setXYZ(i, x * k, y * k * 0.72, z * k);
    }
  }
  const flat = base.index ? base.toNonIndexed() : base;
  if (flat !== base) base.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** Freshly broken paving stone; `emissive` lights the veins of shards that come out of the ground hot. */
export function createRockMaterial(): THREE.MeshStandardMaterial {
  const size = 128;
  const { data } = vfxTextures().noise.image as { data: Uint8Array };
  const color = new Uint8Array(size * size * 4);
  const veins = new Uint8Array(size * size * 4);
  for (let i = 0; i < color.length; i += 4) {
    const n = data[i] / 255;
    const m = data[i + 1] / 255;
    const tone = 62 + n * 92 + (m - 0.5) * 40;
    color[i] = tone;
    color[i + 1] = tone * 0.94;
    color[i + 2] = tone * 0.88;
    const v = Math.max(0, (data[i + 2] / 255 - 0.76) / 0.2) ** 2;
    veins[i] = veins[i + 1] = veins[i + 2] = Math.min(255, v * 255);
    color[i + 3] = veins[i + 3] = 255;
  }
  const wrap = (d: Uint8Array) => {
    const t = new THREE.DataTexture(d, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const mat = new THREE.MeshStandardMaterial({
    map: wrap(color),
    emissiveMap: wrap(veins),
    emissive: 0x000000,
    roughness: 0.94,
    metalness: 0,
  });
  mat.addEventListener('dispose', () => {
    mat.map?.dispose();
    mat.emissiveMap?.dispose();
  });
  return mat;
}
