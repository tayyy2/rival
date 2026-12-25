import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
export const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
/** folder with the first models (fighters/ and weapons/), as they were before everyone became human */
export const OLD=(process.env.ORIGINALS??'originals').replace(/\/?$/,'/');
export const prims=d=>d.getRoot().listMeshes().flatMap(m=>m.listPrimitives().map(p=>({p,m,name:p.getMaterial()?.getName()})));
export const skinOf=d=>d.getRoot().listSkins()[0];
/** connected components by welded position: [{tris:[i..], min,max,center,bones:{name:w}}] */
export function comps(d,p){const pos=p.getAttribute('POSITION').getArray(),idx=p.getIndices().getArray(),J=p.getAttribute('JOINTS_0'),W=p.getAttribute('WEIGHTS_0');const n=pos.length/3;
 const par=Int32Array.from({length:n},(_,i)=>i);const f=i=>{while(par[i]!==i){par[i]=par[par[i]];i=par[i]}return i};const u=(a,b)=>{a=f(a);b=f(b);if(a!==b)par[b]=a};
 const m=new Map();for(let i=0;i<n;i++){const k=Math.round(pos[3*i]*2e4)+','+Math.round(pos[3*i+1]*2e4)+','+Math.round(pos[3*i+2]*2e4);if(m.has(k))u(m.get(k),i);else m.set(k,i)}
 for(let t=0;t<idx.length;t+=3){u(idx[t],idx[t+1]);u(idx[t],idx[t+2])}
 const joints=J&&skinOf(d).listJoints().map(j=>j.getName());const g=new Map();const a=[],w=[];
 for(let t=0;t<idx.length;t+=3){const r=f(idx[t]);let c=g.get(r);if(!c)g.set(r,c={tris:[],min:[1e9,1e9,1e9],max:[-1e9,-1e9,-1e9],bones:{}});c.tris.push(t/3);
  for(let k=0;k<3;k++){const v=idx[t+k];for(let x=0;x<3;x++){c.min[x]=Math.min(c.min[x],pos[3*v+x]);c.max[x]=Math.max(c.max[x],pos[3*v+x])}
   if(J){J.getElement(v,a);W.getElement(v,w);for(let q=0;q<4;q++)if(w[q]>.02){const b=joints[a[q]].replace('Bip01_','').replace('Bip01 ','');c.bones[b]=(c.bones[b]||0)+w[q]}}}}
 const out=[...g.values()];for(const c of out){c.center=c.min.map((x,i)=>(x+c.max[i])/2);const s=Object.values(c.bones).reduce((x,y)=>x+y,0);c.bones=Object.fromEntries(Object.entries(c.bones).map(([k,v])=>[k,v/s]).sort((x,y)=>y[1]-x[1]));c.top=Object.keys(c.bones)[0]}
 return out.sort((x,y)=>y.tris.length-x.tris.length)}
