import { StrikeboundEngine } from 'SRC/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){const d=document.createElement('div');d.style.cssText='width:1920px;height:1080px';document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.pipeline.watchFrameRate=()=>{};e.setMode('cpu');await sleep(3000);
 const gl=e.renderer.getContext();const px=new Uint8Array(4);const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
 let f=0;const seen=new Set(e.renderer.info.programs);const chk=(w:string)=>{for(const p of e.renderer.info.programs)if(!seen.has(p)){seen.add(p);log(q.get('key')+' f'+f+' '+w+' new program '+p.name+' '+p.cacheKey.replace(/\s+/g,' ').slice(0,90))}};
 const fr=(w:string)=>{const t=performance.now();e.onFrame(1/60);sync();const ms=performance.now()-t;f++;if(ms>25)log(q.get('key')+' f'+f+' '+w+' '+ms.toFixed(0)+'ms');chk(w)};
 for(let i=0;i<60;i++)fr('home');e.startMatch();let n=0;while(e.phase!=='fighting'&&n++<900)fr('intro');
 const btn=['light','heavy','parry','jump','dodge','throw'];let i=0;e.input.sample=(b:string)=>({...no,moveX:Math.sin(i*.05),sprintHeld:i%90>45,lightPressed:i%25===3,heavyPressed:i%60===20,jumpPressed:i%110===70,parryPressed:i%75===50,guardHeld:i%130>110});
 for(i=0;i<700;i++){for(const x of e.fighters)x.hp=Math.max(x.hp,60);if(i===400){e.fighters[0].focus=100;e.startAttack(e.fighters[0],e.fighters[1],'ultimate')}fr('fight'+i)}
 await sleep(300);}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
