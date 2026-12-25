import * as THREE from 'three';
import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { FIGHTER_CLASSES } from '@REPO@/src/game/types';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){
 const d=document.createElement('div');d.style.cssText='width:160px;height:90px';document.body.appendChild(d);const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');
 const said:string[]=[];e.addCallout=(x:any,y:any,z:any,t:string,c:any,s:any,sub:any)=>said.push(t+(sub?' '+sub:''));const dt=1/60;e.worldMove=(i:any)=>new THREE.Vector2(i.moveX,i.moveY);
 const run=async(name:string,a:string,b:string,A:(i:number,f:any)=>any,B:(i:number,f:any)=>any,frames=110,gap=2.2,after?:(f0:any,f1:any)=>string,prep?:(f0:any,f1:any)=>void)=>{
  e.setFighterClass(0,a);e.setFighterClass(1,b);e.input.sample=()=>({...no});e.startMatch();let g=0;while(e.phase!=='fighting'&&g++<900){e.simTime+=dt;e.updateSimulation(dt)}
  const [f0,f1]=e.fighters;f0.binding='kbm';f1.binding='arrows';let i=0;e.input.sample=(bind:string)=>({...no,...(bind==='kbm'?A(i,f0):bind==='arrows'?B(i,f1):{})});
  f0.x=0;f0.z=-gap/2;f1.x=0;f1.z=gap/2;f0.yaw=0;f1.yaw=Math.PI;said.length=0;prep?.(f0,f1);const h0=f0.hp,h1=f1.hp,st=f1.stamina;const ids:string[]=[];let bad='',maxY=0,air=0,sx=0;
  for(i=0;i<frames;i++){e.simTime+=dt;e.updateSimulation(dt);if(f0.attack&&ids.at(-1)!==f0.attack.id)ids.push(f0.attack.id);maxY=Math.max(maxY,f0.y);if(f0.airborne)air++;if(Math.abs(f0.x)>Math.abs(sx))sx=f0.x;if(!Number.isFinite(f0.x+f1.x+f0.hp+f1.hp))bad=' BAD'}
  return log(name.padEnd(34)+' A '+(f0.hp-h0)+' B '+(f1.hp-h1)+' ['+ids.join('>')+'] '+said.join(', ')+' z='+(f0.z+gap/2).toFixed(1)+' x='+sx.toFixed(1)+' '+(after?.(f0,f1)??'')+bad+(air?' air='+(air/60).toFixed(2)+' y='+maxY.toFixed(2):''))};
 const N=()=>({}),tap=(i:number)=>i<4?{heavyPressed:true,heavyHeld:true}:{},hold=(n:number)=>(i:number)=>({heavyPressed:i<3,heavyHeld:i<n}),lean=(x:number,y:number)=>(i:number)=>i<4?{heavyPressed:true,moveX:x,moveY:y}:{},dash=(k:string)=>(i:number)=>i<30?{sprintHeld:true,moveY:1}:i<34?{[k]:true,sprintHeld:true,moveY:1}:{};
 const cls=(q.get('cls')?.split(',')||FIGHTER_CLASSES) as string[];const [p,n]=(q.get('part')||'0,1').split(',').map(Number);
 for(let k=p;k<cls.length;k+=n){const c=cls[k];
  await run(c+' tap',c,'ronin',tap,N);await run(c+' hold 0.7s',c,'ronin',hold(42),N,130);await run(c+' forward',c,'ronin',lean(0,1),N,100,3);await run(c+' back',c,'ronin',lean(0,-1),N,100,1.8);await run(c+' side',c,'ronin',lean(1,0),N,100);await run(c+' run heavy',c,'ronin',dash('heavyPressed'),N,130,6.5);await run(c+' run light',c,'ronin',dash('lightPressed'),N,130,6.5)}
 if(p===0){
  await run('tap vs guard','ronin','ronin',tap,()=>({guardHeld:true}));await run('full charge vs guard','ronin','ronin',hold(70),()=>({guardHeld:true}),150);await run('charge feinted by parry','ronin','ronin',(i)=>({heavyPressed:i<3,heavyHeld:i<60,parryPressed:i===40}),N);await run('charge held for ever','ronin','ronin',hold(300),N,170);await run('full charge vs parry','ronin','ronin',hold(70),(i)=>({parryPressed:i>=88&&i<90}),150);
  await run('valkyrie one jump','valkyrie','ronin',(i)=>({jumpPressed:i===0}),N,120,4);await run('valkyrie double jump','valkyrie','ronin',(i)=>({jumpPressed:i===0||i===22}),N,150,4);await run('ronin double jump','ronin','ronin',(i)=>({jumpPressed:i===0||i===22}),N,120,4);
  await run('dragoon burn','dragoon','ronin',tap,N,330);await run('reaper heals','reaper','ronin',tap,N,100,2.2,undefined,(a)=>{a.hp=100});await run('anubis drain','anubis','ronin',(i)=>i<3?{lightPressed:true}:{},N,40,1.9,(a,b)=>'stamina '+b.stamina.toFixed(0),(a,b)=>{b.stamina=60;b.staminaDelay=9});await run('berserker full hp','berserker','ronin',tap,N);await run('berserker low hp','berserker','ronin',tap,N,110,2.2,undefined,(a)=>{a.hp=20});
 }
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
