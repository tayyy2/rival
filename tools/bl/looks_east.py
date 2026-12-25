from east_parts import *
HAIR=S+'/east/img/hair.png'
def hair_mat(s,col,rough=.42): s.embed['hair_opacity']={'png':HAIR,'pbr':{'baseColorFactor':[*col,1],'roughnessFactor':rough,'metallicFactor':0},'extra':{'alphaMode':'MASK','alphaCutoff':.3}}
def half(s,sd): return BVHTree.FromPolygons([tuple(v) for v in s.VP],[p for p in s.PP if (s.VP[p[0]][0]*sd>-.006) and s.VP[p[0]][2]<.93])
def half2(s,sd):
    V=[s.VP];F=[p for p in s.PP if s.VP[p[0]][0]*sd>-.006 and s.VP[p[0]][2]<.93];n=len(s.VP)
    for p in s.f.parts:
        if p.get('ghost'): continue
        f=p['F'][p['P'][p['F'][:,0]][:,0]*sd>.002]; V.append(p['P']); F+=[tuple(map(int,x)) for x in f+n]; n+=len(p['P'])
    return BVHTree.FromPolygons([tuple(v) for v in np.concatenate(V)],F)
def smp(x,xs,ys): return np.interp(x,xs,ys)
# ---- shared garments ---------------------------------------------------------------------------
def shellpart(s,mat,sel,off,smooth=6,tris=4000,wr=.0,seed=1,tint=None,hem=.006,clear=True,uv=None):
    o=s.shell(sel,off,smooth); clear and s.clear(o,.004,.04,False)
    if wr: V=co(o); N=norms(o); n=noise(V*[1,1,2.2],.13,seed); n=np.sign(n)*np.abs(n)**.7; setco(o,V+N*(wr*n)[:,None])
    s.hem(o,hem); s.decimate(o,tris); s.add(o,mat,None,2); s.f.parts[-1]['K']=np.ones((len(s.f.parts[-1]['P']),3))*(1 if tint is None else tint); return s.f.parts[-1]
def trousers(s,mat,ts,hs,amp=.012,seed=0,nt=26,na=34,tint=None,fr=7,**k):
    for sd in (1,-1):
        W=s.limb('leg',sd,ts[0],ts[-1],22,40,.17,4,tree=half(s,sd)); t=np.linspace(ts[0],ts[-1],nt)[:,None]; a=np.arange(na)/na*2*np.pi; A=np.broadcast_to(a,(nt,na)); h=smp(t,ts,hs); P0=W.P(t,A,0)
        n=noise(P0*[1,1,.6],.075,seed+sd); g=amp*sm(ts[0],ts[0]+.3,t)*np.clip(h/.03,0,1.5); H=h+g*(n*.9+1.1*(fold(a*fr+t*5+1.3*np.sin(t*9+sd)+n*1.2)-.6)); H=np.maximum(H,.003); P=W.P(t,A,H); P[...,2]-=(h*.35*sm(ts[0]+.5,ts[-1]-.12,t)*(1-sm(ts[-1]-.1,ts[-1],t)))
        P[...,0]=np.where(P[...,0]*sd<.004,.004*sd,P[...,0]) if True else P[...,0]
        s.sheet(P,mat,True,tint=tint,smooth=3,**k)
def neckwrap(s,mat,r=(.072,.150),z=(.085,-.075),K=5,amp=.007,seed=0,nu=56,nv=21,lift=0.,front=.03,tint=None,bulge=.03,W='skin'):
    """Scarf wound around the neck: a fat rolled collar with slanting folds."""
    nk=s.J['Neck']; a=np.linspace(0,2*np.pi,nu,endpoint=False); q=np.linspace(0,1,nv)[:,None]; A=np.broadcast_to(a,(nv,nu)); cf=.5+.5*np.cos(A)   # a=0 front
    prof=q*np.pi; rr=lerp(r[0],r[1],sm(0,.85,q))+bulge*np.sin(np.pi*q)**.8; zz=lerp(z[0],z[1],q**1.25)-front*cf*q-.012*cf+lift
    n=noise(np.stack([np.cos(A)*.3,np.sin(A)*.3,q+0*A],-1),.35,seed); f=fold(2*np.pi*(q*K)+2.2*np.sin(A+seed)+1.1*np.sin(2*A+1+seed)+n*1.4,1.9)-.5; e=np.sin(np.pi*np.clip(q,0,1))**.5; rr=rr+amp*2*f*e+.006*n; zz=zz+amp*.8*f*e
    c=nk+[0,.004,0]; P=np.stack([c[0]+np.sin(A)*rr*1.05,c[1]-np.cos(A)*rr*(.98)+.0*A,c[2]+zz+0*A],-1); t0=(.62+.5*np.clip(f+.5,0,1)*1.0)[...,None]*np.ones(3); s.sheet(P,mat,True,smooth=4,tint=np.clip(t0,0,1) if tint is None else tint,W=W); return P
def ragged(n,seed,depth,tooth=3):
    """Torn hem: random notch depth per column."""
    rs=np.random.RandomState(seed); x=np.arange(n); a=np.interp(x,np.arange(0,n+9,7),rs.rand(len(np.arange(0,n+9,7)))); b=np.interp(x,np.arange(0,n+4,tooth),rs.rand(len(np.arange(0,n+4,tooth)))); c=rs.rand(n); return depth*(.36*a+.30*b+.34*c**1.5)
def ribbon_tail(s,name,parent,path,w,mat,seed=0,nv=30,nu=11,nb=5,rag=.07,wavea=.016,side=(1,0,0),root=.4,tint=None,twist=.35,ghost=True,fork=0.,thick=.003,point=0.,use=None):
    """Long hanging strip of cloth on its own bone chain."""
    C=spline(path,nv); use or s.chain(name,parent,spline(path,nb+1)); t=np.linspace(0,1,nv)[:,None]; q=np.linspace(-.5,.5,nu); T=nm(np.gradient(C,axis=0)); B0=np.asarray(side,float); B=nm(B0-T*(T@B0)[:,None]); N=np.cross(T,B); an=twist*np.sin(t*4.2+seed); Bt=B*np.cos(an)+N*np.sin(an); Nt=np.cross(T,Bt)
    ww=np.interp(t[:,0],np.linspace(0,1,len(w)),w)[:,None]; wave=wavea*np.sin(q*2*np.pi*1.6+seed+t*3.)*sm(0,.3,t)+wavea*.6*np.sin(t*11+seed*2+q*2)*sm(.1,.6,t)
    L=np.linalg.norm(np.diff(C,axis=0),axis=1).sum(); cut=(ragged(nu,seed+9,rag,2)+fork*(1-np.abs(q*2))+point*np.abs(q*2))/L; tt=t*(1-cut*sm(.5,1,t)); X=np.stack([np.interp(tt,t[:,0],C[:,k]) for k in range(3)],-1); P=X+Bt[:,None]*(q*ww)[...,None]+Nt[:,None]*wave[...,None]
    W=s.cw(use or name,tt*nb,root).reshape(nv,nu,-1); s.sheet(P,mat,False,Nt[:,None]*np.ones((1,nu,1)),W=W,ghost=ghost,tint=tint,ao=.4); return P
def legmix(s,P,WW,k):
    """Lets thighs and calves carry part of a skirt, so knees push it instead of piercing it."""
    if np.ndim(k)==0 and k<=0: return WW
    P=P.reshape(-1,3); z=P[:,2]; b=s.f.bi; kz=s.J['L_Calf'][2]; hz=s.J['Pelvis'][2]; k=np.broadcast_to(np.asarray(k,float),(len(P),)); h=k*sm(hz+.09,hz-.13,z); c=sm(kz+.10,kz-.09,z); l=sm(-.055,.055,P[:,0]); WW=WW*(1-h)[:,None]
    for n,m in (('L',l),('R',1-l)): WW[:,b[n+'_Thigh']]+=h*(1-c)*m; WW[:,b[n+'_Calf']]+=h*c*m
    return WW
def panel(s,mat,a0,a1,ztop,zbot,flare=.06,off=.006,amp=.012,nf=6,seed=0,rag=0.,names=None,nb=4,parent='Pelvis',nv=26,thigh=0.,trim=None,trimw=.03,uvt=None,tint=None,taper=0.,point=0.,lift=0.,step=2.6,zroot=None,curve=0.,ghost=False,th=0.,root=.35,hipz=.80,tr=None):
    """Hanging cloth from the waist between two angles (degrees, 0 front, 90 left), moved by parallel bone chains."""
    W=s.torso(hipz,max(ztop,1.0)+.02,14,72,4); nu=max(7,int((a1-a0)/step)); al=rad(np.linspace(a0,a1,nu)); am=al.mean(); t=np.linspace(0,1,nv)[:,None]; A=np.broadcast_to(al,(nv,nu)); q=np.linspace(-1,1,nu)
    A=am+(A-am)*(1-taper*t); zb=zbot+(ragged(nu,seed+3,rag) if rag else 0)-point*(1-np.abs(q))+curve*np.abs(q)**2; Z=ztop+(zb-ztop)*t; Rz=np.linspace(hipz,ztop,9); Rm=np.array([W.rad(np.full(nu,z),al) for z in Rz]); top=W.rad(np.full(nu,ztop),al); env=np.array([Rm[Rz>=z-1e-6].max(0) for z in np.minimum(Z[:,nu//2],ztop)])
    for _ in range(3): env[1:-1]=np.maximum(env[1:-1],(env[:-2]+env[2:])/2)
    w=noise(np.c_[al*.3,al*0+seed],.5,seed); f=fold(al*nf+seed+1.2*w+.8*np.sin(t*2.2+seed)*t,1.7)-.55; R=env+off+flare*t**1.15+lift*np.sin(np.pi*np.minimum(1,t*2.5))+amp*2*f*sm(.02,.75,t); c=np.array([0,s.J['Pelvis'][1],0]); P=np.stack([np.sin(A)*R,c[1]-np.cos(A)*R,Z],-1)
    if names:
        zr=ztop-.02 if zroot is None else zroot; k=len(names); 
        for i,n in enumerate(names):
            j=int(round((i+.5)/k*(nu-1))); s.chain(n,parent,np.stack([np.interp(np.linspace(zr,zbot+.01,nb+1)[::-1],P[::-1,j,2],P[::-1,j,m])[::-1] for m in range(3)],1))
        U=(zr-P[...,2])/(zr-zbot)*nb; X=np.broadcast_to(np.linspace(0,1,nu)*k-.5,(nv,nu)); WW=s.multi(names,U,X,root)
    else: WW=np.zeros((nv*nu,len(s.f.names))); WW[:,s.f.bi[parent]]=1
    WW=legmix(s,P,WW,thigh)
    u=sm(1.02,1.14,P[...,2]).ravel(); WW*=(1-u)[:,None]; WW[:,s.f.bi['Spine1']]+=u; WW=WW.reshape(nv,nu,-1); ref=np.stack([np.sin(A),-np.cos(A),0*A],-1); s.sheet(P,mat,False,ref,W=WW,tint=tint,ghost=ghost,ao=.4)
    if trim:
        G=gridN(P); G=G*np.sign((G*ref).sum(-1,keepdims=True)); 
        for j,d in ((0,1),(nu-1,-1)):
            m=max(1,int(round(trimw/max(np.linalg.norm(P[nv//2,1]-P[nv//2,0]),1e-3)))); js=[j+d*i for i in range(m+1)]; s.sheet(P[:,js]+G[:,js]*.0025,trim,False,ref[:,js],W=WW[:,js],ghost=ghost,ao=.4)
        m=max(1,int(round(trimw/((ztop-zbot)/nv)))); s.sheet(P[-m-1:]+G[-m-1:]*.003,trim,False,ref[-m-1:],W=WW[-m-1:],ghost=ghost,ao=.4)
    return P
def wrapband(s,W,mat,t0,t1,turns,w,h=.0015,a0=0.,n=15,th=.0022,seed=0,**k):
    """Bandage winding along a limb: overlapping flat turns with slightly uneven spacing."""
    m=int(turns*n); x=np.linspace(0,1,m); a=a0+x*turns*2*np.pi; t=lerp(t0,t1,x)+.012*np.sin(a*.5+seed)+.006*np.sin(a*1.7+seed); P,N=s.on(W,t,a,h+.0016*np.sin(x*turns*np.pi+seed)**2); s.band(P,N,w,mat,th,cols=2,smooth=2,**k)
def boots(s,mat,sole='leather',top=.16,off=.006,toe=True,smooth=7): s.feet(mat,top,off,sole,smooth=smooth,solet=.016,tris=1500)
def lame(s,W,t0,t1,a0,a1,mat,h0=.004,h1=.010,nv=5,nu=15,trim=None,point=0.,round_=0.,crease=0.,Wt='rigid',th=.004,tr=.0026,dome=0.,tint=None,**k):
    """Bent plate lying on a wrap between t0 (tucked edge) and t1 (free edge)."""
    q=np.linspace(-1,1,nu); p=np.linspace(0,1,nv)[:,None]; am,ah=(a0+a1)/2,(a1-a0)/2; A=am+ah*q*(1-round_*p**2*.25); T=t0+(t1-t0)*p+point*(1-np.abs(q))*p-round_*(t1-t0)*.35*np.abs(q)**4*p; H=lerp(h0,h1,p)+crease*np.exp(-(q/.10)**2)+dome*np.sin(np.pi*p)*(1-q**2); G=W.P(T,A,H); s.plate(G,mat,th,trim=trim,tr=tr,W=Wt,ref=W.D(T,A),tint=tint,**k); return G
def pauldron(s,sd,mat,trim,n=5,size=1.,drop=.235,wide=1.,top=-.085,flare=.012,point=.016,rise=0.,tr=.003,cl=(.65,.1),studs=None,tint=None,beta=(74,58),th=.004,over=1.45,crease=0.,base=.098,back=False,edge=1.25):
    """Overlapping bent plates from the collarbone over the shoulder and down the arm."""
    A,B=[s.J['L_'+x]*[sd,1,1] for x in ('UpperArm','Forearm')]; d=nm(B-A); u=np.array([sd*.75,0,.65]); u=nm(u-d*(u@d)); v=np.cross(d,u); v=v*(-np.sign(v[1])); S_='L' if sd>0 else 'R'
    path=spline(np.array([[top,.035],[top*.55,.078],[0.,base],[.07,base+.002],[.15,base-.008],[max(drop,.2),base-.016]]),60); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]; tan=np.gradient(path,axis=0); tan/=np.linalg.norm(tan,axis=1)[:,None]; out=[]
    for k in range(n)[::-1]:
        s0=L[-1]*k/n; s1=min(L[-1]*1.06,s0+L[-1]/n*over); nv,nu=5,13; p=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); x=lerp(s0,s1,p)+point*(1-np.abs(q)**1.3)*p-.012*np.abs(q)**5*p; f=lambda c:np.interp(np.minimum(x,L[-1]),L,c)+(x>L[-1])*(x-L[-1])*c_end[c is path[:,1] or False] if False else np.interp(x,L,c)
        px=f(path[:,0])+np.maximum(x-L[-1],0); py=f(path[:,1]); tx=f(tan[:,0]); ty=f(tan[:,1]); off=(.002+flare*p**1.6+rise*k/n)+crease*np.exp(-(q/.09)**2); px=px-ty*off*1.; py=py+tx*off
        be=rad(lerp(beta[0],beta[1],k/max(n-1,1)))*q; r0=.072*size; rv=(.088 if k<2 else .080)*size*wide; G=A+d*(px*size)[...,None]+u*((py*size-r0)+(r0+off*.5)*np.cos(be))[...,None]+v*((rv+off)*np.sin(be))[...,None]; c=lerp(cl[0],cl[1],k/max(n-1,1)); W={S_+'_Clavicle':c,S_+'_UpperArm':1-c}; ref=u*np.cos(be)[...,None]+v*np.sin(be)[...,None]+d*0
        ww=np.zeros(len(s.f.names)); [ww.__setitem__(s.f.bi[a],b) for a,b in W.items()]; s.plate(G,mat,th,trim=trim,tr=tr,W=ww,ref=np.broadcast_to(ref,G.shape),back=back,tint=tint,edge=edge); out.append(G)
        if studs: N=gridN(G); N=N*np.sign((N*ref).sum(-1,keepdims=True)); j=[2,nu-3]; s.studs(G[-2,j]+N[-2,j]*.001,N[-2,j],.0045,studs,W=np.repeat(ww[None],2,0))
    return out,(A,d,u,v)
def torso_strap(s,wr,sd,w,mat,z_sh=1.475,z_hip=1.03,h=.003,**k):
    """Closed strap from one shoulder to the opposite hip, front and back."""
    n=64; x=np.linspace(0,2*np.pi,n); K=.5+.5*np.cos(x); z=lerp(z_hip,z_sh,K); aa=np.where(x<np.pi,lerp(rad(28),rad(-82),sm(0,1,x/np.pi)),0); ab=lerp(rad(-82),rad(-332),sm(0,1,(x-np.pi)/np.pi)); a=np.where(x<=np.pi,aa,ab); a=a*sd; P,N=s.on(wr,np.minimum(z,wr.ts[-1]),a,h); return s.band(P,N,w,mat,loop=True,**k),(z,a)
def darken_eyes(s,strength=.72,col=(.05,.045,.05),wide=1.):
    p=s.paint('head'); E=uvpoint(s.f,.569,.7125)[0]; d=0
    q=p.pos
    for sg in (1,-1): d=np.maximum(d if np.ndim(d) else 0,np.exp(-(((q[...,0]-sg*E[0])/(.030*wide))**2+((q[...,2]-E[2]-.004)/(.017*wide))**2)**1.5))
    eye=np.zeros(d.shape,bool); eye[:p.h//6,:p.w//3]=True; m=np.where(eye,0,d*strength*(q[...,1]<E[1]+.05)); p.blend(m,col); return p
def scowl(s,k=1.,lid=1.,mouth=1.):
    """Hardens the scanned face: lowered brows, narrowed eyes, tight mouth."""
    fg=s.f; P=fg.P; h=s.uhead; E=uvpoint(fg,.569,.7125)[0]; M=uvpoint(fg,.5,.592)[0]; V=P[h].copy(); x=np.abs(V[:,0]); sg=np.sign(V[:,0]); y=V[:,1]; z=V[:,2]; f=sm(E[1]+.035,E[1]+.005,y); d=np.zeros_like(V)
    br=np.exp(-((z-E[2]-.026)/.014)**2)*sm(.075,.050,x)*f; d[:,2]-=k*br*(.0065*np.exp(-((x-.012)/.020)**2)+.0025); d[:,1]-=k*br*.0030; d[:,0]-=k*sg*br*.0012*np.exp(-((x-.02)/.012)**2)
    ld=np.exp(-((x-E[0])/.017)**4)*f*sm(E[2]+.0005,E[2]+.004,z)*sm(E[2]+.020,E[2]+.010,z); d[:,2]-=lid*.0030*ld; lo=np.exp(-((x-E[0])/.017)**4)*f*sm(E[2]-.002,E[2]-.005,z)*sm(E[2]-.018,E[2]-.009,z); d[:,2]+=lid*.0010*lo
    mc=np.exp(-((x-.024)/.009)**2-((z-M[2])/.010)**2)*f; d[:,2]-=mouth*.0028*mc
    eyeb=fg.UV[h][:,1]<.17; d[eyeb]=0; P[h]=V+d
def brows(p,s,col=(.05,.045,.045),z0=.0245,rise=.10,th=.0040,k=1.,seed=1,inner=.012,outer=.055):
    """Paints dense angled eyebrows out of short strokes."""
    E=uvpoint(s.f,.569,.7125)[0]; x,y,z=[p.pos[...,i] for i in range(3)]; ax=np.abs(x); c=E[2]+z0+rise*(ax-.012)-1.9*np.maximum(ax-.040,0)**1.0*.35; w=th*(1-.55*sm(.030,outer,ax)); st=.80+.30*np.sin((ax*1.0-(z-c)*1.4)*2600+3*noise(p.pos,.006,seed)); m=np.exp(-((z-c)/w)**4)*sm(inner,inner+.006,ax)*sm(outer,outer-.010,ax)*(y<E[1]+.05)*np.clip(st,0,1)*k; p.blend(m,col)
def dust(col=(1.,.93,.84),lo=.55,z0=.40,z1=1.0,seed=0):
    """Dirt that lightens a dark garment towards its hem."""
    return lambda P:np.clip((lerp(lo,1.,sm(z1,z0,P[:,2]+.10*noise(P,.16,seed))))[:,None]*mix((1,1,1),col,sm(z1,z0,P[:,2])[:,None])*(1+.10*noise(P,.05,seed+1))[:,None],0,1)
def longgloves(s,mat,t0=1.55,puff=.0030):
    """Gloves whose cuff runs up the forearm under the sleeve, so a bent wrist never shows a gap."""
    fg=s.f; P0=fg.P; m=fg.grp(['Hand','Finger'])>.45
    for sd,S_ in ((1,'L'),(-1,'R')):
        A,B=s.J[S_+'_Forearm'],s.J[S_+'_Hand']; d=B-A; t=1+((P0-A)@d)/(d@d); r=np.linalg.norm(P0-A-np.outer(t-1,d),axis=1); m|=(t>t0)&(t<2.1)&(r<.075)&(P0[:,0]*sd>0)&(fg.grp(['Forearm','Hand'])>.3)
    F=fg.F['body']; F=F[m[F].all(1)]; u,inv=np.unique(F,return_inverse=True); P=fg.P[u]+fg.N[u]*puff; N=fg.N[u]
    ax=np.abs(N).argmax(1)[:,None]; uv=np.where(ax==0,P[:,[1,2]],np.where(ax==1,P[:,[0,2]],P[:,[0,1]])); fg.parts.append({'mat':mat,'P':P,'N':N,'UV':uv,'W':fg.WD[u],'F':inv.reshape(-1,3),'C':np.ones(len(u))}); s.keepmask[:]=False
def skin_patch(s,sel,col,off=.0,smooth=3,tris=900):
    s.embed['skin']={'pbr':{'baseColorFactor':[*col,1],'roughnessFactor':.62,'metallicFactor':0}}; return shellpart(s,'skin',sel,off,smooth,tris,hem=.001,clear=False)
def lin(c): c=np.asarray(c,float); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
# ---- shinobi -------------------------------------------------------------------------------------
def hood(s,mat,line,W=None,seed=3,fw=.088,ft=.112,peak=.05,back=.135,front=-.158,bottom=-.215,fat=1.,rim=False):
    C=s.J['Head']+np.array([0,-.02,.095]); nv,nu=19,46; t=np.linspace(0,1,nv)[:,None]; f=np.arange(nu)/nu*2*np.pi; sx,cz=np.sin(f),np.cos(f)
    y=front+(C[1]*0)+(back-front)*(t**1.1); wd=smp(t,[0,.12,.3,.55,.8,.93,1],np.array([fw,fw+.016,.116,.124,.104,.066,.004])*[1,1,fat,fat,fat,1,1]); tp=smp(t,[0,.12,.3,.55,.78,.92,1],[ft,ft+.018,.148,.150,.108,.05,-.03]); bt=smp(t,[0,.3,.6,.85,1],[bottom,bottom,bottom-.01,-.17,-.06])
    w2=wd*(1+.30*sm(.15,1,-cz)*(1-.4*t)); x=np.sign(sx)*np.abs(sx)**.92*w2; z=np.where(cz>0,np.abs(cz)**.95*tp,-np.abs(cz)*-bt); z=z+peak*np.exp(-(((f+np.pi)%(2*np.pi)-np.pi)/.42)**2)*tp/.15*sm(1.05,.55,t)*.5
    slant=.058*np.abs(sx)**1.5*(sm(-.95,.0,cz) if rim else (cz>-.2))+.085*sm(.1,-1,cz); Y=y+slant*(1-t)**2.0; P=np.stack([x+0*t,Y,z+0*t],-1)+[0,s.J['Head'][1]+.008,C[2]]
    n=noise(P,.12,seed); g=np.sin(np.pi*np.clip(t,0,1))**.6; N=gridN(P,True); N*=np.sign((N*(P-P.mean(1,keepdims=True))).sum()); ff=fold(f*7+3*np.sin(t*3+f)+n,1.8)-.5; P=P+N*((.004*n+.0085*ff*sm(.05,.3,t))*g+.0035*np.exp(-(((f+np.pi)%(2*np.pi)-np.pi)/.05)**2)*(t<.85))[...,None]
    for _ in range(1): P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4
    W=W or (lambda V:(lambda k:np.eye(len(s.f.names))[s.f.bi['Head']]*(1-k)[:,None]+np.eye(len(s.f.names))[s.f.bi['Spine2']]*(k*.55)[:,None]+np.eye(len(s.f.names))[s.f.bi['Neck']]*(k*.45)[:,None])(sm(C[2]-.10,C[2]-.21,V[:,2])))
    s.sheet(P,mat,True,W=W,tint=(np.clip(.72+ff*.6*sm(.1,.4,t),0,1))[...,None]*np.ones(3)); s.sheet(P[:13]-N[:13]*.007,mat,True,ref=-(P[:13]-P[:13].mean(1,keepdims=True)),W=W,tint=(.30,.30,.32)); s.tube(P[0]-N[0]*.003,.0062,line,8,W=W,loop=False,caps=False); r=P[0]; s.tube(np.r_[r,r[:1]]-N[0][list(range(nu))+[0]]*.0035,.0065,line,8,W=W,loop=True); return P
def shinobi():
    s=East('shinobi','sports_male_01'); J=s.J; b=s.f.bi
    # suit
    trousers(s,'cloth',[.0,.15,.5,.85,1.12,1.24],[.012,.022,.036,.046,.028,.004],amp=.013,seed=4)
    shellpart(s,'cloth',lambda V:(V[:,2]>.72)&(V[:,2]<1.0)&(s.armw(s.WP)<.4),.014,8,900)
    shellpart(s,'quilt',lambda V:(V[:,2]>.93)&(V[:,2]<1.52)&((s.armw(s.WP)<.5)|(s.arm_t(V)[0]<1.96)),.010,7,3000,wr=.003,seed=5)
    boots(s,'leather','leather')
    p=darken_eyes(s,.9); p.save()
    # head: hood lining around the eyes, brow guard, hood
    K=s.ball(40,96,14); nv=12; q=np.linspace(0,1,nv)[:,None]; f=np.arange(56)/56*2*np.pi; c,k=np.cos(f),np.sin(f); se=(np.abs(c)**3.2+np.abs(k)**3.2)**(-1/3.2); a=c*se*rad(lerp(47,150,q**1.2)); el=rad(3.5)+k*se*rad(lerp(9.5,72,q**1.1))+rad(7)*np.exp(-(c*se/.22)**2)*(k<0)*(1-q)+rad(4)*np.abs(c*se)*(1-q); el=np.clip(el,rad(-70),rad(86))
    H=.0045+.0028*(fold(q*2*np.pi*4.5+2*np.sin(f*2)+f,1.8)-.4)*sm(0,.12,q)*(k<.2)+.001*np.sin(np.pi*np.minimum(q*8,1))+.010*np.exp(-(a/.20)**2)*np.exp(-((el+rad(8))/rad(12))**2); s.sheet(K.P(el,a,H),'wrap',True,ref=K.D(el,a),W={'Head':1},tint=(.75,.75,.78)); 
    s.tube(np.r_[K.P(el[0],a[0],.004),K.P(el[0,:1],a[0,:1],.004)],.0028,'wrap',6,W={'Head':1},loop=True)
    K=s.ball(40,96,10); q=np.linspace(-1,1,33); p=np.linspace(0,1,8)[:,None]; A=rad(62)*q; lo=17-11*np.exp(-(q/.13)**2)+3*q**2; hi=35+5*np.exp(-(q/.30)**2)-5*q**2; E=rad(lerp(lo,hi,p)); G=K.P(E,A,.006+.004*np.exp(-(q/.05)**2)); s.plate(G,'steel',.005,trim='edge',tr=.0021,W={'Head':1},ref=K.D(E,A)); W1=np.eye(len(s.f.names))[b['Head']]
    # original mark: a blade standing in a broken ring
    m=np.linspace(rad(25),rad(335),30); y0=rad(27.5); s.tube(K.P(y0+np.cos(m+np.pi)*rad(6.0),np.sin(m+np.pi)*rad(6.6),.0125),.0013,'accent',5,W={'Head':1}); x=np.linspace(0,1,8); s.blade(K.P(y0+rad(lerp(-9,9.5,x)),0*x,.0150),.0042*np.sin(np.pi*np.clip(x*.94+.05,0,1))**.7,'accent',np.array([0,-1.,.25]),.3,W={'Head':1})
    s.studs(K.P(np.r_[E[4,2],E[4,-3]],np.r_[A[2],A[-3]],.0065),K.N(np.r_[E[4,2],E[4,-3]],np.r_[A[2],A[-3]]),.0042,'edge',W={'Head':1})
    hood(s,'cloth','lacquer'); s.headkeep=(s.f.P[:,1]<-.035)&(s.f.P[:,2]>1.652)
    # arms
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=s.limb('arm',sd,.9,2.0,26,36); wrapband(s,W,'wrap',1.02,1.97,8.5,.036,seed=sd); W=s.limb('arm',sd,.9,2.0,26,36,bridge=6)
        for i,(t0,t1) in enumerate(((1.62,1.90),(1.38,1.68),(1.12,1.44))): lame(s,W,t1,t0,rad(-66),rad(80),'plate',.004,.013,5,13,'edge',point=-.05,crease=.004,Wt={S_+'_Forearm':1},tr=.0022)
        for t in (1.26,1.74): s.ring(W,t,.018,'leather',.006,W={S_+'_Forearm':1})
        s.studs(W.P(np.array([1.26,1.74]),rad(172)*np.ones(2),.010),W.N(np.array([1.26,1.74]),rad(172)*np.ones(2)),.007,'edge',W={S_+'_Forearm':1},h=.45)
    # legs
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=s.limb('leg',sd,1.10,1.97,26,36,tree=None); wrapband(s,W,'wrap',1.13,1.95,10,.044,seed=sd*2,a0=1); W=s.limb('leg',sd,1.0,1.97,28,36,bridge=5); Q=rad
        nv,nu=9,13; p=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); T=lerp(1.90-.05*q**2,1.10+.05*q**2,p); A=Q(18*0+smp(p,[0,.5,1],[46,62,66]))*q; H=.009+.010*np.exp(-(q/.14)**2)+.004*np.exp(-((np.abs(q)-.62)/.08)**2); s.plate(W.P(T,A,H),'plate',.005,trim='edge',tr=.0024,W={S_+'_Calf':1},ref=W.D(T,A))
        for t in (1.24,1.52,1.78): s.ring(W,t,.020,'leather',.0045,W={S_+'_Calf':1})
        W=s.limb('leg',sd,.80,1.16,14,36,bridge=6); lame(s,W,.98,1.13,Q(-50),Q(50),'plate',.012,.016,5,11,'edge',point=.03,crease=.006,dome=.012,Wt={S_+'_Calf':.55,S_+'_Thigh':.45},tr=.0022); lame(s,W,1.03,.89,Q(-46),Q(46),'plate',.018,.013,5,11,'edge',point=-.045,crease=.007,dome=.012,Wt={S_+'_Calf':.3,S_+'_Thigh':.7},tr=.0022)
    for sd in (1,-1): # thigh guards on straps
        S_='L' if sd>0 else 'R'; W=s.limb('leg',sd,.30,.95,16,36,.18,9,tree=half2(s,sd))
        for t0,t1 in ((.61,.82),(.46,.68)): lame(s,W,t0,t1,Q(8),Q(108),'plate',.013,.017,5,13,'edge',point=.03,crease=.004,Wt='skin',tr=.0022)
        for tt in (.52,.72): s.ring(W,tt,.024,'leather',.005,W={S_+'_Thigh':1})
    # cuirass: breast plate over bent waist lames, same on the back
    W=s.torso(.98,1.50,30,72,6); SP=lambda z:(lambda k:{'Spine':1-k,'Spine1':k} if z<1.17 else {'Spine1':1-k,'Spine2':k})(float(sm(1.02,1.17,z) if z<1.17 else sm(1.17,1.32,z)))
    for i in range(4)[::-1]:
        z=1.235-.050*i
        for am in (0,np.pi): lame(s,W,z+.012,z-.055,am-rad(76-2*i),am+rad(76-2*i),'plate',.007,.013,5,21,'edge',point=-.012,crease=.003,Wt=SP(z),tr=.0020)
    nv,nu=9,27; p=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu)
    for am,zc in ((0,1.392),(np.pi,1.44)):
        T=lerp(1.205-.030*(1-np.abs(q))**1.5,zc+.045*sm(.15,.8,np.abs(q))-.05*sm(.86,1.,np.abs(q)),p); A=am+q*rad(smp(p,[0,.35,.75,1],[80,84,66,48])); H=.013+.016*np.exp(-(q/.07)**2)*sm(1.05,.6,p)*(am==0)+.010*np.sin(np.pi*p**.8)*(1-q**2)+.004*np.exp(-((p-.36-.18*np.abs(q))/.045)**2); s.plate(W.P(T,A,H),'plate',.006,trim='edge',tr=.0028,W={'Spine2':1},ref=W.D(T,A))
    # harness with throwing knives
    W=s.torso(.98,1.50,30,72,4); U=np.array([0,0,1.]); torso_strap(s,W,1,.040,'leather',h=.004,W='skin',z_sh=1.46); torso_strap(s,W,-1,.040,'leather',h=.007,W='skin',z_sh=1.46)
    cN=W.N(1.262,0.); cP=W.P(1.262,0.,.012); s.lathe([(.0001,.004),(.012,.006),(.024,.004),(.030,.007),(.034,.004),(.034,0)],cP,cN,'steel',24,W={'Spine2':.6,'Spine1':.4}); s.blade(cP+cN*.007+np.outer(np.linspace(-.022,.022,7),U),np.array([.0005,.004,.006,.0068,.006,.004,.0005]),'accent',cN,.35,W={'Spine2':.6,'Spine1':.4})
    for i in range(5):
        x=.17+.135*i; zz=lerp(1.03,1.46,.5+.5*np.cos(x*np.pi)); aa=lerp(rad(28),rad(-82),float(sm(0,1,x)));
        if abs(zz-1.262)<.03: continue
        P0=W.P(zz,aa,.013); n=W.N(zz,aa); d=nm(np.array([-.45,0,-1])-n*(np.array([-.45,0,-1])@n)); s.kunai(P0-d*.01,d,n,.135,'edge','leather',W={'Spine2':.6,'Spine1':.4}); 
        P1=W.P(zz+.0,aa,.016); s.band(np.array([P1-np.cross(d,n)*.013,P1+n*.004,P1+np.cross(d,n)*.013]),np.array([n]*3),.018,'leather',.002,W={'Spine2':.6,'Spine1':.4})
    # shoulders
    for sd in (1,-1): pauldron(s,sd,'plate','edge',5,1.08,drop=.21,tr=.0024,studs='edge',crease=.004,flare=.016,point=.02)
    # torn skirts
    panel(s,'cloth',-34,34,.985,.44,.045,seed=2,rag=.10,names=['flapF'],nb=3,thigh=.45,nf=9,taper=.12,off=.003,lift=-.004)
    panel(s,'cloth',146,214,.985,.36,.08,seed=5,rag=.12,names=['flapB'],nb=4,thigh=.15,nf=9,off=.003)
    for sd,n in ((1,'L'),(-1,'R')): panel(s,'quilt',sd*88-46,sd*88+46,.985,.60,.05,seed=7+sd,step=4.2,nv=18,rag=.05,names=['flap'+n],nb=3,thigh=.45,nf=5,amp=.006,off=.004,trim='wrap',trimw=.02,lift=.0)
    # waist
    a,r,c0=s.belt(.945,1.035,.006,fold=.005,mat='sash',rows=9,n=80); s.belt(.965,1.0,.012,mat='leather',rows=4,n=80); W=s.torso(.90,1.08,10,72,2)
    P0=W.P(.982,0.,.004); s.lathe([(.0001,.007),(.02,.008),(.027,.004),(.031,.007),(.034,.0)],P0,W.N(.982,0.),'steel',6,W={'Pelvis':.6,'Spine':.4})
    for aa in (62,-62,112,-112,150):
        a_=rad(aa); P0=W.P(.955,a_,.018); n=nm(W.N(.955,a_)*[1,1,0]); s.tube(P0+np.outer(np.linspace(-.036,.030,6),U),.030,'leather',12,W={'Pelvis':1},up=n,wx=1.05,wy=.62,power=5); s.tube(P0+np.outer(np.linspace(.008,.034,4),U)+n*.003,.0315,'leather',12,W={'Pelvis':1},up=n,wx=1.05,wy=.66,power=5); s.studs(P0+n*.0225+U*.012,n,.006,'edge',W={'Pelvis':1},h=.5)
    # crossed swords
    yb=max(s.torso(1.1,1.45,8,24,2).P(z,np.pi,0)[1] for z in (1.2,1.3,1.4))
    for sd,k in ((1,0),(-1,1)): d=nm(np.array([sd*.60,0,.80])); O=np.array([0,yb+.030+.045*k,1.235])+d*.20; s.sword(O,d,[0,1.,0],.66,.225,'lacquer','wrap','steel','sash',W={'Spine2':1},r=.0165,curve=.02*sd,square=True)
    # scarf
    neckwrap(s,'sash',(.082,.150),(.085,-.085),5,.0075,seed=2,front=.035)
    for sd,n in ((1,'L'),(-1,'R')): ribbon_tail(s,'scarf'+n,'Spine2',[[sd*.03,.125,1.475],[sd*.05,.195,1.44],[sd*.10,.235,1.25],[sd*.16,.25,.95],[sd*.21,.26,.62 if sd>0 else .74]],[.07,.13,.16,.18,.16],'sash',seed=3+sd,rag=.10,nb=5,twist=.3)
    s.gloves('leather'); s.finish()
# ---- robes, hair, laced armour ---------------------------------------------------------------------
def sleeve(s,mat,sd,ts,hs,drop=(0,0),amp=.012,seed=0,nt=22,na=34,fr=5,trim=None,trimw=3,tint=None,lining=True,inner=1.,rag=0.,**k):
    """Loose sleeve around one arm; drop = how far its underside hangs at the shoulder and at the cuff."""
    W=s.limb('arm',sd,ts[0],ts[-1],20,36,.16,5); t=np.linspace(ts[0],ts[-1],nt)[:,None]; a=np.arange(na)/na*2*np.pi; A=np.broadcast_to(a,(nt,na)); h=smp(t,ts,hs); u=sm(ts[0],ts[-1],t); P0=W.P(t,A,h); n=noise(P0,.09,seed+sd); f=fold(a*fr+t*3.5*sd+n*1.6+seed,1.7)-.5; H=h+amp*sm(0,.25,t-ts[0])*(f*1.5+n*.7)
    T=t-(ragged(na,seed,rag)*sm(.6,1,u) if rag else 0); P=W.P(T,A,np.maximum(H,.003)); low=np.clip(-W.D(T,A)[...,2]+.25,0,1.25)/1.25; P[...,2]-=lerp(drop[0],drop[1],u**1.3)*low**1.3
    p=s.sheet(P,mat,True,smooth=3,tint=tint,**k); G=gridN(P,True); G=G*np.sign((G*(P-P.mean(1,keepdims=True))).sum())
    if trim: s.sheet(P[-trimw-1:]+G[-trimw-1:]*.0025,trim,True,smooth=3,**k)
    if lining: s.sheet(np.stack([P[-1]+G[-1]*.0022,P[-1]-G[-1]*.003,P[-4]-G[-4]*.007]),trim or mat,True,ref=-(np.stack([P[-1]]*3)-P[-1].mean(0)),smooth=3,tint=(.5,.5,.5),**k)
    return P
def lapel(s,mat,sd,xs,zs,w=.05,neck=.080,off=.004,lift=.012,cols=5,back=True,tint=None):
    """Collar band from the nape along the front opening x = xs(z)."""
    nk=s.J['Neck']; t=s.outer(True); r=neck; pts=[]; m=9
    for k in np.linspace(math.pi/2,-.1,m): pts.append([sd*r*math.cos(k)*1.02,nk[1]+math.sin(k)*r*1.05,nk[2]+lift+math.sin(k)*.016])
    z0=pts[-1][2]-.03
    for z in np.linspace(z0,zs[0],26): pts.append([sd*np.interp(z,zs,xs),-.4,z])
    P=np.array(pts)
    for i in range(m,len(P)): h=t.ray_cast(Vector(P[i]),Vector((0,1,0)),1); P[i]=np.array(h[0]) if h[0] is not None else P[i-1]
    s.ribbon(P,w,t,off,mat,.004,cols,5,free=m); s.f.parts[-1]['K']=np.ones((len(s.f.parts[-1]['P']),3))*(1 if tint is None else tint); return P
def coat_top(s,mat,xs,zs,zlow=.97,arm=(.55,.55),off=.014,smooth=9,tris=3600,wr=.004,seed=3,neck=.080,tint=None):
    nk=s.J['Neck']
    def sel(V):
        t,_=s.arm_t(V); aw=s.armw(s.WP); lim=np.where(V[:,0]>0,arm[0],arm[1]); op=(V[:,1]<nk[1]-.01)&(np.abs(V[:,0])<np.interp(V[:,2],zs,xs)); hole=(V[:,2]>nk[2]-.03+(V[:,1]-nk[1])*.25)&(np.hypot(V[:,0],(V[:,1]-nk[1])*.85)<neck); return (V[:,2]>zlow)&(V[:,2]<nk[2]+.03)&~op&~hole&((aw<.45)|(t<lim))
    return shellpart(s,mat,sel,off,smooth,tris,wr,seed,tint)
def bandage(s,W,mat,z0,z1,K,h=.003,step=.0045,nu=56,per=5,tint=(1,1,1),seed=0,**k):
    """Neat helical bandage: saw-tooth layers around a limb or the chest."""
    nv=int(K*per)+1; t=np.linspace(0,1,nv)[:,None]; a=np.arange(nu)/nu*2*np.pi; A=np.broadcast_to(a,(nv,nu)); x=t*K+.55*np.sin(a+seed)*.5+.18*np.sin(2*a+seed*2); f=x%1.; T=lerp(z0,z1,t)+0*A; n=np.random.RandomState(seed).rand(int(K)+4)[np.floor(x).astype(int)+1]
    P=W.P(T,A,h+step*(1-f)**1.3*(.6+.7*n)); s.sheet(P,mat,True,tint=np.clip((.55+.45*np.minimum(1,(1-f)*2.2+.25))*(.82+.18*n),0,1)[...,None]*np.asarray(tint),smooth=2,**k)
class Scalp:
    def __init__(s,T,h=.0): s.T=T; s.K=T.ball(34,72,3); s.C=T.HC
    def P(s,d,h=0.):
        d=nm(np.asarray(d,float)); el=np.arcsin(np.clip(d[...,2],-1,1)); a=np.arctan2(d[...,0],-d[...,1]); return s.K.P(el,a,h)
    def dir(s,a,el): a,el=rad(a),rad(el); return np.stack([np.cos(el)*np.sin(a),-np.cos(el)*np.cos(a),np.sin(el)],-1)
    def comb(s,starts,tie,n,w=.034,h=(.001,.010),seed=0,m=10,col=None,v=(0.05,.62),bulge=.0,tint=(1,1,1),W={'Head':1}):
        """Cards combed over the skull from a hairline (angles in degrees) to a tie point."""
        rs=np.random.RandomState(seed); S0=np.asarray(starts,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(S0,axis=0),axis=1))]; e=s.dir(*tie) if len(tie)==2 else nm(np.asarray(tie,float)-s.C); out=[]
        for i in range(n):
            x=(i+rs.rand()*.8)/n*L[-1]; b=s.dir(np.interp(x,L,S0[:,0])+rs.randn()*1.5,np.interp(x,L,S0[:,1])+rs.randn()*2.5); t=np.linspace(0,1,m)[:,None]; om=np.arccos(np.clip(b@e,-1,1)); D=(np.sin((1-t)*om)*b+np.sin(t*om)*e)/max(np.sin(om),1e-3); hh=lerp(h[0],h[1],t[:,0])*(.8+.5*rs.rand())+bulge*np.sin(np.pi*t[:,0]); P=s.P(D,hh); out.append(dict(P=P,N=nm(P-s.C),w=[w*.9,w,w*.8,w*.45],col=rs.randint(3) if col is None else col,flip=rs.randint(2),v0=v[0],v1=v[1],tint=np.array(tint)*(.72+.33*rs.rand()),W=W,cup=.05,root=.8))
        s.T.cards(out)
def sode(s,sd,mat,rim,n=6,row=.052,w=.235,x0=-.03,off=.105,r=.17,flare=.020,cl=.35,top='lacquer',th=.004,rimr=.003,tilt=.0,vshift=0.,tint=None,cordtex=True,topstud='gilt',toph=.075,uv=.06):
    """Large laced shoulder shield: a solid top plate and rows of laced scales."""
    A,B=[s.J['L_'+x]*[sd,1,1] for x in ('UpperArm','Forearm')]; d=nm(nm(B-A)+np.array([0,0,-.55])); u=np.array([sd*1.,0,.25]); u=nm(u-d*(u@d)); v=np.cross(d,u); v=v*(-np.sign(v[1])); S_='L' if sd>0 else 'R'; ww=np.zeros(len(s.f.names)); ww[s.f.bi[S_+'_Clavicle']]=cl; ww[s.f.bi[S_+'_UpperArm']]=1-cl; hw=w/2; nu=13; q=np.linspace(-1,1,nu); O=A+u*off+v*vshift
    def G(x0_,x1_,y0,y1,nv,wd=1.,pt=0.):
        p=np.linspace(0,1,nv)[:,None]; an=q*hw*wd/r; X=lerp(x0_,x1_,p)+pt*(1-np.abs(q))*p; Y=lerp(y0,y1,p)-r*(1-np.cos(an))+tilt*X; return O+d*X[...,None]+u*Y[...,None]+v*(r*np.sin(an)*np.ones_like(p))[...,None],an
    ref=lambda an,nv:np.broadcast_to((u*np.cos(an)[:,None]+v*np.sin(an)[:,None])[None],(nv,nu,3))
    for k in range(n)[::-1]:
        x=x0+k*row; y=flare*k/n; g,an=G(x-.010,x+row+.004,y-.006,y+.006,3,1+.10*k/n); U=np.stack(np.broadcast_arrays((an*r)[None],-np.linspace(.004,row+.004,3)[:,None]),-1); s.plate(g,mat,th,trim=None,W=ww,ref=ref(an,3),uv=U,tint=tint,edge=.7)
        if k==n-1: s.tube(np.concatenate([g[-1]]),rimr*1.2,rim,5,W=lambda P:np.repeat(ww[None],len(P),0))
    for e in (0,-1): # side cords
        pts=np.array([G(x0+k*row,x0+k*row+row,flare*k/n,flare*k/n+.004,2,1+.10*k/n)[0][j,e] for k in range(n) for j in (0,1)]); s.tube(pts,rimr*.9,rim,4,W=lambda P:np.repeat(ww[None],len(P),0))
    # top plate rolls inwards over the shoulder
    p=np.linspace(0,1,6)[:,None]; an=q*hw*1.0/r; X=x0+.012-toph*np.sin(p*1.15)[::-1]*1.; Y=.006-.055*(1-np.cos(p*1.5))[::-1]-r*(1-np.cos(an)); g=O+d*np.broadcast_to(X,(6,nu))[...,None]+u*Y[...,None]+v*(r*np.sin(an)*np.ones_like(p))[...,None]; s.plate(g,top,.005,trim=rim,tr=rimr,W=ww,ref=ref(an,6)); N=gridN(g); N=N*np.sign((N*ref(an,6)).sum()); j=[2,4,8,10]; s.studs(g[4,j]+N[4,j]*.001,N[4,j],.0055,topstud,W=np.repeat(ww[None],4,0)); return O,d,u,v,ww,g
def splints(s,sd,mat,cloth,rim,t0=1.10,t1=1.93,n=7,span=230,center=20,strap='leather',th=.0035,kind='arm',bone='_Forearm',h=.004,wide=.80,tint=None):
    S_='L' if sd>0 else 'R'; W=s.limb(kind,sd,t0-.05,t1+.05,20,36,bridge=6)
    for i in range(n):
        a=rad(center+(i/(n-1)-.5)*span); da=rad(span/(n-1)*.5*wide); p=np.linspace(0,1,7)[:,None]; q=np.linspace(-1,1,5); e=1-.0*q; T=lerp(t0+.05*np.abs(q)**2,t1-.05*np.abs(q)**2-.02*abs(i-(n-1)/2)/(n/2),p); g=W.P(T,a+da*q*(1-.10*p),h+.004*(1-q**2)); s.plate(g,mat,th,W={S_+bone:1},ref=W.D(T,a+0*T),tint=tint)
    return W
def straw_sandals(s,mat='straw',cord='sash'): pass
def ronin():
    s=East('ronin','male_adult_09'); J=s.J; b=s.f.bi; U=np.array([0,0,1.]); Q=rad; nk=J['Neck']
    # face: stubble and an old cut across the left eye
    scowl(s,1.2,.75,1.); p=s.paint('head'); x,y,z=[p.pos[...,i] for i in range(3)]; E=uvpoint(s.f,.569,.7125)[0]; n1=noise(p.pos,.004,3,14); n2=noise(p.pos,.03,4); m=sm(1.632,1.600,z+.012*n2)*sm(1.545,1.565,z)*sm(.02,-.02,y+.03)+.9*np.exp(-((z-1.625)/.006)**2)*(np.abs(x)<.032)*(y<-.10); lip=np.exp(-((z-1.609)/.010)**2)*(np.abs(x)<.027)*(y<-.10); p.mul(np.clip(m-lip*1.2,0,1)*(.50+.22*n1),(.42,.40,.42))
    d=np.abs((x-.040)-.16*(z-1.68)+.0012*np.sin(z*120)); ln=np.exp(-(d/.0022)**2)*sm(1.745,1.735,z)*sm(1.622,1.634,z)*(y<-.03)*(1-np.exp(-((z-E[2])/.007)**2)); p.blend(ln*.85,(.93,.72,.66)); p.mul(np.exp(-(np.abs(d-.004)/.002)**2)*sm(1.75,1.735,z)*sm(1.62,1.634,z)*(y<-.03)*.55,(.72,.50,.47)); p.mul(np.exp(-(((np.abs(x)-.034)/.026)**2+((z-1.672)/.012)**2))*(y<-.06)*.5,(.70,.62,.64)); brows(p,s,rise=.16); p.mul(np.ones_like(x)*.5,(.93,.86,.80)); p.save(); sk=lin(np.median(p.img[(np.abs(x)<.05)&(z<1.56)&(z>1.515)&(y<-.03)&p.ok],0)); skin_patch(s,lambda V:(V[:,2]>1.34)&(V[:,2]<1.525)&(s.armw(s.WP)<.4),sk)
    s.headkeep=~((s.f.P[:,1]>nk[1]+.085)&(s.f.P[:,2]<nk[2]+.12)); s.noopacity=True
    # legs
    trousers(s,'cloth3',[.06,.2,.5,.9,1.12,1.32],[.006,.018,.034,.040,.034,.006],amp=.015,seed=2)
    shellpart(s,'cloth3',lambda V:(V[:,2]>.72)&(V[:,2]<1.02)&(s.armw(s.WP)<.4),.012,8,800); boots(s,'cloth3','leather')
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=s.limb('leg',sd,1.10,1.99,26,36); bandage(s,W,'cloth2',1.22,1.97,8,nu=26,seed=sd+3,tint=(.84,.80,.74),per=4)
        W=s.limb('leg',sd,1.10,1.99,20,36,bridge=6); lame(s,W,1.90,1.14,Q(-54),Q(54),'iron',.005,.010,7,13,'leather',point=-.05,crease=.007,Wt={S_+'_Calf':1},tr=.0026)
        for t in (1.34,1.72): s.ring(W,t,.018,'sash',.0055,W={S_+'_Calf':1})
    # bandaged chest
    W=s.torso(1.0,1.50,28,72,7); bandage(s,W,'cloth2',1.00,1.445,9,.005,.006,nu=52,seed=2,per=4)
    # torn coat, open to the waist
    zs=[.95,1.1,1.25,1.38,1.46]; xs=[.050,.066,.088,.094,.080]; coat_top(s,'cloth',xs,zs,arm=(.50,.62),off=.020,seed=3,wr=.003,tint=(.64,.64,.64))
    sleeve(s,'cloth',-1,[.25,.6,1.0,1.62],[.014,.030,.045,.060],(.0,.085),.014,3,trim='cloth3',rag=.06,tint=(.72,.72,.72)); sleeve(s,'cloth',1,[.25,.6,.98],[.014,.022,.030],(.0,.02),.010,5,trim='cloth3',nt=14,tint=(.66,.66,.66))
    panel(s,'cloth',36,324,1.05,.36,.15,off=.006,amp=.017,nf=8,seed=4,rag=.20,names=['coatL','coatBL','coatBR','coatR'],nb=5,thigh=.55,nv=30,step=4.2,zroot=.98,tint=dust(z0=.38))
    for sd in (1,-1): lapel(s,'cloth3',sd,[v+.030 for v in xs],zs,.062,lift=.014,off=.003)
    # faded crest between the shoulder blades
    W=s.torso(1.0,1.5,28,72,3); c=np.linspace(Q(-65),Q(245),34); cz,cr=1.315,.082; an=lambda x,z:np.pi-x/.150; P,N=s.on(W,cz+cr*np.sin(c),an(cr*np.cos(c),0),.003); s.band(P,N,.013*np.sin(np.linspace(.12,np.pi-.12,34))**.5,'cloth2',.0008,cols=2)
    x=np.linspace(-.052,.052,16); P,N=s.on(W,cz+.012-.030*np.sin(x*30)-.25*x,an(x,0),.003); s.band(P,N,.020*np.sin(np.linspace(.10,np.pi-.10,16))**.8,'cloth2',.0008,cols=2)
    s.cinch(.99,1.075,.014)
    a,r,c0=s.belt(.985,1.085,.004,fold=.005,mat='sash',rows=9,n=64); s.belt(1.004,1.024,.010,mat='leather',rows=4,n=64); s.belt(1.046,1.060,.010,mat='leather',rows=4,n=64,seed=1)
    # sash ends, beads and two swords
    W=s.torso(.88,1.12,12,72,2); k0=W.P(1.035,Q(-20),.012); s.tube(np.array([k0+[-.028,0,.012],k0+[0,-.014,0],k0+[.028,0,-.010]]),[.014,.022,.014],'sash',8,W={'Pelvis':.6,'Spine':.4})
    ribbon_tail(s,'sashA','Pelvis',[k0+[0,-.010,-.01],k0+[-.004,-.040,-.12],k0+[-.012,-.050,-.30],k0+[-.02,-.050,-.50]],[.05,.080,.090,.085],'sash',seed=2,nb=3,rag=.06,nv=18,nu=7)
    hd=nm(np.array([.16,-.84,.40])); O=W.P(1.035,Q(74),.018); s.sword(O+hd*.09,hd,[1.,0,0],.72,.25,'lacquer','cloth3','iron','sash',W={'Pelvis':1},r=.017,curve=-.035); O=W.P(1.015,Q(80),.050); hd=nm(np.array([.22,-.76,.54])); s.sword(O+hd*.09,hd,[1.,0,0],.46,.17,'lacquer','cloth3','iron','leather',W={'Pelvis':1},r=.0155,curve=-.02,guard=.028)
    th=np.linspace(0,1,17); k1=W.P(1.0,Q(40),.02); k2=W.P(1.0,Q(-2),.02); bp=lerp(k1,k2,th[:,None])+np.outer(np.sin(np.pi*th)**.8,[0,-.035,-.17]); s.beads_on(bp,.0105,'lacquer',W={'Pelvis':1},n=7)
    # one great shoulder guard, armoured forearm
    sode(s,1,'lamellar','sash',6,.052,.265,-.030,.108,.140,.030,.35,'iron',toph=.12,rimr=.0036,topstud='iron')
    W=s.limb('arm',1,1.0,2.0,20,36); bandage(s,W,'cloth3',1.02,1.96,7,nu=26,seed=2,per=4); W=splints(s,1,'iron','cloth3','leather',1.10,1.92,7,225,10)
    for t in (1.20,1.50,1.82): s.ring(W,t,.018,'leather',.0085,W={'L_Forearm':1})
    W2=s.limb('arm',1,.86,1.14,10,32,bridge=6); lame(s,W2,.93,1.09,Q(-70),Q(70),'iron',.010,.013,7,13,'leather',round_=.6,dome=.012,Wt={'L_Forearm':.6,'L_UpperArm':.4},tr=.0026)
    W=s.limb('arm',-1,1.0,2.0,20,36); bandage(s,W,'cloth2',1.30,1.97,7,nu=24,seed=5,tint=(.86,.82,.76),per=4); s.beads_on(W.P(1.90,np.linspace(0,2*np.pi,13)[:-1],.007),.0085,'lacquer',W={'R_Forearm':1},n=7)
    # hair: half tied high, the rest loose over the shoulders
    hair_mat(s,(.060,.052,.050)); H=Scalp(s); tie=np.array([0,.098,1.762]); line=[(-150,-28),(-112,0),(-84,16),(-62,30),(-40,43),(-15,47),(15,47),(40,43),(62,30),(84,16),(112,0),(150,-28),(180,-34)]
    H.comb(line,tie,58,.046,(.001,.012),1,bulge=.005,v=(1.0,.30)); H.comb([(a_,e+7) for a_,e in line],tie,34,.040,(.004,.016),2,bulge=.008,v=(1.,.35))
    s.tube(np.array([tie+[0,-.012,-.004],tie+[0,.012,.006]]),.0165,'sash',10,W={'Head':1}); s.tube(np.array([tie+[0,-.004,0],tie+[0,.022,.012]]),.0135,'leather',10,W={'Head':1})
    pth=[tie+[0,.010,.004],tie+[0,.060,.028],tie+[.008,.110,-.020],tie+[.016,.135,-.13],tie+[.026,.130,-.28]]; s.chain('ponyT','Head',spline(pth,6)); s.tail('ponyT',pth,[.010,.030,.040,.036,.016],38,.048,2,.020)
    pth=[[0,.070,1.700],[0,.098,1.62],[0,.135,1.50],[0,.172,1.36],[0,.180,1.20]]; s.chain('hairB','Head',spline(pth,6)); s.tail('hairB',pth,[.055,.074,.082,.075,.040],50,.054,3,.018,root=.6,flat=.42)
    for sd,nm_,ln in ((1,'hairL',0.),(-1,'hairR',.05)):
        pth=[[sd*.020,-.098,1.778],[sd*.062,-.112,1.756],[sd*.092,-.084,1.700],[sd*.098,-.068,1.625-ln*.5],[sd*.086,-.078,1.545-ln]]; s.chain(nm_,'Head',spline(pth,4)); s.tail(nm_,pth,[.004,.009,.013,.014,.005],7,.034,5+sd,.012,root=.6,pick=(3,2,3))
        pth=[[sd*.080,-.020,1.750],[sd*.106,-.020,1.67],[sd*.114,-.010,1.56],[sd*.112,-.020,1.42]]; s.tail(nm_,pth,[.008,.016,.020,.010],9,.036,8+sd,.016,root=1.)
    pth=[[-.006,-.100,1.780],[-.022,-.130,1.764],[-.038,-.138,1.715],[-.046,-.128,1.655]]; s.tail('hairR',pth,[.003,.005,.006,.002],3,.022,21,.006,root=9999,pick=(3,))
    s.finish()
# ---- laced armour ------------------------------------------------------------------------------------
def laced(s,f,n,pitch,plate,lace,W,nu=13,rim=None,h=(.002,.007),th=.004,grow=0.,x0=0.,last=None,tint=None,arc=0.,ref=None,width=.2,first=True):
    """Rows of lacquered lames joined by silk lacing on a surface f(X, q, h); X metres down, q -1..1 across."""
    q=np.linspace(-1,1,nu); wf=(lambda P,w=W:np.repeat(w[None],len(P),0)) if isinstance(W,np.ndarray) else W
    for i in range(n):
        xa=x0+i*pitch; e=arc*(1-q**2); X=np.stack([np.full(nu,xa-.004),np.full(nu,xa+pitch*.62)]); L=f(X+e*[[i/n],[(i+.6)/n]],q[None]*np.ones((2,1)),np.full((2,nu),h[0])); R=f(X,q[None]*np.ones((2,1)),np.full((2,nu),h[0]+.03))-f(X,q[None]*np.ones((2,1)),np.full((2,nu),h[0])); wd=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L[0],axis=0),axis=1))]
        if first or i: s.sheet(L,lace,False,R,uv=np.stack(np.broadcast_arrays(wd[None],np.array([.06*.92,.06*.43])[:,None]),-1),W=wf,ghost=False)
        mt=last if last and i==n-1 else plate; p=np.linspace(0,1,3)[:,None]; X=xa+pitch*lerp(.50,1.10,p)+e*(i+1)/n; Hh=lerp(h[0]+.001,h[1],p); Q=q[None]*np.ones((3,1)); G=f(X,Q,Hh); s.plate(G,mt,th,trim=rim if (rim and (i==n-1 or rim=='all')) else None,tr=.0022,W=wf if callable(W) else W,ref=f(X,Q,Hh+.03)-G,tint=tint,edge=1.3)
def hoops(s,W,z0,n,pitch,plate,lace,rim,Wt,a0=-180,a1=180,**k):
    f=lambda X,q,h:W.P(z0-X,rad((a0+a1)/2)+q*rad((a1-a0)/2),h); laced(s,f,n,pitch,plate,lace,Wt,rim=rim,**k)
def spinew(s):
    J=s.J; b=s.f.bi; N=['Pelvis','Spine','Spine1','Spine2']; Z=[J[n][2] for n in N]
    def w(P):
        X=np.zeros((len(P),len(s.f.names))); z=P[:,2]; g=[np.ones(len(P))]+[sm(h-.05,h+.05,z) for h in Z[1:]]+[np.zeros(len(P))]
        for i,n in enumerate(N): X[:,b[n]]=g[i]-g[i+1]
        return X
    return w
def shield(s,sd,plate,lace,rim,top,n=6,pitch=.045,w=.25,x0=.0,off=.095,r=.15,flare=.05,cl=.35,toph=.115,ghostcord=True,vs=0.,topmat=None,crest=None,hang=.55):
    """Large laced shoulder guard with a rolled top plate."""
    A,B=[s.J['L_'+x]*[sd,1,1] for x in ('UpperArm','Forearm')]; d=nm(nm(B-A)+np.array([0,0,-hang])); u=np.array([sd*1.,0,.25]); u=nm(u-d*(u@d)); v=np.cross(d,u); v=v*(-np.sign(v[1])); S_='L' if sd>0 else 'R'; ww=np.zeros(len(s.f.names)); ww[s.f.bi[S_+'_Clavicle']]=cl; ww[s.f.bi[S_+'_UpperArm']]=1-cl; O=A+u*off+v*vs; T=n*pitch
    def f(X,q,h): an=q*w/2*(1+.12*X/T)/r; rr=r+h; return O+d*(X+x0)[...,None]+u*(flare*np.maximum(X,0)/T-r+rr*np.cos(an))[...,None]+v*(rr*np.sin(an))[...,None]
    laced(s,f,n,pitch,plate,lace,ww,rim=rim,arc=.012)
    nv,nu=7,15; p=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); an=q*w/2/r; ph=p*1.45; X=.010-toph*np.sin(ph)/1.0; Y=-.055*(1-np.cos(ph))-r*(1-np.cos(an))*(1-.35*p); G=(O+d*(X+x0+.004*(1-q**2))[...,None]+u*(Y+.007)[...,None]+v*((r+.007)*np.sin(an)*(1-.12*p))[...,None])[::-1]; R=u*np.cos(an)[None,:,None]+v*np.sin(an)[None,:,None]+0*G; s.plate(G,topmat or top,.005,trim=rim,tr=.0032,W=ww,ref=R-d*.3)
    N=gridN(G); N=N*np.sign((N*R).sum()); j=[2,4,10,12]; s.studs(G[5,j]+N[5,j]*.001,N[5,j],.0055,rim,W=np.repeat(ww[None],4,0)); return O,d,u,v,ww,f
def horn(s,C,pts,r,mat,W={'Head':1},wx=1.35,wy=.7,n=10,m=18,up=(0,-1,0),**k):
    P=C+spline(pts,m); s.tube(P,np.interp(np.linspace(0,1,m),np.linspace(0,1,len(r)),r),mat,n,W=W,up=up,wx=wx,wy=wy,power=2.2,**k); return P
def vanguard():
    s=East('vanguard','sports_female_02'); J=s.J; b=s.f.bi; U=np.array([0,0,1.]); Q=rad; nk=J['Neck']; HW={'Head':1}; s.noopacity=True
    p=darken_eyes(s,.80,(.10,.035,.03),1.1); p.save(); scowl(s,1.2,.35,0)
    # cloth below the armour
    trousers(s,'cloth3',[.06,.2,.5,.9,1.12,1.26,1.95],[.006,.012,.022,.026,.020,.004,.003],amp=.010,seed=2)
    shellpart(s,'cloth3',lambda V:(V[:,2]>.72)&(V[:,2]<1.0)&(s.armw(s.WP)<.4),.010,8,700); boots(s,'leather','leather')
    shellpart(s,'cloth3',lambda V:(V[:,2]>.93)&(V[:,2]<nk[2]+.02)&(s.armw(s.WP)<.6),.007,8,1500)
    for sd in (1,-1): sleeve(s,'cloth',sd,[.12,.5,.95,1.3,1.90],[.010,.026,.030,.022,.004],(.0,.0),.010,4+sd,nt=22,na=30,lining=False)
    # splinted shins and forearms
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=splints(s,sd,'lacquer','cloth3','gilt',1.14,1.90,7,250,0,kind='leg',bone='_Calf',h=.006)
        for t in (1.30,1.56,1.80): s.ring(W,t,.018,'sash',.0095,W={S_+'_Calf':1})
        W=s.limb('leg',sd,.84,1.18,14,36,bridge=8); lame(s,W,.90,1.14,Q(-62),Q(62),'plate',.010,.012,7,13,'gilt',round_=.5,crease=.006,dome=.016,Wt={S_+'_Calf':.6,S_+'_Thigh':.4},tr=.0026)
        W=splints(s,sd,'lacquer','cloth3','gilt',1.12,1.80,6,200,10,h=.006)
        for t in (1.20,1.46,1.72): s.ring(W,t,.015,'sash',.0095,W={S_+'_Forearm':1})
        lame(s,W,1.76,1.98,Q(-60),Q(66),'plate',.008,.012,5,13,'gilt',point=.10,crease=.003,Wt={S_+'_Forearm':.4,S_+'_Hand':.6},tr=.0022)
    longgloves(s,'leather')
    # laced cuirass
    W=s.torso(.96,1.40,30,72,12); sw=spinew(s); hoops(s,W,1.215,4,.050,'plate','lace','gilt',sw,-180,180,nu=37,arc=0.,h=(.006,.012))
    nv,nu=9,25; pp=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu)
    for am,zt in ((0,1.335),(np.pi,1.375)):
        T=lerp(1.195,zt+.030*sm(.25,.8,np.abs(q))-.05*sm(.85,1.,np.abs(q)),pp); A=am+q*Q(smp(pp,[0,.35,.75,1],[86,86,66,52])); s.plate(W.P(T,A,.015+.010*np.sin(np.pi*pp**.8)*(1-q**2)+.006*np.exp(-(q/.05)**2)*(am==0)),'plate',.006,trim='gilt',tr=.0034,W={'Spine2':1},ref=W.D(T,A))
    for x in (1,-1): # shoulder yokes
        a=np.linspace(0,np.pi,16); y=-.075*np.cos(a)+nk[1]-.035; z=1.345+.055*np.sin(a)**.8; P=np.c_[x*(.105+.0*a),y,z]; s.band(P,np.c_[0*a,-np.cos(a)*.8,np.sin(a)+.25],.052,'lacquer',.007,W={'Spine2':.6,('L' if x>0 else 'R')+'_Clavicle':.4})
    # flower crest on the breast
    W=s.torso(1.1,1.40,20,72,6); cP=W.P(1.285,0.,.006); cN=W.N(1.285,0.); s.lathe([(.0001,.006),(.010,.008),(.018,.005),(.024,.007),(.027,.0)],cP,cN,'gilt',18,W={'Spine2':1})
    an=np.linspace(Q(-60),Q(240),22); s.tube(cP+cN*.003+np.outer(np.cos(an)*.044,np.cross(U,cN))+np.outer(np.sin(an)*.044,U),.0032,'gilt',5,W={'Spine2':1})
    # skirt plates on their own bones
    W=s.torso(.80,1.10,16,72,6); s.belt(.985,1.045,.010,fold=.004,mat='sash',rows=8,n=56)
    W=s.torso(.80,1.10,16,72,6); c=np.array([0,J['Pelvis'][1],0]); L=.375; np_=6; pit=L/np_
    for nme,a0,a1,ln in (('F',-27,27,1.),('L',31,88,1.),('R',-88,-31,1.),('BL',92,150,1.04),('BR',-150,-92,1.04),('B',154,206,1.04)):
        am,ah=Q((a0+a1)/2),Q((a1-a0)/2); Rh=max(W.rad(np.full(9,z),am+np.linspace(-1,1,9)*ah).max() for z in (.82,.88,.94)); rt=W.rad(np.full(9,1.0),am+np.linspace(-1,1,9)*ah).mean()
        def f(X,q,h,am=am,ah=ah,Rh=Rh,rt=rt): x=X/L; R=lerp(rt+.004,Rh+.012,sm(0,.35,x))+.115*x+h; A=am+q*ah*(1-.06*x); Rf=R/np.maximum(np.cos((A-am)*.35),.5); return c+np.stack([np.sin(A)*R,-np.cos(A)*R,1.0-X*.985],-1)
        X=np.linspace(0,L*1.03,4); pts=f(X,0*X,0*X+.004); s.chain('tasset'+nme,'Pelvis',pts); w=lambda P,n=nme:s.cw('tasset'+n,s.along('tasset'+n,P),.5); laced(s,f,np_,pit,'plate','lace',w,nu=11,rim='gilt',h=(.002,.008),last='lacquer',arc=.010)
    # shoulder guards, throat guard
    for sd in (1,-1): shield(s,sd,'plate','lace','gilt','lacquer',6,.044,.245,-.015,.090,.135,.055,.35,.115)
    s.belt(1.0,1.018,.016,mat='gilt',rows=4,n=56)
    k0=np.array([0,s.front(1.01)-.012,1.015]); s.tube(np.array([k0+[-.036,.004,.010],k0+[0,-.012,0],k0+[.036,.004,.010]]),[.012,.024,.012],'sash',8,W={'Pelvis':1})
    for sd,n,l in ((1,'A',.50),(-1,'B',.42)): ribbon_tail(s,'sash'+n,'Pelvis',[k0+[sd*.012,-.012,-.01],k0+[sd*.030,-.070,-.14],k0+[sd*.050,-.110,-.30],k0+[sd*.060,-.120,-l]],[.045,.070,.085,.085],'sash',seed=3+sd,nb=3,rag=.03,nv=16,nu=6,fork=.04,use='sashA' if sd<0 else None)
    # ---- helmet
    K=s.ball(34,72,3); C=s.HC; rim=lambda a:Q(4)+Q(17)*sm(1.35,.5,np.abs(a))-Q(16)*sm(1.5,2.6,np.abs(a)); wrapa=lambda a:(a+np.pi)%(2*np.pi)-np.pi
    def bowl(a,el,h=0.):
        d=np.stack([np.cos(el)*np.sin(a),-np.cos(el)*np.cos(a),np.sin(el)],-1); rr=1/np.sqrt((d[...,0]/.106)**2+((d[...,1])/.128)**2+(d[...,2]/.142)**2); rr=np.maximum(rr,np.minimum(K.rad(el,a)+.005,rr+.012)); return C+[0,.012,0]+d*(rr+h)[...,None],d
    nu=96; nv=12; a=np.arange(nu)/nu*2*np.pi; A=np.broadcast_to(a,(nv,nu)); pp=np.linspace(0,1,nv)[:,None]; El=lerp(rim(wrapa(A)),Q(88),pp**.95); rib=(.5+.5*np.cos(A*24))**6*.0045*sm(1.0,.75,pp); Pb,D=bowl(A,El,rib); s.sheet(Pb,'lacquer',True,ref=D,W=HW)
    r0,_=bowl(a,rim(wrapa(a)),.003); s.tube(np.r_[r0,r0[:1]],.0045,'gilt',6,W=HW,loop=True); s.lathe([(.034,-.006),(.030,.004),(.020,.007),(.018,.012),(.011,.014),(.009,.022),(.004,.027),(.0001,.028)],C+[0,.012,.142],U,'gilt',18,W=HW)
    q=np.linspace(-1,1,21); pp=np.linspace(0,1,5)[:,None]; av=q*Q(66); B0,D0=bowl(av,rim(av)+Q(3),.004); out=np.stack([np.sin(av),-np.cos(av),0*av],-1); ln=.050*np.maximum(np.cos(q*1.25),.05)**.6; G=B0+out*(pp*ln)[...,None]-U*(.020*pp+.012*pp**2)[...,None]*np.maximum(np.cos(q*1.2),.2)[:,None]; s.plate(G,'lacquer',.004,trim='gilt',tr=.0032,W=HW,ref=np.broadcast_to(U+out*.3,G.shape),back=True)
    def neckg(X,q,h): a=np.pi+q*Q(112); B1,_=bowl(a,rim(wrapa(a)),0.); o=np.stack([np.sin(a),-np.cos(a),0*a],-1); return B1+o*(.002+X*.62+h*.8)[...,None]-U*(X*.80-h*.5)[...,None]
    laced(s,neckg,4,.036,'plate','lace',W1h(s),nu=33,rim='gilt',h=(.002,.007))
    for sd in (1,-1): # turned-back wings beside the face
        pp=np.linspace(0,1,7)[:,None]; q=np.linspace(-1,1,7); B1=neckg(np.array([.020]),np.array([-sd*1.0]),np.array([.004]))[0] if False else neckg(np.array([.030]),np.array([sd*-1.]),np.array([.006]))[0]; B1=B1*[np.sign(B1[0])*sd,1,1]; ang=pp*2.0; X=.045*np.sin(ang*.9); Y=-.030*np.sin(ang)+.030*(1-np.cos(ang))*1.1; G=B1+np.stack([np.broadcast_to(sd*X,(7,7)),np.broadcast_to(Y,(7,7)),-q*.042*(1-.15*pp)],-1); s.plate(G,'plate',.004,trim='gilt',tr=.0030,W=HW,ref=np.array([sd*.4,-1,0])); s.studs(G[3,3]+np.array([sd*.2,-1,0])*.003,np.array([sd*.4,-1,0]),.011,'gilt',W=HW,h=.45,n=10)
    # horns and rising-flame crest
    for sd in (1,-1):
        horn(s,C,[[sd*.020,-.118,.066],[sd*.075,-.150,.110],[sd*.150,-.140,.190],[sd*.178,-.105,.300],[sd*.150,-.080,.410],[sd*.118,-.076,.470]],[.011,.015,.0145,.011,.006,.0008],'horn'); horn(s,C,[[sd*.158,-.128,.215],[sd*.205,-.120,.262],[sd*.232,-.105,.330]],[.010,.0075,.0006],'horn',m=9)
        for h0 in (.05,.12,.19): pass
    cc=C+[0,-.128,.090]; fN=nm(np.array([0,-1.,.42])); s.lathe([(.0001,.006),(.014,.007),(.022,.004),(.026,.006),(.029,0)],cc,fN,'gilt',20,W=HW); ex=np.array([1.,0,0]); ey=nm(np.cross(ex,fN)); ey=ey*np.sign(ey[2])
    for an,l,w in ((90,.120,.011),(62,.088,.009),(118,.088,.009),(36,.060,.0075),(144,.060,.0075)): e=ex*np.cos(Q(an))+ey*np.sin(Q(an)); s.blade(cc+fN*.002+np.outer(np.linspace(.020,l,8),e)+np.outer(.010*np.sin(np.linspace(0,np.pi,8))*np.sign(np.cos(Q(an))),ey*0+ex*.5),w*np.array([.5,.9,1,.95,.8,.6,.35,.03]),'gilt',fN,.28,W=HW)
    # ---- war mask
    K=s.ball(48,96,10); nv,nu=33,47; q=np.linspace(-1,1,nu); a=q*Q(84); pp=np.linspace(0,1,nv)[:,None]; da=np.degrees(np.abs(a)); top=-13+7*np.exp(-(da/9)**2)+9*sm(35,84,da); el=lerp(top,-64+10*sm(30,84,da),pp); A=np.broadcast_to(a,el.shape); g=lambda ac,aw,ec,ew:np.exp(-((da-ac)/aw)**2-((el-ec)/ew)**2)
    H=.007+.016*g(0,7,-23,8)+.007*g(9,5,-26,4)+.009*g(36,13,-21,8)-.006*np.exp(-((da-(17+ (-25-el)*.75))/3.2)**2)*(el<-22)*(el>-44)+.010*g(0,18,-56,7); mo=(da/21)**2+((el+39.5+.010*da*da*.35)/5.6)**2; H=H+.007*np.exp(-((mo-1.25)/.45)**2)-.013*sm(1.0,.55,mo); H+=.0035*np.exp(-(((el+31)+.18*(da-8)-4*np.sin(da/12))/1.5)**2)*(da>9)*(da<52); H+=.0022*np.sin((el+.30*da)*1.15)*sm(44,54,da)*sm(84,74,da)
    tm=np.clip(1-sm(1.0,.62,mo)*.96,0,1)[...,None]*np.ones(3); G=K.P(Q(el),A,H); Dm=K.D(Q(el),A); s.sheet(G,'mask',False,ref=Dm,W=HW,tint=tm); B=border(G); s.tube(np.r_[B[::2],B[:1]],.0030,'gilt',5,W=HW,loop=True)
    for sd in (1,-1):
        for ac,e0,e1,w in ((15,-46.5,-34.5,.0040),(8.5,-34.,-41.5,.0030),(4.0,-46.5,-41.5,.0024),(3.2,-34,-37.5,.0022),(11,-46,-41.5,.0024)):
            x=np.linspace(0,1,6); e=lerp(e0,e1,x); aa=np.full(6,sd*Q(ac))*(1+.0*x); s.tube(K.P(Q(e),aa,.0075+.0065*np.sin(x*1.6)),w*np.array([1,1,.9,.7,.4,.05]),'horn',6,W=HW)
    def bib(X,q,h): a=q*Q(74); B1=K.P(np.full(a.shape,Q(-60)),a*.9,.004); o=np.stack([np.sin(a),-np.cos(a),0*a],-1); return B1+o*(.004+X*.42+h)[...,None]-U*(X*.9)[...,None]
    nn=np.zeros(len(s.f.names)); nn[b['Head']]=.6; nn[b['Neck']]=.4; laced(s,bib,2,.034,'plate','lace',nn,nu=15,rim='gilt',arc=.012)
    s.headkeep=(s.f.P[:,1]<C[1]+.0)&(s.f.P[:,2]>C[2]-.062)&(s.f.P[:,2]<C[2]+.06)
    shellpart(s,'cloth3',lambda V:(V[:,2]>nk[2]-.03)&(V[:,2]<C[2]-.02)&(V[:,1]>C[1]-.055),.003,3,900,clear=False)
    # long hair below the neck guard, war cloth on the back
    hair_mat(s,(.050,.042,.042)); pth=[[0,.145,1.545],[0,.205,1.47],[0,.245,1.36],[0,.255,1.20],[.01,.250,1.02]]; s.chain('hairB','Head',spline(pth,6)); s.tail('hairB',pth,[.030,.048,.055,.048,.018],46,.048,3,.018,root=.5,flat=.7); s.tube(np.array([[0,.222,1.418],[0,.232,1.395]]),.040,'sash',12,W=lambda P:s.cw('hairB',s.along('hairB',P),.3),ghost=True)
    capecloth(s,'cape','sash',1.335,.42,.150,.250,2,rag=.06,trim='gilt',crest='gilt',seed=3)
    s.finish()
def W1h(s): w=np.zeros(len(s.f.names)); w[s.f.bi['Head']]=1; return w
def capecloth(s,name,mat,ztop,zbot,w0,w1,k=2,rag=.05,trim=None,crest=None,seed=0,nv=30,nu=25,off=.022,nb=5,flare=.10,parent='Spine2',nf=5,amp=.018,ghost=True,tint=None):
    """Back cloth hanging from the shoulder blades on parallel chains."""
    t=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); ot=s.outer(True); X=q*lerp(w0,w1,sm(0,.7,t)); cut=ragged(nu,seed,rag) if rag else 0; Z=ztop+(zbot+cut-ztop)*t; Y0=np.zeros((nv,nu))
    for i in range(nv):
        for j in range(nu): h=ot.ray_cast(Vector((X[i,j]*.85,.9,max(Z[i,j],.86))),Vector((0,-1,0)),1.2); Y0[i,j]=h[0][1] if h[0] is not None and h[0][1]>0 else np.nan
    m=np.nanmax(Y0,1); Y0=np.where(np.isnan(Y0),m[:,None]-.04,Y0); Y0=np.maximum(Y0,m[:,None]-.045)
    for _ in range(6): Y0[:,1:-1]=np.maximum(Y0[:,1:-1],(Y0[:,:-2]+Y0[:,2:])/2)
    for i in range(1,nv): Y0[i]=np.maximum(Y0[i],Y0[i-1]-.003)
    f=fold(q*np.pi*nf+seed+.7*np.sin(3*t),1.6)-.5; Y=Y0+off+flare*t**1.2+amp*2*f*sm(.0,.6,t); P=np.stack([X,Y,Z],-1); names=[f'{name}{i}' for i in range(k)]
    for i,n in enumerate(names): j=int(round((i+.5)/k*(nu-1))); s.chain(n,parent,np.stack([np.interp(np.linspace(0,1,nb+1),t[:,0],P[:,j,c]) for c in range(3)],1))
    U_=(ztop-Z)/(ztop-zbot)*nb; W=s.multi(names,U_,np.broadcast_to(np.linspace(0,1,nu)*k-.5,(nv,nu)),.35).reshape(nv,nu,-1); s.sheet(P,mat,False,np.array([0,1.,0]),W=W,ghost=ghost,ao=.45,tint=tint)
    G=gridN(P); G=G*np.sign(G[...,1:2])
    if trim:
        for j in ([0,1],[nu-2,nu-1]): s.sheet(P[:,j]+G[:,j]*.003,trim,False,np.array([0,1.,0]),W=W[:,j],ghost=ghost,ao=.45)
    if crest: # original mark: a broken ring around a rising flame
        def at(x,z,h=.004):
            tt=np.interp(-z,-Z[:,nu//2],t[:,0]); jj=np.interp(x/np.interp(tt,t[:,0],X[:,-1]),q,np.arange(nu)); ii=tt*(nv-1); i0=np.clip(ii.astype(int),0,nv-2); j0=np.clip(jj.astype(int),0,nu-2); u=(ii-i0)[:,None]; v=(jj-j0)[:,None]; L=lambda M:(M[i0,j0]*(1-u)+M[i0+1,j0]*u)*(1-v)+(M[i0,j0+1]*(1-u)+M[i0+1,j0+1]*u)*v; return L(P)+nm(L(G))*h,nm(L(G)),L(W)
        cz=ztop-.42*(ztop-zbot); an=np.linspace(Q_(-60),Q_(240),30); a_,b_,c_=at(.085*np.cos(an),cz+.085*np.sin(an)); s.band(a_,b_,.012,crest,.0006,cols=2,W=c_,ghost=ghost)
        for x0,l,bend in ((0,.125,.0),(-.028,.080,-.012),(.028,.080,.012)): x=np.linspace(0,1,12); a_,b_,c_=at(x0+bend*np.sin(x*3.),cz-.045+l*x); s.band(a_,b_,.020*np.sin(np.pi*np.clip(x*.93+.05,0,1))**.8,crest,.0006,cols=2,W=c_,ghost=ghost)
    return P
Q_=rad
JADE=(.24,.58,.50)
def ombre(z0=.28,z1=.86,seed=4): return lambda P:mix(JADE,(1,1,1),(sm(z1,z0,P[:,2]+.05*noise(P,.25,seed))**1.2)[:,None])
# ---- kensai: jade blade dancer --------------------------------------------------------------------------
def gown(s,mat,ztop,zbot,flare,names,nb=5,off=.006,amp=.016,nf=10,seed=0,nv=30,nu=72,thigh=.25,trim=None,trimw=2,hipz=.80,tint=None,root=.35,rag=0.,parent='Pelvis'):
    """Closed skirt around both legs on parallel chains placed around it."""
    W=s.torso(hipz,ztop+.03,14,72,5); a=np.arange(nu)/nu*2*np.pi; t=np.linspace(0,1,nv)[:,None]; A=np.broadcast_to(a,(nv,nu)); Z=ztop+(zbot+(ragged(nu,seed,rag) if rag else np.zeros(nu))-ztop)*t; Rz=np.linspace(hipz,ztop,9); Rm=np.array([W.rad(np.full(nu,z),a) for z in Rz]); env=np.array([Rm[Rz>=z-1e-6].max(0) for z in np.minimum(Z[:,0],ztop)]); w=noise(np.stack([np.sin(a),np.cos(a)],1)*.3,.35,seed); f=fold(a*nf+seed+1.6*w+.7*np.sin(3*t+a),1.7)-.55
    R=env+off+flare*t**1.1+amp*2*f*sm(.02,.7,t); c=np.array([0,s.J['Pelvis'][1],0]); P=np.stack([np.sin(A)*R,c[1]-np.cos(A)*R*.94,Z],-1); k=len(names); zr=ztop-.03
    for i,n in enumerate(names): j=int(round(i/k*nu)); s.chain(n,parent,np.stack([np.interp(np.linspace(zr,zbot+.01,nb+1)[::-1],P[::-1,j,2],P[::-1,j,m])[::-1] for m in range(3)],1))
    U_=(zr-Z)/(zr-zbot)*nb; X=(A/(2*np.pi)*k).ravel(); WW=0
    for i,n in enumerate(names): d=np.abs((X-i+k/2)%k-k/2); WW=WW+s.cw(n,U_,root)*np.clip(1-d,0,1)[:,None]
    WW=legmix(s,P,WW,thigh); u=sm(1.0,1.12,P[...,2]).ravel(); WW*=(1-u)[:,None]; WW[:,s.f.bi['Spine1']]+=u; WW=WW.reshape(nv,nu,-1); s.sheet(P,mat,True,W=WW,ao=.4,tint=tint)
    if trim: G=gridN(P,True); G=G*np.sign((G*np.stack([np.sin(A),-np.cos(A),0*A],-1)).sum(-1,keepdims=True)); s.sheet(P[-trimw-1:]+G[-trimw-1:]*.0025,trim,True,W=WW[-trimw-1:],ao=.4)
    return P
def corset(s,mat,trim,z0,z1,dip=.03,rise=.035,h=.010,sp=None,nu=57,tint=None,th=.005,bridge=10,ribs=True):
    W=s.torso(z0-.08,z1+.08,24,72,bridge); nv=11; p=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); a=q*np.pi*.999; c=np.exp(-(a/.42)**2); T=lerp(z0-dip*c,z1+rise*np.exp(-(a/.30)**2)-.012*np.exp(-((np.abs(a)-1.57)/.5)**2),p); H=h+.004*np.sin(np.pi*p)+(.0028*(np.abs(np.sin(a*9))<.16) if ribs else 0); G=W.P(T,a+0*p,H); s.plate(G,mat,th,trim=trim,tr=.0032,W=sp or spinew(s),ref=W.D(T,a+0*p),tint=tint); return W
def kensai():
    s=East('kensai','sports_female_02'); J=s.J; b=s.f.bi; U=np.array([0,0,1.]); Q=rad; nk=J['Neck']; HW={'Head':1}; s.noopacity=True; sw=spinew(s)
    p=s.paint('head'); x,y,z=[p.pos[...,i] for i in range(3)]; E=uvpoint(s.f,.569,.7125)[0]; M=uvpoint(s.f,.5,.592)[0]; ax=np.abs(x); f=(y<E[1]+.05)
    # the scanned fringe is painted back to skin, then make-up: lined eyes, red lips, forehead mark
    fore=sm(E[2]+.017,E[2]+.022,z)*sm(E[2]+.096-1.15*np.maximum(ax-.030,0),E[2]+.084-1.15*np.maximum(ax-.030,0),z)*(ax<.084)*(y<E[1]+.060); ref=np.median(p.img[p.ok&(np.abs(x-.045)<.012)&(np.abs(z-E[2]+.028)<.008)&(y<E[1]+.03)],0); p.blend(fore,ref*(1+.03*noise(p.pos,.004,3))[...,None]*(1-.12*sm(.02,.080,ax))[...,None])
    d=((ax-E[0])/.0195)**2+((z-E[2]-.0005)/.0085)**2; eye=np.zeros(d.shape,bool); eye[:p.h//6,:p.w//3]=True; ln=np.exp(-((d-1.)/.42)**2)*(.35+.65*(z>E[2]))*f*(~eye); wing=np.exp(-(((z-E[2]-.004-.50*(ax-E[0]-.016))/.0019)**2))*sm(E[0]+.012,E[0]+.018,ax)*sm(E[0]+.034,E[0]+.022,ax)*f*(~eye); p.mul(np.exp(-(((ax-E[0]-.006)/.022)**2+((z-E[2]-.010)/.010)**2))*f*(~eye)*.55,(.72,.38,.34)); p.blend(np.clip(ln*.9+wing*.95,0,1),(.05,.035,.04)); lip=np.exp(-(((x)/.021)**4+((z-M[2])/.0075)**4))*(y<M[1]+.03); p.mul(lip*.85,(.78,.30,.30)); brows(p,s,(.07,.05,.05),.0235,.12,.0030,.95,2,.011,.052)
    mk=0
    for x0,z0,z1,w in ((0,.040,.062,.0032),(.0085,.044,.055,.0020),(-.0085,.044,.055,.0020)): u=np.clip((z-E[2]-z0)/(z1-z0),0,1); mk=np.maximum(mk,((np.abs(x-x0*(1+.8*u))<w*np.sin(np.pi*np.clip(u*.9+.08,0,1)))&(z>E[2]+z0)&(z<E[2]+z1)&f)*1.)
    p.blend(p.blur(mk,.8),(.70,.08,.08)); p.save(); scowl(s,.35,.20,.0)
    s.headkeep=~(((s.f.P[:,1]>.128)&(s.f.P[:,2]<1.548))|((s.f.P[:,1]>nk[1]+.05)&(s.f.P[:,2]<nk[2]+.045))); s.keepmask|=(s.f.P[:,2]>1.22)&(s.f.grp(['Arm','Hand'])<.5)&(np.abs(s.f.P[:,0])<.10)&(s.f.P[:,1]<nk[1]+.02)
    # under robe
    trousers(s,'cloth2',[.06,.2,.5,.9,1.3,1.80,1.95],[.004,.006,.008,.009,.010,.010,.004],amp=.004,seed=2); shellpart(s,'cloth2',lambda V:(V[:,2]>.72)&(V[:,2]<1.02)&(s.armw(s.WP)<.4),.008,8,700); boots(s,'leather','leather',top=.20,off=.005)
    zs=[1.0,1.15,1.28,1.36]; coat_top(s,'cloth2',[.0,.0,.016,.046],zs,.96,(.5,.5),.006,7,1800,0.,neck=.058)
    for sd in (1,-1): sleeve(s,'cloth2',sd,[.2,.6,1.0,1.90],[.010,.018,.020,.005],(0,0),.007,5+sd,nt=20,na=26,lining=False)
    lapel(s,'cloth2',1,[-.030,.004,.026,.058],zs,.034,neck=.062,lift=.012,off=.003); lapel(s,'cloth2',-1,[-.030,.004,.026,.058],zs,.034,neck=.062,lift=.012,off=.006)
    # jade outer robe
    coat_top(s,'cloth',[.010,.034,.062,.076],zs,.95,(.60,.60),.013,8,3000,.002,seed=6,neck=.074,tint=np.array(JADE))
    for sd in (1,-1): lapel(s,'sash',sd,[.024,.050,.080,.098],zs,.034,neck=.078,lift=.004,off=.003)
    sleeve(s,'cloth',-1,[.25,.6,1.0,1.70],[.012,.028,.052,.085],(.0,.21),.012,3,trim='sash',trimw=2,nt=24,na=40,tint=lambda P:ombre(.95,1.30)(P)); sleeve(s,'cloth',1,[.25,.6,1.02],[.012,.020,.028],(.0,.03),.009,5,trim='sash',trimw=2,nt=12,tint=np.array(JADE))
    gown(s,'cloth2',1.03,.13,.088,['skirtF','skirtL','skirtB','skirtR'],5,seed=3,thigh=.72,trim='sash',trimw=1,tint=dust((1,1,1),.86,.1,.9))
    panel(s,'cloth',-25,25,1.05,.27,.155,off=.018,amp=.006,nf=5,seed=2,names=['flapF'],nb=5,thigh=.80,tint=ombre(),trim='sash',trimw=.020,point=.07,nv=24)
    for sd,n in ((1,'L'),(-1,'R')): panel(s,'cloth',sd*106-72 if sd>0 else -178,178 if sd>0 else -106+72,1.05,.20,.195,off=.022,amp=.016,nf=7,seed=5+sd,names=['tail'+n],nb=5,thigh=.86,tint=ombre(),trim='sash',trimw=.022,step=4.4,curve=-.05)
    s.cinch(1.03,1.12,.012,.09)
    # armoured waist
    W=corset(s,'silver','gilt',1.030,1.165,.05,.045,.007); 
    for z in (1.055,1.135): s.ring(W,z,.012,'gilt',.017,n=44,W=sw)
    cP=W.P(1.098,0.,.018); cN=W.N(1.098,0.); s.lathe([(.0001,.010),(.010,.0085),(.017,.004),(.019,0)],cP,cN,'jade',16,W=sw); s.lathe([(.019,.0),(.023,.005),(.027,.004),(.030,-.002)],cP,cN,'gilt',20,W=sw)
    for sd in (1,-1):
        for k in range(3): x=np.linspace(0,1,8); s.blade(cP+np.outer(x*(.055-.010*k),[sd*np.cos(.55*(k-1)),.10,np.sin(.55*(k-1))])+cN*.002+np.outer(np.sin(x*3)*.004,cN),.0075*np.sin(np.pi*np.clip(x*.9+.08,0,1)),'gilt',cN,.35,W=sw)
    # sash with a jade ring
    k0=W.P(1.02,Q(24),.014); an=np.linspace(0,2*np.pi,19); s.tube(k0+[0,-.004,-.035]+np.stack([.019*np.cos(an),0*an,.019*np.sin(an)],1),.0055,'jade',7,W={'Pelvis':1},loop=True); s.tube(np.array([k0+[0,0,.02],k0+[0,-.004,-.016]]),.0028,'sash',5,W={'Pelvis':1})
    ribbon_tail(s,'sashA','Pelvis',[k0+[0,-.006,-.052],k0+[.006,-.055,-.20],k0+[.012,-.095,-.42],k0+[.016,-.120,-.66]],[.012,.040,.052,.055],'sash',seed=2,nb=4,rag=0,nv=18,nu=5,point=-.0)
    # silver and jade shoulder, forearm
    out,fr=pauldron(s,1,'silver','gilt',4,.98,drop=.17,tr=.0028,flare=.020,point=.030,crease=.004,over=1.40,base=.080); A,d,u,v=fr; W3={'L_Clavicle':.6,'L_UpperArm':.4}; g=out[-1]; N=gridN(g); N=N*np.sign((N*(u+0*g)).sum()); s.lathe([(.0001,.012),(.011,.010),(.018,.004),(.019,0)],g[2,6]+N[2,6]*.003,N[2,6],'jade',16,W=W3); s.lathe([(.018,0),(.022,.006),(.027,.004),(.029,-.003)],g[2,6]+N[2,6]*.003,N[2,6],'gilt',18,W=W3)
    W=s.limb('arm',1,.95,2.0,24,36,bridge=8)
    for t0,t1,m in ((1.12,1.46,'silver'),(1.40,1.68,'silver'),(1.62,1.94,'silver')): lame(s,W,t0,t1,Q(-88),Q(100),m,.006,.013,5,17,'gilt',point=.05,crease=.004,Wt={'L_Forearm':1},tr=.0026)
    s.lathe([(.0001,.009),(.009,.007),(.014,0)],W.P(1.30,Q(5),.014),W.N(1.30,Q(5)),'jade',14,W={'L_Forearm':1}); s.studs(W.P(np.array([1.56,1.82]),Q(5)*np.ones(2),.014),W.N(np.array([1.56,1.82]),Q(5)*np.ones(2)),.008,'jade',W={'L_Forearm':1},h=.6,n=9)
    W=s.limb('arm',-1,1.3,2.0,16,30); bandage(s,W,'sash',1.55,1.96,5,nu=22,seed=4,per=4,h=.002,step=.003)
    # hair: one very high, very long tail in a silver crown
    hair_mat(s,(.045,.040,.042),.38); H=Scalp(s); tie=np.array([0,.108,1.708]); line=[(-160,-34),(-118,-10),(-92,8),(-72,22),(-50,38),(-26,50),(-8,51),(8,51),(26,50),(50,38),(72,22),(92,8),(118,-10),(160,-34),(180,-38)]
    s.f.P[s.uhead]=np.where(((s.f.P[s.uhead,2]>E[2]+.045)|(s.f.P[s.uhead,1]>E[1]+.075))[:,None]*(s.f.UV[s.uhead][:,1]>.17)[:,None],s.HC+(s.f.P[s.uhead]-s.HC)*.985,s.f.P[s.uhead])
    H.comb(line,tie,84,.036,(.0005,.010),1,bulge=.004,v=(1.,.25),m=11); H.comb([(a_,e+6) for a_,e in line],tie,46,.038,(.003,.012),2,bulge=.007,v=(1.,.3),m=11)
    ax_=nm(np.array([0,.50,.86])); s.lathe([(.020,-.012),(.027,-.008),(.024,.004),(.021,.016),(.024,.030),(.030,.036),(.026,.040),(.018,.040)],tie,ax_,'silver',20,W=HW)
    for i in range(7): an=(i-3)*.42; e=nm(np.array([np.sin(an),-np.cos(an)*.85,0])); x=np.linspace(0,1,8); l=.060-.008*abs(i-3); s.blade(tie+e*.024+ax_*.010+np.outer(x*l,ax_)+np.outer(.016*x**2,e),.0085*np.sin(np.pi*np.clip(x*.86+.13,0,1)),'gilt',e,.25,W=HW)
    for sd in (1,-1): x=np.linspace(-.115,.115,9); s.tube(tie+ax_*(.012+.012*sd)+np.outer(x,nm(np.array([1.,.10*sd,.32*sd]))),np.array([.0016,.0022,.0026,.0028,.0028,.0028,.0034,.0058,.0022]),'gilt',7,W=HW)
    top=tie+ax_*.036; pth=[top,top+[0,.045,.045],top+[0,.115,.010],top+[.006,.150,-.14],top+[.014,.160,-.36],top+[.022,.150,-.62],top+[.026,.130,-.86]]; s.chain('ponyT','Head',spline(pth,7)); s.tail('ponyT',pth,[.012,.030,.040,.044,.042,.032,.010],64,.050,2,.026)
    for sd,n in ((1,'L'),(-1,'R')): ribbon_tail(s,'ribbon'+n,'Head',[tie+[sd*.016,.020,.014],tie+[sd*.055,.070,.020],tie+[sd*.095,.125,-.13],tie+[sd*.120,.150,-.40],tie+[sd*.135,.150,-.72]],[.018,.026,.030,.032,.030],'sash',seed=4+sd,nb=5,rag=0,nv=26,nu=4,twist=.7,fork=.0,point=.03,use='ribbonL' if sd<0 else None)
    for sd,l in ((1,0.),(-1,.03)): pth=[[sd*.052,-.012,1.632],[sd*.078,-.012,1.590],[sd*.082,.000,1.520],[sd*.072,-.004,1.43-l]]; s.tail('ponyT',pth,[.003,.006,.009,.004],3,.020,11+sd,.008,root=9999,pick=(3,))
    s.finish()
# ---- monk: storm caller ----------------------------------------------------------------------------------
def curl(n=40,turns=1.4,r=1.,flip=1): t=np.linspace(0,1,n); a=turns*2*np.pi*t; q=r*(1-t)**.9; return np.stack([q*np.cos(a)*flip,q*np.sin(a)],1)
def ink(s,W,t0,a0,pts,w,scale,mat='glow',Wt='skin',h=.0012,axis=None):
    """Tattoo stroke: pts in metres (across, along) around a point of a wrap."""
    pts=np.asarray(pts,float)*scale; r=float(W.rad(np.array([t0]),np.array([a0]))[0]); L=axis; t=t0+pts[:,1]/L; a=a0+pts[:,0]/r; ok=(t>W.ts[0])&(t<W.ts[-1]); 
    if ok.sum()<3: return
    P,N=s.on(W,t[ok],a[ok],h); m=len(P); s.band(P,N,w*np.sin(np.linspace(.12,np.pi-.12,m))**.6,mat,.0004,W=Wt,cols=2,smooth=1)
def monk():
    s=East('monk','sports_male_01'); J=s.J; b=s.f.bi; U=np.array([0,0,1.]); Q=rad; nk=J['Neck']; HW={'Head':1}; fg=s.f
    # shaved head: skin painted over the scanned hair with a stubble shadow, dark brows and beard
    p=s.paint('head'); x,y,z=[p.pos[...,i] for i in range(3)]; E=uvpoint(fg,.569,.7125)[0]; ax=np.abs(x); lum=p.img.mean(-1); skin=np.median(p.img[p.ok&(ax<.03)&(np.abs(z-1.742)<.008)&(y<-.06)],0); sd2=p.blur(p.img*p.ok[...,None],6)/np.maximum(p.blur(p.ok*1.,6),1e-3)[...,None]
    d1=(p.pos-s.J['Head']-[0,-.02,.087]); el=np.degrees(np.arctan2(d1[...,2],np.hypot(d1[...,0],d1[...,1]))); az=np.degrees(np.arctan2(ax,-d1[...,1])); hl=np.interp(az,[0,30,50,62,75,95,115,140,180],[40,38,30,14,0,2,-22,-44,-48]); hair=sm(-5,4,el-hl); st=(1-.17*np.clip(.35+.9*p.blur(np.random.RandomState(1).rand(p.h,p.w),.9),0,1)*sm(0,10,el-hl))[...,None]; p.blend(hair,skin*st*[.95,.955,.97]*(1+.05*noise(p.pos,.03,8))[...,None])
    bd=sm(1.640,1.612,z+.35*np.maximum(.045-ax,0)*0)*sm(1.548,1.566,z)*sm(.0,-.03,y)+np.exp(-((z-1.6265)/.0055)**2)*(ax<.036)*(y<-.09); lip=np.exp(-((z-1.609)/.0085)**2)*(ax<.026)*(y<-.10); p.mul(np.clip(bd-lip*1.4,0,1)*(.80+.2*noise(p.pos,.003,5,14)),(.30,.26,.25)); brows(p,s,(.06,.045,.04),.0225,.17,.0050,1.,3,.010,.056); p.mul(np.exp(-(((ax-.034)/.024)**2+((z-1.676)/.012)**2))*(y<-.06)*.4,(.66,.56,.56)); eb=np.zeros(p.ok.shape); eb[:p.h//5,:p.w//2]=1; eb=eb*(z>1.62); p.mul(1-eb,(.86,.755,.665)); p.save(); scowl(s,1.3,.75,.8)
    h=s.uhead; V=fg.P[h]; C0=J['Head']+[0,-.02,.087]; d=V-C0; e_=np.degrees(np.arctan2(d[:,2],np.hypot(d[:,0],d[:,1]))); az=np.degrees(np.arctan2(np.abs(d[:,0]),-d[:,1])); k=sm(-3,14,e_-np.interp(az,[0,30,50,62,75,95,115,140,180],[40,38,30,14,6,8,-6,-20,-24]))*(fg.UV[h][:,1]>.17); L=np.linalg.norm(d,axis=1); fg.P[h]=C0+d*(1-.006*k/np.maximum(L,.01))[:,None]
    s.proxy_dirty=True
    s.keepmask=(fg.grp(['Hand','Finger','Forearm','UpperArm','Clavicle','Foot','Toe'])>.3)|(fg.P[:,2]>1.02)|(fg.P[:,2]<.30); bp=s.paint('body'); bp.mul(np.ones(bp.ok.shape)*1.,(.86,.755,.665)); bp.save(86); p2=s
    # trousers and wrapped, armoured shins; bare feet in sandals
    trousers(s,'cloth3',[.06,.2,.5,.9,1.15,1.34],[.004,.008,.012,.016,.022,.004],amp=.006,seed=6); shellpart(s,'cloth3',lambda V:(V[:,2]>.72)&(V[:,2]<1.03)&(s.armw(s.WP)<.4),.012,8,800)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=s.limb('leg',sd,1.15,1.99,24,36); bandage(s,W,'cloth2',1.28,1.93,7,nu=26,seed=sd+3,per=4); W=s.limb('leg',sd,1.10,1.99,22,36,bridge=6)
        nv,nu=9,13; pp=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); T=lerp(1.88-.05*q**2,1.12+.10*q**2,pp); A=Q(smp(pp,[0,.5,1],[46,60,58]))*q; s.plate(W.P(T,A,.009+.008*np.exp(-(q/.14)**2)+.010*pp**3),'bronze',.005,trim='gilt',tr=.0030,W={S_+'_Calf':1},ref=W.D(T,A))
        for t in (1.36,1.74): s.ring(W,t,.018,'leather',.0055,W={S_+'_Calf':1})
        Fm=(s.VP[:,2]<.05)&(s.VP[:,0]*sd>0); F2=s.VP[Fm][:,:2]; c=F2.mean(0); an=np.arange(30)/30*2*np.pi; D=np.c_[np.cos(an),np.sin(an)]; rr=((F2-c)@D.T).max(0); rr=np.array([min((rr[k]/max(D[k]@D[i],.2) for k in range(30) if D[k]@D[i]>.2)) for i in range(30)])+.005; pt=c+D*rr[:,None]; rows=[np.c_[c+(pt-c)*k_,np.full(30,z_)] for z_,k_ in ((-.003,.6),(-.003,.98),(.004,1.),(.010,.98),(.010,.6))]; s.sheet(np.array(rows),'leather',True,smooth=1)
        for y0,z0 in ((-.075,.0),(-.035,.0)): 
            P=[]; ft=s.ptree; xs=np.linspace(-.052,.052,9)+J['L_Toe0'][0]*sd*.98+(0 if y0<-.05 else -.004*sd)
            for x0 in xs: h_=ft.ray_cast(Vector((x0,y0,.16)),Vector((0,0,-1)),.2); P.append(np.array(h_[0])+[0,0,.004] if h_[0] is not None else [x0,y0,.008])
            s.band(np.array(P),np.array([[0,-.3,1.]]*9),.022,'leather',.003,W={S_+'_Toe0':.5,S_+'_Foot':.5} if y0<-.05 else {S_+'_Foot':1},cols=2)
        P,N=s.on(s.limb('leg',sd,1.8,1.99,6,30),np.full(24,1.97),np.linspace(0,2*np.pi,24),.002); s.band(P,N,.018,'leather',.003,loop=True,cols=2)
    # half robe over the left shoulder
    W=s.torso(.98,1.50,30,72,3)
    def edge(z): return np.interp(z,[1.0,1.15,1.30,1.42,1.50],[-.150,-.095,-.010,.055,.085])   # right border in front
    def sel(V):
        t,_=s.arm_t(V); aw=s.armw(s.WP); fr=V[:,1]<nk[1]; bk=np.interp(V[:,2],[1.0,1.15,1.30,1.42,1.50],[-.17,-.13,-.05,.035,.085]); hole=(V[:,2]>nk[2]-.035+(V[:,1]-nk[1])*.25)&(np.hypot(V[:,0],(V[:,1]-nk[1])*.85)<.075); return (V[:,2]>.97)&(V[:,2]<nk[2]+.02)&~hole&np.where(fr,V[:,0]>edge(V[:,2]),V[:,0]>bk)&((aw<.45)|((t<.50)&(V[:,0]>0)))
    shellpart(s,'cloth',sel,.012,9,3000,wr=.0025,seed=3); sleeve(s,'cloth',1,[.25,.6,1.0,1.28],[.010,.022,.036,.050],(.0,.075),.009,5,trim='sash',trimw=2,nt=18,na=34)
    # rolled border running from the hip over the shoulder and down the back
    ot=s.outer(True); zz=np.linspace(1.03,1.475,18); fr=[]
    for z_ in zz: h_=ot.ray_cast(Vector((edge(z_)+.020,-.5,z_)),Vector((0,1,0)),1); fr.append(np.array(h_[0]))
    bk=[]
    for z_ in zz[::-1]: h_=ot.ray_cast(Vector((np.interp(z_,[1.0,1.15,1.30,1.42,1.50],[-.17,-.13,-.05,.035,.085])+.020,.5,z_)),Vector((0,-1,0)),1); bk.append(np.array(h_[0]))
    path=np.array(fr+[(fr[-1]+bk[0])/2+[0,0,.022]]+bk); T_,B_,N_=frames(path); hh=[ot.find_nearest(Vector(q_)) for q_ in path]; Nn=np.array([np.array(h_[1])*np.sign(np.array(h_[1])@(q_-[0,.01,q_[2]-.03])) for h_,q_ in zip(hh,path)]); path=spline(path,44); Nn=nm(np.stack([np.interp(np.linspace(0,1,44),np.linspace(0,1,len(Nn)),Nn[:,i]) for i in range(3)],1))
    for k_,(of,wd) in enumerate(((-.016,.050),(.022,.048))): Bt=np.cross(nm(np.gradient(path,axis=0)),Nn); s.band(path+Bt*of+Nn*(.003+.004*k_),Nn,wd,'sash' if k_==0 else 'cloth',.010,cols=5,smooth=5)
    # layered skirts
    panel(s,'cloth',-58,62,1.045,.42,.11,off=.010,amp=.017,nf=8,seed=4,rag=.10,names=['hemF1','hemF2'],nb=4,thigh=.86,step=4.,tint=dust((1,.95,.88),.70,.42,1.0,3)); panel(s,'cloth',54,306,1.045,.36,.115,off=.004,amp=.017,nf=8,seed=7,rag=.12,names=['hemL','hemB1','hemB2','hemR'],nb=4,thigh=.65,step=4.6,tint=dust((1,.95,.88),.70,.36,1.0,4))
    s.cinch(1.0,1.075,.014)
    s.belt(.985,1.095,.004,fold=.007,mat='sash',rows=11,n=64,seed=3); a,r_,c0=s.belt(1.005,1.032,.014,fold=.0,mat='leather',rows=4,n=64); s.belt(1.052,1.068,.013,mat='bronze',rows=4,n=64)
    W=s.torso(.90,1.12,12,72,2); cP=W.P(1.035,0.,.010); cN=W.N(1.035,0.); s.lathe([(.0001,.010),(.016,.012),(.020,.006),(.034,.006),(.040,.010),(.045,.004),(.046,-.004)],cP,cN,'bronze',24,W={'Pelvis':.6,'Spine':.4}); an=np.linspace(0,2*np.pi,25)
    k0=W.P(1.02,Q(-32),.012); s.tube(np.array([k0+[-.026,.004,.012],k0+[0,-.016,0],k0+[.026,0,-.012]]),[.016,.026,.016],'sash',8,W={'Pelvis':.7,'Spine':.3})
    for sd,l in ((1,.60),(-1,.48)): ribbon_tail(s,'sashA','Pelvis',[k0+[sd*.008,-.014,-.012],k0+[sd*.018-.01,-.065,-.16],k0+[sd*.030-.02,-.095,-.34],k0+[sd*.036-.03,-.105,-l]],[.055,.085,.100,.095],'sash',seed=6+sd,nb=4,rag=.08,nv=18,nu=7,use='sashA' if sd<0 else None)
    # storm script on the bare arm, shoulder, chest and skull
    AL=np.linalg.norm(J['L_Forearm']-J['L_UpperArm']); FL=np.linalg.norm(J['L_Hand']-J['L_Forearm']); arm=s.limb('arm',-1,-.05,2.0,60,64,.12,0,tree=s.ptree); rs=np.random.RandomState(4)
    for i in range(11): # clouds winding down the arm
        t0=.02+.150*i; a0=Q(-20+ (55 if i%2 else -40)+12*rs.randn()); L_=AL if t0<1 else FL; 
        if t0>1.42: break
        for fl,sc,of in ((1,.030,0),(-1,.022,Q(70))): ink(s,arm,t0,a0+of*(1 if i%2 else -1),curl(30,1.35,1.,fl*(1 if i%2 else -1)),.0062,sc,axis=L_)
        zz_=np.linspace(0,1,24); ink(s,arm,t0+.05,a0-Q(75),np.stack([-.9+1.8*zz_,.35*np.sin(zz_*6)+.35*zz_],1),.0050,.036,axis=L_)
    for a0 in (Q(150),Q(-120)): # script column on the inner side
        for i in range(9):
            t0=.18+.13*i; L_=AL if t0<1 else FL
            if t0>1.36: break
            for _ in range(3): q0=rs.rand(2)*1.2-.6; an=rs.choice([0,1.57,.8]); ln_=.5+.6*rs.rand(); u_=np.linspace(-.5,.5,6)[:,None]*ln_*np.array([np.cos(an),np.sin(an)])+q0; ink(s,arm,t0,a0,u_,.0040,.015,axis=L_)
    TW=s.torso(1.10,1.49,50,96,0,tree=s.ptree); 
    for t0,a0,sc,fl,tu in ((1.395,Q(-58),.054,1,1.7),(1.325,Q(-34),.036,-1,1.5),(1.42,Q(-150),.050,-1,1.6),(1.33,Q(-168),.034,1,1.4),(1.27,Q(-48),.024,1,1.3),(1.25,Q(-140),.026,1,1.3)): ink(s,TW,t0,a0,curl(34,tu,1.,fl),.0070,sc,axis=1.)
    for t0,a0,sl in ((1.365,Q(-62),.5),(1.30,Q(-52),.3),(1.36,Q(-135),-.4),(1.22,Q(-60),.2)): zz_=np.linspace(-1,1,20); ink(s,TW,t0,a0,np.stack([zz_,.3*np.sin(zz_*4)+sl*zz_],1),.0055,.040,axis=1.)
    K=s.ball(60,120,0,tree=s.ptree); 
    def skull(pts,w): P,N=K.P(Q(pts[:,1]),Q(pts[:,0]),.0010),K.N(Q(pts[:,1]),Q(pts[:,0])); s.band(P,N,w*np.sin(np.linspace(.15,np.pi-.15,len(P)))**.6,'glow',.0004,W=HW,cols=2)
    # forehead band knotted behind the head
    K=s.ball(48,96,8,tree=s.ptree); a_=np.linspace(0,2*np.pi,60); P,N=K.P(Q(31+4*np.cos(a_)-9*(1-np.cos(a_))*.5),a_,.002),K.N(Q(31+4*np.cos(a_)-9*(1-np.cos(a_))*.5),a_); s.band(P,N,.030,'sash',.0035,W=HW,loop=True,cols=4); P,N=K.P(Q(34)*np.ones(9),Q(np.linspace(-26,26,9)),.0055),K.N(Q(34)*np.ones(9),Q(np.linspace(-26,26,9))); s.band(P,N,.036*np.array([.5,.8,.95,1,1.05,1,.95,.8,.5]),'bronze',.003,W=HW,cols=4); s.lathe([(.0001,.007),(.007,.006),(.011,.002),(.012,0)],P[4]+N[4]*.002,N[4],'glow',14,W=HW); s.lathe([(.011,.0),(.014,.005),(.017,.003),(.018,-.002)],P[4]+N[4]*.002,N[4],'gilt',16,W=HW)
    kn=K.P(Q(24),np.pi,.010); s.tube(np.array([kn+[-.016,0,.004],kn+[0,.008,0],kn+[.016,0,-.004]]),[.008,.013,.008],'sash',7,W=HW)
    for sd,l in ((1,.34),(-1,.27)): ribbon_tail(s,'bandT','Head',[kn+[sd*.004,.006,0],kn+[sd*.018,.045,-.05],kn+[sd*.030,.070,-.17],kn+[sd*.040,.080,-l]],[.016,.026,.030,.028],'sash',seed=5+sd,nb=4,rag=.02,nv=16,nu=4,use='bandT' if sd<0 else None)
    # great prayer beads across the body
    W=s.torso(.98,1.52,34,72,8); n=19; q=(np.arange(n)+.5)/n*2*np.pi; k_=.5+.5*np.cos(q); zb=lerp(1.130,1.455,k_**.75); ab=np.where(q<np.pi,lerp(Q(38),Q(-78),sm(0,1,q/np.pi)),lerp(Q(-78),Q(-322),sm(0,1,(q-np.pi)/np.pi))); 
    x_=np.linspace(0,2*np.pi,400); kk=.5+.5*np.cos(x_); zz=lerp(1.120,1.462,kk**.75); aa=np.where(x_<np.pi,lerp(Q(34),Q(-80),sm(0,1,x_/np.pi)),lerp(Q(-80),Q(-326),sm(0,1,(x_-np.pi)/np.pi))); rb=.029; Pb=W.P(zz,aa,rb*.92); ot=s.outer()
    for it_ in range(3):
        for i_ in range(400): h_=ot.find_nearest(Vector(Pb[i_])); q_=np.array(h_[0]); n_=np.array(h_[1]); g_=(Pb[i_]-q_)@n_; Pb[i_]=Pb[i_]+n_*max(0,rb*.92-g_)*.8
        Pb=(np.roll(Pb,6,0)+2*Pb+np.roll(Pb,-6,0))/4
    zz=zz; L_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Pb,axis=0),axis=1))]; n=int(L_[-1]/(rb*2.02)); s_=(np.arange(n)+.5)/n*L_[-1]; Pq=np.stack([np.interp(s_,L_,Pb[:,i]) for i in range(3)],1); ww=weights(fg,Pq,np.zeros((0,2),int),0); ww=np.array([.25*np.roll(ww,1,0)[i]+.5*ww[i]+.25*np.roll(ww,-1,0)[i] for i in range(n)]); s.beads_on(Pq,np.array([rb if i%6 else rb*1.0 for i in range(n)]),'bead',W=ww,n=12)
    # bronze bracers, wrapped hands
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=s.limb('arm',sd,1.2,2.0,20,36,bridge=4); bandage(s,W,'cloth2',1.36,1.99,7,nu=26,seed=sd+5,per=4,h=.002,step=.003); W=s.limb('arm',sd,1.2,2.0,20,36,bridge=6); nv,nu=7,33; pp=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); T=lerp(1.86,1.44-.06*np.exp(-(q/.3)**2),pp); A=q*np.pi*.985; s.plate(W.P(T,A,.004+.006*pp),'bronze',.004,trim='gilt',tr=.0028,W={S_+'_Forearm':1},ref=W.D(T,A))
        m=fg.grp([S_+'_Hand'])>.35; ids=np.where(m)[0]; Hn=J['L_Hand']*[sd,1,1]; Mk=J.get('L_Finger2',Hn+[.07,0,-.07])*[sd,1,1] if 'L_Finger2' in J else Hn+np.array([sd*.06,-.02,-.06]); dv=Mk-Hn; ts_=np.linspace(-.05,.92,6); c=Hn+np.outer(ts_,dv); T_,B_,N_=frames(c); Rr=s.table(ts_,c,N_,B_,30,.09,.02,s.ptree,1); bandage(s,Rr,'cloth2',0.,.90,4,nu=22,seed=sd+9,per=4,h=.0015,step=.0025)
    # beard
    hair_mat(s,(.050,.043,.040),.6); s.chain('hairBeard','Head',[[0,-.128,1.572],[0,-.140,1.535],[0,-.142,1.490]]); s.tail('hairBeard',[[0,-.112,1.592],[0,-.132,1.566],[0,-.143,1.530],[0,-.140,1.478]],[.018,.022,.017,.003],26,.026,3,.005,root=.9,flat=.7)
    s.finish()
