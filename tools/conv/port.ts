import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { FIGHTER_CLASSES, FIGHTER_PROFILES } from '@REPO@/src/game/types';
import * as THREE from 'three';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
window.addEventListener('error',e=>log('ERR '+e.message));const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){document.body.style.margin='0';const W=480,H=560,O=120,OH=140;const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');await e.environment.setStage('courtyard');e.input.sample=()=>({...no});
 const [p,n]=(q.get('part')||'0,1').split(',').map(Number);const list=FIGHTER_CLASSES.filter((_,i)=>i%n===p);
 const sheet=document.createElement('canvas');sheet.width=O*list.length;sheet.height=OH*2;const g=sheet.getContext('2d')!;
 for(let c=0;c<list.length;c++){const cls=list[c];e.setFighterClass(0,cls);e.setFighterClass(1,cls);await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await sleep(2500);
  e.startMatch();let k=0;while(e.phase!=='fighting'&&k++<900){e.simTime+=1/60;e.updateSimulation(1/60)}for(let i=0;i<50;i++){e.simTime+=1/60;e.updateSimulation(1/60)}
  for(let s=0;s<2;s++){const f=e.fighters[s],o=e.fighters[1-s];const keep=e.updateCamera;
   e.updateCamera=()=>{const h=new THREE.Vector3();const b=f.rig.group.getObjectByName('Bip01_Head');if(b){b.updateWorldMatrix(true,false);h.setFromMatrixPosition(b.matrixWorld)}else h.copy(f.ragdoll.pos[0]);
    const a=f.yaw+(s?-.45:.45);const D=1.5*f.scale;const y=h.y+.05*f.scale;e.camera.fov=22;e.camera.near=.05;e.camera.position.set(h.x+Math.sin(a)*D,y+.05,h.z+Math.cos(a)*D);e.camera.lookAt(h.x,y,h.z);e.camera.updateProjectionMatrix();e.camera.updateMatrixWorld();
    // only the fighter, on a plain ground of its own colour
    const own=new Set<any>();for(let x=f.rig.group;x;x=x.parent)own.add(x);const col=new THREE.Color(FIGHTER_PROFILES[cls].accentHex).lerp(new THREE.Color(0x1a1614),.62);
    e.scene.children.forEach((x:any)=>{if(!own.has(x)&&!x.isLight&&!x.getObjectByProperty?.('isLight',true))x.visible=false});e.arena?.group&&(e.arena.group.visible=false);o.rig.group.visible=false;for(const w of [f.rig.weaponGroup,f.rig.offhandGroup])w.children.forEach((c:any)=>c.visible=false);e.scene.background=col;e.scene.fog=null;};
   e.onFrame(1/60);e.updateCamera=keep;g.imageSmoothingQuality='high';g.drawImage(e.renderer.domElement,O*c,OH*s,O,OH);
   const one=document.createElement('canvas');one.width=O;one.height=OH;one.getContext('2d')!.drawImage(sheet,O*c,OH*s,O,OH,0,0,O,OH);const bl=await new Promise<Blob>(r=>one.toBlob((b:any)=>r(b),'image/webp',.86));await fetch(`/out?s=1&p=port/${cls}_${s}.webp`,{method:'POST',body:bl});
   e.scene.children.forEach((x:any)=>x.visible=true);}
 }
 const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.9));await fetch('/out?s=1&p=shots/port'+p+'.jpg',{method:'POST',body:bl});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
