// node srv.cjs page.html [args] : serves this folder and ../snd/raw, runs the page in headless Chrome, prints /log, writes /out
const http=require('http'),fs=require('fs'),p=require('path'),{spawn}=require('child_process');const T=__dirname,R=p.join(T,'../snd/raw');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(p.join(d,e.name)):[p.join(d,e.name)]);
const files=walk(R).filter(f=>/\.(wav|ogg|flac|mp3)$/.test(f)&&!/__MACOSX/.test(f)).map(f=>p.relative(R,f).replace(/\\/g,'/'));
let ch;const end=()=>{spawn('taskkill',['/PID',String(ch.pid),'/T','/F']);setTimeout(()=>process.exit(),400)};
const s=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const n=decodeURIComponent(u.pathname);
 if(q.method==='POST'){const b=[];q.on('data',d=>b.push(d));q.on('end',()=>{const B=Buffer.concat(b);if(n==='/log')console.log(B.toString());else if(n==='/end'){console.log(B.toString());end()}else{const o=p.join(T,'out',p.normalize(u.searchParams.get('p')));if(!o.startsWith(p.join(T,'out')))return r.end();fs.mkdirSync(p.dirname(o),{recursive:true});fs.writeFileSync(o,B)}r.end()});return}
 if(n==='/list')return r.end(JSON.stringify(files));const base=n.startsWith('/raw/')?R:T;const f=p.join(base,n.replace(/^\/raw/,''));if(!f.startsWith(base)||!fs.existsSync(f)){r.statusCode=404;return r.end()}
 r.setHeader('content-type',/html$/.test(f)?'text/html':/js$/.test(f)?'text/javascript':'application/octet-stream');fs.createReadStream(f).pipe(r)});
s.listen(0,'127.0.0.1',()=>{ch=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--user-data-dir='+T+'/prof','--no-first-run','--mute-audio','--disable-gpu','http://127.0.0.1:'+s.address().port+'/'+process.argv[2]],{stdio:'ignore'});setTimeout(()=>{console.log('timeout');end()},80000).unref()});
