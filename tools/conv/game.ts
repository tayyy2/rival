import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import * as THREE from 'three';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
console.warn=(...a:any[])=>{log('WARN '+a.map(x=>x?.stack||x).join(' ').slice(0,300))};console.error=(...a:any[])=>{log('CERR '+a.map(x=>x?.stack||x).join(' ').slice(0,900))};
window.addEventListener('error',e=>log('ERR '+e.message));
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function main(){
 document.body.style.margin='0';const d=document.createElement('div');d.style.cssText='width:'+(q.get('w')||1600)+'px;height:'+(q.get('h')||900)+'px';document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.isSoftwareGl;await log('soft='+e.isSoftwareGl);
 e.loop.stop();e.setMode('cpu');e.setStage(q.get('stage')||'courtyard');e.setFighterClass(0,q.get('a')||'ronin');e.setFighterClass(1,q.get('b')||'vanguard');
 await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await e.environment.setStage(q.get('stage')||'courtyard');await sleep(1500);
 const shot=async(n:string)=>{e.onFrame(1/60);const b=await new Promise<Blob>(x=>e.renderer.domElement.toBlob((b:any)=>x(b),'image/jpeg',.92));await fetch('/out?s=1&p=shots/'+q.get('key')+'_'+n+'.jpg',{method:'POST',body:b})};
 for(let i=0;i<30;i++)e.onFrame(1/60);
 if(!q.get('nohome'))await shot('home');
 e.startMatch();let n=0;const T=(q.get('t')||'200,330,450').split(',').map(Number);
 for(let i=0;i<=Math.max(...T);i++){ if(T.includes(i)){await shot('m'+i)} else e.onFrame(1/60);}
 if(q.get('close')){for(const f of e.fighters){f.hitFlash=0;f.attack=null}}if(q.get('close')){const f=e.fighters[0];const h=f.ragdoll.pos[3];const u=e.updateCamera;e.updateCamera=()=>{const a=f.yaw+.55;e.camera.position.set(h.x+Math.sin(a)*1.5,h.y-.1,h.z+Math.cos(a)*1.5);e.camera.lookAt(h.x,h.y-.18,h.z)};await shot('close');e.updateCamera=u}
 if(q.get('ko')){const f=e.fighters[1];const o=e.fighters[0];o.focus=o.maxFocus;e.phase='fighting';o.attack=null;o.dodgeTimer=0;o.staggerTimer=0;o.ragdollTimer=0;e.startAttack(o,f,'ultimate');for(let i=0;i<45;i++)e.onFrame(1/60);await shot('ult');f.hp=1;for(let i=0;i<60&&!f.dead;i++)e.onFrame(1/60);if(!f.dead){f.dead=true;f.hp=0;f.ragdoll.poseBlend=0;f.ragdoll.applyImpulse(2,2,1,1);e.endRound?.(0,'KO')}for(let i=0;i<110;i++)e.onFrame(1/60);await shot('ko')}
 if(q.get('perf')){const gl=e.renderer.getContext();const px=new Uint8Array(4);const go=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const ts:number[]=[];for(let i=0;i<120;i++){const t=performance.now();e.onFrame(1/60);go();ts.push(performance.now()-t)}ts.sort((a,b)=>a-b);const dbg=gl.getExtension('WEBGL_debug_renderer_info');await log(`perf median ${ts[60].toFixed(1)}ms p95 ${ts[114].toFixed(1)}ms level ${e.pipeline?.level} ${gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)} calls ${e.renderer.info.render.calls}`)}
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
