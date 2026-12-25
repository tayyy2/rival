import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
const q=new URLSearchParams(location.search);const log=(...a:any[])=>fetch('/log',{method:'POST',body:a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' ')});
const blank=new THREE.LoadingManager();blank.setURLModifier((u:string)=>/\.fbx$/i.test(u)?u:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
function canvas(img:any,size:number,fn?:(d:Uint8ClampedArray)=>void){const src=document.createElement('canvas');
 if(img.data){src.width=img.width;src.height=img.height;src.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data),img.width,img.height),0,0)}else{src.width=img.width;src.height=img.height;src.getContext('2d')!.drawImage(img,0,0)}
 const c=document.createElement('canvas');c.width=Math.min(size,src.width);c.height=Math.min(size,src.height);const x=c.getContext('2d',{willReadFrequently:true})!;x.imageSmoothingQuality='high';x.drawImage(src,0,0,c.width,c.height);
 if(fn){const d=x.getImageData(0,0,c.width,c.height);fn(d.data);x.putImageData(d,0,0)}return c}
async function main(){
 const bg=q.get('bg');if(bg){const i=new Image();i.src='/s/bg/'+bg+'.jpg';await i.decode();const c=document.createElement('canvas');c.width=6144;c.height=3072;const x=c.getContext('2d')!;x.imageSmoothingQuality='high';x.drawImage(i,0,0,6144,3072);const b=await new Promise<Blob>(r=>c.toBlob(b=>r(b!),'image/jpeg',.82));await fetch('/out?p=env/'+bg+'.jpg',{method:'POST',body:b});await log('bg',bg,b.size);return}
 const n=q.get('n')!;const files:string[]=await(await fetch('/ls/rbw/'+n)).json();
 const tl=new TGALoader();const tex=async(re:RegExp)=>{const f=files.find(f=>re.test(f));return f?(await tl.loadAsync('/s/rbw/'+n+'/'+f)).image:null};
 const root=await new FBXLoader(blank).loadAsync('/s/rbw/'+n+'/'+files.find(f=>/\.fbx$/i.test(f)));
 root.animations=[];const kill:any[]=[];const info:any[]=[];
 root.traverse((o:any)=>{if(o.isLight||o.isCamera)kill.push(o);if(o.isMesh)info.push([o.name,o.isSkinnedMesh,o.geometry.attributes.position.count,(Array.isArray(o.material)?o.material:[o.material]).map((m:any)=>m.name)])});kill.forEach(o=>o.parent.remove(o));
 const box=new THREE.Box3().setFromObject(root);await log(n,info,'box',box.min.toArray().map(v=>+v.toFixed(2)),box.max.toArray().map(v=>+v.toFixed(2)),'scale',root.scale.x);
 if(q.get('bones')){const b:string[]=[];root.updateMatrixWorld(true);root.traverse((o:any)=>{if(o.isBone)b.push(o.name+':'+o.getWorldPosition(new THREE.Vector3()).toArray().map((v:number)=>v.toFixed(1)))});await log(b.join(' '))}
 const cache=new Map<string,THREE.Material>();
 const make=async(name:string)=>{if(cache.has(name))return cache.get(name)!;
  const kind=/opac/i.test(name)?'opacity':/head/i.test(name)?'head':/body/i.test(name)?'body':name.replace(/^[a-z]+\d+_/i,'');
  const col=await tex(new RegExp('_'+kind+'_color.*\\.tga$','i')),nor=await tex(new RegExp('_'+kind+'_normal.*\\.tga$','i')),spec=await tex(new RegExp('_'+kind+'_specular.*\\.tga$','i'));
  const m=new THREE.MeshStandardMaterial({name:kind,roughness:1,metalness:0});
  const T=(c:HTMLCanvasElement,mime:string,srgb=false)=>{const t=new THREE.CanvasTexture(c);t.userData.mimeType=mime;t.wrapS=t.wrapT=THREE.RepeatWrapping;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t};
  if(col)m.map=T(canvas(col,kind==='opacity'?1024:2048),kind==='opacity'?'image/webp':'image/jpeg',true);
  if(kind==='opacity'){m.alphaTest=.4;m.side=THREE.DoubleSide;m.roughness=.65}else{
  if(nor)m.normalMap=T(canvas(nor,1024),'image/jpeg');
  if(spec){const base=kind==='head'?.72:.92;const c=canvas(spec,1024,d=>{for(let i=0;i<d.length;i+=4){const s=(d[i]+d[i+1]+d[i+2])/765;d[i]=255;d[i+1]=255*Math.max(.32,base-s*.55);d[i+2]=0}});const t=T(c,'image/jpeg');m.roughnessMap=t;m.metalnessMap=t;m.metalness=0}}
  await log(' mat',name,kind,!!col,!!nor,!!spec);cache.set(name,m);return m};
 const ms:any[]=[];root.traverse((o:any)=>o.isMesh&&ms.push(o));
 for(const o of ms){o.material=Array.isArray(o.material)?await Promise.all(o.material.map((m:any)=>m.name).reduce((p:any,x:any)=>[...p,x],[]).map((x:string)=>make(x))):await make(o.material.name);o.geometry.deleteAttribute('color')}
 const out=await new GLTFExporter().parseAsync(root,{binary:true,maxTextureSize:2048}) as ArrayBuffer;
 await fetch('/out?s=1&p=basew/'+n.toLowerCase()+'.glb',{method:'POST',body:out});await log('OK',n,out.byteLength);
}
main().catch(e=>log('ERR',location.search,String(e&&e.stack||e))).finally(()=>log('DONE '+q.get('key')+(q.get('tag')||'')));
