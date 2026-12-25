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
 await run('throw vs held guard','ronin','warden',T,G);
 await run('throw vs held guard, victim parries out','ronin','warden',T,(i)=>({guardHeld:true,parryPressed:i===14}));
 await run('throw vs early strike (strike should win)','ronin','warden',(i)=>i>=4&&i<7?T(0):{},(i)=>i<2?{lightPressed:true}:{});
 await run('throw vs dodge','ronin','warden',T,(i)=>i===4?{dodgePressed:true,moveX:1}:{});
 await run('guard+light from afar = normal swing','ronin','warden',T,()=>({}),80,3.0);
 await run('throw K.O.','breaker','shinobi',T,G,60,1.5,(e)=>{e.fighters[1].hp=5});
 const mash=(k:string[])=>{let n=0;return (i:number,e:any)=>{const f=e.fighters[0];const s=f.attack;const want=(!s&&n===0)||(s&&n>0&&n<k.length&&f.attackTime>s.activeEnd*.8&&s.id!=='x');if(want&&!(s&&s.__n===n)){const o:any=k[n]==='L'?{lightPressed:true}:{heavyPressed:true};if(!s||f.attackTime>=s.activeEnd*.92){n++}return o}return{}}};
 for(const c of ['ronin','warden','breaker','vanguard','shinobi','valiant','kensai','executioner','monk','dragoon']){await run(c+' combo L L L vs mashing guard',c,'ronin',mash(['L','L','L']),(i,e)=>e.fighters[1].comboHit||(e.fighters[1].hp<e.fighters[1].maxHp)?G():{},170,1.9);await run(c+' combo L L H vs guard',c,'ronin',mash(['L','L','H']),(i,e)=>e.fighters[1].comboHit||(e.fighters[1].hp<e.fighters[1].maxHp)?G():{},170,1.9);await run(c+' combo L H vs guard',c,'ronin',mash(['L','H']),(i,e)=>e.fighters[1].comboHit||(e.fighters[1].hp<e.fighters[1].maxHp)?G():{},150,1.9)}
 await run('leap over a strike and hit','ronin','ronin',(i,e)=>({jumpPressed:i===0,lightPressed:i>=20&&i<40}),(i)=>i===2?{lightPressed:true}:{},90,2.2);
 await run('valiant heavy through a light hit','valiant','shinobi',(i)=>i===0?{heavyPressed:true}:{},(i)=>i===4?{lightPressed:true}:{},90,2.0);
 let bl=0,prev=0;await run('shinobi two blinks','shinobi','ronin',(i,e)=>{const f=e.fighters[0];if(f.blinkTimer>prev)bl++;prev=f.blinkTimer;return i%12<4?{guardHeld:true,moveX:1}:{}},()=>({}),40,2);await log('  blinks started in 40 frames: '+bl);
 bl=0;prev=0;await run('ronin blinks','ronin','ronin',(i,e)=>{const f=e.fighters[0];if(f.blinkTimer>prev)bl++;prev=f.blinkTimer;return i%12<4?{guardHeld:true,moveX:1}:{}},()=>({}),40,2);await log('  blinks started in 40 frames: '+bl);
 // CPU against someone who only holds guard
 let th=0;for(let r=0;r<6;r++){said.length=0;await run('CPU master vs turtle, 12 s','ronin','ronin',G,(i,e)=>computeEnemyAiInput(e.fighters[1],e.fighters[0],e.camera,'master',true,dt),720,2.2);if(r<0)th++}
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
