# Human element warriors: poseidon=Triton, surtr=Kagu, raijin=Raiden, fujin=Sylph, gaia=Atlas (class ids kept)
import looks_gods as LG
from looks_gods import *
LINE=([0,30,50,62,75,95,115,140,180],[46,44,36,20,4,2,-22,-44,-48])
def human(cls,body,head=None,build=None,widen=0.,scale=1.03,zcut=1.465):
    def prep(fg):
        if head:
            F0=fg.F['head']; F0=F0[fg.P[F0].mean(1)[:,2]<zcut+.025]; F0=F0[(fg.P[F0][:,:,2].min(1)>fg.J['Spine1'][2])]; WP.graft_head(fg,head,scale,(0,.004,.006),zcut=zcut); rawbin(fg)
            if len(F0): # the old head's throat and collarbones stay, coloured from the skin next to them
                b=np.unique(fg.F['body']); b=b[(fg.P[b][:,2]>fg.J['Spine2'][2])&(np.abs(fg.P[b][:,0])<.16)]; kd=KDTree(len(b)); [kd.insert(fg.P[i],int(i)) for i in b]; kd.balance(); u=np.unique(F0); fg.UV[u]=np.array([fg.UV[kd.find(fg.P[i])[1]] for i in u]); fg.F['body']=np.concatenate([fg.F['body'],F0]); WP.rekd(fg); print('DBG throat',len(F0))
        fg.F.pop('opacity',None)
        if build: build(fg)
        if widen: J=fg.J; P=fg.P; w=np.clip(1-fg.grp(['Arm','Hand','Finger','UpperArm','Forearm','Head']),0,1)*sm(1.0,1.25,P[:,2])*sm(1.54,1.47,P[:,2]); fg.P=P+(P-[0,J['Spine2'][1],0])*[widen,widen*1.2,0]*w[:,None]; WP.rekd(fg)
    return god(cls,body,prep)
def tone(s,part,T,contrast=1.4):
    """Brings the scanned skin to one target colour, so head and body match."""
    p=s.paint(part,1024 if part=='body' else None); x,y,z=[p.pos[...,i] for i in range(3)]; ax=np.abs(x); E=uvpoint(s.f,.569,.7125)[0]; print('DBG eye',E,'head',s.J['Head'])
    m=p.ok&((ax<.055)&(ax>.012)&(y<E[1]+.03)&(z>E[2]-.040)&(z<E[2]-.014) if part=='head' else (z>1.25)&(z<1.42)&(ax>.22)&(ax<.5)); med=np.median(p.img[m],0); eye=np.zeros(p.ok.shape,bool)
    if part=='head': eye[:p.h//6,:p.w//3]=True
    b=p.blur(p.img*p.ok[...,None],14)/np.maximum(p.blur(p.ok*1.,14),1e-3)[...,None]; img=np.clip(b+(p.img-b)*contrast,0,1)*(np.asarray(T)/med); p.img=np.where((p.ok&~eye)[...,None],np.clip(img,0,1),p.img); p.eye=eye; p.T=np.asarray(T); return p
ZE=1.6905
class Scalp(Scalp):
    def __init__(s,T): F=T.f.F['head']; s.T=T; s.K=T.ball(34,72,2,tree=BVHTree.FromPolygons([tuple(q) for q in T.f.P],[tuple(map(int,f)) for f in F])); s.C=T.HC
def scalp(p,s,col,line=LINE,fade=0.,rec=True):
    """Dyes the scalp; dark strands of the old hair outside the new hairline go too."""
    x,y,z=[p.pos[...,i] for i in range(3)]; ax=np.abs(x); E=uvpoint(s.f,.569,.7125)[0]; z=z+(ZE-E[2]); y=y-(E[1]+.099); el=np.degrees(np.arctan2(z-1.674,np.hypot(x,y+.028))); az=np.degrees(np.arctan2(ax,-(y+.028))); sc=sm(-4,6,el-np.interp(az,*line))*(~p.eye); lum=p.img.mean(-1); lb=p.blur(lum*p.ok,9)/np.maximum(p.blur(p.ok*1.,9),1e-3); det=np.clip(lum/np.maximum(lb,.02),.45,1.7)
    if rec: k=lum/p.T.mean(); h=sm(.62,.42,k)*(~p.eye)*np.maximum(sm(ZE+.040,ZE+.050,z),sm(.062,.070,ax)*sm(1.62,1.64,z)); p.blend(h,p.T*.96)
    p.blend(sc,np.asarray(col)*det[...,None]); return sc
def eyes(p,s,col=(.05,.03,.03),k=.6,shade=.45):
    x,y,z=[p.pos[...,i] for i in range(3)]; ax=np.abs(x); E=uvpoint(s.f,.569,.7125)[0]; f=(y<E[1]+.05)*(~p.eye); d=((ax-E[0])/.021)**2+((z-E[2]-.001)/.0095)**2; p.blend(np.exp(-((d-1.)/.5)**2)*f*(z>E[2]-.006)*k,col); p.mul(np.exp(-(((ax-.034)/.026)**2+((z-E[2]+.014)/.014)**2))*f*shade,(.66,.52,.48)); return E
def hlock(s,path,r,W,col,tip=None,n=6,m=9,wx=1.5,wy=.7,up=None,tipat=.55,root=.45,ghost=True,seed=0,mat='hair_opacity'):
    """Solid lock of hair with a strand texture and a colour running to the tip."""
    P=spline(np.asarray(path,float),m); x=np.linspace(0,1,m); rr=np.interp(x,np.linspace(0,1,len(r)),r); u=.05+.15*np.abs(np.linspace(-1,1,n+1)); xv=np.r_[0,0,x,1,1]; uv=np.stack(np.broadcast_arrays(u[None],.02+.5*xv[:,None]),-1); g=.78+.36*np.random.RandomState(abs(seed)).rand(); c=np.asarray(col,float); t=np.asarray(tip if tip is not None else col,float); k=sm(tipat,1.,xv)[:,None]; q=(c*(1-k)+t*k)*np.interp(xv,[0,.3,1],[root,1,1])[:,None]*g
    s.tube(P,rr,mat,n,W=W,wx=wx,wy=wy,up=up,uv=uv,tint=np.repeat(np.clip(q,0,1)[:,None],n,1),ghost=ghost,ao=.55); return P
def wisps(s,path,r,W,col,tip=None,k=3,w=.02,seed=0,m=7,tipat=.55):
    rs=np.random.RandomState(abs(seed)); P=spline(np.asarray(path,float),m); T,B,N=frames(P); u=np.linspace(0,1,m); out=[]; c=np.asarray(col,float); t=np.asarray(tip if tip is not None else col,float); kk=sm(tipat,1.,u)[:,None]; q=c*(1-kk)+t*kk
    for i in range(k): a=rs.rand()*6.28; D=B*np.cos(a)+N*np.sin(a); X=P+D*(np.interp(u,[0,.3,1],[.5,1.,1.1])*r)[:,None]; out.append(dict(P=X,N=D,w=[w*.8,w,w*.8,w*.45],col=rs.choice([1,2,3]),flip=rs.randint(2),v0=.05,v1=.98,tint=np.clip(q*(.8+.4*rs.rand()),0,1)[:,None],W=W,cup=.15,root=.55))
    s.cards(out)
def roots(n,line=LINE,top=88,over=3.,seed=0):
    """Evenly spread hair roots above the hairline: (azimuth, elevation)."""
    rs=np.random.RandomState(abs(seed)); o=[]
    for i in range(n*3):
        z=1-(i+.5)/(n*3)*1.75; el=np.degrees(np.arcsin(z)); az=(i*137.508)%360-180
        if el>np.interp(abs(az),*line)+over: o.append((az+rs.randn()*2,min(el,top)))
    return o
def coat_top(s,mat,xs,zs,zlow=.97,arm=(.55,.55),off=.014,smooth=9,tris=3600,wr=.004,seed=3,neck=.080,tint=None):
    nk=s.J['Neck']
    def sel(V):
        t,_=s.arm_t(V); aw=s.armw(s.WP); lim=np.where(V[:,0]>0,arm[0],arm[1]); op=(V[:,1]<nk[1]+.035)&(np.abs(V[:,0])<np.interp(V[:,2],zs,xs)); return (V[:,2]>zlow)&(V[:,2]<nk[2]+.03)&~op&~neckhole(s,V,neck)&((aw<.45)|(t<lim))
    return shellpart(s,mat,sel,off,smooth,tris,wr,seed,tint)
def sampler(s,p,nv):
    """Reads any point of a cloth grid: (v,u) fractions -> point, normal, weights."""
    P=p['P'].reshape(nv,-1,3); nu=P.shape[1]; Wt=p['W'].reshape(nv,nu,-1); N=p['N'].reshape(nv,nu,3)
    def f(v,u):
        v=np.clip(v,0,1)*(nv-1); u=np.clip(u,0,1)*(nu-1); i=np.minimum(v.astype(int),nv-2); j=np.minimum(u.astype(int),nu-2); a=(v-i)[...,None]; b=(u-j)[...,None]; I=lambda A:(A[i,j]*(1-b)+A[i,j+1]*b)*(1-a)+(A[i+1,j]*(1-b)+A[i+1,j+1]*b)*a; return I(P),nm(I(N)),I(Wt)
    return f
def overlay(s,p,nv,v0,v1,mat,h=.003,rows=6,cols=40,both=True,u0=0.,u1=1.,tint=None):
    """Second material over part of a cloth between two border curves v0(u), v1(u)."""
    f=sampler(s,p,nv); u=np.linspace(u0,u1,cols); q=np.linspace(0,1,rows)[:,None]; a=v0(u) if callable(v0) else np.full(cols,v0); b=v1(u) if callable(v1) else np.full(cols,v1); V=a+(b-a)*q; P,N,W=f(V,np.broadcast_to(u,V.shape))
    for g in ((1,-1) if both else (1,)): s.sheet(P+N*h*g,mat,False,N*g,W=W,ghost=True,ao=.7,tint=tint)
def jag(seed,a,b,f=9): 
    rs=np.random.RandomState(abs(seed)); x=np.linspace(0,1,f*3+1); y=rs.rand(len(x)); return lambda u:a+b*np.interp(u,x,y)
def lastgrid(s,k,mat): return [p for p in s.f.parts[k:] if p['mat']==mat][0]
def cracks(s,W,t0,t1,nr,na,w,mat,seed=0,drop=.22,Wt=None,axis=.27,fade=None,h=.0022,arc=(0,2*np.pi)):
    """Net of glowing cracks: edges of a jittered honeycomb laid on the skin."""
    rs=np.random.RandomState(abs(seed)); full=arc[1]-arc[0]>6.2; V={}
    def v(i,j): 
        k=(i,j%na if full else j)
        if k not in V: V[k]=(rs.uniform(-.30,.30),rs.uniform(-.30,.30))
        a,b=V[k]; off=.5*((i//2)%2); ii=(i//2)*1.+(.33 if i%2 else 0); return t0+(t1-t0)*(ii+a*.6+.2)/nr,arc[0]+(arc[1]-arc[0])*(j+off+b)/na
    E=[]
    for r in range(nr):
        for j in range(na):
            o=(r%2); E+=[((2*r,j),(2*r+1,j))]; 
            if r<nr-1: E+=[((2*r+1,j),(2*r+2,j-(0 if o else 1))),((2*r+1,j),(2*r+2,j+(1 if o else 0)))]
    for A,B in E:
        if rs.rand()<drop: continue
        (ta,aa),(tb,ab)=v(*A),v(*B); x=np.linspace(0,1,5); t=lerp(ta,tb,x); a=lerp(aa,ab,x); z=np.array([0,1,-1,1,0])*rs.uniform(.01,.05); a=a+z*1.6; t=t+z*.3; ww=w*rs.uniform(.55,1.25)*(1 if fade is None else fade((ta+tb)/2)); ok=(t>W.ts[0])&(t<W.ts[-1])
        if ww>.0012 and ok.all(): s.mark(W.P(t,a,0.),W.N(t,a),ww,mat,h=h,W=Wt,step=.012,taper=True)
def stream(s,W,t0,t1,a0,turns,h,r,mat,Wt='skin',m=44,seed=0,n=7,end=.0,wx=1.5,wy=.62,k=9.):
    """Water or wind running round a limb."""
    x=np.linspace(0,1,m); rs=np.random.RandomState(abs(seed)); ph=rs.rand(3)*6; t=lerp(t0,t1,x)+.02*np.sin(x*k*2+ph[0]); a=a0+turns*2*np.pi*x+.18*np.sin(x*k+ph[1]); H=h+.008*np.sin(x*k*1.7+ph[2])+end*sm(.85,1,x); P=W.P(t,a,H); s.tube(P,r*np.interp(x,[0,.08,.5,.9,1],[.1,.7,1,.8,.05])*(1+.22*np.sin(x*k*2.6+ph[0])),mat,n,W=Wt,wx=wx,wy=wy,up=W.N(t,a),ghost=True); return P,W.N(t,a)
def drops(s,P,N,k,r,mat,Wt,seed=0,sp=.025):
    rs=np.random.RandomState(abs(seed))
    for i in range(k): j=rs.randint(2,len(P)-2); q=P[j]+N[j]*rs.uniform(.008,sp)+rs.randn(3)*sp*.35; rr=r*rs.uniform(.5,1.2); s.lathe([(.0001,-1.),(.8,-.6),(1.,0),(.7,.7),(.0001,1.15)][::1] and np.array([(.0001,-1.),(.8,-.6),(1.,0),(.7,.7),(.0001,1.15)])*rr,q,nm(rs.randn(3)*.3+UZ),mat,6,W=Wt,ghost=True)
def curlw(s,O,d,up,L,r,mat,W,foam=None,turn=2.6,n=7,m=16):
    """Breaking wave: a tapering tongue that rises along d and curls over towards up."""
    x=np.linspace(0,1,m); d=nm(V3(*d)); u=V3(*up); u=nm(u-d*(u@d)); an=turn*x**2.0; st=np.stack([np.cos(an),np.sin(an)],1)*(L/m)*(1-.55*x)[:,None]; C=np.asarray(O)+np.cumsum(st[:,:1]*d+st[:,1:]*u,0); T,B,N=frames(C,np.cross(d,u)+u*.01); s.tube(C,r*np.interp(x,[0,.35,.75,1],[.75,1,.55,.03]),mat,n,W=W,up=np.cross(d,u),wx=1.,wy=1.7,ghost=True)
    if foam:
        for q in (-.5,.5): s.tube(C[m//3:]+np.cross(d,u)*q*r*1.3,r*.20*np.interp(np.linspace(0,1,m-m//3),[0,.6,1],[.4,1,.3]),foam,5,W=W,ghost=True)
    return C
def billow(s,O,up,fw,side,wd,L,W,seed,nv=16,nu=17):
    """Breaking wave: a hollow sheet of water that rises, curls over and ends in fingers of foam."""
    rs=np.random.RandomState(seed); q=np.linspace(-1,1,nu); x=np.linspace(0,1,nv); G=np.zeros((nv,nu,3)); N=G.copy()
    for j in range(nu):
        l=L*(1-.42*q[j]**2)*(1+.10*np.sin(j*2.1+seed)); an=.25+3.7*x**1.7; st=np.stack([np.cos(an),np.sin(an)],1)*(l/nv)*(1-.45*x)[:,None]; c=np.cumsum(st,0); G[:,j]=np.asarray(O)+side*q[j]*wd*(1-.25*x)[:,None]*(.8+.2*np.sin(np.pi*x))[:,None]+c[:,:1]*up+c[:,1:]*fw; N[:,j]=np.sin(an)[:,None]*up-np.cos(an)[:,None]*fw
    G=G+N*(.006*np.sin(q*9+seed)[None]*x[:,None])[...,None]; s.sheet(G,'water',False,N,W=W,ghost=True,ao=.6); s.sheet(G-N*.005,'wave',False,-N,W=W,ghost=True,ao=.6)
    s.tube(G[-1],.0085*(1+.3*np.sin(np.arange(nu)*2.3)),'foam',6,W=W,ghost=True)
    for j in range(0,nu,2): e=nm(G[-1,j]-G[-3,j]); l=rs.uniform(.022,.050); s.tube(np.array([G[-1,j]-e*.004,G[-1,j]+e*l*.5-UZ*l*.1,G[-1,j]+e*l-UZ*l*.5]),[.0085,.0062,.0008],'foam',6,W=W,ghost=True)
    for i in range(9): j=rs.randint(0,nu); p=G[-1,j]+rs.randn(3)*.022+up*.02; s.lathe(np.array([(.0001,-1.),(.9,-.4),(.9,.4),(.0001,1.)])*rs.uniform(.004,.008),p,UZ,'foam',6,W=W,ghost=True)
def hooddown(s,mat,lining,W='skin',h=.075,back=.115,seed=0,r0=.080):
    """Hood lying open on the shoulders: low in front, a full pouch at the back."""
    nk=s.J['Neck']; nu,nv=60,13; a=np.linspace(-np.pi,np.pi,nu,endpoint=False); q=np.linspace(0,1,nv)[:,None]; b=(.5-.5*np.cos(a))[None]; b=b**1.25; t=s.ptree
    r=np.interp(q,[0,.3,.55,.8,1],[0,.018,.048,.062,.045])*(1+b*(back/.062-1)*np.interp(q,[0,.4,1],[.2,.65,1.])); z=np.interp(q,[0,.3,.5,.75,1],[-.03,.6,.62,.0,-.9])*h*(.42+.75*b)-(1-b)*.050; R=r0+.004+r; n=noise(np.stack([np.sin(a)[None]+0*q,np.cos(a)[None]+0*q,q*2+0*b],-1)*.3,.30,seed); f=fold(a*5+seed+3*q+n*2,1.6)-.5; P=np.stack([np.sin(a)*(R+.008*f*sm(.2,.7,q))*1.10,nk[1]+.004-np.cos(a)*(R+.012*f*sm(.2,.7,q)),nk[2]+.012+z+.006*f],-1)
    low=P[...,2].copy()
    for i in range(nv//2,nv):
        for j in range(nu):
            x=t.ray_cast(Vector((P[i,j,0],P[i,j,1],1.56)),Vector((0,0,-1)),.4)
            if x[0] is not None and np.hypot(P[i,j,0],P[i,j,1]-nk[1])>.085: low[i,j]=max(low[i,j],x[0][2]+.012)
    P[...,2]=low; k=5; s.sheet(P[k-1:],mat,True,P[k-1:]-P[k-1:].mean(1,keepdims=True)+UZ*.05,W=W,smooth=4); s.sheet(P[:k],lining,True,-(P[:k]-P[:k].mean(1,keepdims=True)),W=W,smooth=4,tint=(.75,.75,.75)); s.tube(np.r_[P[k-1],P[k-1][:1]],.0050,lining,5,W=W,loop=True)
def buck(s,P,N,w,mat,W): 
    R=facing(N); a=np.linspace(0,2*np.pi,9); k=np.maximum(np.abs(np.cos(a)),np.abs(np.sin(a))); s.tube(np.asarray(P)+np.outer(np.cos(a)/k*w,R[:,0])+np.outer(np.sin(a)/k*w*.8,R[:,2]),.0035,mat,5,W=W,loop=True)
def pants(s,mat,hs=(.004,.014,.024,.030,.026,.004),seed=6,amp=.012,top=.20): trousers(s,mat,[.02,.2,.5,.85,1.10,1.26],list(hs),amp=amp,seed=seed,nt=20,na=28); shellpart(s,mat,lambda V:(V[:,2]>.72)&(V[:,2]<1.02)&(s.armw(s.WP)<.4),.006,8,800); boots(s,'leather','leather',top=top)
def neckhole(s,V,r=.074,dz=-.03): nk=s.J['Neck']; return (V[:,2]>nk[2]+dz+(V[:,1]-nk[1])*.25)&(np.hypot(V[:,0],(V[:,1]-nk[1])*.85)<r)
def bodice(s,mat,off,z0,arm=.30,tris=2600,neck=.072,**k): nk=s.J['Neck']; return shellpart(s,mat,lambda V:(V[:,2]>z0)&(V[:,2]<nk[2]+.02)&~neckhole(s,V,neck)&(s.armw(s.WP)<arm),off,7,tris,**k)
# ---- Triton: water -------------------------------------------------------------------------------
def loose(a0,a1,step,nv,top=.86,hem=.50):
    """Cloth that goes with the thigh near the belt and hangs free towards the hem."""
    return np.repeat(np.interp(np.linspace(0,1,nv),[0,.72,1],[top,top*.96,hem]),max(7,int((a1-a0)/step)))
def poseidon():
    s=human('poseidon','sports_male_04',None,bodybuild(1.20,1.10,1.06,1.12,.8)); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(3); SK=(.74,.52,.41); HC=(.012,.15,.17); HT=(.04,.46,.48)
    s.keepmask=fg.P[:,2]>1.0; tone(s,'body',SK,1.5).save(84); p=tone(s,'head',SK,1.35); scalp(p,s,(.05,.13,.14)); eyes(p,s,(.03,.04,.05),.55); brows(p,s,(.04,.07,.07),.0220,.16,.0044,.95,3,.011,.055); x,y,z=[p.pos[...,i] for i in range(3)]; n1=noise(p.pos,.004,3,14); p.mul(sm(1.634,1.602,z)*sm(1.545,1.565,z)*sm(0,-.03,y)*(.40+.2*n1)*(1-np.exp(-((z-1.609)/.009)**2)*(np.abs(x)<.026)),(.55,.52,.52)); p.save(); scowl(s,.9,.4,.3); H=Scalp(s)
    # legs
    pants(s,'cloth',(.004,.010,.016,.022,.022,.004))
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); t=np.linspace(1.14,1.96,9)[:,None]; A=np.broadcast_to(np.arange(26)/26*2*np.pi,(9,26)); s.sheet(W.P(t,A,smp(t,[1.14,1.2,1.5,1.8,1.96],[.010,.006,.005,.004,.010])),'scale',True,W=C)
        for t0,t1,h in ((1.60,1.95,.010),(1.36,1.70,.012),(1.14,1.46,.014)): lame(s,W,t1,t0,Q(-70),Q(70),'pearl',h,h+.007,5,13,'gilt',point=-.08,crease=.012,Wt=C,tr=.0028)
        for t0 in (1.26,1.88): s.ring(W,t0,.022,'sash',.013,W=C,n=22)
        W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); lame(s,W2,1.13,.88,Q(-56),Q(56),'pearl',.012,.018,7,13,'gilt',round_=.2,point=-.05,dome=.016,crease=.006,Wt={S_+'_Calf':.75,S_+'_Thigh':.25},tr=.003)
        W3=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); P,N=stream(s,W3,1.92,1.10,Q(200),1.6*sd,.020,.011,'water',C,34,5+sd); drops(s,P,N,5,.007,'foam',C,2)
    # light scale armour, open sea coat in the player colour
    bodice(s,'scale',.007,.93,.42,2600); s.top=bvh_top(s)
    zs=[.95,1.1,1.25,1.38,1.46]; xs=[.066,.078,.092,.098,.082]; coat_top(s,'sash',xs,zs,arm=(.60,.10),off=.018,seed=3,wr=.002,tris=3200); sleeve(s,'sash',1,[.25,.6,1.0,1.18],[.014,.022,.030,.040],(.0,.03),.010,3,trim='gilt',trimw=1,nt=16)
    k=len(fg.parts); panel(s,'sash',22,338,1.05,.42,.135,off=.013,amp=.024,nf=10,seed=4,names=['coatL','coatBL','coatBR','coatR'],nb=5,thigh=loose(22,338,4.6,26),nv=26,step=4.6,zroot=.98); p=lastgrid(s,k,'sash'); wv=lambda a,b,f,ph:(lambda u:a+b*np.sin(u*f*2*np.pi+ph)); overlay(s,p,26,wv(.80,.035,7,0.),1.,'water',.003,5,64); overlay(s,p,26,wv(.775,.035,7,0.),wv(.805,.035,7,0.),'foam',.005,2,64,False)
    for sd in (1,-1): lapel(s,'cloth',sd,[v+.024 for v in xs],zs,.052,lift=.014,off=.003); lapel(s,'gilt',sd,[v-.004 for v in xs],zs,.010,lift=.016,off=.006,cols=2)
    s.cinch(.985,1.10,.012); s.belt(.985,1.090,.004,fold=.004,mat='cloth',rows=8,n=52); s.belt(1.018,1.052,.011,mat='leather',rows=4,n=52); W=s.torso(.94,1.16,14,72,5)
    c=W.P(1.036,0.,.022); s.lathe([(.0001,.016),(.016,.013),(.024,.004),(.025,0)],c,(0,-1,.05),'glow',18,W=BW); s.lathe([(.024,-.004),(.029,.009),(.036,.008),(.041,-.004)],c,(0,-1,.05),'gilt',22,W=BW)
    panel(s,'cloth',-24,24,1.03,.48,.080,off=.024,amp=.014,nf=9,seed=2,names=['flapF'],nb=4,thigh=loose(-24,24,3.4,18,.86,.45),trim='gilt',trimw=.012,point=.07,nv=18,step=3.4)
    # chest: wave light in the scales
    TC=s.torso(1.02,1.46,44,96,3)
    def rings():
        a=np.linspace(-.62,.62,40)
        for i,z0 in enumerate((1.150,1.215,1.280,1.345)): s.mark(TC.P(z0+.013*np.sin(a*11+i*1.6),a,0.),TC.N(z0+0*a,a),.0085,taper=True,step=.012,h=.0026)
    on_cloth(s,rings); W=s.torso(1.0,1.50,28,72,4); s.strap(W,[1.44,1.10],[-Q(28),Q(34)],.036,'leather',.005,n=16,cols=2,W=sw)
    # arms: scale vambraces and living water
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; FW={S_+'_Forearm':1}; W=s.limb('arm',sd,1.0,2.0,24,36,bridge=8); t=np.linspace(1.24,1.95,9)[:,None]; A=np.broadcast_to(np.arange(24)/24*2*np.pi,(9,24)); s.sheet(W.P(t,A,smp(t,[1.24,1.28,1.6,1.95],[.014,.008,.007,.010])),'scale',True,W=FW)
        for t0 in (1.26,1.93): s.ring(W,t0,.018,'gilt',.012,W=FW,n=24)
        lame(s,W,1.32,1.88,Q(-50),Q(56),'pearl',.012,.016,5,11,'gilt',point=.05,crease=.006,Wt=FW)
        Wa=s.limb('arm',sd,.22,1.98,50,40,bridge=4)
        for i,(a0,tu,r,h,mt) in enumerate(((Q(0),2.6*sd,.017,.024,'water'),(Q(130),2.3*sd,.012,.034,'wave'),(Q(240),3.0*sd,.0070,.028,'wave'))): P,N=stream(s,Wa,.30 if sd<0 or i else .95,1.93,a0,tu,h,r,mt,'skin',50,7*i+sd,6 if i<2 else 5); i<2 and drops(s,P,N,7,.0085,'foam','skin',i+sd)
        H_=J[S_+'_Hand']; dH=nm(H_-J[S_+'_Forearm'])
        for k in range(5): a=Q(72*k+20); n_=W.N(1.90,a); curlw(s,W.P(1.86,a,.016),nm(n_*.8-dH*.55),-dH*1.,.105 if k%2 else .135,.013,'wave' if k%2 else 'water',FW,'foam' if k%2==0 else None,2.4,6,12)
    # breaking wave on the right shoulder, silver plates below it
    sd=-1; W3={'R_Clavicle':.6,'R_UpperArm':.4}; out,(A_,d,u,v)=pauldron(s,sd,'pearl','gilt',4,1.05,drop=.17,flare=.018,point=.026,crease=.008,over=1.45,base=.104,rise=.006,tr=.0030)
    billow(s,A_+u*.092-d*.055,nm(u-d*.05),nm(d+u*.05),v,.165,.50,W3,3)
    billow(s,A_+u*.098+d*.035+V3(0,-.02,0),nm(u*.8+d*.55),nm(d*.6-u*.5),v,.120,.27,W3,8)
    # cape: cloth that turns into a wave
    k=len(fg.parts); capecloth(s,'cape','sash',1.45,.16,.17,.40,3,rag=.05,seed=5,nv=28,nu=31,nb=5,flare=.20,nf=6,amp=.032,off=.034); p=lastgrid(s,k,'sash'); overlay(s,p,28,wv(.44,.055,2.5,.4),1.,'water',.004,14,56); overlay(s,p,28,wv(.415,.055,2.5,.4),wv(.452,.055,2.5,.4),'foam',.006,2,56,False); overlay(s,p,28,wv(.965,.012,9,0),1.,'foam',.006,2,64)
    for v0 in (.60,.76): overlay(s,p,28,wv(v0,.040,2.5,1.1+v0*3),wv(v0+.016,.040,2.5,1.1+v0*3),'foam',.0065,2,56,False)
    P=mantle(s,'scale',50,10,.10,4,nq=8,ng=52,off=.022,amp=.004,nf=9,open_=.75,bk=.022); s.tube(np.r_[P[-1],P[-1][:1]],.0045,'gilt',5,W='skin',loop=True)
    # long wet hair
    hair_mat(s,(1.,1.,1.),.36)
    for i,(az,el) in enumerate(roots(46,seed=2)):
        sd=1 if az>0 else -1; o=nm(H.P(H.dir(az,el),0.)-H.C); p0=H.P(H.dir(az,el),.0); K=[p0]
        for t in (.35,.7,1.): az2=lerp(abs(az),max(abs(az),128),t); K.append(H.P(H.dir(sd*az2,lerp(el,-8,t)),.010+.006*np.sin(np.pi*t)))
        r=.0155; hlock(s,K,[r*.6,r*1.1,r*1.1,r*.8],HW,HC,None,6,8,1.7,.55,up=o,root=.7,seed=i)
    for nm_,sd in (('hairA',1),('hairB',-1)):
        pth=[[sd*.045,.080,1.69],[sd*.062,.112,1.60],[sd*.080,.158,1.49],[sd*.092,.190,1.36],[sd*.100,.205,1.23]]; s.chain(nm_,'Head',spline(pth,5)); wf=lambda V,nm_=nm_:s.cw(nm_,np.clip((1.69-V[:,2])/.46,0,1)*5,.6)
        for k in range(9): o=V3((k-4)*.0135,rs.uniform(-.012,.016),0); pp=np.array(pth)+o*np.array([1.2,1.3,1.4,1.5,1.6])[:,None]+V3(0,0,rs.uniform(-.05,.05))*np.array([0,.2,.5,.8,1])[:,None]+np.array([0,1,-1,1,-1])[:,None]*V3(.010*rs.choice([-1,1]),0,0); hlock(s,pp,[.012,.018,.017,.012,.001],wf,HC,HT,6,13,1.4,.7,seed=40+k,up=(0,1,0),root=.9); k%3==1 and lock(s,pp+[0,.012,0],[.002,.006,.006,.005,.001],'wave',wf,5,14)
        for k in range(5): # strands in front of the ear and over the shoulder
            az=sd*(70+9*k); p0=H.P(H.dir(az,26-4*k),.004); e=V3(sd*(.112+.008*k),-.045+.022*k,1.575-.018*k); f=V3(sd*(.118+.010*k),-.075+.030*k,1.47-.02*k); pp=[p0,H.P(H.dir(az+sd*4,0),.012),e,f,f+V3(-sd*.014,-.012,-.050)]; hlock(s,pp,[.008,.013,.012,.008,.001],lambda V:hw_(s,V),HC,HT,6,11,1.5,.7,up=(sd,0,0),seed=60+k,root=.8)
    for i,(az,sg,dl) in enumerate(((-16,-1,0),(-6,-1,.03),(8,1,.01),(20,1,.0),(30,1,-.02))): # wet fringe parted off the face
        p0=H.P(H.dir(az,47),.004); a1=az+sg*24; pp=[p0,H.P(H.dir(az+sg*8,38),.020),H.P(H.dir(a1,20),.016),H.P(H.dir(a1+sg*14,-2),.012),H.P(H.dir(a1+sg*16,-22),.010)]; pp[4][2]-=dl; hlock(s,pp,[.007,.011,.010,.007,.001],HW,HC,HT,6,11,1.6,.55,up=nm(pp[2]-H.C),seed=80+i)
    s.finish()
def bvh_top(s): return s.outer(True)
# ---- Kagu: fire ----------------------------------------------------------------------------------
YEL,ORA,RED=np.array([1.,.62,.10]),np.array([1.,.20,.012]),np.array([.55,.020,.004])
def lick(s,O,d,L,w,W,seed=0,heat=0.,ghost=True):
    """One flame: a slender S-curved tongue, yellow at the root, red at the tip."""
    rs=np.random.RandomState(abs(seed)); d=nm(V3(*d)); R=geo.frame(d); a=rs.rand()*6.28; e=R@V3(np.cos(a),np.sin(a),0); g=np.cross(d,e); m=9; x=np.linspace(0,1,m); C=np.asarray(O)+np.outer(x*L,d)+np.outer(np.sin(x*5.6+a)*L*.13*x**.7,e)+np.outer(x**2*L*.30,UZ); r=w*np.interp(x,[0,.14,.36,.62,.82,1],[.45,.95,1.,.55,.24,.01]); xv=np.r_[0,0,x,1,1]+heat; k=np.clip(xv/.42,0,1)[:,None]; q=np.clip((xv-.42)/.58,0,1)[:,None]; c=(YEL*(1-k)+ORA*k)*(1-q)+RED*q; s.tube(C,r,'fire',5,W=W,up=g,wx=1.35,wy=.42,ghost=ghost,ao=1.,uv=np.full((m+4,6,2),.13)+np.linspace(0,.02,6)[None,:,None],tint=np.repeat(c[:,None],5,1))
def tongues(s,O,up,k,L,w,W,seed,spread=.35,R=.03,lift=.35):
    rs=np.random.RandomState(seed); F=geo.frame(nm(V3(*up)))
    for i in range(k):
        a=i*2.4; q=np.sqrt((i+.5)/k); p=np.asarray(O)+F@V3(np.cos(a)*q*R,np.sin(a)*q*R,0); d=F@V3(np.cos(a)*spread*q,np.sin(a)*spread*q,1.)+V3(0,lift*.6,lift); l=L*rs.uniform(.55,1.25)*(1.2-.6*q); lick(s,p,d,l,w*rs.uniform(.7,1.15),W,seed+i*3,rs.uniform(-.05,.2)); lick(s,p+rs.randn(3)*w*.6,d+rs.randn(3)*.15,l*.55,w*.6,W,seed+i*3+50,-.12)
def surtr():
    s=human('surtr','sports_male_01','male_adult_10',bodybuild(1.22,1.08,1.06,1.18,1.05)); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(8); SK=(.80,.55,.43); HC=(.42,.014,.008); HT=(1.,.26,.02)
    s.keepmask=fg.P[:,2]>1.0; bp=tone(s,'body',SK,1.6); creases(bp,.6,(.66,.50,.46)); V=bp.pos.reshape(-1,3); t,_=s.arm_t(V); t=t.reshape(bp.ok.shape); n=noise(bp.pos,.05,4)+.5*noise(bp.pos,.012,5); bp.blend(sm(.42,.80,t+.10*n)*.94*(np.abs(bp.pos[...,0])>.16),(.085,.060,.055)); bp.save(86)
    p=tone(s,'head',SK,1.3); scalp(p,s,(.26,.045,.035)); eyes(p,s,(.05,.02,.02),.70,.35); brows(p,s,(.17,.035,.025),.0215,.24,.0048,1.,3,.010,.056); x,y,z=[p.pos[...,i] for i in range(3)]; p.blend(np.exp(-(((x-.040)-.30*(z-1.665))/.0022)**2)*sm(1.640,1.646,z)*sm(1.688,1.682,z)*(y<-.03)*.7,(.95,.70,.60)); p.save(); scowl(s,1.3,.45,.3); H=Scalp(s)
    pants(s,'cloth')
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); bandage(s,W,'leather',1.16,1.95,6,nu=24,seed=sd+3,per=3)
        for t0,t1,h in ((1.60,1.95,.010),(1.36,1.68,.013),(1.12,1.44,.016)): lame(s,W,t1,t0,Q(-80),Q(80),'iron',h,h+.009,5,13,'flame',point=-.08,crease=.014,Wt=C,tr=.0026)
        for t0 in (1.30,1.84): s.ring(W,t0,.024,'sash',.012,W=C,n=22)
        W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); lame(s,W2,1.13,.88,Q(-56),Q(56),'iron',.012,.018,7,13,'flame',round_=.2,point=-.05,dome=.016,crease=.006,Wt={S_+'_Calf':.75,S_+'_Thigh':.25},tr=.0026)
    # strapped vest with a burning core
    bodice(s,'vest',.007,.93,.28,2400); W=s.torso(1.0,1.50,30,72,4)
    for sd in (1,-1): s.strap(W,[1.44,1.10],[sd*Q(30),-sd*Q(34)],.034,'leather',.005+.003*(sd>0),n=16,cols=2,W=sw)
    for z0 in (1.13,1.19): s.ring(W,z0,.026,'leather',.005,n=40,W=sw); [buck(s,W.P(z0,Q(a0),.010),W.N(z0,Q(a0)),.017,'iron',sw) for a0 in (-20,20)]
    c=W.P(1.315,0.,.012); n_=W.N(1.315,0.); s.lathe([(.0001,.014),(.016,.011),(.024,.004),(.026,0)],c,n_,'fire',18,W=sw,tint=np.array([1.,.45,.05])); s.lathe([(.024,-.004),(.030,.010),(.038,.008),(.043,-.004)],c,n_,'iron',20,W=sw)
    on_cloth(s,lambda:[wbolt(s,W,1.315+z*.03,x*.22,x*.10,y,.0085,30+i,mat='flame',k=6,amp=.010,br=2,Wt=sw) for i,(x,y,z) in enumerate(((1,.06,1),(-1,.06,1),(1,-.07,-1),(-1,-.07,-1)))])
    # scorched leather coat in the player colour
    zs=[.95,1.1,1.25,1.38,1.46]; xs=[.085,.100,.112,.116,.094]; coat_top(s,'coat',xs,zs,arm=(.42,.42),off=.020,seed=3,wr=.003,tris=3200)
    for sd in (1,-1):
        k=len(fg.parts); P=sleeve(s,'coat',sd,[.22,.45,.74],[.014,.024,.032],(.0,.02),.010,5+sd,nt=12,rag=.16,lining=False); G=P[-1]; s.tube(np.r_[G,G[:1]],.0045,'flame',4,W='skin',loop=True); s.sheet(np.stack([P[-1]*1.,P[-2],P[-3]])+(P[-3:][::-1]-P[-3:].mean(1,keepdims=True)[::-1])*.045,'magma',True)
        lapel(s,'vest',sd,[v+.030 for v in xs],zs,.070,lift=.034,off=.004); lapel(s,'magma',sd,[v-.008 for v in xs],zs,.012,lift=.030,off=.007,cols=2)
    k=len(fg.parts); nv=28; panel(s,'coat',38,322,1.05,.27,.20,off=.008,amp=.018,nf=8,seed=4,rag=.20,names=['coatL','coatBL','coatBR','coatR'],nb=5,thigh=.86,nv=nv,step=4.4,zroot=.98); p=lastgrid(s,k,'coat'); p['K']=p['K']*np.clip(sm(.30,.62,p['P'][:,2]+.10*noise(p['P'],.10,5)),.10,1)[:,None]; overlay(s,p,nv,jag(3,.86,.10,12),1.,'magma',.003,4,80); overlay(s,p,nv,.985,1.,'flame',.004,2,64)
    f=sampler(s,p,nv)
    for i in range(16): u=np.array([(i+.5)/16]); q,_,w=f(np.array([.97]),u); lick(s,q[0],V3(0,.5,1),rs.uniform(.07,.16),.013,(lambda P,w=w:np.repeat(w,len(P),0)),300+i,.1)
    s.cinch(.985,1.10,.012); s.belt(.980,1.100,.004,fold=.005,mat='sash',rows=9,n=52); s.belt(1.022,1.056,.012,mat='leather',rows=4,n=52); W=s.torso(.94,1.16,14,72,5); buck(s,W.P(1.040,0.,.008),V3(0,-1,0),.024,'iron',BW)
    k0=W.P(1.03,Q(26),.014); s.tube(np.array([k0+[-.026,0,.012],k0+[0,-.014,0],k0+[.026,0,-.012]]),[.014,.024,.014],'sash',8,W=BW)
    for i,(dx,l) in enumerate(((0,.56),(.05,.46))): ribbon_tail(s,'sashA','Pelvis',[k0+[dx*.3,-.010,-.01],k0+[dx*.6,-.050,-.14],k0+[dx,-.075,-.32],k0+[dx*1.2,-.085,-l]],[.05,.080,.095,.090],'sash',seed=2+i,nb=4,rag=.08,nv=16,nu=7,use='sashA' if i else None)
    # lava arms
    for sd in (1,-1):
        S_,Hn,K,d,a,o=hand_frame(s,sd); FW={S_+'_Forearm':1}; GW={S_+'_Hand':1}; Wa=s.limb('arm',sd,.60,1.98,46,44,.14,0,tree=s.ptree); cracks(s,Wa,.64,1.95,9,6,.0085,'flame',11+sd,.12,axis=.27,fade=lambda t:lerp(.55,1.25,float(sm(.7,1.4,t)))); cracks(s,Wa,1.0,1.92,6,4,.0050,'flame',31+sd,.2,h=.0030)
        W=s.limb('arm',sd,1.0,2.0,24,36,bridge=8)
        for t0 in (1.22,1.94): s.ring(W,t0,.022,'sash',.004,W=FW,n=22)
        MC=Hn*.45+(K[0]+K[3])/2*.55
        for i in range(4): m_=K[i]*.8+Hn*.2; zz=np.linspace(0,1,5); s.tube(Hn*(1-zz)[:,None]*.75+m_*zz[:,None]+Hn*.25*(1-zz)[:,None]+o*(.0125+.006*np.sin(np.pi*zz))[:,None],[.001,.0032,.0038,.0034,.001],'flame',4,W=GW)
        bd=nm(J[S_+'_Forearm']-Hn); tongues(s,MC+o*.012-d*.02,nm(o*.8+bd*.8),8,.15,.014,GW,60+sd,.5,.035,.45); tongues(s,W.P(1.72,0.,.004),nm(W.N(1.72,0.)*.7+bd*.9),7,.15,.014,FW,80+sd,.4,.035,.35)
    # right shoulder: iron; left shoulder: burning
    W3={'R_Clavicle':.6,'R_UpperArm':.4}; pauldron(s,-1,'iron','flame',4,1.08,drop=.16,flare=.020,point=.028,crease=.010,over=1.45,base=.108,rise=.006,tr=.0028)
    A_=J['L_UpperArm']; W3={'L_Clavicle':.6,'L_UpperArm':.4}; W4=s.limb('arm',1,-.10,.70,16,40,bridge=5); tongues(s,W4.P(.08,Q(4),-.004),V3(.25,.25,1),16,.27,.024,W3,120,.40,.085,.25); tongues(s,W4.P(.38,Q(4),-.004),V3(.6,.2,.8),8,.17,.017,{'L_UpperArm':1},150,.35,.050,.35)
    k=[]; 
    for i in range(7): a=i*2.4; r=.02+.012*i; q=W4.P(.05+.05*np.cos(a)*r*20,Q(5)+np.sin(a)*r*8,.004); flat(s,geo.crag((.026,.030,.012),170+i,12,1),q,geo.frame(W4.N(.05,Q(5)+np.sin(a)*r*8)),'iron',W3,shade=.2)
    # neck: coat collar and dog collar cover the seam
    neckwrap(s,'vest',r=(.066,.104),z=(.030,-.045),K=1.5,amp=.003,seed=2,nu=44,nv=11,front=.022,bulge=.010)
    # spiky hair with ember tips
    hair_mat(s,(1.,1.,1.),.45); R_=roots(44,seed=4)
    for i,(az,el) in enumerate(R_):
        D=H.dir(az,el); p0=H.P(D,0.); o=nm(p0-H.C); fr=np.cos(rad(az)); e=nm(o*V3(.75,.55,.45)+V3(0,.55,.42)+V3(0,-.30,.25)*max(fr,0)*(el<62)+rs.randn(3)*.12); L=rs.uniform(.08,.155)*(1. if el>20 else .62); side=nm(np.cross(e,o+1e-3)); b=rs.choice([-1,1])*.014
        pp=[p0-o*.008,p0+o*.020+e*L*.18,p0+o*.022+e*L*.55+side*b,p0+o*.014+e*L-UZ*L*.10*(el<30)]; r=rs.uniform(.016,.026); hlock(s,pp,[r*.9,r*1.15,r*.62,.0006],HW,HC,HT,6,8,1.55,.7,up=o,tipat=.45,seed=i,root=.5);  wisps(s,pp,r*.8,HW,HC,HT,2,.022,i)
        if i%3==0: P=spline(pp,12)[7:]; s.tube(P+o*.001,np.interp(np.linspace(0,1,5),[0,.3,1],[.0045,.0068,.0008]),'flame',5,W=HW,ghost=True)
    for i,(az,sg,l) in enumerate(((-34,-1,.075),(-20,-1,.082),(-8,1,.070),(4,1,.088),(17,1,.080),(31,1,.078),(47,1,.075),(-50,-1,.070))): # fringe
        p0=H.P(H.dir(az*.8,60),0.); q=H.P(H.dir(az,47),.012); o=nm(q-H.C); e=H.P(H.dir(az,46),0.)+V3(sg*.022,-.030,-l*.62); pp=[p0,q,(q+e)/2+o*.010,e+V3(sg*.006,.006,-.012)]; hlock(s,pp,[.005,.0125,.0105,.0008],HW,HC,HT,6,10,1.4,.6,up=o,tipat=.5,seed=90+i,root=.35); s.tube(spline(pp,12)[8:],[.0038,.0050,.0030,.0006],'flame',5,W=HW,ghost=True)
    for i in range(9): # short spikes over the roots of the fringe
        az=-52+13*i; p0=H.P(H.dir(az,56),0.); o=nm(p0-H.C); e=nm(o*.7+V3(.25*(1 if i%2 else -1),-.05,.75)); L=.075+.035*(i%3==1); hlock(s,[p0-o*.010,p0+o*.012+e*L*.3,p0+o*.010+e*L*.65,p0+e*L],[.012,.018,.011,.0006],HW,HC,HT,6,8,1.5,.7,up=o,tipat=.45,seed=130+i)
    # cracks climbing one side of the neck to the jaw
    for i,(z0,a0) in enumerate(((1.500,95),(1.520,75),(1.530,115))): x=np.linspace(0,1,8); a=Q(a0)+.16*np.sin(x*9+i)-.25*x; zz=z0+.075*x; c=np.stack([np.sin(a)*.09,-np.cos(a)*.09+J['Neck'][1]-.01,zz],1); s.mark(c,np.stack([np.sin(a),-np.cos(a),0*a],1),.0060,'flame',W=lambda V:hw_(s,V))
    s.finish()
# ---- Raiden: lightning ----------------------------------------------------------------------------
def arcs(s,W,t0,t1,a0,turns,h,r,mat,Wt,seed,k=16):
    """Free lightning leaping round a limb."""
    rs=np.random.RandomState(abs(seed)); x=np.linspace(0,1,k); z=rs.uniform(.4,1,k)*np.where(np.arange(k)%2,1,-1); P=W.P(lerp(t0,t1,x)+z*.095,a0+turns*2*np.pi*x+z*.16,h*(.55+.45*rs.rand(k))); P=dense(P,.016); s.tube(P,r*np.interp(np.linspace(0,1,len(P)),[0,.1,.9,1],[.2,1,1,.2]),mat,4,W=Wt,ghost=True)
def raijin():
    s=human('raijin','sports_male_01','male_adult_16',bodybuild(1.26,1.10,1.08,1.22,1.12)); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(5); SK=(.78,.55,.44); HC=(.95,.50,.025); HT=(1.,.86,.30)
    s.keepmask=fg.P[:,2]>.98; bp=tone(s,'body',SK,1.7); creases(bp,.85,(.62,.47,.44)); bp.save(86); p=tone(s,'head',SK,1.35); scalp(p,s,(.62,.46,.16),rec=False); eyes(p,s,(.06,.04,.03),.65,.40); brows(p,s,(.36,.23,.08),.0215,.20,.0048,1.,3,.010,.056); p.save(); scowl(s,1.2,.45,.4); H=Scalp(s)
    TB=s.torso(1.04,1.49,44,96,0,tree=s.ptree); AB={sd:s.limb('arm',sd,-.05,2.0,40,40,.14,0,tree=s.ptree) for sd in (1,-1)}
    for sd in (1,-1):
        for i,(t0,a0,x,y,w,b) in enumerate(((1.375,.10,.130,.050,.0110,2),(1.300,.10,.100,-.040,.0090,1),(1.215,.12,.080,-.045,.0080,1))): wbolt(s,TB,t0,sd*a0,sd*x,y,w,31+i*3+(sd>0)*50,br=b)
        for i,(t0,a0,x,y,w) in enumerate(((.03,.1,.02,.255,.0130),(.10,1.2,-.03,.200,.0105),(.10,-1.3,.03,.200,.0105),(.12,2.6,.02,.170,.0085),(1.02,.4,.01,.060,.009))): wbolt(s,AB[sd],t0,a0,x,y,w,121+i*3+(sd>0)*50,axis=.29,k=8,br=3)
    # face and neck: one bolt from the temple over the cheek and down the left side of the neck
    fm=lambda pts,w,sd=7: (lambda A:s.mark(H.P(H.dir(A[:,0],A[:,1]),.004),nm(H.P(H.dir(A[:,0],A[:,1]),0.)-H.C),w,'glow',h=.0016,W=lambda V:hw_(s,V),step=.007))(dense(np.asarray(pts,float),1.5))
    fm([(58,30),(50,20),(56,14),(44,2),(51,-4),(40,-18),(47,-24),(44,-34)],.0078); fm([(50,20),(38,24),(34,19),(26,27)],.0050); fm([(44,2),(33,-3),(35,-8),(25,-13)],.0050); fm([(51,-4),(62,-8),(60,-14),(70,-20)],.0046)
    for i,a0 in enumerate((55,85,120)): x=np.linspace(0,1,9); a=Q(a0)+.10*np.where(np.arange(9)%2,1,-1)*(x>0)*(x<1); zz=1.605-.13*x-.004*i; c=np.stack([np.sin(a)*.10,-np.cos(a)*.10+J['Neck'][1]-.015,zz],1); s.mark(c,np.stack([np.sin(a),-np.cos(a),0*a],1),.0080,'glow',W=lambda V:hw_(s,V))
    pants(s,'cloth',(.004,.016,.030,.042,.036,.004),amp=.015)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); t=np.linspace(1.16,1.96,8)[:,None]; A=np.broadcast_to(np.arange(26)/26*2*np.pi,(8,26)); s.sheet(W.P(t,A,smp(t,[1.16,1.2,1.5,1.8,1.96],[.010,.006,.005,.004,.010])),'leather',True,W=C)
        for t0,t1,h in ((1.60,1.95,.010),(1.38,1.70,.012),(1.16,1.48,.013)): lame(s,W,t1,t0,Q(-104),Q(104),'iron',h,h+.007,5,13,'gilt',point=-.07,crease=.014,Wt=C,tr=.0030)
        for t0 in (1.27,1.88): s.ring(W,t0,.026,'sash',.012,W=C,n=22)
        W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); KW={S_+'_Calf':.75,S_+'_Thigh':.25}; lame(s,W2,1.13,.88,Q(-58),Q(58),'iron',.012,.018,7,13,'gilt',round_=.2,point=-.05,dome=.016,crease=.006,Wt=KW,tr=.0032)
        W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); on_cloth(s,lambda:[wbolt(s,W,1.36,a0,x,.190,.0125,200+i+(sd>0)*9,axis=.40,k=7,br=1,Wt=C) for i,(a0,x) in enumerate(((.55,.02),(-.55,-.02)))]); arcs(s,W,1.15,1.90,Q(160),1.0*sd,.020,.0032,'arc',C,60+sd)
    # sleeveless hooded jacket, open; side panels, hood and tails in the player colour
    zs=[.95,1.1,1.25,1.38,1.46]; xs=[.050,.060,.074,.082,.074]; coat_top(s,'jacket',xs,zs,arm=(.06,.06),off=.015,seed=3,wr=.002,tris=3200); TW=s.torso(1.0,1.48,30,80,3)
    for sd in (1,-1):
        z=np.linspace(1.10,1.40,12)[:,None]; q=np.linspace(-1,1,7); a=sd*(Q(62)-Q(14)*(z-1.25)/.15+q*Q(13)); s.sheet(TW.P(z+0*q,a,.0085),'sash',False,TW.D(z+0*q,a)); lapel(s,'glow',sd,[v-.002 for v in xs],zs,.012,lift=.010,off=.005,cols=2); lapel(s,'sash',sd,[v+.022 for v in xs],zs,.032,lift=.012,off=.0035)
        # armholes with a rolled edge
        Wh=s.limb('arm',sd,-.02,.30,8,36,bridge=3); P=Wh.P(.15,np.linspace(0,2*np.pi,33),.006); s.tube(P,.0065,'gilt',6,W='skin',loop=True)
    on_cloth(s,lambda:[wbolt(s,TW,1.42,np.pi+sg*.12,sg*.13,-.20,.0150,400+sg,k=8,amp=.018,br=3) for sg in (1,-1)]+[wbolt(s,TW,1.44,np.pi,.0,-.33,.020,410,k=9,amp=.022,br=4)])
    k=len(fg.parts); nv=20; panel(s,'jacket',32,328,1.05,.52,.15,off=.008,amp=.016,nf=8,seed=4,names=['tailL','tailBL','tailBR','tailR'],nb=4,thigh=.72,nv=nv,step=4.8,zroot=.98,trim='sash',trimw=.030); p=lastgrid(s,k,'jacket')
    for i in range(9): u=(i+.6)/9.2; M=zig((.90,u),(.30+.12*(i%2),u+rs.uniform(-.03,.03)),7,.022,300+i); gstroke(s,p,nv,M,.015,'glow'); gstroke(s,p,nv,zig(M[2],M[2]+[-.16,.035*(1 if i%2 else -1)],4,.012,320+i),.009,'glow')
    s.cinch(.985,1.10,.010); s.belt(.975,1.105,.004,fold=.005,mat='sash',rows=9,n=52); W=s.torso(.94,1.16,14,72,5); an=np.linspace(0,2*np.pi,48,endpoint=False); rope(s,W.P(1.045-.012*np.cos(an),an,.008),.017,'gilt',BW,2,16,4,110)
    c=W.P(1.035,0.,.040); n_=nm(V3(0,-1,.12)); R=facing(n_); R=np.stack([R[:,0],R[:,2],n_],1); s.lathe([(.0001,.010),(.036,.010),(.040,.018),(.047,.018),(.052,.010),(.053,-.02)],c,n_,'gilt',24,W=BW); s.lathe([(.0001,.0112),(.036,.0112)],c,n_,'iron',20,W=BW); zblade(s,c+n_*.013+V3(.006,0,.030),V3(-.18,0,-1),V3(1,0,0),n_,.064,.011,'glow',BW,3,5,.16)
    for sd,l in ((1,.50),(-1,.40)): k0=W.P(1.03,Q(34),.014)+[sd*.018,0,0]; ribbon_tail(s,'sashK','Pelvis',[k0,k0+[sd*.020,-.040,-.13],k0+[sd*.030,-.060,-.30],k0+[sd*.035,-.065,-l]],[.036,.056,.066,.060],'sash',seed=6+sd,nb=4,rag=.05,nv=14,nu=5,use='sashK' if sd<0 else None)
    # bracers
    for sd in (1,-1):
        S_,Hn,K,d,a,o=hand_frame(s,sd); FW={S_+'_Forearm':1}; U={S_+'_UpperArm':1}; W=s.limb('arm',sd,1.0,2.0,26,40,bridge=8); t=np.linspace(1.26,1.96,11)[:,None]; A=np.broadcast_to(np.arange(26)/26*2*np.pi,(11,26)); s.sheet(W.P(t,A,smp(t,[1.26,1.30,1.55,1.80,1.96],[.013,.009,.007,.008,.012])),'leather',True,W=FW)
        for t0,t1 in ((1.62,1.93),(1.28,1.70)): lame(s,W,t1,t0,Q(-90),Q(98),'iron',.011,.022,5,15,'gilt',point=-.06,crease=.010,Wt=FW,tr=.0030)
        for t0 in (1.275,1.945): s.ring(W,t0,.018,'gilt',.013,W=FW,n=24)
        on_cloth(s,lambda:[wbolt(s,W,1.32,a0,.0,.140,.0100,240+i+(sd>0)*9,axis=.26,k=7,br=1,Wt=FW) for i,a0 in enumerate((Q(28),Q(-28),Q(180)))]); bd=nm(J[S_+'_Forearm']-Hn)
        for i,(t0,L) in enumerate(((1.36,.125),(1.60,.090))): n_=W.N(t0,0.); zblade(s,W.P(t0,0.,.018),bd*.80+n_*.55,n_*.75-bd*.62,np.cross(bd,n_),L,.016,'gilt',FW,4,5,.09)
        MC=(K[0]+K[3])/2; flat(s,geo.crag((.044,.040,.012),7,15,2,box=.9),Hn*.45+MC*.55+o*.014,np.stack([a,d,o],1),'iron',{S_+'_Hand':1}); zblade(s,Hn*.62+MC*.38+o*.027,d,a,o,.050,.009,'glow',{S_+'_Hand':1},5,5,.14)
        Wa=s.limb('arm',sd,.05,1.98,40,36,bridge=4); arcs(s,Wa,.10,1.0,Q(40),1.0*sd,.022,.0034,'arc','skin',70+sd,18); arcs(s,Wa,1.0,1.95,Q(200),1.2*sd,.020,.0042,'glow','skin',80+sd,20); arcs(s,Wa,1.10,1.96,Q(20),-1.1*sd,.026,.0030,'arc','skin',90+sd,18)
        W4=s.limb('arm',sd,.2,1.0,16,32,bridge=5); s.ring(W4,.70,.022,'sash',.003,W=U,n=24)
        # bolts standing off the shoulders
        A_=J[S_+'_UpperArm']; W3={S_+'_Clavicle':.6,S_+'_UpperArm':.4}
        for i,(x,L) in enumerate(((-.05,.12),(-.01,.17),(.04,.12))): zblade(s,A_+V3(sd*x,.02,.070-.25*max(x,0)),V3(sd*(.35+x*4),.35,1.),V3(1,0,-.3*sd),V3(0,1,-.3),L,.013,'glow' if i==1 else 'arc',W3,9+i,6,.12,ghost=True)
    hooddown(s,'sash','jacket',h=.085,back=.120,seed=3)
    # upswept hair
    hair_mat(s,(1.,1.,1.),.42)
    for i,(az,el) in enumerate(roots(52,([0,30,50,62,75,95,115,140,180],[38,37,32,28,20,14,-2,-20,-28]),seed=4)):
        D=H.dir(az,el); p0=H.P(D,0.); o=nm(p0-H.C); fr=max(np.cos(rad(az)),0); e=nm(o*V3(.45,.5,.4)+V3(0,.30,1.0)); L=rs.uniform(.09,.185)*(.60+.5*sm(10,60,el)); sg=np.sign(p0[0]) or 1; b=rs.choice([-1,1])*.010
        pp=[p0-o*.008,p0+o*(.022+.012*fr)+e*L*.20,p0+o*.022+e*L*.58+V3(b,.004,0),p0+o*.012+e*L+V3(b*.4-sg*.006,.022,0)]; r=rs.uniform(.015,.024); hlock(s,pp,[r*.9,r*1.15,r*.75,.0008],HW,HC,HT,6,8,1.4,.8,up=o,tipat=.35,seed=i,root=.62);  wisps(s,pp,r*.8,HW,HC,HT,2,.022,i)
        if i%6==1: M=spline(pp,10); s.tube(M[3:]+o*.007,np.interp(np.linspace(0,1,7),[0,.4,1],[.003,.0060,.0008]),'glow',4,W=HW,ghost=True)
    for i,(az,sg,l) in enumerate(((22,1,.075),(34,1,.085),(-30,-1,.055))): p0=H.P(H.dir(az,46),0.); o=nm(p0-H.C); e=p0+V3(sg*.030,-.026,-l*.62); pp=[p0,p0+o*.032+UZ*.020,p0+o*.040+V3(sg*.018,0,-.010),e]; hlock(s,pp,[.008,.0125,.0090,.0008],HW,HC,HT,6,9,1.3,.7,up=o,tipat=.4,seed=90+i)
    s.finish()
# ---- Sylph: wind ----------------------------------------------------------------------------------
def gust(s,C,R,r0,r1,a0,a1,rise,w,mat,W,m=40,ph=0.,wob=.03):
    """Crescent of wind sweeping through the air."""
    x=np.linspace(0,1,m); a=lerp(a0,a1,x); r=lerp(r0,r1,x)+wob*np.sin(x*7+ph); P=np.asarray(C)+np.outer(np.cos(a)*r,R[:,0])+np.outer(np.sin(a)*r,R[:,1])+np.outer(rise*x+.02*np.sin(x*9+ph),R[:,2]); s.tube(P,w*np.sin(np.linspace(.04,np.pi-.04,m))**.8,mat,5,W=W,up=R[:,2],wx=1.,wy=.22,ghost=True); return P
def fujin():
    s=human('fujin','sports_female_02','female_adult_04',None,0.,1.0,1.395); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(5); SK=(.90,.72,.63); HC=(.86,.92,.94); HT=(.92,1.,.98)
    s.keepmask=(fg.P[:,2]>1.27)|(fg.grp(['Hand','Finger'])>.3); tone(s,'body',SK,1.2).save(84); p=tone(s,'head',SK,1.15); scalp(p,s,(.70,.74,.76),rec=False); E=eyes(p,s,(.10,.08,.08),.38,.22); x,y,z=[p.pos[...,i] for i in range(3)]; ax=np.abs(x); f=(y<E[1]+.05)*(~p.eye); M=uvpoint(fg,.5,.592)[0]; w_=np.exp(-(((z-E[2]-.004-.50*(ax-E[0]-.016))/.0019)**2))*sm(E[0]+.012,E[0]+.018,ax)*sm(E[0]+.036,E[0]+.024,ax)*f; p.blend(w_*.7,(.08,.07,.08)); p.mul(np.exp(-(((ax-E[0]-.004)/.020)**2+((z-E[2]-.011)/.008)**2))*f*.5,(.55,.80,.74)); p.mul(np.exp(-((x/.021)**4+((z-M[2])/.0075)**4))*(y<M[1]+.03)*.7,(.90,.58,.58)); brows(p,s,(.40,.42,.43),.0230,.12,.0030,.9,2,.011,.052); p.save(); scowl(s,.35,.15,.0); H=Scalp(s)
    # leggings, boots, high-necked top
    shellpart(s,'cloth',lambda V:(V[:,2]>.09)&(V[:,2]<1.05)&(s.armw(s.WP)<.4),.005,6,3600); boots(s,'leather','leather',top=.19); bodice(s,'cloth',.006,.93,.45,2400,neck=.060)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; Th={S_+'_Thigh':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); t=np.linspace(1.24,1.96,8)[:,None]; A=np.broadcast_to(np.arange(24)/24*2*np.pi,(8,24)); s.sheet(W.P(t,A,smp(t,[1.24,1.28,1.6,1.96],[.012,.007,.005,.008])),'leather',True,W=C); lame(s,W,1.90,1.26,Q(-60),Q(60),'silver',.009,.015,7,13,'gilt',point=-.10,crease=.008,Wt=C,tr=.0026)
        for t0 in (1.30,1.62,1.90): s.ring(W,t0,.014,'sash' if t0!=1.62 else 'glow',.010,W=C,n=22)
        Wt=s.limb('leg',sd,.10,1.98,50,40,bridge=4); on_cloth(s,lambda:[inkmark(s,Wt,t0,a0,curl(30,1.35,1.,fl_*sd),.0095,sc,axis=.42) for t0,a0,sc,fl_ in ((.42,Q(62),.052,1),(.66,Q(30),.040,-1),(.72,Q(100),.036,1))]); stream(s,Wt,1.20,1.94,Q(90),1.7*sd,.026,.0075,'gust',C,36,3+sd,5,wx=1.8,wy=.35)
        q0=W.P(1.88,Q(150),.012); ribbon_tail(s,'ribbonF'+S_,S_+'_Calf',[q0,q0+[sd*.03,.06,-.02],q0+[sd*.05,.15,-.05],q0+[sd*.06,.24,-.06]],[.014,.026,.028,.022],'sash',seed=5+sd,nb=3,rag=.02,nv=12,nu=4,twist=.6)
    # layered skirts over leggings, split at the sides
    white=dust((.75,1.,.92),.95,.45,1.0,3); P0=dict(thigh=.84)
    for sd,n_ in ((1,'L'),(-1,'R')):
        a0,a1=(36,176) if sd>0 else (-176,-36); panel(s,'robe',a0,a1,1.05,.34,.21,off=.004,amp=.018,nf=8,seed=4+sd,rag=.03,names=['skirt'+n_],nb=5,nv=22,step=4.4,trim='sash',trimw=.018,curve=.12,**P0); k=len(fg.parts); panel(s,'mint',a0+sd*6*(sd>0),a1-6*(sd<0),1.05,.60,.14,off=.016,amp=.014,nf=9,seed=8+sd,names=['skirtU'+n_],nb=3,nv=14,step=4.6,trim='gilt',trimw=.012,curve=.10,**P0); p=lastgrid(s,k,'mint')
        for i in range(3): c=curl(36,1.5,1.,1 if i%2 else -1)*[.10,.22]; gstroke(s,p,14,np.stack([.62+c[:,1],(i+.6)/3.2+c[:,0]],1),.012,'glow')
    k=len(fg.parts); panel(s,'mint',-19,19,1.05,.42,.145,off=.026,amp=.006,nf=4,seed=2,names=['flapF'],nb=4,nv=18,step=3.4,trim='gilt',trimw=.011,point=.08,**P0); p=lastgrid(s,k,'mint'); c=curl(36,1.5,1.,1)*[.24,.12]; gstroke(s,p,18,np.stack([.60+c[:,1],.5+c[:,0]],1),.014,'glow',h=.005)
    # cropped jacket with flared cuffs
    zs=[1.05,1.12,1.20,1.28,1.36]; xs=[.030,.042,.056,.060,.056]; coat_top(s,'robe',xs,zs,1.05,(.55,.55),.014,8,2800,.002,seed=6,neck=.074)
    for sd in (1,-1): sleeve(s,'robe',sd,[.25,.6,1.0,1.52,1.72],[.012,.020,.024,.026,.044],(0,.02),.008,5+sd,trim='sash',trimw=2,nt=20,na=28); lapel(s,'sash',sd,[v+.016 for v in xs],zs,.032,neck=.078,lift=.010,off=.003)
    TW=s.torso(1.02,1.37,40,96,3); on_cloth(s,lambda:[inkmark(s,TW,z0,a0,curl(36,1.6,1.,fl_),.0110,sc,axis=1.) for z0,a0,sc,fl_ in ((1.225,Q(150),.056,1),(1.225,Q(210),.056,-1),(1.305,Q(180),.030,1),(1.150,Q(167),.028,-1),(1.150,Q(193),.028,1))])
    s.cinch(1.01,1.09,.010,.07); W=corset(s,'leather','gilt',1.010,1.110,.04,.025,.006,nu=49); s.belt(1.034,1.078,.010,fold=.003,mat='sash',rows=6,n=48); c=W.P(1.056,0.,.026); s.lathe([(.0001,.010),(.012,.008),(.019,.002),(.020,0)],c,(0,-1,0),'glow',16,W=sw); s.lathe([(.019,-.004),(.023,.007),(.029,.005),(.032,-.004)],c,(0,-1,0),'silver',20,W=sw)
    # forearms: silver guards, wrist ribbons, wind
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; FW={S_+'_Forearm':1}; W=s.limb('arm',sd,1.45,2.0,16,32,bridge=6); s.sheet(W.P(np.linspace(1.70,1.97,5)[:,None],np.broadcast_to(np.arange(22)/22*2*np.pi,(5,22)),.004),'leather',True,W=FW); s.ring(W,1.93,.016,'gilt',.006,W=FW,n=22); s.ring(W,1.78,.016,'sash',.006,W=FW,n=22)
        q0=W.P(1.86,Q(170),.008); ribbon_tail(s,'ribbonH'+S_,S_+'_Forearm',[q0,q0+[sd*.01,.05,-.06],q0+[sd*.02,.09,-.19],q0+[sd*.02,.11,-.36]],[.014,.028,.032,.026],'sash',seed=8+sd,nb=4,rag=.02,nv=14,nu=4,twist=.7)
        Wa=s.limb('arm',sd,.25,1.96,40,36,bridge=4); stream(s,Wa,.35,1.92,Q(0),2.4*sd,.030,.0085,'gust','skin',56,4+sd,5,wx=2.,wy=.30); stream(s,Wa,.55,1.92,Q(180),2.0*sd,.040,.0050,'glow','skin',48,9+sd,5,wx=2.,wy=.30); on_cloth(s,lambda:[inkmark(s,Wa,t0,a0,curl(28,1.3,1.,sd),.0080,.034,axis=.27) for t0,a0 in ((.40,Q(10)),(.80,Q(30)),(1.25,Q(5)))])
    # silver wing guards on the shoulders
    for sd in (1,-1): pauldron(s,sd,'silver','gilt',3,.92,drop=.10,flare=.022,point=.030,crease=.006,over=1.45,base=.082,rise=.004,tr=.0026)
    # crescents of wind behind the back
    for i,(r0,r1,a0,a1,w,mt) in enumerate(((.20,.42,200,40,.021,'gust'),(.24,.36,20,-130,.017,'gust'),(.15,.30,300,150,.010,'glow'),(.30,.46,150,70,.009,'glow'))): gust(s,(0,.315,1.20),np.stack([V3(1,0,0),V3(0,.12,1),V3(0,1,-.12)],1),r0,r1,Q(a0),Q(a1),.05,w,mt,SW,40,i*2.)
    # scarf with two very long tails
    neckwrap(s,'sash',r=(.060,.118),z=(.045,-.065),K=4,amp=.007,seed=2,nu=48,nv=15,front=.030,bulge=.022)
    for sd,l in ((1,.0),(-1,.10)): ribbon_tail(s,'scarf'+'LR'[sd<0],'Spine2',[[sd*.040,.140,1.365],[sd*.090,.225,1.31],[sd*.150,.300,1.08],[sd*.190,.360,.80],[sd*.230,.420,.48],[sd*.250,.470,.20+l]],[.050,.085,.105,.120,.130,.115],'sash',seed=3+sd,nb=7,rag=.03,nv=34,nu=7,twist=.6,root=.3,point=.05)
    for sd in (1,-1): k=[p for p in fg.parts if p['mat']=='sash'][-1 if sd<0 else -2]; [overlay(s,k,34,v0,v0+.022,'glow',.0035,2,8) for v0 in (.80,.86,.92)]
    # short silver hair blown to one side
    hair_mat(s,(1.,1.,1.),.35)
    for i,(az,el) in enumerate(roots(58,seed=4)):
        D=H.dir(az,el); p0=H.P(D,0.); o=nm(p0-H.C); T_=V3(.75,.55,-.15) if el>25 else V3(.30*np.sign(p0[0]),.55,-.75); e=nm(T_-o*(T_@o)*.85); L=rs.uniform(.070,.105)*(1. if el>0 else .75); r=rs.uniform(.012,.016); pp=[p0-o*.006,p0+o*.014+e*L*.30,p0+o*(.012-.05*L)+e*L*.70,p0+o*.010+e*L+UZ*.010*(el>25)-o*L*.12]; hlock(s,pp,[r*.8,r*1.1,r*.8,.0008],HW,HC,HT,6,7,1.6,.62,up=o,seed=i,root=.78)
    for i,(az,l) in enumerate(((-26,.070),(-12,.085),(2,.085),(16,.080),(30,.075),(44,.075))): p0=H.P(H.dir(az,45),0.); o=nm(p0-H.C); pp=[p0,p0+o*.022+V3(.010,0,.006),p0+o*.022+V3(.030,-.004,-.018),p0+V3(.052,.004,-.052 if i<3 else -.062)+o*.012]; pp[3]=H.P(nm(pp[3]-H.C),.012); hlock(s,pp,[.007,.0115,.0090,.0008],HW,HC,HT,6,9,1.4,.65,up=o,seed=90+i)
    s.finish()
# ---- Atlas: earth ----------------------------------------------------------------------------------
def rk_(i): return np.random.RandomState(abs(i)).rand()
def rocks(s,W,items,Wt,seed,moss=()):
    for i,(t,a,L,w,h) in enumerate(items):
        p=W.P(np.array([t]),np.array([a]))[0]; n=nm(W.N(np.array([t]),np.array([a]))[0]); u2=W.P(np.array([t+.02]),np.array([a]))[0]-p; u2=nm(u2-n*(u2@n)); flat(s,geo.crag((w*1.12,L*1.10,h*1.1),seed+i*7,8,2 if L>.071 else 1),p+n*h*.35,np.stack([np.cross(u2,n),u2,n],1),'rock',Wt,.60+.40*rk_(seed+i),shade=.16)
        if i in moss: u=nm(UZ-n*(UZ@n)); k=nm(n*.75+UZ*.65); flat(s,geo.crag((w*.80,L*.62,h*.55),seed+i*7+3,18,2),p+n*h*.62+UZ*L*.32,geo.frame(k),'moss',Wt,shade=.25)
def plait(s,path,r,W,col,turns,m=34,n=5,seed=0):
    P=spline(path,m); T,B,N=frames(P); t=np.linspace(0,1,m); rr=np.interp(t,np.linspace(0,1,len(r)),r)
    for k in range(3): a=2*np.pi*(k/3+t*turns); X=P+B*(np.sin(a)*rr*.62)[:,None]+N*(np.sin(2*a)*rr*.30)[:,None]; hlock(s,X,rr*.62,W,col,None,n,m,1.,1.,seed=seed+k,root=1.)
def gaia():
    s=human('gaia','sports_male_01','male_adult_07',bodybuild(1.52,1.26,1.20,1.34,.85),.10,1.05); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(5); SK=(.60,.39,.28); HC=(.055,.030,.020)
    s.keepmask=fg.P[:,2]>.98; bp=tone(s,'body',SK,1.7); creases(bp,.8,(.60,.46,.42)); bp.save(86); p=tone(s,'head',SK,1.4); scalp(p,s,(.075,.050,.040)); eyes(p,s,(.05,.03,.03),.60,.45); brows(p,s,(.07,.045,.035),.0215,.16,.0052,1.,3,.010,.056); x,y,z=[p.pos[...,i] for i in range(3)]; ax=np.abs(x); lip=np.exp(-((z-1.609)/.0085)**2)*(ax<.026)*(y<-.10); bd=sm(1.640,1.612,z-.35*np.maximum(ax-.045,0))*sm(1.548,1.566,z)*sm(.0,-.03,y)+np.exp(-((z-1.6265)/.0055)**2)*(ax<.036)*(y<-.09); p.blend(np.clip(bd-lip*1.4,0,1)*.82,(.085,.058,.045)); p.save(); scowl(s,1.2,.4,.4); H=Scalp(s)
    pants(s,'cloth'); TB=s.limb
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); bandage(s,W,'leather',1.16,1.95,5,nu=22,seed=sd+3,per=3)
        rocks(s,W,[(1.80,0.,.075,.052,.030),(1.52,Q(4),.080,.056,.034),(1.26,0.,.070,.056,.036),(1.34,Q(80),.080,.050,.026),(1.34,Q(-80),.080,.050,.026),(1.66,Q(78),.080,.046,.024),(1.66,Q(-78),.080,.046,.024),(1.45,Q(180),.095,.055,.026),(1.76,Q(180),.070,.046,.022)],C,100+sd*3,(2,)); W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); rocks(s,W2,[(1.01,0.,.060,.056,.030)],{S_+'_Calf':.6,S_+'_Thigh':.4},140+sd)
        for t0 in (1.39,1.67): s.ring(W,t0,.018,'glow',.012,W=C,n=22)
        crystals(s,W.P(1.24,Q(74)*sd if False else Q(70),.020),nm(W.N(1.24,Q(70))+UZ*1.1),[(0,0,.085,.014),(.35,.2,.060,.011),(-.3,.25,.055,.010)],'crystal',C,150+sd)
        ft=J[S_+'_Foot']; tq=J[S_+'_Toe0']; d=nm((tq-ft)*[1,1,0])
        for k,(q,h,L,w,t) in enumerate(((.02,.088,.055,.054,.038),(.085,.062,.052,.060,.034),(.150,.044,.042,.056,.028),(-.055,.055,.040,.046,.040))): flat(s,geo.crag((w,L,t),200+k+sd,13,2),ft*[1,1,0]+d*q+UZ*h,np.stack([np.cross(d,UZ),d,UZ],1),'rock',{S_+'_Foot':1} if k!=2 else {S_+'_Toe0':.8,S_+'_Foot':.2},shade=.2)
    # heavy sleeveless tunic
    bodice(s,'tunic',.013,.93,.24,3000,neck=.088,wr=.003); W=s.torso(1.0,1.50,30,72,4)
    zs=[1.18,1.25,1.33,1.40,1.46]; [lapel(s,'leather',sd,[.004,.010,.030,.052,.066],zs,.030,neck=.082,lift=.008,off=.004) for sd in (1,-1)]
    for i in range(4): z=1.215+.040*i; x=np.interp(z,zs,[.004,.010,.030,.052,.066]); a=x/.13; P=W.P(np.array([z,z+.012,z+.024]),np.array([-a,0,a]),.012); s.tube(P,.0036,'leather',5,W=sw); s.tube(P[::-1]*[-1,1,1],.0036,'leather',5,W=sw)
    P0=dict(thigh=.84)
    for sd,n_ in ((1,'hemL'),(-1,'hemR')): a0,a1=(18,178) if sd>0 else (-178,-18); panel(s,'tunic',a0,a1,1.04,.50,.150,off=.008,amp=.016,nf=7,seed=4+sd,rag=.08,names=[n_],nb=4,nv=18,step=4.8,trim='leather',trimw=.026,tint=dust((1,.9,.8),.8,.4,1.,3),**P0)
    k=len(fg.parts); panel(s,'sash',-20,20,1.04,.34,.165,off=.045,amp=.007,nf=4,seed=2,names=['flapF'],nb=5,trim='gilt',trimw=.013,point=.07,nv=22,step=3.2,**P0); panel(s,'sash',158,202,1.04,.36,.14,off=.030,amp=.010,nf=5,seed=3,names=['flapB'],nb=4,trim='gilt',trimw=.013,point=.05,nv=16,step=4.,**P0)
    p=lastgrid(s,k,'sash')
    for a,b in (((.40,.5),(.55,.28)),((.55,.28),(.70,.5)),((.70,.5),(.55,.72)),((.55,.72),(.40,.5)),((.50,.5),(.62,.5))): gstroke(s,p,22,np.linspace(a,b,6),.013,'glow',h=.005,taper=False)
    s.cinch(.985,1.10,.012); s.belt(.965,1.115,.006,fold=.003,mat='leather',rows=7,n=48); W=s.torso(.94,1.16,14,72,5)
    for i in range(12): a=Q(26+308*i/11.); flat(s,geo.crag((.034,.050,.018),320+i,13,1),W.P(1.040,a,.008),np.stack([np.cross(UZ,nm(W.N(1.04,a)*[1,1,0])),UZ,nm(W.N(1.04,a)*[1,1,0])],1),'rock',BW)
    c=W.P(1.040,0.,.014); flat(s,geo.crag((.066,.056,.026),344,16,2),c,np.stack([V3(1,0,0),UZ,V3(0,-1,0)],1),'rock',BW); flat(s,geo.crystal(.050,.030,3,6,.6),c+V3(0,-.012,0),geo.frame((0,-1,.05)),'crystal',BW,shade=.4)
    # shoulder rocks, moss, crystals
    CR=('crystal','amber')
    for sd in (1,-1):
        A_=J[S_:=('L' if sd>0 else 'R')+'_UpperArm']; S_=S_[0]; W3={S_+'_Clavicle':.6,S_+'_UpperArm':.4}; up=nm(V3(sd*.50,0,1)); F=geo.frame(up); O=A_+up*.080; flat(s,geo.crag((.128,.118,.082),260+sd,20,2),O,F,'rock',W3,shade=.15); flat(s,geo.crag((.100,.098,.050),262+sd,22,2),O+up*.046+V3(-sd*.012,0,0),F,'moss',W3,shade=.25)
        W4=s.limb('arm',sd,.0,1.0,20,36,bridge=5); rocks(s,W4,[(.30,Q(0),.062,.070,.030),(.28,Q(62),.055,.052,.026),(.28,Q(-62),.055,.052,.026)],{S_+'_UpperArm':1},280+sd,(0,))
        big=1. if sd>0 else .8; crystals(s,O+up*.040,nm(up+V3(sd*.25,.35,.15)),[(0,0,.255*big,.034),(.45,.10,.185*big,.027),(-.40,.20,.170*big,.026),(.10,.50,.150*big,.024),(.15,-.45,.120*big,.022),(-.35,-.35,.090*big,.018),(.75,.40,.110*big,.019)],CR[sd<0],W3,20+sd); crystals(s,O+V3(sd*.060,-.070,.010),nm(up*.6+V3(sd*.5,-.8,0)),[(0,0,.085,.016),(.5,.2,.060,.012),(-.4,.3,.055,.011)],CR[sd>0],W3,40+sd)
        for i in range(8): a=i*2.4; r=.03+.008*i; q=O+F@V3(np.cos(a)*r,np.sin(a)*r,.085-.4*r); tw=V3(rs.randn()*.2,rs.randn()*.2,1); s.tube(np.array([q,q+tw*.018,q+tw*.030+[rs.randn()*.012,rs.randn()*.012,0]]),[.0030,.0045,.0006],'moss',4,W=W3)
        # gauntlets
        _,Hn,K,d,a_,o=hand_frame(s,sd); FW={S_+'_Forearm':1}; GW={S_+'_Hand':1}; W=s.limb('arm',sd,1.0,2.0,26,40,bridge=8); t=np.linspace(1.16,1.96,9)[:,None]; A=np.broadcast_to(np.arange(22)/22*2*np.pi,(9,22)); s.sheet(W.P(t,A,.012),'leather',True,W=FW)
        rocks(s,W,[(1.28,Q(0),.072,.066,.040),(1.52,Q(-4),.075,.068,.042),(1.80,Q(4),.070,.064,.038),(1.36,Q(76),.075,.056,.034),(1.68,Q(80),.075,.054,.032),(1.36,Q(-76),.075,.056,.034),(1.68,Q(-80),.075,.054,.032),(1.50,Q(180),.085,.056,.028),(1.80,Q(180),.055,.046,.024)],FW,240+sd*3,(0,3))
        for t0 in (1.40,1.66,1.93): s.ring(W,t0,.022,'glow',.018,W=FW,n=24)
        bd=nm(J[S_+'_Forearm']-Hn); n_=W.N(1.30,0.); crystals(s,W.P(1.36,0.,.035),nm(n_*.8+bd*.9),[(0,0,.145,.022),(.4,.15,.105,.018),(-.4,.1,.095,.017),(.05,.5,.070,.014)],CR[sd<0],FW,60+sd)
        MC=(K[0]+K[3])/2; R=np.stack([a_,d,o],1); flat(s,geo.crag((.062,.058,.028),300+sd,16,2,box=.9),Hn*.40+MC*.60+o*.022,R,'rock',GW,shade=.2); finger_plates(s,sd,'rock',.0150,ov=1.0); flat(s,geo.crystal(.030,.016,5,6,.6),Hn*.40+MC*.60+o*.040,geo.frame(o),CR[sd<0],GW)
        for i in range(4): flat(s,geo.crag((.017,.020,.015),310+i+sd,12,1),K[i]+o*.010,R,'rock',GW)
        # earth marks on the bare arm
        Wa=s.limb('arm',sd,.30,1.15,30,40,.14,0,tree=s.ptree); cracks(s,Wa,.52,1.10,4,6,.0070,'glow',50+sd,.35)
    # moss and cloth round the neck
    P=mantle(s,'sash',46,14,.42,4,nq=10,ng=60,off=.014,amp=.012,nf=9,open_=.86,bk=.016); neckwrap(s,'sash',r=(.076,.128),z=(.022,-.050),K=3,amp=.005,seed=2,nu=48,nv=13,front=.030,bulge=.014)
    W=s.torso(1.1,1.48,24,72,4); th=np.linspace(-.9,.9,9); [flat(s,geo.crystal(.034,.0085,i,6,.4),W.P(1.405-.050*np.cos(q*1.6),q*.62,.012),geo.frame((0,-.35,-1)),'amber' if i%2 else 'crystal',sw,shade=.3) for i,q in enumerate(th)]; s.tube(W.P(1.410-.050*np.cos(np.linspace(-1.1,1.1,16)*1.6),np.linspace(-1.1,1.1,16)*.62,.012),.0040,'leather',5,W=sw)
    # braids tight to the skull, tied at the nape
    hair_mat(s,(1.,1.,1.),.5); tie=H.P(H.dir(180,2),.014)
    for i in range(9):
        az=-72+18*i; el=np.interp(abs(az),*LINE)+3; b=H.dir(az,el); e=H.dir(180,4); om=np.arccos(np.clip(b@e,-1,1)); top=nm(b+e*.0+UZ*.9*np.cos(rad(az))); D=[nm((1-t)**2*b+2*t*(1-t)*top*1.1+t*t*e) for t in np.linspace(0,1,8)]; pth=[H.P(q,.006) for q in D]; plait(s,pth,[.007,.0115,.012,.0115,.010],HW,HC,7,30,5,i*3)
    s.chain('braidB','Head',spline([tie,tie+[0,.040,-.05],tie+[0,.070,-.18],tie+[0,.075,-.33],tie+[0,.070,-.46]],5)); Q0=np.array(s.chains['braidB']['pts']); bw=lambda V:s.cw('braidB',np.clip((tie[2]-V[:,2])/.46,0,1)*4,.4); plait(s,Q0,[.020,.026,.024,.020,.010],bw,HC,6,44,6,40)
    for q in (.10,.62,.93): i=q*(len(Q0)-1); j=int(i); c=lerp(Q0[j],Q0[min(j+1,len(Q0)-1)],i-j); s.lathe([(.020,-.012),(.026,-.008),(.026,.008),(.020,.012)],c,nm(Q0[min(j+1,len(Q0)-1)]-Q0[j]),'gilt',14,W=bw)
    for sd in (1,-1): nm_='braid'+'LR'[sd<0]; p0=H.P(H.dir(sd*88,8),.004); pth=[p0,p0+[sd*.022,-.012,-.06],p0+[sd*.026,-.030,-.16],p0+[sd*.018,-.045,-.26]]; s.chain(nm_,'Head',spline(pth,4)); wf=lambda V,p0=p0,nm_=nm_:s.cw(nm_,np.clip((p0[2]-V[:,2])/.26,0,1)*3,.3); plait(s,pth,[.009,.0115,.010,.007],wf,HC,6,26,5,50); s.lathe([(.008,-.012),(.012,-.008),(.012,.008),(.008,.012)],V3(*pth[3])+[0,.003,.030],(0,0,1),'gilt',10,W=wf)
    # short full beard
    F=fg.F['head']; ht=BVHTree.FromPolygons([tuple(q) for q in fg.P],[tuple(map(int,f)) for f in F]); out=[]
    for i in range(170):
        a=Q(rs.uniform(-78,78)); z0=rs.uniform(1.566,1.622)+.030*(abs(a)/Q(78))**1.5; o=V3(0,-.02,z0); n_=V3(np.sin(a),-np.cos(a),0); h_=ht.ray_cast(Vector(o+n_*.3),Vector(-n_),.4)
        if h_[0] is None: continue
        q=np.array(h_[0]); 
        if abs(q[0])<.030 and abs(z0-1.609)<.012: continue
        L=rs.uniform(.016,.028)*(1.25-.5*abs(a)/1.36); t=np.linspace(0,1,4)[:,None]; e=nm(V3(-q[0]*1.5,-.10,-1)+n_*.35); P=q-n_*.002+n_*(.010*np.sin(t*2.2))+e*L*t; out.append(dict(P=P,N=n_,w=[.012,.016,.013],col=rs.choice([0,1]),flip=rs.randint(2),v0=.30,v1=1.,tint=np.array(HC)*(.8+.7*rs.rand()),W=HW,cup=.1,root=.8))
    for sd in (1,-1):
        for k in range(7): q=ht.ray_cast(Vector((sd*(.004+.005*k),-.4,1.629-.0012*k)),Vector((0,1,0)),.6)[0]; q=np.array(q); t=np.linspace(0,1,4)[:,None]; out.append(dict(P=q+V3(0,-.003,0)+V3(sd*.85,.10,-.62-.05*k)*.026*t,N=V3(0,-1,.1),w=[.008,.011,.008],col=1,v0=.35,v1=1.,tint=np.array(HC)*.45,W=HW,root=.9))
    s.cards(out); s.finish()
