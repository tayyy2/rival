import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
const pad:any={id:'fake',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
let pads:any[]=[];(navigator as any).getGamepads=()=>pads;
async function main(){
 const d=document.createElement('div');d.style.cssText='width:160px;height:90px';document.body.appendChild(d);const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');
 const said:string[]=[];e.addCallout=(x:any,y:any,z:any,t:string)=>said.push(t);const dt=1/60;
 const step=(n:number)=>{for(let i=0;i<n;i++){e.simTime+=dt;e.input.tick(dt);e.updateSimulation(dt)}};
 const key=(c:string,down:boolean)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code:c}));
 const btn=(i:number,down:boolean)=>{pad.buttons[i]={pressed:down,value:+down}};
 const run=async(name:string,slot:number,bind:string,press:(d:boolean)=>void,o:{at:number,hold?:number,pre?:(d:boolean)=>void,move?:(d:boolean)=>void,atk?:string})=>{
  pads=bind.startsWith('pad')?[pad]:[];e.startMatch();let g=0;while(e.phase!=='fighting'&&g++<900)step(1);
  const f=e.fighters[slot],a=e.fighters[1-slot];f.binding=bind;a.binding='cpu';const s0=e.input.sample.bind(e.input);const smp=e.input.sample;e.input.sample=(b:string,t:number)=>s0(b,t);
  e.input.clearAll();f.x=0;f.z=-0.95;a.x=0;a.z=0.95;f.yaw=0;a.yaw=Math.PI;said.length=0;const hp=f.hp,x0=f.x,z0=f.z;
  o.pre?.(true);if(o.pre)step(20);f.stamina=f.maxStamina;f.x=0;f.z=-0.95;a.x=0;a.z=0.95;
  let blink=false,pw=false;const total=60;if(o.atk!=='none')e.startAttack(a,f,'light1');const hit=a.attack?Math.round(a.attack.windup*60):0;const pressAt=o.at<0?hit+o.at:o.at;
  for(let i=0;i<total;i++){if(i===pressAt){press(true);o.move?.(true)}if(i===pressAt+(o.hold??4)){press(false);o.move?.(false)}step(1);blink=blink||f.blinkTimer>0;pw=pw||f.parryWindow>0}
  o.pre?.(false);press(false);step(10);e.input.sample=smp;
  await log(name.padEnd(44)+' -> '+[...new Set(said)].join(',').padEnd(26)+' hp '+(f.hp-hp)+(pw?' [parry out]':'')+(blink?' [blink]':'')+' moved '+Math.hypot(f.x-x0,f.z+0.95).toFixed(1));
 };
 for(const [n,slot,bind,G,P,M] of [['P1 keys C/V',0,'kbm',(d:boolean)=>key('KeyC',d),(d:boolean)=>key('KeyV',d),(d:boolean)=>key('KeyA',d)],['P2 keys P/[',1,'arrows',(d:boolean)=>key('KeyP',d),(d:boolean)=>key('BracketLeft',d),(d:boolean)=>key('ArrowLeft',d)],['Pad RB/LB',0,'pad0',(d:boolean)=>btn(5,d),(d:boolean)=>btn(4,d),(d:boolean)=>{pad.axes[0]=d?-1:0}]] as any){
  await run(n+': nothing',slot,bind,()=>{},{at:-1});
  await run(n+': guard held',slot,bind,G,{at:0,hold:60});
  await run(n+': guard tapped at the last moment',slot,bind,G,{at:-5,hold:30});
  await run(n+': parry well timed',slot,bind,P,{at:-3});
  await run(n+': parry early (whiffs)',slot,bind,P,{at:-28<0?0:0,atk:'light1'});
  await run(n+': parry well timed while guarding',slot,bind,P,{at:-3,pre:G});
  await run(n+': guard + move',slot,bind,G,{at:5,hold:12,move:M,atk:'none'});
  await run(n+': parry + move',slot,bind,P,{at:5,hold:12,move:M,atk:'none'});
 }

 // Sprint: hold run + move for 8 s, then let go of run for 3 s
 for(const [n,slot,bind,R,M,U] of [['P1 Shift+A',0,'kbm',(d:boolean)=>key('ShiftLeft',d),(d:boolean)=>key('KeyA',d),(d:boolean)=>key('KeyR',d)],['P2 RShift+Left',1,'arrows',(d:boolean)=>key('ShiftRight',d),(d:boolean)=>key('ArrowLeft',d),(d:boolean)=>key('KeyU',d)],['Pad RT+stick',0,'pad0',(d:boolean)=>btn(7,d),(d:boolean)=>{pad.axes[0]=d?-1:0},(d:boolean)=>btn(6,d)]] as any){
  pads=bind==='pad0'?[pad]:[];e.startMatch();let g=0;while(e.phase!=='fighting'&&g++<900)step(1);const f=e.fighters[slot],a=e.fighters[1-slot];f.binding=bind;a.binding='kbm'===bind?'arrows':'kbm';
  const go=(k:number)=>{const x=f.x,z=f.z;let m=0;for(let i=0;i<k;i++){step(1);m=Math.max(m,Math.hypot(f.vx,f.vz))}return m.toFixed(1)};
  M(true);const walk=go(40);const st0=f.stamina;R(true);go(35);const rows:string[]=[];for(let i=0;i<8;i++){const m=go(60);rows.push(m+'m/s,'+Math.round(f.stamina)+(f.attack?'!'+f.attack.id:''))}
  R(false);M(false);const low=f.stamina;go(180);await log(n+' walk '+walk+' m/s stamina '+Math.round(st0)+' | per second of running: '+rows.join('  ')+' | 3 s rest '+Math.round(low)+'->'+Math.round(f.stamina));
  f.x=0;f.z=-1.2;a.x=0;a.z=1.2;f.focus=f.maxFocus;U(true);step(4);await log(n+' ultimate button -> '+(f.attack?.id));U(false);
 }
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
