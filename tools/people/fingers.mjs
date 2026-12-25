import {io,prims,skinOf} from './lib.mjs';import fs from 'fs';const dir=process.argv[2];
for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.glb'))){const d=await io.read(dir+'/'+f);const J=skinOf(d).listJoints().map(j=>j.getName());const r={L:{},R:{}};
for(const {p,name} of prims(d)){const j=p.getAttribute('JOINTS_0').getArray(),W=p.getAttribute('WEIGHTS_0'),w=[],idx=p.getIndices().getArray();for(let i=0;i<idx.length;i+=3){W.getElement(idx[i],w);const k=w.indexOf(Math.max(...w));const m=/([LR])_(Finger|Hand)/.exec(J[j[4*idx[i]+k]]);if(m){const o=r[m[1]];const key=name+(m[2]==='Hand'?':palm':':fingers');o[key]=(o[key]||0)+1}}}
console.log(f.slice(0,-4),JSON.stringify(r.L),'|',JSON.stringify(r.R))}
