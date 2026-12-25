import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { loadWeaponProp } from '@REPO@/src/game/rendering/weaponProps';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
window.addEventListener('error',e=>log('ERR '+e.message));
// views: c=classes ; v = list of  y:halfHeight:yaw:pitch   (rows = class, wide shots rotated so weapon is horizontal)
async function main(){
 const cls=(q.get('c')||'ronin').split(',') as any[];const views=(q.get('v')||'0.4:1.15:0:0').split(',').map(v=>v.split(':').map(Number));
 const W=+(q.get('w')||1500),H=+(q.get('h')||300);const cols=+(q.get('cols')||1);const n=cls.length*views.length;const rows=Math.ceil(n/cols);
 const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W*cols,H*rows);r.setScissorTest(true);r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=+(q.get('e')||1);r.shadowMap.enabled=true;
 const hdr=await new HDRLoader().loadAsync('/assets/env/'+(q.get('env')||'ninomaru_teien')+'.hdr');hdr.mapping=THREE.EquirectangularReflectionMapping;const env=new THREE.PMREMGenerator(r).fromEquirectangular(hdr).texture;
 let k=0;let info='';
 for(const c of cls){const p=await loadWeaponProp(c,1);if(!p){log('no prop '+c);k+=views.length;continue}
  const s=new THREE.Scene();s.background=new THREE.Color(+(q.get('bg')||0x6f757a));s.environment=env;const l=new THREE.DirectionalLight(0xfff0dd,2.2);l.position.set(2,4,5);l.castShadow=true;l.shadow.mapSize.set(2048,2048);const sc=l.shadow.camera;sc.left=sc.bottom=-2;sc.right=sc.top=2;l.shadow.normalBias=.002;l.shadow.bias=-.0005;s.add(l);
  const turn=new THREE.Group();turn.rotation.z=-Math.PI/2;turn.add(p.object);s.add(turn); // +Y -> +X
  let tri=0;p.object.traverse((o:any)=>{if(o.isMesh)tri+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3});
  const bb=new THREE.Box3().setFromObject(turn);info+=`${c} tris ${tri} x ${bb.min.x.toFixed(3)}..${bb.max.x.toFixed(3)} thick ${(bb.max.y-bb.min.y).toFixed(3)} ${(bb.max.z-bb.min.z).toFixed(3)} y ${bb.min.y.toFixed(3)}..${bb.max.y.toFixed(3)} z ${bb.min.z.toFixed(3)}..${bb.max.z.toFixed(3)}\n`;
  if(q.get('marks'))for(const y of q.get('marks')!.split(',').map(Number)){const m=new THREE.Mesh(new THREE.TorusGeometry(.03,.002,6,24).rotateY(Math.PI/2),new THREE.MeshBasicMaterial({color:0xff2020}));m.position.x=y;s.add(m)}
  for(const [y,hh,yaw,pit] of views){turn.rotation.set(0,0,-Math.PI/2);p.object.rotation.y=(yaw||0)+Math.PI/2; // yaw 0: edge(+Z) shown pointing up
   const cam=new THREE.PerspectiveCamera(20,W/H,.01,50);const d=hh/Math.tan(Math.PI/18)*H/W;cam.position.set(y+Math.sin(0)*d,Math.sin(pit||0)*d,Math.cos(pit||0)*d);cam.lookAt(y,0,0);
   const i=k%cols,j=(k/cols)|0;r.setViewport(i*W,H*(rows-1-j),W,H);r.setScissor(i*W,H*(rows-1-j),W,H);r.render(s,cam);k++}}
 log(info);const b=await new Promise<Blob>(x=>r.domElement.toBlob(b=>x(b!),'image/png'));await fetch('/out?s=1&p=shots/'+q.get('key')+'.png',{method:'POST',body:b});
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
