import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createFighter } from '@REPO@/src/game/entities/player';
import { createArenaTextures } from '@REPO@/src/game/rendering/textures';
import { writeMartialPose } from '@REPO@/src/game/animation/poses';
import { getWeaponSpec } from '@REPO@/src/game/weapons/definitions';
import { FIGHTER_PROFILES } from '@REPO@/src/game/types';
import { OUTFITS, FABRICS } from './outfits';
import { NEW, NEWFAB } from './new_outfits';
const q=new URLSearchParams(location.search);const log=(s:string)=>fetch('/log',{method:'POST',body:s});
console.warn=(...a:any[])=>{log('WARN '+a.map(x=>x?.stack||x).join(' ').slice(0,400))};console.error=console.warn;
window.addEventListener('error',e=>log('ERR '+e.message));
const NEWC=['asura','reaper','berserker','anubis','poseidon','surtr','raijin','fujin','gaia'];const MINE=['shinobi','ronin','vanguard','kensai','monk',...NEWC];
const STAND:any={asura:'monk',reaper:'executioner',berserker:'shinobi',anubis:'valiant',poseidon:'dragoon',surtr:'valiant',raijin:'berserker',fujin:'berserker',gaia:'executioner'};const WPN:any={monk:'dragon_staff',executioner:'great_axe',shinobi:'ninjato',valiant:'greatsword',dragoon:'dragon_halberd',berserker:'war_axe'};const NW:any={asura:'',reaper:'scythe',berserker:'war_axe',anubis:'khopesh',poseidon:'trident',surtr:'flame_sword',raijin:'thunder_club',fujin:'war_fan',gaia:'stone_hammer'};
Object.assign(FABRICS as any,NEWFAB);const REAL:any={};const REV:any={};const WREV:any={};const used=(q.get('cells')||'').split(';').map(c=>c.split(':')[0]);
for(const c of NEWC){const have=!!(FIGHTER_PROFILES as any)[c]&&q.get('stand')!=='1';if(have){(OUTFITS as any)[c]=(NEW as any)[c];REAL[c]=c}else{REAL[c]=STAND[c];if(used.includes(c)){(OUTFITS as any)[STAND[c]]=(NEW as any)[c];REV[STAND[c]]=c;WREV[WPN[STAND[c]]]=NW[c]}}}
THREE.DefaultLoadingManager.setURLModifier(u=>{const m=u.match(/fighters\/(\w+)\.glb/);const wm=u.match(/weapons\/(\w+)\//);if(wm&&wm[1] in WREV)return WREV[wm[1]]?'/s/east/wout/'+WREV[wm[1]]+'.glb?'+Math.random():'/s/east/empty.glb';if(wm&&['scythe','war_axe','khopesh'].includes(wm[1])&&q.get('live')!=='1')return '/s/east/wout/'+wm[1]+'.glb?'+Math.random();if(m&&REV[m[1]])return '/s/east/out/'+REV[m[1]]+'.glb?'+Math.random();if(m&&MINE.includes(m[1])&&q.get('live')!=='1')return '/s/east/out/'+m[1]+'.glb?'+Math.random();const t=u.match(/outfits\/((?:bone|caustic|rock|moss|rune|lapis|gold_leaf|tatter|jackal)\w*\.\w+)/);if(t&&q.get('live')!=='1')return '/s/east/tex_out/'+t[1]+'?'+Math.random();return u});
for(const c of MINE)(FIGHTER_PROFILES as any)[c]&&((FIGHTER_PROFILES as any)[c].hasScarf=false);
async function main(){
 const cells=(q.get('cells')||'').split(';').map(c=>{const a=c.split(':');return{o:a[0],c:REAL[a[0]]||a[0],p:a[1]||'idle',t:+(a[2]||0),yaw:+(a[3]||.35),d:+(a[4]||3.3),y:+(a[5]||1),s:+(a[6]||0)}});
 const cols=+(q.get('cols')||cells.length),W=+(q.get('w')||320),H=+(q.get('h')||560),rows=Math.ceil(cells.length/cols);
 const r=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});r.setSize(W*cols,H*rows);r.setScissorTest(true);r.toneMapping=THREE.ACESFilmicToneMapping;r.shadowMap.enabled=true;
 const env=new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(),.04).texture;const tex=createArenaTextures(4);const cache=new Map<string,any>();
 const bg=new THREE.Color(+(q.get('bg')||0x9aa4ab));
 for(let i=0;i<cells.length;i++){const e=cells[i];const s=new THREE.Scene();s.background=bg;s.environment=env;s.environmentIntensity=.7;const l=new THREE.DirectionalLight(0xfff0dd,2.6);l.position.set(3,5,4);l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.camera.left=l.shadow.camera.bottom=-3;l.shadow.camera.right=l.shadow.camera.top=3;l.shadow.normalBias=.02;s.add(l);
  const fl=new THREE.Mesh(new THREE.PlaneGeometry(20,20).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x777777}));fl.receiveShadow=true;s.add(fl);
  const c=new THREE.PerspectiveCamera(q.get('fov')?+q.get('fov')!:38,W/H,.05,50);const foc=new THREE.Vector3(0,e.y,0);
  if(e.c.startsWith('@')){const g=await new GLTFLoader().loadAsync(e.c==='@'?'':'/s/'+e.c.slice(1)+'.glb');s.add(g.scene);g.scene.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(g.scene);const k=1.75/(b.max.y-b.min.y);g.scene.scale.multiplyScalar(k);c.position.set(Math.sin(e.yaw)*e.d,e.y+.1,Math.cos(e.yaw)*e.d);c.lookAt(foc)}
  else{const k=e.c+e.s;let f=cache.get(k);if(!f){f=createFighter(e.s as any,e.c as any,'kbm','local' as any,tex);await f.rig.ready;cache.set(k,f)}
   s.add(f.rig.group);const rd=f.ragdoll;
   if(e.p==='ko'){rd.resetAt(0,0,0);rd.poseBlend=0;rd.applyImpulse(1.5,2,-4,1);for(let k=0;k<200;k++)rd.step(1/90,[],k/90,0,0)}
   else{rd.poseBlend=.94;rd.resetAt(0,0,0);writeMartialPose(rd.target,0,0,0,0,f.scale,{anim:e.p as any,t:e.t,speedRatio:1,time:e.t+.35,isBrute:false,twoHanded:getWeaponSpec(e.c as any).twoHanded,fighterClass:e.c,weaponDirOut:(rd as any).weaponDirTarget??rd.weaponDir,weaponEdgeOut:(rd as any).weaponEdgeTarget??rd.weaponEdge} as any);for(let k=0;k<60;k++)rd.step(1/90,[],0,0,0)}
   if(e.p==='ko')foc.copy(rd.pos[0]);else if(e.d<1.8){foc.copy(rd.pos[0]).y=0;foc.x=rd.pos[2]?.x??0;foc.z=rd.pos[2]?.z??0;foc.y=e.y}
   c.position.set(foc.x+Math.sin(e.yaw)*e.d,foc.y+(e.d<1.8?.05:.35)+(e.p==='ko'?1.2:0),foc.z+Math.cos(e.yaw)*e.d);c.lookAt(foc);
   for(let k=0;k<(e.p==="run"?25:120);k++)f.rig.syncFromRagdoll(rd,0,0,0,false,0,false,c.position)}
  const cx=i%cols,cy=rows-1-Math.floor(i/cols);r.setViewport(cx*W,cy*H,W,H);r.setScissor(cx*W,cy*H,W,H);r.render(s,c);if(!e.c.startsWith('@')){const f=cache.get(e.c+e.s);s.remove(f.rig.group)}}
 const b=await new Promise<Blob>(x=>r.domElement.toBlob(b=>x(b!),q.get('jpg')?'image/jpeg':'image/png',.9));await fetch('/out?s=1&p=shots/'+q.get('key')+(q.get('jpg')?'.jpg':'.png'),{method:'POST',body:b});
}
main().catch(e=>log('ERR '+(e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
