import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createFighter } from '@REPO@/src/game/entities/player';
import { createArenaTextures } from '@REPO@/src/game/rendering/textures';
import { writeMartialPose } from '@REPO@/src/game/animation/poses';
import { getWeaponSpec } from '@REPO@/src/game/weapons/definitions';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
console.warn=(...a:any[])=>{log('WARN '+a.map(x=>x?.stack||x).join(' ').slice(0,400))};console.error=(...a:any[])=>{log('CERR '+a.map(x=>x?.stack||x).join(' ').slice(0,900))};
window.addEventListener('error',e=>log('ERR '+e.message));
const over=(q.get('over')||'').split(',').filter(Boolean);
THREE.DefaultLoadingManager.setURLModifier(u=>{for(const o of over)if(u.includes(o))return '/s/wout/'+u.split('/').slice(u.includes('/weapons/')?-3:-2).join('/');return u});
// v = yaw/dist/height/pose:t[/slot] ; ...
async function main(){
 const cls=(q.get('c')||'').split(',').filter(Boolean),raw=(q.get('raw')||'').split(',').filter(Boolean);
 const views=(q.get('v')||'0.4/3.3/1/idle:0').split(';').map(s=>{const a=s.split('/');return{yaw:+a[0],d:+a[1],y:+a[2],pose:a[3]||'idle:0',wing:+(a[4]||0)}});
 const slots=(q.get('slot')||'0').split(',').map(Number);
 const W=+(q.get('w')||380),H=+(q.get('h')||560);const cols=(raw.length||cls.length*slots.length);const byRow=q.get('t')==='1';const nx=byRow?views.length:cols,ny=byRow?cols:views.length;
 const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W*nx,H*ny);r.setScissorTest(true);r.toneMapping=THREE.ACESFilmicToneMapping;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
 const env=new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(),.04).texture;const tex=createArenaTextures(4);let idx=0;
 const jobs:any[]=raw.length?raw.map(x=>({raw:x})):cls.flatMap(c=>slots.map(s=>({c,s})));
 for(const J of jobs){const i=idx++;
  const s=new THREE.Scene();s.background=new THREE.Color(+(q.get('bg')||0x8e979e));s.environment=env;s.environmentIntensity=.7;const l=new THREE.DirectionalLight(0xfff0dd,2.6);l.position.set(3,5,4);l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.camera.left=l.shadow.camera.bottom=-2.6;l.shadow.camera.right=l.shadow.camera.top=2.6;l.shadow.normalBias=.02;s.add(l);
  const fl=new THREE.Mesh(new THREE.PlaneGeometry(20,20).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x777777}));fl.receiveShadow=true;s.add(fl);
  let f:any=null,obj:THREE.Object3D;
  if(J.raw){const g=await new GLTFLoader().loadAsync('/s/'+J.raw);obj=g.scene;if(!J.raw.includes('weapon')){const b=new THREE.Box3().setFromObject(obj);obj.scale.setScalar(1.75/(b.max.y-b.min.y)*1)}obj.traverse((o:any)=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false;const m=o.material;if(/opac/.test(m.name)){m.alphaToCoverage=true;m.alphaTest=.25}else if(o.geometry.attributes.color)m.vertexColors=true}});s.add(obj)}
  else{f=createFighter(J.s as any,J.c as any,'kbm','local' as any,tex);await f.rig.ready;obj=f.rig.group;s.add(obj)}
  views.forEach((v,j)=>{let foc=new THREE.Vector3(0,v.y,0),ko=false;
   if(f){const [anim,t]=v.pose.split(':');const rd=f.ragdoll;ko=anim==='ko';
    if(ko){rd.resetAt(0,0,0);rd.poseBlend=0;rd.applyImpulse(1.5*(+t||1),2,-4*(+t||1),1);for(let k=0;k<200;k++)rd.step(1/90,[],k/90,0,0);foc=rd.pos[0].clone()}
    else{rd.poseBlend=.94;rd.resetAt(0,0,0);writeMartialPose(rd.target,0,0,0,0,f.scale,{anim:anim as any,t:+t,speedRatio:1,time:+(t)+.35,isBrute:false,twoHanded:getWeaponSpec(J.c).twoHanded,fighterClass:J.c,weaponDirOut:(rd as any).weaponDirTarget??rd.weaponDir,weaponEdgeOut:(rd as any).weaponEdgeTarget??rd.weaponEdge} as any);for(let k=0;k<60;k++)rd.step(1/90,[],0,0,0)}}
   const c=new THREE.PerspectiveCamera(38,W/H,.05,50);const lift=v.d<1.6?.04:.35;c.position.set(foc.x+Math.sin(v.yaw)*v.d,foc.y+lift+(ko?1.2:0),foc.z+Math.cos(v.yaw)*v.d);c.lookAt(foc);
   if(f)for(let k=0;k<(+(q.get('sync')||50));k++)f.rig.syncFromRagdoll(f.ragdoll,k/60,0,0,false,0,false,c.position);
   if(q.get('hide'))obj.traverse((o:any)=>{if(o.isMesh&&!o.isSkinnedMesh)o.visible=false});const undo:any[]=[];if(v.wing){const W=JSON.parse(q.get('wa')||'{}');obj.traverse(o=>{const a=W[o.name];if(a){undo.push([o,o.quaternion.clone()]);const e=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...a.slice(0,3)).normalize(),a[3]*v.wing*Math.PI/180);o.quaternion.multiply(e)}})}
   const x=byRow?j:i,y=ny-1-(byRow?i:j);r.setViewport(x*W,H*y,W,H);r.setScissor(x*W,H*y,W,H);r.render(s,c);undo.forEach(([o,qq])=>o.quaternion.copy(qq))})}
 const b=await new Promise<Blob>(x=>r.domElement.toBlob(b=>x(b!),'image/png'));await fetch('/out?s=1&p=shots/'+q.get('key')+'.png',{method:'POST',body:b});
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
