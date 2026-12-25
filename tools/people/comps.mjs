import {io,OLD,prims,comps} from './lib.mjs';const [,,f,names,max]=process.argv;const d=await io.read(OLD+(f.includes('/')?f:'fighters/'+f)+'.glb');
for(const {p,name} of prims(d)){if(names&&names!=='-'&&!names.split(',').includes(name))continue;const c=comps(d,p);console.log(`${name}: ${c.length} pieces, ${p.getIndices().getCount()/3} tris`);
 const g=new Map();for(const x of c){const k=[x.top,...x.min.map(v=>v.toFixed(0)),'..',...x.max.map(v=>v.toFixed(0))].join(' ');g.set(k,(g.get(k)||0)+x.tris.length)}
 let i=0;for(const [k,v] of [...g].sort((a,b)=>b[1]-a[1])){if(i++>=(+max||14))break;console.log('   ',v,k)}}
