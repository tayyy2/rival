import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
console.error=(...a:any[])=>{log('CERR '+a.map(x=>x?.stack||x).join(' ').slice(0,600))};window.addEventListener('error',e=>log('ERR '+e.message));
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){document.body.style.margin='0';const W=640,H=400;const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');await e.environment.setStage('courtyard');
 const jobs=(q.get('j')||'').split('|');// name:a:b:script:frames
 const sheet=document.createElement('canvas');const rows=jobs.length;const cols=4;sheet.width=W*cols;sheet.height=H*rows;const g=sheet.getContext('2d')!;g.font='22px sans-serif';g.fillStyle='#fff';
 for(let r=0;r<rows;r++){const [name,a,b,scr,fr,stage,zoom]=jobs[r].split(':');const Z=+(zoom||1);if(stage)await e.environment.setStage(stage);e.setFighterClass(0,a);e.setFighterClass(1,b);await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await sleep(2500);
  const [f0,f1]=e.fighters;e.input.sample=()=>({...no});e.startMatch();let n=0;while(e.phase!=='fighting'&&n++<900){e.simTime+=1/60;e.updateSimulation(1/60)}
  f0.binding='kbm';f1.binding='arrows';let i=0;const gap=scr==='run'||scr==='blink'?6:scr==='throw'?1.5:2.1;f0.x=-gap/2;f0.z=scr==='run'?0:0;f1.x=gap/2;f1.z=0;f0.yaw=Math.PI/2;f1.yaw=-Math.PI/2;
  const A=(i:number)=>scr==='ult'?{ultimatePressed:i===2}:scr==='charge'?{heavyPressed:i===0,heavyHeld:i<45}:scr==='side'?{heavyPressed:i===3,moveY:1}:scr==='duck'?{guardHeld:true,moveY:i<6?1:0}:scr==='throw'?(i<3?{guardHeld:true,lightPressed:true}:{}):scr==='run'?{sprintHeld:true,moveX:1}:scr==='runaway'?{sprintHeld:true,moveX:-1}:scr==='blink'?(i<6?{guardHeld:true,moveX:1}:{}):scr==='guard'?{guardHeld:true}:scr==='parry'?{parryPressed:i===4}:scr==='jump'?{jumpPressed:i===0,heavyPressed:i>16&&i<26}:scr==='LLH'?(i<2||(f0.attack?.id==='light1'&&f0.attackTime>.3)?{lightPressed:true}:f0.attack?.id==='light2'&&f0.attackTime>.3?{heavyPressed:true}:{}):{};
  const B=(i:number)=>scr==='throw'?{guardHeld:true}:scr==='guard'||scr==='parry'?(i===2?{lightPressed:true}:{}):{};
  e.input.sample=(b:string)=>({...no,...(b==='kbm'?A(i):b==='arrows'?B(i):{})});if(scr==="win2")e.endRound(1,"KO");if(scr==="win")e.endRound(0,'KO');if(scr==='ult')f0.focus=f0.maxFocus;const F=fr.split(',').map(Number);let c=0;
  for(let k=0;k<40;k++)e.updateCamera(1/60);
  for(i=0;i<=Math.max(...F);i++){if(F.includes(i)){const u=e.updateCamera;e.updateCamera=()=>{const mx=(f0.x+f1.x)/2,mz=(f0.z+f1.z)/2;const far=scr.startsWith('run')||scr==='blink';const cx=far?f0.x:mx,cz=far?f0.z:mz;const zx=Z>1?f0.x:cx;e.camera.position.set(zx+(Z>1?1.2:.4),1.5+f0.y*.3,cz+4.6/Z);e.camera.lookAt(zx,(Z>1.8?.95:1.05)+f0.y*.4,cz);e.camera.updateMatrixWorld()};e.onFrame(1/60);e.updateCamera=u;g.drawImage(e.renderer.domElement,W*c,H*r,W,H);g.fillText(name+' f'+i,W*c+10,H*r+26);c++}else{if(scr==='tired'){f0.stamina=0;f0.exhaustedTimer=1}e.simTime+=1/60;e.updateSimulation(1/60);}}
 }
 const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.85));await fetch('/out?s=1&p=shots/'+q.get('key')+'.jpg',{method:'POST',body:bl});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
