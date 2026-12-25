// static server for scratchpad (/s/), project public (/), accepts POST /out?p=<project public path> or /log
const http=require('http'),fs=require('fs'),path=require('path');const S=path.resolve(__dirname,'..'),P='@REPO@';
const T={'.html':'text/html','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png'};
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const p=decodeURIComponent(u.pathname);
 if(q.method==='POST'){const c=[];q.on('data',d=>c.push(d));q.on('end',()=>{const b=Buffer.concat(c);if(p==='/log')fs.appendFileSync(S+'/conv/log.txt',b+'\n');else{const base=u.searchParams.get('s')?S:P+'/public/assets';const f=path.resolve(base,u.searchParams.get('p'));if(!f.startsWith(path.resolve(base)))return r.writeHead(403).end();fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b)}r.end('ok')});return}
 if(p.startsWith('/ls/')){try{return r.end(JSON.stringify(fs.readdirSync(path.resolve(S,'.'+p.slice(3)))))}catch{return r.writeHead(404).end()}}
 const f=p.startsWith('/s/')?path.join(S,p.slice(3)):path.join(P,'public',p);
 fs.readFile(f,(e,b)=>{if(e)return r.writeHead(404).end();r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(b)})}).listen(4599,'127.0.0.1',()=>console.log('up'));
