import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { contactTime } from '@REPO@/src/game/combat/attack';
import { getAttackDef } from '@REPO@/src/game/weapons/attacks';
import { FIGHTER_CLASSES } from '@REPO@/src/game/types';
const log=(s:string)=>fetch('/log',{method:'POST',body:s});const q=new URLSearchParams(location.search);
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};const dt=1/60;
async function main(){const d=document.createElement('div');d.style.cssText='width:160px;height:90px';document.body.appendChild(d);const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');
 const said:string[]=[];e.addCallout=(x:any,y:any,z:any,t:string,c:any,s:any,sub:any)=>said.push(t+(sub?' '+sub:''));
 const c=(k:string)=>FIGHTER_CLASSES.map((f)=>contactTime(getAttackDef(f,k as any)));for(const k of ['light1','light2','light3','heavy1','heavy_back','phantom_thrust']){const v=c(k).sort((a,b)=>a-b);await log(k+' contact s: fastest '+v[0].toFixed(2)+' middle '+v[16].toFixed(2)+' slowest '+v[31].toFixed(2))}
 const run=async(name:string,a:string,press:(f:any,o:any)=>boolean)=>{e.setFighterClass(0,a);e.setFighterClass(1,'ronin');e.input.sample=()=>({...no});e.startMatch();let g=0;while(e.phase!=='fighting'&&g++<900){e.simTime+=dt;e.updateSimulation(dt)}
  const [f0,f1]=e.fighters;f0.binding='kbm';f1.binding='arrows';f0.x=0;f0.z=-.9;f1.x=0;f1.z=.9;f0.yaw=0;f1.yaw=Math.PI;f1.__p=0;said.length=0;const h=f1.hp;let n=0;
  e.input.sample=(b:string)=>{if(b==='kbm'){const s=f0.attack;const want=(!s&&n===0)||(s&&n>0&&n<3&&s.id==='light'+n&&f0.attackTime>s.activeEnd*.9);if(want){if(!s)n=1;else if(f0.attackTime>=s.activeEnd*.92)n++;return{...no,lightPressed:true}}return{...no}}const pr=b==='arrows'&&press(f0,f1);if(pr)f1.__p=e.simTime;return{...no,parryPressed:pr,dodgePressed:b==='arrows'&&name.startsWith('roll')&&f1.__p>0&&e.simTime-f1.__p>.03}};
  for(let i=0;i<200;i++){e.simTime+=dt;e.updateSimulation(dt)}await log(name.padEnd(34)+a.padEnd(9)+'lost '+(h-f1.hp)+'  '+said.join(', '))};
 const at=(id:string,l:number)=>{let done=false;return(o:any)=>{if(done||o.attack?.id!==id||contactTime(o.attack)-o.attackTime>l)return false;done=true;return true}};
 for(const a of ['ronin','shinobi','breaker','krabi']){await run('no parry',a,()=>false);await run('parry 1st hit',a,at('light1',.12));await run('parry 2nd hit after being hit',a,at('light2',.12));await run('parry 3rd hit',a,at('light3',.12));await run('2nd, too early (.3 s)',a,at('light2',.3));let k=0;await run('roll after stun parry',a,at('light2',.4));for(const p of [5,7,9,11,14]){k=0;await run('mashing every '+p+' frames',a,()=>k++%p===0)}}
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
