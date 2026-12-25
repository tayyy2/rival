"""Extra tools for the western fighters: spring bones, sculpted (SDF) parts, feathers, hair, fur, capes, painted skin."""
import sew
from suit import *
from mathutils import Quaternion
TMP=S+'/west/tmp'; import os; os.makedirs(TMP,exist_ok=True)
_Fighter=sew.Fighter; PREP=[None]
def _mk(m):
    f=_Fighter(m); 
    if PREP[0]: PREP[0](f)
    return f
sew.Fighter=_mk
V3=lambda *a:np.array(a,float)
def unit(v): return nm(np.asarray(v,float))
def rot(axis,deg): return np.array(Matrix.Rotation(math.radians(deg),3,Vector(axis)))
def rekd(fg):
    fg.used=np.unique(np.concatenate([fg.F['body'],fg.F['head']])); fg.kd=KDTree(len(fg.used)); [fg.kd.insert(fg.P[i],int(i)) for i in fg.used]; fg.kd.balance()
def cut_head(fg,pred,which=('head',)):
    for n in which:
        if n in fg.F: F=fg.F[n]; fg.F[n]=F[~pred(fg.P[F].mean(1))]
    rekd(fg)
def graft_head(fg,name,scale=1.,off=(0,0,0),zcut=None):
    """Puts the head of another scan on this body (same skeleton)."""
    o=_Fighter(name); g=o.g; j=fg.g.j; n0=len(fg.P); A,B=o.J['Head'],fg.J['Head']; P=(o.P-A)*scale+B+np.array(off); mp=[fg.bi.get(n,fg.bi['Head']) for n in o.names]; mp=np.array(mp)
    fg.P=np.concatenate([fg.P,P]); fg.N=np.concatenate([fg.N,o.N]); fg.UV=np.concatenate([fg.UV,o.UV]); fg.JO=np.concatenate([fg.JO,mp[o.JO]]); fg.WE=np.concatenate([fg.WE,o.WE])
    W=np.zeros((len(P),fg.WD.shape[1])); np.add.at(W.T,mp,o.WD.T); fg.WD=np.concatenate([fg.WD,W])
    ni,nt,ns,nmz=len(j.setdefault('images',[])),len(j.setdefault('textures',[])),len(j.setdefault('samplers',[])),len(j['materials'])
    for im in g.j['images']: bv=g.j['bufferViews'][im['bufferView']]; q=bv.get('byteOffset',0); j['images'].append({'mimeType':im['mimeType'],'_raw':g.bin[q:q+bv['byteLength']]})
    j['samplers']+=g.j.get('samplers',[])
    for t in g.j['textures']:
        t=dict(t)
        if 'source' in t: t['source']+=ni
        if 'sampler' in t: t['sampler']+=ns
        if 'extensions' in t: t['extensions']={k:{**v,'source':v['source']+ni} for k,v in t['extensions'].items()}
        j['textures'].append(t)
    for m in g.j['materials']:
        m=json.loads(json.dumps(m)); p=m.get('pbrMetallicRoughness',{})
        for h in (p,m):
            for k,v in h.items():
                if k.endswith('Texture'): v['index']+=nt
        j['materials'].append(m)
    j['extensionsUsed']=sorted(set(j.get('extensionsUsed',[])+g.j.get('extensionsUsed',[])))
    for n in ('head','opacity'):
        fg.F.pop(n,None)
        if n in o.F: 
            F=o.F[n]+n0
            if zcut is not None: F=F[fg.P[F].mean(1)[:,2]>zcut]
            fg.F[n]=F; fg.mat[n]=o.mat[n]+nmz
    fg.J['Head']=B; rekd(fg)
def muscle(fg,k=1.18,neck=1.12,legs=1.05,forearm=None,chest=1.0):
    """Swells arms, shoulders, chest and neck of the base body around their bones."""
    J=fg.J; P=fg.P
    for S_,sd in (('L',1),('R',-1)):
        a,b,c=[J[S_+'_'+x] for x in ('UpperArm','Forearm','Hand')]
        for p,q,w,kk in ((a,b,fg.grp([S_+'_UpperArm'])+.55*fg.grp([S_+'_Clavicle']),k),(b,c,fg.grp([S_+'_Forearm']),forearm or 1+(k-1)*.8)):
            d=q-p; t=((P-p)@d)/(d@d); ax=p+np.clip(t,0,1)[:,None]*d; fall=1-.75*sm(.75,1.02,t) if kk==(forearm or 1+(k-1)*.8) else 1.
            P=P+(P-ax)*((kk-1)*np.clip(w,0,1)*fall)[:,None]
        h,kn,f=[J[S_+'_'+x] for x in ('Thigh','Calf','Foot')]; w=fg.grp([S_+'_Thigh',S_+'_Calf']); d=f-h; t=((P-h)@d)/(d@d); ax=h+np.clip(t,0,1)[:,None]*d; P=P+(P-ax)*((legs-1)*w*sm(.0,.2,t)*(1-sm(.8,1,t)))[:,None]
    w=fg.grp(['Neck'])*.9; c=J['Neck']; P=P+(P-[0,c[1],0])*[1,1,0]*((neck-1)*w)[:,None]
    if chest!=1: w=fg.grp(['Spine1','Spine2','Clavicle']); P=P+(P-[0,J['Spine2'][1],0])*[1,1.2,0]*((chest-1)*w)[:,None]
    fg.P=P; rekd(fg)
# ---------------------------------------------------------------- meshes
def tris(F): 
    o=[]
    for p in F:
        for k in range(1,len(p)-1): o.append((p[0],p[k],p[k+1]))
    return np.array(o,int)
def gridm(P,closed=False,u=(0,1),v=(0,1)):
    """P[nv][nu][3] -> V,F,uv (uv normalised to the given ranges)."""
    P=np.asarray(P,float)
    if closed: P=np.concatenate([P,P[:,:1]],1)
    nv,nu=P.shape[:2]; i=np.arange(nv-1)[:,None]*nu+np.arange(nu-1)[None]; i=i.ravel(); F=np.concatenate([np.c_[i,i+1,i+nu+1],np.c_[i,i+nu+1,i+nu]]); U,V_=np.meshgrid(np.linspace(*u,nu),np.linspace(*v,nv)); return P.reshape(-1,3),F,np.c_[U.ravel(),V_.ravel()]
def metres(P,closed=False):
    P=np.asarray(P,float); P=np.concatenate([P,P[:,:1]],1) if closed else P; du=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=2).mean(0))]; dv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1))]; U,V_=np.meshgrid(du,dv); return np.c_[U.ravel(),V_.ravel()]
def facing(V,F,ref):
    """Flips the triangles so that they look along ref (vector or (n,3) per face or centre point tuple)."""
    n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); c=V[F].mean(1); r=c-np.array(ref[1]) if isinstance(ref,tuple) else np.broadcast_to(np.asarray(ref,float),c.shape); return F[:,::-1] if (n*r).sum()<0 else F
def join(*ms):
    V=[];F=[];U=[];o=0
    for m in ms: V.append(m[0]);F.append(np.asarray(m[1])+o);U.append(m[2] if len(m)>2 and m[2] is not None else np.zeros((len(m[0]),2)));o+=len(m[0])
    return np.concatenate(V),np.concatenate(F),np.concatenate(U)
def slab(P,th,out,edge=.35):
    """Thick curved plate from an outer grid; the rim is bevelled."""
    P=np.asarray(P,float); nv,nu=P.shape[:2]; du=np.gradient(P,axis=1);dv=np.gradient(P,axis=0); N=nm(np.cross(du,dv)); r=np.asarray(out,float); r=P-r[0] if isinstance(out,tuple) else np.broadcast_to(r,P.shape); 
    if (N*r).sum()<0: N=-N
    V,F,uv=gridm(P); F=facing(V,F,N.reshape(-1,3)[F].mean(1)); m=metres(P); I=P-N*th; V2,F2,_=gridm(I); F2=facing(V2,F2,-N.reshape(-1,3)[F2].mean(1))
    b=np.r_[np.arange(nu),np.arange(1,nv)*nu+nu-1,(nv-1)*nu+np.arange(nu-2,-1,-1),np.arange(nv-2,0,-1)*nu]; n=len(V); k=np.arange(len(b)); a,c=b,np.roll(b,-1); F3=np.concatenate([np.c_[a,c,c+n],np.c_[a,c+n,a+n]]); V=np.concatenate([V,V2]); ctr=P.mean((0,1)); 
    e=np.cross(V[F3[:,1]]-V[F3[:,0]],V[F3[:,2]]-V[F3[:,0]]); 
    if (e*(V[F3].mean(1)-ctr)).sum()<0: F3=F3[:,::-1]
    return V,np.concatenate([F,F2,F3]),np.concatenate([m,m])
def frames(P):
    P=np.asarray(P,float); T=nm(np.gradient(P,axis=0)); U=[];prev=None
    for t in T:
        u=np.cross(t,[0,0,1.]) if prev is None else prev-t*(prev@t); u=u if np.linalg.norm(u)>1e-4 else np.cross(t,[1.,0,0]); prev=unit(u); U.append(prev)
    U=np.array(U); return T,U,np.cross(T,U)
def tube(P,r,n=8,cap=True,sx=1.,sy=1.,phase=0.,tw=0.,prof=None,uv=None):
    """Swept tube; r scalar or per point; prof(angle)->radius factor."""
    P=np.asarray(P,float); r=np.broadcast_to(r,(len(P),)); T,U,W=frames(P); a=np.arange(n)/n*2*np.pi+phase; k=prof(a) if prof else np.ones(n); R=[]
    for i in range(len(P)): aa=a+tw*i; R.append(P[i]+np.outer(np.cos(aa)*k*r[i]*sx,U[i])+np.outer(np.sin(aa)*k*r[i]*sy,W[i]))
    R=np.array(R); V,F,q=gridm(R,True); F=facing(V,F,np.repeat(P,n+1,0)[F].mean(1)*-1+V[F].mean(1)); m=metres(R,True) if uv is None else np.c_[uv[0]+q[:,0]*(uv[1]-uv[0]),uv[2]+q[:,1]*(uv[3]-uv[2])]
    if cap:
        for e,i in ((0,0),(len(P)-1,-1)):
            c=len(V); b=e*(n+1)+np.arange(n); V=np.r_[V,P[e:e+1]+T[e:e+1]*(r[e]*.0)]; m=np.r_[m,m[b[:1]]]; f=np.c_[np.full(n,c),b,b+1]; F=np.r_[F,facing(V,f,-T[e] if i==0 else T[e])]
    return V,F,m
def horn(P,r0,r1=.002,n=10,rings=0,amp=.05,**k):
    P=np.asarray(P,float); t=np.linspace(0,1,len(P)); r=r0+(r1-r0)*t**.85
    if rings: r=r*(1+amp*np.abs(np.sin(t*np.pi*rings))*(1-t*.8))
    return tube(P,r,n,**k)
def bez(*p,n=12):
    p=[np.array(x,float) for x in p]; o=[]
    for t in np.linspace(0,1,n):
        q=p
        while len(q)>1: q=[q[i]*(1-t)+q[i+1]*t for i in range(len(q)-1)]
        o.append(q[0])
    return np.array(o)
def lathe(prof,n=24,o=(0,0,0),ax=(0,0,1),cap=False):
    """prof: [(radius,height)...]"""
    q=np.array(Vector((0,0,1)).rotation_difference(Vector(unit(ax))).to_matrix()); a=np.arange(n)/n*2*np.pi; R=np.array([np.c_[np.cos(a)*r,np.sin(a)*r,np.full(n,z)] for r,z in prof])@q.T+np.array(o); V,F,_=gridm(R,True); V0=(V-np.array(o))@q; p=np.array(prof); s_=np.gradient(p,axis=0); no=np.repeat(np.c_[s_[:,1],-s_[:,0]],n+1,0); rr=np.hypot(V0[:,0],V0[:,1])+1e-9; ref=np.c_[V0[:,0]/rr*no[:,0],V0[:,1]/rr*no[:,0],no[:,1]]@q.T; F=facing(V,F,ref[F].mean(1)); 
    if (np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])*(V[F].mean(1)-V.mean(0))).sum()<0: F=F[:,::-1]
    return V,F,metres(R,True)
def ball(o,r,n=10,sq=(1,1,1)): 
    t=np.linspace(0.02,np.pi-.02,max(5,n//2+2)); m=lathe([(math.sin(x),-math.cos(x)) for x in t],n); return m[0]*r*np.array(sq)+np.array(o),m[1],m[2]*r
def place(m,o,along,normal,scale=1.):
    """Local (x side, y along, z normal) -> world."""
    y=unit(along); z=np.asarray(normal,float); z=unit(z-y*(z@y)); x=np.cross(y,z); R=np.stack([x,y,z],1); return (m[0]*scale)@R.T+np.array(o),m[1],m[2]
def featherm(L,W,rows=10,cols=5,camber=.16,curve=.0,tip=.30,base=.30,sweep=0.,th=0.):
    """One metal feather from the origin along +y; curve bends it towards -z, sweep towards +x."""
    t=np.r_[0,np.linspace(.03,1,rows-1)**.95]; w=np.interp(t,[0,.05,.35,1-tip,1-tip*.45,1-tip*.12,1],[base*.6,base,.92,1,.80,.40,.03]); P=[]
    for i,q in enumerate(t):
        x=np.linspace(-1,1,cols); a=np.abs(x); P.append(np.c_[x*w[i]*W/2+sweep*L*q*q,np.full(cols,q*L)-a**1.6*W*.10*(1-q),-(a**1.7)*W*camber*(.5+.5*w[i])-curve*L*q*q+(a<.01)*W*.03])
    V,F,uv=gridm(np.array(P),u=(2.,3.),v=(.0,.995)); F=facing(V,F,[0,0,1.]); 
    if th: V2=V-[0,0,th]; F=np.r_[F,F[:,::-1]+len(V)]; V=np.r_[V,V2]; uv=np.r_[uv,uv]
    return V,F,uv
# ---------------------------------------------------------------- signed distance sculpting
def sU(a,b,k=.01): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def sS(a,b,k=.004): return -sU(-a,b,k)      # a without b
def sI(a,b,k=.004): return -sU(-a,-b,k)
def ell(P,c,r): q=(P-np.array(c)); r=np.array(r,float); k0=np.linalg.norm(q/r,axis=1); k1=np.linalg.norm(q/(r*r),axis=1); return k0*(k0-1)/np.maximum(k1,1e-9)
def cap_(P,a,b,ra,rb=None):
    a=np.array(a,float);b=np.array(b,float); rb=ra if rb is None else rb; d=b-a; t=np.clip(((P-a)@d)/(d@d),0,1); return np.linalg.norm(P-a-t[:,None]*d,axis=1)-(ra+(rb-ra)*t)
def path_(P,pts,rs,k=.004):
    d=None; rs=np.broadcast_to(rs,(len(pts),))
    for i in range(len(pts)-1): q=cap_(P,pts[i],pts[i+1],rs[i],rs[i+1]); d=q if d is None else sU(d,q,k)
    return d
def box_(P,c,h,r=0.,R=None):
    q=P-np.array(c); q=q@R if R is not None else q; q=np.abs(q)-(np.array(h)-r); return np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0)-r
def mirror(f): return lambda P: f(P*[1,1,1.]*0+np.c_[np.abs(P[:,0]),P[:,1:]])
def iso(f,lo,hi,h=.004,target=6000,it=3,name='iso'):
    """Surface nets mesh of f<0, relaxed onto the surface and reduced."""
    ax=[np.arange(a,b+h,h) for a,b in zip(lo,hi)]; n=[len(a) for a in ax]; D=np.zeros(n,np.float32); YZ=np.stack(np.meshgrid(ax[1],ax[2],indexing='ij'),-1).reshape(-1,2); step=max(1,int(250000/len(YZ)))
    for i in range(0,n[0],step): xs=ax[0][i:i+step]; P=np.c_[np.repeat(xs,len(YZ)),np.tile(YZ,(len(xs),1))]; D[i:i+step]=f(P).reshape(len(xs),n[1],n[2])
    D[0]=D[-1]=1;D[:,0]=D[:,-1]=1;D[:,:,0]=D[:,:,-1]=1; I=D<0; co_=[(a,b,c) for a in (0,1) for b in (0,1) for c in (0,1)]; C=np.zeros([k-1 for k in n],np.int8)
    for a,b,c in co_: C+=I[a:n[0]-1+a,b:n[1]-1+b,c:n[2]-1+c]
    act=np.argwhere((C>0)&(C<8)); vid=np.full(C.shape,-1,np.int64); vid[tuple(act.T)]=np.arange(len(act)); acc=np.zeros((len(act),3)); cnt=np.zeros(len(act))
    for a in co_:
        for b in co_:
            if sum(b)-sum(a)!=1 or any(q<p for p,q in zip(a,b)): continue
            da=D[tuple((act+a).T)];db=D[tuple((act+b).T)]; m=(da<0)!=(db<0); t=(da/(da-db+1e-20))[m][:,None]; acc[m]+=np.array(a)+(np.array(b)-np.array(a))*t; cnt[m]+=1
    V=np.array(lo)+(act+acc/cnt[:,None])*h; F=[]
    for k in range(3):
        o=[0,0,0];o[k]=1; A=I[:n[0]-o[0],:n[1]-o[1],:n[2]-o[2]];B=I[o[0]:,o[1]:,o[2]:]; e=np.argwhere(A!=B); u,w=[(1,2),(2,0),(0,1)][k]; e=e[(e[:,u]>0)&(e[:,w]>0)]; inn=A[tuple(e.T)]; du=np.zeros(3,int);du[u]=1;dw=np.zeros(3,int);dw[w]=1; q=np.stack([vid[tuple((e-du-dw).T)],vid[tuple((e-dw).T)],vid[tuple(e.T)],vid[tuple((e-du).T)]],1); q=np.where(inn[:,None],q,q[:,::-1]); F.append(q[(q>=0).all(1)])
    F=np.concatenate(F); 
    def grad(X,e=.0008): return np.stack([(f(X+d)-f(X-d))/(2*e) for d in np.eye(3)*e],1)
    def snap(X):
        g=grad(X); l2=np.maximum((g*g).sum(1),.05); s_=f(X)/l2; return X-np.clip(s_,-h,h)[:,None]*g
    for _ in range(it): V=snap(V)
    o=mesh_obj(name,V,F); nt=len(F)*2
    if target and nt>target: m=o.modifiers.new('d','DECIMATE'); m.ratio=target/nt; apply(o); setco(o,snap(co(o)))
    V=co(o); T=tris(polys(o)); bpy.data.objects.remove(o); print(name,nt,'->',len(T)); return V,T,None
# ---------------------------------------------------------------- tailor with bones
class WT(Tailor):
    fmat={'steel':'silver'}; smat={}
    def __init__(s,cls,model,prep=None,**k):
        PREP[0]=prep; Tailor.__init__(s,cls,model,**k); PREP[0]=None; s.newb=[]; s.img={}; s.headkeep=None; s.maxtex={}
    # bones
    def bone(s,name,pos,parent,R=None,joint=True):
        fg=s.f; pos=np.array(pos,float); fg.J[name]=pos
        if joint: fg.bi[name]=len(fg.names); fg.names.append(name); fg.WD=np.c_[fg.WD,np.zeros(len(fg.P))]
        s.newb.append(dict(n=name,p=parent,pos=pos,R=np.eye(3) if R is None else np.array(R,float),j=joint)); return name
    def chain(s,name,pts,parent):
        for i,p in enumerate(pts[:-1]): s.bone(f'dyn_{name}_{i}',p,parent if i==0 else f'dyn_{name}_{i-1}')
        s.bone(f'dyn_{name}_end',pts[-1],f'dyn_{name}_{len(pts)-2}',joint=False); return [f'dyn_{name}_{i}' for i in range(len(pts)-1)]
    def one(s,spec):
        """'Head' or {'Head':.5,'Neck':.5} -> weight row"""
        w=np.zeros(len(s.f.names)); 
        for k,v in ({spec:1.} if isinstance(spec,str) else spec).items(): w[s.f.bi[k]]+=v
        return w/w.sum()
    def along(s,bones,t,parent=None,fade=0.):
        """Weights along a chain for parameter t 0..1 (root..tip); optional share for the parent near the root."""
        n=len(bones); W=np.zeros((len(t),len(s.f.names))); x=np.clip(np.asarray(t,float)*n-.5,0,n-1); i=np.minimum(x.astype(int),max(n-2,0)); f=x-i; k=np.arange(len(t)); b=np.array([s.f.bi[q] for q in bones]); np.add.at(W,(k,b[i]),1-f); np.add.at(W,(k,b[np.minimum(i+1,n-1)]),f)
        if parent: g=np.clip(1-np.asarray(t)/max(fade,1e-6),0,1); W=W*(1-g)[:,None]+s.one(parent)[None]*g[:,None]
        return W
    def pad(s,W): W=np.asarray(W,float); n=len(s.f.names); return W if W.shape[1]==n else np.c_[W,np.zeros((len(W),n-W.shape[1]))]
    # registering geometry
    def addm(s,m,mat,W,uv='own',hard=40,tint=None,nrm=None,ao=.24,occ=True,bake=True,scale=1.,smooth=4,only=None):
        V,F=np.asarray(m[0],float),np.asarray(m[1],int); n=len(V); uvv=m[2] if len(m)>2 else None
        if isinstance(uvv,np.ndarray) and len(uvv) and uvv[:,0].min()>=1.999 and uvv[:,0].max()<=3.001: uvv=uvv-[2,0]; mat=s.fmat.get(mat,mat); uv='own'
        else: mat=s.smat.get(mat,mat)
        fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); a=np.linalg.norm(fn,axis=1); ok=a>1e-12; F=F[ok];fn=fn[ok]; fh=nm(fn)
        if isinstance(W,(str,dict)): W=np.tile(s.one(W),(n,1))
        elif W is None: W=weights(s.f,V,np.concatenate([F[:,:2],F[:,1:]]),smooth,only=only)
        else: W=np.asarray(W,float); W=np.tile(W,(n,1)) if W.ndim==1 else W
        c=F.ravel(); fi=np.repeat(np.arange(len(F)),3); 
        if nrm is None:
            # weld positions so that seams of closed grids shade smoothly
            _,wv=np.unique(np.round(V,6),axis=0,return_inverse=True); cv=wv.ravel()[c]; o=np.argsort(cv,kind='stable'); st=np.r_[0,np.flatnonzero(np.diff(cv[o]))+1]; cn=np.diff(np.r_[st,len(o)]); gs=np.repeat(st,cn); gc=np.repeat(cn,cn); pos=np.arange(len(o))-gs; N=np.zeros((len(c),3)); th=math.cos(math.radians(hard)); me=fi[o]
            for k in range(min(int(cn.max()),40)): q=me[gs+(pos+k)%gc]; w=((fh[q]*fh[me]).sum(1)>th)&(k<gc); N[o]+=fn[q]*w[:,None]
            N=nm(N)
        else: N=np.asarray(nrm)[c]
        if uv=='cube' or uvv is None: ax=np.abs(fh).argmax(1)[fi]; X=V[c]; U=np.where((ax==0)[:,None],X[:,[1,2]],np.where((ax==1)[:,None],X[:,[0,2]],X[:,[0,1]]))
        else: U=np.asarray(uvv)[c]
        U=U*scale; key=np.c_[c,np.round(N*60).astype(int),np.round(U*4096).astype(int)]; _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); vi=c[ix]; T=np.ones((len(vi),3))
        if tint is not None and np.ndim(tint)==0: tint=np.full(n,float(tint))
        if tint is not None: t=np.asarray(tint,float); t=np.broadcast_to(t,(n,3)) if t.ndim==1 and len(t)==3 and n!=3 else (np.repeat(t[:,None],3,1) if t.ndim==1 else t); T=t[vi]
        s.f.parts.append({'mat':mat,'P':V[vi],'N':N[ix],'UV':U[ix],'W':W[vi],'F':inv.reshape(-1,3),'C':np.ones(len(vi)),'T':T,'ao':ao,'occ':occ,'bake':bake})
    def outer(s,noarm=False,mats=None):
        """Same as Tailor.outer, but hair and fur cards do not count."""
        key=(len(s.f.parts),noarm)
        if getattr(s,'_ok',None)!=key:
            al=s.f.parts; s.f.parts=[p for p in al if p.get('occ',True)]; k=getattr(s,'_ok',None); s._ok=None
            try: Tailor.outer(s,noarm)
            finally: s.f.parts=al
            s._ok=key
        return s._t
    def rel(s,V,sel,f): pass
    # surfaces ------------------------------------------------------------
    def relief(s,sel,off,disp=None,smooth=12,mat='steel',tris_=7000,hem=.012,clear=True,hard=38,uv='cube',W=None,post=None,rim=None,**k):
        """Body-hugging plate or cloth with sculpted relief: disp(V,N)->metres."""
        o=s.shell(sel,off,smooth)
        if clear: s.clear(o,.004,.05)
        if post is not None: setco(o,post(co(o)))
        if disp is not None: V=co(o); N=norms(o); d=disp(V,N); setco(o,V+N*d[:,None])
        if rim: 
            for L in loops(o):
                if len(L)>14: s.addm(tubering(L[::max(1,len(L)//rim[2] if len(rim)>2 else 2)],rim[1],5),rim[0],None,uv='cube',only=k.get('only'))
        t=bvh(o); s.hem(o,hem); s.decimate(o,tris_); m=(co(o),tris(polys(o)),None); bpy.data.objects.remove(o); s.addm(m,mat,W,uv=uv,hard=hard,**k); return t
    def snap(s,p,tree=None,off=0.,sign=None):
        h=(tree or s.outer(True)).find_nearest(Vector(p)); q=np.array(h[0]);n=np.array(h[1]); r=np.array(p)-q; n=n if (r@n>=0 or sign is None) else -n; return q+n*off,n
    def cast(s,o,d,far=1.,tree=None):
        h=(tree or s.outer(True)).ray_cast(Vector(o),Vector(unit(d)),far); return None if h[0] is None else (np.array(h[0]),np.array(h[1]))
    def ring(s,z,n=72,c=None,off=.0,tree=None,noarm=True,lim=.34,sm_=2):
        """Points around the torso at height z, just outside everything worn (angle 0 = front, + = left)."""
        t=tree or s.outer(noarm); c=V3(0,s.J['Spine'][1] if z>1 else s.J['Pelvis'][1],z) if c is None else c; a=np.arange(n)/n*2*np.pi; r=np.array([s.far(c,V3(math.sin(x),-math.cos(x),0),lim,tree=t) or np.nan for x in a]); ok=~np.isnan(r); r=np.interp(np.arange(n),np.arange(n)[ok],r[ok],period=n)
        for _ in range(sm_): r=np.maximum(r,(np.roll(r,1)+np.roll(r,-1))/2)
        return a,r+off,c
    def strapband(s,rings,mat,th=.004,uv='own',W=None,scale=1.,ao=.24):
        """Belt from ring() rows (top to bottom) with rolled-in edges."""
        P=np.array(rings); c=P.mean((0,1)); i0=P[0]+(c*[1,1,0]+P[0]*[0,0,1]-P[0])*.05; i1=P[-1]+(c*[1,1,0]+P[-1]*[0,0,1]-P[-1])*.05; Q=np.concatenate([[i0],P,[i1]]); V,F,_=gridm(Q,True); F=facing(V,F,V[F].mean(1)*[1,1,0]-c*[1,1,0]); m=metres(Q,True); s.addm((V,F,m),mat,W,scale=scale,ao=ao)
    # hair ------------------------------------------------------------------
    def cards(s,paths,width,nrm,mat,W,col=1,tint=None,cup=.18,root=.55,taper=.35,cols=3,jitter=None,vspan=(0,1),rs=None):
        """Bundles of strands: paths (k,m,3), width scalar/(k,), nrm (k,m,3) outward normals. W: spec or function(points,k index)->rows."""
        P=np.asarray(paths,float); K,M=P.shape[:2]; width=np.broadcast_to(width,(K,)); T=np.gradient(P,axis=1); T=nm(T); N=np.asarray(nrm,float); N=nm(N-T*(N*T).sum(2,keepdims=True)); B=np.cross(T,N); rs=rs or np.random.RandomState(4)
        if jitter is not None: a=jitter*(rs.rand(K)*2-1); c_,s_=np.cos(a)[:,None,None],np.sin(a)[:,None,None]; N,B=N*c_+B*s_,B*c_-N*s_
        t=np.linspace(0,1,M); x=np.linspace(-1,1,cols); wv=width[:,None]*np.interp(t,[0,.25,.7,1],[root,1,1-.3*taper,1-taper]); X=P[:,:,None]+B[:,:,None]*(x[None,None,:,None]*wv[:,:,None,None]/2)-N[:,:,None]*((x**2)[None,None,:,None]*wv[:,:,None,None]*cup)
        col=np.broadcast_to(col,(K,)); lo=.004;  u=(col[:,None]+lo*4+(1-lo*8)*(x[None]*.5+.5))/4; fl=rs.rand(K)<.5; u=np.where(fl[:,None],u[:,::-1],u); U=np.broadcast_to(u[:,None],(K,M,cols)); Vv=np.broadcast_to((vspan[0]+(vspan[1]-vspan[0])*t)[None,:,None],(K,M,cols))
        i=(np.arange(M-1)[:,None]*cols+np.arange(cols-1)[None]).ravel(); f=np.concatenate([np.c_[i,i+1,i+cols+1],np.c_[i,i+cols+1,i+cols]]); F=(f[None]+np.arange(K)[:,None,None]*M*cols).reshape(-1,3); V=X.reshape(-1,3); NN=nm(N[:,:,None]*1.+B[:,:,None]*(x[None,None,:,None]*.55)).reshape(-1,3); F=facing(V,F,NN[F].mean(1))
        tt=np.ones((K,M)) if tint is None else np.broadcast_to(tint,(K,M)) if np.ndim(tint)<3 else np.asarray(tint); tt=np.repeat(tt[:,:,None],cols,2).reshape(-1) if tt.ndim==2 else np.repeat(tt[:,:,None],cols,2).reshape(-1,3)
        if callable(W): w=W(P); W=np.repeat(w.reshape(K,M,1,-1),cols,2).reshape(len(V),-1)
        s.addm((V,F,np.c_[U.reshape(-1),Vv.reshape(-1)]),mat,W,nrm=NN,tint=tt,occ=False,bake=False)
    def march(s,roots,d0,length,steps,tree,off,flow=None,grav=.35,stiff=.75,noise=.0,seed=1,sign_c=None):
        """Grows strands over a surface: they keep off distance, follow flow(p) and gravity. Returns paths, normals."""
        rs=np.random.RandomState(seed); K=len(roots); P=np.zeros((K,steps,3)); N=np.zeros((K,steps,3)); length=np.broadcast_to(length,(K,)); off=np.broadcast_to(off,(K,))
        for k in range(K):
            p=np.array(roots[k],float); d=unit(d0[k]); h=length[k]/(steps-1); w=rs.randn(3)*noise
            for i in range(steps):
                q=tree.find_nearest(Vector(p)); a=np.array(q[0]);n=np.array(q[1]); r=p-a; di=np.linalg.norm(r); inside=r@n<0; o=off[k]*min(1,.35+i*.33)
                nn=unit(r) if di>1e-5 and not inside else n
                if inside or di<o: p=a+(n if inside or di<1e-5 else nn)*o; d=unit(d-nn*min(0,d@nn))
                P[k,i]=p;N[k,i]=nn if di<.05 or inside else unit(nn+0*n)
                f=flow(p,k) if flow is not None else np.zeros(3); d=unit(d*stiff+f*(1-stiff)+V3(0,0,-grav)*(1-stiff)+w*.1); p=p+d*h
        for _ in range(2): P[:,1:-1]=(P[:,:-2]+2*P[:,1:-1]+P[:,2:])/4
        return P,N
    def braid(s,path,r,mat,W,turns=9,flat=.75,n=7,tint=1.,per=9,tip=.45,tail=.0,rs=None):
        """Three real interlocking strands along a path. W(points)->rows or spec."""
        path=np.asarray(path,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]; m=int(turns*per)+1; t=np.linspace(0,1,m); C=np.stack([np.interp(t*L[-1],L,path[:,k]) for k in range(3)],1); 
        for _ in range(3): C[1:-1]=(C[:-2]+2*C[1:-1]+C[2:])/4
        return s._braid(C,t,r,mat,W,turns,flat,n,tint,tip)
    side=None
    def _braid(s,C,t,r,mat,W,turns,flat,n,tint,tip):
        T=nm(np.gradient(C,axis=0)); ref=np.array(s.side if s.side is not None else [1.,0,0]); U=nm(ref-T*(T@ref)[:,None]); Q=np.cross(T,U); rr=r*np.interp(t,[0,.06,.8,1],[.8,1,.85,tip])
        for k in range(3):
            a=2*np.pi*(t*turns+k/3); P=C+U*(np.sin(a)*rr*.62)[:,None]+Q*(np.sin(2*a)*rr*.34)[:,None]; TT,_,_=frames(P); u=nm(U-TT*(TT*U).sum(1,keepdims=True)); q=np.cross(TT,u); an=np.arange(n)/n*2*np.pi
            R=P[:,None]+u[:,None]*(np.cos(an)[None,:,None]*rr[:,None,None]*.56)+q[:,None]*(np.sin(an)[None,:,None]*rr[:,None,None]*.56*flat); V,F,uv=gridm(R,True); F=facing(V,F,V[F].mean(1)-np.repeat(P,n+1,0)[F].mean(1)); L=np.linspace(0,1,len(t)); tri=np.abs(((L*turns*.45+k*.37)%2)-1); uv=np.c_[.012+.226*np.tile(np.r_[np.arange(n),n]/n,len(t)),.03+.9*np.repeat(tri,n+1)]
            z=(np.repeat(np.sin(2*a),n+1)*.5+.5)*(np.repeat(s.braid_out,n+1) if False else 1); dist=np.linalg.norm(V-np.repeat(C,n+1,0),axis=1)/np.repeat(rr,n+1); tn=tint*np.clip(.35+.75*sm(.25,1.0,dist),0,1.05)
            s.addm((V,F,uv),mat,W(V) if callable(W) else W,tint=np.clip(tn,0,1),hard=80,occ=True,bake=False)
    def ringm(s,c,ax,r,th,h,mat,W,n=16): s.addm(lathe([(r,-h/2),(r+th*.8,-h/2),(r+th,-h/4),(r+th,h/4),(r+th*.8,h/2),(r,h/2)],n,c,ax),mat,W,hard=35)
    def fur(s,P,N,flow,L,wid,mat,W,rs=None,tint=(.42,1.),segs=4,lift=.55,col=3,bend=.6,jitter=.5):
        """Tufts rooted at P with normals N leaning into flow (vector or (n,3))."""
        rs=rs or np.random.RandomState(8); K=len(P); L=np.broadcast_to(L,(K,))*(.7+.6*rs.rand(K)); fl=np.broadcast_to(np.asarray(flow,float),(K,3)); d=nm(N*lift+fl*(1-lift)+rs.randn(K,3)*.16); e=nm(fl+[0,0,-.25]+N*.10+rs.randn(K,3)*.10); X=[];p=P-N*.006; h=(L/(segs-1))[:,None]
        for i in range(segs): X.append(p); q=nm(d*(1-bend*i/(segs-1))+e*bend*i/(segs-1)); p=p+q*h
        X=np.stack(X,1); NN=np.repeat((nm(N+ [0,0,.15]))[:,None],segs,1); t=np.linspace(0,1,segs); g=(tint[0]+(tint[1]-tint[0])*t**.8)[None]*(.8+.25*rs.rand(K))[:,None]; s.cards(X,np.broadcast_to(wid,(K,))*(.75+.5*rs.rand(K)),NN,mat,(lambda Q:np.repeat(W[:,None],segs,1)) if isinstance(W,np.ndarray) and W.ndim==2 else W,col=col,tint=np.clip(g,0,1),root=.8,taper=.15,jitter=jitter,cols=3 if segs>3 else 2,cup=.12,rs=rs)
    # hanging cloth ---------------------------------------------------------
    def hang(s,name,P,mat,parent,chains=1,nb=4,back=None,th=.0035,uv='own',tint=None,wfade=0.,out=(0,-1,0),scale=1.,hard=60,add=True,ends=None,mix=0.):
        """Sheet P[nv][nu] (top row first) carried by parallel spring chains. parent: bone or list per chain."""
        P=np.asarray(P,float); nv,nu=P.shape[:2]; us=(np.arange(chains)+.5)/chains if chains>1 else np.array([.5]); t=np.linspace(0,1,nv); cs=[]; par=[parent]*chains if isinstance(parent,str) else parent
        for c,u in enumerate(us):
            col=np.array([[np.interp(u*(nu-1),np.arange(nu),P[i,:,k]) for k in range(3)] for i in range(nv)]); pts=np.stack([np.interp(np.linspace(0,1,nb+1),t,col[:,k]) for k in range(3)],1); cs.append(s.chain(f'{name}{c}' if chains>1 else name,pts,par[c]))
        T=np.repeat(t,nu); Ug=np.tile(np.linspace(0,1,nu),nv); W=np.zeros((nv*nu,len(s.f.names))); x=np.clip(Ug*chains-.5,0,chains-1)
        for c in range(chains): h=np.clip(1-np.abs(x-c),0,1); W+=s.along(cs[c],T)*h[:,None]
        if wfade: g=np.clip(1-T/wfade,0,1)[:,None]; pw=sum(np.clip(1-np.abs(x-c),0,1)[:,None]*s.one(par[c])[None] for c in range(chains)); W=W*(1-g)+pw*g
        if mix: Q=P.reshape(-1,3); g=(mix*sm(.95,.75,Q[:,2]))[:,None]; W=W*(1-g)+thighw(s,Q,1.)*g
        V,F,_=gridm(P); m=metres(P); du=np.gradient(P,axis=1);dv=np.gradient(P,axis=0); N=nm(np.cross(du,dv)); N=-N if (N@np.array(out,float)).sum()<0 else N; F=facing(V,F,N.reshape(-1,3)[F].mean(1)); 
        if th: V2=V-N.reshape(-1,3)*th; b=np.r_[np.arange(nu),np.arange(1,nv)*nu+nu-1,(nv-1)*nu+np.arange(nu-2,-1,-1),np.arange(nv-2,0,-1)*nu]; n=len(V); a,c=b,np.roll(b,-1); F=np.concatenate([F,F[:,::-1]+n,np.c_[a,c,c+n],np.c_[a,c+n,a+n]]); V=np.r_[V,V2]; m=np.r_[m,m]; W=np.r_[W,W]; tint=np.r_[tint,tint] if tint is not None else None
        s.addm((V,F,m),mat,W,tint=tint,scale=scale,hard=hard); return cs,W[:nv*nu].reshape(nv,nu,-1),N
    def trimline(s,P,Wg,N,idx,mat,w=.018,off=.0025,scale=1.):
        """Woven border on a hang() sheet: follows a list of (row,col) grid nodes."""
        r,c=np.array(idx).T; p=P[r,c]; n=N[r,c]; T=nm(np.gradient(p,axis=0)); ctr=P.mean((0,1)); B=nm(np.cross(n,T)); B=np.where(((ctr-p)*B).sum(1,keepdims=True)<0,-B,B); X=[]
        for i in range(len(p)): X.append([p[i]+n[i]*off,p[i]+B[i]*w+n[i]*off])
        V,F,_=gridm(np.array(X)); F=facing(V,F,np.repeat(n,2,0)[F].mean(1)); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; uv=np.c_[np.repeat(L,2)/(w*2.2),np.tile([0.,1.],len(p))]; s.addm((V,F,uv),mat,np.repeat(Wg[r,c],2,0))
    def capegrid(s,ztop=1.47,zbot=.3,w0=.17,w1=.36,back=.03,fold=.03,nf=6,n=46,rows=40,frames=34,shift=0.,sim=True,ragged=0.,seed=3,wrap=.0,mass=.3,ybase=None):
        """Simulated cape surface as a grid (rows from the shoulders down)."""
        ot=s.outer(True); P=[]; rs=np.random.RandomState(seed)
        for i in range(rows):
            t=i/(rows-1); z=ztop+(zbot-ztop)*t; w=w0+(w1-w0)*sm(0,.85,t); q=np.linspace(-1,1,n); x=q*w+shift; y=[]
            for k in range(n): h=ot.ray_cast(Vector((x[k]*.85,.9,max(z,.78))),Vector((0,-1,0)),1.2); y.append(h[0][1] if h[0] is not None and h[0][1]>-.03 else -.03)
            y=np.array(y)
            for _ in range(8): y[1:-1]=np.maximum(y[1:-1]*.5+(y[:-2]+y[2:])*.25,(y[:-2]+y[2:])*.5)
            y=np.maximum(y,y.max()-.07-.10*np.abs(q)**2); y=y+back+.08*t+fold*sm(0,.6,t)*np.sin(q*math.pi*nf/2+.7*t+1.3*np.sin(q*2+seed)); y=y-wrap*np.abs(q)**3*(1-.6*t); P.append(np.c_[x,y,np.full(n,z)])
        P=np.array(P)
        for i in range(1,rows): P[i][:,1]=np.maximum(P[i][:,1],P[i-1][:,1]-.004)
        if sim:
            V,F,_=gridm(P); o=mesh_obj('cape',V,F); cloth(o,s.proxy,np.clip(sm(ztop-.05,ztop-.01,V[:,2]),0,1),frames,mass=mass,bend=.6,tension=16); V=co(o); bpy.data.objects.remove(o)
        else: V=P.reshape(-1,3).copy()
        for k,v in enumerate(V):
            h=ot.ray_cast(Vector((v[0],.9,v[2])),Vector((0,-1,0)),1.0)
            if h[0] is not None and h[0][1]>-.03 and v[2]<ztop-.03: V[k,1]=max(v[1],h[0][1]+.014)
        P=V.reshape(rows,n,3); 
        for _ in range(2): P[1:-1,1:-1]=P[1:-1,1:-1]*.6+.1*(P[:-2,1:-1]+P[2:,1:-1]+P[1:-1,:-2]+P[1:-1,2:])
        if ragged: P=s.tatter(P,ragged,rs)
        return P
    def tatter(s,P,k,rs,freq=9):
        """Shortens the columns of a sheet unevenly: torn hem with slits."""
        nv,nu=P.shape[:2]; x=np.linspace(0,1,nu); e=np.zeros(nu)
        for f,a in ((freq*.35,.5),(freq,.35),(freq*2.2,.25)): p=rs.rand()*9; e+=a*np.abs(((x*f+p)%1)*2-1)
        e+=.35*(rs.rand(nu)**3); e=(e-e.min())/(e.max()-e.min()); L=1-k*e; t=np.linspace(0,1,nv); Q=np.zeros_like(P)
        for c in range(nu):
            for q in range(3): Q[:,c,q]=np.interp(t*L[c],t,P[:,c,q])
        return Q
    # faces -------------------------------------------------------------------
    def texels(s,part,size):
        """World position and normal of every texel of a body part."""
        F=s.f.F[part]; P=np.zeros((size,size,3),np.float32); N=np.zeros_like(P); M=np.zeros((size,size),bool); uv=s.f.UV[F]*size
        for t,f in zip(uv,F):
            x,y=t[:,0],t[:,1]; x0,x1=int(max(0,x.min()-1)),int(min(size-1,x.max()+1)); y0,y1=int(max(0,y.min()-1)),int(min(size-1,y.max()+1))
            if x1<x0 or y1<y0: continue
            gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); d=(y[1]-y[2])*(x[0]-x[2])+(x[2]-x[1])*(y[0]-y[2])
            if abs(d)<1e-9: continue
            a=((y[1]-y[2])*(gx-x[2])+(x[2]-x[1])*(gy-y[2]))/d; b=((y[2]-y[0])*(gx-x[2])+(x[0]-x[2])*(gy-y[2]))/d; c=1-a-b; m=(a>-.12)&(b>-.12)&(c>-.12); yy=gy[m].astype(int);xx=gx[m].astype(int); B=np.c_[a[m],b[m],c[m]]; P[yy,xx]=B@s.f.P[f]; N[yy,xx]=B@s.f.N[f]; M[yy,xx]=True
        return P,nm(N),M
    def image(s,part,kind='baseColorTexture'):
        j=s.f.g.j; m=j['materials'][s.f.mat[part]]; h=m['pbrMetallicRoughness'] if kind in m.get('pbrMetallicRoughness',{}) else m; t=j['textures'][h[kind]['index']]; i=t.get('source',next(iter(t.get('extensions',{'x':{'source':0}}).values()))['source'] if 'extensions' in t else 0); im=j['images'][i]
        if i in s.img: return i,im,s.img[i][0]
        if '_raw' in im: return i,im,im['_raw']
        b=s.f.g.j['bufferViews'][im['bufferView']]; o=b.get('byteOffset',0); return i,im,s.f.g.bin[o:o+b['byteLength']]
    def decode(s,b,mime,size=None):
        p=f'{TMP}/{s.cls}_in.'+('png' if 'png' in mime else 'webp' if 'webp' in mime else 'jpg'); open(p,'wb').write(b); im=bpy.data.images.load(p); im.colorspace_settings.name='Non-Color'
        if size and im.size[0]>size: im.scale(size,size)
        a=np.zeros(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(im.size[1],im.size[0],4)[::-1].copy(); bpy.data.images.remove(im); return a
    def encode(s,a,q=88):
        h,w=a.shape[:2]; im=bpy.data.images.new('e',w,h); im.colorspace_settings.name='Non-Color'; b=np.ones((h,w,4),np.float32); b[...,:3]=np.clip(a[...,:3],0,1); im.pixels.foreach_set(b[::-1].ravel()); im.file_format='JPEG'; p=f'{TMP}/{s.cls}_out.jpg'; im.filepath_raw=p; im.save(quality=q); bpy.data.images.remove(im); return open(p,'rb').read()
    def paint(s,part,fn,size=1024,q=88):
        """fn(P,N,rgb)->rgb on the texture of a scanned part (sRGB values)."""
        i,im,b=s.image(part); a=s.decode(b,im['mimeType'],size); P,N,M=s.texels(part,a.shape[0]); r=a[...,:3].copy(); r[M]=fn(P[M],N[M],r[M]); s.img[i]=(s.encode(r,q),'image/jpeg'); return r
    def shrink(s,part,size,q=84,kinds=('baseColorTexture','normalTexture','metallicRoughnessTexture','roughnessTexture')):
        for k in kinds:
            m=s.f.g.j['materials'][s.f.mat[part]]
            if k in m or k in m.get('pbrMetallicRoughness',{}): i,im,b=s.image(part,k); a=s.decode(b,im['mimeType'],size); s.img[i]=(s.encode(a,q),'image/jpeg')
    # output --------------------------------------------------------------------
    def finish(s,ao=True):
        fg=s.f
        for p in fg.parts: p['W']=s.pad(p['W']); p.setdefault('T',np.ones((len(p['P']),3)))
        s.bake() if ao else None; s.write(f'{S}/wout/fighters/{s.cls}.glb')
    def bake(s,rays=28,dist=.20):
        fg=s.f; V=[tuple(p) for p in fg.P]; F=[]; o=len(V)
        for n in ('head','body'):
            f=fg.F[n]; k=s.keepmask if n=='body' else s.headkeep; f=f if k is None else f[k[f].all(1)]; F+=[tuple(map(int,x)) for x in f]
        for p in fg.parts:
            if p.get('occ',True): V+=[tuple(x) for x in p['P']]; F+=[tuple(map(int,x)) for x in p['F']+o]; o+=len(p['P'])
        t=s.scene=BVHTree.FromPolygons(V,F); i=np.arange(rays)+.5; ph=i*2.399963; z=np.sqrt(1-i/rays); r=np.sqrt(1-z*z); s.H=np.c_[r*np.cos(ph),r*np.sin(ph),z]
        for p in fg.parts:
            if not p.get('bake',True): continue
            E=np.concatenate([p['F'][:,[0,1]],p['F'][:,[1,2]]]); C=s.occl(p['P'],p['N'],dist,rays); p['C']=np.clip(lap(C[:,None],E,2)[:,0]*1.12,p.get('ao',.24),1)**1.2
    def occl(s,P,N,dist=.2,rays=28):
        up=np.where(np.abs(N[:,2:])<.9,[[0,0,1.]],[[1.,0,0]]); T=nm(np.cross(up,N)); B=np.cross(N,T); C=np.zeros(len(P)); rc=s.scene.ray_cast
        for k in range(len(P)):
            q=Vector(P[k]+N[k]*.003); D=s.H@np.array([T[k],B[k],N[k]]); hit=0
            for d in D:
                h=rc(q,Vector(d),dist)
                if h[0] is not None: hit+=1-(h[3]/dist)**.7
            C[k]=1-hit/rays
        return C
    def write(s,path):
        fg=s.f; g=fg.g; j=json.loads(json.dumps({k:v for k,v in g.j.items() if k!='images'})); j['images']=[dict(x) for x in g.j.get('images',[])]; out=bytearray(); bvs=[]; accs=[]; keep=s.keepmask
        def bv(data,target=None):
            while len(out)%4: out.append(0)
            bvs.append({'buffer':0,'byteOffset':len(out),'byteLength':len(data),**({'target':target} if target else {})}); out.extend(data); return len(bvs)-1
        def acc(a,ty,target,norm=False,mm=False):
            a=np.ascontiguousarray(a); d={'bufferView':bv(a.tobytes(),target),'componentType':{'uint8':5121,'uint16':5123,'uint32':5125,'float32':5126}[a.dtype.name],'count':len(a),'type':ty}
            if norm: d['normalized']=True
            if mm: d['min']=a.min(0).tolist(); d['max']=a.max(0).tolist()
            accs.append(d); return len(accs)-1
        sk=j['skins'][j['nodes'][fg.mi]['skin']]; ib=list(g.acc(sk['inverseBindMatrices']).astype(np.float64).reshape(-1,4,4).transpose(0,2,1)); W={}
        def rec(i,m):
            W[i]=m@local(j['nodes'][i])
            for c in j['nodes'][i].get('children',[]): rec(c,W[i])
        for r in j['scenes'][0]['nodes']: rec(r,np.eye(4))
        k=0.895/W[fg.joints[fg.bi['Pelvis']]][1,3]; A=Y2Z@np.diag([k,k,k,1]); Ai=np.linalg.inv(A); M0=Ai@fg.toW; idx={n:sk['joints'][i] for n,i in fg.bi.items() if i<len(sk['joints'])}
        for b in s.newb:
            p=idx[b['p']]; sc=np.cbrt(np.linalg.det(W[p][:3,:3])); w=np.eye(4); w[:3,:3]=(Y2Z[:3,:3].T@b['R'])*sc; w[:3,3]=(Ai@np.r_[b['pos'],1])[:3]; l=np.linalg.inv(W[p])@w; q=Matrix(l[:3,:3].tolist()).to_quaternion(); i=len(j['nodes']); j['nodes'].append({'name':b['n'],'translation':l[:3,3].tolist(),'rotation':[q.x,q.y,q.z,q.w]}); j['nodes'][p].setdefault('children',[]).append(i); idx[b['n']]=i; W[i]=w
            if b['j']: sk['joints'].append(i); ib.append(np.linalg.inv(w)@M0)
        sk['inverseBindMatrices']=acc(np.array(ib).transpose(0,2,1).reshape(-1,16).astype(np.float32),'MAT4',None)
        prims=[]; mats=j['materials']
        def prim(P,N,UV,JO,WE,F,mi,C=None):
            P=(np.c_[P,np.ones(len(P))]@fg.toM.T)[:,:3].astype(np.float32); N=nm(N@fg.toW[:3,:3]).astype(np.float32)
            if WE.shape[1]>4: o=np.argsort(-WE,axis=1)[:,:4]; JO=o; WE=np.take_along_axis(WE,o,1)
            WE=WE/WE.sum(1,keepdims=True); q=np.round(WE*255).astype(int); q[:,0]+=255-q.sum(1); JO=np.where(q>0,JO,0)
            at={'POSITION':acc(P,'VEC3',34962,mm=True),'NORMAL':acc(N,'VEC3',34962),'TEXCOORD_0':acc(UV.astype(np.float32),'VEC2',34962),'JOINTS_0':acc(JO.astype(np.uint8),'VEC4',34962),'WEIGHTS_0':acc(q.astype(np.uint8),'VEC4',34962,norm=True)}
            if C is not None: at['COLOR_0']=acc(np.c_[np.round(np.clip(C,0,1)*255).astype(np.uint8),np.full(len(C),255,np.uint8)],'VEC4',34962,norm=True)
            prims.append({'attributes':at,'indices':acc(F.astype(np.uint16 if len(P)<65536 else np.uint32).reshape(-1,1),'SCALAR',34963),'material':mi}); return len(F)
        cnt={}; usedm=set()
        for n,F in fg.F.items():
            m=keep if n=='body' else s.headkeep if n=='head' else None
            if m is not None: F=F[m[F].all(1)]
            if not len(F): continue
            u,inv=np.unique(F,return_inverse=True); cnt[n]=prim(fg.P[u],fg.N[u],fg.UV[u],fg.JO[u],fg.WE[u],inv.reshape(-1,3),fg.mat[n]); usedm.add(fg.mat[n])
        by={}
        for p in fg.parts: by.setdefault(p['mat'],[]).append(p)
        for n,ps in by.items():
            mats.append({'name':n,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.8},'doubleSided':True}); usedm.add(len(mats)-1); off=0; A_=[[] for _ in range(6)]
            for p in ps:
                for a,x in zip(A_,[p['P'],p['N'],p['UV'],p['W'],p['F']+off,p['C'][:,None]*p['T']]): a.append(x)
                off+=len(p['P'])
            P,N,UV,W_,F,C=[np.concatenate(a) for a in A_]; cnt[n]=prim(P,N,UV,None,W_,F,len(mats)-1,C)
        # drop unused materials, textures and images
        um=sorted(usedm); rm={m:i for i,m in enumerate(um)}; j['materials']=[mats[m] for m in um]
        for p in prims: p['material']=rm[p['material']]
        ut=set()
        def refs(o):
            if isinstance(o,dict):
                for kk,v in o.items():
                    if kk.endswith('Texture') and isinstance(v,dict): yield v
                    else: yield from refs(v)
        for m in j['materials']:
            for v in refs(m): ut.add(v['index'])
        ut=sorted(ut); rt={t:i for i,t in enumerate(ut)}
        for m in j['materials']:
            for v in refs(m): v['index']=rt[v['index']]
        T=[j['textures'][t] for t in ut]; src=lambda t:t['source'] if 'source' in t else next(iter(t['extensions'].values()))['source']; ui=sorted({src(t) for t in T}); ri={t:i for i,t in enumerate(ui)}
        for t in T:
            i=src(t); 
            if i in s.img or 'extensions' not in t: t.pop('extensions',None); t['source']=ri[i]
            else:
                for v in t['extensions'].values(): v['source']=ri[i]
                if 'source' in t: t['source']=ri[i]
        j['textures']=T; ims=[]
        for i in ui:
            im=j['images'][i]
            if i in s.img: b,mt=s.img[i]
            elif '_raw' in im: b,mt=im['_raw'],im['mimeType']
            else: v=g.j['bufferViews'][im['bufferView']]; o=v.get('byteOffset',0); b,mt=g.bin[o:o+v['byteLength']],im['mimeType']
            ims.append({'mimeType':mt,'bufferView':bv(b)})
        j['images']=ims
        if not ims: j.pop('images'); j.pop('textures')
        j['meshes'][j['nodes'][fg.mi]['mesh']]={'name':'fighter','primitives':prims}; j['accessors']=accs; j['bufferViews']=bvs; j.pop('animations',None)
        while len(out)%4: out.append(0)
        j['buffers']=[{'byteLength':len(out)}]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
        open(path,'wb').write(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(out),len(js),b'JSON')+js+struct.pack('<I4s',len(out),b'BIN\0')+bytes(out)); print('WROTE',path,len(out)//1024,'KB','tris',sum(cnt.values()),'mats',len(j['materials']),'joints',len(sk['joints']),cnt)
# ---------------------------------------------------------------- shared pieces
def loops(o):
    """Ordered open borders of a mesh object, smoothed."""
    cnt={}
    for p in polys(o):
        for a,b in zip(p,p[1:]+p[:1]): k=(min(a,b),max(a,b)); cnt[k]=cnt.get(k,0)+1
    nb={}
    for (a,b),c in cnt.items():
        if c==1: nb.setdefault(a,[]).append(b); nb.setdefault(b,[]).append(a)
    V=co(o); seen=set(); out=[]
    for st in list(nb):
        if st in seen: continue
        L=[st]; seen.add(st); 
        while True:
            q=[x for x in nb[L[-1]] if x not in seen]
            if not q: break
            L.append(q[0]); seen.add(q[0])
        X=V[L]
        for _ in range(6): X=(np.roll(X,1,0)+2*X+np.roll(X,-1,0))/4 if len(X)>5 else X
        out.append(X)
    return out
def bump(x,z,c,r,p=2.): q=((x-c[0])/r[0])**2+((z-c[1])/r[1])**2; return np.exp(-q**(p/2))
def musc(k=1.,z0=0.):
    """Heroic torso relief for a cast cuirass (male bodies, z in metres)."""
    def d(V,N):
        x=np.abs(V[:,0]);z=V[:,2]-z0; f=np.clip(-N[:,1]*1.4,0,1);b=np.clip(N[:,1]*1.4,0,1); h=0
        h=h+.017*bump(x,z,(.074,1.372),(.074,.058),3.2)-.008*np.exp(-((z-(1.300+.28*x*x*4))/.010)**2)*sm(.0,.02,x)*sm(.17,.12,x)
        for i,zz in enumerate((1.245,1.183,1.120)): h=h+.0095*bump(x,z,(.034-.002*i,zz),(.029,.027),4)
        h=h+.006*bump(x,z,(.030,1.055),(.030,.035),3)-.007*np.exp(-(x/.0075)**2)*sm(1.03,1.08,z)*sm(1.44,1.38,z)
        for i in range(4): zz=1.26-.042*i; h=h+.006*np.exp(-((z-(zz+(x-.10)*.55))/.013)**2)*sm(.075,.095,x)*sm(.165,.13,x)
        h=h+.007*bump(x,z,(.105,1.075),(.034,.05),3)
        g=-.010*np.exp(-(x/.012)**2)*sm(1.0,1.06,z)*sm(1.48,1.40,z)+.011*bump(x,z,(.080,1.385),(.050,.070),3)+.009*bump(x,z,(.095,1.24),(.055,.075),3)+.006*bump(x,z,(.034,1.12),(.024,.09),3)
        return k*(f*h+b*g)
    return d
def strips(s,g0,g1,n,z0,L,w,mat,row=0,stud=None,off=.004,flare=.02,th=.004,wfn=None,tip=True,rs=None,pitch=0.,rows=5,name=None):
    """Row of hanging leather or metal strips round the hips (degrees, 0 = front)."""
    ot=s.outer(True); 
    for i in range(n):
        g=math.radians(g0+(g1-g0)*(i+.5)/n); D=V3(math.sin(g),-math.cos(g),0); T=V3(math.cos(g),math.sin(g),0); r0=s.far(V3(0,0,z0),D,.36,tree=ot) or .15; hip=max(s.far(V3(0,0,z),D,.36,tree=ot) or 0 for z in np.arange(max(.72,z0-L),z0,.05)); LL=L*(1+.03*math.sin(i*2.4)); P=[]
        for q in np.linspace(0,1,rows):
            r=r0+(max(hip-r0,0))*sm(0,.4,q)+off+row*.006+flare*q; c=D*r+V3(0,0,z0-LL*q+pitch); ww=w*(1-.0*q); P.append([c-T*ww/2-D*.002,c+D*.0015,c+T*ww/2-D*.002])
        if tip: c=D*(r)+V3(0,0,z0-LL-w*.45); P.append([c-T*w*.12,c,c+T*w*.12])
        W=(wfn or thighw)(s,np.array(P)[len(P)//2,1][None]*[1,1,1.]+[[0,0,-.03]]); m=slab(P,th,D); s.addm(m,mat,np.tile(W,(len(m[0]),1)),hard=35)
        if stud: s.addm(ball(np.array(P)[-2 if tip else -1,1]+D*.001+[0,0,.012],w*.24,6,(1,1,1)),stud,W[0],hard=80); s.addm(ball(np.array(P)[1,1]+D*.001,w*.17,6),stud,W[0],hard=80)
def thighw(s,V,swing=.85,top=.98,low=.62):
    """Hanging armour: hips above, thighs below."""
    i=[s.f.bi[x] for x in ('Pelvis','L_Thigh','R_Thigh')]; W=np.zeros((len(V),len(s.f.names))); h=swing*sm(top,low,V[:,2]); l=sm(-.10,.10,V[:,0]); W[:,i[0]]=1-h; W[:,i[1]]=h*l; W[:,i[2]]=h*(1-l); return W
def shoulderw(s,side,k=.55): return s.one({side+'_UpperArm':k,side+'_Clavicle':1-k})
def limbrings(s,kind,sd,ts,n=28,off=.006,lim=.16,grow=None):
    """Rings around a limb outside everything worn: returns P[len(ts)][n], centres, axes."""
    A,B,C=[s.J['L_'+x]*[sd,1,1] for x in (('UpperArm','Forearm','Hand') if kind=='arm' else ('Thigh','Calf','Foot'))]; P=[];O=[]; a=np.arange(n)/n*2*np.pi; off=np.broadcast_to(off,(len(ts),)); 
    for t,o in zip(ts,off):
        c=A+(B-A)*t if t<1 else B+(C-B)*(t-1); d=nm(B-A) if t<.97 else nm(C-B) if t>1.03 else nm(nm(B-A)+nm(C-B)); f=nm(V3(0,-1,0)-d*(-d[1])); u=nm(np.cross(f,d))*sd; _,r=s.girth(c,f,u,n,1,lim); r=np.minimum(r,np.median(r)*1.5); P.append((c,f,u,r,o)); O.append((c,d,f,u))
    R=np.array([p[3] for p in P]); R0=R.copy()
    for _ in range(2): R[1:-1]=(R[:-2]+2*R[1:-1]+R[2:])/4
    R=np.maximum(R,R0); X=np.array([p[0]+np.outer(np.cos(a)*(R[i]+p[4]),p[1])+np.outer(np.sin(a)*(R[i]+p[4]),p[2]) for i,p in enumerate(P)]); return X,O,a,R
def guard(s,kind,sd,t0,t1,mat,off=.007,rows=14,disp=None,W=None,n=32,trim=None,tw=.011,hard=38,ao=.24,lip=.86):
    """Closed plate guard on a limb: disp(tt 0..1, angle; 0=front/outside of the limb)->metres. trim adds raised bands at both ends."""
    ts=np.linspace(t0,t1,rows); X,O,a,R=limbrings(s,kind,sd,ts,n,off); 
    if disp is not None:
        for i in range(rows): c=O[i][0]; q=X[i]-c; l=np.linalg.norm(q,axis=1,keepdims=True); X[i]=c+q*(1+np.broadcast_to(disp(i/(rows-1),a),(n,))[:,None]/l)
    bone='L' if sd>0 else 'R'; w=W or {bone+('_Forearm' if kind=='arm' else '_Calf'):1.}
    c0,c1=O[0][0],O[-1][0]; Q=np.concatenate([[c0+(X[0]-c0)*lip],X,[c1+(X[-1]-c1)*lip]]); V,F,_=gridm(Q,True); F=facing(V,F,V[F].mean(1)-(c0+c1)/2); s.addm((V,F,metres(Q,True)),mat,w,hard=hard,ao=ao)
    if trim:
        for i,g in ((0,1),(-1,-1)): s.addm(tubering(X[i][::2] if n>24 else X[i],tw*.5,5),trim,w,uv='cube')
    return X,O,a
def disc(s,o,n_,r,mat,W,gem=None,dome=.35,rim=True,seg=14):
    p=[(r,0),(r*1.0,r*.12),(r*.90,r*.20),(r*.80,r*.12),(r*.72,r*.12+r*dome*.15),(r*.45,r*.12+r*dome*.8),(r*.01,r*.12+r*dome)]; s.addm(lathe(p,seg,o,n_),mat,W,hard=32)
    if gem: s.addm(ball(np.array(o)+unit(n_)*r*(.12+dome*.8),r*.34,8),gem,W,hard=80)
def beadline(s,P,r,gap,mat,W,n=6):
    P=np.asarray(P,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; k=max(2,int(L[-1]/gap)); 
    for q in np.linspace(0,L[-1],k): s.addm(ball([np.interp(q,L,P[:,i]) for i in range(3)],r,n),mat,W,hard=80)
def chainlink(s,path,r,mat,W,wire=.22,gap=1.35,n=6,seg=10):
    """Iron chain of alternating links along a path; W spec or function(points)->rows."""
    P=np.asarray(path,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; pt=lambda q:np.array([np.interp(q,L,P[:,i]) for i in range(3)]); k=max(2,int(L[-1]/(r*gap))); ms=[]
    a=np.arange(seg+1)/seg*2*np.pi
    for i in range(k):
        q=(i+.5)/k*L[-1]; c=pt(q); d=unit(pt(min(L[-1],q+r*.5))-pt(max(0,q-r*.5))); u=np.cross(d,[.3,.9,.2]); u=unit(u); w=np.cross(d,u); 
        if i%2: u=w
        C=c+np.outer(np.cos(a)*r,d)+np.outer(np.sin(a)*r*.62,u); V=[]; m=tubering(C[:-1],r*wire,n); ms.append(m)
    M=join(*ms); s.addm(M,mat,W(M[0]) if callable(W) else W,uv='cube',hard=70)
def tubering(C,r,n=5):
    """closed tube loop"""
    C=np.asarray(C,float); m=len(C); T=nm(np.roll(C,-1,0)-np.roll(C,1,0)); ctr=C.mean(0); U=nm(C-ctr); U=nm(U-T*(U*T).sum(1,keepdims=True)); Wd=np.cross(T,U); a=np.arange(n)/n*2*np.pi; r=np.broadcast_to(r,(m,)); R=C[:,None]+U[:,None]*(np.cos(a)[None,:,None]*r[:,None,None])+Wd[:,None]*(np.sin(a)[None,:,None]*r[:,None,None]); R=np.concatenate([R,R[:1]]); V,F,uv=gridm(R,True); F=facing(V,F,V[F].mean(1)-np.repeat(np.r_[C,C[:1]],n+1,0)[F].mean(1)); return V,F,metres(R,True)
def headring(s,pts_angles,z,off,tree=None,c=None):
    t=tree; o=[]
    for a in pts_angles:
        zz=z(a) if callable(z) else z; c_=V3(0,c or .02,zz); d=V3(math.sin(a),-math.cos(a),0); h=t.ray_cast(Vector(c_+d*.3),Vector(-d),.3); o.append(np.array(h[0])+d*off if h[0] is not None else c_+d*.09)
    return np.array(o)
def headtree(s):
    fg=s.f; F=fg.F['head']; return BVHTree.FromPolygons([tuple(p) for p in fg.P],[tuple(map(int,f)) for f in F])
def haircap(s,mask,mat='hair',off=.0035,ax=1,tint=.92,freq=(7.,5.)):
    """Solid under-layer of combed hair over the scalp, so no skin shows between the strands."""
    fg=s.f; F=fg.F['head']; F=F[mask(fg.P[F].mean(1))]; u,inv=np.unique(F,return_inverse=True); P=fg.P[u]; N=fg.N[u]; oth=1-ax if ax<2 else 0; tr=lambda x:np.abs((x%2)-1)
    a=np.arctan2(P[:,0],P[:,2]-fg.J['Head'][2]-.08) if ax==1 else P[:,oth]*8; uv=np.c_[.012+.226*tr(a*freq[0]/3),.03+.92*tr(P[:,ax]*freq[1])]; s.addm((P+N*off,inv.reshape(-1,3),uv),mat,fg.WD[u] if fg.WD.shape[1]==len(fg.names) else None,nrm=N,tint=tint,occ=False,bake=False)
def lion(P):
    """Roaring lion mask, face towards -y, about 0.2 m across the mane."""
    A=np.c_[np.abs(P[:,0]),P[:,1:]]; d=ell(A,(0,.0,.004),(.056,.060,.058)); d=sU(d,cap_(A,(0,-.035,-.006),(0,-.074,-.010),.033,.025),.016); d=sU(d,ell(A,(.020,-.074,-.018),(.021,.022,.017)),.008); d=sU(d,cap_(A,(0,-.040,.018),(0,-.090,.002),.0125,.012),.008); d=sU(d,box_(A,(0,-.095,.001),(.013,.006,.007),.004),.004)
    d=sU(d,cap_(A,(.012,-.060,.034),(.050,-.040,.036),.0115,.009),.010) # brow
    d=sS(d,ell(A,(.027,-.060,.017),(.0135,.012,.0085)),.004); d=np.minimum(d,ell(A,(.027,-.050,.017),(.011,.011,.009)))
    d=sU(d,cap_(A,(.030,-.045,-.012),(.052,-.020,-.010),.016,.014),.012); d=sS(d,ell(A,(0,-.075,-.046),(.026,.036,.021)),.005) # mouth
    d=sU(d,path_(A,[(.034,-.015,-.052),(.022,-.052,-.066),(.0,-.072,-.068)],[.015,.013,.013],.01),.008)
    for a,b,r in (((.017,-.080,-.028),(.016,-.083,-.049),.0055),((.014,-.070,-.058),(.0135,-.074,-.040),.0048)): d=np.minimum(d,cap_(A,a,b,r,.0008))
    d=sS(d,np.maximum(np.abs(A[:,0])-.0012,np.abs(A[:,2]+.016)-.012)+np.where(A[:,1]<-.05,0,1),.002)
    d=sU(d,ell(A,(.052,.012,.052),(.017,.012,.020)),.008); d=sS(d,ell(A,(.053,.0,.054),(.010,.009,.013)),.004)
    for ring,(n,r0,r1,y0,y1,w) in enumerate(((15,.050,.092,-.006,.022,.0135),(17,.058,.112,.016,.046,.0155),(15,.050,.105,.036,.078,.017))):
        for i in range(n):
            g=math.radians(-90+180*(i+.5*(ring%2))/(n-1+.0)) if n%2 else 0; g=math.radians(-90+(180)*(i/(n-1))); 
            if ring==1: g=math.radians(-90+180*((i+.5)/n))
            c,s_=math.cos(g),math.sin(g); k=1+.10*math.sin(i*2.7+ring); ex=1.18 if s_<-.3 else 1.; pts=[(c*r0,y0,s_*r0),(c*(r0+(r1-r0)*.5)+.006*s_,y0+(y1-y0)*.25,s_*(r0+(r1-r0)*.5)*ex-.004*c),(c*r1*k,y1,s_*r1*k*ex-.012*c)]; d=sU(d,path_(A,pts,[w*.8,w,.002],.004),.0035)
    return d
LION={}
def lionhead(s,o,face,up,scale,mat,W,tris_=5200):
    if tris_ not in LION: LION[tris_]=iso(lion,(-.14,-.11,-.16),(.14,.10,.14),.0032 if tris_>3000 else .0045,tris_,name='lion')
    V,F,_=LION[tris_]; y=-unit(face); z=np.asarray(up,float); z=unit(z-y*(z@y)); x=np.cross(y,z); s.addm(((V*scale)@np.stack([x,y,z],1).T+np.array(o),F,None),mat,W,uv='cube',hard=48)
def longhair(s,ht,mat,line,n,ln,chains,zt,ze,gather,tint=(.75,1.),w=.03,seed=11,col_tree=None,steps=11,side=1.2,yb=.11,spread=.05,skip=None,noise=.25,stiff=.55,hc=(0,-.012,1.70),down=(0,.0),off=(.010,.018)):
    """Swept-back hair. line(p)->lowest z with hair; gather: point the strands head for before they fall; chains at given x positions."""
    hc=np.array(hc,float); rs=np.random.RandomState(seed); R=[];D=[];K=0
    while len(R)<n and K<40000:
        K+=1; v=unit(rs.randn(3)); q=ht.ray_cast(Vector(hc+v*.3),Vector(-v),.3)
        if q[0] is None: continue
        p=np.array(q[0]); 
        if p[2]<line(p) or (skip and skip(p)): continue
        R.append(p); D.append(unit(np.array(gather)*[np.sign(p[0]) if abs(p[0])>.01 else 0,1,1]-p)+np.array(q[1])*.25)
    R=np.array(R);D=np.array(D); L=ln[0]+(ln[1]-ln[0])*rs.rand(len(R)); g=np.array(gather,float)
    def flow(p,k):
        if p[2]>g[2]+.02 and p[1]<g[1]: return unit(V3(p[0]*side if abs(p[0])<g[0] else p[0],g[1]+.02,g[2]-.01)-p)
        return unit(V3(p[0]*down[0],down[1],-1.))
    P,N=s.march(R,D,L,steps,col_tree or ht,off[0]+off[1]*rs.rand(len(R)),flow,grav=.25,stiff=stiff,noise=noise)
    if chains:
        ch=[s.chain(f'hair{i}' if len(chains)>1 else 'hair',[V3(x,yb,zt+(ze-zt)*k/4) for k in range(5)],'Head') for i,x in enumerate(chains)]
        def hw(P):
            V=P.reshape(-1,3); t=(zt-V[:,2])/(zt-ze); 
            if len(ch)==1: w=s.along(ch[0],t)
            else: l=sm(chains[1],chains[0],V[:,0]); w=s.along(ch[0],t)*l[:,None]+s.along(ch[1],t)*(1-l)[:,None]
            g_=(np.clip(t/.15,0,1)*(V[:,1]>-.06))[:,None]; return s.one('Head')[None]*(1-g_)+w*g_
    else: hw='Head'
    s.cards(P,w*(.75+.5*rs.rand(len(P))),N,mat,hw,cols=2,col=np.where(rs.rand(len(P))<.7,1,2),tint=(np.linspace(tint[0],tint[1],steps)[None]*(.80+.28*rs.rand(len(P)))[:,None]).clip(0,1),jitter=.14,taper=.45,cup=.16,root=.9,rs=rs); return P
def beard(s,ht,mat,n,ln,w=.014,tint=(.6,1.),seed=5,point=(0,-.135,1.47),pull=.45,W=None,mous=True,steps=6,zmax=1.645,off=.010,col=(1,2)):
    """Full beard: strands from cheeks, jaw and chin drawn towards a point below the chin; a parted moustache on top."""
    rs=np.random.RandomState(seed); R=[];D=[];NN=[];L=[];K=0; hc=V3(0,-.03,1.625); pt=np.array(point,float)
    while len(R)<n and K<60000:
        K+=1; v=unit(rs.randn(3)*[1,1,.8]); 
        if v[1]>.35: continue
        q=ht.ray_cast(Vector(hc+v*.25),Vector(-v),.25)
        if q[0] is None: continue
        p=np.array(q[0]); ax=abs(p[0]); lip=(abs(p[0])<.031)&(p[2]>1.600)&(p[2]<1.626); top=1.602+.9*max(0,ax-.030) if ax>.030 else 1.600
        if p[2]>min(top,zmax) or p[2]<1.545 or lip or p[1]>-.01+.0*ax or (p[2]<1.57 and p[1]>-.06): continue
        R.append(p);NN.append(np.array(q[1])); f=1-.45*sm(.03,.08,ax); L.append((ln[0]+(ln[1]-ln[0])*rs.rand())*f); D.append(unit(V3(p[0]*.2,-.35,-1)+np.array(q[1])*.45))
    def flow(p,k): return unit((pt-p)*pull+V3(0,-.10,-.6)*(1-pull))
    P,N=s.march(np.array(R),np.array(D),np.array(L),steps,ht,off*(.5+rs.rand(len(R))),flow,grav=.2,stiff=.6,noise=.35); s.cards(P,w*(.7+.6*rs.rand(len(P))),N*.6+np.array(NN)[:,None]*.4,mat,W or 'Head',cols=2,col=np.where(rs.rand(len(P))<.6,*col),tint=(np.linspace(*tint,steps)[None]*(.8+.28*rs.rand(len(P)))[:,None]).clip(0,1),jitter=.5,taper=.4,cup=.12,root=.9,rs=rs)
    if mous:
        P=[];N=[]
        for sd in (1,-1):
            for i in range(26):
                a=rs.rand(); p=V3(sd*(.002+.026*a),-.2,1.630-.004*rs.rand()-.004*a); q=ht.ray_cast(Vector(p),Vector((0,1,0)),.3); b=np.array(q[0]); t=np.linspace(0,1,6)[:,None]; e=b+V3(sd*(.024+.014*rs.rand()),.004+.012*a,-.030-.020*rs.rand()); m=(b+e)/2+V3(sd*.007,-.008,.003); X=b*(1-t)**2+2*m*t*(1-t)+e*t*t+V3(0,-.004,0); P.append(X);N.append([V3(sd*.3,-1,.2)]*6)
        s.cards(np.array(P),.011,np.array(N),mat,W or 'Head',cols=2,col=1,tint=np.linspace(tint[0]+.1,tint[1],6)[None],jitter=.4,taper=.5,rs=rs)
def scars(P,c,lines):
    """lines: [(p0,p1,width,depth)] drawn on a skin texture as pale raised cuts with a red rim."""
    for a,b,w,k in lines:
        a,b=np.array(a),np.array(b); d=b-a; t=np.clip(((P-a)@d)/(d@d),0,1); r=np.linalg.norm(P-a-t[:,None]*d,axis=1)+.0012*np.sin(t*23); m=np.exp(-(r/w)**2)*k; e=np.exp(-((r-w*1.4)/(w*.7))**2)*k*.5; c=c*(1-e[:,None]*[.10,.35,.35]); c=c*(1-m[:,None])+m[:,None]*np.clip(c.mean(1,keepdims=True)*[1.32,1.02,.95],0,1)
    return c
def limbfield(s,kind,sd,t0,t1,m=24,n=36,lim=.2):
    X,O,a,_=limbrings(s,kind,sd,np.linspace(t0,t1,m),n,.0,lim); return X,np.array([o[0] for o in O])
def torsofield(s,z0,z1,m=24,n=72,lim=.34):
    ot=s.outer(True); X=[];C=[]
    for z in np.linspace(z0,z1,m): a,r,c=s.ring(z,n,tree=ot,lim=lim); r=(np.roll(r,1)+2*r+np.roll(r,-1))/4; X.append(np.c_[np.sin(a)*r+c[0],-np.cos(a)*r+c[1],np.full(n,z)]);C.append(c)
    return np.array(X),np.array(C)
def lames(s,X,C,edges,mat,W,off=(.004,.016),jag=.35,k=6,phase=0.,point=0.,th=.004,rows=4,arc=None,trim=None,hard=34,over=.10,sharp=1.2,keel=0.,tint=None):
    """Overlapping rings of jagged plate over a ring field X[m][n] (root to tip). edges: parameters 0..1 of the plate rows. arc: (deg0,deg1) around the front, or None for full rings."""
    m,n=X.shape[:2]; g=np.arange(n)/n*2*np.pi; idx=np.arange(n+1)
    if arc: a0,a1=np.radians(arc); a=np.linspace(a0,a1,max(8,int(n*(a1-a0)/2/np.pi))+1)
    else: a=idx/n*2*np.pi
    u=(a/(2*np.pi)*n); i0=np.floor(u).astype(int); fu=u-i0; tri=(1-np.abs(2*(((a+phase)*k/(2*np.pi))%1)-1))**sharp; aw=np.abs((a+np.pi)%(2*np.pi)-np.pi); pt=point*np.exp(-(aw/.45)**1.5)
    for j in range(len(edges)-1):
        e0,e1=edges[j],edges[j+1]; L=e1-e0; P=[]
        for q in np.linspace(0,1,rows):
            t=np.clip(e0-over*L*.5+(L*(1+over*.5))*q+(jag*L*tri+pt*L)*q**1.5,0,1)*(m-1); r0=np.minimum(t.astype(int),m-2); f=(t-r0)[:,None]; S=lambda r:X[r,i0%n]*(1-fu[:,None])+X[r,(i0+1)%n]*fu[:,None]; p=S(r0)*(1-f)+S(r0+1)*f; c=C[r0]*(1-f)+C[r0+1]*f; ax=unit(C[-1]-C[0]); d=p-c; d=nm(d-(d@ax)[:,None]*ax); P.append(p+d*(off[0]+(off[1]-off[0])*q+keel*tri*q)[:,None])
        P=np.array(P); ctr=C[int(np.clip((e0+e1)/2*(m-1),0,m-1))]; V,F,uv=slab(P,th,(ctr,)); w=W(V) if callable(W) else W; q_=np.repeat(np.linspace(0,1,rows),P.shape[1]); tt=np.tile(.62+.38*q_**1.4,2); s.addm((V,F,uv),mat,w,uv='cube',hard=hard,tint=tt)
        if trim: s.addm(tube(P[-1],.0032,4,cap=False),trim,W(tube(P[-1],.0032,4,cap=False)[0]) if callable(W) else W,uv='cube')
def edged(m,lo=.55,hi=1.,n=None):
    """Brightness for featherm()/slab plates: worn bright towards rim and tip."""
    u=m[2]; a=np.abs((u[:,0]%1.0001)*2-1); return np.clip(lo+(hi-lo)*np.maximum(a**2,u[:,1]**2),0,1)
def spike(s,p,r0,mat,W,r1=.0015,n=8,rings=0,tint=(.35,1.),**k):
    m=horn(p,r0,r1,n,rings,**k); t=np.repeat(np.linspace(0,1,len(p)),n+1); t=np.r_[t,np.zeros(len(m[0])-len(t))]; s.addm(m,mat,W,tint=tint[0]+(tint[1]-tint[0])*t,uv='own',hard=50)
def skull(P):
    """Horned beast skull, face towards -y, about 0.2 m long (horns are added as geometry)."""
    A=np.c_[np.abs(P[:,0]),P[:,1:]]; d=ell(A,(0,.02,.012),(.062,.070,.055)); d=sU(d,cap_(A,(0,-.03,-.004),(0,-.115,-.040),.040,.027),.022); d=sU(d,path_(A,[(.010,-.045,.034),(.042,-.048,.032),(.066,-.020,.018),(.060,.03,.0)],[.012,.014,.012,.010],.01),.012)
    d=sU(d,path_(A,[(.058,-.028,-.018),(.050,-.065,-.030),(.026,-.100,-.045)],[.012,.012,.010],.01),.010); d=sS(d,ell(A,(.035,-.056,.006),(.021,.026,.017)),.006); d=sS(d,ell(A,(.012,-.128,-.022),(.010,.026,.015)),.004); d=sS(d,cap_(A,(.0,-.03,.066),(0,-.07,.040),.004),.006)
    d=sS(d,box_(A,(0,-.05,-.082),(.032,.10,.022),.01),.006)
    for i in range(6): y=-.125+.020*i; x=.017+.0052*i; d=np.minimum(d,cap_(A,(x,y,-.050+.001*i),(x*.98,y-.003,-.078+.004*(i%2)+(-.010 if i==1 else 0)),.0072,.003))
    d=sS(d,path_(A,[(.0,-.02,.070),(.012,.01,.072),(.006,.04,.070)],.0022,.002),.003); return d
def put(s,m,o,face,up,scale,mat,W,mirror_=False,**k):
    V,F,_=m; y=-unit(face); z=np.asarray(up,float); z=unit(z-y*(z@y)); x=np.cross(y,z); R=np.stack([x,y,z],1); s.addm(((V*scale)@R.T+np.array(o),F,None),mat,W,uv='cube',**k); return lambda p:(np.asarray(p,float)*scale)@R.T+np.array(o)
def mantlefield(s,el0,el1,nq,ng,c=(0,.012,1.40),off=.012,lim=.42,xk=1.,tree=None,g0=0,g1=360,smo=3):
    """Drape around the shoulders: rays from the chest at falling elevations. P[nq][ng]."""
    c=np.array(c); t=tree or s.outer(False); R=np.zeros((nq,ng)); full=g1-g0>=359; G=np.radians(np.linspace(g0,g1,ng,endpoint=not full)); E=np.radians(np.linspace(el0,el1,nq)); D=np.array([[V3(math.sin(g)*math.cos(e),-math.cos(g)*math.cos(e),math.sin(e)) for g in G] for e in E])
    for i in range(nq):
        for k in range(ng): R[i,k]=s.far(c,D[i,k],lim,.09,t) or np.nan
        r=R[i]; ok=~np.isnan(r); R[i]=np.interp(np.arange(ng),np.arange(ng)[ok],r[ok],period=ng) if ok.any() else R[i-1]
    for _ in range(smo):
        A=R.copy(); a=np.roll(R,1,1);b=np.roll(R,-1,1)
        if not full: a[:,0]=R[:,0];b[:,-1]=R[:,-1]
        A=np.maximum(R,(a+b)/2*.7+R*.3); A[1:-1]=np.maximum(A[1:-1],(A[:-2]+A[2:])/2); R=A
    return c+D*(R+off)[:,:,None],D
def strapline(s,pts,w,mat,off=.004,th=.004,W=None,tree=None,closed=False,studs=None,sgap=.05,only=None,inner=None):
    """Belt laid over the clothes through control points (projected onto what is worn)."""
    t=tree or s.outer(True); P=np.array(pts,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[P,P[:1]] if closed else P,axis=0),axis=1))]; n=max(8,int(L[-1]/.022)); q=np.linspace(0,L[-1],n,endpoint=not closed); K=np.r_[P,P[:1]] if closed else P; X=np.stack([np.interp(q,L,K[:,i]) for i in range(3)],1); N=[]
    for i,p in enumerate(X):
        o=V3(p[0]*.35,.01,p[2]) if inner is None else np.array(inner(p)); d=unit(p-o); f=s.far(o,d,.40,.06,t); N.append(d); X[i]=o+d*((f if f else np.linalg.norm(p-o)))
    N=np.array(N); r=lambda A,k:np.roll(A,k,0) if closed else np.r_[A[:1],A[:-1]] if k>0 else np.r_[A[1:],A[-1:]]
    for _ in range(3): X=(r(X,1)+2*X+r(X,-1))/4; N=nm(r(N,1)+2*N+r(N,-1))
    X=X+N*off; T=nm(r(X,-1)-r(X,1)); B=nm(np.cross(N,T)); G=np.array([[X[i]+B[i]*w*u/2+N[i]*th*(1-(2*abs(u/2))**6) for u in (-1,-.8,0,.8,1)] for i in range(n)]); G[:,0]-=N*th;G[:,-1]-=N*th
    if closed: G=np.r_[G,G[:1]]
    V,F,_=gridm(G); F=facing(V,F,np.repeat(np.r_[N,N[:1]] if closed else N,5,0)[F].mean(1)); s.addm((V,F,metres(G)),mat,W,only=only,hard=50)
    if studs: 
        for i in range(0,n,max(1,int(sgap/.022))): s.addm(ball(X[i]+N[i]*th,w*.15,6),studs,W if W is not None else weights(s.f,X[i][None],np.zeros((0,2),int),0,only=only)[0],hard=80)
    return X,N
def pelt(s,P,N,n,L,w,mat,Wg,flow=(0,0,-1),rs=None,tint=(.5,1.),lift=.35,edge=0.):
    """Fur tufts scattered over a grid sheet P[nv][nu] with grid weights Wg."""
    rs=rs or np.random.RandomState(3); nv,nu=P.shape[:2]; a=rs.rand(n)*(nv-1.001); b=rs.rand(n)*(nu-1.001); 
    if edge: m=int(n*edge); a[:m]=nv-1.01-rs.rand(m)*.6
    i=a.astype(int);j=b.astype(int);fa=(a-i)[:,None];fb=(b-j)[:,None]; S=lambda A:(A[i,j]*(1-fb)+A[i,j+1]*fb)*(1-fa)+(A[i+1,j]*(1-fb)+A[i+1,j+1]*fb)*fa; dv=np.gradient(P,axis=0); f=nm(S(dv)) if isinstance(flow,str) else np.tile(np.array(flow,float),(n,1)); s.fur(S(P),nm(S(N)),f,L,w,mat,S(Wg),rs=rs,tint=tint,segs=3,lift=lift)
