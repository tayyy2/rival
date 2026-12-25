import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
// w=names & v=y:halfHeight:yaw(deg):pitch(deg),...   weapon lies along +X; yaw 0 looks at its flat side with the edge up
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});window.addEventListener('error',e=>log('ERR '+e.message));
async function main(){const names=q.get('w')!.split(','),cols=+(q.get('cols')||1);const W=+(q.get('W')||1500),H=+(q.get('H')||300);
 const views=(q.get('v')||'0.4:0.9:0:0,0.4:0.9:180:0').split(',').map(v=>v.split(':').map(Number));const rows=Math.ceil(names.length*views.length/cols);
 const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W*cols,H*rows);r.setScissorTest(true);r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=+(q.get('e')||.9);r.shadowMap.enabled=true;
 const env=new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(),.03).texture;let k=0;
 for(const n of names){const g=(await new GLTFLoader().loadAsync(`/assets/weapons/${n}/${n}.${/ornate|antique/.test(n)?"gltf":"glb"}`)).scene;
  g.traverse((o:any)=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;for(const t of [o.material.map,o.material.normalMap,o.material.roughnessMap])if(t)t.anisotropy=8}});
  const s=new THREE.Scene();s.background=new THREE.Color(0x6a6c6e);s.environment=env;s.environmentIntensity=.55;const l=new THREE.DirectionalLight(0xfff0dd,2.6);l.position.set(1.5,4,4);l.castShadow=true;l.shadow.mapSize.set(2048,2048);const c=l.shadow.camera;c.left=c.bottom=-2;c.right=c.top=2;l.shadow.normalBias=.001;l.shadow.bias=-.0003;s.add(l);
  const turn=new THREE.Group();turn.rotation.z=-Math.PI/2;turn.add(g);s.add(turn);
  for(const [y,hw,yaw,pit] of views){g.rotation.y=Math.PI/2+(yaw||0)*Math.PI/180;const p=(pit||0)*Math.PI/180;const cam=new THREE.PerspectiveCamera(20,W/H,.01,50);const d=hw/Math.tan(Math.PI/18)*H/W;cam.position.set(y,Math.sin(p)*d,Math.cos(p)*d);cam.lookAt(y,0,0);
   const i=k%cols,j=(k/cols)|0;r.setViewport(i*W,H*(rows-1-j),W,H);r.setScissor(i*W,H*(rows-1-j),W,H);r.render(s,cam);k++}}
 const b=await new Promise<Blob>(x=>r.domElement.toBlob(b=>x(b!),'image/jpeg',.92));await fetch('/out?s=1&p=shots/'+q.get('key')+'.jpg',{method:'POST',body:b});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
