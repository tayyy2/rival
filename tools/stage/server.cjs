const http=require('http'),fs=require('fs'),path=require('path');const G=__dirname,S=path.resolve(G,'..'),P='@REPO@/public';
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const port=+process.argv[2]||4611,dist=process.argv[3];
http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const p=decodeURIComponent(u.pathname);
 if(q.method==='POST'){const c=[];q.on('data',d=>c.push(d));q.on('end',()=>{const b=Buffer.concat(c);if(p==='/log')fs.appendFileSync(S+'/conv/log.txt',b+'\n');else{const f=path.resolve(G,u.searchParams.get('p'));if(!f.startsWith(G))return r.writeHead(403).end();fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b)}r.end('ok')});return}
 const c=(p.startsWith('/g/')?[path.join(G,p.slice(3))]:[...(dist?[path.join(dist,p==='/'?'index.html':p)]:[]),...(process.env.OLD?[]:[path.join(G,'public',p)]),path.join(P,p)]);
 const f=c.find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());if(!f)return r.writeHead(404).end();
 r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(port,'127.0.0.1',()=>console.log('up '+port));
