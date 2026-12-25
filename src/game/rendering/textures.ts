import * as THREE from 'three';

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Converts a grayscale height canvas into a true tangent-space RGB normal map texture. */
function heightCanvasToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4,
  wrap = false,
  maxAniso = 4
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const cx = wrap ? (x + w) % w : Math.max(0, Math.min(w - 1, x));
    const cy = wrap ? (y + h) % h : Math.max(0, Math.min(h - 1, y));
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const inv = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = maxAniso;
  return tex;
}

export interface ArenaTextures {
  floorColor: THREE.CanvasTexture;
  floorRough: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  floorNormal: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneRough: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  metalRough: THREE.CanvasTexture;
  armorNormal: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  skinRough: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  fabricRough: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  leatherRough: THREE.CanvasTexture;
  eyeIris: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  lacquerColor: THREE.CanvasTexture;
  bambooColor: THREE.CanvasTexture;
  bambooBump: THREE.CanvasTexture;
  foliageSprite: THREE.CanvasTexture;
  grassSprite: THREE.CanvasTexture;
  cloudSprite: THREE.CanvasTexture;
  petalSprite: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createArenaTextures(maxAniso: number): ArenaTextures {
  const rng = createRng(42071);

  // 1. Weathered sandstone/travertine courtyard deck with fine cracks, damp sheen, true normal map & bronze inlays
  const floorSize = 1024;
  const fColCanvas = document.createElement('canvas');
  fColCanvas.width = floorSize;
  fColCanvas.height = floorSize;
  const fCol = fColCanvas.getContext('2d')!;

  const fRoughCanvas = document.createElement('canvas');
  fRoughCanvas.width = floorSize;
  fRoughCanvas.height = floorSize;
  const fRough = fRoughCanvas.getContext('2d')!;

  const fBumpCanvas = document.createElement('canvas');
  fBumpCanvas.width = floorSize;
  fBumpCanvas.height = floorSize;
  const fBump = fBumpCanvas.getContext('2d')!;

  const cx = floorSize / 2;
  const cy = floorSize / 2;

  fCol.fillStyle = '#b4a58e';
  fCol.fillRect(0, 0, floorSize, floorSize);
  fRough.fillStyle = '#c4c4c4';
  fRough.fillRect(0, 0, floorSize, floorSize);
  fBump.fillStyle = '#909090';
  fBump.fillRect(0, 0, floorSize, floorSize);

  const rings = [
    { r0: 0, r1: 88, segs: 1 },
    { r0: 88, r1: 192, segs: 12 },
    { r0: 192, r1: 304, segs: 16 },
    { r0: 304, r1: 412, segs: 24 },
    { r0: 412, r1: 512, segs: 32 },
  ];

  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.segs; i++) {
      const a0 = (i / ring.segs) * Math.PI * 2 + (ri % 2) * (Math.PI / ring.segs);
      const a1 = ((i + 1) / ring.segs) * Math.PI * 2 + (ri % 2) * (Math.PI / ring.segs);
      const shade = 166 + Math.floor((rng() - 0.5) * 38);
      const warm = Math.floor((rng() - 0.5) * 20);
      const r = Math.min(255, shade + 18 + warm);
      const g = Math.min(255, shade + 6 + Math.floor(warm * 0.6));
      const b = Math.min(255, shade - 16);

      const traceSlab = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();
        if (ring.segs === 1) {
          ctx.arc(cx, cy, ring.r1, 0, Math.PI * 2);
        } else {
          ctx.arc(cx, cy, ring.r1, a0, a1);
          ctx.arc(cx, cy, ring.r0, a1, a0, true);
          ctx.closePath();
        }
      };

      traceSlab(fCol);
      fCol.fillStyle = `rgb(${r},${g},${b})`;
      fCol.fill();
      fCol.strokeStyle = 'rgba(46,38,30,0.68)';
      fCol.lineWidth = 4;
      fCol.stroke();

      fCol.strokeStyle = 'rgba(248,238,220,0.18)';
      fCol.lineWidth = 1.4;
      fCol.stroke();

      const roughV = Math.floor(148 + (rng() - 0.5) * 66);
      traceSlab(fRough);
      fRough.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      fRough.fill();
      fRough.strokeStyle = '#f2f2f2';
      fRough.lineWidth = 4.5;
      fRough.stroke();

      traceSlab(fBump);
      const bVal = 144 + Math.floor((rng() - 0.5) * 28);
      fBump.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      fBump.fill();
      fBump.strokeStyle = '#1f1f1f';
      fBump.lineWidth = 6;
      fBump.stroke();
    }
  });

  // Natural carved fracture cracks across flagstones
  for (let i = 0; i < 46; i++) {
    let x = cx + (rng() - 0.5) * 880;
    let y = cy + (rng() - 0.5) * 880;
    let ang = rng() * Math.PI * 2;
    fCol.beginPath();
    fBump.beginPath();
    fCol.moveTo(x, y);
    fBump.moveTo(x, y);
    const steps = 4 + Math.floor(rng() * 6);
    for (let s = 0; s < steps; s++) {
      ang += (rng() - 0.5) * 0.85;
      const len = 10 + rng() * 19;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      fCol.lineTo(x, y);
      fBump.lineTo(x, y);
    }
    fCol.strokeStyle = 'rgba(48,38,28,0.34)';
    fCol.lineWidth = 1.3;
    fCol.stroke();
    fBump.strokeStyle = 'rgba(26,26,26,0.58)';
    fBump.lineWidth = 2.2;
    fBump.stroke();
  }

  // Fine mineral grain speckles
  for (let i = 0; i < 12000; i++) {
    const px = rng() * floorSize;
    const py = rng() * floorSize;
    const sz = 1 + rng() * 2.6;
    const dark = rng() > 0.44;
    fCol.fillStyle = dark ? 'rgba(56,48,38,0.095)' : 'rgba(250,242,226,0.09)';
    fCol.fillRect(px, py, sz, sz);
    fBump.fillStyle = dark ? 'rgba(40,40,40,0.22)' : 'rgba(220,220,220,0.18)';
    fBump.fillRect(px, py, sz, sz);
  }

  // Damp/worn stone polish patches so sunlight glints across the floor
  for (let i = 0; i < 20; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 50 + rng() * 360;
    const px = cx + Math.cos(ang) * dist;
    const py = cy + Math.sin(ang) * dist;
    const pr = 34 + rng() * 76;
    const rGrad = fRough.createRadialGradient(px, py, 4, px, py, pr);
    rGrad.addColorStop(0, 'rgba(48,48,48,0.72)');
    rGrad.addColorStop(1, 'rgba(180,180,180,0)');
    fRough.fillStyle = rGrad;
    fRough.beginPath();
    fRough.arc(px, py, pr, 0, Math.PI * 2);
    fRough.fill();

    const cGrad = fCol.createRadialGradient(px, py, 4, px, py, pr);
    cGrad.addColorStop(0, 'rgba(62,56,48,0.16)');
    cGrad.addColorStop(1, 'rgba(62,56,48,0)');
    fCol.fillStyle = cGrad;
    fCol.beginPath();
    fCol.arc(px, py, pr, 0, Math.PI * 2);
    fCol.fill();
  }

  // Lush moss creeping around outer terrace stones and seams
  for (let i = 0; i < 72; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 345 + rng() * 155;
    const mx = cx + Math.cos(ang) * dist;
    const my = cy + Math.sin(ang) * dist;
    const mr = 14 + rng() * 40;
    const grad = fCol.createRadialGradient(mx, my, 2, mx, my, mr);
    grad.addColorStop(0, 'rgba(62,84,42,0.52)');
    grad.addColorStop(0.6, 'rgba(72,92,48,0.22)');
    grad.addColorStop(1, 'rgba(72,92,48,0)');
    fCol.fillStyle = grad;
    fCol.beginPath();
    fCol.arc(mx, my, mr, 0, Math.PI * 2);
    fCol.fill();
  }

  const drawBronzeRing = (radius: number, width: number) => {
    fCol.strokeStyle = '#7e5d2a';
    fCol.lineWidth = width;
    fCol.beginPath();
    fCol.arc(cx, cy, radius, 0, Math.PI * 2);
    fCol.stroke();

    fCol.strokeStyle = '#e0b86b';
    fCol.lineWidth = width * 0.44;
    fCol.beginPath();
    fCol.arc(cx, cy, radius, 0, Math.PI * 2);
    fCol.stroke();

    fRough.strokeStyle = '#323232';
    fRough.lineWidth = width;
    fRough.beginPath();
    fRough.arc(cx, cy, radius, 0, Math.PI * 2);
    fRough.stroke();

    fBump.strokeStyle = '#e8e8e8';
    fBump.lineWidth = width * 0.6;
    fBump.beginPath();
    fBump.arc(cx, cy, radius, 0, Math.PI * 2);
    fBump.stroke();
  };

  drawBronzeRing(88, 9);
  drawBronzeRing(192, 7);
  drawBronzeRing(304, 11);
  drawBronzeRing(412, 7);
  drawBronzeRing(492, 15);

  fCol.strokeStyle = 'rgba(164,126,64,0.88)';
  fCol.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rStart = i % 2 === 0 ? 30 : 88;
    const rEnd = i % 2 === 0 ? 492 : 304;
    fCol.beginPath();
    fCol.moveTo(cx + Math.cos(a) * rStart, cy + Math.sin(a) * rStart);
    fCol.lineTo(cx + Math.cos(a) * rEnd, cy + Math.sin(a) * rEnd);
    fCol.stroke();
  }
  fCol.strokeStyle = 'rgba(204,162,92,0.58)';
  fCol.lineWidth = 2;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const len = i % 8 === 0 ? 22 : i % 4 === 0 ? 14 : 8;
    fCol.beginPath();
    fCol.moveTo(cx + Math.cos(a) * (304 - len), cy + Math.sin(a) * (304 - len));
    fCol.lineTo(cx + Math.cos(a) * (304 + len * 0.4), cy + Math.sin(a) * (304 + len * 0.4));
    fCol.stroke();
  }

  fCol.fillStyle = '#26201b';
  fCol.beginPath();
  fCol.arc(cx, cy, 28, 0, Math.PI * 2);
  fCol.fill();
  fCol.strokeStyle = '#dcb265';
  fCol.lineWidth = 4.5;
  fCol.stroke();
  fCol.fillStyle = '#c4964f';
  fCol.beginPath();
  fCol.moveTo(cx, cy - 19);
  fCol.lineTo(cx + 12, cy);
  fCol.lineTo(cx, cy + 19);
  fCol.lineTo(cx - 12, cy);
  fCol.closePath();
  fCol.fill();

  const floorColor = new THREE.CanvasTexture(fColCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.anisotropy = maxAniso;

  const floorRough = new THREE.CanvasTexture(fRoughCanvas);
  floorRough.anisotropy = maxAniso;

  const floorBump = new THREE.CanvasTexture(fBumpCanvas);
  floorBump.anisotropy = maxAniso;

  const floorNormal = heightCanvasToNormalMap(fBumpCanvas, 2.2, false, maxAniso);

  // 2. Weathered carved masonry stone albedo + roughness + bump + normal
  const sSize = 512;
  const sColCanvas = document.createElement('canvas');
  sColCanvas.width = sSize;
  sColCanvas.height = sSize;
  const sCol = sColCanvas.getContext('2d')!;
  const sRoughCanvas = document.createElement('canvas');
  sRoughCanvas.width = sSize;
  sRoughCanvas.height = sSize;
  const sRough = sRoughCanvas.getContext('2d')!;
  const sBumpCanvas = document.createElement('canvas');
  sBumpCanvas.width = sSize;
  sBumpCanvas.height = sSize;
  const sBump = sBumpCanvas.getContext('2d')!;

  sCol.fillStyle = '#736b5f';
  sCol.fillRect(0, 0, sSize, sSize);
  sRough.fillStyle = '#d4d4d4';
  sRough.fillRect(0, 0, sSize, sSize);
  sBump.fillStyle = '#888888';
  sBump.fillRect(0, 0, sSize, sSize);

  for (let y = 0; y < sSize; y += 64) {
    const offset = ((y / 64) % 2) * 64;
    for (let x = -64; x < sSize; x += 128) {
      const shade = 100 + Math.floor((rng() - 0.5) * 32);
      sCol.fillStyle = `rgb(${shade + 10}, ${shade + 4}, ${shade - 4})`;
      sCol.fillRect(x + offset + 2, y + 2, 124, 60);
      const bV = 136 + Math.floor((rng() - 0.5) * 34);
      sBump.fillStyle = `rgb(${bV},${bV},${bV})`;
      sBump.fillRect(x + offset + 2, y + 2, 124, 60);
      const rv = 175 + Math.floor((rng() - 0.5) * 50);
      sRough.fillStyle = `rgb(${rv},${rv},${rv})`;
      sRough.fillRect(x + offset + 2, y + 2, 124, 60);
      // subtle moss stain under mortar lip
      if (rng() > 0.65) {
        const mg = sCol.createRadialGradient(x + offset + 64, y + 58, 2, x + offset + 64, y + 58, 36);
        mg.addColorStop(0, 'rgba(62,82,42,0.34)');
        mg.addColorStop(1, 'rgba(62,82,42,0)');
        sCol.fillStyle = mg;
        sCol.fillRect(x + offset + 2, y + 2, 124, 60);
      }
    }
    sCol.fillStyle = 'rgba(28,24,20,0.6)';
    sCol.fillRect(0, y + 61, sSize, 3);
    sBump.fillStyle = '#1d1d1d';
    sBump.fillRect(0, y + 61, sSize, 4);
  }
  for (let i = 0; i < 4200; i++) {
    const x = rng() * sSize;
    const y = rng() * sSize;
    sCol.fillStyle = rng() > 0.5 ? 'rgba(32,28,24,0.14)' : 'rgba(228,218,200,0.1)';
    sCol.fillRect(x, y, 2 + rng() * 3, 1 + rng() * 4);
    sBump.fillStyle = rng() > 0.5 ? 'rgba(42,42,42,0.24)' : 'rgba(215,215,215,0.2)';
    sBump.fillRect(x, y, 2 + rng() * 3, 1 + rng() * 3);
  }

  const stoneColor = new THREE.CanvasTexture(sColCanvas);
  stoneColor.colorSpace = THREE.SRGBColorSpace;
  stoneColor.wrapS = THREE.RepeatWrapping;
  stoneColor.wrapT = THREE.RepeatWrapping;
  stoneColor.anisotropy = maxAniso;

  const stoneRough = new THREE.CanvasTexture(sRoughCanvas);
  stoneRough.wrapS = THREE.RepeatWrapping;
  stoneRough.wrapT = THREE.RepeatWrapping;
  stoneRough.anisotropy = maxAniso;

  const stoneBump = new THREE.CanvasTexture(sBumpCanvas);
  stoneBump.wrapS = THREE.RepeatWrapping;
  stoneBump.wrapT = THREE.RepeatWrapping;
  stoneBump.anisotropy = maxAniso;

  const stoneNormal = heightCanvasToNormalMap(sBumpCanvas, 2.8, true, maxAniso);

  // 3. Brushed Damascus metal streak roughness map + subtle wave hamon
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 256;
  mCanvas.height = 256;
  const mCtx = mCanvas.getContext('2d')!;
  mCtx.fillStyle = '#484848';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 34 + Math.floor(rng() * 76);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 256, 1);
  }
  mCtx.strokeStyle = 'rgba(225,225,225,0.16)';
  mCtx.lineWidth = 1.4;
  for (let i = 0; i < 28; i++) {
    mCtx.beginPath();
    const baseY = i * 9.5;
    for (let x = 0; x <= 256; x += 8) {
      const yy = baseY + Math.sin(x * 0.055 + i) * 4.5;
      if (x === 0) mCtx.moveTo(x, yy);
      else mCtx.lineTo(x, yy);
    }
    mCtx.stroke();
  }
  const metalRough = new THREE.CanvasTexture(mCanvas);
  metalRough.wrapS = THREE.RepeatWrapping;
  metalRough.wrapT = THREE.RepeatWrapping;
  metalRough.anisotropy = maxAniso;

  // 4. Woven linen / martial kimono fabric bump & roughness
  const fabSize = 256;
  const fabBumpC = document.createElement('canvas');
  fabBumpC.width = fabSize;
  fabBumpC.height = fabSize;
  const fabBCtx = fabBumpC.getContext('2d')!;
  const fabRoughC = document.createElement('canvas');
  fabRoughC.width = fabSize;
  fabRoughC.height = fabSize;
  const fabRCtx = fabRoughC.getContext('2d')!;
  fabBCtx.fillStyle = '#707070';
  fabBCtx.fillRect(0, 0, fabSize, fabSize);
  fabRCtx.fillStyle = '#dcdcdc';
  fabRCtx.fillRect(0, 0, fabSize, fabSize);
  for (let y = 0; y < fabSize; y += 4) {
    for (let x = 0; x < fabSize; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      const bVal = alt ? 156 : 86;
      fabBCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      fabBCtx.fillRect(x, y, 3, 3);
      const rVal = alt ? 210 : 244;
      fabRCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      fabRCtx.fillRect(x, y, 3, 3);
    }
  }
  const fabricBump = new THREE.CanvasTexture(fabBumpC);
  fabricBump.wrapS = THREE.RepeatWrapping;
  fabricBump.wrapT = THREE.RepeatWrapping;
  fabricBump.repeat.set(4, 4);
  const fabricRough = new THREE.CanvasTexture(fabRoughC);
  fabricRough.wrapS = THREE.RepeatWrapping;
  fabricRough.wrapT = THREE.RepeatWrapping;
  fabricRough.repeat.set(4, 4);

  // 5. Grained leather bump & roughness
  const lthSize = 256;
  const lthBumpC = document.createElement('canvas');
  lthBumpC.width = lthSize;
  lthBumpC.height = lthSize;
  const lthBCtx = lthBumpC.getContext('2d')!;
  const lthRoughC = document.createElement('canvas');
  lthRoughC.width = lthSize;
  lthRoughC.height = lthSize;
  const lthRCtx = lthRoughC.getContext('2d')!;
  lthBCtx.fillStyle = '#808080';
  lthBCtx.fillRect(0, 0, lthSize, lthSize);
  lthRCtx.fillStyle = '#9c9c9c';
  lthRCtx.fillRect(0, 0, lthSize, lthSize);
  for (let i = 0; i < 2000; i++) {
    const x = rng() * lthSize;
    const y = rng() * lthSize;
    const r = 1.5 + rng() * 3.5;
    const v = 86 + Math.floor(rng() * 88);
    lthBCtx.fillStyle = `rgba(${v},${v},${v},0.48)`;
    lthBCtx.beginPath();
    lthBCtx.arc(x, y, r, 0, Math.PI * 2);
    lthBCtx.fill();
    const rv = 112 + Math.floor(rng() * 78);
    lthRCtx.fillStyle = `rgba(${rv},${rv},${rv},0.45)`;
    lthRCtx.beginPath();
    lthRCtx.arc(x, y, r, 0, Math.PI * 2);
    lthRCtx.fill();
  }
  const leatherBump = new THREE.CanvasTexture(lthBumpC);
  leatherBump.wrapS = THREE.RepeatWrapping;
  leatherBump.wrapT = THREE.RepeatWrapping;
  const leatherRough = new THREE.CanvasTexture(lthRoughC);
  leatherRough.wrapS = THREE.RepeatWrapping;
  leatherRough.wrapT = THREE.RepeatWrapping;

  // 6. Dark ash wood grain albedo
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 256;
  wCanvas.height = 256;
  const wCtx = wCanvas.getContext('2d')!;
  wCtx.fillStyle = '#5c4028';
  wCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const shade = 74 + Math.floor(Math.sin(x * 0.22) * 18 + (rng() - 0.5) * 16);
    wCtx.fillStyle = `rgb(${shade + 16}, ${Math.floor(shade * 0.7)}, ${Math.floor(shade * 0.42)})`;
    wCtx.fillRect(x, 0, 2, 256);
  }
  const woodColor = new THREE.CanvasTexture(wCanvas);
  woodColor.colorSpace = THREE.SRGBColorSpace;
  woodColor.wrapS = THREE.RepeatWrapping;
  woodColor.wrapT = THREE.RepeatWrapping;

  // 7. Weathered vermilion shrine lacquer for Torii gate
  const lacC = document.createElement('canvas');
  lacC.width = 256;
  lacC.height = 256;
  const lCtx = lacC.getContext('2d')!;
  lCtx.fillStyle = '#8b211a';
  lCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 2) {
    const wear = Math.sin(x * 0.14) * 14 + (rng() - 0.5) * 18;
    const r = Math.max(60, Math.min(180, 140 + wear));
    const g = Math.max(16, Math.min(58, 32 + wear * 0.35));
    const b = Math.max(14, Math.min(48, 26 + wear * 0.28));
    lCtx.fillStyle = `rgb(${Math.floor(r)},${Math.floor(g)},${Math.floor(b)})`;
    lCtx.fillRect(x, 0, 2, 256);
  }
  for (let i = 0; i < 650; i++) {
    lCtx.fillStyle = rng() > 0.5 ? 'rgba(38,16,12,0.16)' : 'rgba(220,90,60,0.08)';
    lCtx.fillRect(rng() * 256, rng() * 256, 2, 8 + rng() * 28);
  }
  const lacquerColor = new THREE.CanvasTexture(lacC);
  lacquerColor.colorSpace = THREE.SRGBColorSpace;
  lacquerColor.wrapS = THREE.RepeatWrapping;
  lacquerColor.wrapT = THREE.RepeatWrapping;
  lacquerColor.anisotropy = maxAniso;

  // 8. Radial woven bamboo / straw Kasa hat texture
  const bamSize = 256;
  const bamColC = document.createElement('canvas');
  bamColC.width = bamSize;
  bamColC.height = bamSize;
  const bCtx = bamColC.getContext('2d')!;
  const bamBumpC = document.createElement('canvas');
  bamBumpC.width = bamSize;
  bamBumpC.height = bamSize;
  const bbCtx = bamBumpC.getContext('2d')!;
  bCtx.fillStyle = '#a88c58';
  bCtx.fillRect(0, 0, bamSize, bamSize);
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, bamSize, bamSize);
  // Horizontal weave rows (wrapped around LatheGeometry U/V)
  for (let y = 0; y < bamSize; y += 6) {
    const shade = 158 + Math.floor((rng() - 0.5) * 34);
    bCtx.fillStyle = `rgb(${shade + 12},${shade - 10},${Math.floor(shade * 0.58)})`;
    bCtx.fillRect(0, y, bamSize, 4);
    bbCtx.fillStyle = y % 12 === 0 ? '#d8d8d8' : '#585858';
    bbCtx.fillRect(0, y, bamSize, 4);
  }
  // Vertical radial bamboo ribs
  for (let x = 0; x < bamSize; x += 12) {
    bCtx.fillStyle = 'rgba(72,52,26,0.45)';
    bCtx.fillRect(x, 0, 2, bamSize);
    bbCtx.fillStyle = '#f0f0f0';
    bbCtx.fillRect(x, 0, 3, bamSize);
  }
  const bambooColor = new THREE.CanvasTexture(bamColC);
  bambooColor.colorSpace = THREE.SRGBColorSpace;
  bambooColor.wrapS = THREE.RepeatWrapping;
  bambooColor.wrapT = THREE.RepeatWrapping;
  bambooColor.anisotropy = maxAniso;
  const bambooBump = new THREE.CanvasTexture(bamBumpC);
  bambooBump.wrapS = THREE.RepeatWrapping;
  bambooBump.wrapT = THREE.RepeatWrapping;

  // 9. Alpha-tested layered organic leaf spray cluster (for realistic trees instead of blocky balls!)
  const folC = document.createElement('canvas');
  folC.width = 256;
  folC.height = 256;
  const folCtx = folC.getContext('2d')!;
  folCtx.clearRect(0, 0, 256, 256);
  // Fine woody twig lines
  folCtx.strokeStyle = 'rgba(42,30,22,0.85)';
  folCtx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    folCtx.beginPath();
    folCtx.moveTo(128, 224);
    folCtx.quadraticCurveTo(128 + (i - 2.5) * 28, 130, 128 + (i - 2.5) * 44, 48 + Math.abs(i - 2.5) * 18);
    folCtx.stroke();
  }
  // Clustered crisp painted leaf lobes (neutral white/light gray tinted by material color!)
  for (let i = 0; i < 86; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.6) * 102;
    const lx = 128 + Math.cos(a) * rad;
    const ly = 124 + Math.sin(a) * rad * 0.88;
    const lSz = 14 + rng() * 18;
    const shade = 185 + Math.floor((rng() - 0.35) * 70);
    folCtx.save();
    folCtx.translate(lx, ly);
    folCtx.rotate(rng() * Math.PI * 2);
    folCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    folCtx.beginPath();
    folCtx.moveTo(0, -lSz);
    folCtx.quadraticCurveTo(lSz * 0.72, -lSz * 0.15, 0, lSz * 0.9);
    folCtx.quadraticCurveTo(-lSz * 0.72, -lSz * 0.15, 0, -lSz);
    folCtx.fill();
    folCtx.restore();
  }
  const foliageSprite = new THREE.CanvasTexture(folC);
  foliageSprite.colorSpace = THREE.SRGBColorSpace;
  foliageSprite.anisotropy = maxAniso;

  // 10. Painted mountain grass tuft sprite
  const grC = document.createElement('canvas');
  grC.width = 128;
  grC.height = 128;
  const grCtx = grC.getContext('2d')!;
  grCtx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 18; i++) {
    const bx = 26 + rng() * 76;
    const h = 52 + rng() * 68;
    const sway = (rng() - 0.5) * 38;
    const gCol = 150 + Math.floor(rng() * 75);
    grCtx.strokeStyle = `rgb(${Math.floor(gCol * 0.72)},${gCol},${Math.floor(gCol * 0.45)})`;
    grCtx.lineWidth = 3 + rng() * 2.5;
    grCtx.beginPath();
    grCtx.moveTo(bx, 126);
    grCtx.quadraticCurveTo(bx + sway * 0.4, 126 - h * 0.55, bx + sway, 126 - h);
    grCtx.stroke();
  }
  const grassSprite = new THREE.CanvasTexture(grC);
  grassSprite.colorSpace = THREE.SRGBColorSpace;

  // 11. Soft drifting valley mist / low cloud wisp sprite
  const clC = document.createElement('canvas');
  clC.width = 256;
  clC.height = 128;
  const clCtx = clC.getContext('2d')!;
  clCtx.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 7; i++) {
    const gx = 56 + i * 24 + (rng() - 0.5) * 18;
    const gy = 64 + (rng() - 0.5) * 20;
    const gr = 34 + rng() * 26;
    const grad = clCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    grad.addColorStop(0, 'rgba(255,252,246,0.42)');
    grad.addColorStop(0.55, 'rgba(246,242,235,0.18)');
    grad.addColorStop(1, 'rgba(246,242,235,0)');
    clCtx.fillStyle = grad;
    clCtx.beginPath();
    clCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    clCtx.fill();
  }
  const cloudSprite = new THREE.CanvasTexture(clC);
  cloudSprite.colorSpace = THREE.SRGBColorSpace;

  // 12. Delicate sakura petal / floating dust sprite
  const petC = document.createElement('canvas');
  petC.width = 64;
  petC.height = 64;
  const petCtx = petC.getContext('2d')!;
  petCtx.clearRect(0, 0, 64, 64);
  const petG = petCtx.createRadialGradient(32, 32, 2, 32, 32, 26);
  petG.addColorStop(0, 'rgba(255,255,255,1)');
  petG.addColorStop(0.55, 'rgba(255,244,232,0.85)');
  petG.addColorStop(1, 'rgba(255,235,215,0)');
  petCtx.fillStyle = petG;
  petCtx.save();
  petCtx.translate(32, 32);
  petCtx.rotate(0.45);
  petCtx.scale(1.0, 0.58);
  petCtx.beginPath();
  petCtx.arc(0, 0, 26, 0, Math.PI * 2);
  petCtx.fill();
  petCtx.restore();
  const petalSprite = new THREE.CanvasTexture(petC);
  petalSprite.colorSpace = THREE.SRGBColorSpace;

  // 13. Soft spark glow sprite (also reused as warm lantern flame halo!)
  const spC = document.createElement('canvas');
  spC.width = 64;
  spC.height = 64;
  const spCtx = spC.getContext('2d')!;
  const spG = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spG.addColorStop(0, 'rgba(255,255,255,1)');
  spG.addColorStop(0.4, 'rgba(255,220,145,0.72)');
  spG.addColorStop(1, 'rgba(255,180,90,0)');
  spCtx.fillStyle = spG;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkSprite = new THREE.CanvasTexture(spC);

  // 14. Soft radial contact shadow decal
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(18,14,10,0.78)');
  shGrad.addColorStop(0.5, 'rgba(18,14,10,0.42)');
  shGrad.addColorStop(1, 'rgba(18,14,10,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  // 15. Hammered armor / Damascus steel tangent-space normal map (subtle dings & fine combat scratches)
  const aSize = 256;
  const aH = document.createElement('canvas');
  aH.width = aSize;
  aH.height = aSize;
  const aCtx = aH.getContext('2d')!;
  aCtx.fillStyle = '#808080';
  aCtx.fillRect(0, 0, aSize, aSize);
  for (let i = 0; i < 240; i++) {
    const px = rng() * aSize;
    const py = rng() * aSize;
    const rad = 5 + rng() * 14;
    const g = aCtx.createRadialGradient(px, py, 1, px, py, rad);
    g.addColorStop(0, rng() > 0.5 ? 'rgba(102,102,102,0.42)' : 'rgba(154,154,154,0.34)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    aCtx.fillStyle = g;
    aCtx.beginPath();
    aCtx.arc(px, py, rad, 0, Math.PI * 2);
    aCtx.fill();
  }
  for (let i = 0; i < 95; i++) {
    const x0 = rng() * aSize;
    const y0 = rng() * aSize;
    const ang = rng() * Math.PI * 2;
    const len = 8 + rng() * 32;
    aCtx.strokeStyle = rng() > 0.35 ? 'rgba(72,72,72,0.45)' : 'rgba(178,178,178,0.28)';
    aCtx.lineWidth = 0.7 + rng() * 1.1;
    aCtx.beginPath();
    aCtx.moveTo(x0, y0);
    aCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    aCtx.stroke();
  }
  const armorNormal = heightCanvasToNormalMap(aH, 1.85, true, maxAniso);

  // 16. Natural human dermal skin normal + roughness map (subtle pores & micro-variation)
  const skSize = 128;
  const skH = document.createElement('canvas');
  skH.width = skSize;
  skH.height = skSize;
  const skCtx = skH.getContext('2d')!;
  skCtx.fillStyle = '#808080';
  skCtx.fillRect(0, 0, skSize, skSize);
  const skR = document.createElement('canvas');
  skR.width = skSize;
  skR.height = skSize;
  const skRCtx = skR.getContext('2d')!;
  skRCtx.fillStyle = '#969696';
  skRCtx.fillRect(0, 0, skSize, skSize);
  for (let i = 0; i < 2200; i++) {
    const px = rng() * skSize;
    const py = rng() * skSize;
    const r = 0.7 + rng() * 1.6;
    skCtx.fillStyle = rng() > 0.4 ? 'rgba(110,110,110,0.45)' : 'rgba(146,146,146,0.38)';
    skCtx.fillRect(px, py, r, r);
    const rv = 120 + Math.floor(rng() * 58);
    skRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    skRCtx.fillRect(px, py, 2 + rng() * 3, 2 + rng() * 3);
  }
  const skinNormal = heightCanvasToNormalMap(skH, 0.75, true, maxAniso);
  const skinRough = new THREE.CanvasTexture(skR);
  skinRough.wrapS = THREE.RepeatWrapping;
  skinRough.wrapT = THREE.RepeatWrapping;
  skinRough.repeat.set(3, 3);

  // 17. Crisp woven kimono / linen cross-hatch normal map
  const fwSize = 128;
  const fwH = document.createElement('canvas');
  fwH.width = fwSize;
  fwH.height = fwSize;
  const fwCtx = fwH.getContext('2d')!;
  fwCtx.fillStyle = '#707070';
  fwCtx.fillRect(0, 0, fwSize, fwSize);
  for (let y = 0; y < fwSize; y += 4) {
    for (let x = 0; x < fwSize; x += 4) {
      const over = ((x / 4 + y / 4) & 1) === 0;
      fwCtx.fillStyle = over ? '#a8a8a8' : '#585858';
      fwCtx.fillRect(x, y, 3, 3);
    }
  }
  const fabricNormal = heightCanvasToNormalMap(fwH, 1.5, true, maxAniso);
  fabricNormal.repeat.set(5, 5);

  // 18. Detailed painted human eye iris texture (limbal ring + radial fibers + crisp pupil + catchlight)
  const eSize = 128;
  const eC = document.createElement('canvas');
  eC.width = eSize;
  eC.height = eSize;
  const eCtx = eC.getContext('2d')!;
  const ec = eSize / 2;
  eCtx.fillStyle = '#ece6dc';
  eCtx.fillRect(0, 0, eSize, eSize);
  // Subtle sclera corner shadow
  const sclG = eCtx.createRadialGradient(ec, ec, 18, ec, ec, 64);
  sclG.addColorStop(0, 'rgba(242,236,226,0)');
  sclG.addColorStop(1, 'rgba(138,108,96,0.42)');
  eCtx.fillStyle = sclG;
  eCtx.fillRect(0, 0, eSize, eSize);
  // Dark outer limbal ring
  eCtx.fillStyle = '#14171c';
  eCtx.beginPath();
  eCtx.arc(ec, ec, 40, 0, Math.PI * 2);
  eCtx.fill();
  // Rich natural brown-amber iris base
  const irG = eCtx.createRadialGradient(ec, ec, 12, ec, ec, 37);
  irG.addColorStop(0, '#7c5b3e');
  irG.addColorStop(0.55, '#47362b');
  irG.addColorStop(1, '#1d1c20');
  eCtx.fillStyle = irG;
  eCtx.beginPath();
  eCtx.arc(ec, ec, 36, 0, Math.PI * 2);
  eCtx.fill();
  // Radial iris crypt fibers
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    eCtx.strokeStyle = i % 2 === 0 ? 'rgba(168,136,96,0.42)' : 'rgba(24,18,16,0.35)';
    eCtx.lineWidth = 1.4;
    eCtx.beginPath();
    eCtx.moveTo(ec + Math.cos(a) * 14, ec + Math.sin(a) * 14);
    eCtx.lineTo(ec + Math.cos(a) * 35, ec + Math.sin(a) * 35);
    eCtx.stroke();
  }
  // Crisp dark pupil
  eCtx.fillStyle = '#09090b';
  eCtx.beginPath();
  eCtx.arc(ec, ec, 16, 0, Math.PI * 2);
  eCtx.fill();
  // Natural bright corneal sky catchlight
  eCtx.fillStyle = 'rgba(255,252,245,0.92)';
  eCtx.beginPath();
  eCtx.arc(ec - 11, ec - 12, 6.2, 0, Math.PI * 2);
  eCtx.fill();
  eCtx.fillStyle = 'rgba(255,252,245,0.52)';
  eCtx.beginPath();
  eCtx.arc(ec + 9, ec + 10, 3.0, 0, Math.PI * 2);
  eCtx.fill();
  const eyeIris = new THREE.CanvasTexture(eC);
  eyeIris.colorSpace = THREE.SRGBColorSpace;

  return {
    floorColor,
    floorRough,
    floorBump,
    floorNormal,
    stoneColor,
    stoneRough,
    stoneBump,
    stoneNormal,
    metalRough,
    armorNormal,
    skinNormal,
    skinRough,
    fabricBump,
    fabricRough,
    fabricNormal,
    leatherBump,
    leatherRough,
    eyeIris,
    woodColor,
    lacquerColor,
    bambooColor,
    bambooBump,
    foliageSprite,
    grassSprite,
    cloudSprite,
    petalSprite,
    sparkSprite,
    contactShadow,
    dispose: () => {
      floorColor.dispose();
      floorRough.dispose();
      floorBump.dispose();
      floorNormal.dispose();
      stoneColor.dispose();
      stoneRough.dispose();
      stoneBump.dispose();
      stoneNormal.dispose();
      metalRough.dispose();
      armorNormal.dispose();
      skinNormal.dispose();
      skinRough.dispose();
      fabricBump.dispose();
      fabricRough.dispose();
      fabricNormal.dispose();
      leatherBump.dispose();
      leatherRough.dispose();
      eyeIris.dispose();
      woodColor.dispose();
      lacquerColor.dispose();
      bambooColor.dispose();
      bambooBump.dispose();
      foliageSprite.dispose();
      grassSprite.dispose();
      cloudSprite.dispose();
      petalSprite.dispose();
      sparkSprite.dispose();
      contactShadow.dispose();
    },
  };
}
