import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
console.error=(...a:any[])=>{log('CERR '+a.map(x=>x?.stack||x).join(' ').slice(0,600))};window.addEventListener('error',e=>log('ERR '+e.message));
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){document.body.style.margin='0';const W=640,H=400;const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');await e.environment.setStage('courtyard');
 const sheet=document.createElement('canvas');sheet.width=W*4;sheet.height=H*4;const g=sheet.getContext('2d')!;g.font='22px sans-serif';g.fillStyle='#fff';
 const setup=async(A:string,B:string,stage='courtyard')=>{await e.setStage?.(stage);await e.environment.setStage(stage);e.setFighterClass(0,A);e.setFighterClass(1,B);await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await sleep(200);e.input.sample=()=>({...no});e.startMatch();let n=0;while(e.phase!=='fighting'&&n++<900){e.simTime+=1/60;e.updateSimulation(1/60)}e.fighters[0].binding='kbm';e.fighters[1].binding='arrows'};
 const put=(c:number,r:number,t:string)=>{g.drawImage(e.renderer.domElement,W*c,H*r,W,H);g.fillText(t,W*c+10,H*r+26)};
 const step=(draw:boolean)=>{if(draw)e.onFrame(1/60);else{e.simTime+=1/60;e.updateSimulation(1/60)}};
 const [f0,f1]=e.fighters;
 await setup('ronin','shinobi');{const [f0,f1]=e.fighters;f0.x=-1;f0.z=0;f1.x=.9;f1.z=0;let hit=-1,i=0,c=0;e.input.sample=(b:string)=>({...no,...(b==='kbm'?(i<2||(f0.attack?.id==='light1'&&f0.attackTime>.25)?{lightPressed:true}:{}):(hit>0&&i===hit+5?{dodgePressed:true}:{}))});
  for(i=0;i<90;i++){if(hit<0&&f1.recoverTimer>0)hit=i;const k=hit<0?-9:i-hit;const dr=[1,5,7,9,11,14,20,30].includes(k);step(dr);if(dr){put(c%4,c>>3?1:(c>>2),'flash +'+k);c++}}}
 let c=0;for(const st of ['dusk','dawn']){await setup('valiant','dragoon',st);const [f0,f1]=e.fighters;const p=e.arena.pillars[2];const R=Math.hypot(p.x,p.z),ux=p.x/R,uz=p.z/R;const place=()=>{f0.x=p.x-ux*1.7-uz*.8;f0.z=p.z-uz*1.7+ux*.8;f1.x=p.x-ux*1.7+uz*1;f1.z=p.z-uz*1.7-ux*1};
  for(let k=0;k<40;k++){place();step(false)}step(true);put(c++,2,st+' duel cam');const u=e.updateCamera;e.updateCamera=()=>{e.camera.position.set(p.x+ux*3.5,2.1,p.z+uz*3.5);e.camera.lookAt(p.x-ux*2,1.1,p.z-uz*2)};place();step(true);put(c++,2,st+' behind pillar');e.updateCamera=u}
 await setup('ronin','monk','courtyard');{const [f0,f1]=e.fighters;const p=e.arena.pillars[2];const R=Math.hypot(p.x,p.z),ux=p.x/R,uz=p.z/R;f0.x=p.x-ux*1.8-uz*1;f0.z=p.z-uz*1.8+ux*1;f1.x=p.x-ux*1.8+uz*.9;f1.z=p.z-uz*1.8-ux*.9;f0.yaw=Math.atan2(f1.x-f0.x,f1.z-f0.z);f1.yaw=f0.yaw+Math.PI;f0.roundsWon=e.roundsToWin-1;f1.hp=3;let i=0;e.input.sample=(b:string)=>({...no,...(b==='kbm'&&i<2?{heavyPressed:true}:{})});let end=-1,c=0;for(i=0;i<260;i++){if(end<0&&f1.dead)end=i;const k=end<0?-1:i-end;const dr=[20,60,110,170].includes(k);step(dr);if(dr)put(c++,3,'finisher +'+k)}}
 const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.85));await fetch('/out?s=1&p=shots/'+q.get('key')+'.jpg',{method:'POST',body:bl});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
