const {spawn}=require('child_process'),fs=require('fs');const S=__dirname.replace(/\\/g,'/');
const p=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--user-data-dir='+S+'/prof/dev','--remote-debugging-port=9339','--window-size=1600,900','--no-first-run','--mute-audio','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','about:blank'],{stdio:'ignore'});
const w=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let t;for(let i=0;i<40&&!t;i++){await w(250);try{t=(await(await fetch('http://127.0.0.1:9339/json')).json()).find(x=>x.type==='page')}catch{}}
const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const cb={};
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id)cb[m.id]?.(m.result);else if(m.method==='Runtime.exceptionThrown')console.log('EXC',m.params.exceptionDetails.exception?.description?.slice(0,400));else if(m.method==='Runtime.consoleAPICalled'&&/error|warn/.test(m.params.type))console.log(m.params.type,m.params.args.map(a=>a.value||a.description).join(' ').slice(0,300));else if(m.method==='Network.responseReceived'&&m.params.response.status>=400)console.log(m.params.response.status,m.params.response.url)};
const c=(method,params={})=>new Promise(r=>{cb[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const shot=async n=>fs.writeFileSync(S+'/shots/'+n,Buffer.from((await c('Page.captureScreenshot',{format:'jpeg',quality:85})).data,'base64'));
await c('Runtime.enable');await c('Network.enable');await c('Page.enable');await c('Page.navigate',{url:'http://localhost:3000/'});await w(7000);
const ev=async e=>{const r=await c('Runtime.evaluate',{returnByValue:true,awaitPromise:true,expression:e});return r.result.value??r.exceptionDetails?.exception?.description};
console.log(await ev(`(async()=>{const g={index:0,id:'Xbox 360 Controller (STANDARD GAMEPAD)',connected:true,mapping:'standard',timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};
navigator.getGamepads=()=>[g,null,null,null];const e=new Event('gamepadconnected');e.gamepad=g;window.dispatchEvent(e);
const z=ms=>new Promise(r=>setTimeout(r,ms));const pr=async b=>{g.timestamp++;g.buttons[b]={pressed:true,touched:true,value:1};await z(70);g.buttons[b]={pressed:false,touched:false,value:0};await z(70)};
const at=()=>{const f=document.querySelector('[data-pad-focus]');return f?(f.dataset.name||f.innerText.trim().slice(0,14)):'none'};
const out=[];await pr(15);out.push('start:'+at());for(let k=0;k<6;k++){await pr(14)}out.push('far left:'+at());for(let k=0;k<3;k++)await pr(12);out.push('top:'+at());const seen=new Set([at()]);
for(let r=0;r<3;r++){for(let k=0;k<6;k++){await pr(r%2?14:15);seen.add(at())}out.push('row end:'+at());await pr(13);seen.add(at());out.push('down:'+at())}
out.push('seen '+seen.size+': '+[...seen].join(','));for(let k=0;k<3;k++)await pr(12);const n=at();await pr(0);await z(200);out.push('A on '+n+' selected:'+[...document.querySelectorAll('button[data-name][aria-pressed=true]')].map(b=>b.dataset.name).join('/'));
out.push('tiles '+document.querySelectorAll('button[data-name]').length+' broken pics '+[...document.querySelectorAll('button[data-name] img')].filter(i=>!i.naturalWidth).length);return out.join('\\n')})()`));
await shot('pad1.jpg');spawn('taskkill',['/PID',String(p.pid),'/T','/F'],{stdio:'ignore'})})();setTimeout(()=>{spawn('taskkill',['/PID',String(p.pid),'/T','/F']);setTimeout(()=>process.exit(),500)},45000).unref();
