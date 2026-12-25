import { StrikeboundEngine } from 'SRC/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){const d=document.createElement('div');d.style.cssText='width:1920px;height:1080px';document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');e.setFighterClass(0,'ronin');e.setFighterClass(1,'monk');await Promise.all(e.fighters.map((f:any)=>f.rig.ready));
 const gl=e.renderer.getContext();const px=new Uint8Array(4);const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
 e.pipeline.watchFrameRate=()=>{};e.input.sample=()=>({...no});
 for(const st of (q.get("sts")||"courtyard,dusk,dawn,sky,ocean").split(",")){e.setStage(st);const t=performance.now();await e.environment.setStage(st);const load=performance.now()-t;
  e.startMatch();let n=0;while(e.phase!=='fighting'&&n++<900){e.simTime+=1/60;e.updateSimulation(1/60)}
  const [f0,f1]=e.fighters;const p0=e.renderer.info.programs.length;const out:string[]=[];let first=0;
  for(const [a,x,z] of [[0,0,0],[180,0,0],[90,11,0]]){f0.x=x-1.7*Math.cos(a*Math.PI/180);f0.z=z+1.7*Math.sin(a*Math.PI/180);f1.x=2*x-f0.x;f1.z=2*z-f0.z;e.duelCamSide=a*Math.PI/180;for(let i=0;i<60;i++){e.simTime+=1/60;e.updateSimulation(1/60)}
   const t1=performance.now();e.onFrame(1/60);sync();first=Math.max(first,performance.now()-t1);for(let i=0;i<20;i++)e.onFrame(1/60);sync();
   const ts:number[]=[];for(let k=0;k<6;k++){const t0=performance.now();for(let i=0;i<20;i++)e.onFrame(1/60);sync();ts.push((performance.now()-t0)/20)}ts.sort((a,b)=>a-b);out.push(a+'°:'+ts[1].toFixed(2)+'ms');
   e.renderer.info.autoReset=false;e.renderer.info.reset();e.onFrame(1/60);out.push(e.renderer.info.render.triangles+'tri '+e.renderer.info.render.calls+'dc');e.renderer.info.autoReset=true}
  await log(q.get('key')+' '+st+' load '+load.toFixed(0)+' first '+first.toFixed(0)+' programs '+p0+'->'+e.renderer.info.programs.length+' | '+out.join(' '))}
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
