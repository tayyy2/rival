# Builds the shared outfit textures: neutral fabrics (tinted at runtime), the armour atlas and procedural mail / lamellar / straw.
import bpy,numpy as np,os
S='@TOOLS@'; OUT='@REPO@/public/assets/outfits'; os.makedirs(OUT,exist_ok=True)
def load(p):
    im=bpy.data.images.load(p); im.colorspace_settings.name='Non-Color'; a=np.zeros(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1],im.size[0],4)[...,:3]
def save(n,a,q=88):
    h,w=a.shape[:2]; im=bpy.data.images.new(n,w,h); im.colorspace_settings.name='Non-Color'; b=np.ones((h,w,4),np.float32); b[...,:3]=np.clip(a if a.ndim==3 else a[...,None],0,1); im.pixels.foreach_set(b.ravel()); im.file_format='JPEG'; im.filepath_raw=f'{OUT}/{n}.jpg'; bpy.context.scene.render.image_settings.quality=q; im.save(quality=q)
def half(a): h,w=a.shape[:2]; return a.reshape(h//2,2,w//2,2,-1).mean((1,3))
def nor(h,k):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; n=np.stack([-dx,-dy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)*.5+.5
for src,n in (('rough_linen','linen'),('poly_wool_herringbone','wool'),('quatrefoil_jacquard_fabric','brocade'),('crepe_satin','silk'),('fabric_leather_02','leather')):
    d=load(f'{S}/fab/{src}_diff.jpg').mean(-1); d=.8+(d-d.mean())*1.0/max(d.std()/.085,1) ; save(n+'_diff',d); save(n+'_nor',load(f'{S}/fab/{src}_nor.jpg')); save(n+'_arm',load(f'{S}/fab/{src}_arm.jpg')*[1,1,0])
c=load(S+'/bl/arm_color.png'); save('plate_diff',c,90); save('plate_nor',load(S+'/bl/arm_nmap.png'),90); r=load(S+'/bl/arm_rough.png')[...,0]; m=load(S+'/bl/arm_metalness.png')[...,0]; print('rough',r.min(),r.mean(),r.max(),'metal',m.min(),m.mean(),m.max(),'col',c.mean((0,1))); save('plate_arm',np.stack([np.ones_like(r),r,m],-1),90)
N=512; y,x=np.mgrid[0:N,0:N]/N; rs=np.random.RandomState(3)
def noise(k):
    f=np.fft.rfft2(rs.rand(N,N)); fy=np.fft.fftfreq(N)[:,None]*N; fx=np.fft.rfftfreq(N)[None]*N; f*=np.exp(-((fx**2+fy**2)/k**2)); a=np.fft.irfft2(f,(N,N)); return (a-a.mean())/a.std()
# chain mail: rows of interlocked rings
def rings(n):
    H=np.zeros((N,N)); 
    for j in range(2):
        u=(x*n+j*.5)%1-.5; v=(y*n+j*.5)%1-.5; 
        for ox in (-1,0,1):
            d=np.hypot((u-ox)*1.0,v*1.15); tor=np.clip(1-((d-.43)/.115)**2,0,1)**.5; H=np.maximum(H,tor*(.8+.35*(u-ox)*(1 if j else -1)))
    return H
H=rings(12); save('mail_nor',nor(H,7)); save('mail_diff',np.clip(.10+.72*H+.05*noise(20)*H,0,1)); save('mail_arm',np.stack([np.clip(.3+.7*H,0,1),np.clip(.42+.06*noise(12)+(1-H)*.4,0,1),(H>.15)*1.],-1))
# lamellar: 4 rows of lacquered scales tied with cords; R channel of 'mask' = cord
rows,cols=4,10; v=(y*rows)%1; u=(x*cols)%1; plate=np.clip(np.minimum(u,1-u)*14,0,1)*np.clip(np.minimum(v*1.0,1-v)*9,0,1); H=.45*plate**.6+.25*(1-v)+.12*np.sin(np.pi*u)
cu=(x*cols*2)%1; cord=(np.abs(cu-.5)<.33)&(v>.42)&(v<.93); ch=np.sqrt(np.clip(1-((cu-.5)/.33)**2,0,1)); tw=.5+.5*np.sin((v*30+(cu-.5)*5)*2*np.pi/ 5); H2=np.where(cord,.62+.28*ch+.05*tw,H)
save('lamellar_nor',nor(H2,9)); wear=np.clip(noise(30)*.05+noise(90)*.03,-.15,.15)
save('lamellar_diff',np.where(cord[...,None],np.stack([.92+.1*(tw-.5)]*3,-1),np.stack([.30+wear]*3,-1)*(.4+.6*plate[...,None]))); save('lamellar_arm',np.stack([np.clip(.25+.75*np.where(cord,1,plate),0,1),np.where(cord,.85,.34+wear),np.where(cord,0,.35)],-1))
# dragon scales
n=8; H=np.zeros((N,N)); 
best=np.full((N,N),-1.)
for j in range(-1,2*n+2):
    cy=j/(2*n); off=.5*(j%2); u=((x*n+off)%1)-.5; dv=(y-cy)*n; d=np.hypot(u*1.05,np.where(dv<0,dv*.95,dv*.5)); ins=(d<.56)&(dv<.6); h=.35+(-dv)*.45+.35*(1-(d/.56)**2)-.12*np.exp(-(u/.05)**2); 
    lay=ins&(True); H=np.where(lay,h,H); best=np.where(lay,d,best)
H=H[::-1]; E=best[::-1]; edge=np.clip((.56-E)/.10,0,1); save('scale_nor',nor(H,9)); save('scale_diff',np.clip(.35+.45*edge+.04*noise(25),0,1)); save('scale_arm',np.stack([np.clip(.35+.65*edge,0,1),np.clip(.36+.05*noise(14)+.25*(1-edge),0,1),np.ones((N,N))],-1))
# braided straw
a=np.sin((x*16+np.where((y*24)%2<1,.5,0))*2*np.pi)*.5+.5; b=np.abs(np.sin(y*24*np.pi)); H=b**.5*(.6+.4*a)+.04*noise(160); save('straw_nor',nor(H,6)); save('straw_diff',np.clip(.45+.4*H+.04*noise(60),0,1)); save('straw_arm',np.stack([np.clip(.4+.6*H,0,1),np.full((N,N),.9),np.zeros((N,N))],-1))
d=load(f'{S}/fab/metal_plate_02_diff.jpg').mean(-1); a=load(f'{S}/fab/rust_coarse_01_diff.jpg').mean(-1); d=.78+(d-d.mean())*.9+(a-a.mean())*.25; r=load(f'{S}/fab/metal_plate_02_arm.jpg')[...,1]; r=.42+(r-r.mean())*.8-(a-a.mean())*.35
save('iron_diff',d); save('iron_nor',load(f'{S}/fab/metal_plate_02_nor.jpg')); save('iron_arm',np.stack([np.ones_like(r),r,np.ones_like(r)],-1))
