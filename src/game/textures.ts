import * as THREE from 'three';

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface ArenaTextures {
  floorColor: THREE.CanvasTexture;
  floorRough: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneRough: THREE.CanvasTexture;
  metalRough: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createArenaTextures(maxAniso: number): ArenaTextures {
  const rng = createRng(42071);

  // 1. Weathered sandstone courtyard deck with bronze meridian inlays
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

  // Base warm travertine/sandstone
  fCol.fillStyle = '#bfb19a';
  fCol.fillRect(0, 0, floorSize, floorSize);
  fRough.fillStyle = '#cfcfcf';
  fRough.fillRect(0, 0, floorSize, floorSize);
  fBump.fillStyle = '#888888';
  fBump.fillRect(0, 0, floorSize, floorSize);

  // Concentric stone slab rings + subtle radial joints
  const rings = [
    { r0: 0, r1: 86, segs: 1 },
    { r0: 86, r1: 190, segs: 12 },
    { r0: 190, r1: 300, segs: 16 },
    { r0: 300, r1: 410, segs: 24 },
    { r0: 410, r1: 512, segs: 32 },
  ];

  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.segs; i++) {
      const a0 = (i / ring.segs) * Math.PI * 2 + (ri % 2) * (Math.PI / ring.segs);
      const a1 = ((i + 1) / ring.segs) * Math.PI * 2 + (ri % 2) * (Math.PI / ring.segs);
      const shade = 178 + Math.floor((rng() - 0.5) * 26);
      const warm = Math.floor((rng() - 0.5) * 14);
      const r = Math.min(255, shade + 18 + warm);
      const g = Math.min(255, shade + 5 + Math.floor(warm * 0.6));
      const b = Math.min(255, shade - 16);

      fCol.beginPath();
      if (ring.segs === 1) {
        fCol.arc(cx, cy, ring.r1, 0, Math.PI * 2);
      } else {
        fCol.arc(cx, cy, ring.r1, a0, a1);
        fCol.arc(cx, cy, ring.r0, a1, a0, true);
        fCol.closePath();
      }
      fCol.fillStyle = `rgb(${r},${g},${b})`;
      fCol.fill();

      const roughV = Math.floor(175 + (rng() - 0.5) * 45);
      fRough.beginPath();
      if (ring.segs === 1) {
        fRough.arc(cx, cy, ring.r1, 0, Math.PI * 2);
      } else {
        fRough.arc(cx, cy, ring.r1, a0, a1);
        fRough.arc(cx, cy, ring.r0, a1, a0, true);
        fRough.closePath();
      }
      fRough.fillStyle = `rgb(${roughV},${roughV},${roughV})`;
      fRough.fill();

      // Grout seams
      fCol.strokeStyle = 'rgba(74,64,52,0.48)';
      fCol.lineWidth = 3.2;
      fCol.stroke();

      fBump.beginPath();
      if (ring.segs === 1) {
        fBump.arc(cx, cy, ring.r1, 0, Math.PI * 2);
      } else {
        fBump.arc(cx, cy, ring.r1, a0, a1);
        fBump.arc(cx, cy, ring.r0, a1, a0, true);
        fBump.closePath();
      }
      fBump.strokeStyle = '#333333';
      fBump.lineWidth = 4;
      fBump.stroke();
    }
  });

  // Subtle surface grain speckles
  for (let i = 0; i < 6500; i++) {
    const px = rng() * floorSize;
    const py = rng() * floorSize;
    const sz = 1 + rng() * 2.5;
    const dark = rng() > 0.45;
    fCol.fillStyle = dark ? 'rgba(65,56,46,0.08)' : 'rgba(248,240,224,0.08)';
    fCol.fillRect(px, py, sz, sz);
    fBump.fillStyle = dark ? 'rgba(50,50,50,0.16)' : 'rgba(205,205,205,0.14)';
    fBump.fillRect(px, py, sz, sz);
  }

  // Moss patches near outer edge
  for (let i = 0; i < 42; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 365 + rng() * 135;
    const mx = cx + Math.cos(ang) * dist;
    const my = cy + Math.sin(ang) * dist;
    const mr = 14 + rng() * 34;
    const grad = fCol.createRadialGradient(mx, my, 2, mx, my, mr);
    grad.addColorStop(0, 'rgba(84,96,62,0.34)');
    grad.addColorStop(1, 'rgba(84,96,62,0)');
    fCol.fillStyle = grad;
    fCol.beginPath();
    fCol.arc(mx, my, mr, 0, Math.PI * 2);
    fCol.fill();
  }

  // Painted & inlaid bronze meridian lines
  const drawBronzeRing = (radius: number, width: number) => {
    fCol.strokeStyle = '#9c7840';
    fCol.lineWidth = width;
    fCol.beginPath();
    fCol.arc(cx, cy, radius, 0, Math.PI * 2);
    fCol.stroke();

    fCol.strokeStyle = '#d3a85f';
    fCol.lineWidth = width * 0.45;
    fCol.beginPath();
    fCol.arc(cx, cy, radius, 0, Math.PI * 2);
    fCol.stroke();

    // Smooth metallic sheen in roughness map
    fRough.strokeStyle = '#4a4a4a';
    fRough.lineWidth = width;
    fRough.beginPath();
    fRough.arc(cx, cy, radius, 0, Math.PI * 2);
    fRough.stroke();
  };

  drawBronzeRing(86, 8);
  drawBronzeRing(190, 6);
  drawBronzeRing(300, 10);
  drawBronzeRing(410, 6);
  drawBronzeRing(492, 14);

  // Cardinal compass meridian lines
  fCol.strokeStyle = 'rgba(156,120,64,0.85)';
  fCol.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rStart = i % 2 === 0 ? 28 : 86;
    const rEnd = i % 2 === 0 ? 492 : 300;
    fCol.beginPath();
    fCol.moveTo(cx + Math.cos(a) * rStart, cy + Math.sin(a) * rStart);
    fCol.lineTo(cx + Math.cos(a) * rEnd, cy + Math.sin(a) * rEnd);
    fCol.stroke();
  }

  // Center subtle diamond crest
  fCol.fillStyle = '#332c24';
  fCol.beginPath();
  fCol.arc(cx, cy, 24, 0, Math.PI * 2);
  fCol.fill();
  fCol.strokeStyle = '#d3a85f';
  fCol.lineWidth = 4;
  fCol.stroke();
  fCol.fillStyle = '#b98d4b';
  fCol.beginPath();
  fCol.moveTo(cx, cy - 16);
  fCol.lineTo(cx + 10, cy);
  fCol.lineTo(cx, cy + 16);
  fCol.lineTo(cx - 10, cy);
  fCol.closePath();
  fCol.fill();

  const floorColor = new THREE.CanvasTexture(fColCanvas);
  floorColor.colorSpace = THREE.SRGBColorSpace;
  floorColor.anisotropy = maxAniso;

  const floorRough = new THREE.CanvasTexture(fRoughCanvas);
  floorRough.anisotropy = maxAniso;

  const floorBump = new THREE.CanvasTexture(fBumpCanvas);
  floorBump.anisotropy = maxAniso;

  // 2. Weathered basalt / sandstone pillar texture
  const sSize = 512;
  const sColCanvas = document.createElement('canvas');
  sColCanvas.width = sSize;
  sColCanvas.height = sSize;
  const sCol = sColCanvas.getContext('2d')!;
  const sRoughCanvas = document.createElement('canvas');
  sRoughCanvas.width = sSize;
  sRoughCanvas.height = sSize;
  const sRough = sRoughCanvas.getContext('2d')!;

  sCol.fillStyle = '#7b746a';
  sCol.fillRect(0, 0, sSize, sSize);
  sRough.fillStyle = '#d4d4d4';
  sRough.fillRect(0, 0, sSize, sSize);

  for (let y = 0; y < sSize; y += 64) {
    const shade = 104 + Math.floor((rng() - 0.5) * 24);
    sCol.fillStyle = `rgb(${shade + 8}, ${shade + 3}, ${shade - 4})`;
    sCol.fillRect(0, y, sSize, 62);
    sCol.fillStyle = 'rgba(38,34,30,0.45)';
    sCol.fillRect(0, y + 62, sSize, 2);

    const rv = 185 + Math.floor((rng() - 0.5) * 40);
    sRough.fillStyle = `rgb(${rv},${rv},${rv})`;
    sRough.fillRect(0, y, sSize, 62);
  }
  for (let i = 0; i < 2400; i++) {
    const x = rng() * sSize;
    const y = rng() * sSize;
    sCol.fillStyle = rng() > 0.5 ? 'rgba(40,36,32,0.1)' : 'rgba(220,210,196,0.08)';
    sCol.fillRect(x, y, 2 + rng() * 3, 1 + rng() * 4);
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

  // 3. Brushed metal roughness streak map
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 256;
  mCanvas.height = 256;
  const mCtx = mCanvas.getContext('2d')!;
  mCtx.fillStyle = '#555555';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 55 + Math.floor(rng() * 75);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 256, 1);
  }
  const metalRough = new THREE.CanvasTexture(mCanvas);
  metalRough.wrapS = THREE.RepeatWrapping;
  metalRough.wrapT = THREE.RepeatWrapping;

  // 4. Soft radial contact shadow decal
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shCtx = shCanvas.getContext('2d')!;
  const shGrad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(20,16,12,0.72)');
  shGrad.addColorStop(0.55, 'rgba(20,16,12,0.34)');
  shGrad.addColorStop(1, 'rgba(20,16,12,0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  return {
    floorColor,
    floorRough,
    floorBump,
    stoneColor,
    stoneRough,
    metalRough,
    contactShadow,
    dispose: () => {
      floorColor.dispose();
      floorRough.dispose();
      floorBump.dispose();
      stoneColor.dispose();
      stoneRough.dispose();
      metalRough.dispose();
      contactShadow.dispose();
    },
  };
}
