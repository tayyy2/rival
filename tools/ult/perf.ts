import { StrikeboundEngine } from './w/src/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
console.warn=console.error=()=>{};window.addEventListener('error',e=>log('ERR '+e.message+' '+e.error?.stack));
async function main(){document.body.style.margin='0';const d=document.createElement('div');d.style.cssText=`width:1920px;height:1080px`;document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('local');if(q.get('low'))e.ultimateVfx.rich=false;const px=new Uint8Array(4);const gl=e.renderer.getContext();const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
 const frame=()=>{const t=performance.now();e.onFrame(1/60);const c=performance.now()-t;gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return [performance.now()-t,c]};let first=true;
 for(const cls of q.get('cls')!.split(',')){e.setFighterClass(0,cls);e.setFighterClass(1,cls==='vanguard'?'ronin':'vanguard');await Promise.all(e.fighters.map((f:any)=>f.rig.ready));
  if(first){e.setStage('courtyard');await e.environment.setStage('courtyard');await sleep(1500);first=false}
  e.input.sample=()=>({...no});const out:string[]=[];
  for(let rep=0;rep<2;rep++){e.startMatch();e.phase='fighting';e.phaseTimer=0;e.bannerTimer=0;const [a,b]=e.fighters;a.binding='kbm';b.binding='arrows';a.x=-2.1;b.x=2.1;a.z=b.z=0;for(const [f,o] of [[a,b],[b,a]]){f.yaw=Math.atan2(o.x-f.x,o.z-f.z);f.ragdoll.resetAt(f.x,0,f.z)}
   const idle:number[][]=[];for(let i=0;i<50;i++){const x=frame();if(i>15)idle.push(x)}
   b.maxHp=b.hp=9999;a.focus=100;e.startAttack(a,b,'ultimate');const u:number[][]=[];for(let i=0;i<110;i++)u.push(frame());
   const m=(l:number[][],k:number)=>(l.reduce((s,x)=>s+x[k],0)/l.length).toFixed(1);const mx=(l:number[][],k:number)=>{const s=l.map(x=>x[k]).sort((p,q)=>p-q);return s[s.length-1].toFixed(1)+'/'+s[Math.floor(s.length*.95)].toFixed(1)};
   out.push(`idle ${m(idle,0)}(cpu ${m(idle,1)}) ult ${m(u,0)}(cpu ${m(u,1)}) max/p95 ${mx(u,0)} top ${u.map((x,i)=>[x[0],x[1],i]).sort((p,q)=>q[0]-p[0]).slice(0,3).map(x=>x.map(v=>v.toFixed(0)).join(":")).join(" ")} idletop ${Math.max(...idle.map(x=>x[0])).toFixed(0)}`)}
  await log(cls.padEnd(12)+' 1st: '+out[0]+' | 2nd: '+out[1])}
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
