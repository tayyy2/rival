# Four extra fighters: asura (god of the fist), reaper, berserker, anubis.
from looks_east import *
import wp_copy as WP
Q=rad; V3=lambda *a:np.array(a,float); UZ=V3(0,0,1)
def cross(a,b): return np.cross(a,b)
def shade_normals(fg,P,ref=None):
    key=np.round(ref*1e4).astype(np.int64); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel(); F=np.concatenate([fg.F[n] for n in fg.F if n!='opacity']); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros((inv.max()+1,3)); [np.add.at(N,inv[F[:,i]],fn) for i in range(3)]; N=nm(N+1e-12)[inv]; return N if (N*fg.N).sum()>0 else -N
def g2(a,ca,ra,b,cb,rb,p=2.): return np.exp(-(((a-ca)/ra)**2+((b-cb)/rb)**2)**(p/2))
def bodybuild(arm=1.22,neck=1.16,legs=1.10,forearm=1.10,k=1.):
    """Sculpts a heroic physique into the scanned body before anything is fitted to it."""
    def f(fg):
        P0=fg.P.copy(); C0=shade_normals(fg,P0,P0); WP.muscle(fg,arm,neck,legs,forearm=forearm); P=fg.P; x=np.abs(P[:,0]); z=P[:,2]; w=1-np.clip(fg.grp(['UpperArm','Forearm','Hand','Finger']),0,1); fr=sm(.15,-.45,C0[:,1]); bk=sm(-.15,.45,C0[:,1]); h=0
        h=h+fr*w*(.026*g2(x,.082,.080,z,1.362,.060,3.)-.006*g2(x,0,.012,z,1.35,.07)-.008*g2(x,.085,.07,z,1.292,.014))
        for z0,a in ((1.247,.010),(1.187,.011),(1.128,.010),(1.075,.006)): h=h+fr*w*a*g2(x,.033,.024,z,z0,.024,3.)
        h=h-fr*w*(.004*g2(x,0,.008,z,1.16,.10)+.004*g2(x,.066,.008,z,1.16,.09))+w*fr*.006*g2(x,.108,.026,z,1.13,.060)
        for i in range(3): h=h+w*.006*g2(x-.25*(z-1.26),.128,.020,z,1.285-.036*i,.013)
        h=h+bk*w*(.022*g2(x,.115,.060,z,1.300,.085,3.)+.012*g2(x,.055,.045,z,1.43,.06)+.009*g2(x,.030,.020,z,1.12,.12)-.007*g2(x,0,.012,z,1.25,.2)); h=h+w*sm(.3,.8,C0[:,2])*.016*g2(x,.085,.045,z,1.475,.05)
        P=P+C0*(k*h)[:,None]; P=P*[1,1,1]; fg.P=P; C1=shade_normals(fg,P,P0); fg.N=nm(fg.N+(C1-C0)*1.15); WP.rekd(fg)
    return f
def skin_tone(s,part,col,contrast=1.35,keep=None,q=88):
    p=s.paint(part); b=p.blur(p.img*p.ok[...,None],14)/np.maximum(p.blur(p.ok*1.,14),1e-3)[...,None]; b=np.clip(b,0,1); img=np.clip(b+(p.img-b)*contrast,0,1)*np.asarray(col); m=(p.ok if keep is None else p.ok&~keep(p)); p.img=np.where(m[...,None],img,p.img); return p
def creases(p,k=1.,col=(.52,.40,.38)):
    """Painted shadows between the muscle groups."""
    x=np.abs(p.pos[...,0]); y=p.pos[...,1]; z=p.pos[...,2]; f=sm(.15,-.35,p.nor[...,1]); b=sm(-.15,.35,p.nor[...,1]); m=0
    m=np.maximum(m,f*np.exp(-((z-1.300-.10*np.maximum(x-.085,0)-.05*np.maximum(.05-x,0))/.010)**2)*sm(.010,.035,x)*sm(.165,.135,x)); m=np.maximum(m,.8*f*np.exp(-(x/.006)**2)*sm(1.045,1.08,z)*sm(1.43,1.40,z))
    for z0 in (1.218,1.157,1.100): m=np.maximum(m,.75*f*np.exp(-((z-z0-.10*x)/.006)**2)*sm(.066,.052,x))
    m=np.maximum(m,.65*f*np.exp(-((x-.066-.05*(z-1.16))/.008)**2)*sm(1.05,1.08,z)*sm(1.27,1.24,z)); m=np.maximum(m,.6*b*np.exp(-(x/.009)**2)*sm(1.0,1.05,z)*sm(1.48,1.42,z)); m=np.maximum(m,.5*b*np.exp(-((z-1.33+.5*(x-.10))/.012)**2)*sm(.05,.08,x)*sm(.17,.15,x)); p.mul(np.clip(m,0,1)*k,col)
def polar_plate(s,W,a0,da,z0,z1,h0,h1,mat,trim,prof=((0,.5,.78,1),(.86,1.,.74,.04)),nv=7,nu=7,crease=.004,Wt=None,**k):
    """Petal-shaped plate hanging on a wrap around angle a0."""
    p=np.linspace(0,1,nv)[:,None]; q=np.linspace(-1,1,nu); wd=np.interp(p,*prof); A=a0+q*da*wd; T=lerp(z0,z1,p); H=lerp(h0,h1,p**1.2)+crease*np.exp(-(q/.16)**2); G=W.P(T,A,H); s.plate(G,mat,.004,trim=trim,tr=.0026,ref=W.D(T,A),W=Wt or 'rigid',**k); return G
def thighmix(s,k=.7):
    def f(P): X=np.zeros((len(P),len(s.f.names))); X[:,s.f.bi['Pelvis']]=1; return legmix(s,P,X,k)
    return f
def hand_frame(s,sd):
    S_='L' if sd>0 else 'R'; J=s.J; H=J[S_+'_Hand']; K=[J[f'{S_}_Finger{i}'] for i in (1,2,3,4)]; M=K[1]; d=nm(M-H); a=nm((K[0]-K[3])-d*((K[0]-K[3])@d)); pr=J[f'{S_}_Finger22']-J[f'{S_}_Finger2']; pr=nm(pr)-d; pr=nm(pr-d*(pr@d)); o=nm(np.cross(d,a)); o=o*(-np.sign(o@pr)); return S_,H,K,d,a,o
def finger_plates(s,sd,mat,r=.0115,trim=None,claw=0.,clawmat=None,thumb=True,ov=1.10):
    """Overlapping plates on the backs of the finger bones; they follow the closing fist."""
    S_,H,K,d,a,o=hand_frame(s,sd); J=s.J
    for i in ((0,1,2,3,4) if thumb else (1,2,3,4)):
        N_=[f'{S_}_Finger{i}',f'{S_}_Finger{i}1',f'{S_}_Finger{i}2']; P=[J[n] for n in N_]; P.append(P[2]+(P[2]-P[1])*(1.05 if i else 1.1)); rr=r*(1.15 if i==0 else .92 if i==4 else 1.)
        for k in range(3):
            if i==0 and k==0: continue
            A,B=P[k],P[k+1]; e=nm(B-A); up=o if i else nm(np.cross(e,nm(J[S_+'_Finger1']-J[S_+'_Finger4']))); up=nm(up-e*(up@e)); 
            if i==0: up=up*np.sign(up@(o+a*.8)) 
            v=np.cross(e,up); p=np.linspace(-.12 if k else .05,ov,3)[:,None]; q=np.linspace(-1,1,5)*rad(82); R=rr*(1.0-.10*p)+.0015*(k==0); G=A+(B-A)*p[...,None]+(up*np.cos(q)[None,:,None]+v*np.sin(q)[None,:,None])*R[...,None]; s.plate(G,mat,.002,bev=.0008,W={N_[k]:1},ref=up*np.cos(q)[None,:,None]+v*np.sin(q)[None,:,None]+0*G)
            if k==2 and claw:
                x=np.linspace(0,1,8); C=A+(B-A)*.35+np.outer(x*claw,e)+up*(rr*.75)-np.outer(x**2*claw*.30,up); s.tube(C,np.interp(x,[0,.3,1],[rr*.80,rr*.62,.0006]),clawmat or mat,7,W={N_[k]:1},up=up,wx=.8,wy=1.)
def rope(s,C,r,mat,W,strands=3,turns=22,n=7,m=260,loop=True,ghost=False,tint=None):
    """Thick twisted rope along a path."""
    P=spline(np.r_[C,C[:1]] if loop else C,m); T,B,N=frames(P,(0,0,1)) if loop else frames(P); t=np.linspace(0,1,m)
    for k in range(strands):
        a=2*np.pi*(k/strands+t*turns); X=P+B*(np.cos(a)*r*.56)[:,None]+N*(np.sin(a)*r*.56)[:,None]; s.tube(X,r*.56,mat,n,W=W,loop=False,caps=not loop,ghost=ghost,tint=tint)
def flame(s,O,d,side,up,L,w,mat,W,curve=.18,th=.30,m=7,ph=0.):
    """Curling flame tongue: S-shaped blade."""
    x=np.linspace(0,1,m); P=O+np.outer(x*L,d)+np.outer(np.sin(x*np.pi*1.5+ph)*curve*L*x**.6,side); s.blade(P,w*np.interp(x,[0,.18,.42,.75,1],[.55,1.,.86,.40,.02]),mat,up,th,W=W); return P
def almond(s,K,el,a,w,h,mat,W,off=.002,m=14,vertical=True,lw=.0022):
    t=np.linspace(0,2*np.pi,m*2+1); x=np.sign(np.sin(t))*np.abs(np.sin(t))**1.3*h; y=np.cos(t)*w; r=.095; E=el+(y if vertical else x)/r; A=a+(x if vertical else y)/r/np.cos(el); P,N=K.P(E,A,off),K.N(E,A); s.tube(P,lw,mat,5,W=W,loop=True); return P
def sculpt(s,f,V,F,R,O,mat,W,scale=1.,tint=None,crease=46,**k):
    """Places an SDF mesh (axes = columns of R); normals from the field, box UVs."""
    G=nm(np.stack([(f(V+e)-f(V-e)) for e in np.eye(3)*.0012],1)+1e-12); X=(V*scale)@np.asarray(R).T+O; N=G@np.asarray(R).T; fn=np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]); F=F if (fn*N[F[:,0]]).sum()>0 else F[:,::-1]; ax=np.abs(G).argmax(1)[:,None]; U=V*scale; uv=np.where(ax==0,U[:,[1,2]],np.where(ax==1,U[:,[0,2]],U[:,[0,1]])); return s.emit(mat,X,F,N,uv,W,tint=tint,**k)
class New(East):
    """East with leaner trims and skin marks projected onto the real body."""
    trimmin=16
    def blade(s,P,w,mat,up,th=.18,W='rigid',**k): return super().blade(P,w,mat,up,th,W,**{'caps':False,**k})
    def tube(s,P,r,mat,n=8,W='skin',up=None,wx=1.,wy=1.,loop=False,**k): return super().tube(P,r,mat,3 if n==4 and loop else n,W,up,wx,wy,loop,**k)
    def skintree(s):
        if not hasattr(s,'_sk'): F=np.concatenate([s.f.F['body'],s.f.F['head']]); s._sk=BVHTree.FromPolygons([tuple(p) for p in s.f.P],[tuple(map(int,x)) for x in F])
        return s._sk
    def mark(s,P,N,w,mat='glow',h=.0021,cols=2,step=.0075,W=None,taper=True,loop=False):
        """Painted stroke that hugs the skin: every vertex is dropped onto the body mesh."""
        P=np.asarray(P,float); L=np.linalg.norm(np.diff(P,axis=0),axis=1).sum(); m=max(4,int(L/step)); u=np.linspace(0,1,len(P)); N=np.stack([np.interp(np.linspace(0,1,m),u,np.asarray(N)[:,i]) for i in range(3)],1); P=spline(P,m); T=nm(np.gradient(P,axis=0)); B=nm(np.cross(nm(N),T)); q=np.linspace(-.5,.5,cols); ww=w*(np.sin(np.linspace(.10,np.pi-.10,m))**.6 if taper else np.ones(m)); G=P[:,None]+B[:,None]*(q[None]*ww[:,None])[...,None]; NN=np.repeat(nm(N)[:,None],cols,1); t=s.skintree(); ok=np.ones(m,bool)
        for i in range(m):
            for j in range(cols):
                x=t.ray_cast(Vector(G[i,j]+NN[i,j]*.05),Vector(-NN[i,j]),.10)
                if x[0] is None: ok[i]=False
                else: G[i,j]=np.array(x[0])+NN[i,j]*h
        if ok.sum()<4: return
        s.sheet(G[ok],mat,False,NN[ok],W=W or 'skin',smooth=0,ao=1.)
def inkmark(s,W,t0,a0,pts,w,scale,axis=1.,**k):
    pts=np.asarray(pts,float)*scale; r=float(W.rad(np.array([t0]),np.array([a0]))[0]); t=t0+pts[:,1]/axis; a=a0+pts[:,0]/r; ok=(t>W.ts[0])&(t<W.ts[-1])
    if ok.sum()>3: s.mark(W.P(t[ok],a[ok],0.),W.N(t[ok],a[ok]),w,**k)
def lid(s,W,z,h,W0,mat,Wt,n=48,z1=None):
    """Closes the gap between a belt and the body above it."""
    a=np.arange(n)/n*2*np.pi; A=np.broadcast_to(a,(3,n)); z1=z+.012 if z1 is None else z1; G=np.stack([W.P(np.full(n,z-.006),a,h-.001),(W.P(np.full(n,z+.004),a,h)+W0.P(np.full(n,z1),a,.004))/2,W0.P(np.full(n,z1),a,-.012)]); s.sheet(G,mat,True,np.array([0,0,1.]),W=Wt,tint=(.6,.6,.6))
# ---- asura ---------------------------------------------------------------------------------------
def asura():
    WP.PREP[0]=bodybuild(1.27,1.20,1.10,1.12,1.15); s=New('asura','sports_male_01'); WP.PREP[0]=None
    J=s.J; b=s.f.bi; nk=J['Neck']; HW={'Head':1}; SW={'Spine2':1}; fg=s.f; s.noopacity=True; sw=spinew(s)
    BR=np.array([.56,.425,.355])
    # skin: dark bronze, deep creases
    s.keepmask=(fg.P[:,2]>.98)|(fg.grp(['Hand','Finger'])>.3); bp=skin_tone(s,'body',BR,1.7); creases(bp,.95); bp.blend(sm(1.085,1.060,bp.pos[...,2]),(.10,.075,.06)); bp.save(88)
    p=skin_tone(s,'head',BR,1.45,keep=lambda p:(np.arange(p.h)[:,None]<p.h//6)&(np.arange(p.w)[None]<p.w//3)); x,y,z=[p.pos[...,i] for i in range(3)]; ax=np.abs(x); E=uvpoint(fg,.569,.7125)[0]; M=uvpoint(fg,.5,.592)[0]; f=y<E[1]+.05
    skin=np.median(p.img[p.ok&(ax<.03)&(np.abs(z-1.742)<.008)&(y<-.06)],0); bd=sm(1.640,1.612,z)*sm(1.548,1.566,z)*sm(.0,-.03,y)+np.exp(-((z-1.6265)/.0055)**2)*(ax<.036)*(y<-.09); lip=np.exp(-((z-1.609)/.0085)**2)*(ax<.026)*(y<-.10); p.blend(np.clip(bd-lip*1.4,0,1)*.80,skin*.92); 
    sc=sm(-4,6,np.degrees(np.arctan2(z-1.674,np.hypot(x,y+.028)))-np.interp(np.degrees(np.arctan2(ax,-(y+.028))),[0,30,50,62,75,95,115,140,180],[46,44,36,20,4,2,-22,-44,-48])); p.blend(sc,(.045,.035,.035))
    d=((ax-E[0])/.022)**2+((z-E[2]-.001)/.010)**2; p.blend(np.exp(-((d-1.)/.55)**2)*f*(z>E[2]-.006)*.75,(.05,.03,.03)); p.mul(np.exp(-(((ax-.034)/.026)**2+((z-1.676)/.014)**2))*f*.55,(.5,.36,.34)); brows(p,s,(.05,.035,.03),.0215,.22,.0046,1.,3,.009,.056); nl=np.exp(-((ax-.020-.55*(1.655-z))/.0035)**2)*sm(1.612,1.622,z)*sm(1.660,1.648,z)*f; p.mul(nl*.55,(.45,.33,.30)); p.save(); scowl(s,1.7,.45,.7)
    # legs: loose trousers gathered into greaves
    trousers(s,'cloth',[.02,.2,.5,.85,1.10,1.26],[.004,.014,.024,.032,.030,.004],amp=.012,seed=6,nt=20,na=28); shellpart(s,'cloth',lambda V:(V[:,2]>.72)&(V[:,2]<1.02)&(s.armw(s.WP)<.4),.006,8,800); boots(s,'leather','leather',top=.20)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); C={S_+'_Calf':1}; t=np.linspace(1.14,1.96,9)[:,None]; A=np.broadcast_to(np.arange(30)/30*2*np.pi,(9,30)); s.sheet(W.P(t,A,smp(t,[1.14,1.2,1.5,1.8,1.96],[.010,.006,.005,.004,.010])),'leather',True,W=C)
        for t0,t1,h in ((1.62,1.95,.010),(1.40,1.70,.011),(1.17,1.48,.012)): lame(s,W,t1,t0,Q(-100),Q(100),'plate' if t0==1.40 else 'bronze',h,h+.006,5,13,'gilt',point=-.06,crease=.012,Wt=C,tr=.0030)
        for t0 in (1.30,1.58): s.ring(W,t0,.012,'glow',.0100,W=C)
        for t0 in (1.27,1.88): s.ring(W,t0,.022,'gilt',.012,W=C,n=22)
        W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); lame(s,W2,1.13,.88,Q(-58),Q(58),'plate',.012,.018,7,13,'gilt',round_=.2,point=-.05,dome=.016,crease=.006,Wt={S_+'_Calf':.75,S_+'_Thigh':.25},tr=.0032); c=W2.P(1.02,0.,.036); n_=W2.N(1.02,0.); s.lathe([(.0001,.012),(.010,.009),(.015,0)],c,n_,'glow',14,W={S_+'_Calf':.75,S_+'_Thigh':.25}); s.lathe([(.014,-.004),(.020,.006),(.026,.004),(.029,-.008)],c,n_,'gilt',18,W={S_+'_Calf':.75,S_+'_Thigh':.25})
        # armoured feet
        ft=s.outer(); A0=J['L_Foot']*[sd,1,1]; B0=J['L_Toe0']*[sd,1,1]; dr=nm((B0-A0)*[1,1,0]); sv=V3(-dr[1],dr[0],0)
        for k in range(5):
            y_=lerp(.028,.150,k/4.); G=[]
            for u_ in np.linspace(-.016,.024,3):
                row=[]
                for v_ in np.linspace(-1,1,9):
                    q_=A0*[1,1,0]+dr*(y_+u_)+sv*v_*np.interp(y_+u_,[0,.06,.11,.18],[.040,.046,.050,.040]); h=ft.ray_cast(Vector((*q_[:2],.30)),Vector((0,0,-1)),.4); row.append([*q_[:2],max(.022,(h[0][2] if h[0] is not None else .02))+.004+.004*(u_+.016)/.04])
                G.append(row)
            G=np.array(G); G[:,:,2]=(G[:,:,2]+np.maximum(G[:,:,2],np.roll(G[:,:,2],0,1)))/2; s.plate(G,'bronze',.004,trim='gilt' if k%2==0 else None,tr=.0024,W={S_+'_Foot':1} if k<3 else {S_+'_Toe0':.7,S_+'_Foot':.3},ref=UZ+0*G)
    # war skirt: cloth, petals of bronze, twisted rope of the storm
    trim='gilt'
    panel(s,'cloth2',24,176,1.02,.40,.155,off=.006,amp=.018,nf=7,seed=4,rag=.10,names=['hemL1','hemL2'],nb=4,nv=19,thigh=.84,step=4.8,tint=dust((1,.9,.8),.62,.40,1.0,3)); panel(s,'cloth2',-176,-24,1.02,.40,.155,off=.006,amp=.018,nf=7,seed=9,rag=.10,names=['hemR2','hemR1'],nb=4,nv=19,thigh=.84,step=4.8,tint=dust((1,.9,.8),.62,.40,1.0,5))
    panel(s,'sash',-17,17,1.03,.26,.170,off=.050,amp=.007,nf=5,seed=2,names=['flapF'],nb=5,thigh=.85,trim='gilt',trimw=.012,point=.09,nv=24,step=3.)
    s.cinch(.985,1.10,.006)
    W=s.torso(.70,1.06,18,72,6,gap=.40); tw=thighmix(s,.72)
    for row,(n_,z0,L,h0,ph) in enumerate(((9,.955,.235,.010,.5),(9,1.010,.165,.020,0.))):
        for i in range(n_):
            a=(i+ph)/n_*2*np.pi; am=(a+np.pi)%(2*np.pi)-np.pi
            if abs(am)<Q(20) and row==0: continue
            G=polar_plate(s,W,a,np.pi/n_*1.10,z0,max(z0-L,.705),h0,h0+.022,'bronze' if row==0 else 'plate','gilt',Wt=tw,crease=.007,nv=5)
            N_=gridN(G); N_=N_*np.sign((N_*(G-[0,0,G[...,2].mean()])).sum()); s.lathe([(.0001,.007),(.007,.005),(.010,0)],G[3,3]+N_[3,3]*.002,N_[3,3],'glow' if row else 'gilt',10,W=tw)
    s.belt(.990,1.095,.002,fold=.003,mat='leather',rows=6,n=48)
    W=s.torso(.94,1.14,14,72,5); lid(s,W,1.090,.000,s.torso(1.0,1.2,10,72,1,tree=s.ptree),'leather',sw,z1=1.122); an=np.linspace(0,2*np.pi,48,endpoint=False); rp=W.P(1.046-.022*np.cos(an),an,.010); rope(s,rp,.024,'sash',{'Pelvis':.6,'Spine':.4},3,20,4,140)
    cP=W.P(1.018,0.,.060); cN=nm(W.N(1.018,0.)*[0,1,.3]); BW={'Pelvis':.8,'Spine':.2}; s.lathe([(.0001,.018),(.020,.015),(.027,.006),(.029,.0)],cP,cN,'glow',22,W=BW); s.lathe([(.028,-.004),(.032,.012),(.040,.014),(.046,.006),(.060,.007),(.066,.012),(.071,.004),(.072,-.02)],cP,cN,'bronze',30,W=BW)
    for i in range(12): an_=i/12*2*np.pi; r_=np.cos(an_)*V3(1,0,0)+np.sin(an_)*np.cross(cN,V3(1,0,0))*-1; flame(s,cP+r_*.066+cN*.004,r_,np.cross(cN,r_),cN,.036 if i%2 else .050,.013,'gilt',BW,.16)
    k0=W.P(1.02,Q(-52),.045); s.tube(np.array([k0+[-.026,.012,.016],k0+[0,-.012,0],k0+[.024,-.006,-.016]]),[.020,.032,.020],'sash',9,W=BW)
    for sd,l in ((1,.50),(-1,.42)): ribbon_tail(s,'sashA','Pelvis',[k0+[sd*.012,-.010,-.02],k0+[sd*.022-.01,-.050,-.16],k0+[sd*.034-.02,-.075,-.32],k0+[sd*.040-.03,-.085,-l]],[.036,.050,.058,.050],'sash',seed=6+sd,nb=4,rag=.05,nv=16,nu=5,use='sashA' if sd<0 else None)
    # gauntlets: flared cuff, flame fins, glowing seams, knuckle block
    for sd in (1,-1):
        S_,H,K,d,a,o=hand_frame(s,sd); FW={S_+'_Forearm':1}; GW={S_+'_Hand':1}; W=s.limb('arm',sd,1.0,2.0,26,40,bridge=8)
        t=np.linspace(1.10,1.99,17)[:,None]; A=np.broadcast_to(np.arange(32)/32*2*np.pi,(17,32)); hh=smp(t,[1.10,1.13,1.30,1.55,1.75,1.90,1.99],[.044,.038,.026,.021,.025,.033,.037]); s.sheet(W.P(t,A,hh),'plate',True,W=FW); s.sheet(np.stack([W.P(1.10,A[0],.044),W.P(1.105,A[0],.004)]),'plate',True,ref=-(d+0*W.P(np.full((2,32),1.1),A[:2],0)),W=FW,tint=(.35,.35,.35))
        for t0,t1,h0,h1 in ((1.70,1.98,.030,.048),(1.40,1.78,.028,.045),(1.12,1.50,.031,.056)): lame(s,W,t1,t0,Q(-100),Q(112),'plate' if t0==1.40 else 'bronze',h0,h1,5,17,'gilt',point=-.05,crease=.009,Wt=FW,tr=.0032,th=.005)
        for t0,h0 in ((1.115,.045),(1.955,.039)): P_,N_=W.P(np.full(27,t0),np.linspace(0,2*np.pi,27),h0),None; s.tube(P_,.0062,'gilt',5,W=FW,loop=True)
        for t0,h0 in ((1.20,.0335),(1.60,.0245),(1.86,.0330)): s.ring(W,t0,.016,'glow',h0,W=FW)
        for a0 in (Q(-48),Q(48),Q(180)): x=np.linspace(1.16,1.93,10); s.strap(W,x,np.full(10,a0),.011,'glow',.034 if a0==Q(180) else .050,n=12,cols=2,W=FW)
        for a0,L_ in ((0.,.150),(Q(-34),.105),(Q(34),.105)): # flame fins sweep back past the elbow
            O=W.P(1.42,a0,.042); n_=W.N(1.42,a0); bd=nm(J[S_+'_Forearm']-H); flame(s,O,nm(bd*.92+n_*.50),n_,np.cross(bd,n_),L_,.030,'bronze',FW,.10,.22,12)
        # hand: leather glove, plated fingers, sculpted knuckle guard
        finger_plates(s,sd,'gilt',.0128)
        MC=(K[0]+K[3])/2; R=np.stack([a,d,o],1); hw=np.linalg.norm(K[0]-K[3])/2
        def sdf(P):
            q=WP.box_(P,(0,-.030,.020),(hw+.012,.040,.013),.012); q=WP.sU(q,WP.box_(P,(0,.022,.006),(hw+.016,.022,.026),.012),.014); q=WP.sS(q,WP.cap_(P,(-.09,.000,.040),(.09,.000,.040),.0035),.004)
            for i in range(4): x0=lerp(-hw,hw,i/3.); q=WP.sU(q,WP.cap_(P,(x0,.026,.012),(x0,.050,.008),.0155,.0125),.004); q=WP.sU(q,WP.cap_(P,(x0,.052,.008),(x0,.066,.007),.0095,.0030),.004); q=WP.sS(q,WP.cap_(P,(x0+hw/3.,.02,.034),(x0+hw/3.,.06,.020),.0025),.003) if i<3 else q
            return WP.sS(q,WP.box_(P,(0,-.02,-.004),(hw+.004,.060,.0085),.004),.003)
        V,F,_=WP.iso(sdf,(-hw-.05,-.09,-.05),(hw+.05,.09,.07),.0034,1050,name='knuckle'); sculpt(s,sdf,V,F,R,MC,'gilt',GW,1.18)
        for x0 in (-hw*.52,0,hw*.52): s.tube(np.array([[x0,-.062,.0345],[x0,-.03,.0355],[x0,-.006,.0345]])*1.18@R.T+MC,.0040,'glow',6,W=GW)
        s.lathe([(.0001,.010),(.009,.008),(.013,0)],V3(0,-.042,.041)@R.T+MC,o,'glow',14,W=GW); s.lathe([(.012,-.004),(.0165,.005),(.021,.003),(.023,-.005)],V3(0,-.042,.041)@R.T+MC,o,'gilt',18,W=GW)
        W3=s.limb('arm',sd,.30,.80,12,32,bridge=5) # armlet with flame crest
        AW={S_+'_UpperArm':1}; 
        for t0,w_,m_ in ((.50,.030,'bronze'),(.455,.008,'gilt'),(.545,.008,'gilt')): s.ring(W3,t0,w_,m_,.004 if m_=='bronze' else .007,W=AW,n=24)
        for a0,L_ in ((0,.060),(Q(-30),.042),(Q(30),.042)): O=W3.P(.47,a0,.006); n_=W3.N(.47,a0); u_=nm(J[S_+'_UpperArm']-J[S_+'_Forearm']); flame(s,O,nm(u_+n_*.18),np.cross(u_,n_),n_,L_,.017,'gilt',AW,.12)
        c=W3.P(.50,0.,.008); s.lathe([(.0001,.009),(.009,.007),(.013,0)],c,W3.N(.50,0.),'glow',14,W=AW)
        for i,(t0,a0) in enumerate(((.12,Q(20)),(.22,Q(-60)),(.72,Q(30)),(.86,Q(-50)))): Wa=s.limb('arm',sd,-.05,1.12,24,48,.14,0,tree=s.ptree) if i==0 else Wa; inkmark(s,Wa,t0,a0,curl(30,1.35,1.,1 if i%2 else -1),.0085,.036,axis=.29)
    longgloves(s,'leather',1.96,.0035); s.keepmask=(fg.P[:,2]>.98)&(fg.grp(['Hand','Finger'])<.6)
    # divine marks: a sun on the breastbone and flames climbing over the shoulders
    TW=s.torso(1.08,1.49,56,120,0,tree=s.ptree); an=np.linspace(0,2*np.pi,40); rr=lambda z:.115
    def tmark(x,z,w): a__=np.arctan2(x,.125); s.mark(TW.P(z,a__,0.),TW.N(z,a__),abs(w),taper=w>0)
    zc=1.385; tmark(.030*np.sin(an),zc+.030*np.cos(an),-.0070)
    
    l_=np.linspace(0,1,14); tmark(0*l_,1.345-.200*l_,.0080)
    for sd in (1,-1):
        for z0,L_,w_ in ((1.288,.120,.0120),(1.215,.080,.0100),(1.150,.060,.0085)): tmark(sd*(.012+L_*l_),z0+.030*l_**1.5-.012*np.sin(l_*np.pi),w_)
        for x0,z0,L_,c_ in ((.050,1.410,.110,.016),(.052,1.372,.150,.020),(.060,1.335,.130,.018)): tmark(sd*(x0+L_*.92*l_),z0+L_*.42*l_**1.6+c_*np.sin(l_*5.2),.0135)
        for z0,a0,sc,fl in ((1.40,Q(145),.052,1),(1.30,Q(150),.042,-1),(1.21,Q(158),.032,1)): inkmark(s,TW,z0,sd*a0,curl(34,1.6,1.,fl*sd),.0090,sc,axis=1.)
    tmark2=np.linspace(1.12,1.46,24); P_,N_=s.on(TW,tmark2,np.full(24,np.pi),.0012); s.mark(P_,N_,.009)
    # great beads around the neck
    n=22; q=(np.arange(n)+.5)/n*2*np.pi; zb=1.452-.052*(.5+.5*np.cos(q))**1.5+.022*(.5-.5*np.cos(q)); ot=s.ptree; rd=.112+.016*np.abs(np.sin(q)); Pb=np.stack([np.sin(q)*rd*1.10,nk[1]-np.cos(q)*rd*1.02,np.zeros(n)],1)
    for i in range(n): h=ot.ray_cast(Vector((Pb[i,0],Pb[i,1],1.75 if Pb[i,1]>.05 else 1.56)),Vector((0,0,-1)),.6); Pb[i,2]=h[0][2] if h[0] is not None else 1.45
    Pb[:,2]=(np.roll(Pb[:,2],1)+2*Pb[:,2]+np.roll(Pb[:,2],-1))/4+.012
    ww=weights(fg,Pb,np.zeros((0,2),int),0); ww=(np.roll(ww,1,0)+2*ww+np.roll(ww,-1,0))/4; s.beads_on(Pb,np.array([.0185 if i%4 else .0205 for i in range(n)]),'bead',W=ww,n=8)
    # hair: flaring temple-guardian mane gathered in a burning topknot
    hair_mat(s,(.030,.023,.024),.52); H=Scalp(s); tie=V3(0,.030,1.812); line=[(-170,-34),(-140,-26),(-116,-6),(-96,8),(-74,18),(-52,34),(-28,46),(-8,48),(8,48),(28,46),(52,34),(74,18),(96,8),(116,-6),(140,-26),(170,-34),(180,-36)]
    H.comb(line,tie,56,.052,(.001,.014),1,bulge=.010,v=(1.,.25),m=7); H.comb([(a_,e+7) for a_,e in line],tie,34,.050,(.004,.020),2,bulge=.016,v=(1.,.3),m=7)
    rs=np.random.RandomState(8); out=[]
    for i in range(66): # wild tufts lick back and upwards from the temples and the nape
        sd=1 if i%2 else -1; az=sd*rs.uniform(56,178); el=np.interp(abs(az),[56,100,172],[34,14,-22])+rs.uniform(-6,46); r0=H.dir(az,el); p0=H.P(r0,.004); nn=nm(p0-H.C); t=np.linspace(0,1,7)[:,None]; L=rs.uniform(.045,.105); g=nm(nn*.7+V3(sd*.05,1.0,.10)); u2=nm(V3(-sd*.10,.75,.9)); P=p0+g*(L*(t-.35*t**2))+u2*(L*.80*t**2.1); T_=nm(np.gradient(P,axis=0)); N_=nm(nn-T_*(T_@nn)[:,None]); w_=rs.uniform(.026,.042); out.append(dict(P=P,N=N_,w=[w_*.8,w_,w_*.75,w_*.15],col=rs.choice([1,2,3]),flip=rs.randint(2),tint=np.array([1,1,1])*(.65+.4*rs.rand()),W=HW,cup=.25,root=.45))
    s.cards(out)
    axu=nm(V3(0,.24,1)); s.lathe([(.022,-.016),(.032,-.010),(.029,.006),(.025,.020),(.029,.032),(.036,.038),(.032,.044),(.020,.044)],tie,axu,'gilt',22,W=HW)
    for i in range(7): an_=(i-3)*.46; e=nm(V3(np.sin(an_),-np.cos(an_),0)); flame(s,tie+e*.028+axu*.010,nm(axu+e*.30),np.cross(axu,e),e,.075-.010*abs(i-3),.015,'gilt',HW,.10)
    top=tie+axu*.036; pth=[top,top+[0,.012,.055],top+[0,.040,.120],top+[.004,.095,.170],top+[.008,.170,.190],top+[.012,.250,.175]]; s.chain('plumeT','Head',spline(pth,5)); s.tail('plumeT',pth,[.016,.040,.050,.048,.034,.012],36,.048,4,.024,root=1.2,tips=.45)
    # diadem with the third eye
    K=s.ball(48,96,6,tree=s.ptree); a_=np.linspace(-np.pi,np.pi,42); eb=lambda a:Q(33+4*np.cos(a)-7*(1-np.cos(a))*.5); P,N=K.P(eb(a_),a_,.004),K.N(eb(a_),a_); s.band(P,N,.016,'bronze',.004,W=HW,loop=True,cols=3); 
    for q0 in (-1,1): P2,N2=K.P(eb(a_)+q0*.095,a_,.0065),None; s.tube(P2,.0030,'gilt',4,W=HW,loop=True)
    for i in range(-3,4):
        a0=Q(17*i); O=K.P(eb(a0)+.06,a0,.008); n_=K.N(eb(a0),a0); u_=nm(UZ-n_*(UZ@n_)); flame(s,O,nm(u_+n_*.16),np.cross(u_,n_),n_,.062-.009*abs(i),.019,'gilt',HW,.10,.30)
    for sd in (1,-1): c=K.P(Q(8),sd*Q(97),.012); s.lathe([(.013,-.003),(.020,-.003),(.022,0),(.020,.003),(.013,.003)],c+[0,-.006,-.055],V3(1,.1,0),'gilt',18,W=HW)
    el=Q(20.5); almond(s,K,el,0.,.0165,.0085,'gilt',HW,.0012,lw=.0016); y_=np.linspace(-1,1,12); P,N=K.P(el+y_*.0145/.095,0*y_,.0014),K.N(el+y_*.0145/.095,0*y_); s.band(P,N,.0100*np.cos(y_*1.45),'glow',.0010,W=HW,cols=4)
    # burning halo behind the shoulders
    C=V3(0,.235,1.545); X_,Z_=V3(1,0,0),V3(0,0,1); Y_=V3(0,-1,0); s.lathe([(.272,-.004),(.274,.007),(.290,.011),(.312,.012),(.330,.008),(.334,0),(.330,-.008),(.290,-.011),(.274,-.007),(.272,-.004)],C,Y_,'bronze',56,W=SW,ghost=True); aa=np.linspace(0,2*np.pi,57); cir=lambda r,y=0.:C+np.outer(np.cos(aa),X_)*r+np.outer(np.sin(aa),Z_)*r+Y_*y
    s.tube(cir(.340),.0050,'gilt',5,W=SW,loop=True,ghost=True); s.tube(cir(.268),.0040,'gilt',4,W=SW,loop=True,ghost=True); s.tube(cir(.302,.011),.0040,'glow',5,W=SW,loop=True,ghost=True); s.tube(cir(.246),.0024,'glow',4,W=SW,loop=True,ghost=True)
    for i in range(20):
        q=np.pi/2+i/20*2*np.pi; r_=np.cos(q)*X_+np.sin(q)*Z_; tn=-np.sin(q)*X_+np.cos(q)*Z_; big=i%2==0; k=.80+.38*max(0,np.sin(q)); L_=(.150 if big else .080)*k; sg=1 if np.cos(q)<-1e-6 else -1 if np.cos(q)>1e-6 else 0
        flame(s,C+r_*.338,r_,tn*(sg or 1),Y_,L_,.034 if big else .022,'gilt',SW,.13 if sg else .02,.20,7)
        if big: flame(s,C+r_*.350+Y_*.0045,r_,tn*(sg or 1),Y_,L_*.55,.011,'glow',SW,.13 if sg else .02,.30,6); flame(s,C+r_*.350-Y_*.0045,r_,tn*(sg or 1),Y_,L_*.55,.011,'glow',SW,.13 if sg else .02,.30,6)
        if big: s.lathe([(.0001,.008),(.007,.006),(.010,0)],C+r_*.302+Y_*.011,Y_,'gilt',10,W=SW,ghost=True)
    for i in range(-40,0): s.f.parts[i]['ghost']=True
    # heavenly scarf
    for sd,n_ in ((1,'L'),(-1,'R')): ribbon_tail(s,'scarf'+n_,'Spine2',[[sd*.150,.095,1.475],[sd*.235,.190,1.40],[sd*.300,.250,1.18],[sd*.285,.270,.92],[sd*.330,.300,.62]],[.040,.075,.090,.095,.070],'sash',seed=3+sd,nb=6,rag=.03,nv=30,nu=6,twist=.8,root=.3)
    cl=[[-.150,.095,1.475],[-.10,.118,1.462],[0,.128,1.452],[.10,.118,1.462],[.150,.095,1.475]]; P=spline(cl,18); s.band(P+[0,.012,0],np.tile([0,1,.2],(18,1)),.055,'sash',.006,W=SW,cols=4)
    s.finish()
# ---- reaper --------------------------------------------------------------------------------------
def load_sculpt(n): z=np.load(f'{S}/east/sculpt_{n}.npz'); return z['V'],z['F'],z['N']
def place(s,n,O,R,scale,mat,W,keep=None,tint=None,tris=None,**k):
    V,F,N=load_sculpt(n) if isinstance(n,str) else n
    if keep is not None: F=F[keep(V[F].mean(1))]; u,inv=np.unique(F,return_inverse=True); V,N,F=V[u],N[u],inv.reshape(-1,3)
    R=np.asarray(R,float); X=(V*scale)@R.T+np.asarray(O,float); G=N@R.T; ax=np.abs(N).argmax(1)[:,None]; U=V*scale; uv=np.where(ax==0,U[:,[1,2]],np.where(ax==1,U[:,[0,2]],U[:,[0,1]])); t=tint(V) if callable(tint) else tint
    if np.linalg.det(R)<0: F=F[:,::-1]
    return _emit(s,mat,X,F,G,uv,W,t,k)
def _emit(s,mat,X,F,G,uv,W,t,k): return s.emit(mat,X,F,G,uv,W,tint=t,**k)
def facing(face,up=(0,0,1)): y=-nm(V3(*face)); z=V3(*up); z=nm(z-y*(z@y)); return np.stack([np.cross(y,z),y,z],1)
def chain_links(s,P,r,mat,W,wire=.0028,gap=1.45,seg=8,n=4,ghost=True):
    P=np.asarray(P,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; pt=lambda q:np.array([np.interp(q,L,P[:,i]) for i in range(3)]); k=max(2,int(L[-1]/(r*gap))); a=np.arange(seg+1)/seg*2*np.pi
    for i in range(k):
        q=(i+.5)/k*L[-1]; c=pt(q); d=nm(pt(min(L[-1],q+r*.5))-pt(max(0,q-r*.5))); u=nm(np.cross(d,[.3,.9,.2])); u=np.cross(d,u) if i%2 else u
        s.tube(c+np.outer(np.cos(a)*r,d)+np.outer(np.sin(a)*r*.60,u),wire,mat,n,W=W(c) if callable(W) else W,loop=True,ghost=ghost)
def mantle(s,mat,el0,el1,rag,seed,nq=16,ng=64,off=.014,c=None,amp=.010,nf=11,parent=None,tint=None,g0=0,g1=360,lift=0.,drop=0.,th=True,lim=.42,slope=None,open_=0.,bk=0.):
    """Torn shoulder cape: rays from the chest at falling elevations, laid over everything worn."""
    P,D=WP.mantlefield(s,el0,el1,nq,ng,c=c or (0,.012,1.40),off=off,lim=lim); cl=True; t=np.linspace(0,1,nq)[:,None]; g=np.arange(ng)/ng*2*np.pi; f=fold(g*nf+seed+.6*np.sin(3*t+g*2),1.7)-.5; P=P+D*(amp*2*f*sm(.05,.6,t))[...,None]; P[...,2]-=drop*t**2
    cut=np.clip(ragged(ng,seed,rag)+open_*np.exp(-(np.arctan2(D[-1,:,0],-D[-1,:,1])/.62)**4),0,.86); u=t*(1-cut[None]*sm(.35,1,t)); i=u*(nq-1); i0=np.minimum(i.astype(int),nq-2); w=(i-i0)[...,None]; J_=np.broadcast_to(np.arange(ng),(nq,ng)); P=P[i0,J_]*(1-w)+P[i0+1,J_]*w
    P=P+D*(bk*sm(.2,.8,D[...,1])*sm(0,.25,t))[...,None]; P[...,2]=np.minimum(P[...,2],1.535)
    s.sheet(P,mat,True,D,smooth=6,tint=tint); return P
def reaper():
    s=New('reaper','sports_male_01'); J=s.J; b=s.f.bi; nk=J['Neck']; HW={'Head':1}; fg=s.f; s.noopacity=True; sw=spinew(s); s.headkeep[:]=False; s.keepmask[:]=False
    rob=dust((.86,.88,.95),.42,.15,1.0,2)
    trousers(s,'wrap',[.02,.3,.8,1.2,1.95],[.004,.008,.010,.008,.004],amp=.005,seed=3,nt=18,na=24); boots(s,'leather','leather',top=.20)
    for sd in (1,-1): # bone shin guards
        S_='L' if sd>0 else 'R'; W=s.limb('leg',sd,1.05,1.99,20,32,bridge=5); C={S_+'_Calf':1}; lame(s,W,1.93,1.22,Q(-48),Q(48),'bone',.006,.012,7,9,None,point=-.10,crease=.014,Wt=C)
        for t0 in (1.30,1.75): s.ring(W,t0,.020,'leather',.008,W=C)
    TW=s.torso(1.02,1.47,30,72,4)
    shellpart(s,'wrap',lambda V:(V[:,2]>.80)&(V[:,2]<nk[2]+.03)&(s.armw(s.WP)<.55),.006,8,1500,wr=.002,seed=4)
    # soul flame burning in a black hollow behind the ribs
    hz=np.linspace(1.07,1.455,12)[:,None]; ha=np.linspace(-1,1,17)[None]*Q(62); s.sheet(TW.P(hz,ha*np.ones((12,1)),.0125),'void',False,TW.D(hz*np.ones((1,17)),ha*np.ones((12,1))),W='skin')
    for a0,z0,l,w,cv in ((0,1.150,.245,.052,.10),(.24,1.165,.165,.034,.45),(-.24,1.165,.180,.036,-.45),(.44,1.20,.095,.022,.6),(-.44,1.20,.090,.022,-.6)):
        q=np.linspace(0,1,16)[:,None]; m=np.linspace(-1,1,5)[None]; c=a0+cv*.25*np.sin(q*np.pi*1.5)*q; h=w*np.sin(np.pi*np.clip(q,0,1)**.62)**.9/.13; s.sheet(TW.P(z0+l*q+0*m,c+m*h*.5,.0165+.003*(1-m**2)),'glow',False,TW.D(z0+l*q+0*m,c+m*h),W='skin',ao=1.)
    # ribcage of bone, set into the open robe
    z_=np.linspace(1.115,1.435,12); s.tube(TW.P(z_,0*z_,.028),np.interp(z_,[1.115,1.17,1.40,1.435],[.004,.010,.014,.019]),'bone',8,W=sw,up=(0,-1,0),wx=1.45,wy=.75)
    for sd in (1,-1):
        for i in range(7):
            z0=1.408-.044*i; L=Q(80); u=np.linspace(0,1,16); a=sd*(Q(3)+L*u); z=z0+.040*np.sin(np.pi*np.minimum(u*1.1,1))-.010*u-.055*np.exp(-(u/.25)**2)*(i/6.); P=TW.P(np.clip(z,1.03,1.468),a,.026+.006*np.sin(np.pi*u)-.024*sm(.62,1,u)); s.tube(P,np.interp(u,[0,.08,.5,1],[.0070,.0090,.0100,.0070])*(1-.03*i),'bone',7,W=sw,wx=1.25,wy=.8,up=TW.D(z,a))
    # robe: open over the ribs, floor length, torn
    zs=[1.0,1.15,1.30,1.42]; coat_top(s,'cloth',[.070,.105,.128,.120],zs,.95,(.60,.60),.022,8,2200,.004,seed=6,neck=.085,tint=(.62,.62,.66))
    for sd in (1,-1): lapel(s,'sash',sd,[.078,.114,.136,.128],zs,.024,neck=.088,lift=.008,off=.006)
    for sd in (1,-1): sleeve(s,'cloth',sd,[.25,.6,1.0,1.62],[.016,.034,.060,.095],(.0,.26),.014,3+sd,nt=24,na=40,rag=.42,tint=lambda P:np.clip((1.25-.75*sm(1.30,.95,P[:,2]))[:,None]*np.array([.70,.70,.74]),0,1),lining=False)
    gown(s,'cloth',1.05,.05,.150,['hemF','hemL','hemB','hemR'],5,seed=3,thigh=.62,rag=.30,amp=.024,nf=11,nv=26,nu=64,off=.012,tint=rob)
    panel(s,'cloth2',-150,150,1.04,.42,.130,off=.026,amp=.016,nf=9,seed=8,rag=.30,names=None,nb=4,thigh=.62,step=5.,nv=18,tint=dust((.9,.9,1.),.5,.35,1.,5)) if False else None
    panel(s,'sash',-15,15,1.04,.20,.190,off=.034,amp=.007,nf=4,seed=2,rag=.16,names=['flapF'],nb=5,thigh=.62,nv=24,step=3.,tint=dust((.8,.8,.9),1.0,.2,.9,3))
    s.cinch(1.02,1.10,.010,.08)
    s.belt(1.010,1.085,.004,fold=.004,mat='leather',rows=6,n=48); W=s.torso(.94,1.16,14,72,4); lid(s,W,1.083,.0,s.torso(1.0,1.2,10,72,1,tree=s.ptree),'leather',sw,z1=1.115)
    for z in (1.022,1.074): s.ring(W,z,.010,'iron',.003,n=36,W=sw)
    place(s,'skull_s',W.P(1.050,0.,.022),facing((0,-1,.05)),.62,'bone',{'Pelvis':.6,'Spine':.4},keep=lambda c:c[:,1]<.05)
    for a0 in (Q(-42),Q(44)): place(s,'skull_s',W.P(1.030,a0,.020),facing(W.N(1.03,a0)*[1,1,0]),.42,'bone',{'Pelvis':.8,'Spine':.2},keep=lambda c:c[:,1]<.04)
    # chains
    for a0,a1,dp in ((-88,-14,.115),(14,92,.13),(100,170,.10)): u=np.linspace(0,1,14); P0,P1=W.P(1.035,Q(a0),.020),W.P(1.035,Q(a1),.020); mid=lerp(P0,P1,u[:,None]); A=Q(lerp(a0,a1,u)); P=W.P(1.0*np.ones(14),A,.030)*[1,1,0]+np.outer(1.035-dp*np.sin(np.pi*u)**.8,UZ); P[:,:2]*=(1+.16*np.sin(np.pi*u))[:,None]; chain_links(s,P,.0125,'iron',thighmix(s,.30)(np.array([[a0*.002,0,.93]]))[0] if False else {'Pelvis':1})
    x=np.linspace(0,1,22); W2=s.torso(1.02,1.50,24,72,6); P=W2.P(lerp(1.445,1.10,x),lerp(Q(-52),Q(38),x),.014); chain_links(s,P,.0125,'iron',lambda c:sw_row(s,c))
    # tattered cape on the back, mantle over the shoulders
    capecloth(s,'cape','sash',1.44,.10,.17,.46,3,rag=.42,seed=5,nv=28,nu=29,nb=5,flare=.16,nf=7,amp=.030,off=.016,tint=lambda P:(.10+1.0*np.clip(sm(.95,.28,P[:,2]+.10*noise(P,.12,5)),0,1)**1.6)[:,None]*np.ones(3))
    mantle(s,'cloth2',50,-26,.55,4,open_=.62,bk=.034,off=.024,amp=.013,nf=13,drop=.05,tint=lambda P:np.clip(.55+.6*noise(P,.2,3)[:,None]*.3+.35*sm(1.45,1.20,P[:,2])[:,None],0,1)*np.ones(3))
    # shoulder guards: black iron lames with fangs, a skull on each cap
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W3={S_+'_Clavicle':.6,S_+'_UpperArm':.4}; out,(A,d,u,v)=pauldron(s,sd,'iron','bone',4,1.10,drop=.17,flare=.020,point=.030,crease=.010,over=1.5,base=.120,rise=.006,tr=.0032)
        for k_,g in list(zip((3,2,1,0),out))[:3]:
            c_=lerp(.65,.1,k_/3); FW={S_+'_Clavicle':c_,S_+'_UpperArm':1-c_}
            N_=gridN(g); N_=N_*np.sign((N_*u).sum()); n_=g.shape[1]
            for j in np.linspace(1,n_-2,4).round().astype(int): p0=g[-1,j]-N_[-1,j]*.002; dn=nm(g[-1,j]-g[-2,j]); xx=np.linspace(0,1,5); s.tube(p0+np.outer(xx*.030,dn)+np.outer(xx**2*.010,N_[-1,j])-dn*.006,[.0062,.0058,.0044,.0024,.0004],'bone',5,W=FW)
        f_=nm(V3(sd*.42,-.90,.16)); c=s.J['L_UpperArm']*[sd,1,1]+V3(sd*.022,-.036,.112); place(s,'skull_m',c,facing(f_,(sd*.22,.1,1)),.86,'bone',W3,tint=lambda V:np.clip(.42+.42*sm(.05,-.05,V[:,1])[:,None],0,1)*np.ones(3))
    # neck wound in dark cloth, hood with the skull deep inside
    neckwrap(s,'cloth',r=(.066,.140),z=(.075,-.070),K=4,amp=.009,seed=5,nu=44,nv=15,front=.02,bulge=.03,tint=(.42,.42,.46))
    C0=J['Head']+V3(0,-.024,.082); place(s,'skull',C0,facing((0,-1,-.06)),1.10,'bone',HW,keep=lambda c:c[:,1]<.055,tint=lambda V:(.16+.74*np.exp(-((V[:,2]+.035)/.062)**2)*sm(.01,-.07,V[:,1]))[:,None]*np.array([1.,.98,.95]))
    for sd in (1,-1): e=C0+facing((0,-1,-.06))@(V3(sd*.0265,-.058,-.0055)*1.10); s.lathe([(.0001,.0105),(.0055,.0085),(.0090,.004),(.0098,-.003)],e,(0,-1,-.02),'glow',12,W=HW)
    s.sheet(WPcup(C0),'void',False,np.array([0,-1.,0]),W=HW)
    P=hood(s,'cloth','sash',seed=5,fw=.092,ft=.128,peak=.10,back=.175,front=-.225,bottom=-.225,fat=1.10,rim=True)
    ht=spline([[0,-.02,1.735],[0,.07,1.752],[0,.165,1.725],[.004,.232,1.660],[.010,.262,1.575],[.012,.262,1.500]],22); xx=np.linspace(0,1,22); s.tube(ht,np.interp(xx,[0,.3,.55,.8,1],[.095,.092,.062,.030,.003])*(1+.05*np.sin(xx*38)),'cloth',14,W=HW,tint=(.70,.70,.74))
    # hands: black gloves, plated finger bones ending in claws
    for sd in (1,-1):
        S_,H,K,d,a,o=hand_frame(s,sd); FW={S_+'_Forearm':1}; GW={S_+'_Hand':1}; finger_plates(s,sd,'bone',.0112,claw=.052,ov=1.02); W=s.limb('arm',sd,1.0,2.02,22,32,bridge=6)
        bandage(s,W,'wrap',1.05,1.98,7,nu=24,seed=sd+4,per=4,h=.003,step=.004)
        for q0,l0 in ((-20,1.),(12,1.),(44,.9)): xx=np.linspace(1.22,1.96,9); s.tube(W.P(xx,Q(q0)+0*xx,.014),np.interp(xx,[1.22,1.3,1.6,1.9,1.96],[.004,.0095,.0070,.0095,.0060])*l0,'bone',7,W=FW)
        for t0 in (1.42,1.80): s.ring(W,t0,.014,'iron',.020,W=FW,n=20)
        for i,k in enumerate(K): xx=np.linspace(.12,.98,6)[:,None]; P=H+(k-H)*xx+o*(.0165+.003*np.sin(np.pi*xx)); s.tube(P,[.0050,.0062,.0052,.0052,.0068,.0058],'bone',6,W=GW)
        P=H+np.outer(np.linspace(-1,1,7)*.034,a)+o*np.interp(np.linspace(-1,1,7),[-1,0,1],[.006,.017,.006])[:,None]; s.tube(P,.0085,'bone',7,W=GW)
    longgloves(s,'leather',1.90,.0030); s.finish()
def sw_row(s,c): return np.repeat(spinew(s)(np.asarray(c)[None]),1,0)[0] if False else {'Spine2':.5,'Spine1':.5}
def WPcup(C):
    """Dark bowl behind the skull so no light falls through the hood."""
    a=np.linspace(-np.pi,np.pi,25); r=np.linspace(.02,1,5)[:,None]; return np.stack([C[0]+np.sin(a)*r*.100,C[1]+.075-.03*r**2+0*a,C[2]-.02+np.cos(a)*r*.125],-1)
# ---- berserker -----------------------------------------------------------------------------------
def tufts(s,X,N,G,L,w,W,tint,rs,m=3,lift=.35,cols=(2,3),root=.5,ghost=True):
    """Fur: strand cards rooted at X, leaning into flow G."""
    N=nm(N); G=np.broadcast_to(np.asarray(G,float),X.shape); G=G-N*(G*N).sum(1)[:,None]*.6; G=nm(G+1e-9); out=[]; t=np.linspace(0,1,m)[:,None]
    for i in range(len(X)):
        l=L*(.7+.6*rs.rand()); g=nm(G[i]+rs.randn(3)*.22); d=nm(g+N[i]*lift); P=X[i]-N[i]*.004+d*(l*t)+(g-d)*(l*.6*t**2)+[0,0,0]; k=np.asarray(tint(X[i]) if callable(tint) else tint,float)*(.72+.40*rs.rand()); w_=w*(.75+.5*rs.rand())
        out.append(dict(P=P,N=nm(N[i]+g*.15),w=[w_*.85,w_,w_*.7],col=rs.choice(cols),flip=rs.randint(2),v0=.05,v1=1.,tint=k,W=np.repeat(W[i][None],m,0) if isinstance(W,np.ndarray) else W,cup=.12,root=root))
    s.cards(out,ghost=ghost)
def gridpick(P,N,W,n,rs,lo=0.,hi=1.):
    """Random points of a grid sheet with its normals, weights and downward direction."""
    nv,nu=P.shape[:2]; a=(lo+(hi-lo)*rs.rand(n))*(nv-1.001); b=rs.rand(n)*(nu-1.001); i=a.astype(int); j=b.astype(int); fa=(a-i)[:,None]; fb=(b-j)[:,None]; S=lambda A:(A[i,j]*(1-fb)+A[i,j+1]*fb)*(1-fa)+(A[i+1,j]*(1-fb)+A[i+1,j+1]*fb)*fa; return S(P),S(N),S(W),S(np.gradient(P,axis=0))
def braid(s,path,r,mat,W,turns,n=5,m=46,tint=None,ghost=True):
    """Three-strand plait with a tapering end."""
    P=spline(path,m); T,B,N=frames(P); t=np.linspace(0,1,m); rr=np.interp(t,np.linspace(0,1,len(r)),r)
    for k in range(3): a=2*np.pi*(k/3+t*turns); X=P+B*(np.sin(a)*rr*.62)[:,None]+N*(np.sin(2*a)*rr*.30)[:,None]; s.tube(X,rr*.60,mat,n,W=W(t) if callable(W) else W,ghost=ghost,tint=tint)
from wp_copy import ell,cap_,path_,box_,sU,sS
def wolfhood(P):
    """Wolf head worn as a hood, world coordinates: snout to -y over the brow, cheeks falling beside the face."""
    A=np.c_[np.abs(P[:,0]),P[:,1:]]; x,y,z=A.T; d=ell(A,(0,.018,1.790),(.122,.142,.098)); d=sU(d,ell(A,(.052,-.070,1.800),(.052,.062,.045)),.03)
    d=sU(d,path_(A,[(0,-.09,1.822),(0,-.185,1.803),(0,-.262,1.790)],[.060,.044,.030],.01),.035); d=sU(d,ell(A,(.020,-.225,1.772),(.022,.052,.024)),.015); d=sU(d,ell(A,(0,-.284,1.800),(.018,.013,.013)),.006)
    d=sU(d,path_(A,[(.022,-.128,1.852),(.052,-.118,1.862),(.086,-.078,1.846)],[.012,.016,.012],.01),.012); d=sS(d,ell(A,(.056,-.140,1.834),(.022,.018,.0105)),.006); d=sS(d,cap_(A,(0,-.13,1.870),(0,-.20,1.842),.008,.004),.012)
    d=sS(d,cap_(A,(.016,-.288,1.798),(.010,-.296,1.800),.0055),.003)
    side=ell(A,(0,.030,1.690),(.128,.138,.170)); inn=ell(A,(0,.018,1.695),(.106,.122,.150)); side=np.maximum(side,z-1.80); d=sU(d,side,.03)
    ear=np.maximum(path_(A,[(.070,.020,1.865),(.092,.040,1.930),(.108,.052,1.992)],[.036,.027,.004],.008),-(y-.002+.0*z)); ear=path_(A,[(.070,.020,1.865),(.092,.036,1.930),(.108,.046,1.995)],[.037,.028,.004],.008); ear=sS(ear,path_(A,[(.074,-.018,1.890),(.093,.002,1.935),(.106,.026,1.975)],[.022,.017,.004],.006),.004); d=sU(d,ear,.014)
    d=sS(d,inn,.006); face=np.maximum(np.maximum(y+.035+.35*(1.70-z)*0,z-1.756-.10*np.clip(-y-.10,0,1)),1.40-z); d=sS(d,face,.012); d=np.maximum(d,1.545+.10*np.clip(-y,-.2,1)-z)
    for x0,y0,z0,l,r in ((.027,-.246,1.774,.050,.0092),(.034,-.212,1.768,.022,.0068),(.040,-.186,1.766,.026,.0075),(.047,-.158,1.764,.022,.0070),(.009,-.268,1.774,.014,.0046),(.018,-.262,1.774,.016,.0050)): pass
    return d
TEETH=((.027,-.246,1.778,.056,.0098),(.036,-.212,1.772,.024,.0070),(.042,-.186,1.770,.030,.0080),(.050,-.158,1.768,.024,.0070),(.008,-.270,1.780,.016,.0048),(.018,-.263,1.779,.019,.0054))
def runes(s,W,pts,mat,sc,w,**k):
    G=(((0,0),(0,1)),((0,1),(.5,.7)),((0,.6),(.5,.3))),(((0,0),(0,1)),((0,1),(.5,.5)),((.5,.5),(0,.2))),(((0,0),(0,1)),((0,.5),(.5,1)),((0,.5),(.5,0))),(((.25,0),(.25,1)),((.25,1),(-.05,.65)),((.25,1),(.55,.65))),(((0,0),(0,1)),((.5,0),(.5,1)),((0,.75),(.5,.35)))
    for i,(t0,a0) in enumerate(pts):
        r=float(W.rad(np.array([t0]),np.array([a0]))[0])
        for a,b in G[i%5]: u=np.linspace(0,1,6); x=(lerp(a[0],b[0],u)-.25)*sc; y=(lerp(a[1],b[1],u)-.5)*sc; t=t0-y/.26; an=a0+x/r; s.mark(W.P(t,an,0.),W.N(t,an),w,mat,taper=False,**k)
def rawbin(fg):
    """Moves the images of a grafted head into the binary buffer, where the painter and the writer look for them."""
    g=fg.g
    for im in g.j['images']:
        if '_raw' in im: r=im.pop('_raw'); g.bin=bytes(g.bin)+b'\0'*(-len(g.bin)%4); g.j['bufferViews'].append({'buffer':0,'byteOffset':len(g.bin),'byteLength':len(r)}); im['bufferView']=len(g.j['bufferViews'])-1; g.bin+=r
def berserker():
    def prep(fg): WP.graft_head(fg,'male_adult_20',1.03,(0,.004,.006),zcut=1.50); rawbin(fg); fg.F.pop('opacity',None); bodybuild(1.34,1.24,1.12,1.20,1.1)(fg)
    WP.PREP[0]=prep; s=New('berserker','sports_male_01'); WP.PREP[0]=None; J=s.J; b=s.f.bi; nk=J['Neck']; HW={'Head':1}; SW={'Spine2':1}; fg=s.f; s.noopacity=True; sw=spinew(s); rs=np.random.RandomState(4)
    s.keepmask=(fg.P[:,2]>.98); bp=skin_tone(s,'body',np.array([.96,.86,.80]),1.5); creases(bp,.7,(.62,.48,.45)); x,y,z=[bp.pos[...,i] for i in range(3)]
    for sd,x0,x1,z0,z1 in ((1,.27,.33,1.42,1.30),(1,.30,.35,1.41,1.29),(-1,-.36,-.28,1.40,1.27),(-1,-.47,-.41,1.22,1.12)): q=np.clip(((x-x0)*(x1-x0)+(z-z0)*(z1-z0))/((x1-x0)**2+(z1-z0)**2),0,1); d=np.hypot(x-x0-q*(x1-x0),z-z0-q*(z1-z0))*(1+0*y); bp.blend(np.exp(-(d/.0032)**2)*np.sin(np.pi*np.clip(q*.98+.01,0,1))**.5*(y<.03)*.8,(.80,.50,.44)); bp.mul(np.exp(-((d-.005)/.0025)**2)*(y<.03)*(q>0)*(q<1)*.5,(.6,.4,.38))
    bp.save(86); skin_tone(s,'head',np.array([.92,.80,.73]),1.5).save(); E=J['Head']+V3(.032,-.10,.088); p=darken_eyes(s,.62,(.06,.05,.055),1.25); brows(p,s,(.10,.07,.05),.0215,.22,.0050,1.,3,.009,.056); p.save(); scowl(s,1.7,.5,.7)
    # legs: wool trousers, leg wraps, fur boots
    trousers(s,'cloth',[.02,.2,.5,.85,1.10,1.26],[.004,.014,.024,.030,.026,.004],amp=.012,seed=6,nt=20,na=28); shellpart(s,'cloth',lambda V:(V[:,2]>.72)&(V[:,2]<1.02)&(s.armw(s.WP)<.4),.006,8,800); boots(s,'leather','leather',top=.20)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); bandage(s,W,'hide',1.16,1.62,6,h=.006,nu=20,per=4,seed=3+sd,tint=(.74,.60,.44))
        for q0 in (0,1): x_=np.linspace(1.17,1.60,22); s.strap(W,x_,(x_-1.17)*14*(1 if q0 else -1)+q0*np.pi,.014,'leather',.011,n=22,cols=2,W=C)
        t=np.linspace(1.50,1.97,7)[:,None]; A=np.broadcast_to(np.arange(25)/24*2*np.pi,(7,25)); P=W.P(t,A,smp(t,[1.50,1.56,1.75,1.97],[.012,.024,.024,.018])); s.sheet(P[:,:-1],'hide',True,W=C,tint=(.5,.49,.48)); G=gridN(P); G=G*np.sign((G*W.D(t,A)).sum()); X,N,_,D=gridpick(P,G,np.zeros((7,25,1)),150,rs,0,.95); tufts(s,X,N,D,.075,.046,C,(.62,.60,.60),rs)
        for t0 in (1.64,1.84): s.ring(W,t0,.022,'leather',.026,W=C,n=22)
    # mail shirt with torn hem, player-colour tabard
    s.shirt=shellpart(s,'mail',lambda V:(V[:,2]>.93)&(V[:,2]<nk[2]-.01+.3*(V[:,1]-nk[1]))&((s.armw(s.WP)<.45)|(s.arm_t(V)[0]<.20)),.011,7,2600,wr=.003,seed=5)
    for sd,ns in ((1,['hemL']),(-1,['hemR'])): panel(s,'mail',14 if sd>0 else -178,178 if sd>0 else -14,1.02,.62,.050,off=.006,amp=.012,nf=8,seed=4+sd,rag=.10,names=ns,nb=3,nv=14,thigh=.88,step=5.5,tint=(.85,.85,.88))
    for sd in (1,-1):
        for i,(a0,a1,zb) in enumerate(((24,50,.66),(54,82,.60),(86,116,.60),(120,150,.64))): panel(s,'leather',*( (a0,a1) if sd>0 else (-a1,-a0)),1.02,zb,.060,off=.030,amp=.002,nf=3,seed=i,names=None,nv=8,thigh=.80,step=9.,point=.03,trim='bronze',trimw=.010)
    panel(s,'sash',-16,16,1.03,.34,.120,off=.040,amp=.008,nf=5,seed=2,rag=.10,names=['flapF'],nb=5,thigh=.80,nv=24,step=3.,tint=dust((.9,.85,.8),.75,.32,.7,3))
    s.cinch(.985,1.10,.006); s.belt(.985,1.105,.004,fold=.002,mat='leather',rows=6,n=48); W=s.torso(.94,1.16,14,72,5)
    for z0 in (.994,1.096): s.ring(W,z0,.012,'bronze',.004,n=40,W={'Pelvis':.6,'Spine':.4})
    for i in range(14):
        a0=Q(30+300*i/13.); c=W.P(1.045,a0,.004); s.lathe([(.0001,.010),(.009,.007),(.014,.001),(.015,-.004)],c,W.N(1.045,a0),'bronze',10,W={'Pelvis':.6,'Spine':.4})
    BW={'Pelvis':.7,'Spine':.3}; c=W.P(1.045,0.,.012); s.lathe([(.0001,.012),(.018,.010),(.024,.004),(.030,.012),(.036,.012),(.041,.004),(.050,.006),(.058,.010),(.063,.004),(.064,-.02)],c,(0,-1,.05),'bronze',28,W=BW); an=np.linspace(0,2*np.pi,49); r_=.043+.007*np.sin(an*6); s.tube(c+np.stack([np.sin(an)*r_,-.010-.002*np.cos(an*6),np.cos(an)*r_],1),.0036,'bronze',5,W=BW,loop=True); s.lathe([(.0001,.020),(.010,.017),(.016,.009)],c,(0,-1,.05),'glow',14,W=BW)
    wr=s.torso(1.0,1.50,30,72,6)
    for sd in (1,-1): torso_strap(s,wr,sd,.040,'leather',z_sh=1.470,z_hip=1.12,h=.004+.004*(sd>0))
    # arms: bronze arm rings, bracers with fur, painted runes
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; U={S_+'_UpperArm':1}; FW={S_+'_Forearm':1}; W=s.limb('arm',sd,1.0,2.0,24,36,bridge=8); t=np.linspace(1.42,1.98,9)[:,None]; A=np.broadcast_to(np.arange(28)/28*2*np.pi,(9,28)); s.sheet(W.P(t,A,smp(t,[1.42,1.46,1.7,1.98],[.012,.009,.007,.010])),'leather',True,W=FW)
        for t0,w_ in ((1.44,.014),(1.96,.014)): s.ring(W,t0,w_,'bronze',.011,W=FW,n=24)
        lame(s,W,1.90,1.50,Q(-70),Q(80),'bronze',.012,.014,5,11,'bronze',crease=.006,Wt=FW,tr=.0026)
        for q0 in range(3): c=W.P(1.58+.12*q0,Q(5),.022); s.lathe([(.0001,.020),(.006,.012),(.011,.0)],c,W.N(1.58+.12*q0,Q(5)),'bone',9,W=FW)
        X=[];N=[]; 
        for i in range(70): a0=rs.rand()*2*np.pi; X.append(W.P(1.43,a0,.010)); N.append(W.N(1.43,a0))
        up=nm(J[S_+'_Forearm']-J[S_+'_Hand']); tufts(s,np.array(X),np.array(N),up,.055,.036,FW,(.62,.60,.60),rs)
        W3=s.limb('arm',sd,.10,1.05,24,40,bridge=5,tree=s.ptree); s.ring(W3,.60,.012,'bronze',.004,W=U,n=26); s.ring(W3,.655,.012,'bronze',.004,W=U,n=26); s.ring(W3,.628,.012,'glow',.0025,W=U,n=26)
        runes(s,W3,[(.42,Q(-60)),(.42,Q(-20)),(.42,Q(20)),(.42,Q(60)),(.42,Q(100))],'paint',.052,.0080)
        for t0 in (.29,.55): a_=np.linspace(Q(-90),Q(130),30); s.mark(W3.P(np.full(30,t0),a_,0.),W3.N(np.full(30,t0),a_),.0080,'paint',taper=False)
        for k in range(3): a_=np.linspace(0,1,12); s.mark(W3.P(.76+.20*a_,Q(-50+44*k)+.5*a_,0.),W3.N(.76+.20*a_,Q(-50+44*k)+.5*a_),.013,'paint')
    # war paint across the face
    for sd in (1,-1):
        for z0,z1,x1,w_ in ((1.668,1.650,.078,.013),(1.650,1.628,.074,.009)): u=np.linspace(0,1,14); X=np.stack([sd*(.004+x1*u),-.16+.10*u**2,z0+(z1-z0)*u-.010*np.sin(np.pi*u)*0],1); s.mark(X,np.tile(nm(V3(sd*.35,-1,0)),(14,1)),w_,'paint',taper=True)
    u=np.linspace(0,1,8); s.mark(np.stack([0*u,-.17+0*u,1.742-.085*u],1),np.tile([0,-1.,0],(8,1)),.010,'paint')
    # beard and two plaits
    hair_mat(s,(.62,.60,.585),.62); BC=np.array([.30,.235,.185]); ht=BVHTree.FromPolygons([tuple(q) for q in fg.P],[tuple(map(int,f)) for f in fg.F['head']]); hc=V3(0,-.03,1.625+.006); out=[]; k=0
    while len(out)<150 and k<9000:
        k+=1; v=nm(rs.randn(3)*[1,1,.8]); 
        if v[1]>.30: continue
        q=ht.ray_cast(Vector(hc+v*.25),Vector(-v),.25)
        if q[0] is None: continue
        p0=np.array(q[0]); n_=np.array(q[1]); ax=abs(p0[0]); top=1.606+(.9*(ax-.030) if ax>.030 else 0)
        if p0[2]>min(top,1.66) or p0[2]<1.548 or (ax<.028 and 1.602<p0[2]<1.622): continue
        l=(.085+.075*rs.rand())*(1-.45*sm(.03,.08,ax)); t=np.linspace(0,1,6)[:,None]; tg=nm(V3(0,-.150,1.44)-p0); P=p0+n_*(.020*np.sin(np.pi*t*.8))+(tg*.75+V3(0,-.05,-.4))*l*t+rs.randn(3)*.012*t**2; w_=rs.uniform(.016,.028); out.append(dict(P=P,N=nm(n_+V3(0,-.4,0)),w=[w_*.8,w_,w_*.8,w_*.25],col=rs.choice([0,1,2]),flip=rs.randint(2),tint=BC*(.75+.45*rs.rand()),W=HW,cup=.2,root=.6))
    for sd in (1,-1):
        for i in range(16): a0=rs.rand(); q=ht.ray_cast(Vector((sd*(.002+.024*a0),-.3,1.634-.006*a0)),Vector((0,1,0)),.4); p0=np.array(q[0]); t=np.linspace(0,1,6)[:,None]; P=p0+V3(sd*.040,-.004,-.012)*t+V3(sd*.002,.010,-.055)*t**2+V3(0,-.010,0)*np.sin(np.pi*t*.7); out.append(dict(P=P,N=V3(sd*.3,-1,.3),w=[.010,.013,.010,.003],col=rs.choice([0,1]),flip=rs.randint(2),tint=BC*(.85+.4*rs.rand()),W=HW,root=.8))
    s.cards(out)
    for sd,n_ in ((1,'braidL'),(-1,'braidR')):
        pth=[[sd*.020,-.130,1.560],[sd*.036,-.168,1.50],[sd*.046,-.186,1.42],[sd*.050,-.190,1.34],[sd*.050,-.190,1.27]]; s.chain(n_,'Head',spline(pth,5)); braid(s,pth,[.016,.017,.0155,.013,.008],'hide',lambda t:np.repeat(s.cw(n_,t*4,.5),6,0) if False else s.cw(n_,t*4,.5),5.,tint=(.42,.31,.24))
        for f_ in (.30,.86): P=spline(pth,50); i=int(f_*49); s.lathe([(.013,-.010),(.0185,-.010),(.020,0),(.0185,.010),(.013,.010)],P[i],nm(P[i+1]-P[i-1]),'bronze',12,W=dict(zip(s.f.names,s.cw(n_,np.array([f_*4]),.5)[0])) if False else np.repeat(s.cw(n_,np.array([f_*4]),.5),60,0)) if False else None
    # wolf pelt: cape of player-colour cloth with the hide on top
    P=capecloth(s,'cape','sash',1.45,.20,.17,.36,2,rag=.16,seed=5,nv=28,nu=25,nb=5,flare=.12,nf=5,amp=.022,off=.020,tint=dust((.85,.8,.75),.62,.25,1.0,5)); WG=s.f.parts[-1]['W'].reshape(28,25,-1)
    G=gridN(P); G=G*np.sign(G[...,1:2]); m=17; edge=np.clip(1-.35*np.abs(np.linspace(-1,1,25))**3,0,1); H=P[:m]+G[:m]*.020; H[-1,::2,2]-=.05; s.sheet(H,'hide',False,np.array([0,1.,0]),W=WG[:m],ghost=True,ao=.45,tint=(.5,.49,.49))
    X,N,Wx,D=gridpick(H,G[:m],WG[:m],520,rs,0,1); fc=lambda p:np.array([.80,.79,.80])*(.45+.75*sm(.02,.16,abs(p[0]))) ; tufts(s,X,N,D,.135,.085,Wx,fc,rs)
    P=mantle(s,'hide',47,-16,.16,4,nq=12,ng=48,off=.020,amp=.008,nf=9,open_=.38,bk=.030,tint=(.55,.54,.54)); WM=s.f.parts[-1]['W'].reshape(12,49,-1)[:,:48]; G=gridN(P,True); G=G*np.sign((G*(P-[0,.01,1.36])).sum()); X,N,Wx,D=gridpick(P,G,WM,460,rs,0,1); tufts(s,X,N,D,.105,.070,Wx,fc,rs)
    # forepaws knotted over the chest
    TW=s.torso(1.10,1.50,30,72,3)
    for sd in (1,-1):
        zz=np.array([1.455,1.40,1.345,1.285,1.225,1.195]); aa=sd*Q(np.array([44,30,17,13,17,18])); C=TW.P(zz,aa,.022); s.tube(spline(C,18),np.interp(np.linspace(0,1,18),[0,.45,.85,1],[.036,.024,.021,.030]),'hide',10,W=sw,wx=1.25,wy=.8,tint=(.9,.9,.9)); X=spline(C,60); TT=nm(np.gradient(X,axis=0)); tufts(s,X+np.array([TW.D(np.array([1.3]),np.array([sd*.4]))[0]])*.018+rs.randn(60,3)*.008,np.repeat(TW.D(np.array([1.3]),np.array([sd*.4])),60,0),TT,.055,.045,sw(X),(.72,.71,.72),rs)
        for k in (-1,0,1): e=C[-1]+V3(k*.013,-.014,-.018); s.tube(np.array([e,e+[k*.002,-.012,-.012],e+[k*.002,-.010,-.028]]),[.0055,.0042,.0006],'bone',6,W=sw)
    c=TW.P(np.array([1.350]),np.array([0.]),.040)[0]; s.lathe([(.0001,.016),(.013,.013),(.019,.005),(.024,.012),(.030,.012),(.035,.003),(.036,-.012)],c,(0,-1,.12),'bronze',22,W=SW); s.lathe([(.0001,.022),(.009,.019),(.014,.010)],c,(0,-1,.12),'glow',12,W=SW)
    # the wolf's head
    V,F,_=WP.iso(wolfhood,(-.17,-.32,1.50),(.17,.20,2.02),.0052,3600,name='wolf')
    def wt(V): x,y,z=np.abs(V[:,0]),V[:,1],V[:,2]; k=.95-.42*sm(.030,.0,x)*sm(1.80,1.83,z)-.25*sm(-.19,-.25,y); k=np.where(y<-.268,.10,k); e=np.exp(-(((x-.056)/.026)**2+((z-1.834)/.015)**2))*(y<-.09); k=k*(1-.35*sm(-.10,.02,y)); return np.clip(k*(1-.85*e),0,1)[:,None]*np.ones(3)
    sculpt(s,wolfhood,V,F,np.eye(3),V3(0,0,0),'hide',HW,tint=wt(V))
    for sd in (1,-1):
        s.lathe([(.0001,.008),(.007,.005),(.011,-.002)],V3(sd*.054,-.128,1.833),nm(V3(sd*.45,-1,.15)),'glow',12,W=HW)
        for x0,y0,z0,l,r in TEETH: u=np.linspace(0,1,5); s.tube(V3(sd*x0,y0,z0)+np.outer(u*l,V3(0,0,-1))+np.outer(u**2*l,V3(-sd*.05,.28,0)),np.interp(u,[0,.4,1],[r,r*.75,.0005]),'bone',5,W=HW)
    Gn=nm(np.stack([(wolfhood(V+e)-wolfhood(V-e)) for e in np.eye(3)*.0015],1)); ok=np.where((Gn[:,2]>-.35)&(np.linalg.norm((V-[0,.018,1.695])/[.106,.122,.150],axis=1)> 1.0)&((V[:,1]>-.125))&(V[:,2]<1.93))[0]; ix=rs.choice(ok,min(520,len(ok)),replace=False); fl=nm(np.stack([V[ix,0]*2.2,np.full(len(ix),.9),-(.25+4.5*np.clip(1.80-V[ix,2],0,.2))],1)); s2=lambda p:np.array([.80,.79,.80])*(.50+.55*sm(.01,.07,abs(p[0]))); fr=V[ix,1]<-.06; tufts(s,V[ix][~fr],Gn[ix][~fr],fl[~fr],.066,.046,HW,s2,rs,lift=.26); tufts(s,V[ix][fr],Gn[ix][fr],fl[fr],.036,.024,HW,s2,rs,lift=.12,root=.8)
    s.finish()
# ---- anubis --------------------------------------------------------------------------------------
def jackal(P):
    """Sleek jackal head with tall ears, world coordinates."""
    A=np.c_[np.abs(P[:,0]),P[:,1:]]; x,y,z=A.T; d=ell(A,(0,.002,1.725),(.080,.106,.082)); d=sU(d,ell(A,(.034,-.045,1.694),(.044,.058,.046)),.022)
    d=sU(d,path_(A,[(0,-.075,1.706),(0,-.17,1.688),(0,-.268,1.668)],[.047,.031,.0205],.01),.026); jaw=path_(A,[(0,-.05,1.660),(0,-.15,1.646),(0,-.240,1.640)],[.036,.021,.0125],.01); d=sU(d,jaw,.008); d=sU(d,ell(A,(0,-.285,1.675),(.0150,.011,.011)),.005)
    d=sU(d,path_(A,[(.016,-.112,1.738),(.042,-.098,1.750),(.070,-.045,1.742)],[.008,.0105,.008],.008),.010); d=sS(d,ell(A,(.046,-.104,1.727),(.021,.016,.0085)),.004); d=np.minimum(d,ell(A,(.040,-.080,1.727),(.022,.020,.016)))
    m=np.maximum(np.maximum(np.abs(z-(1.6575+.055*(-y-.24)*-.35))-.0016,y+.095),-.30-y); d=sS(d,m,.003); d=sS(d,cap_(A,(.0125,-.290,1.676),(.0085,-.299,1.677),.0040),.002)
    d=sU(d,path_(A,[(0,.004,1.68),(0,.010,1.60),(0,.014,1.49)],[.066,.068,.084],.01),.025)
    ear=path_(A,[(.046,.012,1.775),(.066,.022,1.865),(.075,.030,1.970),(.073,.036,2.055)],[.032,.034,.022,.003],.008); ear=sS(ear,path_(A,[(.050,-.018,1.800),(.070,-.008,1.875),(.079,.004,1.965),(.075,.022,2.035)],[.018,.023,.014,.003],.008),.004); return sU(d,ear,.012)
def anubis():
    WP.PREP[0]=bodybuild(1.24,1.18,1.10,1.10,1.15); s=New('anubis','sports_male_01'); WP.PREP[0]=None
    J=s.J; b=s.f.bi; nk=J['Neck']; HW={'Head':1}; SW={'Spine2':1}; fg=s.f; s.noopacity=True; sw=spinew(s); s.headkeep[:]=False; s.keepmask[:]=True
    bp=skin_tone(s,'body',np.array([.27,.215,.195]),1.7); creases(bp,.8); bp.save(88)
    BW={'Pelvis':.7,'Spine':.3}; TW=s.torso(1.02,1.50,40,96,4,tree=s.ptree)
    # legs: greaves, anklets, plated sandals, glowing marks on the thighs
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); C={S_+'_Calf':1}
        lame(s,W,1.92,1.16,Q(-112),Q(112),'gilt',.007,.010,9,15,'bronze',point=-.05,crease=.012,Wt=C,tr=.0030)
        for t0,m_ in ((1.30,'lapis'),(1.62,'lapis')): lame(s,W,t0+.045,t0,Q(-104),Q(104),m_,.0145,.0145,3,13,'gilt',Wt=C,tr=.0024)
        for t0 in (1.24,1.90): s.ring(W,t0,.022,'bronze',.011,W=C,n=24)
        W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); KW={S_+'_Calf':.75,S_+'_Thigh':.25}; lame(s,W2,1.13,.88,Q(-54),Q(54),'gilt',.012,.018,7,13,'bronze',round_=.2,point=-.05,dome=.014,crease=.006,Wt=KW,tr=.0030); c=W2.P(1.02,0.,.032); n_=W2.N(1.02,0.); s.lathe([(.0001,.012),(.010,.009),(.015,0)],c,n_,'glow',14,W=KW); s.lathe([(.014,-.004),(.019,.006),(.024,.004),(.027,-.008)],c,n_,'lapis',18,W=KW)
        ft=s.outer(); A0=J['L_Foot']*[sd,1,1]; B0=J['L_Toe0']*[sd,1,1]; dr=nm((B0-A0)*[1,1,0]); sv=V3(-dr[1],dr[0],0)
        for k in range(4):
            y_=lerp(.028,.115,k/3.); G=[]
            for u_ in np.linspace(-.016,.022,3):
                row=[]
                for v_ in np.linspace(-1,1,9): q_=A0*[1,1,0]+dr*(y_+u_)+sv*v_*np.interp(y_+u_,[0,.06,.11,.18],[.040,.046,.050,.040]); h=ft.ray_cast(Vector((*q_[:2],.30)),Vector((0,0,-1)),.4); row.append([*q_[:2],max(.022,(h[0][2] if h[0] is not None else .02))+.005+.004*(u_+.016)/.04])
                G.append(row)
            G=np.array(G); G[:,:,2]=(G[:,:,2]+np.maximum(G[:,:,2],np.roll(G[:,:,2],0,1)))/2; s.plate(G,'gilt' if k%2 else 'bronze',.004,trim=None,W={S_+'_Foot':1} if k<3 else {S_+'_Toe0':.6,S_+'_Foot':.4},ref=UZ+0*G)
    s.feet('leather',.022,.004,'leather',smooth=4,solet=.016,tris=500)
    # scale cuirass
    shellpart(s,'scale',lambda V:(V[:,2]>.93)&(V[:,2]<nk[2]-.05)&(s.armw(s.WP)<.40),.009,8,2200,seed=5)
    # pleated kilt, player-colour front panel, side tails
    for sd,ns in ((1,['hemL1','hemL2']),(-1,['hemR2','hemR1'])): panel(s,'cloth',10 if sd>0 else -178,178 if sd>0 else -10,1.03,.53,.088,off=.006,amp=.0075,nf=24,seed=0,names=ns,nb=3,nv=14,thigh=.86,step=2.1,trim='gilt',trimw=.022,tint=lambda P:np.clip(.62+.38*sm(1.0,.75,P[:,2]),0,1)[:,None]*np.array([1.,.97,.92]))
    panel(s,'sash',-19,19,1.04,.20,.165,off=.042,amp=.005,nf=4,seed=2,names=['flapF'],nb=5,thigh=.82,trim='gilt',trimw=.014,point=.05,nv=26,step=3.)
    for sd in (1,-1): panel(s,'lapis',*((26,44) if sd>0 else (-44,-26)),1.03,.44,.110,off=.034,amp=.002,nf=2,seed=1,names=None,nv=14,thigh=.84,step=4.5,trim='gilt',trimw=.010,point=.03)
    s.cinch(.985,1.10,.004); s.belt(.990,1.095,.004,fold=.001,mat='gilt',rows=6,n=48); W=s.torso(.94,1.16,14,72,5)
    for z0,m_,w_ in ((1.043,'lapis',.040),(1.000,'bronze',.012),(1.086,'bronze',.012)): s.ring(W,z0,w_,m_,.003,n=48,W=BW)
    for i in range(16): a0=Q(24+312*i/15.); c=W.P(1.043,a0,.005); s.lathe([(.0001,.0075),(.009,.0055),(.013,-.001)],c,W.N(1.043,a0),'glow' if i%4==1 else 'gilt',9,W=BW)
    # winged sun at the belt
    c=W.P(1.050,0.,.022); s.lathe([(.0001,.017),(.018,.014),(.026,.005),(.028,-.002)],c,(0,-1,.05),'glow',22,W=BW); s.lathe([(.026,-.004),(.030,.010),(.036,.010),(.040,-.010)],c,(0,-1,.05),'gilt',24,W=BW)
    def wing(TW_,z0,a0,mats,n_,L0,W_,h0,rise,spread):
        for sd in (1,-1):
            for r_ in range(2):
                for i in range(n_):
                    u_=i/(n_-1.); L=L0*(1-.42*u_)*(1.-.42*r_); ang=Q(lerp(rise,rise-spread,u_)); x_=np.linspace(0,1,7); s0=a0+.006*i; pa=(s0+x_*L*np.cos(ang))/.135; pz=z0+(.012-.007*i)+x_*L*np.sin(ang)-.016*np.sin(np.pi*x_*.9)*L/L0; P=TW_.P(pz,sd*pa,h0+.0045*r_+.0008*i); N=TW_.N(pz,sd*pa); s.band(P,N,.019*np.array([.55,.85,1.,1.05,1.,.8,.12])*(1-.15*r_),mats[(i+r_)%2],.0022,cols=3,W=W_)
    TC=s.torso(1.00,1.50,40,96,4); wing(TC,1.050,.034,('gilt','lapis'),6,.115,BW,.020,18,40)
    wing(TC,1.215,.026,('gilt','lapis'),8,.150,sw,.006,46,62); c=TC.P(np.array([1.215]),np.array([0.]),.012)[0]; s.lathe([(.0001,.015),(.015,.012),(.022,.004),(.024,-.004)],c,(0,-1,.05),'glow',20,W=sw); s.lathe([(.022,-.004),(.026,.008),(.031,.008),(.034,-.010)],c,(0,-1,.05),'gilt',22,W=sw)
    # arms: armlets, vambraces, marks
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; U={S_+'_UpperArm':1}; FW={S_+'_Forearm':1}; W=s.limb('arm',sd,1.0,2.0,24,36,bridge=8); t=np.linspace(1.34,1.97,9)[:,None]; A=np.broadcast_to(np.arange(28)/28*2*np.pi,(9,28)); s.sheet(W.P(t,A,smp(t,[1.34,1.38,1.7,1.97],[.013,.009,.007,.011])),'gilt',True,W=FW)
        for t0 in (1.36,1.955): s.ring(W,t0,.018,'bronze',.012,W=FW,n=24)
        for t0 in (1.50,1.64,1.78): s.ring(W,t0,.022,'lapis',.0095,W=FW,n=24)
        lame(s,W,1.92,1.22,Q(-42),Q(42),'gilt',.014,.018,7,9,'bronze',point=-.10,crease=.010,Wt=FW,tr=.0028); c=W.P(1.62,0.,.026); s.lathe([(.0001,.011),(.010,.008),(.015,0)],c,W.N(1.62,0.),'glow',12,W=FW)
        W3=s.limb('arm',sd,.08,1.05,24,40,bridge=5,tree=s.ptree)
        for t0,w_,m_,h_ in ((.56,.044,'gilt',.004),(.56,.018,'lapis',.0062),(.475,.008,'bronze',.006),(.645,.008,'bronze',.006)): s.ring(W3,t0,w_,m_,h_,W=U,n=26)
        for t0 in (.74,.80): a_=np.linspace(Q(-110),Q(150),30); s.mark(W3.P(np.full(30,t0),a_,0.),W3.N(np.full(30,t0),a_),.0055,'glow',taper=False)
        a_=np.linspace(0,1,16); s.mark(W3.P(.86+.10*a_,Q(10)+0*a_,0.),W3.N(.86+.10*a_,Q(10)+0*a_),.010,'glow')
    # broad collar: rings of gold, lapis and the player colour, with drops
    for k_,sd in enumerate((1,-1)): pauldron(s,sd,'gilt','bronze',3,1.06,drop=.115,flare=.012,point=.020,crease=.006,over=1.4,base=.108,rise=.005,tr=.0028)
    P,D=WP.mantlefield(s,56,3,15,72,c=(0,.012,1.375),off=.011,lim=.30); P[...,2]=np.minimum(P[...,2],1.545); G=gridN(P,True); G=G*np.sign((G*D).sum()); CW=lambda V:s_w(s,V)
    for i0,i1,m_ in ((0,3,'gilt'),(3,5,'lapis'),(5,7,'sash'),(7,9,'gilt'),(9,11,'lapis'),(11,14,'gilt')): s.sheet(P[i0:i1+1]+G[i0:i1+1]*(.0015 if m_=='gilt' else 0),m_,True,D[i0:i1+1],smooth=6)
    for i0 in (0,3,5,7,9,11,14): s.tube(P[i0]+G[i0]*.0015,.0034 if i0<14 else .0050,'gilt',5,loop=True)
    for i in range(36): # drops along the lower edge
        j=i*2; e=nm(P[14,j]-P[12,j]); p0=P[14,j]+G[14,j]*.004; x_=np.linspace(0,1,6); s.tube(p0+np.outer(x_*.034,nm(e*.6-UZ*.6)),np.array([.0030,.0050,.0072,.0074,.0050,.0008]),'lapis' if i%2 else 'gilt',5)
    # feathered cape
    nv,nu=28,41; P=capecloth(s,'cape','sash',1.45,.24,.16,.40,2,rag=.0001,seed=5,nv=nv,nu=nu,nb=5,flare=.19,nf=5,amp=.018,off=.048,trim='gilt',tint=lambda P:np.clip(.55+.5*sm(.9,.4,P[:,2]),0,1)[:,None]*np.ones(3)); q_=[p for p in s.f.parts if p['mat']=='sash' and len(p['P'])==nv*nu][-1]; WG=q_['W'].reshape(nv,nu,-1); G=gridN(P); G=G*np.sign(G[...,1:2])
    for k in range(6)[::-1]:
        i0=int(2.4*k); m=6; col='gilt' if k%2==0 else 'lapis'; ph=.5*(k%2); x=np.arange(nu)/(nu-1)*10+ph; sc=np.abs(np.sin(np.pi*x))**.55; t=np.linspace(0,1,m)[:,None]; R=i0+t*(2.9+1.5*sc[None]); a=np.minimum(R.astype(int),nv-2); f=(R-a)[...,None]; jj=np.broadcast_to(np.arange(nu),R.shape); S3=lambda A:A[a,jj]*(1-f)+A[a+1,jj]*f; X=S3(P)+S3(G)*((.006+.012*t+.004*sc[None]*t)+.002*(6-k)*.5)[...,None]; s.sheet(X,col,False,np.array([0,1.,0]),W=S3(WG),ghost=True,ao=.45,tint=(np.clip(.45+.55*t+.12*(sc[None]-.6),0,1))[...,None]*np.ones(3))
    for sd in (1,-1): c=V3(sd*.150,.085,1.470); h=s.outer(True).ray_cast(Vector((c[0],.5,1.455)),Vector((0,-1,0)),.8); c=np.array(h[0])+[0,.004,0] if h[0] is not None else c; s.lathe([(.0001,.012),(.016,.010),(.024,.003),(.030,.008),(.035,.001),(.036,-.012)],c,(sd*.2,1,.2),'gilt',18,W=SW)
    # head
    V,F,_=WP.iso(jackal,(-.13,-.32,1.46),(.13,.13,2.08),.0045,4800,name='jackal'); sculpt(s,jackal,V,F,np.eye(3),V3(0,0,0),'jackal',lambda P:np.stack([0*P[:,0]]) if False else hw_(s,P),tint=lambda P:np.clip(1-.55*(np.exp(-((np.abs(P[:,0])-.072)/.014)**2)*(P[:,1]<.012)*(P[:,2]>1.80)),0,1)[:,None]*np.ones(3))
    s._sk=BVHTree.FromPolygons([tuple(q) for q in V],[tuple(map(int,f)) for f in F]); yN=lambda n,v:np.tile(nm(V3(*v)),(n,1)); u=np.linspace(0,1,20)
    s.mark(np.stack([0*u,lerp(-.115,-.262,u),1.768-.072*u],1),yN(20,(0,-.35,1)),.010,'gilt',W=HW)
    for sd in (1,-1):
        E=V3(sd*.047,-.112,1.727); s.lathe([(.0001,.0045),(.0065,.0032),(.0105,-.002)],V3(sd*.0435,-.0985,1.7265),nm(V3(sd*.52,-1,.10)),'glow',12,W=HW)
        n_=(sd*.75,-.8,.05); X=lambda a,z:np.stack([sd*(.030+.052*a),-.145+.075*a,z],1)
        s.mark(X(u,1.7360+.010*np.sin(np.pi*u)-.004*u),yN(20,n_),.0055,'gilt',W=HW); s.mark(X(u,1.7165-.004*np.sin(np.pi*u)+.012*u),yN(20,n_),.0055,'gilt',W=HW)
        s.mark(np.stack([sd*(.040+.030*u),-.13+.06*u,1.713-.050*u],1),yN(20,(sd,-.7,-.1)),.0060,'gilt',W=HW)
        s.mark(np.stack([sd*(.030+.040*u),lerp(-.255,-.09,u),1.673+.004*u],1),yN(20,(sd,-.12,.0)),.0045,'gilt',W=HW)
        for z0 in (1.905,1.925): a=np.linspace(-.9,.9,14)*np.pi; c=V3(sd*.071,.026,z0); s.tube(c+np.stack([np.sin(a)*.0335*(1.95-z0+.95)*1.0,-np.cos(a)*.031*0+np.cos(a)*.030,0*a],1),.0032,'gilt',5,W=HW) if False else None
    del s._sk
    # nemes: striped cloth behind the ears, falling onto the shoulders
    nr,nc=22,45; t=np.linspace(0,1,nr)[:,None]; f=np.linspace(-1,1,nc)*Q(118); zt=smp(t,[0,.12,.28,.5,.75,1],[1.822,1.815,1.775,1.690,1.590,1.475]); rx=smp(t,[0,.12,.28,.5,.75,1],[.012,.060,.100,.128,.156,.172]); ry=smp(t,[0,.12,.28,.5,.75,1],[.014,.060,.100,.118,.120,.118]); y0=smp(t,[0,.3,.6,1],[.000,.012,.024,.040]); lift=0
    P=np.stack([np.sin(f)*rx,y0+np.cos(f)*ry,zt-.018*np.abs(f/2.06)**2*sm(.2,.7,t)+0*f],-1); P[...,1]-=.018*sm(.35,.9,t)*np.abs(np.sin(f))**4; NW=lambda V:hw_(s,V); s.sheet(P,'lapis',False,P-np.array([0,.01,1.70])*[1,1,1],W=NW,ghost=False,ao=.4); G=gridN(P); G=G*np.sign((G*(P-[0,.01,1.66])).sum())
    for i in range(2,nr,2): s.band(P[i]+G[i]*.0008,G[i],np.linalg.norm(P[min(i+1,nr-1),nc//2]-P[i-1,nc//2])*.50,'gilt',.0022,W=NW,cols=2)
    for j in (0,nc-1): s.tube(P[1:,j],.0050,'gilt',6,W=NW)
    s.sheet(P-G*.006,'lapis',False,-G,W=NW,tint=(.35,.35,.4))
    ot=s.outer(False)
    for sd in (1,-1): # lappets over the collar bones
        z_=np.linspace(1.645,1.300,17); C=[]; 
        for k,z0 in enumerate(z_): x0=sd*np.interp(z0,[1.30,1.46,1.575,1.645],[.088,.104,.121,.125]); h=ot.ray_cast(Vector((x0,-.5,z0)),Vector((0,1,0)),1.); C.append([x0,min(h[0][1]-.012 if h[0] is not None else 9,np.interp(z0,[1.47,1.575,1.645],[-.105,-.060,-.036]) if z0>1.47 else 9),z0])
        C=np.array(C); C[:,1]=np.minimum.accumulate(C[:,1]) if False else (np.r_[C[:1,1],C[:-1,1]]+2*C[:,1]+np.r_[C[1:,1],C[-1:,1]])/4; T=nm(np.gradient(C,axis=0)); Nn=nm(np.cross(T,V3(1,0,0))); Nn=Nn*np.sign(-Nn[:,1:2]); q=np.linspace(-1,1,7); wv=np.interp(z_,[1.30,1.56,1.645],[.038,.031,.016]); X=C[:,None]+np.array([1,.10*sd,0])*(q*wv[:,None])[...,None]-Nn[:,None]*(.010*q**2)[None,:,None]; s.sheet(X,'lapis',False,Nn[:,None]*np.ones((1,7,1)),W=NW)
        for i in range(1,17,2): s.band(X[i]+Nn[i]*.001,np.tile(Nn[i],(7,1)),.0100,'gilt',.0022,W=NW,cols=2)
        for j in (0,6): s.tube(X[:,j],.0040,'gilt',5,W=NW)
        s.tube(X[-1],.0062,'gilt',6,W=NW)
    # brow band with rearing cobra
    a=np.linspace(-1,1,30)*Q(100); c_=V3(0,.004,1.772); Pb=c_+np.stack([np.sin(a)*.086,-np.cos(a)*.092,.010*np.cos(a)-.004],1); s.band(Pb,nm(np.stack([np.sin(a),-np.cos(a),.35+0*a],1)),.018,'gilt',.004,W=HW,cols=3)
    co=spline([[0,-.094,1.776],[0,-.122,1.792],[0,-.116,1.822],[0,-.118,1.845],[0,-.140,1.852]],20); s.tube(co,np.interp(np.linspace(0,1,20),[0,.35,.55,.8,.92,1],[.007,.009,.012,.007,.0085,.002]),'gilt',8,W=HW,wx=1.7,wy=.75,up=(0,-1,0)); s.lathe([(.0001,.004),(.004,.003),(.006,0)],V3(0,-.131,1.823),(0,-1,0),'glow',8,W=HW)
    s.finish()
def hw_(s,V):
    b=s.f.bi; I=np.eye(len(s.f.names)); k=sm(1.615,1.50,V[:,2])[:,None]; return I[b['Head']]*(1-k)+I[b['Spine2']]*(k*.6)+I[b['Neck']]*(k*.4)
def s_w(s,V): return weights(s.f,V,np.zeros((0,2),int),0)
