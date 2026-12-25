import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
console.warn=console.error=(...a:any[])=>{log('CERR '+a.map(x=>x?.stack||x).join(' ').slice(0,1800))};window.addEventListener('error',e=>log('ERR '+e.message+' '+e.error?.stack));
const num=(k:string,d:number)=>+(q.get(k)??d);
async function main(){const W=num('w',960),H=num('h',540);document.body.style.margin='0';const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');const st=q.get('stage')||'courtyard';
 const classes=q.get('cls')!.split(',');const foe=q.get('foe')||'vanguard';let first=true;
 for(const cls of classes){
  e.setFighterClass(0,cls);e.setFighterClass(1,cls===foe?'ronin':foe);await Promise.all(e.fighters.map((f:any)=>f.rig.ready));
  if(first){e.setStage(st);await e.environment.setStage(st);await sleep(900);first=false}
  const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};const blink=q.get('blink');let on=false;
  e.input.sample=()=>({...no});e.startMatch();e.phase='fighting';e.phaseTimer=0;e.bannerTimer=0;const [a,b]=e.fighters;a.binding='kbm';b.binding='arrows';
  e.input.sample=(bd:string)=>({...no,...(bd==='arrows'&&on?{guardHeld:true,moveX:blink==='r'?1:0,moveY:blink==='u'?1:0}:{})});
  const gap=num('gap',4.2),cx=num('cx',0),cz=num('cz',0),ang=num('ang',0);
  a.x=cx-Math.cos(ang)*gap/2;a.z=cz-Math.sin(ang)*gap/2;b.x=cx+Math.cos(ang)*gap/2;b.z=cz+Math.sin(ang)*gap/2;for(const [f,o] of [[a,b],[b,a]]){f.yaw=Math.atan2(o.x-f.x,o.z-f.z);f.ragdoll.resetAt(f.x,0,f.z)}
  for(let i=0;i<70;i++)e.onFrame(1/60);
  b.maxHp=b.hp=9999;const hp=b.hp;a.focus=100;const p0=e.renderer.info.programs.length;e.startAttack(a,b,'ultimate');if(q.get('both')){b.focus=100;e.startAttack(b,a,'ultimate')}const at=a.attack;let mx=[0,0,0];
  const H0=at.multiHit;const last=H0[H0.length-1];const T=q.get('t')?q.get('t')!.split(',').map(Number):[.16,.3,H0[0]-.06,H0[0]+.03,H0.length>2?H0[1]+.05:(H0[0]+last)/2,last-.05,last+.03,last+.15,last+.36];
  const cw=num('cw',640),ch=Math.round(cw*H/W),cols=3;const sheet=document.createElement('canvas');sheet.width=cols*cw;sheet.height=Math.ceil(T.length/cols)*ch;const g=sheet.getContext('2d')!;
  let raw=0,clock=0,k=0;while(k<T.length&&raw<6){mx=[Math.max(mx[0],e.ultimateVfx.solidsUsed),Math.max(mx[1],e.ultimateVfx.serpentsUsed),Math.max(mx[2],e.ultimateVfx.clonesUsed)];on=!!blink&&clock>num('bt',.35)&&clock<num('bt',.35)+.06;e.onFrame(1/60);raw+=1/60;clock=a.attack===at?a.attackTime:clock+1/60;
   if(clock>=T[k]){const x=k%cols*cw,y=Math.floor(k/cols)*ch;g.drawImage(e.renderer.domElement,x,y,cw,ch);g.fillStyle='#0008';g.fillRect(x,y,170,18);g.fillStyle='#fff';g.font='13px monospace';g.fillText(`t${clock.toFixed(2)} dmg${hp-b.hp}`,x+4,y+13);k++}}
  const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.9));await fetch('/out?s=1&p=shots/ult_'+cls+(q.get('sfx')||'')+'.jpg',{method:'POST',body:bl});
  await log(cls+' ydist '+Math.hypot(a.x-b.x,a.z-b.z).toFixed(1)+' props '+mx+' dmg '+(hp-b.hp)+' programs '+p0+'->'+e.renderer.info.programs.length+' calls '+e.renderer.info.render.calls);
 }}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
