// how a match feels: length, swings, parries per round
const L=require('fs').readFileSync(__dirname+'/raw.txt','utf8').split('\n');const ev={},mv={};let out=[];
for(const l of L){if(/TIMEOUT|ERR|BAD/.test(l))console.log(l.slice(0,200));const i=l.indexOf('RES ');if(i<0)continue;const o=JSON.parse(l.slice(i+4));out=out.concat(o.out);for(const k in o.ev)ev[k]=(ev[k]||0)+o.ev[k];for(const k in o.mv){mv[k]??=[0,0];mv[k][0]+=o.mv[k][0];mv[k][1]+=o.mv[k][1]}}
const n=out.length,t=out.map(x=>x[3]).sort((a,b)=>a-b),sw=Object.values(mv).reduce((s,x)=>s+x[0],0),sum=t.reduce((a,b)=>a+b,0);const w={},g={};for(const[a,b,x]of out){for(const c of[a,b])g[c]=(g[c]||0)+1;if(x)w[x]=(w[x]||0)+1}
console.log('rounds',n,'median',t[n>>1],'p10',t[n/10|0],'p90',t[n*.9|0],'| per round: swings',(sw/n).toFixed(1),'per min',(sw/sum*60).toFixed(0),'perfect',((ev['PERFECT PARRY!']||0)/n).toFixed(2),'deflect',((ev.DEFLECT||0)/n).toFixed(2),'guarded',((ev.GUARDED||0)/n).toFixed(1),'riposte',((mv.riposte?.[0]||0)/n).toFixed(2));
console.log(Object.keys(g).map(c=>[c,(w[c]||0)/g[c]]).sort((a,b)=>b[1]-a[1]).map(([c,x])=>c+' '+Math.round(x*100)).join(', '));
