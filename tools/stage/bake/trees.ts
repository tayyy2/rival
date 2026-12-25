// Photographs scanned trees (Poly Haven, CC0) from four sides in the light of a stage -> public/assets/env/trees_<stage>.webp
// ?st=courtyard : reads the models from /s/dl/mod and <stage>.hdr, posts a raw picture that trees.cjs packs
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
const q = new URLSearchParams(location.search);
const log = (s: string) => fetch('/log', { method: 'POST', body: s });
window.addEventListener('error', (e) => log('ERR ' + e.message));
type Leaf = { a: number[]; b: number[]; keep: number; trans: number; glow: number };
interface Row { model: string; turn: number; leaf: Leaf }
const PINK: Leaf = { a: [0.86, 0.50, 0.58], b: [0.95, 0.76, 0.79], keep: 0.35, trans: 0.8, glow: 0.3 };
const MAPLE: Leaf = { a: [0.30, 0.045, 0.012], b: [0.52, 0.17, 0.025], keep: 0.4, trans: 0.8, glow: 0.12 };
const STAGES: Record<string, { sun: [number, number, number, string]; sky: number; rows: Row[] }> = {
  courtyard: { sun: [91.3, 36, 5.4, '#fff0dc'], sky: 1.3, rows: [{ model: 'jacaranda_tree', turn: 20, leaf: PINK }, { model: 'jacaranda_tree', turn: 200, leaf: PINK }] },
  dusk: { sun: [30, 13, 3, '#ff9a5c'], sky: 1.3, rows: [{ model: 'tree_small_02', turn: 0, leaf: MAPLE }, { model: 'jacaranda_tree', turn: 90, leaf: MAPLE }] },
};
const CELL = 768, COLS = 4, ROWS = 2, PASSES = +(q.get('passes') || 72), SHADOW = 3072;
const dir = (a: number, h: number) => new THREE.Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
const rad = THREE.MathUtils.degToRad;
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
async function main() {
  const id = q.get('st')!; const S = STAGES[id];
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.autoClear = false;
  const soft = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(`/${q.get('hdr') || 's/bakeout'}/${id}.hdr`);
  const px = soft.image as unknown as { data: Float32Array; width: number; height: number };
  const flip = soft.flipY; // rows as three.js samples them
  const radiance = (d: THREE.Vector3) => {
    const u = Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5, v = Math.asin(d.y) / Math.PI + 0.5; const o = new THREE.Vector3(); let n = 0;
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const X = ((Math.floor(u * px.width) + x) % px.width + px.width) % px.width; let Y = Math.min(px.height - 1, Math.max(0, Math.floor(v * px.height) + y)); if (flip) Y = px.height - 1 - Y; const i = (Y * px.width + X) * 4; o.x += px.data[i]; o.y += px.data[i + 1]; o.z += px.data[i + 2]; n++; }
    return o.multiplyScalar(1 / n);
  };
  const mk = (w: number, h: number, type: THREE.TextureDataType, depth: boolean) => new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: depth, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const frame = mk(CELL * COLS, CELL * ROWS, THREE.HalfFloatType, true), sum = mk(CELL * COLS, CELL * ROWS, THREE.FloatType, false);
  const shadow = () => { const t = mk(SHADOW, SHADOW, THREE.UnsignedByteType, true); t.depthTexture = new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedIntType); return t; };
  const maps = [shadow(), shadow()];
  const quad = (frag: string, uniforms: any, blending: THREE.Blending = THREE.NoBlending) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: frag, uniforms, blending, depthTest: false, depthWrite: false, transparent: blending !== THREE.NoBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor })); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); return s; };
  const add = quad('uniform sampler2D t;varying vec2 vUv;void main(){vec4 c=texture2D(t,vUv);gl_FragColor=vec4(c.rgb*c.a,c.a);}', { t: { value: frame.texture } }, THREE.CustomBlending);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear();
  const loaded = new Map<string, THREE.Group>();
  for (let row = 0; row < ROWS; row++) {
    const R = S.rows[row];
    if (!loaded.has(R.model)) { loaded.clear(); loaded.set(R.model, (await new GLTFLoader().loadAsync(`/s/dl/mod/${R.model}/${R.model}.gltf`)).scene); }
    const model = loaded.get(R.model)!;
    const u = { uM: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, tS: { value: maps.map((m) => m.depthTexture) }, uL: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uE: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uEye: { value: new THREE.Vector3() }, uSize: { value: 1 } };
    const holder = new THREE.Group(); holder.add(model); holder.rotation.y = rad(R.turn); holder.position.set(0, 0, 0); holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder);
    const mid = box.getCenter(new THREE.Vector3());
    const scene = new THREE.Scene(); scene.add(holder);
    const shaded: [THREE.Mesh, THREE.Material, THREE.Material][] = [];
    model.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      const src = (m.userData.src ??= m.material) as THREE.MeshStandardMaterial; const leaf = /leaves/.test(src.name);
      src.map!.anisotropy = 8;
      const vert = `varying vec3 vP,vN;varying vec2 vT;varying vec4 vTan;attribute vec4 tangent;void main(){vT=uv;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
      // Leaves are cut out of their picture along its black surroundings
      const cut = leaf ? 'if(max(tex.r,max(tex.g,tex.b))<0.022)discard;' : '';
      const uni = { ...u, tC: { value: src.map }, tN: { value: src.normalMap } };
      const depth = new THREE.ShaderMaterial({ vertexShader: vert, uniforms: uni, side: THREE.DoubleSide, fragmentShader: `varying vec2 vT;uniform sampler2D tC;void main(){vec4 tex=texture2D(tC,vT);${cut}gl_FragColor=vec4(1.);}` });
      const col = new THREE.ShaderMaterial({ vertexShader: vert, uniforms: uni, side: THREE.DoubleSide, fragmentShader: `
        varying vec3 vP,vN;varying vec2 vT;uniform sampler2D tC,tN;uniform sampler2D tS[2];uniform mat4 uM[2];uniform vec3 uL[2],uE[2],uEye;uniform float uSize;
        float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float no(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
        float lit(sampler2D t,mat4 m,vec3 p){vec3 c=(m*vec4(p,1.)).xyz*.5+.5;return step(c.z-.0009,texture2D(t,c.xy).r);}
        void main(){vec4 tex=texture2D(tC,vT);${cut}
          vec3 n=normalize(vN);vec3 v=normalize(uEye);
          vec3 a=tex.rgb;
          ${leaf ? `float l=dot(a,vec3(.3,.6,.1));float g=no(vP*9./uSize)*.6+no(vP*31./uSize)*.4;vec3 paint=mix(vec3(${R.leaf.a}),vec3(${R.leaf.b}),smoothstep(.3,.7,g));a=mix(paint*clamp(.6+l*3.4,.6,1.4),a,${(R.leaf.keep * 0.25).toFixed(3)});` : 'a*=.8;'}
          if(dot(n,v)<0.)n=-n;
          vec3 o=vec3(0.);
          for(int i=0;i<2;i++){float s=i==0?lit(tS[0],uM[0],vP):lit(tS[1],uM[1],vP);float d=dot(n,uL[i]);${leaf ? `s=mix(${R.leaf.glow},1.,s);` : ''}
            o+=uE[i]*s*a*(max(d,0.)${leaf ? `+max(-d,0.)*${R.leaf.trans.toFixed(2)}*vec3(1.15,1.,.8)` : ''})/3.14159;
            vec3 hv=normalize(uL[i]+v);${leaf ? 'o+=uE[i]*s*max(d,0.)*pow(max(dot(n,hv),0.),24.)*.035;' : ''}}
          gl_FragColor=vec4(o,1.);}` });
      shaded.push([m, depth, col]);
    });
    const size = box.max.y - box.min.y; u.uSize.value = size;
    const r = box.getSize(new THREE.Vector3()).length() * 0.52;
    const sunC = new THREE.Color(S.sun[3]).multiplyScalar(S.sun[2]);
    // The picture is square and as high as the tree, or as wide if it spreads farther; its foot stands at 3 % from below
    const half = Math.max(size * 0.5 / 0.95, Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)) * 1.01;
    log(`${id} row ${row} ${R.model} size ${size.toFixed(1)} half ${half.toFixed(1)}`);
    const lamp = new THREE.OrthographicCamera(-r, r, r, -r, 0, r * 2.2), cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, half * 8);
    for (let p = 0; p < PASSES; p++) {
      const j = [halton(p + 1, 2), halton(p + 1, 3), halton(p + 1, 5), halton(p + 1, 7)];
      const dirs = [dir(rad(S.sun[0] + (j[0] - 0.5) * 1.6), rad(S.sun[1] + (j[1] - 0.5) * 1.6)), dir(j[2] * 6.28318, Math.asin(j[3] * 1.7 - 0.7))];
      const sky = radiance(dirs[1]).multiplyScalar(S.sky * 4 * Math.PI * 0.85);
      u.uE.value[0].set(sunC.r, sunC.g, sunC.b); u.uE.value[1].copy(sky);
      for (let k = 0; k < 2; k++) {
        lamp.position.copy(mid).addScaledVector(dirs[k], r * 1.1); lamp.up.set(0, 1, 0.001); lamp.lookAt(mid); lamp.updateMatrixWorld(); lamp.updateProjectionMatrix();
        u.uL.value[k].copy(dirs[k]); u.uM.value[k].multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse);
        for (const [m, d] of shaded) m.material = d;
        u.tS.value = [null, null] as any;
        renderer.setRenderTarget(maps[k]); renderer.clear(); renderer.render(scene, lamp);
        u.tS.value = maps.map((m) => m.depthTexture);
      }
      for (const [m, , c] of shaded) m.material = c;
      renderer.setRenderTarget(frame); if (row === 0 || p === 0) { /* whole frame */ } frame.scissorTest = false; renderer.clear();
      for (let c = 0; c < COLS; c++) {
        // Column 0 looks into the sun
        const at = dir(rad(S.sun[0] - (c / (COLS - 1)) * 180 + 180), rad(4));
        u.uEye.value.copy(at);
        const foot = new THREE.Vector3(0, box.min.y + half * (1 - 0.06), 0);
        cam.position.copy(foot).addScaledVector(at, half * 4); cam.lookAt(foot);
        cam.setViewOffset(CELL, CELL, halton(p + 1, 11) - 0.5, halton(p + 1, 13) - 0.5, CELL, CELL); cam.updateMatrixWorld();
        frame.viewport.set(c * CELL, row * CELL, CELL, CELL); renderer.setRenderTarget(frame); renderer.render(scene, cam);
      }
      frame.viewport.set(0, 0, CELL * COLS, CELL * ROWS);
      renderer.setRenderTarget(sum); renderer.render(add, flat);
      if (p % 12 === 11) { renderer.getContext().finish(); await new Promise((r2) => setTimeout(r2, 20)); }
    }
  }
  const W = CELL * COLS, H = CELL * ROWS; const buf = new Float32Array(W * H * 4); renderer.readRenderTargetPixels(sum, 0, 0, W, H, buf);
  const max = PASSES;
  for (let i = 3; i < buf.length; i += 4) buf[i] /= max;
  for (let i = 0; i < W * H; i++) { const a = buf[i * 4 + 3] * max; for (let c = 0; c < 3; c++) buf[i * 4 + c] = a > 0 ? buf[i * 4 + c] / a : 0; }
  await fetch(`/out?s=1&p=bakeout/trees_${id}.raw`, { method: 'POST', body: buf });
}
main().catch((e) => log('ERR ' + (e.stack || e))).finally(() => log('DONE ' + q.get('key') + (q.get('tag') || '')));
