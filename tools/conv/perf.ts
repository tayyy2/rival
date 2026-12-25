import { StrikeboundEngine } from '@REPO@/src/game/core/engine';
import * as THREE from 'three';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function main(){
 document.body.style.margin='0';const d=document.createElement('div');d.style.cssText='width:1920px;height:1080px';document.body.appendChild(d);
 const e:any=new StrikeboundEngine(d,()=>{});e.loop.stop();e.setMode('cpu');e.setFighterClass(0,q.get('a')||'valiant');e.setFighterClass(1,q.get('b')||'vanguard');
 await Promise.all(e.fighters.map((f:any)=>f.rig.ready));await e.environment.setStage('courtyard');await sleep(1200);e.startMatch();for(let i=0;i<220;i++)e.onFrame(1/60);
 const gl=e.renderer.getContext(),px=new Uint8Array(4);const go=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const P=e.pipeline;P.watchFrameRate=()=>{};
 const meas=async(n:string,f=()=>P.render(e.scene,e.camera,1))=>{f();go();const ts:number[]=[];for(let i=0;i<30;i++){const t=performance.now();f();go();ts.push(performance.now()-t)}ts.sort((a,b)=>a-b);await log(n.padEnd(40)+ts[15].toFixed(1)+' ms   p90 '+ts[27].toFixed(1))};
 const R=e.renderer;await log('buffer '+R.getDrawingBufferSize(new THREE.Vector2()).toArray()+' dpr '+devicePixelRatio);
 for(let l=0;l<4;l++){P.level=l;P.allocate();await meas('level '+l+' full render')}
 P.level=1;P.allocate();
 R.info.autoReset=false;R.info.reset();P.render(e.scene,e.camera,1);await log('calls '+R.info.render.calls+' tris '+R.info.render.triangles);R.info.autoReset=true;
 const sm=R.shadowMap;sm.autoUpdate=false;await meas('level1, shadow map frozen');sm.autoUpdate=true;
 const rt=P.sceneRT;await meas('scene pass only (with shadow)',()=>{R.setRenderTarget(rt);R.render(e.scene,e.camera)});sm.autoUpdate=false;await meas('scene pass only (no shadow update)',()=>{R.setRenderTarget(rt);R.render(e.scene,e.camera)});
 const hide=async(n:string,pred:(o:any)=>boolean)=>{const h:any[]=[];e.scene.traverse((o:any)=>{if(o.visible&&pred(o)){h.push(o);o.visible=false}});await meas('scene without '+n+' ('+h.length+')',()=>{R.setRenderTarget(rt);R.render(e.scene,e.camera)});h.forEach(o=>o.visible=true)};
 await hide('skinned fighters',o=>o.isSkinnedMesh);
 for(const c of e.scene.children.slice()){let tri=0,n=0;c.traverse((o:any)=>{if(o.isMesh&&o.visible){n++;tri+=(o.geometry.index?.count??o.geometry.attributes.position?.count??0)/3*(o.isInstancedMesh?o.count:1)}});if(n&&c.visible)await hide((c.name||c.type)+' '+n+' meshes '+Math.round(tri/1000)+'k tris '+[...new Set((()=>{const m:string[]=[];c.traverse((o:any)=>o.material&&m.push([].concat(o.material)[0].type));return m})())].join('/'),o=>o===c)}
 sm.autoUpdate=true;
 // CPU side
 const js=async(n:string,f:()=>void)=>{const ts:number[]=[];for(let i=0;i<120;i++){const t=performance.now();f();ts.push(performance.now()-t)}ts.sort((a,b)=>a-b);await log('JS '+n.padEnd(30)+ts[60].toFixed(2)+' ms   p95 '+ts[114].toFixed(2)+' max '+ts[119].toFixed(1))};
 await js('updateSimulation',()=>e.updateSimulation(1/60));await js('render submit',()=>P.render(e.scene,e.camera,1));await js('onFrame',()=>e.onFrame(1/60));await js('pushHud',()=>e.pushHud?.());
 const lights:any={};e.scene.traverse((o:any)=>{if(o.isLight)lights[o.type+(o.castShadow?'+shadow '+o.shadow.mapSize.x:'')]=(lights[o.type+(o.castShadow?'+shadow '+o.shadow.mapSize.x:'')]||0)+1});await log(JSON.stringify(lights)+' programs '+R.info.programs.length+' textures '+R.info.memory.textures);
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
