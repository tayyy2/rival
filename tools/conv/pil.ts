import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
console.error=(...a:any[])=>{log('CERR '+a.map(x=>x?.stack||x).join(' ').slice(0,600))};window.addEventListener('error',e=>log('ERR '+e.message));
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){document.body.style.margin='0';const W=640,H=400;const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');await e.environment.setStage('courtyard');
 const sheet=document.createElement('canvas');sheet.width=W*3;sheet.height=H*2;const g=sheet.getContext('2d')!;
 e.setFighterClass(0,'ronin');e.setFighterClass(1,'monk');await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await sleep(300);
 const [f0,f1]=e.fighters;e.input.sample=()=>({...no});e.startMatch();let n=0;while(e.phase!=='fighting'&&n++<900){e.simTime+=1/60;e.updateSimulation(1/60)}
 f0.binding='kbm';f1.binding='arrows';const P=e.arena.pillars;await log('pillars '+JSON.stringify(P.slice(0,2)));
 const shot=(c:number,r:number,pi:number,dist:number,side:number,off:number)=>{const p=P[pi];const R=Math.hypot(p.x,p.z),ux=p.x/R,uz=p.z/R;
  // camera outside the pillar looking in; fighters inside
  const place=()=>{f0.x=p.x-ux*1.6;f0.z=p.z-uz*1.6;f1.x=f0.x-uz*side-ux*off;f1.z=f0.z+ux*side-uz*off;f0.vx=f0.vz=f1.vx=f1.vz=0;};
  const u=e.updateCamera;e.updateCamera=()=>{e.camera.position.set(p.x+ux*dist,2.1,p.z+uz*dist);e.camera.lookAt(p.x-ux*2,1.1,p.z-uz*2)};
  for(let k=0;k<30;k++){place();e.simTime+=1/60;e.updateSimulation(1/60)}place();e.onFrame(1/60);e.updateCamera=u;g.drawImage(e.renderer.domElement,W*c,H*r,W,H)};
 shot(0,0,0,4,1.8,0);shot(1,0,1,4,1.8,0);shot(2,0,2,2.5,.6,1.4);shot(0,1,3,2.2,1.2,3);
 // real cameras, fighters behind a pillar
 for(const [c,style] of [[1,'duel'],[2,'chase']] as any){e.setMode(style==='chase'?'cpu':'local');e.setCameraStyle?.(style);await sleep(100);e.startMatch();n=0;while(e.phase!=='fighting'&&n++<900){e.simTime+=1/60;e.updateSimulation(1/60)}
  const p=P[0];const R=Math.hypot(p.x,p.z),ux=p.x/R,uz=p.z/R;e.input.sample=()=>({...no});
  for(let k=0;k<120;k++){f0.x=p.x+uz*1.5;f0.z=p.z-ux*1.5;f1.x=p.x-uz*1.4;f1.z=p.z+ux*1.4;f1.hp=f1.maxHp;f0.hp=f0.maxHp;e.simTime+=1/60;e.updateSimulation(1/60)}e.onFrame(1/60);g.drawImage(e.renderer.domElement,W*c,H,W,H)}
 const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.85));await fetch('/out?s=1&p=shots/'+q.get('key')+'.jpg',{method:'POST',body:bl});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
