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
 let lg='';await run('trace','ronin','ronin',mash(['L','L','L']),(i,e)=>{const [a,b]=e.fighters;if(i%6===0)lg+=i+':'+(a.attack?.id||'-')+'@'+a.attackTime.toFixed(2)+' d'+Math.hypot(a.x-b.x,a.z-b.z).toFixed(2)+' if'+b.iframes.toFixed(2)+' hp'+b.hp+' | ';return b.recoverTimer>0&&i%6===0?{dodgePressed:true}:{}},120,1.9);await log(lg);}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
