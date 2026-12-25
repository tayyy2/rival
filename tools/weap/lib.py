import bpy, numpy as np, json, struct, math, os
from mathutils.bvhtree import BVHTree
from mathutils import Vector
W=1024
HERE=os.path.dirname(os.path.abspath(__file__)); FAB=os.path.join(HERE,'..','fab'); TEX=os.path.join(HERE,'tex')
R=np.random.default_rng(7)
def seed(n):
    global R; R=np.random.default_rng(n)
def lerp(a,b,t): return a+(b-a)*t
def sst(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def col(*c): return np.array(c,float)
def mix(a,b,m): return a*(1-m[...,None])+b*m[...,None]
# ---------- periodic noise ----------
def noise(h,w,su,sv):
    """gaussian blurred noise, feature size in px along u / v, zero mean unit std, periodic"""
    f=np.fft.fft2(R.standard_normal((h,w))); ku=np.fft.fftfreq(w)[None,:]; kv=np.fft.fftfreq(h)[:,None]
    n=np.fft.ifft2(f*np.exp(-2*(np.pi**2)*((ku*su)**2+(kv*sv)**2)/4)).real
    n-=n.mean(); return n/(n.std()+1e-9)
def fbm(h,w,s,ani=1,o=5):
    r=0;a=1
    for i in range(o): r=r+a*noise(h,w,max(s*ani/2**i,.3),max(s/2**i,.3)); a*=.55
    return r/r.std()
def blur(a,s):
    h,w=a.shape; ku=np.fft.fftfreq(w)[None,:]; kv=np.fft.fftfreq(h)[:,None]
    return np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*np.pi**2*(ku**2+kv**2)*s*s)).real
def scratches(h,w,n,l0,l1,a0,a1,soft=.5):
    m=np.zeros((h,w))
    for _ in range(n):
        L=R.uniform(l0,l1);a=R.uniform(a0,a1);x=R.uniform(0,w);y=R.uniform(0,h);k=int(L*1.5)+2;t=np.linspace(0,1,k)
        bend=R.normal(0,.03)*L; X=x+np.cos(a)*L*t-np.sin(a)*bend*t*(1-t)*4; Y=y+np.sin(a)*L*t+np.cos(a)*bend*t*(1-t)*4
        v=R.uniform(.3,1)*np.sin(np.pi*t)**.5; ix=np.floor(X).astype(int);iy=np.floor(Y).astype(int);fx=X-ix;fy=Y-iy
        for dx,dy,ww in((0,0,(1-fx)*(1-fy)),(1,0,fx*(1-fy)),(0,1,(1-fx)*fy),(1,1,fx*fy)): np.maximum.at(m,((iy+dy)%h,(ix+dx)%w),v*ww)
    return np.clip(blur(m,soft)*1.4,0,1) if soft else m
def load(path):
    im=bpy.data.images.load(path); a=np.empty(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(im.size[1],im.size[0],4)[::-1,:,:3].astype(float); bpy.data.images.remove(im); return a
def resize(a,h,w):
    y=(np.arange(h)+.5)*a.shape[0]/h-.5; x=(np.arange(w)+.5)*a.shape[1]/w-.5
    k=max(1,int(round(max(a.shape[0]/h,a.shape[1]/w))))
    if k>1: a=np.stack([blur(a[...,i],k*.4) for i in range(a.shape[2])],-1)
    y0=np.floor(y).astype(int);x0=np.floor(x).astype(int);fy=(y-y0)[:,None,None];fx=(x-x0)[None,:,None];H,WW=a.shape[:2]
    g=lambda i,j:a[(y0+i)%H][:,(x0+j)%WW]
    return (g(0,0)*(1-fx)+g(0,1)*fx)*(1-fy)+(g(1,0)*(1-fx)+g(1,1)*fx)*fy
def seamv(a,k):
    """make tileable vertically: a has h+k rows"""
    h=a.shape[0]-k; t=np.linspace(0,1,k).reshape((-1,)+(1,)*(a.ndim-1)); o=a[:h].copy(); o[:k]=a[h:]*(1-t)+a[:k]*t; return o
def polydist(U,V,pts):
    d=np.full(U.shape,1e9); tt=np.zeros(U.shape); n=len(pts)-1
    for i in range(n):
        a=np.array(pts[i],float);b=np.array(pts[i+1],float);e=b-a;l=e@e+1e-18
        t=np.clip(((U-a[0])*e[0]+(V-a[1])*e[1])/l,0,1);q=np.hypot(U-a[0]-t*e[0],V-a[1]-t*e[1]);m=q<d;d[m]=q[m];tt[m]=((i+t)/n)[m]
    return d,tt
# ---------- bands ----------
class Band:
    """trim strip: rgb sRGB, hgt metres, rough, metal; Lu = metres per 1.0 of u, Lv = metres over the strip height"""
    def __init__(s,rgb,hgt,rough,metal,Lu,Lv,wrapv=False,nstr=1.):
        h,w=hgt.shape; full=lambda a: np.broadcast_to(np.asarray(a,float),(h,w)).copy()
        s.rgb=np.clip(np.broadcast_to(rgb,(h,w,3)),0,1).copy(); s.hgt=hgt; s.rough=full(rough); s.metal=full(metal); s.Lu=Lu;s.Lv=Lv;s.wrapv=wrapv;s.h=h;s.nstr=nstr;s.y0=None
    def sample_h(s,u,v):
        x=np.asarray(u)*W;y=np.clip(np.asarray(v),0,1)*(s.h-1); hh=blur(s.hgt,1.5); return hh[np.round(y).astype(int)%s.h,np.round(x).astype(int)%W]
PAD=6
def atlas(bands,H=1024):
    tot=sum(b.h+2*PAD for b in bands); assert tot<=H,(tot,H)
    rgb=np.full((H,W,3),.5);nor=np.zeros((H,W,3));nor[...]=(.5,.5,1);arm=np.zeros((H,W,3));arm[...]=(1,.5,0);y=0
    for b in bands:
        px=b.Lu/W;pv=b.Lv/b.h
        dx=(np.roll(b.hgt,-1,1)-np.roll(b.hgt,1,1))/(2*px)
        dy=(np.roll(b.hgt,-1,0)-np.roll(b.hgt,1,0))/(2*pv) if b.wrapv else np.gradient(b.hgt,axis=0)/pv
        k=b.nstr; n=np.stack([-dx*k,dy*k,np.ones_like(dx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
        cav=np.clip((blur(b.hgt,3)-b.hgt)/4e-4,-1,1); ao=1-.5*np.clip(cav,0,1)
        idx=np.arange(-PAD,b.h+PAD); idx=idx%b.h if b.wrapv else np.clip(idx,0,b.h-1); sl=slice(y,y+len(idx))
        rgb[sl]=b.rgb[idx]; nor[sl]=n[idx]*.5+.5; arm[sl]=np.stack([ao,b.rough,b.metal],-1)[idx]
        b.y0=y+PAD; b.H=H; y+=len(idx)
    return rgb,nor,np.clip(arm,0,1)
def cav(h,s=3,k=3e-4): return np.clip((blur(h,s)-h)/k,-1,1)
def grid(h,Lu,Lv): return (np.arange(W)+.5)[None,:]*Lu/W+np.zeros((h,1)), (np.arange(h)+.5)[:,None]*Lv/h+np.zeros((1,W))
# ---------- mesh ----------
class Mesh:
    def __init__(s): s.P=[];s.UV=[];s.SG=[];s.B=[];s.nsg=0;s.T=[]
    def tris(s,P,UV,SG,band,tint=1.):
        P=np.asarray(P,float);UV=np.asarray(UV,float);SG=np.asarray(SG)
        ar=np.linalg.norm(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]),axis=1);k=ar>1e-12;P=P[k];UV=UV[k];SG=SG[k]
        c=P.mean((0,1)); vol=np.einsum('ij,ij->i',P[:,0]-c,np.cross(P[:,1]-c,P[:,2]-c)).sum()
        if vol<0: P=P[:,::-1];UV=UV[:,::-1]
        s.P.append(P);s.UV.append(UV);s.SG.append(SG+s.nsg);s.nsg+=SG.max()+1;s.B+= [band]*len(P);s.T.append(np.full(len(P),tint))
    def loft(s,st,band,u,v,hc=(),hr=(),cap0=True,cap1=True,xf=None,tint=1.,capband=None,disp=False):
        """st (M,N,3) closed rings; u,v broadcastable to (M,N+1) in band units"""
        st=np.asarray(st,float);M,N,_=st.shape; U=np.broadcast_to(np.asarray(u,float) if np.ndim(u)==2 else np.asarray(u,float)[:,None],(M,N+1));V=np.broadcast_to(np.asarray(v,float),(M,N+1))
        if disp:
            du=np.gradient(st,axis=0);dv=np.roll(st,-1,1)-np.roll(st,1,1);n=np.cross(du,dv);n/=np.linalg.norm(n,axis=2,keepdims=True)+1e-12
            c=st.mean(1,keepdims=True); n*=np.sign(((st-c)*n).sum(2,keepdims=True)); st=st+n*band.sample_h(U[:,:N],V[:,:N])[...,None]
        cg=np.zeros(N,int);rg=np.zeros(M-1,int)
        g=0
        for i in range(N):
            if i in hc: g+=1
            cg[i]=g
        if len(hc) and 0 not in hc: cg[cg==g]=0   # last group continues into the first
        g=0
        for j in range(M-1):
            if j in hr: g+=1
            rg[j]=g
        Pq=[];Uq=[];S=[];nc=cg.max()+1
        for j in range(M-1):
            i=np.arange(N);k=(i+1)%N
            a,b,c,d=st[j,i],st[j,k],st[j+1,k],st[j+1,i]
            ua=np.stack([U[j,i],V[j,i]],-1);ub=np.stack([U[j,i+1],V[j,i+1]],-1);uc=np.stack([U[j+1,i+1],V[j+1,i+1]],-1);ud=np.stack([U[j+1,i],V[j+1,i]],-1)
            sg=rg[j]*nc+cg[i]; Pq+=[np.stack([a,b,c],1),np.stack([a,c,d],1)];Uq+=[np.stack([ua,ub,uc],1),np.stack([ua,uc,ud],1)];S+=[sg,sg]
        ng=nc*(rg.max()+1)
        for on,j in((cap0,0),(cap1,M-1)):
            if not on: continue
            r=st[j];ctr=r.mean(0);i=np.arange(N);k=(i+1)%N;rr=np.linalg.norm(r-ctr,axis=1)
            # planar cap uv, kept inside the strip
            e1=(r[0]-ctr)/(rr[0]+1e-9);nn=np.cross(e1,r[N//4]-ctr);e2=np.cross(nn/(np.linalg.norm(nn)+1e-12),e1)
            pu=((r-ctr)@e1)/band.Lu;pv=np.clip(.5+((r-ctr)@e2)/band.Lv,.02,.98)
            q=np.stack([r[i],r[k],np.broadcast_to(ctr,(N,3))],1)
            if j==0: q=q[:,[1,0,2]];uvq=np.stack([np.stack([pu[k],pv[k]],-1),np.stack([pu[i],pv[i]],-1),np.broadcast_to([0,.5],(N,2))],1)
            else: uvq=np.stack([np.stack([pu[i],pv[i]],-1),np.stack([pu[k],pv[k]],-1),np.broadcast_to([0,.5],(N,2))],1)
            Pq.append(q);Uq.append(uvq);S.append(np.full(N,ng));ng+=1
        P=np.concatenate(Pq)
        if xf is not None: P=xf(P)
        s.tris(P,np.concatenate(Uq),np.concatenate(S),band,tint)
    def lathe(s,prof,band,n=24,ex=1.,ez=1.,shape=None,hr=(),xf=None,swap=None,tint=1.,cap0=True,cap1=True,phase=0.,disp=False,u0=0.,bend=None,rep=1):
        """prof list of (y,r). shape(theta)->radius multiplier. swap=(v0,v1,k): u runs round, v along the profile. theta 0 = +Z, .25 = +X"""
        prof=np.asarray(prof,float);th=(np.arange(n)+phase)/n*2*np.pi;m=shape(th) if shape else np.ones(n)
        st=np.zeros((len(prof),n,3));st[...,0]=prof[:,1:2]*m*np.sin(th)*ex;st[...,2]=prof[:,1:2]*m*np.cos(th)*ez;st[...,1]=prof[:,0:1]
        if bend: st[...,2]+=bend(prof[:,0])[:,None]
        sl=np.r_[0,np.cumsum(np.hypot(*np.diff(prof,axis=0).T))]
        fr=(np.arange(n+1)+phase)/n
        if swap: u=np.broadcast_to(fr*swap[2],(len(prof),n+1));v=np.broadcast_to((lerp(swap[0],swap[1],sl/sl[-1]))[:,None],(len(prof),n+1))
        else: u=u0+(prof[0,0]+sl)/band.Lu;v=fr*rep if band.wrapv else np.abs(((fr*2*rep)%2)-1) # mirror when the strip is not periodic
        s.loft(st,band,u,v,hr=hr,cap0=cap0,cap1=cap1,xf=xf,tint=tint,disp=disp)
    def build(s,ao_dist=.05,rays=40,ao_floor=.32):
        P=np.concatenate(s.P);UV=np.concatenate(s.UV);SG=np.concatenate(s.SG);T=np.concatenate(s.T);n=len(P)
        uv=UV.copy()
        off=np.array([b.y0 for b in s.B],float);hh=np.array([b.h for b in s.B],float);HH=np.array([b.H for b in s.B],float)
        uv[...,1]=(off[:,None]+.5+np.clip(UV[...,1],0,1)*(hh-1)[:,None])/HH[:,None]
        fn=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); fl=np.linalg.norm(fn,axis=1,keepdims=True)
        key=np.round(P.reshape(-1,3)*2e5).astype(np.int64);key=np.c_[key,np.repeat(SG,3)]
        _,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.ravel();N=np.zeros((inv.max()+1,3))
        ang=np.zeros((n,3))
        for i in range(3):
            a=P[:,(i+1)%3]-P[:,i];b=P[:,(i+2)%3]-P[:,i];ang[:,i]=np.arccos(np.clip((a*b).sum(1)/(np.linalg.norm(a,axis=1)*np.linalg.norm(b,axis=1)+1e-15),-1,1))
        np.add.at(N,inv,(fn[:,None,:]*ang[...,None]).reshape(-1,3)) # area * angle weighted
        N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-20;nor=N[inv]
        full=np.c_[P.reshape(-1,3).round(6),nor.round(3),uv.reshape(-1,2).round(5),np.repeat(T,3)]
        uq,idx=np.unique(full,axis=0,return_inverse=True);idx=idx.ravel()
        bvh=BVHTree.FromPolygons([Vector(p) for p in P.reshape(-1,3)],[(3*i,3*i+1,3*i+2) for i in range(n)])
        rr=np.random.default_rng(1);z=np.sqrt(1-(np.arange(rays)+.5)/rays);ph=np.arange(rays)*2.39996;D=np.c_[np.sqrt(1-z*z)*np.cos(ph),np.sqrt(1-z*z)*np.sin(ph),z]
        ao=np.zeros(len(uq))
        pn,ainv=np.unique(uq[:,:6].round(4),axis=0,return_inverse=True);aa=np.zeros(len(pn))
        for i,q in enumerate(pn):
            nn=q[3:6];t=np.cross(nn,[1,0,0] if abs(nn[0])<.8 else [0,1,0]);t/=np.linalg.norm(t);b=np.cross(nn,t);o=Vector(q[:3]+nn*4e-4);occ=0
            for d in D@np.stack([t,b,nn]):
                h=bvh.ray_cast(o,Vector(d),ao_dist)
                if h[0] is not None: occ+=1-(h[3]/ao_dist)**1.5 if h[1].dot(Vector(d))<0 else 1
            aa[i]=1-occ/rays
        ao=lerp(ao_floor,1,np.clip(aa,0,1))[ainv.ravel()]
        s.stats=(n,len(uq)); return uq[:,:3],uq[:,3:6],uq[:,6:8],ao*uq[:,8],idx.reshape(-1,3)
def srgb_img(a,name,q):
    h,w=a.shape[:2];im=bpy.data.images.new(name,w,h,alpha=False);b=np.ones((h,w,4),np.float32);b[...,:3]=a[::-1];im.pixels.foreach_set(b.ravel());p=os.path.join(HERE,'glb',name+'.jpg')
    im.filepath_raw=p;im.file_format='JPEG';im.save(filepath=p,quality=q);bpy.data.images.remove(im);return open(p,'rb').read()
def export(name,mesh,bands,H=1024,q=(88,88,80)):
    rgb,nor,arm=atlas(bands,H);p,n,uv,ao,idx=mesh.build()
    n8=np.clip(np.round(n*32767),-32767,32767)
    blobs=[p.astype('<f4').tobytes(),n.astype('<f4').tobytes(),uv.astype('<f4').tobytes(),np.c_[np.repeat(np.round(ao*255)[:,None],3,1),np.full(len(ao),255)].astype('u1').tobytes(),idx.astype('<u2').tobytes()]
    blobs+=[srgb_img(a,f'{name}_{k}',qq) for a,k,qq in((rgb,'diff',q[0]),(nor,'nor',q[1]),(arm,'arm',q[2]))]
    buf=b'';bv=[]
    for i,b in enumerate(blobs):
        buf+=b'\0'*(-len(buf)%4);d={'buffer':0,'byteOffset':len(buf),'byteLength':len(b)}
        if i<4:d['target']=34962
        elif i==4:d['target']=34963
        bv.append(d);buf+=b
    buf+=b'\0'*(-len(buf)%4);c=len(p)
    J={'asset':{'version':'2.0','generator':'strikebound weapon builder'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0,'name':name}],
     'meshes':[{'name':name,'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2,'COLOR_0':3},'indices':4,'material':0}]}],
     'accessors':[{'bufferView':0,'componentType':5126,'count':c,'type':'VEC3','min':p.astype('<f4').min(0).tolist(),'max':p.astype('<f4').max(0).tolist()},{'bufferView':1,'componentType':5126,'count':c,'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':c,'type':'VEC2'},{'bufferView':3,'componentType':5121,'normalized':True,'count':c,'type':'VEC4'},{'bufferView':4,'componentType':5123,'count':idx.size,'type':'SCALAR'}],
     'bufferViews':bv,'buffers':[{'byteLength':len(buf)}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':33071}],
     'images':[{'mimeType':'image/jpeg','name':f'{name}_{k}','bufferView':5+i} for i,k in enumerate(('diff','nor','arm'))],'textures':[{'sampler':0,'source':i} for i in range(3)],
     'materials':[{'name':name,'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicRoughnessTexture':{'index':2}},'normalTexture':{'index':1},'occlusionTexture':{'index':2}}]}
    js=json.dumps(J,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
    out=struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf
    d=os.path.join('@REPO@/public/assets/weapons',name);os.makedirs(d,exist_ok=True);open(os.path.join(d,name+'.glb'),'wb').write(out)
    print('BUILT',name,'tris',mesh.stats[0],'verts',mesh.stats[1],'KB',len(out)//1024,'jpg',[len(b)//1024 for b in blobs[5:]],'y',p[:,1].min().round(3),p[:,1].max().round(3))
# ---------- profile helpers ----------
def rnd(prof,r=.001,k=2):
    """round the corners of a (y,r) profile"""
    p=[np.array(q[:2],float) for q in prof];rad=[(q[2] if len(q)>2 else r) for q in prof];o=[p[0]]
    for i in range(1,len(p)-1):
        a,b,c=p[i-1],p[i],p[i+1];da=np.linalg.norm(a-b);dc=np.linalg.norm(c-b);rr=min(rad[i],da*.45,dc*.45)
        if rr<1e-6: o.append(b);continue
        s=b+(a-b)/da*rr;e=b+(c-b)/dc*rr
        for t in np.linspace(0,1,k+1): o.append((1-t)**2*s+2*t*(1-t)*b+t*t*e)
    o.append(p[-1]);return np.array(o)
def shaft_y(y0,y1,step,joints=()):
    ys=list(np.linspace(y0,y1,max(2,int(round((y1-y0)/step))+1)))
    for j in joints: ys+=[j-.02,j-.006,j-.0006,j+.0006,j+.006,j+.02]
    ys=np.unique(np.round([y for y in ys if y0<=y<=y1],5));return ys
def poly(n):  # rounded regular polygon radius multiplier
    def f(th):
        a=(th%(2*np.pi/n))-np.pi/n;r=np.cos(np.pi/n)/np.cos(a);return np.minimum(r/np.cos(np.pi/n),1.045)*.985
    return f
def rivet(m,band,x,y,z,r=.0045,hh=.0025,side=1,n=10,tint=1.):
    def xf(P): return np.stack([x+side*P[...,1],y+P[...,0],z+P[...,2]],-1)
    m.lathe([(-.002,r),(hh*.35,r),(hh*.75,r*.75),(hh,r*.3)],band,n,xf=xf,tint=tint,cap0=False)
def sweep(m,c,ha,hx,band,sect,hc=(),v=None,uscale=None,tint=1.,cap0=True,cap1=True,hr=()):
    """c (M,2) centreline in the (y,z) plane, ha in-plane half height, hx half thickness, sect [(a,b)...]"""
    c=np.asarray(c,float);M=len(c);t=np.gradient(c,axis=0);t/=np.linalg.norm(t,axis=1,keepdims=True);nrm=np.stack([-t[:,1],t[:,0]],1);sect=np.asarray(sect,float);N=len(sect)
    ha=np.broadcast_to(ha,(M,));hx=np.broadcast_to(hx,(M,));st=np.zeros((M,N,3))
    yz=c[:,None,:]+nrm[:,None,:]*(sect[None,:,:1]*ha[:,None,None]);st[...,1]=yz[...,0];st[...,2]=yz[...,1];st[...,0]=sect[None,:,1]*hx[:,None]
    sl=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]
    if v is None:
        d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[sect,sect[:1]],axis=0),axis=1))];v=np.abs(((d/d[-1]*2)%2)-1)
    m.loft(st,band,sl/band.Lu,v,hc=hc,cap0=cap0,cap1=cap1,tint=tint,hr=hr)
def coons(cs,ce,cb,ct,s,t):
    """cs(t) at s=0, ce(t) at s=1, cb(s) at t=0, ct(s) at t=1 -> (len(s),len(t),2)"""
    S=s[:,None,None];T=t[None,:,None];Ls=(1-S)*cs(t)[None]+S*ce(t)[None];Lt=(1-T)*cb(s)[:,None]+T*ct(s)[:,None]
    P00,P01,P10,P11=cs(np.array([0.]))[0],cs(np.array([1.]))[0],ce(np.array([0.]))[0],ce(np.array([1.]))[0]
    return Ls+Lt-((1-S)*(1-T)*P00+(1-S)*T*P01+S*(1-T)*P10+S*T*P11)
def bez(*p):
    p=np.array(p,float)
    def f(t):
        q=[np.broadcast_to(x,(len(t),2)) for x in p];T=t[:,None]
        while len(q)>1:q=[q[i]*(1-T)+q[i+1]*T for i in range(len(q)-1)]
        return q[0]
    return f
def axeblade(m,band,cs,ce,cb,ct,h0,h1,hb,bev,W_,Tn=26,tint=1.):
    """plate from socket (s=0) to edge (s=1); h0/h1 half thickness at socket / before the bevel, hb at the edge, bev = bevel start in s"""
    s=np.r_[np.linspace(0,bev,9),np.linspace(bev,1,5)[1:]];t0=np.linspace(0,1,Tn);t=np.r_[0,.012,t0[1:-1],.988,1.]
    G=coons(cs,ce,cb,ct,s,t);h=np.where(s<=bev,lerp(h0,h1,s/bev),lerp(h1,hb,(s-bev)/(1-bev)))
    rim=np.ones(len(t));rim[[0,-1]]=.62
    n=len(t);st=np.zeros((len(s),2*n,3))
    st[:,:n,1:]=G;st[:,n:,1:]=G[:,::-1];st[:,:n,0]=h[:,None]*rim;st[:,n:,0]=-h[:,None]*rim[::-1]
    ed=np.r_[0,np.cumsum(np.linalg.norm(np.diff(G[-1],axis=0),axis=1))];dist=np.linalg.norm(G-G[-1:],axis=2)
    ue=np.c_[G[...,0],G[:,::-1,0],G[:,:1,0]]/band.Lu;d=np.c_[dist,dist[:,::-1],dist[:,:1]]/W_
    m.loft(st,band,np.broadcast_to(ue,(len(s),2*n+1)),np.clip(d,0,1),hc=(n-1,n,2*n-1,0),hr=(8,),cap1=False,tint=tint)
    return G
