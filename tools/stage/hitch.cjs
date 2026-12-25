// node hitch.cjs <port> <stage regex> : plays a CPU match in the production build with a Chrome trace and prints what ran during slow frames
const {spawn}=require('child_process'),fs=require('fs');const S=__dirname.replace(/\\/g,'/')+'/..';const [,,PORT,STAGE,FRESH]=process.argv;
if(FRESH)fs.rmSync(S+'/prof/hitch',{recursive:true,force:true});
const p=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--user-data-dir='+S+'/prof/hitch','--remote-debugging-port=9356','--window-size=1920,1080','--no-first-run','--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','about:blank'],{stdio:'ignore'});
const w=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let t;for(let i=0;i<40&&!t;i++){await w(250);try{t=(await(await fetch('http://127.0.0.1:9356/json')).json()).find(x=>x.type==='page')}catch{}}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const cb={},ev=[];let fin;
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)cb[m.id]?.(m.result);else if(m.method==='Tracing.dataCollected')for(const x of m.params.value)ev.push(x);else if(m.method==='Tracing.tracingComplete')fin();else if(m.method==='Runtime.exceptionThrown')console.log('EXC',m.params.exceptionDetails.exception?.description?.slice(0,300))};
const c=(method,params={})=>new Promise(r=>{cb[++id]=r;ws.send(JSON.stringify({id,method,params}))});
await c('Runtime.enable');await c('Page.enable');await c('Page.addScriptToEvaluateOnNewDocument',{source:"(function(){let p=performance.now();function t(){const n=performance.now();if(n-p>28)performance.measure('GAP',{start:p,end:n});p=n;requestAnimationFrame(t)}requestAnimationFrame(t)})();for(const n of ['linkProgram','texSubImage2D','texImage2D','texStorage2D','bufferData','getProgramInfoLog','getProgramParameter','readPixels','compileShader'])for(const P of [WebGL2RenderingContext]){const o=P.prototype[n];P.prototype[n]=function(...a){const t=performance.now();const r=o.apply(this,a);const d=performance.now()-t;if(d>4)performance.measure('GL '+n+' '+d.toFixed(0),{start:t});return r}}"});
await c('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['blink.user_timing','gpu','toplevel','devtools.timeline','v8','viz','disabled-by-default-gpu.service','gpu.angle','blink','disabled-by-default-devtools.timeline']}});
await c('Page.navigate',{url:'http://127.0.0.1:'+PORT+'/'});await w(7000);
const run=async e=>(await c('Runtime.evaluate',{returnByValue:true,awaitPromise:true,expression:e})).result.value;const clk=r=>run("(()=>{const b=[...document.querySelectorAll('button')].find(b=>"+r+".test(b.innerText));performance.measure('CLICK '+(b&&b.innerText),{start:performance.now()});b&&b.click();return b&&b.innerText})()");
await clk('/vs CPU/');await w(300);for(const s of STAGE.split(',')){await clk('/^'+s+'$/i');await w(3500)}await clk('/Start Duel/');await w(3000);
const key=async(k,d)=>run("window.dispatchEvent(new KeyboardEvent('"+(d?'keydown':'keyup')+"',{code:'"+k+"',bubbles:true}))");
for(let k=0;k<16;k++){const b=['KeyF','KeyG','Space','KeyF','KeyC','KeyV'][k%6];await key('KeyD',1);await key(b,1);await w(250);await key(b,0);await key('KeyD',0);await w(300)}
const done=new Promise(r=>fin=r);await c('Tracing.end');await done;
const U=ev.filter(e=>e.cat&&e.cat.includes('user_timing'));const open={},ms=[];for(const e of U){if(e.ph==='b')open[e.name+(e.id2?.local||e.id||'')]=e;else if(e.ph==='e'){const o=open[e.name+(e.id2?.local||e.id||'')];if(o)ms.push({name:e.name,ts:o.ts,dur:e.ts-o.ts})}}
const T0=Math.min(...ms.map(m=>m.ts));const names={};for(const e of ev)if(e.ph==='M'&&e.name==='thread_name')names[e.pid+':'+e.tid]=e.args.name;
ms.sort((a,b)=>a.ts-b.ts);for(const m of ms){if(m.name!=='GAP'){console.log(((m.ts-T0)/1e6).toFixed(2)+'s',m.name);continue}
 if(m.dur<28000)continue;console.log(((m.ts-T0)/1e6).toFixed(2)+'s GAP '+(m.dur/1000).toFixed(0)+'ms');
 const o=ev.filter(e=>e.ph==='X'&&e.dur>5000&&e.ts<m.ts+m.dur&&e.ts+e.dur>m.ts&&!/ThreadControllerImpl|RunTask|^ThreadPool/.test(e.name)).sort((a,b)=>b.dur-a.dur);const seen=new Set();let n=0;for(const e of o){const k=e.name+names[e.pid+':'+e.tid];if(seen.has(k))continue;seen.add(k);console.log('      ',(e.dur/1000).toFixed(0)+'ms',e.name,'['+names[e.pid+':'+e.tid]+']',JSON.stringify(e.args).slice(0,110));if(++n>5)break}}
spawn('taskkill',['/PID',String(p.pid),'/T','/F'],{stdio:'ignore'}).on('close',()=>process.exit())})();setTimeout(()=>{spawn('taskkill',['/PID',String(p.pid),'/T','/F']);setTimeout(()=>process.exit(),500)},75000).unref();
