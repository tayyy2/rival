import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { getAttackDef } from '@REPO@/src/game/weapons/attacks';
import { contactTime } from '@REPO@/src/game/combat/attack';
import { react } from '@REPO@/src/game/combat/reaction';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
console.error=(...a:any[])=>{log('CERR '+a.map(x=>x?.stack||x).join(' ').slice(0,600))};window.addEventListener('error',e=>log('ERR '+e.message));
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
// j=cls:rival:what[:dist]|...  what = attack kind, or idle run sprint guard parry throw missthrow hit hitlow hithigh block recoil stagger ko victory tired jump land back side blink ; frames spread over the clip
async function main(){document.body.style.margin='0';const W=+(q.get('w')||300),H=+(q.get('h')||330);const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');await e.environment.setStage('courtyard');e.pushHud=()=>{};
 const jobs=(q.get('j')||'').split('|');const N=+(q.get('n')||8);const yaw=+(q.get('yaw')||0),far=+(q.get('d')||4.3),solo=q.get('solo')==='1',cy=+(q.get('y')||1);
 const sheet=document.createElement('canvas');sheet.width=W*N;sheet.height=H*jobs.length;const g=sheet.getContext('2d')!;g.font='15px sans-serif';g.fillStyle='#fff';
 let pa='',pb='';
 for(let r=0;r<jobs.length;r++){const [a,b,what,ds]=jobs[r].split(':');if(a!==pa)e.setFighterClass(0,a);if(b!==pb)e.setFighterClass(1,b);pa=a;pb=b;await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await sleep(120);
  const [f0,f1]=e.fighters;e.input.sample=()=>({...no});e.startMatch();let n=0;while(e.phase!=='fighting'&&n++<900){e.simTime+=1/60;e.updateSimulation(1/60)}
  f0.binding='kbm';f1.binding='arrows';const def=(()=>{try{return getAttackDef(a as any,what as any)}catch{return null}})();
  const air=what.startsWith('air_');const gap=+(ds||(def?1.7:what==='throw'?1.4:what==='missthrow'?4:2.2));f0.x=-gap/2;f0.z=0;f1.x=gap/2;f1.z=0;f0.yaw=Math.PI/2;f1.yaw=-Math.PI/2;f0.focus=100;
  let i=0;let hit=-1;const h1=f1.hp;
  let A=(i:number):any=>({}),B=(i:number):any=>({});let F:number[]=[];const spread=(a:number,b:number)=>Array.from({length:N},(_,k)=>Math.round(a+(b-a)*k/(N-1)));
  const charge=what==='charged';
  if(def){const c=contactTime(def),fr=[def.windup*.45,def.windup*.85,def.windup+(c-def.windup)*.4,c,def.activeEnd,def.activeEnd+(def.duration-def.activeEnd)*.25,def.activeEnd+(def.duration-def.activeEnd)*.6,def.duration+.12];F=what==='ultimate'?spread(6,Math.round(def.duration*60)+4):fr.map(t=>Math.round(t*60)+1);if(N!==8&&what!=='ultimate')F=spread(4,Math.round(def.duration*60)+6);if(charge){const hold=30;F=[3,14,14+hold,...F.slice(1).map(x=>x+hold+Math.round(-def.windup*.42*60)+13)].slice(0,N)}}
  else if(what==='run'){A=()=>({moveX:-1});F=spread(20,60)}else if(what==='sprint'){A=()=>({sprintHeld:true,moveX:-1});F=spread(20,50)}
  else if(what==='side'){A=()=>({moveY:1});F=spread(16,46)}else if(what==='back'){A=()=>({moveX:-1});F=spread(16,46)}
  else if(what==='stop'){A=(i)=>i<30?({sprintHeld:true,moveX:-1}):{};F=spread(26,60)}
  else if(what==='idle')F=spread(10,300);else if(what==='guard'){A=()=>({guardHeld:true});F=spread(1,60)}
  else if(what==='parry'){A=i=>({parryPressed:i===2});F=spread(2,32)}
  else if(what==='throw'){A=i=>i<3?{guardHeld:true,lightPressed:true}:{};B=()=>({guardHeld:true});F=spread(4,62)}
  else if(what==='missthrow'){A=i=>i<3?{guardHeld:true,lightPressed:true}:{};F=spread(4,50)}
  else if(what==='block'){A=()=>({guardHeld:true});B=i=>i===2?{heavyPressed:true}:{};F=spread(22,60)}
  else if(what==='jump'){A=i=>({jumpPressed:i===0,jumpHeld:true});F=spread(3,60)}
  else if(what==='blink'){A=i=>i<6?{guardHeld:true,moveX:1}:{};F=spread(3,30)}
  else if(['hit','hitlow','hithigh','recoil','stagger'].includes(what))F=spread(2,what==='stagger'?80:34);
  else if(what==='ko')F=spread(2,110);else if(what==='victory')F=spread(3,130);else if(what==='tired')F=spread(10,60);
  e.input.sample=(b:string)=>({...no,...(b==='kbm'?A(i):b==='arrows'?B(i):{})});
  if(what==='victory'){f0.victory=true}
  if(what==='ko')e.knockOut(f1,f0,-1,0,9,4);
  if(['hit','hitlow','hithigh','recoil'].includes(what)){react(f0,what==='recoil'?'recoil':'hit',.5,.75);f0.recoverTimer=.5;f0.reaction.hitLevel=what==='hitlow'?'low':what==='hithigh'?'high':'mid';f0.reaction.hitSide=what==='hithigh'?-.6:.3;f0.vx=-2}
  if(what==='stagger'){react(f0,'stagger',1.35,1);f0.staggerTimer=1.35}
  if(what==='tired'){f0.exhaustedTimer=3;f0.stamina=0}
  if(air){f0.airborne=true;f0.y=1.0;f0.vy=1.5}
  if(def){f0.stamina=100;e.startAttack(f0,f1,charge?'heavy1':what);if(what==='heavy_side')f0.sideStep=1}
  if(charge)A=i=>({heavyHeld:i<14+30});
  let c=0;const view=()=>{const mx=(f0.x+f1.x)/2,mz=(f0.z+f1.z)/2;const s=solo||!def&&what!=='throw'&&what!=='block';const P=f0.ragdoll.pos[0],K=what==='ko';const cx=K?P.x:s?f0.x:mx,cz=K?P.z:s?f0.z:mz;e.camera.fov=40;e.camera.updateProjectionMatrix();e.camera.position.set(cx+Math.sin(yaw)*far,cy+.35+f0.y*.4,cz+Math.cos(yaw)*far);e.camera.lookAt(cx,cy+f0.y*.4,cz)};
  if(solo)f1.rig.group.visible=false;else f1.rig.group.visible=true;
  for(i=0;i<=Math.max(...F);i++){const h=f1.hp;
   if(F.includes(i)&&c<N){const u=e.updateCamera;e.updateCamera=view;if(e.finisher)e.finisher=null;e.onFrame(1/60);e.updateCamera=u;for(;F[c]===i&&c<N;c++){g.drawImage(e.renderer.domElement,W*c,H*r,W,H);g.fillStyle='#000a';g.fillRect(W*c,H*r,W,20);g.fillStyle='#fff';g.fillText((c?'':a+' '+what+' ')+'f'+i+(hit>=0?' HIT@'+hit:''),W*c+4,H*r+15)}}
   else{e.simTime+=1/60;e.hitstopTimer=0;e.updateSimulation(1/60);for(const f of e.fighters)f.rig.syncFromRagdoll(f.ragdoll,f.yaw,f.guardFactor,0,false,0,false,e.camera.position,1/60)}
   if(f1.hp<h&&hit<0)hit=i}
  if(def)await log(a+' '+what+' hit@'+hit+' contact '+Math.round(contactTime(def)*60)+' gap '+f0.weaponTrace.gap.toFixed(2)+' reach');
 }
 const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.85));await fetch('/out?s=1&p=shots/'+q.get('key')+'.jpg',{method:'POST',body:bl});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
