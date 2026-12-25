module.exports=({hex})=>{
const lib=()=>require('./pano.cjs');let N;const n=()=>N||(N=lib());
const fbm=(...a)=>n().fbm(...a),noise=(...a)=>n().noise(...a),hash=(...a)=>n().hash(...a),ss=(...a)=>n().ss(...a),mix=(...a)=>n().mix(...a),mix3=(...a)=>n().mix3(...a),clamp=(...a)=>n().clamp(...a),wrapD=a=>n().wrapD(a);
const ridged=(x,y,s,o)=>{let a=.5,r=0,t=0,p=1;for(let i=0;i<o;i++){let v=1-Math.abs(noise(x,y,s+i*13)*2-1);v*=v;r+=a*v*p;t+=a;p=clamp(v*1.6);x=x*2.03+7.1;y=y*2.03+3.3;a*=.5}return r/t};
const warp=(X,Z,k,a,s)=>[X+(fbm(X/k,Z/k,s,3)-.5)*a,Z+(fbm(X/k+9,Z/k+4,s+1,3)-.5)*a];
// round treetops: height 0..1 above ground plus an id for colour variation
const canopy=(X,Z,c,s)=>{const cx=Math.floor(X/c),cz=Math.floor(Z/c);let b=0,id=0;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const h=hash(cx+i,cz+j,s);const x=(cx+i+.5+(h-.5)*.7)*c,z=(cz+j+.5+(hash(cx+i,cz+j,s+1)-.5)*.7)*c;const r=c*(.55+.3*hash(cx+i,cz+j,s+2));const d=1-((X-x)**2+(Z-z)**2)/(r*r);if(d>0){const v=Math.sqrt(d)*(.6+.5*h);if(v>b){b=v;id=hash(cx+i,cz+j,s+3)}}}if(b>0&&c<16){const k=c*.3,ax=Math.floor(X/k),az=Math.floor(Z/k);let q=0;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const h=hash(ax+i,az+j,s+9);const x=(ax+i+.5+(h-.5)*.8)*k,z=(az+j+.5+(hash(ax+i,az+j,s+10)-.5)*.8)*k;q=Math.max(q,1-((X-x)**2+(Z-z)**2)/(k*k*.62))}b+=Math.sqrt(Math.max(0,q))*.26-.12}return[b,id]};
const tones=(lam,C)=>{// three flat tones with narrow blends
 const a=ss(-.02,.1,lam-.18),b=ss(-.02,.08,lam-.62);return mix3(mix3(C[0],C[1],a),C[2],b)};
const conifer=(X,Z,c,s)=>{const cx=Math.floor(X/c),cz=Math.floor(Z/c);let b=0,id=0;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const h=hash(cx+i,cz+j,s);const x=(cx+i+.5+(h-.5)*.8)*c,z=(cz+j+.5+(hash(cx+i,cz+j,s+1)-.5)*.8)*c;const d=1-Math.hypot(X-x,Z-z)/(c*.62);if(d>0){const v=d*(.6+.6*h);if(v>b){b=v;id=hash(cx+i,cz+j,s+3)}}}return[b,id]};

const courtyard={cloudLight:[.56,.66,.5],
 sun:{az:142,el:52},keyAz:128,keyEl:46,brush:.15,
 sky:[[0,hex(0xcfeff0)],[3,hex(0xa9e0f3)],[7,hex(0x74c6f3)],[13,hex(0x46a6eb)],[22,hex(0x2a88de)],[40,hex(0x1c6dca)],[90,hex(0x1656ae)]],
 hazeCol:hex(0xb9e2ee),
 cloud:[[.2,hex(0x7fa9dd)],[.4,hex(0x92bbe8)],[.44,hex(0xa9cdf0)],[.57,hex(0xbcdaf4)],[.61,hex(0xd6e7f5)],[.73,hex(0xe2edf5)],[.78,hex(0xf0efe9)],[1,hex(0xf4f1e9)]],
 cumulus:[
  // far bank along the horizon
  ...[[-150,5,34,7],[-112,4,26,6],[-60,5,30,6],[-22,5,34,8],[18,4,30,6],[62,5,36,7],[104,4,28,6],[150,5,36,8]].map(([az,el,w,h],i)=>({az,el:el-1,w,h,seed:900+i,min:.5,towers:[[-.35,.7,.5],[.3,1,.5]],dist:.34,fade:.5})),
  {az:-27,el:4,w:36,h:19,seed:11,min:.5,towers:[[-.12,1,.62],[.42,.55,.45],[-.62,.42,.4]]},
  {az:27,el:5,w:25,h:10,seed:12,min:.45,towers:[[.2,1,.6],[-.45,.55,.5]]},
  {az:78,el:4,w:44,h:23,seed:13,min:.5,towers:[[.1,1,.6],[-.4,.62,.5],[.62,.45,.42]]},
  {az:128,el:6,w:22,h:9,seed:14,min:.45,towers:[[0,1,.6],[.5,.5,.4]]},
  {az:174,el:4,w:42,h:21,seed:15,min:.5,towers:[[-.2,1,.6],[.36,.66,.5],[-.66,.4,.4]]},
  {az:-128,el:5,w:26,h:11,seed:16,min:.45,towers:[[.1,1,.6],[-.5,.6,.45]]},
  {az:-84,el:4,w:40,h:20,seed:17,min:.5,towers:[[.22,1,.58],[-.34,.6,.5],[.7,.36,.36]]},
  // small ones floating higher
  ...[[2,21,13,4],[52,30,16,5],[-58,33,15,5],[112,29,13,4],[-150,29,17,5],[150,37,15,5],[-105,41,14,4],[10,44,18,5]].map(([az,el,w,h],i)=>({az,el,w,h,seed:40+i,min:.35,towers:[[-.2,1,.6],[.4,.6,.5]],fade:.12,float:1,hazeAmt:.5,dist:.06}))],
 streaks:[{el:27,h:8,fx:.055,fy:.5,seed:300,wob:9,cut:.55,soft:.22,a:.5,lit:.3,col:hex(0xeaf5f8),shade:hex(0xb8daf3)},{el:50,h:14,fx:.03,fy:.3,seed:310,wob:16,cut:.5,soft:.3,a:.45,lit:.5,col:hex(0xdff0f8),shade:hex(0x9fcdf0)}],
 land:{near:110,far:16000,step:.0028,hazeL:5200,hazeP:.95,hazeMax:.8,eps:.8,
  height(X,Z,r0,az){const R=Math.hypot(X,Z);let h=-1+ss(120,900,R)*fbm(X/330,Z/330,21,4)*46*ss(.3,.62,fbm(X/800,Z/800,24,2));let k='grass',id=0;
   if(R>1300){const [a,b]=warp(X,Z,1500,900,31);const m=ridged(a/2700,b/2700,33,7)*ss(1300,4200,R);h+=m*640*(0.5+.9*fbm(X/5200,Z/5200,35,2))}
   // one great snow-capped cone to the right of the gate
   if(R>5000){const dx=X-4700,dz=Z+11300,d=Math.hypot(dx,dz);const a=Math.atan2(dz,dx);const gul=(noise(a*7+40,d/2600,61)-.5)*230*ss(300,2500,d)+(noise(a*19+40,d/1400,62)-.5)*110*ss(400,2000,d);const cone=2350*Math.exp(-Math.max(0,d-260)/2350)-d*.06;if(cone+gul>h){h=cone+gul;k='fuji'}}
   if(k!=='fuji'&&R<3600){const f=ss(.44,.5,fbm(X/170,Z/170,41,3)+.12)*ss(230,300,R);if(f>0){const [c,i]=canopy(X,Z,R<900?13:22,51);if(c>0){h+=c*f*(R<900?10:15);k=c*f>.12?'tree':k;id=i}}}
   else if(k!=='fuji')k='mount';
   return{h,k,id}},
  color(s,l,X,Z,r,ny){l+=(fbm(X/(r*.02),Z/(r*.02),71,3)-.5)*.3;
   if(s.k==='tree'){if(s.id>.8&&r<1200)return tones(l,[hex(0xc9799f),hex(0xeaa3bd),hex(0xf9c9d6)]);const v=s.id*.25;return tones(l,[mix3(hex(0x2a7468),hex(0x357f5a),v*3),mix3(hex(0x3f9a68),hex(0x5cab5a),v*3),mix3(hex(0x7cc56c),hex(0xa3d26a),v*3)])}
   if(s.k==='grass')return tones(l+.12,[hex(0x4f9f66),hex(0x7cc266),hex(0xa4d670)]);
   if(s.k==='fuji'){const snow=s.h>1230+(noise(Math.atan2(Z+11300,X-4700)*11+40,3,63)-.5)*900;return snow?tones(l,[hex(0x9db9e6),hex(0xd5e4f5),hex(0xf4f4f0)]):tones(l,[hex(0x4b77b4),hex(0x5f8fc6),hex(0x7aa8d4)])}
   const g=ss(500,1200,s.h);return tones(l,[mix3(hex(0x2f6f8a),hex(0x4f78ae),g),mix3(hex(0x4a9a8c),hex(0x7199c4),g),mix3(hex(0x76bd94),hex(0xa3c0d8),g)])},
  mist(s,X,Z,r){return(1-ss(0,1,(s.h+20)/(r*.05)))*ss(1200,4000,r)*.62}}};

const dusk={
 sun:{az:-23,el:8.2},keyAz:-62,keyEl:26,hazeR:46,brush:.17,
 sky:[[0,hex(0xffc06e)],[2.5,hex(0xffa264)],[6,hex(0xf97a66)],[10.5,hex(0xdd5a78)],[17,hex(0xa94788)],[28,hex(0x713b8c)],[52,hex(0x46357f)],[90,hex(0x272560)]],
 glows:[{az:-23,el:4,r:38,sx:.8,sy:2.0,p:1.35,a:.88,col:hex(0xff9f4c)},{az:-23,el:7,r:12,p:1.3,a:.88,col:hex(0xffd070)},{az:157,el:2,r:80,sy:2.6,p:2,a:.55,col:hex(0x9a5a9c)}],
 disc:{r:5.6,core:hex(0xfffae0),edge:hex(0xffe795)},
 hazeCol:hex(0xc9688a),hazeSun:hex(0xffb466),hazeR:52,rim:hex(0xffe19a),
 cloud:[[.12,hex(0x5a3b82)],[.27,hex(0x6f4289)],[.31,hex(0x8d4b8c)],[.43,hex(0xb0558a)],[.47,hex(0xd96b80)],[.58,hex(0xee8274)],[.62,hex(0xffa871)],[.76,hex(0xffbe7e)],[.82,hex(0xffd79a)],[1,hex(0xffe3ae)]],
 cumulus:[
  ...[[-165,4,34,7],[-120,4,30,6],[-78,3,30,6],[34,3,34,6],[76,4,34,7],[122,4,36,7],[162,3,30,6]].map(([az,el,w,h],i)=>({az,el:el-1,w,h,seed:930+i,min:.5,towers:[[-.35,.7,.5],[.3,1,.5]],dist:.4,fade:.6})),
  {az:19,el:4,w:34,h:15,seed:111,min:.45,towers:[[.3,1,.62],[-.25,.52,.5]],lightEl:16},
  {az:-60,el:3,w:36,h:18,seed:112,min:.45,towers:[[-.3,1,.6],[.3,.5,.5]],lightEl:16},
  {az:68,el:4,w:40,h:21,seed:113,min:.5,towers:[[.05,1,.6],[-.5,.55,.5],[.6,.45,.4]],lightEl:16},
  {az:120,el:4,w:32,h:14,seed:114,min:.45,towers:[[0,1,.6],[.5,.5,.4]],lightEl:16},
  {az:168,el:4,w:42,h:22,seed:115,min:.5,towers:[[-.2,1,.6],[.36,.66,.5]],lightEl:16},
  {az:-116,el:4,w:36,h:18,seed:116,min:.5,towers:[[.1,1,.6],[-.5,.6,.45]],lightEl:16},
  ...[[-2,20,18,3.2],[-44,25,18,4],[40,28,16,4],[100,31,17,4],[-90,32,17,4],[-150,30,18,5],[150,34,15,4]].map(([az,el,w,h],i)=>({az,el,w,h,seed:140+i,min:.35,towers:[[-.2,1,.6],[.4,.6,.5]],fade:.12,float:1,hazeAmt:.4,dist:.05,lightEl:10}))],
 streaks:[{el:12.5,h:5,fx:.045,fy:.85,seed:320,wob:3.5,cut:.47,soft:.1,a:.9,lit:.35,col:hex(0xf58a72),shade:hex(0x9a4a86),glow:hex(0xffe39a),glowR:15},{el:25,h:9,fx:.05,fy:.5,seed:330,wob:8,cut:.5,soft:.16,a:.8,lit:.5,col:hex(0xf0798a),shade:hex(0x8b4590),glow:hex(0xffb676),glowR:26},{el:48,h:15,fx:.03,fy:.32,seed:340,wob:14,cut:.5,soft:.25,a:.5,lit:.6,col:hex(0xb65a97),shade:hex(0x5d3c86)}],
 land:{near:240,far:15000,step:.0028,hazeL:5200,hazeMax:.86,eps:.9,
  height(X,Z,r0,az){const R=Math.hypot(X,Z);if(az===undefined||r0===0)az=Math.atan2(X,-Z)*180/Math.PI;
   // open sea under the sun, hills closing in on both sides
   const gap=Math.abs(wrapD(az+20));const near=ss(30,75,gap),mid=ss(17,48,gap);
   let h=-14,k='sea',id=0;const land=near*ss(230,600,R)*fbm(X/300,Z/300,221,4)*120*ss(.34,.62,fbm(X/700,Z/700,224,2))-12*(1-near);h=Math.max(h,-3+land*1.0);
   if(R>1500){const [a,b]=warp(X,Z,1500,900,231);h+=ridged(a/2900,b/2900,233,7)*ss(1500,5000,R)*mid*1250*(.5+.95*fbm(X/5200,Z/5200,235,2))}
   if(R>5500){const m=ridged(X/2600+4,Z/2600,239,6)*520*ss(5500,9000,R)*(1-mid)*ss(2,17,gap);h=Math.max(h,m-120)}
   if(h>0){k='mount';if(R<3000){const [c,i]=canopy(X,Z,R<700?9:R<1500?14:22,251);if(c>0){h+=c*(R<700?7:R<1500?10:15);k='tree';id=i}}}
   return{h:Math.max(h,-1),k:h>-1?k:'sea',id}},
  color(s,l,X,Z,r){l+=(fbm(X/(r*.02),Z/(r*.02),271,3)-.5)*.3;if(s.k==='sea')return hex(0xe88a6a);
   if(s.k==='tree'){const v=s.id;return tones(l,v>.7?[hex(0x74355c),hex(0x95435a),hex(0xc4625a)]:v>.45?[hex(0x7a3f60),hex(0xa0525c),hex(0xcf7a5c)]:[hex(0x633860),hex(0x7f4264),hex(0xab5560)])}
   const g=ss(300,1100,s.h);return tones(l,[mix3(hex(0x4d2f66),hex(0x603c7c),g),mix3(hex(0x7a3f72),hex(0x8c4f8a),g),mix3(hex(0xc0626c),hex(0xe88c7c),g)])},
  mist(s,X,Z,r){return Math.max((1-ss(0,1,(s.h+20)/(r*.055)))*ss(700,3200,r)*.8,(1-ss(.0,.035,s.h/r))*.5)}},
 // the lake mirrors the sky; drawn once the upper half is finished
 after({a,W,H,x,az,ppd,EL0,P,mix3,fbm,ss,clamp}){const y0=Math.round(-EL0*ppd);for(let y=y0-1;y>=0;y--){const d=(y0-y)/ppd;const k=Math.pow(d/10,.8);const sx=(fbm(az*.2,d*26/(1+d),611,3,72)-.5)*(9+d*2);const jy=(fbm(az*.45,d*20/(1+d*.6),615,4,162)-.5)*(1.2+d*2.2);let X=Math.round(x+sx*ppd*.35);X=((X%W)+W)%W;const Y=clamp(Math.round(y0+(d*1.0+Math.max(0,jy)*1.0)*ppd),y0+1,H-1);const i=(Y*W+X)*3;let c=[a[i],a[i+1],a[i+2]];c=mix3(c,[.36,.17,.42],.12+k*.26);
   const j=(y*W+x)*3;a[j]=c[0];a[j+1]=c[1];a[j+2]=c[2]}}};

const dawn={
 sun:{az:25,el:9.6},keyAz:52,keyEl:38,hazeR:60,brush:.17,
 sky:[[0,hex(0x9cc9d6)],[2.5,hex(0x74aac8)],[5.5,hex(0x4d7db3)],[9.5,hex(0x3c5a9f)],[15,hex(0x35438c)],[26,hex(0x2c3179)],[45,hex(0x232562)],[90,hex(0x191b4a)]],
 glows:[{az:25,el:7,r:26,p:1.4,a:.55,col:hex(0x86c4dc)},{az:25,el:9.6,r:8,p:1.7,a:.55,col:hex(0xbfe8ec)},{az:-95,el:1,r:75,sy:4.2,p:1.6,a:.7,col:hex(0xc98fc4)}],
 disc:{r:4.3,core:hex(0xfbf8e6),edge:hex(0xf3f1dc),moon:1,mare:hex(0xcfdcdc)},
 stars:{a:hex(0xf4f7ff),b:hex(0xffe9c8),from:3,to:9,band:0},
 hazeCol:hex(0x86abca),hazeSun:hex(0xa5cfdc),rim:hex(0xe6fbf0),
 cloud:[[.12,hex(0x39448c)],[.29,hex(0x45559c)],[.33,hex(0x5168ab)],[.46,hex(0x5f7bb8)],[.5,hex(0x7797c8)],[.62,hex(0x89abd2)],[.67,hex(0xa2c6dd)],[.84,hex(0xb4d5e2)],[1,hex(0xc4e2e6)]],
 cumulus:[
  ...[[-165,3,34,7],[-120,4,30,6],[-70,3,34,6],[-20,3,30,5],[52,3,34,6],[92,4,30,6],[130,4,36,7],[172,3,30,6]].map(([az,el,w,h],i)=>({az,el:el-1,w,h,seed:960+i,min:.5,towers:[[-.35,.7,.5],[.3,1,.5]],dist:.45,fade:.6})),
  {az:-32,el:4,w:34,h:15,seed:211,min:.45,towers:[[-.2,1,.6],[.42,.5,.45]],lightEl:26},
  {az:60,el:4,w:34,h:16,seed:212,min:.45,towers:[[.25,1,.6],[-.35,.5,.5]],lightEl:26},
  {az:112,el:4,w:36,h:18,seed:213,min:.5,towers:[[.05,1,.6],[-.5,.55,.5]],lightEl:26},
  {az:172,el:4,w:42,h:20,seed:214,min:.5,towers:[[-.2,1,.6],[.36,.66,.5]],lightEl:26},
  {az:-92,el:4,w:36,h:15,seed:215,min:.5,towers:[[.1,1,.6],[-.5,.6,.45]],lightEl:26},
  {az:-142,el:4,w:34,h:18,seed:216,min:.5,towers:[[.1,1,.6],[.6,.5,.45]],lightEl:26}],
 streaks:[{el:11,h:5,fx:.04,fy:.8,seed:420,wob:4,cut:.5,soft:.12,a:.75,lit:.4,col:hex(0x86b2d4),shade:hex(0x4967a8),glow:hex(0xd5eef0),glowR:11},{el:27,h:10,fx:.045,fy:.45,seed:430,wob:9,cut:.52,soft:.2,a:.55,lit:.5,col:hex(0x6a83c2),shade:hex(0x424f98)}],
 land:{near:150,far:14000,step:.0026,hazeL:4300,hazeMax:.84,eps:.9,mistCol:hex(0xa6c8dc),
  // stone pillars and steep pine ridges standing in a sea of mist
  height(X,Z){const R=Math.hypot(X,Z);let h=-20,k='rock',id=0;const [a,b]=warp(X,Z,420,190,331);
   const cell=430;const cx=Math.floor(a/cell),cz=Math.floor(b/cell);if(R<4200)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const q=hash(cx+i,cz+j,341);if(q<.45)continue;const x=(cx+i+.2+.6*hash(cx+i,cz+j,342))*cell,z=(cz+j+.2+.6*hash(cx+i,cz+j,343))*cell;const w=70+110*hash(cx+i,cz+j,344),H=(60+150*hash(cx+i,cz+j,345))*ss(230,900,R);const d=Math.hypot(a-x,b-z)/w;const v=H*(1-ss(.35,1.25,d))*(.85+.3*fbm(X/50,Z/50,346,3))-20;if(v>h)h=v}
   if(R>2200){const [p,q]=warp(X,Z,1500,900,351);h=Math.max(h,ridged(p/2300,q/2300,353,7)*ss(2200,5200,R)*880*(.35+1.1*fbm(X/4800,Z/4800,355,2))-60)}
   if(R<3800&&h>-10){const m=ss(.42,.5,fbm(X/90,Z/90,361,3)+.06);if(m>0){const [c,i]=conifer(X,Z,R<1100?11:18,365);if(c>0){h+=c*m*(R<1100?15:22);k='tree';id=i}}}
   return{h,k,id}},
  color(s,l,X,Z,r){l+=(fbm(X/(r*.02),Z/(r*.02),371,3)-.5)*.3;
   if(s.k==='tree')return tones(l,[hex(0x1f3c66),hex(0x2a5877),hex(0x4f8a93)]);
   l+=(noise(X/11,Z/11,373)-.5)*.8+(noise(X/4,Z/4,374)-.5)*.4;return tones(l,[hex(0x334a86),hex(0x46659c),hex(0x7ba3c0)])},
  mist(s,X,Z,r,az){const lay=(fbm(az*.16+r*.002,r*.0016,381,4,0)-.5);return 1-ss(-.02,.052+.03*lay,(s.h-6+lay*r*.03)/r)}},
 after({a,W,H,x,az,ppd,EL0,P,mix3,fbm,ss,clamp}){// sea of mist below the horizon
  const y0=Math.round(-EL0*ppd);const top=Math.round(1.15*ppd);for(let y=y0+top;y>=0;y--){const el=(y-y0)/ppd;const d=Math.max(.05,1.6-el);const px=360*.1;const v=fbm(az*.1,Math.log(d)*3.2,701,5,36);const v2=fbm(az*.1,Math.log(d*1.09)*3.2,701,5,36);let c=mix3([.44,.60,.76],[.60,.76,.85],ss(-.06,.06,v-v2+.012));c=mix3(c,[.36,.48,.70],ss(.52,.7,v)*.55);c=mix3(c,P.haze(az),.42*ss(-3,1,el)+.12);const al=ss(1.15,-.1,el+(v-.5)*1.5);const j=(y*W+x)*3;a[j]=a[j]+(c[0]-a[j])*al;a[j+1]=a[j+1]+(c[1]-a[j+1])*al;a[j+2]=a[j+2]+(c[2]-a[j+2])*al}}};
// ---------------------------------------------------------------- terrace above a sea of clouds
const dayCloud=[[.16,hex(0x8d9fdd)],[.33,hex(0x9fb2e8)],[.38,hex(0xb9c6f1)],[.5,hex(0xcad4f5)],[.55,hex(0xe6e0ee)],[.66,hex(0xf0e6e2)],[.71,hex(0xf8eed8)],[1,hex(0xfbf3df)]];
const rows=[];{let sd=1200;const R=[[1.1,2.4,15,3.4,.42],[-.6,1,19,4.6,.3],[-2.6,1,26,6.4,.18],[-5.4,1,36,8.4,.08],[-9.2,1,50,10.5,0]];
 R.forEach(([el,,w,h,dist],k)=>{const n=Math.round(360/(w*.62));for(let i=0;i<n;i++){const j=(hash(i,k,1201)-.5),q=hash(i,k,1202);rows.push({az:(i+.5+j*.5)*360/n-180,el:el-h*.32+(hash(i,k,1203)-.5)*h*.28,w:w*(.8+q*.5),h:h*(.62+hash(i,k,1204)*.62),seed:sd++,min:w>30?.62:.45,towers:[[-.3+j*.4,.85,.6],[.34,.6+q*.4,.5],[-.72,.4,.4]],dist,tone:.13,fade:.95,hazeAmt:.95,sink:mix3(hex(0x8fa2e2),hex(0xd8d6ee),Math.min(1,dist*2.2)),lightEl:46})}})}
const sky={low:-10,
 sun:{az:118,el:46},keyAz:118,keyEl:46,brush:.16,cloudLight:[.5,.74,.42],
 sky:[[-10,hex(0xb4bfee)],[-3,hex(0xccd3f2)],[0,hex(0xfbeccb)],[2.2,hex(0xe8f1e4)],[5,hex(0xb6e4ee)],[9,hex(0x80cbf1)],[15,hex(0x52a9ea)],[25,hex(0x3587de)],[42,hex(0x2a6bca)],[64,hex(0x2558b2)],[90,hex(0x234b9c)]],
 glows:[{az:118,el:1,r:60,sy:4.6,p:1.5,a:.45,col:hex(0xffe9bd)}],
 hazeCol:hex(0xe9e4ea),hazeSun:hex(0xffeccb),hazeR:60,rim:hex(0xfff6dc),
 cloud:dayCloud,
 cumulus:[
  {az:-38,el:-1,w:34,h:19,seed:1111,tone:.1,min:.5,towers:[[-.2,1,.55],[.4,.6,.5],[-.7,.4,.4]],dist:.12,fade:.4},
  {az:42,el:-1,w:42,h:25,seed:1112,tone:.1,min:.5,towers:[[.16,1,.55],[-.38,.55,.5],[.66,.42,.4]],dist:.12,fade:.4},
  {az:104,el:-1,w:32,h:15,seed:1113,tone:.1,min:.5,towers:[[0,1,.6],[.5,.5,.4]],dist:.14,fade:.4},
  {az:158,el:-1,w:44,h:23,seed:1114,tone:.1,min:.5,towers:[[-.2,1,.56],[.36,.6,.5],[-.66,.4,.4]],dist:.12,fade:.4},
  {az:-146,el:-1,w:30,h:14,seed:1115,tone:.1,min:.5,towers:[[.1,1,.6],[-.5,.6,.45]],dist:.14,fade:.4},
  {az:-94,el:-1,w:42,h:24,seed:1116,tone:.1,min:.5,towers:[[.2,1,.55],[-.34,.6,.5],[.7,.36,.36]],dist:.12,fade:.4},
  ...rows,
  ...[[8,25,15,3.6],[70,33,17,4.4],[-66,30,15,4],[130,31,14,4],[-128,34,18,5],[-10,41,16,4.6]].map(([az,el,w,h],i)=>({az,el,w,h,seed:1160+i,min:.35,towers:[[-.2,1,.6],[.4,.6,.5]],fade:.12,float:1,hazeAmt:.4,dist:.08}))],
 streaks:[{el:17,h:6,fx:.04,fy:.7,seed:1300,wob:6,cut:.52,soft:.18,a:.6,lit:.35,col:hex(0xfbf0dc),shade:hex(0xb7cdf0),glow:hex(0xfff0cc),glowR:40},{el:40,h:15,fx:.03,fy:.28,seed:1310,wob:16,cut:.5,soft:.28,a:.5,lit:.5,col:hex(0xd5e7f8),shade:hex(0x7fb0ea)}],
 // a pale crescent high over the temple, seen by day
 overlay(C,az,el){const dx=wrapD(az+17)*Math.cos(el*Math.PI/180),dy=el-29,r=4.6,d=Math.hypot(dx,dy);if(d>r+.2)return C;const cut=Math.hypot(dx-1.9,dy-1.5);const k=clamp((r-d)*18)*clamp((cut-r*.86)*14);const m=fbm(dx*.5+9,dy*.5+3,1391,4);return mix3(C,mix3(hex(0xf4f6ee),hex(0xc3dbf2),ss(.46,.62,m)*.7),k*.78)}};

// ---------------------------------------------------------------- open tropical sea after a shower
const bow=[[0,hex(0x7b62c8)],[.2,hex(0x4f8fe0)],[.4,hex(0x58cfa4)],[.6,hex(0xf2e678)],[.8,hex(0xf5a45c)],[1,hex(0xe8697a)]];
const storm=[[.2,hex(0x4d7f9f)],[.38,hex(0x5b90ac)],[.43,hex(0x70a5bb)],[.56,hex(0x82b5c5)],[.61,hex(0xa3cdd3)],[.74,hex(0xb9dcdc)],[.8,hex(0xdcece4)],[1,hex(0xecf3e8)]];
const ocean={low:-1,
 sun:{az:-145,el:42},keyAz:-140,keyEl:44,brush:.15,cloudLight:[-.5,.72,.48],
 sky:[[0,hex(0xeef7e2)],[2.5,hex(0xcff2e4)],[6,hex(0x9ce8e4)],[12,hex(0x63d2e0)],[21,hex(0x38b4d8)],[36,hex(0x2494c8)],[60,hex(0x1f7cb4)],[90,hex(0x1c6ea6)]],
 glows:[{az:35,el:0,r:44,sy:1.5,p:2.2,a:.5,col:hex(0x86bccb)}],
 hazeCol:hex(0xcdeee4),
 cloud:[[.2,hex(0x86bfd2)],[.38,hex(0x98cede)],[.42,hex(0xb2dfe6)],[.55,hex(0xc6e9ea)],[.6,hex(0xe0f3ec)],[.73,hex(0xeff6ea)],[1,hex(0xf6f7ec)]],
 cumulus:[
  ...[[-168,3,34,5],[-128,3,28,5],[-86,3,32,6],[-46,3,30,5],[118,3,32,6],[156,3,30,5]].map(([az,el,w,h],i)=>({az,el:el-1.5,w,h,seed:1400+i,min:.45,towers:[[-.35,.7,.5],[.3,1,.5]],dist:.32,fade:.5})),
  // the shower that has just passed, with rain still under it
  {az:62,el:3,w:58,h:25,seed:1412,min:.55,towers:[[.05,1,.5],[-.42,.66,.5],[.5,.72,.42]],ramp:storm,fade:.5,hazeAmt:.5,dist:.1},
  {az:14,el:3.5,w:44,h:13,seed:1413,min:.5,towers:[[.3,1,.55],[-.4,.62,.5]],ramp:storm,fade:.45,hazeAmt:.5,dist:.16},
  {az:98,el:2.5,w:36,h:12,seed:1414,min:.5,towers:[[-.2,1,.6],[.5,.5,.4]],dist:.12,fade:.45,
   veil:(C,az,el)=>{if(el>9||el<-1)return C;const dx=wrapD(az-58);const k=(1-ss(18,34,Math.abs(dx+el*.7)))*(1-ss(5,9,el))*(.42+.4*(fbm((az+el*.55)*1.1,el*.05,1433,4)-.35));return mix3(C,hex(0x7fb2c2),clamp(k)*.8)}},
  {az:-62,el:2.5,w:36,h:16,seed:1415,min:.5,towers:[[-.1,1,.58],[.46,.5,.44]]},
  {az:-112,el:3,w:30,h:11,seed:1416,min:.45,towers:[[.1,1,.6],[-.5,.6,.45]]},
  {az:178,el:2.5,w:42,h:19,seed:1417,min:.5,towers:[[-.2,1,.6],[.36,.66,.5],[-.66,.4,.4]]},
  {az:134,el:3,w:24,h:8,seed:1418,min:.45,towers:[[0,1,.6],[.5,.5,.4]]},
  ...[[-28,23,15,3.4],[-78,29,16,4],[-150,28,17,4.6],[150,33,15,4],[108,30,15,4]].map(([az,el,w,h],i)=>({az,el,w,h,seed:1440+i,min:.35,towers:[[-.2,1,.6],[.4,.6,.5]],fade:.12,float:1,hazeAmt:.5,dist:.06}))],
 streaks:[{el:34,h:13,fx:.04,fy:.34,seed:1500,wob:14,cut:.5,soft:.24,a:.62,lit:.5,col:hex(0xe4f7f2),shade:hex(0x7fd0e2)},{el:17,h:6,fx:.05,fy:.6,seed:1510,wob:6,cut:.55,soft:.18,a:.5,lit:.3,col:hex(0xecf8ee),shade:hex(0x9fe0e4)}],
 overlay(C,az,el){if(el<-.5)return C;const d=Math.hypot(wrapD(az-35)*Math.cos(el*Math.PI/180*.6),el+13);
  const band=(r,w,flip,a)=>{const u=(d-r)/w+.5;if(u<-.3||u>1.3)return;const k=ss(-.25,.12,u)*(1-ss(.88,1.25,u))*a;const c=lib().ramp(bow,flip?1-u:u);C=mix3(C,c,k)};
  if(d<39.5)C=mix3(C,hex(0xe6f5ec),.10*ss(24,39.5,d));band(41,3.5,0,.56*(.5+.5*ss(-1,9,el))*(1-.35*ss(14,29,el)));band(50,3.6,1,.15*(1-.6*ss(14,40,el)));return C},
 land:{near:500,far:15000,step:.003,hazeL:6200,hazeMax:.84,eps:.9,
  height(X,Z,r0,az){let h=-20,k='sea',id=0;const R=Math.hypot(X,Z);
   for(const [a,r,w,H,s] of [[-24,3300,900,330,1],[-31,4300,1500,620,2],[-98,5200,1900,520,4],[-137,3000,800,300,5],[-166,6200,2000,900,6],[128,4600,1500,430,8],[5,7200,1700,560,10],[24,5600,900,260,11]]){const x=Math.sin(a*Math.PI/180)*r,z=-Math.cos(a*Math.PI/180)*r;const [p,q]=warp(X,Z,900,520,1600+s*7);const d=Math.hypot(p-x,q-z)/w;if(d<1.4){const v=H*(Math.pow(Math.max(0,1-d/1.15),1.15)*1.25)*(.55+.9*ridged(X/(w*.9),Z/(w*.9),1650+s,5))-26*ss(.8,1.2,d);if(v>h)h=v}}
   if(h>2){k='mount';const f=ss(.36,.46,fbm(X/260,Z/260,1691,3)+.1);if(R<5000&&f>0){const [c,i]=canopy(X,Z,R<3200?20:34,1695);if(c>0){h+=c*f*13;k='tree';id=i}}if(h<9+8*fbm(X/90,Z/90,1697,2))k='beach'}
   return{h:Math.max(h,-1),k:h>0?k:'sea',id}},
  color(s,l,X,Z,r){l+=(fbm(X/(r*.02),Z/(r*.02),1671,3)-.5)*.3;if(s.k==='sea')return hex(0x3fa9c4);if(s.k==='beach')return tones(l,[hex(0xc9b78f),hex(0xe6d6ab),hex(0xf3e8c4)]);
   if(s.k==='tree'){const v=s.id*.3;return tones(l,[mix3(hex(0x1c7470),hex(0x2a8462),v*3),mix3(hex(0x2f9f72),hex(0x55b062),v*3),mix3(hex(0x79c974),hex(0xa8d873),v*3)])}
   return tones(l,[hex(0x3a7d8c),hex(0x5aa39a),hex(0x9ccba4)])},
  mist(s,X,Z,r){return(1-ss(0,.03,s.h/r))*.42}},
 after({a,W,H,x,az,ppd,EL0,P,mix3,fbm,ss,clamp}){const y0=Math.round(-EL0*ppd);for(let y=y0-1;y>=0;y--){const d=(y0-y)/ppd;const j=(y*W+x)*3;
   let c=lib().ramp([[0,hex(0x3a9fc4)],[.4,hex(0x2795c0)],[1.3,hex(0x24a6c2)],[3,hex(0x2dbac2)],[10,hex(0x46d0c2)]],d);
   const u=Math.log(d+.12)*9;const n=fbm(az*.5,u,1711,4,180),n2=fbm(az*1.5,u*2.4,1713,4,540);
   c=mix3(c,mix3(c,hex(0x1f7fae),.5),ss(.5,.56,n));c=mix3(c,hex(0x7fdcd6),ss(.64,.69,n2+(n-.5)*.4)*.45);c=mix3(c,hex(0xe9fbf0),ss(.78,.82,n2+(n-.5)*.5)*.75);
   c=mix3(c,hex(0xbfeee4),(1-ss(0,.35,d))*.5);a[j]=c[0];a[j+1]=c[1];a[j+2]=c[2]}}};

// ---------------------------------------------------------------- single clouds for the drifting cards: colour, then coverage
const cells=[[12,2,17,12,[[0,1,.6],[.5,.55,.45],[-.55,.5,.45]]],[34,2,18,9,[[-.3,1,.55],[.4,.7,.5]]],[56,2,18,13,[[.15,1,.5],[-.5,.5,.5]]],[78,2,18,8,[[0,1,.7],[-.6,.6,.4],[.62,.5,.4]]],
 [12,24.5,18,8,[[.3,1,.6],[-.4,.7,.5]]],[34,24.5,17,13,[[-.1,1,.5],[.5,.6,.45]]],[56,24.5,18,10,[[-.35,.9,.5],[.35,1,.5]]],[78,24.5,18,11,[[0,1,.55],[-.55,.62,.45],[.6,.42,.4]]]];
const puff=(cov)=>({low:-10,sun:{az:62,el:46},keyAz:62,keyEl:46,brush:cov?.05:.16,cloudLight:[.5,.74,.42],sky:[[0,cov?[0,0,0]:hex(0xc3ccf2)]],hazeCol:hex(0xc3ccf2),
 cloud:cov?[[0,[1,1,1]],[1,[1,1,1]]]:dayCloud,cumulus:cells.map(([az,el,w,h,towers],i)=>({az,el,w:w*.86,h,seed:1900+i,min:.32,towers,fade:cov?.0001:.5,hazeAmt:cov?0:.7}))});
const puffs=puff(false),puffsa=puff(true);
return{courtyard,dusk,dawn,sky,ocean,puffs,puffsa}};
