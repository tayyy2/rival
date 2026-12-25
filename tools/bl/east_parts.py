# Helpers for the five eastern fighters: surface coordinates around limbs / torso / head, armour plates, straps, blades, hair cards, bone chains, texture painting.
from sew import *
OUT=S+'/east/out'
rad=np.radians
def lerp(a,b,t): return a+(b-a)*t
def bell(x,c,w): return np.exp(-((np.asarray(x,float)-c)/w)**2)
def noise(P,scale,seed=0,k=10):
    """Smooth pseudo noise in -1..1; scale = feature size in metres."""
    rs=np.random.RandomState(seed); K=nm(rs.randn(k,P.shape[-1]))*(2*np.pi/scale)*(.6+.8*rs.rand(k,1)); f=rs.rand(k)*6.28
    return np.clip(np.sin(P@K.T+f).sum(-1)/math.sqrt(k)*.9,-1,1)
def ridge(x): return 1-np.abs(((x/np.pi)%2)-1)*2   # triangle wave -1..1, period 2 pi
def fold(x,sharp=1.6):
    """Rounded pleat profile 0..1 with sharp valleys."""
    return np.abs(np.sin(x/2))**(1/sharp)
def mix(a,b,t): return np.asarray(a)*(1-t)+np.asarray(b)*t
def spline(P,n):
    """Catmull-Rom through the points, evenly spaced."""
    P=np.asarray(P,float); Q=np.r_[[2*P[0]-P[1]],P,[2*P[-1]-P[-2]]]; o=[]
    for i in range(1,len(Q)-2):
        t=np.linspace(0,1,24,endpoint=False)[:,None]; a,b,c,d=Q[i-1:i+3]; o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    o=np.concatenate(o+[P[-1:]]); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(o,axis=0),axis=1))]; q=np.linspace(0,L[-1],n)
    return np.stack([np.interp(q,L,o[:,k]) for k in range(P.shape[1])],1)
def frames(P,up=None):
    """Tangent, side and normal along a path. up: vector or per-point normals; default parallel transport."""
    P=np.asarray(P,float); T=nm(np.gradient(P,axis=0))
    if up is not None: U=np.broadcast_to(np.asarray(up,float),P.shape); N=nm(U-T*(U*T).sum(1,keepdims=True)); return T,np.cross(T,N),N
    N=np.zeros_like(P); n=np.cross(T[0],[0,0,1.]); n=n if np.linalg.norm(n)>.1 else np.cross(T[0],[1.,0,0])
    for i in range(len(P)): n=nm(n-T[i]*(n@T[i])); N[i]=n
    return T,np.cross(T,N),N
def gridN(P,closed=False):
    if closed: Q=np.concatenate([P[:,-1:],P,P[:,:1]],1); du=(Q[:,2:]-Q[:,:-2])
    else: du=np.gradient(P,axis=1)
    dv=np.gradient(P,axis=0); return nm(np.cross(du,dv))
def quads(nv,nu):
    i=np.arange(nv-1)[:,None]*nu+np.arange(nu-1)[None]; i=i.ravel(); return np.concatenate([np.c_[i,i+1,i+nu+1],np.c_[i,i+nu+1,i+nu]])
def border(G): return np.concatenate([G[0],G[1:,-1],G[-1][::-1][1:],G[::-1][1:-1,0]])
class Wrap:
    """Coordinates around a body part: t along it, a around it (radians), h above the outermost layer."""
    def __init__(s,ts,c,u,v,R,ball=False): s.ts,s.c,s.u,s.v,s.R,s.ball=ts,c,u,v,R,ball
    def at(s,A,t): t=np.clip(t,s.ts[0],s.ts[-1]); return np.stack([np.interp(t,s.ts,A[:,k]) for k in range(3)],-1)
    def rad(s,t,a):
        n=s.R.shape[1]; x=np.interp(t,s.ts,np.arange(len(s.ts))); i=np.minimum(x.astype(int),len(s.ts)-2); f=x-i; y=(np.asarray(a)/(2*np.pi)*n)%n; j=y.astype(int)%n; g=y-np.floor(y); k=(j+1)%n; R=s.R
        return (R[i,j]*(1-g)+R[i,k]*g)*(1-f)+(R[i+1,j]*(1-g)+R[i+1,k]*g)*f
    def D(s,t,a):
        if s.ball: return np.stack([np.cos(t)*np.sin(a),-np.cos(t)*np.cos(a),np.sin(t)],-1)
        u,v=s.at(s.u,t),s.at(s.v,t); return np.cos(a)[...,None]*u+np.sin(a)[...,None]*v
    def P(s,t,a,h=0.):
        t,a,h=np.broadcast_arrays(np.asarray(t,float),np.asarray(a,float),np.asarray(h,float)); return s.at(s.c,t)+s.D(t,a)*(s.rad(t,a)+h)[...,None]
    def N(s,t,a,e=.03):
        t,a=np.broadcast_arrays(np.asarray(t,float),np.asarray(a,float)); dt=e*(1 if s.ball else 1); d1=s.P(t+dt,a)-s.P(t-dt,a); d2=s.P(t,a+e*2)-s.P(t,a-e*2); n=nm(np.cross(d1,d2)); g=s.D(t,a); return n*np.sign((n*g).sum(-1,keepdims=True))
class East(Tailor):
    def __init__(s,cls,model,**k):
        super().__init__(cls,model,**k); s.headkeep=np.ones(len(s.f.P),bool); s.images={}; s.embed={}; s.chains={}; s.bones=[]; s.noopacity=False
        g=s.f.g; j=g.j; s.Wn={}
        def rec(i,m):
            s.Wn[i]=m@local(j['nodes'][i]); [rec(c,s.Wn[i]) for c in j['nodes'][i].get('children',[])]
        for r in j['scenes'][0]['nodes']: rec(r,np.eye(4))
        s.uhead=np.unique(s.f.F['head']); 
    # ---- layers ----
    def outer(s,noarm=False):
        key=(sum(not p.get('ghost') for p in s.f.parts),noarm,len(s.f.parts) if False else 0)
        if getattr(s,'_ok',{}).get('k')!=key:
            keep=s.f.parts; s.f.parts=[p for p in keep if not p.get('ghost')]; s._ok={'k':None}
            V=[s.VP];F=[p for p in s.PP]; aw=s.armw(s.WP)
            if noarm: F=[p for p in F if aw[p[0]]<.5]
            n=len(s.VP)
            for p in s.f.parts:
                f=p['F']; f=f[s.armw(p['W'])[f[:,0]]<.5] if noarm else f; V.append(p['P']); F+=[tuple(map(int,x)) for x in f+n]; n+=len(p['P'])
            s._t=BVHTree.FromPolygons([tuple(v) for v in np.concatenate(V)],F); s.f.parts=keep; s._ok={'k':key}
        return s._t
    def table(s,ts,c,u,v,na,lim,gap,tree,bridge,ball=False,rmin=.02):
        a=np.arange(na)/na*2*np.pi; W=Wrap(ts,c,u,v,np.zeros((len(ts),na)),ball); T,A=np.meshgrid(ts,a,indexing='ij'); D=W.D(T,A); R=np.full(T.shape,np.nan)
        for i in range(len(ts)):
            for k in range(na):
                x=s.far(c[i],D[i,k],lim,gap,tree)
                if x is not None: R[i,k]=x
        for i in range(len(ts)):
            ok=~np.isnan(R[i]); R[i]=np.interp(np.arange(na),np.arange(na)[ok],R[i][ok],period=na) if ok.sum()>2 else np.nan
        for i in range(len(ts)):
            if np.isnan(R[i]).any(): g=[q for q in range(len(ts)) if not np.isnan(R[q]).any()]; R[i]=R[min(g,key=lambda q:abs(q-i))]
        def bl(X): X=(np.roll(X,1,1)+2*X+np.roll(X,-1,1))/4; Y=X.copy(); Y[1:-1]=(X[:-2]+2*X[1:-1]+X[2:])/4; return Y
        for _ in range(bridge): R=np.maximum(R,bl(R))
        W.R=np.maximum(bl(R),rmin); return W
    def limb(s,kind,sd,t0,t1,nt=24,na=40,lim=.14,bridge=3,tree=None):
        """arm: 0 shoulder, 1 elbow, 2 wrist, a=0 outer/top side, 90 deg front. leg: 0 hip, 1 knee, 2 ankle, a=0 front, 90 deg outer side."""
        A,B,C=[s.J['L_'+x]*[sd,1,1] for x in (('UpperArm','Forearm','Hand') if kind=='arm' else ('Thigh','Calf','Foot'))]; ts=np.linspace(t0,t1,nt); c=[];u=[];v=[]
        for t in ts:
            d=nm(mix(nm(B-A),nm(C-B),float(sm(.9,1.1,t)))); c.append(A+(B-A)*t if t<1 else B+(C-B)*(t-1)); q=np.array([sd*.75,0,.65]) if kind=='arm' else np.array([0,-1.,0]); q=nm(q-d*(q@d)); w=np.cross(d,q); w=w*(np.sign(-w[1]) if kind=='arm' else np.sign(w[0]*sd)); u.append(q); v.append(w)
        return s.table(ts,np.array(c),np.array(u),np.array(v),na,lim,.045,tree or s.outer(),bridge)
    def torso(s,z0,z1,nt=24,na=64,bridge=3,lim=.34,tree=None,gap=.06):
        """a=0 front, 90 deg left."""
        ts=np.linspace(z0,z1,nt); y=np.interp(ts,[.8,.95,1.1,1.25,1.4,1.5],np.array([s.J[k][1] for k in ('Pelvis','Pelvis','Spine1','Spine2','Neck','Neck')])+[0,0,-.01,-.01,-.01,0]); o=np.ones(nt)
        return s.table(ts,np.c_[0*o,y,ts],np.c_[0*o,-o,0*o],np.c_[o,0*o,0*o],na,lim,gap,tree or s.outer(True),bridge)
    def ball(s,nt=26,na=64,bridge=2,lim=.3,C=None,t0=-89,t1=89,tree=None):
        ts=rad(np.linspace(t0,t1,nt)); C=s.J['Head']+[0,-.02,.087] if C is None else np.asarray(C,float); s.HC=C; o=np.ones((nt,1)); return s.table(ts,C*o,0*o*C,0*o*C,na,lim,.05,tree or s.outer(),bridge,True)
    # ---- emitting ----
    def emit(s,mat,P,F,N,UV,W='skin',tint=None,ao=.24,smooth=2,ghost=False,gap=.01):
        P=np.asarray(P,float).reshape(-1,3); N=np.asarray(N,float).reshape(-1,3); UV=np.asarray(UV,float).reshape(-1,2); F=np.asarray(F,int)
        ar=np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1); F=F[ar>1e-10]
        if isinstance(W,str):
            E=np.concatenate([F[:,:2],F[:,1:]]); X=weights(s.f,P,E,smooth if W=='skin' else 0); X=np.repeat(X.mean(0)[None],len(P),0) if W=='rigid' else X; W=X
        elif isinstance(W,dict): X=np.zeros((len(P),len(s.f.names))); [X.__setitem__((slice(None),s.f.bi[k]),v) for k,v in W.items()]; W=X
        elif callable(W): W=W(P)
        W=np.maximum(np.asarray(W,float).reshape(len(P),-1),0); W=W/np.maximum(W.sum(1,keepdims=True),1e-9)
        K=np.ones((len(P),3)); 
        if tint is not None: K=K*(tint(P) if callable(tint) else np.asarray(tint,float).reshape(-1,3) if np.ndim(tint)>1 else np.asarray(tint,float))
        p={'mat':mat,'P':P,'N':nm(N),'UV':UV,'W':W,'F':F,'C':np.ones(len(P)),'ao':ao,'K':K,'ghost':ghost,'src':sys._getframe(1).f_code.co_name+'<'+sys._getframe(2).f_code.co_name+':'+str(sys._getframe(3).f_lineno)}; s.f.parts.append(p); return p
    def sheet(s,P,mat,closed=False,ref=None,uv=None,W='skin',N=None,**k):
        """Quad sheet from P[nv][nu]; ref points to the outside (vector, array or None = away from the row centres / body axis)."""
        P=np.asarray(P,float); G=gridN(P,closed)
        if ref is None: ref=P-P.mean(1,keepdims=True) if closed else P*[1,1,0]-[0,.02,0]
        fl=(G*ref).sum(-1).sum()<0; G=-G if fl else G; wa=W if not isinstance(W,np.ndarray) else W.reshape(P.shape[0],P.shape[1],-1); ti=k.pop('tint',None); 
        if isinstance(ti,np.ndarray) and ti.ndim==3 and closed: ti=np.concatenate([ti,ti[:,:1]],1)
        if closed: P=np.concatenate([P,P[:,:1]],1); G=np.concatenate([G,G[:,:1]],1); wa=np.concatenate([wa,wa[:,:1]],1) if isinstance(wa,np.ndarray) else wa
        nv,nu=P.shape[:2]; F=quads(nv,nu); fn=np.cross(P.reshape(-1,3)[F[:,1]]-P.reshape(-1,3)[F[:,0]],P.reshape(-1,3)[F[:,2]]-P.reshape(-1,3)[F[:,0]])
        if (fn*G.reshape(-1,3)[F[:,0]]).sum()<0: F=F[:,::-1]
        if uv is None: m=nv//2; du=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=2).max(0))]; dv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1))]; uv=np.stack(np.meshgrid(du,-dv),-1)
        return s.emit(mat,P,F,G if N is None else N,uv,wa,tint=ti.reshape(-1,3) if isinstance(ti,np.ndarray) and ti.ndim==3 else ti,**k)
    def cloth2(s,P,mat,th=.005,closed=False,ref=None,W='skin',rim=True,**k):
        """Sheet with a visible thickness: a rolled edge along the open border."""
        P=np.asarray(P,float); p=s.sheet(P,mat,closed,ref,W=W,**k)
        if rim:
            G=gridN(P,closed); r=ref if ref is not None else (P-P.mean(1,keepdims=True) if closed else P*[1,1,0]-[0,.02,0]); G=-G if (G*r).sum()<0 else G; kk={q:v for q,v in k.items() if q in('ao','ghost')}; ti=k.get('tint')
            for row in ((P[-1],G[-1]),) if closed else ((border(P),border(G)),):
                q,n=row; q=np.r_[q,q[:1]]; n=np.r_[n,n[:1]]; w=W
                if isinstance(W,np.ndarray): X=W.reshape(P.shape[0],P.shape[1],-1); w=X[-1] if closed else border(X); w=np.r_[w,w[:1]]; w=np.tile(w,(3,1))
                Q=np.stack([q,q-n*th*.5,q-n*th]); s.sheet(Q,mat,False,np.stack([n,n,n])*0+np.gradient(np.stack([q]*3),axis=1)*0+(q-P.reshape(-1,3).mean(0)),W=w,tint=ti if isinstance(ti,(tuple,list)) else None,**kk)
        return p
    def plate(s,G,mat,th=.004,bev=.0018,trim=None,tr=.0028,W='rigid',ref=None,back=False,tint=None,edge=1.25,trimback=0.,**k):
        """Solid plate with bevelled edges from its outer surface G[nv][nu]."""
        G=np.asarray(G,float); N=gridN(G); r=ref if ref is not None else G*[1,1,0]-[0,.02,0]; N=-N if (N*r).sum()<0 else N; w=W
        if isinstance(W,str) and W=='rigid': x=weights(s.f,G.reshape(-1,3)[::max(1,G.shape[0]*G.shape[1]//40)],np.zeros((0,2),int),0).mean(0); w=lambda P,x=x:np.repeat(x[None],len(P),0)
        elif isinstance(W,np.ndarray) and W.ndim==1: w=lambda P,x=W:np.repeat(x[None],len(P),0)
        s.sheet(G,mat,False,N,W=w,tint=tint,**k); B=border(G); BN=border(N); B=np.r_[B,B[:1]]; BN=np.r_[BN,BN[:1]]; C=np.r_[B[-2:-1],B,B[1:2]]; T=nm(C[2:]-C[:-2]); O=np.cross(T,BN); m=G.reshape(-1,3).mean(0); O=O*np.sign((O*(B-m)).sum())
        ed=None if tint is None and edge==1 else np.clip(np.asarray(tint if tint is not None and not callable(tint) and np.ndim(tint)==1 else (.8,.8,.8))*edge,0,1); kk={q:v for q,v in k.items() if q!='uv'}
        s.sheet(np.stack([B,B+O*bev-BN*bev]),mat,False,np.stack([BN+O]*2),W=w,tint=ed,**kk); s.sheet(np.stack([B+O*bev-BN*bev,B+O*bev-BN*th]),mat,False,np.stack([O]*2),W=w,tint=tint if not isinstance(tint,np.ndarray) or tint.ndim==1 else None,**kk)
        if back: s.sheet(G-N*th,mat,False,-N,W=w,tint=(.55,.55,.55),**kk)
        if trim and G.shape[0]%2 and G.shape[1]%2 and len(B)>getattr(s,"trimmin",28): B=B[::2]; BN=BN[::2]
        if trim: s.tube(B-BN*(th*.4+trimback),tr*1.15,trim,4,W=w,loop=True,**{q:v for q,v in kk.items() if q!='tint'})
        return N
    def tube(s,P,r,mat,n=8,W='skin',up=None,wx=1.,wy=1.,loop=False,caps=True,power=2.,twist=0.,flat=False,**k):
        """Loft along a path. r, wx, wy may vary along it; power 2 = ellipse, 4+ = boxy, 1 = diamond."""
        P=np.asarray(P,float); m=len(P); r=np.broadcast_to(np.asarray(r,float),(m,)).copy(); wx=np.broadcast_to(np.asarray(wx,float),(m,)); wy=np.broadcast_to(np.asarray(wy,float),(m,))
        if loop: Q=np.r_[P[-2:-1],P,P[1:2]]; T,B,N=frames(Q,up); T,B,N=T[1:-1],B[1:-1],N[1:-1]
        else: T,B,N=frames(P,up)
        a=np.arange(n)/n*2*np.pi+(np.pi/n if power>2.5 else 0); ca,sa=np.cos(a),np.sin(a); k_=(np.abs(ca)**power+np.abs(sa)**power)**(-1/power)
        a2=np.outer(np.linspace(0,1,m)*twist,np.ones(n)); X=ca*k_; Y=sa*k_; x=X*np.cos(a2)-Y*np.sin(a2); y=X*np.sin(a2)+Y*np.cos(a2)
        R=P[:,None]+B[:,None]*(x*(r*wx)[:,None])[...,None]+N[:,None]*(y*(r*wy)[:,None])[...,None]; w=W
        if caps and not loop: R=np.concatenate([P[:1,None]+(R[:1]-P[:1,None])*.02,P[:1,None]+(R[:1]-P[:1,None])*.98,R,P[-1:,None]+(R[-1:]-P[-1:,None])*.98,P[-1:,None]+(R[-1:]-P[-1:,None])*.02]); 
        if isinstance(W,np.ndarray) and W.ndim==2 and len(W)==m: w=np.r_[W[:1],W[:1],W,W[-1:],W[-1:]] if len(R)!=m else W; w=np.repeat(w[:,None],n,1)
        if flat:
            nv=len(R); R=np.concatenate([R,R[:,:1]],1); F=quads(nv,n+1); V=R.reshape(-1,3); C=np.repeat(np.r_[P[:1],P[:1],P,P[-1:],P[-1:]] if nv!=m else P,n+1,0); i=np.concatenate([F[:nvn] for nvn in [len(F)]]).ravel(); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); o=((V[F].mean(1)-C[F].mean(1))*fn).sum(1)<0; F=np.where(o[:,None],F[:,::-1],F); q=F.ravel(); fn=nm(np.where(o[:,None],-fn,fn)); w2=w
            if isinstance(w,np.ndarray) and w.ndim==3: w2=np.concatenate([w,w[:,:1]],1).reshape(nv*(n+1),-1)[q]
            return s.emit(mat,V[q],np.arange(len(q)).reshape(-1,3),np.repeat(fn,3,0),np.c_[V[q]@np.array([1,.3,0]),V[q]@np.array([0,.3,1.])],w2,**k)
        return s.sheet(R,mat,True,R-np.r_[P[:1],P[:1],P,P[-1:],P[-1:]][:,None] if len(R)!=m else R-P[:,None],W=w,**k)
    def band(s,P,N,w,mat,th=.003,W='skin',loop=False,cols=4,lift=0.,tint=None,**k):
        """Flat strap along a path with surface normals."""
        P=np.asarray(P,float); N=nm(np.asarray(N,float)); m=len(P); w=np.broadcast_to(np.asarray(w,float),(m,)); 
        if loop: T=nm(np.roll(P,-1,0)-np.roll(P,1,0)) if np.linalg.norm(P[0]-P[-1])>1e-6 else nm(np.r_[P[1:],P[1:2]]-np.r_[P[-2:-1],P[:-1]])
        else: T=nm(np.gradient(P,axis=0))
        B=nm(np.cross(N,T)); q=np.linspace(-.5,.5,cols); prof=[(-.5,-.002)]+[(x,(th*(1-.35*(2*abs(x))**4))) for x in q]+[(.5,-.002)]; R=np.stack([P+B*(x*w)[:,None]+N*(h+lift) for x,h in prof],1); kk=W
        if isinstance(W,np.ndarray) and W.ndim==2: kk=np.repeat(W[:,None],len(prof),1)
        return s.sheet(R,mat,False,np.repeat(N[:,None],len(prof),1),W=kk,tint=tint,**k)
    def on(s,W,t,a,h=0.):
        """Path on a wrap -> points and normals."""
        return W.P(t,a,h),W.N(t,a)
    def strap(s,wr,t,a,w,mat,h=.002,n=40,**k):
        t=np.asarray(t,float);a=np.asarray(a,float); x=np.linspace(0,1,n); t=np.interp(x,np.linspace(0,1,len(t)),t); a=np.interp(x,np.linspace(0,1,len(a)),a); P,N=s.on(wr,t,a,h); return s.band(P,N,w,mat,**k)
    def ring(s,wr,t,w,mat,h=.002,n=28,tilt=0.,ph=0.,**k):
        a=np.linspace(0,2*np.pi,n); P,N=s.on(wr,t+tilt*np.cos(a-ph),a,h); return s.band(P,N,w,mat,loop=True,**{'cols':2,**k})
    def studs(s,P,N,r,mat,W='skin',h=.7,n=7,**k):
        P=np.asarray(P,float).reshape(-1,3); N=nm(np.asarray(N,float).reshape(-1,3)); r=np.broadcast_to(np.asarray(r,float),(len(P),)); Vs=[];Ns=[];Fs=[];o=0; an=np.arange(n)/n*2*np.pi; D=[(1,0.),(.9,.45),(.55,.85),(0.03,1.)]; ww=weights(s.f,P,np.zeros((0,2),int),0) if isinstance(W,str) else None
        F0=np.concatenate([[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n),(i*n+j,(i+1)*n+(j+1)%n,(i+1)*n+j)] for i in range(3) for j in range(n)])
        for i in range(len(P)):
            _,B,U=frames(np.array([P[i],P[i]+N[i]]),None); b,u=B[0],U[0]
            V=np.concatenate([P[i]+r[i]*(q*(np.outer(np.cos(an),b)+np.outer(np.sin(an),u))+N[i]*z*h) for q,z in D]); G=np.concatenate([(q*(np.outer(np.cos(an),b)+np.outer(np.sin(an),u))*h+N[i]*z) for q,z in D]); Vs.append(V);Ns.append(G);Fs.append(F0+o);o+=len(V)
        V=np.concatenate(Vs); G=nm(np.concatenate(Ns)); F=np.concatenate(Fs); fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); fl=(fn*G[F[:,0]]).sum(1)<0; F=np.where(fl[:,None],F[:,::-1],F); w=np.repeat(ww,4*n,0) if ww is not None else (np.repeat(W,4*n,0) if isinstance(W,np.ndarray) and W.ndim==2 else W)
        return s.emit(mat,V,F,G,V[:,[0,2]],w,**k)
    def lathe(s,prof,O,ax,mat,n=16,W='rigid',**k):
        """Revolves (radius, height) pairs about an axis through O."""
        ax=nm(np.asarray(ax,float)); prof=np.asarray(prof,float); _,B,U=frames(np.array([O,O+ax]),None); a=np.arange(n)/n*2*np.pi; C=np.outer(np.cos(a),B[0])+np.outer(np.sin(a),U[0]); R=np.asarray(O,float)+prof[:,1][:,None,None]*ax+C[None]*prof[:,0][:,None,None]
        d=np.gradient(prof,axis=0); ref=C[None]*d[:,1][:,None,None]-ax*d[:,0][:,None,None]; sg=1 if (ref*(R-R.reshape(-1,3).mean(0))).sum()>0 else -1; return s.sheet(R,mat,True,ref*sg,W=W,**k)
    def beads_on(s,P,r,mat,W='skin',n=10,**k):
        for i,p in enumerate(P):
            q=np.linspace(-np.pi/2,np.pi/2,7); rr=r[i] if np.ndim(r) else r; w=W[i] if isinstance(W,np.ndarray) else W
            s.lathe(np.c_[np.cos(q)*rr+1e-4,np.sin(q)*rr*.94],p,[.3,.2,1],mat,n,W=(lambda P,w=w:np.repeat(w[None],len(P),0)) if isinstance(w,np.ndarray) else 'rigid' if w=='skin' else w,**k)
    # ---- bone chains ----
    def chain(s,name,parent,pts):
        """Adds dyn_<name>_0.. along pts (joint positions, last = end)."""
        pts=np.asarray(pts,float); fg=s.f; ids=[]; prev=parent
        for i,p in enumerate(pts):
            last=i==len(pts)-1; n=f'dyn_{name}_{"end" if last else i}'; s.bones.append((n,prev,p,not last)); prev=n; fg.J[n]=p
            if not last: ids.append(len(fg.names)); fg.names.append(n); fg.bi[n]=ids[-1]
        k=len(ids); pad=lambda X:np.c_[X,np.zeros((len(X),k))]; fg.WD=pad(fg.WD); s.WP=pad(s.WP)
        for q in fg.parts: q['W']=pad(q['W'])
        s.chains[name]={'ids':ids,'pts':pts,'parent':parent}; return name
    def along(s,name,P):
        """Position along a chain in bone units."""
        Q=s.chains[name]['pts']; P=np.asarray(P,float).reshape(-1,3); best=np.full(len(P),1e9); u=np.zeros(len(P))
        for i in range(len(Q)-1):
            d=Q[i+1]-Q[i]; x=((P-Q[i])@d)/(d@d); lo=-9 if i==0 else 0; hi=9 if i==len(Q)-2 else 1; xc=np.clip(x,lo,hi); e=np.linalg.norm(Q[i]+np.clip(x,0,1)[:,None]*d-P,axis=1); m=e<best-1e-9; best[m]=e[m]; u[m]=i+xc[m]
        return u
    def cw(s,name,u,root=0.):
        """Skin weights for a chain at bone-unit positions u; root = how far the parent bone reaches in."""
        c=s.chains[name]; ids=c['ids']; n=len(ids); u=np.asarray(u,float).ravel(); W=np.zeros((len(u),len(s.f.names))); x=np.clip(u-.5,0,n-1); i=np.minimum(x.astype(int),max(n-2,0)); f=x-i if n>1 else 0*x
        W[np.arange(len(u)),np.array(ids)[i]]+=1-f
        if n>1: W[np.arange(len(u)),np.array(ids)[i+1]]+=f
        k=1-sm(-.15,root+.05,u) if root else (u<0)*1.; W*=(1-k)[:,None]; W[:,s.f.bi[c['parent']]]+=k; return W
    def multi(s,names,U,X,root=.25):
        """Weights across parallel chains: X = position between chains (0..len-1), U = bone units."""
        X=np.clip(np.asarray(X,float).ravel(),0,len(names)-1); W=0
        for i,n in enumerate(names): h=np.clip(1-np.abs(X-i),0,1); W=W+s.cw(n,U,root)*h[:,None]
        return W
    # ---- blades ----
    def blade(s,P,w,mat,up,th=.18,W='rigid',**k):
        """Four-sided blade: width profile along a path, edge direction = side of up."""
        return s.tube(P,np.maximum(w,.0004),mat,4,W=W,up=up,wx=1.,wy=th,power=2,flat=True,**k)
    def sword(s,O,d,up,L=.62,H=.24,sheath='lacquer',grip='wrap',metal='gold',cord='sash',W=None,curve=.03,r=.017,guard=.034,square=False):
        """Sheathed sword: O = mouth of the sheath, d = direction towards the pommel, up = flat side normal."""
        d=nm(np.asarray(d,float)); up=nm(np.asarray(up,float)-d*(np.asarray(up,float)@d)); e=np.cross(d,up); q=lambda x:O+np.outer(x,d)+np.outer(-curve*(np.asarray(x)/L)**2,e); kw=dict(W=W,ghost=True,up=up); x=np.linspace(-L,0,14)
        s.tube(q(x),r,sheath,12,wx=1.,wy=.62,power=2.6,**kw); 
        for a,b,g in ((-L-.006,-L+.05,1.1),(-.035,.0,1.13),(-L*.36,-L*.36+.014,1.2),(-L*.18,-L*.18+.014,1.2)): s.tube(q(np.linspace(a,b,4)),r*g,metal,12,wx=1.,wy=.66,power=2.6,**kw)
        s.tube(q(np.array([.002,.004,.008,.010])),np.array([.92,1,1,.92])*guard,metal,4 if square else 16,wx=1.,wy=1.,power=5 if square else 2,W=W,ghost=True,up=up)
        h=np.linspace(.012,H,34); s.tube(q(h),r*.84*(1-.10*np.sin(np.linspace(0,np.pi,34))),grip,10,wx=1.,wy=.74,power=2.4,**kw)
        for ph in (0,np.pi): # cord wrap crossing over the grip
            z=np.linspace(.018,H-.012,64); an=z*2*np.pi/.052*1.+ph; rr=r*.84
            for sg in (1,-1): Pp=q(z)+np.outer(np.cos(an*sg+(np.pi/2))*rr*1.03,-np.cross(d,up))+np.outer(np.sin(an*sg+np.pi/2)*rr*.80,up); s.tube(Pp[::2],.0032,cord,3,W=W,ghost=True,caps=False)
        s.tube(q(np.linspace(H-.012,H+.012,5)),r*np.array([.9,1.02,1.02,.98,.7]),metal,12,wx=1.,wy=.78,power=2.4,**kw)
    def kunai(s,O,d,up,L=.15,mat='steel',grip='leather',W='rigid',r=1.):
        """Throwing knife lying flat: O = start of the blade, d towards the tip."""
        d=nm(np.asarray(d,float)); x=np.array([0,.01,.035,.6,1.])*L*.62; s.blade(O+np.outer(x,d),np.array([.004,.008,.0125,.0085,.0004])*r,mat,up,.28,W=W); s.tube(O-np.outer(np.linspace(0,L*.36,5),d),.0048*r,grip,6,W=W); c=O-d*(L*.36+.009); a=np.linspace(0,2*np.pi,13); e=nm(np.cross(d,up)); s.tube(c+np.outer(np.cos(a)*.0095*r,d)+np.outer(np.sin(a)*.0095*r,e),.0024*r,mat,5,W=W,loop=True)
    # ---- hair ----
    def cards(s,curves,mat='hair_opacity',cols=4,W='skin',seg=None,ghost=True,core=None,ao=.45):
        """Hair cards. curve = dict(P, N, w0, w1, col, v0, v1, tint, W)."""
        for c in curves:
            P=np.asarray(c['P'],float); m=len(P); N=nm(np.broadcast_to(np.asarray(c['N'],float),P.shape)); T=nm(np.gradient(P,axis=0)); B=nm(np.cross(N,T)); u=np.linspace(0,1,m); w=np.interp(u,np.linspace(0,1,len(c['w'])),c['w']); q=np.array([-.5,0,.5]); cup=c.get('cup',.12)
            G=np.stack([P+B*(x*w)[:,None]-N*(cup*w*(2*x)**2)[:,None] for x in q],1); NN=np.stack([nm(N+B*x*1.1) for x in q],1); k=c.get('col',0)%cols; fl=c.get('flip',0); X=np.array([0,.5,1.]); X=1-X if fl else X
            uv=np.stack([np.broadcast_to((k+.02+.96*X)/cols,(m,3)),np.broadcast_to(lerp(c.get('v0',0.),c.get('v1',1.),u)[:,None],(m,3))],-1); t=np.asarray(c.get('tint',(1,1,1)),float); sh=np.interp(u,[0,.25,1],[c.get('root',.7),1,1])[:,None,None]; W_=c.get('W',W); W_=np.repeat(W_[:,None],3,1) if isinstance(W_,np.ndarray) and W_.ndim==2 else W_
            p=s.sheet(G,mat,False,NN,uv=uv,W=W_,N=NN,ghost=ghost,ao=ao,tint=np.broadcast_to(t,(m,3,3))*sh)
    def tail(s,name,path,rho,n=40,w=.035,seed=0,wave=.012,mat='hair_opacity',root=0.,flat=1.,tint=(1,1,1),tips=.18,cols=4,up=(0,1,0),pick=None):
        """Bundle of hair cards around a path, tied to a bone chain. rho = radius profile."""
        rs=np.random.RandomState(seed); m=14; C=spline(path,40); L=np.linspace(0,1,40); out=[]; _,B,N=frames(C,up)
        for i in range(n):
            ph=2*np.pi*(i*.618034%1); k=math.sqrt(rs.rand())*.75+.3 if i>n*.3 else .3*rs.rand(); end=1-tips*rs.rand()*(1 if i>n*.25 else .2); u=np.linspace(0,end,m); c=np.stack([np.interp(u,L,C[:,j]) for j in range(3)],1); b=np.stack([np.interp(u,L,B[:,j]) for j in range(3)],1); e=np.stack([np.interp(u,L,N[:,j]) for j in range(3)],1); r=np.interp(u,np.linspace(0,1,len(rho)),rho)*k
            p2=ph+.5*(rs.rand()-.5)*u; wv=wave*np.sin(u*(6+4*rs.rand())+rs.rand()*6)*sm(.1,.7,u); D=np.cos(p2)[:,None]*b+np.sin(p2)[:,None]*e*flat; P=c+D*r[:,None]+b*wv[:,None]+e*(wave*.6*np.cos(u*5+rs.rand()*6)*sm(.2,.8,u))[:,None]
            wd=w*(.75+.5*rs.rand()); g=.72+.38*rs.rand(); out.append(dict(P=P,N=nm(D+1e-6),w=[wd*.55,wd,wd*1.05,wd*.8],col=rs.randint(cols) if pick is None else pick[i%len(pick)],flip=rs.randint(2),tint=np.array(tint)*g,W=s.cw(name,u*len(s.chains[name]['ids']),root)))
        s.cards(out,mat,cols)
    def feet(s,mat='cloth2',top=.13,off=.003,sole='leather',straps='straw',smooth=8,solet=.018,tris=1500):
        o=s.shell(lambda V:V[:,2]<top,off,smooth); 
        V=co(o); V[:,2]=np.maximum(V[:,2],.004); setco(o,V); s.hem(o); s.decimate(o,tris); s.add(o,mat,None,2)
        for sd in (1,-1):
            Q=s.VP[(s.VP[:,2]<.07)&(s.VP[:,0]*sd>0)][:,:2]; c=Q.mean(0); a=np.arange(40)/40*2*np.pi; D=np.c_[np.cos(a),np.sin(a)]; r=((Q-c)@D.T).max(0); r=np.array([min((r[k]/max((D[k]@D[i]),.2) for k in range(40) if D[k]@D[i]>.2)) for i in range(40)])+.006
            pts=c+D*r[:,None]; rows=[]
            for z,k in ((solet+.004,.80),(solet+.004,.96),(solet,1.),(.004,1.),(-.002,.96),(-.002,.5)): rows.append(np.c_[c+(pts-c)*k,np.full(40,z)])
            rows=rows[::-1]; o,uv=s.grid(rows,True); s.add(o,sole,uv,smooth=1)
    def cinch(s,z0,z1,h=.016,fall=.10,slope=.55):
        """Ties everything worn so far in at the waist: at most h above the body between z0 and z1, opening out beyond."""
        W=s.torso(z0-fall,z1+fall,24,72,3,tree=s.ptree); ax=s.J['Pelvis'][:2]
        for p in s.f.parts:
            P=p['P']; k=(P[:,2]>z0-fall)&(P[:,2]<z1+fall)&(s.armw(p['W'])<.3)
            if p.get('ghost') and not p.get('tie'): continue
            if not k.any(): continue
            V=P[k]; c=W.at(W.c,V[:,2]); d=V[:,:2]-c[:,:2]; r=np.linalg.norm(d,axis=1); a=np.arctan2(d[:,0],-d[:,1]); z=V[:,2]; e=np.maximum(np.maximum(z0-z,z-z1),0); m=W.rad(z,a)+h*(.45+.55*np.clip(r/np.maximum(W.rad(z,a)+.06,1e-3),0,1))+slope*e+3*e*e; q=np.minimum(r,m); V[:,:2]=c[:,:2]+d*(q/np.maximum(r,1e-6))[:,None]; P[k]=V
        s._ok={}
    # ---- textures ----
    def paint(s,part='head',size=None): return Paint(s,part,size)
    def finish(s,rays=26):
        bake(s,rays); write_east(s,f'{OUT}/{s.cls}.glb')
class Paint:
    """Edits the colour texture of the scanned body with functions of the 3D position of each texel."""
    def __init__(p,s,part,size=None):
        fg=s.f; j=fg.g.j; p.s=s; m=j['materials'][fg.mat[part]]; t=j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]; p.src=t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source')); b=j['bufferViews'][j['images'][p.src]['bufferView']]; o=b.get('byteOffset',0); f=f'{S}/east/tmp_{s.cls}_{part}.jpg'; open(f,'wb').write(s.images[p.src] if p.src in s.images else fg.g.bin[o:o+b['byteLength']])
        im=bpy.data.images.load(f); im.colorspace_settings.name='Non-Color'; 
        if size: im.scale(size,size)
        w,h=im.size; a=np.zeros(w*h*4,np.float32); im.pixels.foreach_get(a); p.img=a.reshape(h,w,4)[::-1,:,:3].copy(); p.f=f; p.h,p.w=h,w
        p.pos=np.full((h,w,3),np.nan,np.float32); p.nor=np.zeros((h,w,3),np.float32); F=fg.F[part]; UV=fg.UV*[w,h]-.5
        for f_ in F:
            q=UV[f_]; lo=np.maximum(np.floor(q.min(0)-1),0).astype(int); hi=np.minimum(np.ceil(q.max(0)+1),[w-1,h-1]).astype(int)
            if (hi<lo).any(): continue
            x,y=np.meshgrid(np.arange(lo[0],hi[0]+1),np.arange(lo[1],hi[1]+1)); d=(q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(q[1,1]-q[0,1])
            if abs(d)<1e-6: continue
            l1=((x-q[0,0])*(q[2,1]-q[0,1])-(q[2,0]-q[0,0])*(y-q[0,1]))/d; l2=((q[1,0]-q[0,0])*(y-q[0,1])-(x-q[0,0])*(q[1,1]-q[0,1]))/d; l0=1-l1-l2; e=-.6/max(1,abs(d)**.5); k=(l0>e)&(l1>e)&(l2>e)
            if not k.any(): continue
            L=np.stack([l0,l1,l2],-1)[k]; p.pos[y[k],x[k]]=L@fg.P[f_]; p.nor[y[k],x[k]]=L@fg.N[f_]
        p.ok=~np.isnan(p.pos[...,0]); p.pos=np.nan_to_num(p.pos,nan=9.)
    def blend(p,m,col): m=np.clip(m,0,1)[...,None]*p.ok[...,None]; p.img=p.img*(1-m)+np.asarray(col)*m
    def mul(p,m,k): m=np.clip(m,0,1)[...,None]*p.ok[...,None]; p.img=p.img*(1-m+m*np.asarray(k))
    def blur(p,A,r):
        f=np.fft.rfft2(A,axes=(0,1)); fy=np.fft.fftfreq(A.shape[0])[:,None]; fx=np.fft.rfftfreq(A.shape[1])[None]; g=np.exp(-2*(np.pi*r)**2*(fx**2+fy**2)); return np.fft.irfft2(f*(g[...,None] if A.ndim==3 else g),A.shape[:2],axes=(0,1))
    def save(p,q=88):
        k=p.ok*1.; e=p.img*k[...,None] # grow the islands so seams do not pick up old colours
        for r_ in (2,5,12): b=p.blur(k,r_); c=p.blur(p.img*k[...,None],r_)/np.maximum(b,1e-4)[...,None]; m=(~p.ok)&(b>.02); e=np.where((m&(e.sum(-1)==0))[...,None],c,e)
        p.img=np.where((e.sum(-1)>0)[...,None],e,p.img)
        im=bpy.data.images.new('p',p.w,p.h); im.colorspace_settings.name='Non-Color'; b=np.ones((p.h,p.w,4),np.float32); b[...,:3]=np.clip(p.img,0,1)[::-1]; im.pixels.foreach_set(b.ravel()); im.file_format='JPEG'; f=p.f.replace('.jpg','_o.jpg'); im.filepath_raw=f; im.save(quality=q); p.s.images[p.src]=open(f,'rb').read()
def uvpoint(fg,u,v,part='head'):
    """3D point and normal of a texture coordinate."""
    F=fg.F[part]; q=fg.UV[F]; d=(q[:,1,0]-q[:,0,0])*(q[:,2,1]-q[:,0,1])-(q[:,2,0]-q[:,0,0])*(q[:,1,1]-q[:,0,1]); d=np.where(np.abs(d)<1e-12,1e-12,d)
    l1=((u-q[:,0,0])*(q[:,2,1]-q[:,0,1])-(q[:,2,0]-q[:,0,0])*(v-q[:,0,1]))/d; l2=((q[:,1,0]-q[:,0,0])*(v-q[:,0,1])-(u-q[:,0,0])*(q[:,1,1]-q[:,0,1]))/d; L=np.stack([1-l1-l2,l1,l2],1); i=L.min(1).argmax(); return L[i]@fg.P[F[i]],nm(L[i]@fg.N[F[i]])
def bake(s,rays=26,dist=.20):
    fg=s.f; V=[tuple(p) for p in fg.P]; F=[]
    for n in ('head','body'):
        f=fg.F[n]; f=f[s.headkeep[f].all(1)] if n=='head' else f[s.keepmask[f].all(1)]; F+=[tuple(map(int,x)) for x in f]
    o=len(V)
    for p in fg.parts:
        if 'opacity' in p['mat']: continue
        V+=[tuple(x) for x in p['P']]; F+=[tuple(map(int,x)) for x in p['F']+o]; o+=len(p['P'])
    t=BVHTree.FromPolygons(V,F); i=np.arange(rays)+.5; ph=i*2.399963; z=np.sqrt(1-i/rays); r=np.sqrt(1-z*z); H=np.c_[r*np.cos(ph),r*np.sin(ph),z]
    for p in fg.parts:
        P=p['P'];N=p['N'];E=np.concatenate([p['F'][:,[0,1]],p['F'][:,[1,2]]]); up=np.where(np.abs(N[:,2:])<.9,[[0,0,1.]],[[1.,0,0]]); T=nm(np.cross(up,N)); B=np.cross(N,T); C=np.zeros(len(P))
        for k in range(len(P)):
            s0=Vector(P[k]+N[k]*.003); D=H@np.array([T[k],B[k],N[k]]); hit=0
            for d in D:
                h=t.ray_cast(s0,Vector(d),dist)
                if h[0] is not None: hit+=1-(h[3]/dist)**.7
            C[k]=1-hit/rays
        p['C']=np.clip(lap(C[:,None],E,2)[:,0]*1.12,p.get('ao',.24),1)**1.2
def write_east(s,path):
    fg=s.f; g=fg.g; j=json.loads(json.dumps(g.j)); out=bytearray(); bvs=[]; accs=[]; M0=np.linalg.inv(Y2Z)@fg.toW
    k=np.linalg.norm(fg.toW[:3,0]); 
    def bv(data,target=None):
        while len(out)%4: out.append(0)
        bvs.append({'buffer':0,'byteOffset':len(out),'byteLength':len(data),**({'target':target} if target else {})}); out.extend(data); return len(bvs)-1
    def acc(a,ty,target,norm=False,mm=False):
        a=np.ascontiguousarray(a); d={'bufferView':bv(a.tobytes(),target),'componentType':{'uint8':5121,'uint16':5123,'uint32':5125,'float32':5126}[a.dtype.name],'count':len(a),'type':ty}
        if norm: d['normalized']=True
        if mm: d['min']=a.min(0).tolist(); d['max']=a.max(0).tolist()
        accs.append(d); return len(accs)-1
    sk=j['skins'][j['nodes'][fg.mi]['skin']]; ib=g.acc(g.j['skins'][j['nodes'][fg.mi]['skin']]['inverseBindMatrices']).astype(np.float64)
    # extra bones: pure translations below their parent
    pk=0.895/s.Wn[fg.joints[fg.names.index('Pelvis')]][1,3]; toModel=np.linalg.inv(Y2Z@np.diag([pk,pk,pk,1])); MB=np.linalg.inv(Y2Z@np.diag([pk,pk,pk,1]))@fg.toW; node={n:i for n,i in zip([x for x in fg.names if not x.startswith('dyn_')],fg.joints)}; Wn=dict(s.Wn); ibs=[ib]
    for n,par,p,skin in s.bones:
        ip=node[par]; Wp=Wn[ip]; q=toModel@np.r_[p,1.]; lt=(np.linalg.inv(Wp)@q)[:3]; Wb=Wp.copy(); Wb[:3,3]=q[:3]; j['nodes'].append({'name':n,'translation':[float(x) for x in lt]}); i=len(j['nodes'])-1; j['nodes'][ip].setdefault('children',[]).append(i); node[n]=i; Wn[i]=Wb
        if skin: sk['joints'].append(i); ibs.append((np.linalg.inv(Wb)@MB).T.reshape(1,16))
    assert len(sk['joints'])<256
    sk['inverseBindMatrices']=acc(np.concatenate(ibs).astype(np.float32),'MAT4',None)
    used={'body':[],'head':[],'opacity':[]}
    for i,im in enumerate(j.get('images',[])):
        b=g.j['bufferViews'][im['bufferView']]; o=b.get('byteOffset',0); data=s.images.get(i,g.bin[o:o+b['byteLength']]); im['_d']=data
    prims=[]; mats=[json.loads(json.dumps(m)) for m in j['materials']]
    def prim(P,N,UV,JO,WE,F,mi,C=None):
        P=(np.c_[P,np.ones(len(P))]@fg.toM.T)[:,:3].astype(np.float32); N=nm(N@fg.toW[:3,:3]).astype(np.float32)
        if JO is None: o=np.argsort(-WE,axis=1)[:,:4]; JO=o; WE=np.take_along_axis(WE,o,1)
        WE=WE/WE.sum(1,keepdims=True); q=np.round(WE*255).astype(int); q[:,0]+=255-q.sum(1); JO=np.where(q>0,JO,0)
        at={'POSITION':acc(P,'VEC3',34962,mm=True),'NORMAL':acc(N,'VEC3',34962),'TEXCOORD_0':acc(UV.astype(np.float32),'VEC2',34962),'JOINTS_0':acc(JO.astype(np.uint8),'VEC4',34962),'WEIGHTS_0':acc(q.astype(np.uint8),'VEC4',34962,norm=True)}
        if C is not None: c=np.round(np.clip(C,0,1)*255).astype(np.uint8); at['COLOR_0']=acc(np.c_[c,np.full(len(c),255,np.uint8)],'VEC4',34962,norm=True)
        prims.append({'attributes':at,'indices':acc(F.astype(np.uint16 if len(P)<65536 else np.uint32).reshape(-1,1),'SCALAR',34963),'material':mi})
    for n,F in fg.F.items():
        if n=='opacity' and s.noopacity: 
            F=F[s.opkeep[F].all(1)] if hasattr(s,'opkeep') else F[:0]
        F=F[s.keepmask[F].all(1)] if n=='body' else F[s.headkeep[F].all(1)] if n=='head' else F
        if not len(F): continue
        u,inv=np.unique(F,return_inverse=True); prim(fg.P[u],fg.N[u],fg.UV[u],fg.JO[u],fg.WE[u],inv.reshape(-1,3),fg.mat[n])
    by={}
    for p in fg.parts: by.setdefault(p['mat'],[]).append(p)
    for n,ps in by.items():
        m={'name':n,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.8},'doubleSided':True}
        if n in s.embed:
            e=s.embed[n]; m['pbrMetallicRoughness'].update(e.get('pbr',{}))
            if 'png' in e: j['images'].append({'mimeType':'image/png' if e['png'].endswith('png') else 'image/jpeg','_d':open(e['png'],'rb').read()}); j['textures'].append({'source':len(j['images'])-1,'sampler':0}); m['pbrMetallicRoughness']['baseColorTexture']={'index':len(j['textures'])-1}; m.update(e.get('extra',{}))
        mats.append(m); off=0; A=[[] for _ in range(6)]
        for p in ps:
            for a,x in zip(A,[p['P'],p['N'],p['UV'],p['W'],p['F']+off,p['C'][:,None]*p.get('K',np.ones((len(p['P']),3)))]): a.append(x)
            off+=len(p['P'])
        P,N,UV,W,F,C=[np.concatenate(a) for a in A]; prim(P,N,UV,None,W,F,len(mats)-1,C)
    # drop unused materials and images
    um=sorted({p['material'] for p in prims}); rm={a:i for i,a in enumerate(um)}; mats=[mats[i] for i in um]; [p.__setitem__('material',rm[p['material']]) for p in prims]
    refs=[]
    def walk(x):
        if isinstance(x,dict):
            for k_,v in x.items():
                if k_.endswith('Texture') and isinstance(v,dict) and 'index' in v: refs.append(v)
                walk(v)
        elif isinstance(x,list): [walk(v) for v in x]
    walk(mats); ut=sorted({r['index'] for r in refs}); rt={a:i for i,a in enumerate(ut)}; [r.__setitem__('index',rt[r['index']]) for r in refs]; tex=[json.loads(json.dumps(j['textures'][i])) for i in ut]; ims=[]
    for t in tex:
        e=t.get('extensions',{}).get('EXT_texture_webp'); h=e if e else t; im=j['images'][h['source']]; ims.append({'mimeType':im['mimeType'],'bufferView':bv(im['_d'])}); h['source']=len(ims)-1
    j['textures']=tex; j['images']=ims; j['materials']=mats; j['meshes'][j['nodes'][fg.mi]['mesh']]={'name':'fighter','primitives':prims}; j['accessors']=accs; j['bufferViews']=bvs; j.pop('animations',None)
    while len(out)%4: out.append(0)
    j['buffers']=[{'byteLength':len(out)}]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
    open(path,'wb').write(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(out),len(js),b'JSON')+js+struct.pack('<I4s',len(out),b'BIN\0')+bytes(out))
    tr={n:sum(len(p['F']) for p in ps) for n,ps in by.items()}; tot=sum(accs[p['indices']]['count']//3 for p in prims); by2={}
    for p in fg.parts: q=p['mat']+' '+p.get('src','?'); by2[q]=by2.get(q,0)+len(p['F'])
    print('PARTS',sorted(((v,k) for k,v in by2.items()),reverse=True)[:45]); print('WROTE',s.cls,len(out)//1024,'KB','tris',tot,'mats',len(mats),'joints',len(sk['joints']),'chains',list(s.chains),tr)
