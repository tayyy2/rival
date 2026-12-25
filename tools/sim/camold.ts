import { StrikeboundEngine } from '@TOOLS@/backup/src_1200/game/core/engine';import { computeEnemyAiInput } from '@TOOLS@/backup/src_1200/game/entities/enemy';import * as THREE from 'three';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
async function main(){const d=document.createElement('div');d.style.cssText='width:160px;height:90px';document.body.appendChild(d);const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('cpu');e.camera.aspect=16/9;e.camera.updateProjectionMatrix();
 const [f0,f1]=e.fighters;e.input.sample=(b:string)=>b==='cpu'?{moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0}:computeEnemyAiInput(e.fighters[0],e.fighters[1],e.camera,'master',true,1/60);
 const w:number[]=[],fov:number[]=[],hz:number[]=[];let out=0,n=0,occ=0;const v=new THREE.Vector3(),pd=new THREE.Vector3(),cd=new THREE.Vector3();
 for(let r=0;r<8;r++){e.startMatch();e.fighters[0].binding='kbm';let i=0;let pf=e.camera.fov;while(e.phase!=='round_end'&&i++<4000){e.simTime+=1/60;e.updateSimulation(1/60);e.camera.updateMatrixWorld();if(e.phase!=='fighting'){e.camera.getWorldDirection(pd);continue}
  e.camera.getWorldDirection(cd);w.push(cd.angleTo(pd)*180/Math.PI*60);pd.copy(cd);fov.push(Math.abs(e.camera.fov-pf)*60);pf=e.camera.fov;n++;
  let ndc:number[]=[];for(const f of e.fighters){v.set(f.x,1,f.z).project(e.camera);ndc.push(v.x);if(Math.abs(v.x)>.93||Math.abs(v.y)>.95)out++}if(Math.abs(ndc[0]-ndc[1])<.06)occ++}}
 const p=(a:number[],x:number)=>[...a].sort((a,b)=>a-b)[Math.floor(x*(a.length-1))].toFixed(1);
 await log('camera turn deg/s: median '+p(w,.5)+' p90 '+p(w,.9)+' p99 '+p(w,.99)+' max '+p(w,1)+' | fov deg/s p99 '+p(fov,.99)+' | off screen '+(100*out/n).toFixed(2)+'% | fighters overlap '+(100*occ/n).toFixed(1)+'% of '+n)}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
