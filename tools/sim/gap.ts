import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import { computeEnemyAiInput } from '@REPO@/src/game/entities/enemy';
import { FIGHTER_CLASSES, FIGHTER_PROFILES } from '@REPO@/src/game/types';for(const [k,v] of Object.entries(JSON.parse(new URLSearchParams(location.search).get('tune')||'{}')))Object.assign((FIGHTER_PROFILES as any)[k],v);
import { getWeaponSpec } from '@REPO@/src/game/weapons/definitions';
import { checkWeaponHitArc, isHeightReachable } from '@REPO@/src/game/physics/collision';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
window.addEventListener('error',e=>log('ERR '+e.message));console.error=(...a:any[])=>{log('CERR '+a.join(' ').slice(0,300))};
async function main(){
 const d=document.createElement('div');d.style.cssText='width:160px;height:90px';document.body.appendChild(d);const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('cpu');
 const diff=q.get('diff')||'master';e.setDifficulty?.(diff);e.difficulty=diff;const nop=()=>{};if(e.finisher)e.noFinisher=true;e.arena.update=nop;e.ultimateVfx.update=nop;e.pushHud=nop;for(const k of Object.getOwnPropertyNames(Object.getPrototypeOf(e.audio)))if(k.startsWith('play'))e.audio[k]=nop;e.audio.unlock=nop;for(const k of ['spawnBurst','spawnDust','spawnRing','spawnAfterimage','update'])e.effects[k]=nop;
 const [i0,i1]=(q.get('part')||'0,1').split(',').map(Number),R=+(q.get('r')||6);const C=(q.get('cls')?.split(',')||FIGHTER_CLASSES) as string[];const pairs:any[]=[];for(let i=0;i<C.length;i++)for(let j=i+1;j<C.length;j++)pairs.push([C[i],C[j]]);
 const ev:Record<string,number>={};const add=e.addCallout;e.addCallout=(x:any,y:any,z:any,t:string,c:any,s:any,sub:any)=>{const k=/^\d+$/.test(t)?(sub?'hit:'+sub:'hit'):t;ev[k]=(ev[k]||0)+1};
 const G:any={},SW:any={};const open=new Map<any,any>();const flush=(a:any)=>{const w=open.get(a);open.delete(a);if(w&&w.in>2&&(w.hit||w.done)&&!w.ev)(SW[w.n]??=[]).push(w.hit?0:Math.max(.11,w.g))};const rh=e.resolveAttackHit.bind(e);
  e.resolveAttackHit=(a:any,b:any)=>{const k=a.attack,h=b.hp;const down=b.ragdollTimer>0;
  const W=open.get(a);if(k&&k.id!=='ultimate'){if(!W||W.k!==k){flush(a);open.set(a,{k,n:a.fighterClass+' '+k.id,in:0,g:9,hit:false,ev:false})}const w=open.get(a);if(!a.didHitThisSwing&&!down){if(a.attackTime>=k.activeEnd-1/40)w.done=true;if(b.iframes>0)w.ev=true;else if(a.attackTime>=k.windup&&checkWeaponHitArc(a,b,k).hit&&isHeightReachable(a,b,k))w.in++}}
  const dist=Math.hypot(a.x-b.x,a.z-b.z),rg=k?k.range*FIGHTER_PROFILES[a.fighterClass as 'ronin'].rangeMul+b.scale*.35:1;rh(a,b);const g=a.weaponTrace.gap;{const w=open.get(a);if(w&&k&&w.k===k){w.g=Math.min(w.g,g);w.hit||=a.didHitThisSwing}}/* same contact source as the game: striking limb, second axe, grip slide, body thickness */if(k&&k.id!=='ultimate'&&b.hp<h){const n=down?'(down)':a.fighterClass+' '+k.id;(G[n]??=[]).push([Math.max(0,g),dist/rg])}};
 const mv:Record<string,[number,number]>={};const sa=e.startAttack.bind(e);e.startAttack=(f:any,o:any,k:string)=>{flush(f);sa(f,o,k);(mv[k]??=[0,0])[0]++};let jumps=0,blinks=0;const out:any[]=[];const dt=1/60;const t0=performance.now();let steps=0;
 for(let p=i0;p<pairs.length;p+=i1){let [a,b]=pairs[p];
  for(let r=0;r<R;r++){const sw=r%2;e.setFighterClass(0,sw?b:a);e.setFighterClass(1,sw?a:b);const [f0,f1]=e.fighters;for(const f of e.fighters){f.rig.syncFromRagdoll=nop;f.rig.setTrail=nop;f.rig.setHitFlash=nop}
   e.input.sample=(bind:string,t:number)=>bind==='cpu'?({moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0}):computeEnemyAiInput(f0,f1,e.camera,e.difficulty,true,t);f0.binding='kbm';f1.binding='cpu';
   e.startMatch();f0.binding='kbm';f1.binding='cpu';let t=0;let pa=[false,false],pb=[0,0];
   while(e.phase!=='round_end'&&t<140){const h=[f0.hp,f1.hp],at=[f0.attack?.id,f1.attack?.id];e.simTime+=dt;e.updateSimulation(dt);steps++;if(e.phase==='fighting')t+=dt;
    [f0,f1].forEach((f:any,k)=>{if(f.airborne&&!pa[k])jumps++;pa[k]=f.airborne;if(f.blinkTimer>pb[k])blinks++;pb[k]=f.blinkTimer;if(!Number.isFinite(f.x+f.y+f.z+f.hp)||f.y<0||f.y>4)log('BAD state '+f.fighterClass+' y='+f.y);});
    [[0,1],[1,0]].forEach(([x,y])=>{if([f0,f1][y].hp<h[y]&&at[x]){(mv[at[x]]??=[0,0])[1]++}})}
   const w=f0.hp/f0.maxHp===f1.hp/f1.maxHp?null:(f0.hp/f0.maxHp>f1.hp/f1.maxHp?f0:f1).fighterClass;out.push([a,b,w,+t.toFixed(1)])}
  await new Promise(r=>setTimeout(r,0))}
 await log('RES '+JSON.stringify({G,SW,out,ev,mv,jumps,blinks,sps:Math.round(steps/((performance.now()-t0)/1000))}));
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
