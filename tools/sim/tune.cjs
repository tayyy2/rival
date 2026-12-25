// tune.cjs <iterations> <rounds per pair> [difficulty]  : nudges damageMul and maxHp towards 50% wins, prints the result
const {execFileSync,spawnSync}=require('child_process'),fs=require('fs');const S=__dirname+'/..';const [,,N,R,D='master']=process.argv;
const src=fs.readFileSync('src/game/types.ts','utf8');const P={};for(const m of src.matchAll(/id: '(\w+)',\s+name: '\w+',\s+role[\s\S]*?maxHp: ([\d.]+)[\s\S]*?damageMul: ([\d.]+)/g))P[m[1]]={maxHp:+m[2],damageMul:+m[3]};
if(Object.keys(P).length!==10)throw Object.keys(P);
let best=null;
for(let it=0;it<+N;it++){const t=encodeURIComponent(JSON.stringify(P));const J=[0,1,2,3,4,5].map(i=>`sim${i}=http://127.0.0.1:4599/s/sim/sim.html?part=${i},6&r=${R}&diff=${D}&tune=${t}`);
 const raw=spawnSync('node',[S+'/run_big.cjs','6','110','1',...J],{encoding:'utf8',maxBuffer:1e8}).stdout;const w={},n={},len=[];
 for(const l of raw.split('\n')){const i=l.indexOf('RES ');if(i<0)continue;for(const [a,b,win,t] of JSON.parse(l.slice(i+4)).out){for(const c of [a,b])n[c]=(n[c]||0)+1;if(win)w[win]=(w[win]||0)+1;else for(const c of [a,b])w[c]=(w[c]||0)+.5;len.push(t)}}
 len.sort((a,b)=>a-b);const wr=Object.fromEntries(Object.keys(P).map(c=>[c,(w[c]||0)/n[c]]));const err=Math.sqrt(Object.values(wr).reduce((s,x)=>s+(x-.5)**2,0)/10);
 console.log(it,'median',len[len.length>>1],'rounds',len.length,'rms',err.toFixed(3),Object.entries(wr).map(([c,x])=>c+' '+Math.round(x*100)+'% '+P[c].maxHp+'/'+P[c].damageMul).join('  '));
 if(!best||err<best.err)best={err,P:JSON.parse(JSON.stringify(P))};
 const k=.2/(1+it*.25);for(const c in P){const m=Math.exp(k*(.5-wr[c]));P[c].maxHp=Math.min(300,Math.max(185,Math.round(P[c].maxHp*m)));P[c].damageMul=+Math.min(1.35,Math.max(.8,P[c].damageMul*m)).toFixed(3)}}
console.log('BEST',JSON.stringify(best));
