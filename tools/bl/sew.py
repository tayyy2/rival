from lib import *
L2R=np.array([-1,1,1.])
def lap_rows(W):
    m=W.mean(1); 
    for _ in range(4): m[1:-1]=(m[:-2]+2*m[1:-1]+m[2:])/4
    return np.repeat(m,W.shape[1],0)
class Tailor:
    def __init__(s,cls,model,keep_hands=True):
        s.f=fg=Fighter(model); s.cls=cls; J=fg.J; s.J=J
        hf=fg.F['head']; hc=fg.P[hf].mean(1); hf=hf[~((hc[:,1]>J['Neck'][1]+.085)&(hc[:,2]<J['Neck'][2]+.09))]; F=np.concatenate([fg.F['body'],hf]); u,inv=np.unique(F,return_inverse=True); o=mesh_obj('proxy',fg.P[u],inv.reshape(-1,3))
        active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0008); bpy.ops.mesh.fill_holes(sides=0); bpy.ops.object.mode_set(mode='OBJECT')
        m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.011; apply(o)
        # keep the biggest shell only
        E=edges(o); n=len(o.data.vertices); lab=np.arange(n)
        for _ in range(400):
            a=lab.copy(); np.minimum.at(a,E[:,0],lab[E[:,1]]); np.minimum.at(a,E[:,1],lab[E[:,0]]); a=a[a]
            if (a==lab).all(): break
            lab=a
        big=np.bincount(lab).argmax(); bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[v for v in bm.verts if lab[v.index]!=big],context='VERTS'); bm.to_mesh(o.data); bm.free()
        s.proxy=o; s.keepmask=fg.grp(['Hand','Finger'])>.5 if keep_hands else np.zeros(len(fg.P),bool)
        s.VP=co(o); s.EP=edges(o); s.tree=s.ptree=bvh(o); s.WP=weights(fg,s.VP,s.EP,2)
        s.PP=polys(o); print('proxy',len(s.VP))
    def outer(s,noarm=False):
        """Surface tree of the body plus everything worn so far."""
        key=(len(s.f.parts),noarm)
        if getattr(s,'_ok',None)!=key:
            V=[s.VP];F=[p for p in s.PP]; aw=s.armw(s.WP)
            if noarm: F=[p for p in F if aw[p[0]]<.5]
            n=len(s.VP)
            for p in s.f.parts:
                f=p['F']; f=f[s.armw(p['W'])[f[:,0]]<.5] if noarm else f; V.append(p['P']); F+=[tuple(map(int,x)) for x in f+n]; n+=len(p['P'])
            s._t=BVHTree.FromPolygons([tuple(v) for v in np.concatenate(V)],F); s._ok=key
        return s._t
    def far(s,c,d,lim=.2,gap=.045,tree=None):
        """Distance to the outermost layer in a direction."""
        t=tree or s.outer(); c=np.asarray(c,float); d=np.asarray(d,float); at=0; best=None
        for _ in range(8):
            h=t.ray_cast(Vector(c+d*(at+1e-4)),Vector(d),lim-at)
            if h[0] is None: break
            x=at+1e-4+h[3]
            if best is not None and x-best>gap: break
            best=x; at=x
        return best
    def clear(s,o,margin=.004,lim=.05,noarm=True,smooth=3):
        """Pushes a garment outside everything worn beneath it."""
        t=s.outer(noarm); V=co(o); N=norms(o); d=np.zeros(len(V))
        for i in range(len(V)):
            x=s.far(V[i]-N[i]*margin,N[i],lim,.03,t)
            if x is not None: d[i]=x
        E=edges(o); k=d.copy()
        for _ in range(smooth): k=np.maximum(k,lap(k[:,None],E,1)[:,0])
        k=np.maximum(d,lap(k[:,None],E,2)[:,0]); setco(o,V+N*k[:,None])
    # --- body parameters -------------------------------------------------
    def arm_t(s,V):
        """Distance along the nearer arm in bone units: 0 shoulder, 1 elbow, 2 wrist; plus the axis point."""
        A=np.where(V[:,:1]>=0,1,-1)*[1,0,0]+[0,1,1]; Q=V*A; a,b,c=s.J['L_UpperArm'],s.J['L_Forearm'],s.J['L_Hand']
        t1=((Q-a)@(b-a))/((b-a)@(b-a)); t2=((Q-b)@(c-b))/((c-b)@(c-b)); t=np.where(t2>0,1+t2,np.minimum(t1,1)); ax=np.where((t2>0)[:,None],b+t2[:,None]*(c-b),a+np.minimum(t1,1)[:,None]*(b-a))
        return t,ax*A
    def armw(s,W): return sum(W[:,i] for i,n in enumerate(s.f.names) if any(k in n for k in ('UpperArm','Forearm','Hand','Finger')))
    def legw(s,W): return sum(W[:,i] for i,n in enumerate(s.f.names) if any(k in n for k in ('Thigh','Calf','Foot','Toe')))
    # --- parts -----------------------------------------------------------
    def shell(s,sel,off=.01,smooth=6,name='shell'):
        """Copy of the body surface where sel(V) is true, relaxed and pushed outwards."""
        k=sel(s.VP); V=s.VP; 
        X=lap(V,s.EP,smooth); o=mesh_obj(name,X,s.PP); N=nm(lap(norms(o),s.EP,3)); d=off(V) if callable(off) else off
        # never sink into the body
        X=X+N*np.maximum(((V-X)*N).sum(1),0)[:,None]*.6+N*(d if np.isscalar(d) else d[:,None]); setco(o,X)
        bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not k[v.index]],context='VERTS'); bm.to_mesh(o.data); bm.free()
        s.trim(o); return o
    def trim(s,o,it=24):
        """Straightens the voxel stair-steps along open borders."""
        E=edges(o); cnt=np.zeros(len(E),int); key={tuple(sorted(e)):i for i,e in enumerate(E)}
        for p in polys(o):
            for a,b in zip(p,p[1:]+p[:1]): cnt[key[tuple(sorted((a,b)))]]+=1
        B=E[cnt==1]; X=co(o); on=np.zeros(len(X)); on[B.ravel()]=1
        if len(B): X=lap(X,B,it,.5); near=lap(on[:,None],E,3)[:,0]; X=np.where((on>0)[:,None],X,lap(X,E,3,.5,np.minimum(near*3,1)))
        setco(o,X); s.border=on>0; return on>0
    def hem(s,o,d=.005):
        bm=bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); be=[e for e in bm.edges if len(e.link_faces)==1]; nr={v:v.normal.copy() for e in be for v in e.verts}
        r=bmesh.ops.extrude_edge_only(bm,edges=be); nv=[x for x in r['geom'] if isinstance(x,bmesh.types.BMVert)]
        kd={tuple(round(c,6) for c in v.co):n for v,n in nr.items()}
        for v in nv: v.co-=kd.get(tuple(round(c,6) for c in v.co),Vector((0,0,0)))*d
        bm.to_mesh(o.data); bm.free()
    def decimate(s,o,tris):
        n=sum(len(p)-2 for p in polys(o))
        if n>tris: m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/n; apply(o)
    def add(s,o,mat,uv=None,smooth=6,rigid=False,W=None,only=None,flat=False,wfn=None,ao=.24):
        """Registers a garment: uv='cube' (metres) or per-vertex array."""
        V=co(o); E=edges(o); 
        if W is None: W=weights(s.f,V,E,smooth,rigid,only=only)
        if wfn is not None: W=wfn(V,W)
        F=[];
        for p in polys(o):
            for k in range(1,len(p)-1): F.append((p[0],p[k],p[k+1]))
        F=np.array(F); N=norms(o)
        if flat: # split vertices per face for hard edges
            i=F.ravel(); V=V[i];W=W[i]; uv=uv[i] if uv is not None else None; F=np.arange(len(i)).reshape(-1,3); n=nm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])); N=np.repeat(n,3,0)
        if uv is None:
            fn=np.abs(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])); c=fn.argmax(1); key=F.astype(np.int64)*3+c[:,None]; u,inv=np.unique(key,return_inverse=True); i=u//3;c=u%3
            V,N,W=V[i],N[i],W[i]; F=inv.reshape(-1,3); uv=np.where((c==0)[:,None],V[:,[1,2]],np.where((c==1)[:,None],V[:,[0,2]],V[:,[0,1]]))
        s.f.parts.append({'mat':mat,'P':V,'N':N,'UV':uv,'W':W,'F':F,'C':np.ones(len(V)),'ao':ao}); bpy.data.objects.remove(o)
    def grid(s,P,closed=False,name='grid',out=None):
        """P[nv][nu] points -> quad sheet; returns object and metre UVs."""
        P=np.asarray(P,float); nv,nu=P.shape[:2]; 
        if closed: P=np.concatenate([P,P[:,:1]],1); nu+=1
        F=[(a*nu+b,a*nu+b+1,(a+1)*nu+b+1,(a+1)*nu+b) for a in range(nv-1) for b in range(nu-1)]
        du=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P.mean(0) if not closed else P[nv//2],axis=0),axis=1))]; dv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1))]
        uv=np.stack(np.meshgrid(du,-dv),-1).reshape(-1,2); V=P.reshape(-1,3); fn=np.array([np.cross(V[f[1]]-V[f[0]],V[f[3]]-V[f[0]]) for f in F]); fc=np.array([V[list(f)].mean(0) for f in F]); r=np.array([f[0]//nu for f in F])
        ref=out if out is not None else (fc-P[:,:-1].mean(1)[r] if closed else None)
        if ref is not None:
            if np.ndim(ref)==1: ref=np.tile(ref,(len(F),1))
            if len(ref)!=len(F): ref=np.asarray(ref)[r]
            if (nm(fn)*ref).sum()<0: F=[f[::-1] for f in F]
        o=mesh_obj(name,V,F); return o,uv
    def weld(s,o):
        """Closed grids carry a duplicated seam column; average its normals via a merge-free copy."""
    def ray(s,c,d,far=.6,tree=None):
        h=(tree or s.tree).ray_cast(Vector(c),Vector(d),far); return h[3] if h[0] is not None else None
    def girth(s,c,u,v,n=48,sm=3,lim=.32,tree=None):
        """Radii of the body around point c in the plane (u,v)."""
        a=np.arange(n)/n*2*np.pi; r=np.array([s.far(c,u*math.cos(t)+v*math.sin(t),lim,tree=tree) or np.nan for t in a]); r=np.where(r>lim,np.nan,r); ok=~np.isnan(r); r=np.interp(np.arange(n),np.arange(n)[ok],r[ok],period=n) if ok.any() else np.full(n,.1)
        for _ in range(sm): r=np.maximum(r*.0+ (np.roll(r,1)+2*r+np.roll(r,-1))/4, r*.0)
        return a,r
    def belt(s,z0,z1,off=.012,n=64,rows=6,fold=0.,mat='cloth2',tilt=0.,bulge=.004,add=True,seed=0):
        """Sash or belt wrapped around the waist."""
        R=[]; rs=np.random.RandomState(seed); ph=rs.rand(4)*6
        c0=np.array([0,s.J['Pelvis'][1]+.0,0]); base=[]
        for z in np.linspace(z0,z1,5): a,r=s.girth(c0+[0,0,z],np.array([1.,0,0]),np.array([0,1.,0]),n,tree=s.outer(True)); base.append(r)
        r=np.max(base,0)
        for _ in range(4): r=np.maximum(r,(np.roll(r,1)+np.roll(r,-1))/2)
        for i in range(rows):
            t=i/(rows-1); z=z1+(z0-z1)*t; e=off+bulge*math.sin(math.pi*t)+(fold*np.sin(t*rows*2.1+ph[0]+.5*np.sin(a*2+ph[1])) if fold else 0); 
            rr=r+e; R.append(np.c_[np.cos(a)*rr+c0[0],np.sin(a)*rr+c0[1],np.full(n,z)+tilt*np.sin(a)])
        # tuck both edges in
        for i,k in ((0,0),(len(R),-1)):
            e=R[k]*1.; d=(e[:,:2]-c0[:2]); e[:,:2]=c0[:2]+d*(1-.012/np.linalg.norm(d,axis=1))[:,None]; R.insert(i,e)
        o,uv=s.grid(R,True); 
        if add: s.add(o,mat,uv,smooth=8)
        return a,r+off,c0
    def ribbon(s,path,width,tree,off=.004,mat='cloth2',th=.004,cols=5,smooth=5,side=None,add=True,rigid=False,free=0):
        """Flat band laid over a surface along a path of points (projected onto tree)."""
        P=np.asarray(path,float); X=[];N=[]
        for p in P:
            h=tree.find_nearest(Vector(p)); X.append(h[0]); N.append(h[1])
        X=np.array(X);N=np.array(N)
        for _ in range(3): N[1:-1]=(N[:-2]+2*N[1:-1]+N[2:])/4; X[1:-1]=(X[:-2]+2*X[1:-1]+X[2:])/4
        if free: # the first points stand up around the neck instead of lying on the cloth
            fk=np.clip((free+2-np.arange(len(X)))/5.,0,1)[:,None]; X=X*(1-fk)+P*fk; c=np.array([0,P[:free,1].min(),0]); o_=P-c; o_[:,2]=0; N=N*(1-fk)+nm(o_+[0,0,1e-6])*fk
        N=nm(N); T=nm(np.gradient(X,axis=0)); B=nm(np.cross(N,T)); rows=[]
        ws=np.linspace(-.5,.5,cols)
        for i in range(len(X)):
            row=[]
            for w in ws:
                q=X[i]+B[i]*w*width; h=tree.find_nearest(Vector(q)); n=np.array(h[1]); n=n if n@N[i]>0 else -n; n=nm(n+N[i]); q2=np.array(h[0])+n*(off+th*(1-(2*abs(w))**6)); q=q2 if not free else q2*(1-fk[i])+(q+N[i]*(off+th*.5))*fk[i]; row.append(q)
            n=N[i]; row=[row[0]-n*th*1.2]+row+[row[-1]-n*th*1.2]; rows.append(row)
        R=np.array(rows); 
        for _ in range(2): R[1:-1]=(R[:-2]+2*R[1:-1]+R[2:])/4
        o,uv=s.grid(R,out=N); 
        if add: s.add(o,mat,uv,smooth=smooth,rigid=rigid)
        else: return o,uv
    def rope(s,path,r,mat='cloth2',n=8,twist=0,**k):
        P=np.asarray(path,float); T=nm(np.gradient(P,axis=0)); up=np.array([0,0,1.]); R=[]; prev=None
        for i in range(len(P)):
            u=np.cross(T[i],up) if prev is None else prev-T[i]*(prev@T[i]); u=nm(u if np.linalg.norm(u)>1e-4 else np.cross(T[i],[1,0,0])); v=np.cross(T[i],u); prev=u; a=np.arange(n)/n*2*np.pi; rr=r*(1+ (.18*np.cos(a*2+i*twist) if twist else 0)); R.append(P[i]+np.outer(np.cos(a)*rr,u)+np.outer(np.sin(a)*rr,v))
        o,uv=s.grid(R,True); s.add(o,mat,uv,**k)
    def gloves(s,mat='glove',puff=.0015):
        fg=s.f; m=fg.grp(['Hand','Finger'])>.45; F=fg.F['body']; F=F[m[F].all(1)]; u,inv=np.unique(F,return_inverse=True); P=fg.P[u]+fg.N[u]*puff; N=fg.N[u]
        ax=np.abs(N).argmax(1)[:,None]; uv=np.where(ax==0,P[:,[1,2]],np.where(ax==1,P[:,[0,2]],P[:,[0,1]])); fg.parts.append({'mat':mat,'P':P,'N':N,'UV':uv,'W':fg.WD[u],'F':inv.reshape(-1,3),'C':np.ones(len(u))}); s.keepmask[:]=False
    def bare_arms(s): s.keepmask|=s.f.grp(['Hand','Finger','Forearm'])>.5
    def vest(s,mat,off=.016,z0=.95,vneck=None,neck=.095,smooth=16,armhole=.35,tris=5000,uv='cyl',square=None,**k):
        """Sleeveless body garment or cuirass."""
        nk=s.J['Neck']
        def sel(V):
            t,_=s.arm_t(V); ok=(V[:,2]>z0)&(s.armw(s.WP)<armhole)&~((V[:,2]>nk[2]-.06)&(np.hypot(V[:,0],(V[:,1]-nk[1])*.85)<neck))&(V[:,2]<nk[2]+.02)
            fr=V[:,1]<nk[1]
            if vneck: ok&=~(fr&(np.abs(V[:,0])<np.clip((V[:,2]-vneck)*.45,0,.11)))
            if square: ok&=~((np.abs(V[:,0])<square[1])&(V[:,2]>square[0]+.03*(~fr)))
            return ok
        o=s.shell(sel,off,smooth); s.clear(o,.006,.06); s.top=bvh(o); s.hem(o,.014); s.decimate(o,tris); V=co(o); a=np.arctan2(V[:,0],-V[:,1]); u=np.c_[a*.17,V[:,2]] if uv=='cyl' else None
        s.add(o,mat,u,4,**k); return s.top
    def skirt(s,mat,ztop=1.0,zbot=.5,flare=.10,arcs=((-180,180),),off=.02,fold=.012,nf=9,sim=True,rows=26,swing=.85,frames=22,hem=.006,uvs=1,rigid=False,seed=1,lift=0.):
        """Hanging panels around the hips; arcs are degrees, 0 = front, 90 = left."""
        c0=np.array([0,s.J['Pelvis'][1],0]); rs=np.random.RandomState(seed)
        for (d0,d1) in arcs:
            full=d1-d0>=359; n=max(5,int((d1-d0)/(3.6 if fold or sim else 6))); a=np.radians(np.linspace(d0,d1,n,endpoint=not full)); D=np.c_[np.sin(a),-np.cos(a)]; ph=rs.rand()*6; P=[]
            hip=np.array([max(filter(None,[s.ray(c0+[0,0,z],np.array([d[0],d[1],0]),.4) for z in (ztop,.95,.9,.86)]+[.08])) for d in D]); hip=np.minimum(hip,.21); 
            for _ in range(4): hip[1:-1]=np.maximum(hip[1:-1],(hip[:-2]+hip[2:])/2)
            ot=s.outer(True); r0=np.array([(s.far(c0+[0,0,ztop],np.array([d[0],d[1],0]),.32,tree=ot) or .13) for d in D]); hip=np.maximum(hip,r0-.005)
            for i in range(rows):
                t=i/(rows-1); r=r0+(hip-r0)*sm(0,.25,t)+off+flare*t+lift*math.sin(math.pi*min(1,t*3))+(fold*sm(.05,.9,t)*np.sin(a*nf+ph+.6*np.sin(a*2)) if fold else 0); P.append(np.c_[c0[:2]+D*r[:,None],np.full(n,ztop+(zbot-ztop)*t)])
            o,uv=s.grid(P,full,out=nm(np.c_[D.mean(0)[None]*0+0,0]) if False else (None if full else np.r_[D[n//2],0.]))
            if sim:
                V=co(o); cloth(o,s.proxy,np.clip(sm(ztop-.09,ztop-.03,V[:,2]),0,1),frames,mass=.3,bend=1.,tension=16)
            s.clear(o,.004,.05)
            i=[s.f.bi[x] for x in ('Pelvis','L_Thigh','R_Thigh','Spine')]
            def wf(V,W):
                W=np.zeros((len(V),len(s.f.names))); h=swing*sm(.98,.62,V[:,2]); x=V[:,0]
                if rigid: h[:]=h.mean()*1.; x=np.full(len(V),x.mean())
                l=sm(-.10,.10,x); W[:,i[0]]=1-h; W[:,i[1]]=h*l; W[:,i[2]]=h*(1-l); u=sm(1.0,1.1,V[:,2]); W*=(1-u)[:,None]; W[:,i[3]]+=u; return W
            nv=len(o.data.vertices); s.hem(o,hem); uv=uv if len(o.data.vertices)==nv else None
            s.add(o,mat,uv,0,W=np.ones((len(co(o)) if True else 0,len(s.f.names))),wfn=wf)
    def board(s,mat,t0,t1,half=62,off=.02,sides=(1,-1),flare=.02,rim=None,uvflip=False):
        """Curved plate hanging outside the upper arm."""
        for sd in sides:
            A,B=[s.J['L_'+x]*[sd,1,1] for x in ('UpperArm','Forearm')]; d=nm(B-A); u=np.array([sd*1.,0,0]); u=nm(u-d*(u@d)); u=nm(u+np.array([0,0,.35])); u=nm(u-d*(u@d)); v=np.cross(d,u); P=[]; an=np.radians(np.linspace(-half,half,15))
            base=max(filter(None,[s.ray(A+(B-A)*t,u,.2) for t in np.linspace(max(t0,.15),min(t1,.95),6)]+[.05]))
            for t in np.linspace(t0,t1,12):
                r=.105; c=A+(B-A)*t+u*(base+off-r+flare*t); P.append([c+u*math.cos(x)*r+v*math.sin(x)*r*1.0 for x in an])
            P=np.array(P); o,uv=s.grid(P,out=u); s.solid(o,.007)
            W=np.zeros((len(co(o)),len(s.f.names))); n='L' if sd>0 else 'R'; W[:,s.f.bi[n+'_UpperArm']]=.8; W[:,s.f.bi[n+'_Clavicle']]=.2
            V=co(o); q=V-A; s.add(o,mat,np.c_[q@v,-(q@d)],0,W=W)
            if rim: s.rope(list(P[0]+u*.002)+list(P[1:,-1])+list(P[-1][::-1][1:])+list(P[::-1][1:,0]),.006,rim,6,W=None,only=None,rigid=False,wfn=lambda V,W_,n=n:s.arm_rigid(V,n))
    def arm_rigid(s,V,n):
        W=np.zeros((len(V),len(s.f.names))); W[:,s.f.bi[n+'_UpperArm']]=.8; W[:,s.f.bi[n+'_Clavicle']]=.2; return W
    def solid(s,o,th): m=o.modifiers.new('s','SOLIDIFY'); m.thickness=th; m.offset=-1; apply(o)
    def cape(s,mat,ztop=1.485,zbot=.34,w0=.175,w1=.34,back=.03,fold=.028,nf=5,frames=30,n=44,rows=44):
        P=[]; ot=s.outer(True)
        for i in range(rows):
            t=i/(rows-1); z=ztop+(zbot-ztop)*t; w=w0+(w1-w0)*sm(0,.8,t); row=[]
            for k in range(n):
                q=k/(n-1)*2-1; x=q*w; h=ot.ray_cast(Vector((x*.8,.9,max(z,.75))),Vector((0,-1,0)),1.2); y=h[0][1] if h[0] is not None and h[0][1]>-.02 else -.02; row.append([x,y,z,q])
            row=np.array(row); y=row[:,1]
            for _ in range(8): y[1:-1]=np.maximum(y[1:-1]*.5+(y[:-2]+y[2:])*.25,y[1:-1]*.0+(y[:-2]+y[2:])*.5)
            y=np.maximum(y,y.max()-.10-.10*np.abs(row[:,3])); y+=back+.09*t+fold*sm(0,.6,t)*np.sin(row[:,3]*math.pi*nf/2*1.0+.7*t); P.append(np.c_[row[:,0],y,row[:,2]])
        P=np.array(P)
        for i in range(1,rows): P[i][:,1]=np.maximum(P[i][:,1],P[i-1][:,1]-.004) # hangs from the shoulder blades
        o,uv=s.grid(P,out=np.array([0,1.,0])); V=co(o); cloth(o,s.proxy,np.clip(sm(ztop-.05,ztop-.01,V[:,2]),0,1),frames,mass=.3,bend=.6,tension=16); V=co(o)
        for k,v in enumerate(V): # keep it behind the armour
            h=ot.ray_cast(Vector((v[0],.9,v[2])),Vector((0,-1,0)),1.0)
            if h[0] is not None and h[0][1]>-.02: V[k,1]=max(v[1],h[0][1]+.012) if v[2]<ztop-.055 else h[0][1]+.012-.035*min(1,(v[2]-ztop+.055)/.035)
        setco(o,lap(V,edges(o),2)); b=s.f.bi
        def wf(V,W):
            W=np.zeros((len(V),len(b))); z=V[:,2]; a=sm(1.0,1.25,z); W[:,b['Spine2']]=a*.7; W[:,b['Spine1']]=a*.3; l=sm(-.14,.14,V[:,0]); h=.5*sm(.9,.4,z)*(1-a); W[:,b['L_Thigh']]=h*l; W[:,b['R_Thigh']]=h*(1-l); W[:,b['Pelvis']]=1-a-h; return W
        s.hem(o,.004); s.add(o,mat,None,0,W=np.ones((len(co(o)),len(b))),wfn=wf)
    def cowl(s,mat,r=.095,th=.032,layers=3,drop=.03,z=0.,seed=2,back=.02):
        """Loose rolls of cloth around the neck, like a lowered hood."""
        nk=s.J['Neck']; rs=np.random.RandomState(seed); n=72; a=np.arange(n+1)/n*2*np.pi
        for l in range(layers):
            p=rs.rand(3)*6; rr=r+l*th*.55; P=np.c_[np.sin(a)*rr*1.02,nk[1]-.012-np.cos(a)*rr*.98+back*(l*.5)*(1+np.cos(a+np.pi))*.5,nk[2]+.018+z-l*th*.62-(drop*(l+.5))*(.5+.5*np.cos(a))**2+.005*np.sin(a*3+p[0])]
            T=nm(np.gradient(P,axis=0)); T[0]=T[-1]=nm(T[1]+T[-2]); R=[]; q=np.arange(14)/14*2*np.pi
            for i in range(n+1):
                u=nm(np.cross(T[i],[0,0,1.])); v=np.cross(u,T[i]); w=th*(1+.16*np.sin(a[i]*5+p[1]+q*2)+.10*np.sin(a[i]*11+p[2]+q*3)); R.append(P[i]+np.outer(np.cos(q)*w*.85,u)+np.outer(np.sin(q)*w*1.05,v))
            o,uv=s.grid(R,True); s.add(o,mat,uv,smooth=10)
    def buckle(s,p,size=.045,mat='iron'):
        a=np.arange(25)/24*2*np.pi; k=np.maximum(np.abs(np.cos(a)),np.abs(np.sin(a)))**.8; P=np.c_[p[0]+np.cos(a)/k*size*.75,np.full(25,p[1]),p[2]+np.sin(a)/k*size*.55]; s.rope(P,size*.12,mat,6,rigid=True)
        s.rope([[p[0]-size*.7,p[1]-.002,p[2]],[p[0],p[1]-.006,p[2]],[p[0]+size*.7,p[1]-.002,p[2]]],size*.07,mat,5,rigid=True)
    def beads(s,path,r=.012,mat='wood',tree=None,gap=1.0):
        P=np.asarray(path,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; m=int(L[-1]/(2*r*gap)); V=[];F=[];off=0
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=2,radius=r); bv=np.array([tuple(v.co) for v in bm.verts]); bf=[tuple(v.index for v in f.verts) for f in bm.faces]; bm.free(); WW=[]
        for i in range(m):
            q=np.array([np.interp(L[-1]*(i+.5)/m,L,P[:,k]) for k in range(3)]); 
            if tree is not None:
                h=tree.find_nearest(Vector(q)); n=np.array(h[1]); q=np.array(h[0])+n*(r*.9)*(1 if n@(q-[0,0,q[2]])>0 else -1)
            V.append(bv+q); F+=[tuple(k+off for k in f) for f in bf]; off+=len(bv); w=weights(s.f,q[None],np.zeros((0,2),int),0)[0]; WW.append(np.tile(w,(len(bv),1)))
        o=mesh_obj('beads',np.concatenate(V),F); s.add(o,mat,None,0,W=lap_rows(np.array(WW)))
    def finish(s,shots=True):
        fg=s.f; bake_ao(fg,s.keepmask); write(fg,f'{S}/out/{s.cls}.glb',s.keepmask)
    # --- common clothes ----------------------------------------------------
    def tights(s,mat,z0=.09,z1=1.0,off=.004,smooth=10,puff=None,tris=3500,sim=False):
        """Trousers following the legs."""
        o=s.shell(lambda V:(V[:,2]<z1)&(V[:,2]>z0)&(s.armw(s.WP)<.4),off if puff is None else puff,smooth); 
        if sim:
            V=co(o); cloth(o,s.proxy,np.clip(sm(z1-.06,z1-.01,V[:,2])+s.border*1.,0,1),30,shrink=-.05,bend=.3)
        s.hem(o); s.decimate(o,tris); s.add(o,mat,None,2)
    def feet(s,mat='cloth2',top=.13,off=.003,sole='leather',straps='straw',smooth=8,solet=.018):
        o=s.shell(lambda V:V[:,2]<top,off,smooth); 
        V=co(o); V[:,2]=np.maximum(V[:,2],.004); setco(o,V); s.hem(o); s.decimate(o,2400); s.add(o,mat,None,2)
        for sd in (1,-1):
            Q=s.VP[(s.VP[:,2]<.07)&(s.VP[:,0]*sd>0)][:,:2]; c=Q.mean(0); a=np.arange(40)/40*2*np.pi; D=np.c_[np.cos(a),np.sin(a)]; r=((Q-c)@D.T).max(0); r=np.array([min((r[k]/max((D[k]@D[i]),.2) for k in range(40) if D[k]@D[i]>.2)) for i in range(40)])+.006
            pts=c+D*r[:,None]; rows=[]
            for z,k in ((solet+.004,.80),(solet+.004,.96),(solet,1.),(.004,1.),(-.002,.96),(-.002,.5)): rows.append(np.c_[c+(pts-c)*k,np.full(40,z)])
            rows=rows[::-1]; o,uv=s.grid(rows,True); s.add(o,sole,uv,smooth=1)
    def limb_wrap(s,kind,t0,t1,off=.006,mat='cloth2',turns=None,rows=None,taper=0,ridge=.0036,sides=(1,-1),n=28):
        """Bandage / guard around a limb. kind arm: 0 shoulder..1 elbow..2 wrist; leg: 0 hip..1 knee..2 ankle."""
        for sd in sides:
            k='L_'; A,B,C=[s.J[k+x]*[sd,1,1] for x in (('UpperArm','Forearm','Hand') if kind=='arm' else ('Thigh','Calf','Foot'))]
            pos=lambda t:A+(B-A)*t if t<1 else B+(C-B)*(t-1)
            m=rows or max(4,int(abs(t1-t0)*28),int((turns or 0)*6)); R=[];ts=np.linspace(t0,t1,m); rr=[]
            for t in ts:
                d=nm((B-A) if t<.98 else (C-B) if t>1.02 else nm(B-A)+nm(C-B)); u=nm(np.cross(d,[0,1,0])); v=np.cross(d,u); a,r=s.girth(pos(t),u,v,n,1,.14); R.append((pos(t),u,v)); rr.append(r)
            rr=np.array(rr); 
            r0_=rr.copy()
            for _ in range(2): rr[1:-1]=(rr[:-2]+2*rr[1:-1]+rr[2:])/4
            rr=np.maximum(rr,r0_)
            P=[]
            for i,(c,u,v) in enumerate(R):
                w=ridge*np.abs(np.sin((ts[i]-t0)/(t1-t0)*np.pi*turns+a/2)) if turns else 0
                q=rr[i]+(off(i/(m-1),a) if callable(off) else off)+w; P.append(c+np.outer(np.cos(a)*q,u)+np.outer(np.sin(a)*q,v))
            for i,k in ((0,0),(len(P),-1)): P.insert(i,R[k][0]+(P[k if k==0 else -1]-R[k][0])*.86)
            o,uv=s.grid(P,True); s.add(o,mat,uv,smooth=3)
    def kimono(s,mat='cloth',sleeve=1.55,wide=.05,drop=.05,vneck=1.30,zlow=.9,off=.012,under='cloth2',band='cloth2',tris=9000,frames=36,uoff=.005,sim=True,bandw=.05,bandend=None,uv0=None,neck=.078):
        J=s.J; nk=J['Neck']; uv0=uv0 or nk[2]-.045
        def neckcut(V,r): # opening around the neck, sloping down at the front
            zc=nk[2]-.028+(V[:,1]-nk[1])*.25; return (V[:,2]>zc)&(np.hypot(V[:,0],(V[:,1]-nk[1])*.85)<r)
        def sel(v0,r,z,tmax):
            def f(V):
                t,_=s.arm_t(V); inner=(V[:,1]>nk[1]+.0)|(np.abs(V[:,0])>.125) if r<neck else np.zeros(len(V),bool); aw=s.armw(s.WP)>.45; v=(V[:,1]<nk[1]-.005)&(np.abs(V[:,0])<np.clip((V[:,2]-v0)*.42,0,.09))
                return (V[:,2]>z)&(V[:,2]<nk[2]+.03)&~v&~inner&~neckcut(V,r)&(~aw|(t<tmax))&((s.legw(s.WP)<.75)|(V[:,2]>z))
            return f
        if under:
            o=s.shell(sel(uv0,neck-.012,vneck-.09,.25),uoff,5); s.hem(o); s.decimate(o,2200); s.add(o,under,None,2)
        o=s.shell(sel(vneck,neck,zlow,sleeve),off,9); V=co(o); t,ax=s.arm_t(V); W=weights(s.f,V,edges(o),3); aw=sm(.3,.8,s.armw(W)); g=aw*sm(.15,sleeve,t)
        d=V-ax; rad=np.linalg.norm(d,axis=1,keepdims=True); V=V+d/np.maximum(rad,1e-4)*(wide*g)[:,None]; low=sm(0,1,-d[:,2]/np.maximum(rad[:,0],1e-4)); V[:,2]-=drop*g*low; setco(o,V)
        s.clear(o,.005,.03,False)
        if sim:
            pin=np.clip(sm(1.0,.96,V[:,2])*(1-aw)+sm(J['L_UpperArm'][2]-.02,J['L_UpperArm'][2]+.05,V[:,2])*(1-aw*.6)*.9,0,1); bp=s.border&(aw<.3); pin[bp]=1
            cloth(o,s.proxy,pin,frames,mass=.25,bend=.15,tension=10,shrink=-.03,limit=.13)
            if under: s.clear(o,.004,.03,False)
        s.hem(o,.007); tr=bvh(o); s.decimate(o,tris); s.add(o,mat,None,3); s.top=tr
        if band:
            for q,(sg,of) in enumerate(((1,.0035),(-1,.0085))): # right side under, left side over
                r=neck+.004; pts=[]
                for k in np.linspace(math.pi/2,-.1,9): pts.append([sg*r*math.cos(k)*1.02,nk[1]+math.sin(k)*r*1.05,nk[2]+.004+math.sin(k)*.016])
                e=np.array([sg*r*1.0,nk[1]-.03,nk[2]-.03]); end=np.array([-sg*.115,-.2,zlow+.06]); 
                if bandend: end=e+(end-e)*bandend
                for k in np.linspace(0.06,1,24): p=e+(end-e)*k; p[0]=sg*r*(1-k)**1.15+end[0]*k**1.1; p[1]=nk[1]-.03-.25*min(1,k*2.2); pts.append(p)
                s.ribbon(pts,bandw,tr,of,band,.004,5,4,free=9)
        return tr
    def hakama(s,mat='cloth3',ztop=1.02,zbot=.12,rx=.15,ry=.17,pleat=.019,n=96,rows=46,frames=28,tris=5200,npl=9,blouse=None):
        J=s.J
        a0,r0=s.girth(np.array([0,0,ztop-.02]),np.array([1.,0,0]),np.array([0,1.,0]),n)
        for sd in (1,-1):
            P=[]; a=np.arange(n)/n*2*np.pi; D=np.c_[np.cos(a),np.sin(a)]
            for i in range(rows):
                t=i/(rows-1); z=ztop+(zbot-ztop)*t; k=sm(.08,.42,t); 
                hipr=np.maximum(r0+.012,0)+.03*sm(0,.25,t)+.02*sm(.1,.5,t); wa=D*hipr[:,None]; g=sm(.2,1,t); lx=(.10+.035*g)*sd; leg=D*np.array([rx*(.80+.2*g),ry*(.86+.14*g)])+[lx,.0]
                q=wa*(1-k)+leg*k; amp=pleat*(.35+.9*sm(0,.8,t)); fr=.55+.45*np.sin(-a)  # pleats deepest at the front
                w=np.abs(((a/(2*np.pi)*npl*2)%2)-1); w=sm(.0,.75,w)
                q=q+D*(amp*(w-.5)*2*fr)[:,None]
                if blouse: q=(q-[lx,0])*(1-blouse*sm(.72,1,t))+[lx,0]
                P.append(np.c_[q,np.full(n,z)])
            o,uv=s.grid(P,True); V=co(o); 
            # stitch the seam column for the simulation by pinning both copies to each other afterwards
            m=o.modifiers.new('w','WELD'); m.merge_threshold=.0005; apply(o)
            U=V.reshape(rows,n+1,3)[:,:n].reshape(-1,3); setco(o,U) if len(o.data.vertices)==len(U) else None
            V=co(o); cloth(o,s.proxy,np.clip(sm(ztop-.10,ztop-.03,V[:,2]),0,1),frames,mass=.35,bend=1.5,tension=18,shrink=0,gravity=.8)
            V=co(o).reshape(rows,n,3); bpy.data.objects.remove(o); step=1; V=V[::2] if rows>40 else V; o,uv=s.grid(V,True)
            bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.x*sd<(-.02 if sd>0 else -.004) and v.co.z>.80],context='VERTS'); bm.to_mesh(o.data); bm.free() # each leg covers its own side of the hips
            i=[s.f.bi[x] for x in ('Pelvis',('L' if sd>0 else 'R')+'_Thigh',('L' if sd>0 else 'R')+'_Calf')]
            def wf(V,W,sd=sd,i=i):
                W=np.zeros((len(V),len(s.f.names))); th=sm(1.0,.72,V[:,2])*sm(-.09,.05,V[:,0]*sd+.35*sm(.8,.6,V[:,2])); ca=sm(.60,.36,V[:,2])*.92; W[:,i[0]]=1-th; W[:,i[1]]=th*(1-ca); W[:,i[2]]=th*ca; return W
            s.hem(o,.006); uv2=np.r_[uv,uv[:0]]
            s.add(o,mat,None,0,W=np.ones((len(o.data.vertices),len(s.f.names))),wfn=wf,ao=.62)
    def front(s,z): h=s.outer(True).ray_cast(Vector((0,-.6,z)),Vector((0,1,0)),1); return h[0][1]
    def loop(s,a,b,n=60,yaw=0):
        """Closed diagonal loop round the torso from point height a (left shoulder) to b (right hip)."""
        P=[]
        for q in np.linspace(0,2*np.pi,n):
            k=.5+.5*np.cos(q); x=.115*k-.17*(1-k); z=a*k+b*(1-k); P.append([x,-.26*np.sin(q)+.02,z])
        return P
    def strap(s,mat,w=.045): s.ribbon(s.loop(s.J['Neck'][2]+.02,1.02),w,s.top,.004,mat,.005,5,6)
    def kasaya(s,mat): s.ribbon(s.loop(s.J['Neck'][2]+.03,1.0,80),.17,s.top,.008,mat,.006,17,8)
    def necklace(s):
        nk=s.J['Neck']; a=np.linspace(0,2*np.pi,60); P=np.c_[np.sin(a)*(.095+.01*np.cos(a)),nk[1]-.02-np.cos(a)*.11,nk[2]-.005-.17*(.5+.5*np.cos(a))**1.3]; P[:,1]-=.07*(.5+.5*np.cos(a)); s.beads(P,.0125,'wood',s.top)
