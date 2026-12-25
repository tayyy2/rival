import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { computeEnemyAiInput } from '@REPO@/src/game/entities/enemy';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){
 const d=document.createElement('div');d.style.cssText='width:160px;height:90px';document.body.appendChild(d);const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');
 const said:string[]=[];e.addCallout=(x:any,y:any,z:any,t:string,c:any,s:any,sub:any)=>said.push(t+(sub?' '+sub:''));const dt=1/60;
 // scripts: frame -> partial input
 const run=async(name:string,a:string,b:string,A:(i:number,e:any)=>any,B:(i:number,e:any)=>any,frames=110,gap=1.5,prep?:(e:any)=>void)=>{
  e.setFighterClass(0,a);e.setFighterClass(1,b);e.input.sample=()=>({...no});e.startMatch();let g=0;while(e.phase!=='fighting'&&g++<900){e.simTime+=dt;e.updateSimulation(dt)}
  const [f0,f1]=e.fighters;f0.binding='kbm';f1.binding='arrows';let i=0;e.input.sample=(bind:string)=>({...no,...(bind==='kbm'?A(i,e):bind==='arrows'?B(i,e):{})});
  f0.x=0;f0.z=-gap/2;f1.x=0;f1.z=gap/2;f0.yaw=0;f1.yaw=Math.PI;said.length=0;const h0=f0.hp,h1=f1.hp;prep?.(e);
  let bad='';for(i=0;i<frames;i++){e.simTime+=dt;e.updateSimulation(dt);if(!Number.isFinite(f0.x+f1.x+f0.hp+f1.hp))bad=' BAD'}
  await log(name.padEnd(52)+' A -'+(h0-f0.hp)+' B -'+(h1-f1.hp)+'  '+said.join(', ')+bad+'  states '+f0.throwState+'/'+f1.throwState);
 };
 const T=(i:number)=>i<3?{guardHeld:true,lightPressed:true}:{};const G=()=>({guardHeld:true});
 const mash=(k:string[])=>{let n=0;return (i:number,e:any)=>{const f=e.fighters[0];const s=f.attack;const want=(!s&&n===0)||(s&&n>0&&n<k.length&&f.attackTime>s.activeEnd*.8&&s.id!=='x');if(want&&!(s&&s.__n===n)){const o:any=k[n]==='L'?{lightPressed:true}:{heavyPressed:true};if(!s||f.attackTime>=s.activeEnd*.92){n++}return o}return{}}};
 const flash=(at:number,m:any={})=>(i:number)=>i===at?{dodgePressed:true,...m}:{};
 const LL=mash(['L','L','L']);
 const st=(e:any)=>{const f=e.fighters[1];return 'fc='+f.flashCharges+' dist='+Math.hypot(f.x-e.fighters[0].x,f.z-e.fighters[0].z).toFixed(2)+' y='+f.y.toFixed(2)};
 await run('LLL no escape','ronin','ronin',mash(['L','L','L']),()=>({}),170,1.9);await log('   '+st(e));
 await run('LLL, B mashes dodge once hit','ronin','ronin',mash(['L','L','L']),(i,e)=>e.fighters[1].recoverTimer>0&&i%6===0?{dodgePressed:true}:{},120,1.9);await log('   '+st(e));
 await run('LLL, flash toward attacker side','ronin','ronin',mash(['L','L','L']),(i,e)=>e.fighters[1].recoverTimer>0&&e.fighters[1].flashCharges===3?{dodgePressed:true,moveX:1}:{},120,1.9);await log('   '+st(e));
 await run('thrown, flash out of hold','ronin','warden',T,(i,e)=>e.fighters[1].throwState==='held'?{dodgePressed:true}:G(),80);await log('   '+st(e));
 await run('knocked down by throw, flash up','ronin','warden',T,(i,e)=>e.fighters[1].ragdollTimer>0?{dodgePressed:true}:{},120);await log('   '+st(e)+' rag='+e.fighters[1].ragdollTimer);
 {const p=e.fighters[1].ragdoll.pos;await log('   pelvis h '+p[0].y.toFixed(2)+' max node '+Math.max(...p.map((v:any)=>v.y)).toFixed(2))}
 await run('own light, no threat: no flash','ronin','ronin',(i)=>i===0?{lightPressed:true}:i===3?{dodgePressed:true}:{},()=>({}),60,3);await log('   A fc='+e.fighters[0].flashCharges);
 await run('own heavy while enemy strikes: flash','ronin','ronin',(i)=>i===0?{heavyPressed:true}:i===8?{dodgePressed:true}:{},(i)=>i===2?{lightPressed:true}:{},60,1.9);await log('   A fc='+e.fighters[0].flashCharges);
 await run('recharge 10 s','ronin','ronin',mash(['L','L','L']),(i,e)=>e.fighters[1].recoverTimer>0&&i<100?{dodgePressed:true}:{},800,1.9);await log('   '+st(e));
 await run('staggered by parry: no flash','ronin','ronin',(i)=>i===0?{lightPressed:true}:i>30?{dodgePressed:true}:{},(i,e)=>e.fighters[0].attackTime>0.1&&i<30?{parryPressed:true}:{},60,1.9);await log('   A fc='+e.fighters[0].flashCharges);
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
