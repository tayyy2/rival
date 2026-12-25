import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createFighter } from '@REPO@/src/game/entities/player';
import { createArenaTextures } from '@REPO@/src/game/rendering/textures';
import { writeMartialPose } from '@REPO@/src/game/animation/poses';
import { getWeaponSpec } from '@REPO@/src/game/weapons/definitions';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
console.warn=(...a:any[])=>{log('WARN '+a.map(x=>x?.stack||x).join(' ').slice(0,400))};
window.addEventListener('error',e=>log('ERR '+e.message));
async function main(){
 const cls=(q.get('c')||'ronin,warden,breaker,vanguard,shinobi').split(',') as any[];const poses=(q.get('p')||'idle:0').split(',');const yaw=+(q.get('yaw')||0.6);const dist=+(q.get('d')||3.1),cy=+(q.get('y')||1.0);
 const W=+(q.get("w")||320),H=+(q.get('h')||400);const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W*cls.length,H*poses.length);r.setScissorTest(true);r.toneMapping=THREE.ACESFilmicToneMapping;r.shadowMap.enabled=true;
 const env=new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(),.04).texture;const tex=createArenaTextures(4);
 for(let i=0;i<cls.length;i++){const f=createFighter(+(q.get('slot')||0) as any,cls[i],'kbm','local' as any,tex);await f.rig.ready;
  const s=new THREE.Scene();s.background=new THREE.Color(0x9aa4ab);s.environment=env;s.environmentIntensity=.7;const l=new THREE.DirectionalLight(0xfff0dd,2.6);l.position.set(3,5,4);l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.camera.left=l.shadow.camera.bottom=-3;l.shadow.camera.right=l.shadow.camera.top=3;l.shadow.normalBias=.02;s.add(l);
  const fl=new THREE.Mesh(new THREE.PlaneGeometry(20,20).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x777777}));fl.receiveShadow=true;s.add(fl);s.add(f.rig.group);
  poses.forEach((pp,j)=>{const [anim,t]=pp.split(':');const rd=f.ragdoll;
   if(anim==='ko'){rd.resetAt(0,0,0);rd.poseBlend=0;rd.applyImpulse(1.5,2,-4,1);for(let k=0;k<200;k++)rd.step(1/90,[],k/90,0,0)}
   else{rd.poseBlend=.94;rd.resetAt(0,0,0);writeMartialPose(rd.target,0,0,0,0,f.scale,{anim:anim as any,t:+t,speedRatio:1,time:+(t)+.35,isBrute:false,twoHanded:getWeaponSpec(cls[i]).twoHanded,fighterClass:cls[i],weaponDirOut:(rd as any).weaponDirTarget??rd.weaponDir,weaponEdgeOut:(rd as any).weaponEdgeTarget??rd.weaponEdge} as any);for(let k=0;k<60;k++)rd.step(1/90,[],0,0,0)}
   const c=new THREE.PerspectiveCamera(38,W/H,.05,50);const foc=anim==='ko'?rd.pos[0]:new THREE.Vector3(0,cy,0);c.position.set(foc.x+Math.sin(yaw)*dist,foc.y+.35+(anim==='ko'?1.2:0),foc.z+Math.cos(yaw)*dist);c.lookAt(foc);
   (f.rig as any).setWings?.(+(q.get('wings')||0));for(let k=0;k<90;k++)f.rig.syncFromRagdoll(rd,0,0,0,false,0,false,c.position);
   r.setViewport(i*W,H*(poses.length-1-j),W,H);r.setScissor(i*W,H*(poses.length-1-j),W,H);r.render(s,c)})}
 const b=await new Promise<Blob>(x=>r.domElement.toBlob(b=>x(b!),'image/png'));await fetch('/out?s=1&p=shots/'+q.get('key')+'.png',{method:'POST',body:b});
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
