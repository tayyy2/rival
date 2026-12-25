# Extra fabrics for the eastern fighters: engraved metal, wave-pattern silk, quilted cloth, hammered dark steel; plus the hair strand sheet and skin.
import bpy,numpy as np
S='@TOOLS@'; OUT=S+'/east/tex_out'
def save(n,a,q=86,out=OUT):
    h,w=a.shape[:2]; alpha=a.ndim==3 and a.shape[2]==4; im=bpy.data.images.new(n,w,h,alpha=alpha); im.colorspace_settings.name='Non-Color'; im.alpha_mode='CHANNEL_PACKED'; b=np.ones((h,w,4),np.float32); b[...,:(4 if alpha else 3)]=np.clip(a if a.ndim==3 else a[...,None],0,1); im.pixels.foreach_set(b[::-1].ravel() if alpha else b.ravel()); im.file_format='PNG' if alpha else 'JPEG'; im.filepath_raw=f'{out}/{n}.'+('png' if alpha else 'jpg'); im.save(**({} if alpha else {'quality':q}))
def nor(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; n=np.stack([-dx,-dy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5
N=512; y,x=np.mgrid[0:N,0:N]/N; rs=np.random.RandomState(5)
def noise(k,n=N):
    f=np.fft.rfft2(rs.rand(n,n)); fy=np.fft.fftfreq(n)[:,None]*n; fx=np.fft.rfftfreq(n)[None]*n; f*=np.exp(-((fx**2+fy**2)/k**2)); a=np.fft.irfft2(f,(n,n)); return (a-a.mean())/a.std()
def blur(a,r):
    f=np.fft.rfft2(a); fy=np.fft.fftfreq(N)[:,None]; fx=np.fft.rfftfreq(N)[None]; return np.fft.irfft2(f*np.exp(-2*(np.pi*r)**2*(fx**2+fy**2)),(N,N))
# engraved scrollwork
H=np.zeros((N,N)); Y,X=np.mgrid[-14:15,-14:15]; K=np.sqrt(X*X+Y*Y)
def dab(px,py,r):
    i=np.round(px).astype(int);j=np.round(py).astype(int)
    for a,b,rr in zip(i,j,r): u=(Y+b)%N; v=(X+a)%N; H[u,v]=np.maximum(H[u,v],np.clip(1-(K/rr)**2,0,1)**.5)
n=4
for r in range(n):
    for c in range(n):
        cx=(c+.5*(r%2))*N/n+rs.randn()*3; cy=r*N/n+N/n/2+rs.randn()*3; sg=1 if (r+c)%2 else -1; a0=rs.rand()*6.28
        for arm in range(2):
            t=np.linspace(0,1,150); R=4+56*t**.8; a=a0+arm*np.pi+sg*(1-t)*7.5; dab(cx+R*np.cos(a),cy+R*np.sin(a),2.2+4.2*np.sin(np.pi*np.clip(t*1.05,0,1))**.7)
            for q in (.55,.78,.95): # leaves
                Rq=4+56*q**.8; aq=a0+arm*np.pi+sg*(1-q)*7.5; tt=np.linspace(0,1,30); bx=cx+Rq*np.cos(aq)+np.cos(aq+sg*1.1*tt)*tt*22; by=cy+Rq*np.sin(aq)+np.sin(aq+sg*1.1*tt)*tt*22; dab(bx,by,5.5*np.sin(np.pi*np.clip(tt*.9+.1,0,1))+1.2)
for k in range(60): # small curls in the gaps
    cx,cy=rs.rand(2)*N; i,jj=int(cx),int(cy); win=H[np.ix_((np.arange(jj-20,jj+21))%N,(np.arange(i-20,i+21))%N)]
    if win.mean()>.17: continue
    t=np.linspace(0,1,80); sg=1 if rs.rand()<.5 else -1; a=rs.rand()*6.28+sg*(1-t)*6; R=2+20*t; dab(cx+R*np.cos(a),cy+R*np.sin(a),1.5+3*np.sin(np.pi*t)**.7)
Hs=blur(H,1.0); pit=noise(90)*.02; save('filigree_nor',nor(Hs+pit,5)); g=np.clip(Hs*1.5,0,1); wear=noise(16)*.05
save('filigree_diff',np.clip(.52+.40*g+wear+noise(120)*.02,0,1)); save('filigree_arm',np.stack([np.clip(.45+.55*g,0,1),np.clip(.60-.26*g+noise(20)*.05,0,1),np.ones((N,N))],-1))
# seigaiha waves on silk
m=6; yd=1-y; dd=np.full((N,N),9.)
for j in range(-3,4*m+4): # lower rows cover upper ones
    cy=j/(4*m); u=((x*m+.5*(j%2))%1)-.5; v=(yd-cy)*m; d=np.hypot(u,v); dd=np.where(d<.5,d,dd)
r=np.clip(dd*2,0,1); line=.5+.5*np.cos(r*np.pi*2*3.5); line=np.clip((line-.35)*2.2,0,1); weave=.5+.5*np.sin(x*N*np.pi/2)*np.sin(y*N*np.pi/2); save('waves_nor',nor(blur(line,1)*.5+weave*.04,5)); save('waves_diff',np.clip(.74+.20*line+weave*.05+noise(8)*.02,0,1)); save('waves_arm',np.stack([np.ones((N,N))*.98,np.clip(.72-.30*line+weave*.05,0,1),np.zeros((N,N))],-1))
# quilted cloth: stitched diamonds
q=8; a=(x+y)*q%1; b=(x-y)*q%1; d=np.minimum(np.minimum(a,1-a),np.minimum(b,1-b)); puff=np.clip(d*2.2,0,1)**.45; st=np.minimum(np.minimum(a,1-a),np.minimum(b,1-b))<.03; seg=(np.sin((x*2)*q*2*np.pi*4)>-.2); lin=.5+.5*np.sin(x*N*np.pi/2.)*np.cos(y*N*np.pi/2.); h=puff*.9+lin*.05+noise(40)*.02
save('quilt_nor',nor(h,7)); save('quilt_diff',np.clip(.48+.36*puff+lin*.07+noise(60)*.02+(st&seg)*.35,0,1)); save('quilt_arm',np.stack([np.clip(.35+.65*puff,0,1),np.clip(.92-.12*puff,0,1),np.zeros((N,N))],-1))
# hammered, scratched blackened steel
h=np.zeros((N,N)); pts=rs.rand(260,2)*N
gy,gx=np.mgrid[0:N,0:N]; D1=np.full((N,N),1e9)
for p in pts: dx=np.abs(gx-p[0]);dx=np.minimum(dx,N-dx);dy=np.abs(gy-p[1]);dy=np.minimum(dy,N-dy); D1=np.minimum(D1,dx*dx+dy*dy)
h=blur(D1/D1.max(),2.5); scr=np.zeros((N,N))
for _ in range(420):
    p=rs.rand(2)*N; an=rs.rand()*6.28; L=6+rs.rand()**2*70; t=np.arange(0,L,.5); i=((p[0]+np.cos(an)*t)%N).astype(int); jx=((p[1]+np.sin(an)*t)%N).astype(int); scr[jx,i]=np.maximum(scr[jx,i],rs.rand()**2)
scr=blur(scr,.6)*1.1; w=np.clip(noise(9)*.5+noise(40)*.35,-1,1)
save('hammered_nor',nor(h*.22-scr*.12+noise(120)*.012,8)); save('hammered_diff',np.clip(.68+h*.10+scr*.35+w*.045,0,1)); save('hammered_arm',np.stack([np.clip(.7+h*.6,0,1),np.clip(.43+w*.06-scr*.12-h*.05,.15,1),np.ones((N,N))],-1))
# hair strands: 4 sheets side by side, root at the top
M=1024; col=np.zeros((M,M)); al=np.zeros((M,M)); W=M//4; yy=np.arange(M); xs=np.arange(M)
for c in range(4):
    n=(330,230,170,120)[c]
    for i in range(n):
        u=rs.beta(1.5,1.5) if c<2 else rs.beta(1.2,1.2); x0=c*W+10+u*(W-20); end=rs.uniform(.80,1.) if rs.rand()<.75 else rs.uniform(.45,.85); t=yy/M; drift=(W/2-(x0-c*W))*.35*t**2*rs.rand()+rs.randn()*6*t; px=x0+drift+5*np.sin(t*rs.uniform(3,8)+rs.rand()*6)*t; wd=rs.uniform(.8,1.9)*np.clip((end-t)/.3,0,1)**.5; br=rs.uniform(.35,1.)*(1+.12*np.sin(t*9+rs.rand()*6)); 
        i0=np.floor(px).astype(int)
        for k in range(-3,5):
            xi=i0+k; ok=(xi>c*W+2)&(xi<(c+1)*W-2)&(t<end); d=np.abs(xi-px); a=np.clip(wd+.6-d,0,1); r=yy[ok]; q=xi[ok]; A=a[ok]; sh=br[ok]*(1-.35*np.clip(d[ok]/2,0,1)); col[r,q]=col[r,q]*(1-A)+sh*A; al[r,q]=np.maximum(al[r,q],A)
bg=.45; col=np.where(al>0,col,bg); rgb=np.stack([col*1.0,col*.97,col*.93],-1); save('hair',np.concatenate([rgb,al[...,None]],-1),out=S+'/east/img')
print('TEXOK')
