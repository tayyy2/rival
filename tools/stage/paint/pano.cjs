// node pano.cjs <stage> <width> [out]   paints a 360x100 degree anime sky + landscape panorama
const {Worker,isMainThread,workerData,parentPort}=require('worker_threads'),fs=require('fs'),zlib=require('zlib');
const EL0=-10,EL1=90;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ss=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const hex=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];
const mix3=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const D=Math.PI/180;
function hash(x,y,s){let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(s|0,1274126177);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296}
function noise(x,y,s,px=0){const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10);const X=px?((xi%px)+px)%px:xi,X1=px?(X+1)%px:xi+1;
 return mix(mix(hash(X,yi,s),hash(X1,yi,s),u),mix(hash(X,yi+1,s),hash(X1,yi+1,s),u),v)}
function fbm(x,y,s,o=5,px=0){let a=.5,r=0,n=0;for(let i=0;i<o;i++){r+=a*noise(x,y,s+i*17,px);n+=a;x*=2;y*=2;px*=2;a*=.5}return r/n}
const rng=s=>()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const ramp=(st,t)=>{if(t<=st[0][0])return st[0][1];for(let i=1;i<st.length;i++)if(t<=st[i][0]){const k=(t-st[i-1][0])/(st[i][0]-st[i-1][0]);return mix3(st[i-1][1],st[i][1],k)}return st[st.length-1][1]};
const wrapD=a=>{a=(a+180)%360;if(a<0)a+=360;return a-180};
module.exports={noise,fbm,hash,ss,clamp,mix,mix3,ramp,wrapD,rng,hex};
const STAGES=require('./stages.cjs')({hex});

// ---------- clouds: heaps of spheres, shaded with a few flat tones ----------
function buildCumulus(c){const R=rng(c.seed),S=[];const add=(x,y,z,r,p,l)=>S.push({x,y,z,r,p,l});
 // big lobes: towers over a flat base
 const big=[];const tw=c.towers||[[0,1,.5]];
 for(const [tx,th,tw_] of tw){const W=c.w*.5*tw_,top=th*c.h;let y=0,i=0;while(i<30){const k=clamp(y/top),r=Math.max(W*mix(.46,.27,k)*(.85+R()*.3),c.min*1.5);if(i&&y+r>top)break;const half=W*Math.pow(1-k,.8)*.85;const m=1+Math.round(half*1.7/r);
   for(let j=0;j<m;j++){const u=m>1?(j/(m-1)-.5)*2:0;big.push([c.az+tx*c.w*.5+u*half+(R()-.5)*r*.7+Math.sin(k*3+c.seed)*W*.12,c.el+y+r*.25-Math.abs(u)*r*.5*R(),(1-Math.abs(u))*W*.3+(R()-.5)*r*.6,r*(1-Math.abs(u)*.25)])}
   y+=r*.72;i++}}
 // apron along the base
 const na=Math.round(9+c.w/5);for(let i=0;i<na;i++){const k=(i+.5)/na*2-1;const r=c.w*.085*(1.1-Math.abs(k)*.75)*(.75+R()*.6);big.push([c.az+k*c.w*.56,c.el+r*.35*R(),c.w*.1*R(),r])}
 const grow=(b,lvl)=>{const [x,y,z,r]=b;add(x,y,z,r,b.pp||null,lvl);if(lvl>=3||r<c.min)return;const n=lvl===0?17:lvl===1?11:7;for(let i=0;i<n;i++){const a=(R()*1.36-.18)*Math.PI,t=lvl===0?Math.acos(R()*.95):Math.acos(R());const st=Math.sin(t);const nx=Math.cos(a)*st,ny=Math.sin(a)*st,nz=Math.cos(t);const cr=r*(.24+R()*R()*.32);const q=[x+nx*r*.86,y+ny*r*.86,z+nz*r*.86,cr];q.pp=b;if(q[1]>c.el-r*.2)grow(q,lvl+1)}};
 big.forEach(b=>grow(b,0));
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const s of S){x0=Math.min(x0,s.x-s.r);x1=Math.max(x1,s.x+s.r);y0=Math.min(y0,s.y-s.r);y1=Math.max(y1,s.y+s.r)}
 const cs=.8,nx=Math.ceil((x1-x0)/cs)+1,ny=Math.ceil((y1-y0)/cs)+1,g=Array.from({length:nx*ny},()=>[]);
 for(const s of S)for(let j=Math.floor((s.y-s.r-y0)/cs);j<=(s.y+s.r-y0)/cs;j++)for(let i=Math.floor((s.x-s.r-x0)/cs);i<=(s.x+s.r-x0)/cs;i++)if(i>=0&&j>=0&&i<nx&&j<ny)g[j*nx+i].push(s);
 for(const l of g)l.sort((a,b)=>b.z+b.r-a.z-a.r);
 return{...c,S,x0,x1,y0,y1,cs,nx,ny,g}}
function cloudAt(c,P,az,el,ppd,out){ // returns alpha, writes colour
 let x=c.az+wrapD(az-c.az),y=el;if(x<c.x0-1||x>c.x1+1||y<c.y0||y>c.y1+1)return 0;
 const w=c.warp||.34;const wx=(fbm(x*1.3,y*1.3,c.seed+5,4)-.5)*w*2,wy=(fbm(x*1.3+40,y*1.3,c.seed+9,4)-.5)*w*2;const px=x+wx,py=y+wy;
 const i=Math.floor((px-c.x0)/c.cs),j=Math.floor((py-c.y0)/c.cs);if(i<0||j<0||i>=c.nx||j>=c.ny)return 0;
 let best=-1e9,b=null,second=-1e9;for(const s of c.g[j*c.nx+i]){if(s.z+s.r<best)break;const dx=px-s.x,dy=py-s.y,d=s.r*s.r-dx*dx-dy*dy;if(d>0){const z=s.z+Math.sqrt(d);if(z>best){second=best;best=z;b=s}else if(z>second)second=z}}
 if(!b)return 0;
 // normal blended over the sphere and its parents, so lobes read before bubbles
 let nx=0,ny=0,nz=0;const add=(cx,cy,r,k)=>{let dx=(px-cx)/r,dy=(py-cy)/r;const m=Math.hypot(dx,dy);if(m>.98){dx*=.98/m;dy*=.98/m}nx+=dx*k;ny+=dy*k;nz+=Math.sqrt(Math.max(0,1-dx*dx-dy*dy))*k};
 add(b.x,b.y,b.r,.34);let p=b.p,k=.4;let q=b;while(p){add(p[0],p[1],p[3],k);p=p.pp;k*=1.0}
 add(c.az,c.el+c.h*.25,Math.max(c.w*.62,c.h),.5);
 const il=1/Math.hypot(nx,ny,nz);nx*=il;ny*=il;nz*=il;
 const da=(P.sun.az-c.az)*D,e=(c.lightEl??P.sun.el)*D;let sx=Math.sin(da)*Math.cos(e),sy=Math.sin(e),sz=-Math.cos(da)*Math.cos(e);if(P.cloudLight){[sx,sy,sz]=P.cloudLight}
 const h0=(y-c.el)/c.h,h=clamp(h0);
 let t=(nx*sx+ny*sy+nz*sz)*.5+.5;t=t*.78+h*.26-.06+(fbm(x*2.2,y*3.2,c.seed+31,4)-.5)*.2-(c.tone||0);
 // edge of the silhouette: distance to outside by probing the second hit thickness
 const edge=clamp((b.r-Math.hypot(px-b.x,py-b.y))/b.r);
 const col=c.ramp||P.cloud;let C=ramp(col,t);
 const back=clamp(-sz);if(back>.05&&P.rim){const thin=(1-ss(0,.55,edge))*ss(-.15,.55,(nx*sx+ny*sy)/(Math.hypot(sx,sy)+1e-3))*back;C=mix3(C,P.rim,clamp(thin*1.25))}
 // bases dissolve into the haze
 const hz=(1-ss(0,c.fade||.34,h+(fbm(x*.5,y*2,c.seed+3,3)-.5)*.16))*(c.hazeAmt??.85);
 if(hz>0){const s=c.sink||P.skyAt(az,Math.max(el,.5));C=mix3(C,c.sink||mix3(s,P.haze(az),.35),hz)}
 if(c.dist){const s=P.skyAt(az,Math.max(el,.5));C=mix3(C,s,c.dist)}
 out[0]=C[0];out[1]=C[1];out[2]=C[2];
 const a=clamp(edge*b.r*ppd*.8);const deep=second>-1e8?1:a;return deep*(c.alpha??1)*(c.float?ss(-.02,.05,h0+(fbm(x*.5,3,c.seed+8,3)-.5)*.34):ss(-.05,.1,h0+(fbm(x*.35,y,c.seed+8,3)-.5)*.1))}

// long brushed streaks
function streaks(P,az,el,C){for(const s of P.streaks||[]){const px=Math.round(360*s.fx);const wob=(fbm(az*s.fx*.5,el*.09,s.seed+2,3,Math.round(180*s.fx))-.5)*s.wob;const yy=el+wob;
  const env=ss(s.el-s.h,s.el-s.h*.35,yy)*(1-ss(s.el+s.h*.25,s.el+s.h,yy));if(env<=0)continue;
  const n=fbm(az*s.fx,yy*s.fy,s.seed,6,px);const a=ss(s.cut,s.cut+s.soft,n+env*.12)*env*s.a;if(a<=0)continue;
  const n2=fbm(az*s.fx,(yy+s.lit)*s.fy,s.seed,6,px);let c=mix3(s.shade,s.col,ss(-.05,.07,n-n2+.01));const d=Math.hypot(wrapD(az-P.sun.az)*Math.cos(el*D),el-P.sun.el);if(s.glow)c=mix3(c,s.glow,Math.exp(-d/s.glowR)*.9);
  C=mix3(C,c,a)}return C}

function prepare(stage){const P=STAGES[stage];P.skyAt=(az,el)=>{let c=ramp(P.sky,el);for(const g of P.glows||[]){const dx=wrapD(az-g.az)*Math.cos(el*D)*(g.sx||1),dy=(el-g.el)*(g.sy||1);const k=Math.exp(-Math.pow(Math.hypot(dx,dy)/g.r,g.p||1))*g.a;c=mix3(c,g.col,clamp(k))}return c};
 P.haze=az=>{const g=Math.exp(-Math.pow(Math.abs(wrapD(az-P.sun.az))/(P.hazeR||50),1.4));return mix3(P.hazeCol,P.hazeSun||P.hazeCol,g)};
 P.clouds=P.cumulus.map(buildCumulus);for(const s of P.streaks||[])s.fx=2*Math.round(180*s.fx)/360;return P}

function skyPixel(P,az,el,ppd){let C=P.skyAt(az,el);
 if(P.stars&&el>0){const s=P.stars;for(const [cs,th] of [[.55,.93],[1.7,.8]]){const cx=Math.floor(az/cs),cy=Math.floor(el/cs);const h=hash(cx,cy,77);if(h>th){const sx=(cx+.2+.6*hash(cx,cy,78))*cs,sy=(cy+.2+.6*hash(cx,cy,79))*cs;const m=hash(cx,cy,80);const dx=Math.abs(az-sx)*Math.cos(el*D),dy=Math.abs(el-sy);const r=(cs>1?.075:.036)*(0.6+m*.8);let k=Math.exp(-(dx*dx+dy*dy)/(r*r*.6));if(cs>1&&m>.45)k+=.75*Math.exp(-dx/(r*.28)-dy/(r*2.4))+.75*Math.exp(-dy/(r*.28)-dx/(r*2.4));k*=ss(s.from,s.to,el)*(0.5+m*.5)*(1-Math.exp(-Math.pow(Math.hypot(wrapD(az-P.sun.az)*Math.cos(el*D),el-P.sun.el)/11,2)));C=mix3(C,mix3(s.a,s.b,hash(cx,cy,81)),clamp(k))}}
  if(s.band){const y=(el-34)+Math.sin(az*D*1+1)*22;const n=fbm(az/8,el*.125,501,6,45);const k=Math.exp(-y*y/160)*ss(.4,.8,n)*.4;C=mix3(C,s.band,k)}}
 const sd=Math.hypot(wrapD(az-P.sun.az)*Math.cos(P.sun.el*D),el-P.sun.el);
 if(P.disc&&sd<P.disc.r+1){const k=clamp((P.disc.r-sd)*ppd+.5);let c=mix3(P.disc.core,P.disc.edge,Math.pow(clamp(sd/P.disc.r),2.6));if(P.disc.moon){const mx=(wrapD(az-P.sun.az)*Math.cos(P.sun.el*D))/P.disc.r,my=(el-P.sun.el)/P.disc.r;const m=fbm(mx*1.7+4,my*1.7+9,91,5);c=mix3(c,P.disc.mare,ss(.5,.62,m)*.55)}C=mix3(C,c,k)}
 C=streaks(P,az,el,C);const o=[0,0,0];for(const c of P.clouds){const a=cloudAt(c,P,az,el,ppd,o);if(a>0)C=mix3(C,o,a);if(c.veil)C=c.veil(C,az,el,P)}if(P.overlay)C=P.overlay(C,az,el);return C}

// ---------- land: columns marched from the terrace outwards ----------
function landColumn(P,az,rows,ppd,buf,x,w){ // rows: number of rows from EL0 up; returns nothing, writes over sky
 const L=P.land;if(!L)return;const ca=Math.cos(az*D),sa=Math.sin(az*D);const dirx=sa,dirz=-ca;let top=-1e9,pc=null,py=0;const hz=P.haze(az);
 const sda=P.keyAz*D,sdel=P.keyEl*D;const lx=Math.sin(sda)*Math.cos(sdel),ly=Math.sin(sdel),lz=-Math.cos(sda)*Math.cos(sdel);
 let r=L.near;while(r<L.far){const dr=r*L.step;const X=dirx*r,Z=dirz*r;const s=L.height(X,Z,r,az);const e=Math.atan2(s.h-2.2,r)/D;const yT=(e-EL0)*ppd;
  if(yT>top){const eps=Math.max(r*.0012,s.eps||.6);const hx=L.height(X+eps,Z,0,az).h,hzz=L.height(X,Z+eps,0,az).h;let nx=-(hx-s.h)/eps,ny=1,nz=-(hzz-s.h)/eps;const il=1/Math.hypot(nx,ny,nz);nx*=il;ny*=il;nz*=il;
   const lam=nx*lx+ny*ly+nz*lz;let C=L.color(s,lam,X,Z,r,ny);
   const f=1-Math.exp(-Math.pow(r/L.hazeL,L.hazeP||1));C=mix3(C,mix3(hz,P.skyAt(az,Math.max(1,e)),.35),clamp(f*(L.hazeMax||.93)));
   const mist=L.mist?clamp(L.mist(s,X,Z,r,az)):0;if(mist>0)C=mix3(C,mix3(L.mistCol||hz,hz,.35),mist);
   const from=Math.max(0,Math.ceil(Math.max(top,0)));const to=Math.min(rows-1,Math.floor(yT));
   const join=pc&&yT-top<ppd*.5;for(let y=from;y<=to;y++){const i=(y*w+x)*3;const c=join?mix3(pc,C,clamp((y-top)/(yT-top))):C;buf[i]=c[0];buf[i+1]=c[1];buf[i+2]=c[2]}
   if(to+1<rows&&to+1>=0){const k=yT-Math.floor(yT),i=((to+1)*w+x)*3;if(yT>=0){buf[i]=mix(buf[i],C[0],k);buf[i+1]=mix(buf[i+1],C[1],k);buf[i+2]=mix(buf[i+2],C[2],k)}}
   top=yT;pc=C}else pc=null;r+=dr}}


if(isMainThread&&require.main===module){(async()=>{const stage=process.argv[2];let W=+process.argv[3]||2048,H=Math.round(W*100/360);const out=process.argv[4]||`${__dirname}/${stage}_${W}.png`;const N=14;const t0=Date.now();
 const A=new SharedArrayBuffer(W*H*12),B=new SharedArrayBuffer(W*H*12);const cnt=new SharedArrayBuffer(16);
 const run=phase=>Promise.all(Array.from({length:N},()=>new Promise((r,j)=>{new Worker(__filename,{workerData:{stage,W,H,A,B,cnt,phase}}).on('error',j).on('exit',r)})));
 for(const ph of [0,1,2]){new Int32Array(cnt)[0]=0;await run(ph)}
 let f=new Float32Array(B);const CR=process.env.CROP;if(CR){const [a0,a1,e0,e1]=CR.split(',').map(Number),p=W/360;const w=Math.round((a1-a0)*p),h=Math.round((e1-e0)*p),g=new Float32Array(w*h*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((y+Math.round((e0-EL0)*p))*W+(((x+Math.round(a0*p))%W)+W)%W)*3;for(let k=0;k<3;k++)g[(y*w+x)*3+k]=f[i+k]}f=g;W=w;H=h}const raw=Buffer.alloc((W*3+1)*H);for(let y=0;y<H;y++){const o=y*(W*3+1);for(let x=0;x<W*3;x++){const d=(hash(x,y,3)-.5)*1.2;raw[o+1+x]=clamp(Math.round(f[(H-1-y)*W*3+x]*255+d),0,255)}}
 const crcT=new Int32Array(256).map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n});const crc=b=>{let c=-1;for(const x of b)c=crcT[(c^x)&255]^c>>>8;return(c^-1)>>>0};const ch=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
 const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=2;fs.writeFileSync(out,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',ih),ch('IDAT',zlib.deflateSync(raw,{level:3})),ch('IEND',Buffer.alloc(0))]));console.log(out,((Date.now()-t0)/1000).toFixed(1)+'s')})()}
else if(!isMainThread){const {stage,W,H,A,B,cnt,phase}=workerData;const a=new Float32Array(A),b=new Float32Array(B),C=new Int32Array(cnt);const ppd=W/360;const P=prepare(stage);
 if(phase===0){for(;;){const y=Atomics.add(C,0,1);if(y>=H)break;const el=EL0+(y+.5)/ppd;for(let x=0;x<W;x++){const c=skyPixel(P,(x+.5)/ppd,Math.max(el,P.low??-1),ppd);const i=(y*W+x)*3;a[i]=c[0];a[i+1]=c[1];a[i+2]=c[2]}}}
 else if(phase===1){for(;;){const x=Atomics.add(C,0,1);if(x>=W)break;const az=(x+.5)/ppd;landColumn(P,az,H,ppd,a,x,W);if(P.after)P.after({a,W,H,x,az,ppd,EL0,P,mix3,fbm,ss,clamp})}}
 else{ // painterly smoothing (generalised Kuwahara): flat strokes, crisp edges
  const R=Math.max(1,Math.round((P.brush||.17)*ppd)),K=8;const off=Array.from({length:K},()=>[]);for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const d=Math.hypot(dx,dy);if(d>R+.2)continue;if(d<.5){for(const o of off)o.push([dx,dy]);continue}const s=Math.floor(((Math.atan2(dy,dx)/Math.PI/2+1)%1)*K);off[s].push([dx,dy]);if(R>2&&d<R*.4)off[(s+1)%K].push([dx,dy])}
  for(;;){const y=Atomics.add(C,0,1);if(y>=H)break;for(let x=0;x<W;x++){let s0=0,s1=0,s2=0,sw=0;for(const o of off){let m0=0,m1=0,m2=0,q=0;for(const [dx,dy] of o){const yy=clamp(y+dy,0,H-1);let xx=x+dx;if(xx<0)xx+=W;else if(xx>=W)xx-=W;const i=(yy*W+xx)*3;const r=a[i],g=a[i+1],bb=a[i+2];m0+=r;m1+=g;m2+=bb;q+=r*r+g*g+bb*bb}const n=o.length;m0/=n;m1/=n;m2/=n;const v=Math.max(0,q/n-m0*m0-m1*m1-m2*m2);const w=1/Math.pow(1e-4+v,4);s0+=m0*w;s1+=m1*w;s2+=m2*w;sw+=w}
   const i=(y*W+x)*3;const k=.88;b[i]=mix(a[i],s0/sw,k);b[i+1]=mix(a[i+1],s1/sw,k);b[i+2]=mix(a[i+2],s2/sw,k)}}}
}
