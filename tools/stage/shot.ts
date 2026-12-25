import { StrikeboundEngine } from 'SRC/game/core/engine';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const cv=(k:string)=>(...a:any[])=>{log(k+' '+a.map(x=>x?.stack||x).join(' ').slice(0,1500))};console.error=cv('CERR');console.warn=cv('CWARN');window.addEventListener('error',e=>log('ERR '+e.message));window.addEventListener('unhandledrejection',e=>log('REJ '+(e.reason?.stack||e.reason)));
const no={moveX:0,moveY:0,camYawDelta:0,camPitchDelta:0};
async function main(){document.body.style.margin='0';const W=+(q.get('w')||1280),H=+(q.get('h')||720);const d=document.createElement('div');d.style.cssText=`width:${W}px;height:${H}px`;document.body.appendChild(d);
 const st=q.get('st')||'courtyard';const views=(q.get('v')||'d0,d90,d180,d270').split(',');const [A,B]=(q.get('f')||'ronin,monk').split(',');
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode(q.get('m')||'local');e.stage=st;e.setStage(st);const t0=performance.now();await e.environment.setStage(st);await log('stage load '+(performance.now()-t0).toFixed(0)+'ms');
 e.setFighterClass(0,A);e.setFighterClass(1,B);await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await sleep(200);
 const [f0,f1]=e.fighters;e.input.sample=()=>({...no});e.startMatch();let n=0;while(e.phase!=='fighting'&&n++<900){e.simTime+=1/60;e.updateSimulation(1/60)}
 const step=(k:number)=>{for(let i=0;i<k;i++){e.simTime+=1/60;e.updateSimulation(1/60)}};
 const cols=Math.min(2,views.length),rows=Math.ceil(views.length/cols);const sheet=document.createElement('canvas');sheet.width=W*cols;sheet.height=H*rows;const g=sheet.getContext('2d')!;
 let i=0;for(const v of views){const c=i%cols,r=Math.floor(i/cols);i++;const u=e.updateCamera;const k=v[0],a=+(v.slice(1).split('_')[0]||0)*Math.PI/180;
  if(k==='d'){const sep=+(v.split('_')[1]||3.4)/2,ox=+(v.split('_')[2]||0),oz=+(v.split('_')[3]||0);const pl=()=>{f0.x=ox-Math.cos(a)*sep;f0.z=oz+Math.sin(a)*sep;f1.x=ox+Math.cos(a)*sep;f1.z=oz-Math.sin(a)*sep;f0.vx=f0.vz=f1.vx=f1.vz=0};pl();e.duelCamSide=a;for(let j=0;j<90;j++){pl();step(1)}pl();}
  else if(k==='c'){f0.x=-Math.sin(a)*2;f0.z=-Math.cos(a)*2;f1.x=Math.sin(a)*2;f1.z=Math.cos(a)*2;const sep=()=>{const dist=6.2,p=.22,yaw=a+Math.PI;e.camera.position.set(f0.x+Math.sin(yaw)*Math.cos(p)*dist+.6,1.55+Math.sin(p)*dist,f0.z+Math.cos(yaw)*Math.cos(p)*dist);e.camera.lookAt(f0.x*.65+f1.x*.35,1.35,f0.z*.65+f1.z*.35)};e.updateCamera=sep;step(30)}
  else if(k==='u'){f0.x=-1.3;f0.z=0;f1.x=1.3;f1.z=0;step(20);f0.focus=100;f0.ultimate=100;e.startAttack(f0,f1,'ultimate');step(+(v.split('_')[1]||30))}
  else if(k==='w'){e.phase='fighting';f0.x=-1.3;f0.z=0;f1.x=1.3;f1.z=0;f0.roundsWon=e.roundsToWin-1;step(5);e.knockOut(f0,f1,1,0,6,4);step(+(v.split('_')[1]||150))}
  else if(k==='h'){e.phase='home';e.simTime=(a||0)/0.16;step(120)}
  else if(k==='x'){const [,x,y,z,tx,ty,tz,T]=v.split('_').map(Number);if(T)e.simTime=T;e.updateCamera=()=>{e.camera.position.set(x,y,z);e.camera.lookAt(tx,ty,tz)};step(2)}
  e.renderer.info.autoReset=false;e.renderer.info.reset();e.onFrame(1/60);e.updateCamera=u;g.drawImage(e.renderer.domElement,W*c,H*r,W,H);
  if(q.get('info'))await log(v+' tris '+e.renderer.info.render.triangles+' calls '+e.renderer.info.render.calls+' cam '+e.camera.position.toArray().map((x:number)=>x.toFixed(1))+' dim '+e.director.dim.toFixed(2));}
 if(q.get('tri')){const l:any[]=[];e.scene.traverseVisible((o:any)=>{if(o.isMesh){const g=o.geometry;const n=(g.index?g.index.count:g.getAttribute('position').count)/3*(o.isInstancedMesh?o.count:g.isInstancedBufferGeometry?g.instanceCount:1);if(n>1500)l.push([Math.round(n),o.castShadow?'S':'',o.name||(o.material.type+' '+(o.parent?.name||o.parent?.type)),o.material.fragmentShader?.slice(0,60).replace(/\s+/g,' ')||''].join(' '))}});await log(l.sort((a,b)=>parseInt(b)-parseInt(a)).slice(0,30).join('\n'))}
 const bl=await new Promise<Blob>(x=>sheet.toBlob((b:any)=>x(b),'image/jpeg',.9));await fetch('/out?p=shots/'+q.get('key')+'.jpg',{method:'POST',body:bl});}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
