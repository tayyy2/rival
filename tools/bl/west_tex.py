# Extra outfit textures for the western fighters: hair atlas, metal feathers, polished metal, ornament bands, ornate plate, embers, horn.
import bpy,numpy as np,os
S='@TOOLS@'; OUT=S+'/wout/outfits'
def load(p):
    im=bpy.data.images.load(p); im.colorspace_settings.name='Non-Color'; a=np.zeros(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1],im.size[0],4)[...,:3]
def save(n,a,q=88):
    h,w=a.shape[:2]; im=bpy.data.images.new(n,w,h); im.colorspace_settings.name='Non-Color'; b=np.ones((h,w,4),np.float32); b[...,:3]=np.clip(a if a.ndim==3 else a[...,None],0,1); im.pixels.foreach_set(b.ravel()); im.file_format='JPEG'; im.filepath_raw=f'{OUT}/{n}.jpg'; im.save(quality=q)
def nor(h,k,wrap=True):
    if wrap: dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k
    else: dy,dx=np.gradient(h); dx=dx*2*k; dy=dy*2*k
    n=np.stack([-dx,-dy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5
def noise(h,w,kx,ky=None,seed=0):
    ky=ky or kx; rs=np.random.RandomState(seed); f=np.fft.rfft2(rs.rand(h,w)); fy=np.fft.fftfreq(h)[:,None]*h; fx=np.fft.rfftfreq(w)[None]*w; f*=np.exp(-((fx/kx)**2+(fy/ky)**2)); a=np.fft.irfft2(f,(h,w)); return (a-a.mean())/a.std()
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def arm(o,r,m): return np.stack([np.clip(np.broadcast_to(x,r.shape),0,1) for x in (o,r,m)],-1)
# ---- hair atlas 1024: glTF v runs down the image, root at the top. Arrays here are bottom-up, so flip at the end.
N=1024; rs=np.random.RandomState(7); D=np.zeros((N,N));H=np.zeros((N,N));A=np.zeros((N,N)); W4=N//4; v=np.arange(N)/N
def strands(c,n,wid,end,curl,fill,seed,cl=0.):
    rs=np.random.RandomState(seed); x=np.arange(W4); d=np.zeros((N,W4));h=np.zeros((N,W4));a=np.zeros((N,W4)); order=rs.permutation(n)
    for k in range(n):
        x0=(k+.5+rs.rand()-.5)/n if fill else .5+(rs.rand()-.5)*.86; L=end[0]+(end[1]-end[0])*rs.rand()**.7; w=wid*(.6+.8*rs.rand())*W4; p=rs.rand(3)*6; amp=curl*(.4+rs.rand()); z=rs.rand(); lum=.62+.38*rs.rand()
        cx=(x0+amp*np.sin(v*5+p[0])*v+amp*.5*np.sin(v*13+p[1])*v); cx=cx+(.5-cx)*cl*ss(.2,1.,v) if cl else cx; cx=np.clip(cx,.03,.97)*W4
        t=np.clip(v/L,0,1); ww=np.maximum(w*(1-t**3),0)*(v<L); r=(x[None]-cx[:,None])/np.maximum(ww[:,None],1e-3); m=(np.abs(r)<1)&(ww[:,None]>.25); hh=np.sqrt(np.clip(1-r*r,0,1))*.6+z*.8; up=m&(hh>h); h=np.where(up,hh,h); d=np.where(up,lum*(.82+.18*np.sqrt(np.clip(1-r*r,0,1))),d); a=np.where(m,1,a)
    s=slice(c*W4,(c+1)*W4); D[:,s]=d;H[:,s]=h;A[:,s]=a
strands(0,46,.026,(1.1,1.2),.006,True,1); strands(0,46,.026,(1.1,1.2),.006,True,1)
strands(1,34,.034,(.66,1.0),.03,True,2); strands(2,15,.030,(.5,1.0),.07,False,3); strands(3,22,.045,(.55,1.0),.05,True,4,.75)
D[:,:W4]=np.where(A[:,:W4]>0,D[:,:W4],.45); A[:,:W4]=1; D=np.where(A>0,D,.7)
for _ in range(1): D=D*.5+(np.roll(D,1,1)+np.roll(D,-1,1))*.25
fl=lambda a:a[::-1]
save('hair_diff',fl(D),86); save('hair_nor',nor(fl(H),1.1),86); save('hair_arm',fl(arm(np.clip(.45+H*.5,0,1),.66+.25*(1-D),0*D)),82); a=A.copy(); a=(a+np.roll(a,1,1)+np.roll(a,-1,1)+np.roll(a,1,0)+np.roll(a,-1,0))/5; save('hair_alpha',fl(a),84)
# ---- metal feather 512x1024: u across, v root (top) to tip
h,w=1024,512; V,U=np.mgrid[0:h,0:w]; U=(U+.5)/w*2-1; V=(V+.5)/h; sg=np.sign(U); au=np.abs(U)
bar=np.sin((V*15-au*2.6)*2*np.pi+.35*noise(h,w,5,4,1)); bar2=np.sin((V*60-au*10.4)*2*np.pi)
shaft=np.exp(-(U/(.075*(1-.7*V)))**2); edge=ss(.86,.97,au); Hh=.42*np.abs(bar)**.35+.05*bar2+1.7*shaft+.5*(1-au**2)+.55*edge
wear=noise(h,w,14,20,2)*.05; diff=.58+.24*np.abs(bar)**.35+.16*shaft+.2*edge+wear-.12*np.exp(-((au-.12)/.06)**2)
save('feather_diff',fl(diff),86); save('feather_nor',nor(fl(Hh),4.5,False),88); save('feather_arm',fl(arm(.6+.4*np.abs(bar)**.4,.34-.14*edge-.1*shaft+.12*(1-np.abs(bar))+wear,np.ones((h,w)))),84)
# ---- polished metal: hand-planished, fine scratches, dirt in the hollows
N=1024; hm=np.full((N,N),9.); rs=np.random.RandomState(5); P=rs.rand(420,2); yy,xx=np.mgrid[0:N,0:N]/N
for p in P:
    dx=(xx-p[0]+.5)%1-.5; dy=(yy-p[1]+.5)%1-.5; hm=np.minimum(hm,dx*dx+dy*dy)
hm=np.sqrt(hm)*16; low=noise(N,N,7,7,1); fine=noise(N,N,160,160,2); sc=np.zeros((N,N)); 
for s in range(6): 
    q=noise(N,N,200,3,20+s) if s%2 else noise(N,N,3,200,20+s); sc+=np.where(q>2.7,1,0)
grime=ss(.5,2.2,low+.4*noise(N,N,30,30,3)); save('polish_diff',np.clip(.88-.045*grime-.04*sc+.012*fine,0,1),86); save('polish_nor',nor(np.minimum(hm,1.)**2*.9+.03*fine-.05*sc,2.2),86); save('polish_arm',arm(1-.2*grime,.25+.03*low+.09*grime+.10*sc+.02*fine,np.ones((N,N))),84)
# ---- interlace band: 1 tile = one knot unit wide, runs along u; v 0..1 across the band
N=512; V,U=np.mgrid[0:N,0:N]; U=(U+.5)/N; V=(V+.5)/N; Hh=np.zeros((N,N)); y=(V-.5)*2
def strand(ph):
    c=.58*np.sin(2*np.pi*(U*2+ph)); s=.58*4*np.pi*np.cos(2*np.pi*(U*2+ph))/2; d=np.abs(y-c)/np.sqrt(1+(s*.55)**2); return d,np.cos(2*np.pi*(U*2+ph)+.0)
for ph in (0,1/3,2/3):
    d,z=strand(ph); b=np.sqrt(np.clip(1-(d/.125)**2,0,1)); g=np.where(np.abs(d-.0)<.035,-.12,0); over=.35+.18*np.sin(2*np.pi*(U*2+ph)*2+np.pi/2+ph*0); Hh=np.maximum(Hh,np.where(b>0,over+b*.45+g,0))
rim=ss(.80,.86,np.abs(y))*(1-ss(.96,1.,np.abs(y))); Hh=np.maximum(Hh,rim*.9); n1=noise(N,N,40,40,4)
save('knot_diff',np.clip(.34+.58*ss(.05,.55,Hh)+.03*n1,0,1),86); save('knot_nor',nor(Hh+.01*n1,7),88); save('knot_arm',arm(.35+.65*ss(.0,.5,Hh),.55-.28*ss(.1,.6,Hh)+.03*n1,np.ones((N,N))),84)
# ---- ornate plate: bright enamelled steel, every panel edge of the atlas trimmed in gold
OF='@REPO@/public/assets/outfits/'; d=load(OF+'plate_diff.jpg'); n=load(OF+'plate_nor.jpg'); a=load(OF+'plate_arm.jpg'); print('plate',d.shape)
uv=np.load(S+'/west/plate_uv.npy') if os.path.exists(S+'/west/plate_uv.npy') else None
if uv is not None:
    h,w=d.shape[:2]; M=np.zeros((h,w),bool)
    for t in uv: # rasterise islands (v already in image space, bottom-up)
        x=t[:,0]*w; y=(t[:,1]%1.)*h if False else t[:,1]*h; x0,x1=int(max(0,x.min())),int(min(w-1,x.max()))+1; y0,y1=int(max(0,y.min())),int(min(h-1,y.max()))+1
        if x1<=x0 or y1<=y0: continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); e=lambda i,j:(x[j]-x[i])*(gy-y[i])-(y[j]-y[i])*(gx-x[i]); A_,B_,C_=e(0,1),e(1,2),e(2,0); m=((A_>=-1)&(B_>=-1)&(C_>=-1))|((A_<=1)&(B_<=1)&(C_<=1)); yy=np.clip(gy.astype(int),0,h-1); xx=np.clip(gx.astype(int),0,w-1); M[yy[m],xx[m]]=True
    dist=np.zeros((h,w)); cur=M.copy(); wd=int(w*.0042)
    for i in range(wd):
        dist+=cur; e=cur.copy(); e[1:]&=cur[:-1]; e[:-1]&=cur[1:]; e[:,1:]&=cur[:,:-1]; e[:,:-1]&=cur[:,1:]; cur=e
    t=dist/wd; trim=M&(t<.92); g=d.mean(-1); print('mask',M.mean(),trim.mean())
    gold=np.stack([.95*np.ones_like(g),.70*np.ones_like(g),.32*np.ones_like(g)],-1)*(.55+.75*np.clip(g/g.mean(),.4,1.5)[...,None]*.6); white=np.clip(.86+(g-g.mean())*.8,.1,1)[...,None]*np.array([.98,.98,1.]); isgold=((d[...,0]-d[...,2])>.12)[...,None]
    out=np.where(trim[...,None]|isgold,gold,white); groove=np.exp(-((t-.92)/.10)**2)*M; out*=1-.55*groove[...,None]; save('ornate_diff',out,90)
    hh=np.where(trim,np.sin(np.pi*np.clip(t/.92,0,1))**.6,0)*1.; nn=nor(hh,1.6,False)*2-1; o=n*2-1; o=np.stack([o[...,0]+nn[...,0],o[...,1]+nn[...,1],o[...,2]],-1); o/=np.linalg.norm(o,axis=-1,keepdims=True); save('ornate_nor',o*.5+.5,90)
    r=a[...,1]; save('ornate_arm',np.stack([a[...,0]*(1-.4*groove),np.clip(np.where(trim,.26+.5*(r-r.mean()),.30+.8*(r-r.mean())),.12,1),np.where(trim|isgold[...,0],1,.55)],-1),88)
# ---- embers: cooled crust with glowing cracks (diffuse doubles as emission mask)
N=512; yy,xx=np.mgrid[0:N,0:N]/N; rs=np.random.RandomState(9); P=rs.rand(46,2); f1=np.full((N,N),9.);f2=f1.copy(); wx=noise(N,N,9,9,5)*.012; wy=noise(N,N,9,9,6)*.012
for p in P:
    dd=np.hypot((xx+wx-p[0]+.5)%1-.5,(yy+wy-p[1]+.5)%1-.5); m=dd<f1; f2=np.where(m,f1,np.minimum(f2,dd)); f1=np.where(m,dd,f1)
c=f2-f1; hot=np.exp(-(c/.011)**1.2)*np.clip(.65+.45*noise(N,N,5,5,8),.05,1.1); em=np.stack([.05+hot*1.0,.045+hot**1.7*.42,.045+hot**3*.10],-1)
save('ember_diff',em,88); save('ember_nor',nor(ss(0,.04,c)+.08*noise(N,N,50,50,3),4),88); save('ember_arm',arm(np.ones((N,N)),.75+0*c,.2*np.ones((N,N))),80)
# ---- horn / bone: long growth fibres and rings
N=512; yy,xx=np.mgrid[0:N,0:N]/N; fi=noise(N,N,60,4,1); ri=noise(N,N,4,34,2); fi=noise(N,N,90,2,1); ri=noise(N,N,1.2,26,2); H_=fi*.30+ri*.5; save('horn_diff',np.clip(.72+.07*fi+.07*ri-.10*ss(.6,2,noise(N,N,9,9,4)),0,1),86); save('horn_nor',nor(H_,1.6),86); save('horn_arm',arm(np.clip(.9+.1*ri,0,1),np.clip(.46-.06*ri+.05*fi,0,1),np.zeros((N,N))),80)
print('TEXOK')
