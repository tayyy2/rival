import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { FIGHTER_CLASSES } from '@REPO@/src/game/types';
import * as THREE from 'three';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
window.addEventListener('error',e=>log('ERR '+e.message));const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){document.body.style.margin='0';const W=420,H=640;const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');await e.environment.setStage('courtyard');e.input.sample=()=>({...no});
 const list=(q.get('c')||FIGHTER_CLASSES.join(',')).split(',') as any[];const views=(q.get('v')||'front,side,back,head').split(',');
 const slots=(q.get('slots')||'0').split(',').map(Number);
 const sheet=document.createElement('canvas');sheet.width=W*views.length*slots.length;sheet.height=H*list.length;const g=sheet.getContext('2d')!;
 for(let c=0;c<list.length;c++){const cls=list[c];e.setFighterClass(0,cls);e.setFighterClass(1,cls);await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await sleep(2500);
  e.startMatch();let k=0;while(e.phase!=='fighting'&&k++<900){e.simTime+=1/60;e.updateSimulation(1/60)}for(let i=0;i<50;i++){e.simTime+=1/60;e.updateSimulation(1/60)}
  slots.forEach((s,si)=>views.forEach((v,vi)=>{const f=e.fighters[s],o=e.fighters[1-s];const keep=e.updateCamera;
   e.updateCamera=()=>{const h=new THREE.Vector3(),r=new THREE.Vector3();const b=f.rig.group.getObjectByName('Bip01_Head'),p=f.rig.group.getObjectByName('Bip01_Pelvis');for(const [x,t] of [[b,h],[p,r]] as any){x.updateWorldMatrix(true,false);t.setFromMatrixPosition(x.matrixWorld)}
    const hd=v.startsWith('head');const at=hd?h.setY(h.y+.03*f.scale):r.setY(.98*f.scale);const a=f.yaw+({front:.35,side:1.7,back:Math.PI+.4,head:.3,headside:1.5,headback:Math.PI,arms:.1} as any)[v];const D=(hd?2.3:6.3)*f.scale;
    e.camera.fov=22;e.camera.near=.05;e.camera.position.set(at.x+Math.sin(a)*D,at.y+(hd?.05:.35),at.z+Math.cos(a)*D);if(v[0]==='R'||v[0]==='L'){const b=f.rig.group.getObjectByName('Bip01_'+v[0]+'_Hand');b.updateWorldMatrix(true,false);at.setFromMatrixPosition(b.matrixWorld);const out=at.clone().sub(r);out.y=0;out.normalize();if(v[1]==='i')out.negate();e.camera.position.copy(at).addScaledVector(out,1.5).add(new THREE.Vector3(0,.5,0));{const fb=f.rig.group.getObjectByName('Bip01_'+v[0]+'_Finger1');if(fb){fb.updateWorldMatrix(true,false);at.setFromMatrixPosition(fb.matrixWorld)}}}e.camera.lookAt(at);e.camera.updateProjectionMatrix();e.camera.updateMatrixWorld();
    const own=new Set<any>();for(let x=f.rig.group;x;x=x.parent)own.add(x);
    e.scene.children.forEach((x:any)=>{if(!own.has(x)&&!x.isLight&&!x.getObjectByProperty?.('isLight',true))x.visible=false});e.arena?.group&&(e.arena.group.visible=false);const only=q.get('only'),hide=q.get('hide');if(only||hide)f.rig.group.traverse((m:any)=>{if(m.isMesh){const n=m.material.name;m.visible=only?only.split(',').includes(n):!hide!.split(',').includes(n)}});if(q.get('nw'))for(const w of [f.rig.weaponGroup,f.rig.offhandGroup])w.children.forEach((c:any)=>c.visible=false);o.rig.group.visible=false;f.rig.group.visible=true;e.scene.background=new THREE.Color(0x77736c);e.scene.fog=null;};
   e.onFrame(1/60);e.updateCamera=keep;g.drawImage(e.renderer.domElement,W*(si*views.length+vi),H*c,W,H);e.scene.children.forEach((x:any)=>x.visible=true);}));
  g.fillStyle='#fff';g.font='28px sans-serif';g.fillText(cls,8,H*c+30);}
 const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.9));await fetch('/out?s=1&p=shots/look_'+q.get('key')+'.jpg',{method:'POST',body:bl});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
