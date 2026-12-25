import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { FIGHTER_CLASSES, FIGHTER_PROFILES } from '@REPO@/src/game/types';
import { getAttackDef } from '@REPO@/src/game/weapons/attacks';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
window.addEventListener('error',e=>log('ERR '+e.message));console.error=(...a:any[])=>{log('CERR '+a.join(' ').slice(0,300))};
const K=['light1','light2','light3','heavy1','rising_fang','meteor_breaker','phantom_thrust','riposte','air_light','air_heavy','dash_heavy','charged','heavy_forward','heavy_back','heavy_side'];
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){
 const d=document.createElement('div');d.style.cssText='width:160px;height:90px';document.body.appendChild(d);const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');
 const nop=()=>{};e.arena.update=nop;e.ultimateVfx.update=nop;e.pushHud=nop;for(const k of Object.getOwnPropertyNames(Object.getPrototypeOf(e.audio)))if(k.startsWith('play'))e.audio[k]=nop;e.audio.unlock=nop;for(const k of ['spawnBurst','spawnDust','spawnRing','spawnAfterimage','update'])e.effects[k]=nop;
 const C=(q.get('cls')?q.get('cls')!.split(','):FIGHTER_CLASSES) as string[];const [i0,n]=(q.get('part')||'0,1').split(',').map(Number);const out:string[]=[];
 for(let ci=i0;ci<C.length;ci+=n){const c=C[ci];for(const rival of ['shinobi','breaker']){e.setFighterClass(0,c);e.setFighterClass(1,rival);const [f0,f1]=e.fighters;for(const f of e.fighters){f.rig.syncFromRagdoll=nop;f.rig.setTrail=nop;f.rig.setHitFlash=nop}
  for(const k of K){const def=getAttackDef(c as any,k as any);const R=def.range*FIGHTER_PROFILES[c as 'ronin'].rangeMul+f1.scale*.35;let row='';
   for(let D=1;D<=4.6;D+=.4){let r='';for(const mv of [0,1]){let i=0;e.input.sample=(b:string)=>({...no});e.startMatch();let m=0;while(e.phase!=='fighting'&&m++<900){e.simTime+=1/60;e.updateSimulation(1/60)}
     f0.binding='kbm';f1.binding='arrows';f0.x=-D/2;f0.z=0;f1.x=D/2;f1.z=0;f0.yaw=Math.PI/2;f1.yaw=-Math.PI/2;f0.stamina=100;f0.focus=0;if(k.startsWith('air_')){f0.airborne=true;f0.y=1;f0.vy=1.5}
     for(let w=0;w<8;w++){if(!k.startsWith('air_'))e.updateSimulation(1/60)}
     f0.x=-D/2;f1.x=D/2;f0.z=f1.z=0;e.startAttack(f0,f1,k);if(k==='heavy_side')f0.sideStep=1;const h=f1.hp;const v=mv?2.2:0;
     let g=9;const T=def.activeEnd+.05;for(let t=0;t<T&&f1.hp===h;t+=1/60){if(v&&f0.attack){f1.z+=v/60}e.simTime+=1/60;e.hitstopTimer=0;e.updateSimulation(1/60);g=Math.min(g,f0.weaponTrace.gap)}
     r+=f1.hp<h?(mv?'o':'O'):g>=9?'-':(mv?',':'.')+Math.round(Math.min(.99,g)*10)}
    row+=(D>R+.4?' ':'')+r.padEnd(6)}
   out.push((c+' '+k).padEnd(28)+rival.slice(0,2)+' R'+R.toFixed(1)+' '+row)}
  await new Promise(r=>setTimeout(r,0))}}
 await log('\n'+out.join('\n'));}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
