// tune31.cjs <iterations> <rounds per pair> [write]  : nudges damageMul (and maxHp a little) of all fighters towards 50% wins; matches add up over iterations with fading weight
const {spawnSync,spawn}=require('child_process'),fs=require('fs');const S=__dirname+'/..';const [,,N,R,write]=process.argv;const F='@REPO@/src/game/types.ts';
let src=fs.readFileSync(F,'utf8');const P={};for(const m of src.matchAll(/id: '(\w+)',\s+name: '[^']+',\s+role[\s\S]*?maxHp: ([\d.]+)[\s\S]*?damageMul: ([\d.]+)/g))P[m[1]]={maxHp:+m[2],damageMul:+m[3]};
const n0=Object.keys(P).length;if(n0!==32)throw n0;const srv=spawn('node',[S+'/conv/server.cjs'],{stdio:'ignore'});
const W={},G={};let last;
for(let it=0;it<+N;it++){const t=encodeURIComponent(JSON.stringify(P));const J=[0,1,2,3,4,5,6,7].map(i=>`sim${i}=http://127.0.0.1:4599/s/sim/sim20.html?part=${i},8&r=${R}&diff=master&tune=${t}`);const t0=Date.now();
 const raw=spawnSync('node',[S+'/run_big.cjs','8','580','1',...J],{encoding:'utf8',maxBuffer:1e8}).stdout;fs.writeFileSync(__dirname+`/t31_${it}.txt`,raw);const w={},n={},len=[];for(const l of raw.split('\n'))if(/TIMEOUT|^ERR|^CERR|^BAD/.test(l))console.log(l.slice(0,200));
 for(const l of raw.split('\n')){const i=l.indexOf('RES ');if(i<0)continue;for(const [a,b,win,t] of JSON.parse(l.slice(i+4)).out){for(const c of [a,b])n[c]=(n[c]||0)+1;if(win)w[win]=(w[win]||0)+1;else for(const c of [a,b])w[c]=(w[c]||0)+.5;len.push(t)}}
 len.sort((a,b)=>a-b);last={};for(const c in P){W[c]=(W[c]||0)*.5+(w[c]||0);G[c]=(G[c]||0)*.5+n[c];last[c]=(w[c]||0)/n[c]}
 const wr=Object.values(last);console.log(it,((Date.now()-t0)/1000).toFixed()+'s','median',len[len.length>>1],'rounds',len.length,'rms',Math.sqrt(wr.reduce((s,x)=>s+(x-.5)**2,0)/32).toFixed(3),Object.entries(last).sort((a,b)=>b[1]-a[1]).map(([c,x])=>`${c} ${Math.round(x*100)} ${P[c].damageMul}`).join(', '));
 if(it===+N-1&&!write)break;const k=.55/(1+it*.35);for(const c in P){const m=Math.exp(k*(.5-W[c]/G[c]));P[c].damageMul=+Math.min(1.4,Math.max(.7,P[c].damageMul*m)).toFixed(3)}}
srv.kill();if(write){for(const c in P)src=src.replace(new RegExp("(id: '"+c+"',[\\s\\S]*?damageMul: )[\\d.]+"),'$1'+P[c].damageMul);fs.writeFileSync(F,src);console.log('written')}
