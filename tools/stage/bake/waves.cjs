// Tileable slopes of wind waves (red, green) and the light they gather on the ground below (blue) -> public/assets/surfaces/waves_n.jpg
const sharp=require(process.env.NM+'/sharp');const n=512;let s=7;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};
const W=[];while(W.length<150){const k=Math.pow(rnd(),1.7)*38+2,a=(rnd()+rnd()+rnd()-1.5)*2.3;const x=Math.round(Math.cos(a)*k),y=Math.round(Math.sin(a)*k);const l=Math.hypot(x,y);if(l<2)continue;W.push([x,y,rnd()*6.283,Math.pow(l,-0.62)])}
const sx=new Float32Array(n*n),sy=new Float32Array(n*n);let m=0;for(let j=0;j<n;j++)for(let i=0;i<n;i++){let a=0,b=0;for(const [x,y,p,h] of W){const c=Math.cos((x*i+y*j)/n*6.283185+p);const q=(c+0.35*Math.cos(2*((x*i+y*j)/n*6.283185+p)))*h/Math.hypot(x,y);a+=q*x;b+=q*y}sx[j*n+i]=a;sy[j*n+i]=b;m+=a*a+b*b}
const k=0.33/Math.sqrt(m/n/n);
// Every point of the surface sends its light to where the slope bends it
const ca=new Float32Array(n*n),up=4,D=26;const at=(f,x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;const g=(a,b)=>f[((b%n+n)%n)*n+((a%n+n)%n)];return (g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v};
for(let j=0;j<n*up;j++)for(let i=0;i<n*up;i++){const x=i/up,y=j/up;const X=x-at(sx,x,y)*k*D,Y=y-at(sy,x,y)*k*D;const a=Math.floor(X),b=Math.floor(Y),u=X-a,v=Y-b;for(const [p,q,w] of [[0,0,(1-u)*(1-v)],[1,0,u*(1-v)],[0,1,(1-u)*v],[1,1,u*v]])ca[((b+q)%n+n)%n*n+((a+p)%n+n)%n]+=w/up/up}
const o=Buffer.alloc(n*n*3);for(let i=0;i<n*n;i++){const f=v=>Math.max(0,Math.min(255,Math.round(127.5+127.5*v*k)));o[i*3]=f(sx[i]);o[i*3+1]=f(sy[i]);o[i*3+2]=Math.min(255,Math.round(ca[i]*51))}
sharp(o,{raw:{width:n,height:n,channels:3}}).jpeg({quality:90,chromaSubsampling:'4:4:4'}).toFile(process.env.OUT+'/../surfaces/waves_n.jpg').then(i=>console.log(i.size))
