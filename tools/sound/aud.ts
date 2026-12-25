import { CombatAudio } from '@REPO@/src/game/audio/combatAudio';
import { FIGHTER_CLASSES } from '@REPO@/src/game/types';
const post=(u:string,b:any)=>fetch(u,{method:'POST',body:b});const rf=window.fetch.bind(window);window.fetch=((u:any,o:any)=>rf(u==='/assets/audio/fight.wav'?'/out/sounds.wav':u,o)) as any;
(async()=>{let out='';try{const bytes=await(await fetch('/out/sounds.wav')).arrayBuffer();
 const run=async(fn:(a:any)=>void)=>{const c:any=new OfflineAudioContext(1,48000*2,48000);Object.defineProperty(c,'state',{get:()=>'running'});(window as any).AudioContext=function(){return c};const a:any=new CombatAudio();a.unlock();a.bank=await c.decodeAudioData(bytes.slice(0));fn(a);const d=(await c.startRendering()).getChannelData(0);
  let pk=0,on=-1,best=0,at=0;for(let j=0;j<d.length;j++)pk=Math.max(pk,Math.abs(d[j]));for(let j=0;j+480<d.length;j+=240){let q=0;for(let m=0;m<480;m++)q+=d[j+m]**2;q=Math.sqrt(q/480);if(q>.004&&on<0)on=j/48000;if(q>best){best=q;at=j/48000}}
  let zc=0;const s=Math.max(1,Math.floor(at*48000)-1200);for(let j=s;j<s+4800;j++)zc+=+((d[j]>0)!==(d[j-1]>0));return `on ${on.toFixed(2)} peak@${at.toFixed(2)} max ${pk.toFixed(2)} rms ${best.toFixed(2)} tone ${zc*5}`};
 for(const c of FIGHTER_CLASSES){const L=await run(a=>a.playSwing(0,c,false,.16)),H=await run(a=>a.playSwing(0,c,true,.16)),K=await run(a=>{a.playHit(true,1);a.playStrike(c,true)}),B=await run(a=>a.playBlock(c)),U=await run(a=>{a.playUltimate();a.playUltimateCharge();a.playUltimateCry(0,c)});
  out+=`${c.padEnd(12)} light ${L}\n             heavy ${H}\n             hit   ${K}\n             block ${B}\n             ult   ${U}\n`}}catch(e:any){out+='ERR '+e.stack}post('/end',out)})();
