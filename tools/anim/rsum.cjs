const t=require('fs').readFileSync(__dirname+'/reach.txt','utf8');const P={};
for(const l of t.split('\n')){const m=/^(\w+) (\w+)\s+(sh|br) R([\d.]+) (.*)$/.exec(l);if(!m)continue;const R=+m[4];const c=[...m[5].matchAll(/([O.\-])(-?\d+)?([o,\-])(-?\d+)?|([O.])(\d+)?/g)];
 let s='';let first=null,near=0;const cells=m[5];let i=0,p=0;const re=/ ?(O|-|\.\d+)(o|-|,-?\d+)/g;let k;while((k=re.exec(cells))){const D=1+.4*i++;if(k[1]!=='O'&&D<=R){if(first===null)first=D;s+=D.toFixed(1)+k[1]+' ';}}
 if(first!==null&&!m[2].startsWith('air')&&first<R-(m[2]==='heavy_back'?9:.75))console.log((m[1]+' '+m[2]).padEnd(28),m[3],'R'+R,s)}
