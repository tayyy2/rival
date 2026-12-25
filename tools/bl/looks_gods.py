# Elemental gods: poseidon, surtr, raijin, fujin, gaia
import looks_new as LN, geo
from looks_new import *
from wp_copy import ell,cap_,path_,box_,sU,sS
class God(New):
    def finish(s):
        J=s.J
        dy,dz=J['Neck'][1]-.012,J['Neck'][2]-1.521
        for n,par,p in (('fx_chest','Spine2',(0,-.17+dy,1.36+dz)),('fx_head','Head',(0,-.02+dy,1.72+dz)),('fx_back','Spine2',(0,.24+dy,1.38+dz)),*((f'fx_hand_{S_}',S_+'_Hand',J[S_+'_Hand']+nm(J[S_+'_Finger2']-J[S_+'_Hand'])*.075) for S_ in 'LR')): s.bones.append((n,par,np.asarray(p,float),False))
        super().finish()
def god(cls,body,prep):
    WP.PREP[0]=prep; s=God(cls,body); WP.PREP[0]=None; s.noopacity=True; s.HW={'Head':1}; s.SW={'Spine2':1}; s.BW={'Pelvis':.7,'Spine':.3}; s.sw=spinew(s); return s
def flat(s,g,O,R,mat,W,tint=1.,uvs=1.,ghost=False,shade=.0):
    T,N=g; R=np.asarray(R,float); X=(T@R.T+np.asarray(O,float)).reshape(-1,3); n=np.repeat(N@R.T,3,0); k=1-shade*np.random.RandomState(len(T)).rand(len(T)); t=(np.repeat(k,3)[:,None]*np.asarray(tint,float)).clip(0,1); return s.emit(mat,X,np.arange(len(X)).reshape(-1,3),n,geo.tribox(T,N,uvs).reshape(-1,2),W,tint=t*np.ones((len(X),3)),ghost=ghost)
def crags(s,W,items,mat,Wt,seed=0,sub=1,tint=None,proud=.4,planes=13):
    """Rock slabs seated on a wrap: (t, angle, half length along, half width, half thickness)."""
    for i,(t,a,L,w,h) in enumerate(items):
        p=W.P(np.array([t]),np.array([a]))[0] if False else W.P(np.array([t]),np.array([a]),0.)[0]; n=nm(W.N(np.array([t]),np.array([a]))[0]); q=W.P(np.array([t+.02]),np.array([a]),0.)[0]; u=q-p; u=nm(u-n*(u@n)); R=np.stack([np.cross(u,n),u,n],1); flat(s,geo.crag((w,L,h),seed+i*7,planes,sub),p+n*h*proud,R,mat,Wt,1. if tint is None else tint[i%len(tint)],shade=.18)
def crystals(s,O,d,items,mat,Wt,seed=0,ghost=False):
    """Cluster of crystals: (tilt x, tilt y, length, radius)."""
    R=geo.frame(d)
    for i,(x,y,L,r) in enumerate(items): e=nm(R@V3(x,y,1.)); flat(s,geo.crystal(L,r,seed+i),np.asarray(O)+R@V3(x,y,0)*r*1.5,geo.frame(e),mat,Wt,shade=.55,ghost=ghost)
def on_cloth(s,f):
    """Runs strokes against everything worn instead of the skin."""
    k=getattr(s,'_sk',None); s._sk=s.outer(False); f(); s._sk=k if k is not None else s._sk
    if k is None: del s._sk
def lock(s,path,r,mat,W,n=9,m=16,tint=None,ghost=True,wx=1.5): m=max(9,int(m*.72)); n=max(5,int(n*.75)); P=spline(np.asarray(path,float),m); s.tube(P,np.interp(np.linspace(0,1,m),np.linspace(0,1,len(r)),r),mat,n,W=W,wx=wx,wy=.8,tint=tint,ghost=ghost)
def boltline(p,q,k,amp,seed):
    rs=np.random.RandomState(seed); t=np.linspace(0,1,k); P=np.outer(1-t,p)+np.outer(t,q); z=rs.uniform(.5,1,k)*np.where(np.arange(k)%2,1,-1); z[0]=z[-1]=0; return P,z*amp
def shell_fan(s,O,face,up,size,mat,W,ribs=9,spread=1.35,depth=.35,trim=None,tint=None):
    """Scallop shell: ribbed fan, hinge at O, opening towards up."""
    n=nm(V3(*face)); u=V3(*up); u=nm(u-n*(u@n)); r=np.cross(u,n); a=np.linspace(-spread,spread,ribs*4+1); q=np.linspace(.03,1,8)[:,None]; w=np.cos(a*ribs*np.pi/spread); R=q*(1+.035*w)*size*(1-.12*(np.abs(a)/spread)**3); H=size*depth*np.sin(np.pi*np.clip(q*.80+.06,0,1))+size*.035*w*q; P=np.asarray(O)+(np.cos(a)*R)[...,None]*u+(np.sin(a)*R)[...,None]*r+H[...,None]*n; t=(np.clip(.62+.25*w*q+.18*q,0,1))[...,None]*np.ones(3); s.sheet(P,mat,False,n,W=W,tint=t if tint is None else t*np.asarray(tint)); s.sheet(P-n*.004,mat,False,-n,W=W,tint=(.4,.4,.42))
    if trim: s.tube(P[-1],.0042,trim,5,W=W)
    return P
def fin(s,O,d,side,L,w,mat,edge,W,rays=5):
    """Swept fish fin: rays with web between."""
    d=nm(V3(*d)); e=V3(*side); e=nm(e-d*(e@d)); a=np.linspace(-.35,.85,rays*2-1); l=L*np.where(np.arange(rays*2-1)%2,.80,1.)*(1-.35*np.linspace(0,1,rays*2-1)); q=np.linspace(0,1,6)[:,None]; P=np.asarray(O)+(e*(np.linspace(-.5,.5,rays*2-1)*w)[:,None])[None]+((np.cos(a)*l)[None]*q)[...,None]*d+((np.sin(a)*l)[None]*q**1.6)[...,None]*e; n=np.cross(d,e); s.sheet(P,mat,False,n,W=W,tint=(np.clip(1.05-.45*q,0,1)*np.ones((1,rays*2-1)))[...,None]*np.ones(3))
    for j in range(0,rays*2-1,2): s.tube(P[:,j],np.linspace(.0048,.0010,6),edge,4,W=W)
# ---- poseidon ------------------------------------------------------------------------------------
def poseidon():
    s=god('poseidon','sports_male_01',bodybuild(1.32,1.22,1.12,1.18,1.2)); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(3)
    s.keepmask=fg.P[:,2]>1.0; bp=skin_tone(s,'body',np.array([.66,.80,.80]),1.6); creases(bp,.8,(.42,.52,.56)); bp.save(86)
    p=skin_tone(s,'head',np.array([.70,.84,.84]),1.4); brows(p,s,(.72,.86,.86),.0215,.22,.0058,1.,3,.009,.056); p.save(); scowl(s,1.6,.45,.6)
    # legs of fish scale with shell knees and fins
    shellpart(s,'scale',lambda V:(V[:,2]>.10)&(V[:,2]<1.02)&(s.armw(s.WP)<.4),.007,6,3000); boots(s,'leather','leather',top=.17)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6)
        for t0,t1,h in ((1.62,1.94,.009),(1.40,1.70,.011),(1.18,1.48,.013)): lame(s,W,t1,t0,Q(-92),Q(92),'pearl',h,h+.007,5,13,'gilt',point=-.06,crease=.012,Wt=C,tr=.0028)
        for t0 in (1.27,1.56,1.90): s.ring(W,t0,.012,'glow',.0125,W=C,n=24)
        W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); shell_fan(s,W2.P(1.115,0.,.016),W2.N(1.02,0.),(0,0,1),.105,'pearl',{S_+'_Calf':.7,S_+'_Thigh':.3},7,1.2,.32,'gilt')
        O=W.P(1.30,Q(150)*sd,.006); fin(s,O,W.N(1.30,Q(150)*sd)*.8+V3(0,.2,.5),(0,.2,-1),.150,.20,'water','gilt',C)
    # skirt of breaking waves, player-colour front
    for sd,ns in ((1,['hemL']),(-1,['hemR'])):
        a0,a1=(18,178) if sd>0 else (-178,-18); panel(s,'water',a0,a1,1.03,.40,.150,off=.006,amp=.020,nf=8,seed=4,rag=.12,names=ns,nb=4,nv=18,thigh=.84,step=4.4,trim='foam',trimw=.018); panel(s,'pearl',a0,a1,1.03,.74,.075,off=.022,amp=.012,nf=12,seed=6,rag=.10,names=None,nv=9,thigh=.86,step=4.)
    panel(s,'sash',-18,18,1.04,.24,.170,off=.044,amp=.008,nf=5,seed=2,names=['flapF'],nb=5,thigh=.84,trim='gilt',trimw=.013,point=.06,nv=24,step=3.)
    s.top=shellpart(s,'scale',lambda V:(V[:,2]>.93)&(V[:,2]<1.40-.25*np.abs(V[:,0])*0)&(s.armw(s.WP)<.42),.009,8,2200,seed=5)
    s.cinch(.985,1.10,.006); s.belt(.990,1.100,.004,fold=.002,mat='gilt',rows=6,n=48); W=s.torso(.94,1.16,14,72,5)
    for z0 in (1.000,1.090): s.ring(W,z0,.010,'pearl',.004,n=44,W=BW)
    s.ring(W,1.045,.022,'glow',.0035,n=44,W=BW); shell_fan(s,W.P(1.000,0.,.018),(0,-1,.12),(0,0,1),.105,'pearl',BW,9,1.35,.34,'gilt'); s.lathe([(.0001,.020),(.012,.017),(.019,.008),(.021,0)],W.P(1.030,0.,.050),(0,-1,0),'glow',18,W=BW)
    # water light running round the chest and back
    TC=s.torso(1.02,1.46,44,96,3)
    def rings():
        a=np.linspace(-np.pi,np.pi,130)
        for i,z0 in enumerate((1.140,1.195,1.250,1.305,1.360)): z=z0+.014*np.sin(a*7+i*1.6)+.020*np.cos(a); s.mark(TC.P(z,a,0.),TC.N(z,a),.0085 if i%2 else .0125,taper=False,step=.012,h=.0026)
    on_cloth(s,rings)
    # arms: wave marks, scaled vambraces with fins, shell shoulders
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; U={S_+'_UpperArm':1}; FW={S_+'_Forearm':1}; W=s.limb('arm',sd,1.0,2.0,24,36,bridge=8); t=np.linspace(1.24,1.97,11)[:,None]; A=np.broadcast_to(np.arange(28)/28*2*np.pi,(11,28)); s.sheet(W.P(t,A,smp(t,[1.24,1.28,1.6,1.97],[.016,.010,.008,.011])),'scale',True,W=FW)
        for t0 in (1.26,1.95): s.ring(W,t0,.018,'gilt',.013,W=FW,n=26)
        for t0 in (1.42,1.58,1.74): a=np.linspace(0,2*np.pi,40); s.tube(W.P(t0+.030*np.sin(a*4),a,.0125),.0042,'glow',5,W=FW,loop=True)
        fin(s,W.P(1.45,Q(10),.008),W.N(1.45,Q(10))*.75+nm(J[S_+'_Forearm']-J[S_+'_Hand'])*.8,nm(J[S_+'_Forearm']-J[S_+'_Hand']),.150,.17,'water','gilt',FW); 
        out,(A_,d,u,v)=pauldron(s,sd,'pearl','gilt',4,1.12,drop=.18,flare=.018,point=.026,crease=.008,over=1.45,base=.118,rise=.006,tr=.0030); W3={S_+'_Clavicle':.6,S_+'_UpperArm':.4}; shell_fan(s,A_+u*.118+V3(sd*-.075,-.02,.0),nm(u+V3(sd*.2,-.55,0)),nm(d*.9+u*.25),.165,'pearl',W3,9,1.25,.42,'gilt')
        W4=s.limb('arm',sd,.10,1.10,24,40,bridge=5,tree=s.ptree)
        for t0,w_ in ((.50,.013),(.59,.010),(.68,.013),(.80,.009)): a=np.linspace(0,2*np.pi,48); tt=t0+.045*np.sin(a*3+t0*20); s.mark(W4.P(tt,a,0.),W4.N(tt,a),w_,taper=False)
    finw=s.torso(1.0,1.5,30,72,6)
    # collar of the player colour under a gold chain of pearls, cape of living water
    capecloth(s,'cape','water',1.45,.13,.19,.50,3,rag=.14,trim='foam',seed=5,nv=28,nu=31,nb=5,flare=.20,nf=6,amp=.034,off=.026)
    P=mantle(s,'sash',50,-10,.20,4,nq=11,ng=56,off=.020,amp=.010,nf=9,open_=.30,bk=.026); q=np.linspace(-.95,.95,17); 
    n=26; a=(np.arange(n)+.5)/n*2*np.pi; i=(a/(2*np.pi)*56).astype(int)%56; s.beads_on(P[4,i]+[0,0,.010],np.array([.0135 if k%3 else .0175 for k in range(n)]),'foam',W=weights(fg,P[4,i],np.zeros((0,2),int),0),n=8)
    # hair and beard of flowing water
    F=fg.F['head']; ht=BVHTree.FromPolygons([tuple(p_) for p_ in fg.P],[tuple(map(int,f)) for f in F]); hit=lambda o,d:np.array(ht.ray_cast(Vector(o),Vector(d),.6)[0] or o)
    H=Scalp(s); hw=lambda L:(.45+.55*rs.rand())
    for i in range(34):
        x=-1+2*(i+.5)/34; az=180-abs(x)*108; sd=1 if x>0 else -1; el=np.interp(az,[72,110,150,180],[30,14,0,-8])+rs.uniform(-4,34); p0=H.P(H.dir(sd*az,el),.002); L=rs.uniform(.20,.34); o=nm(p0-H.C); q=p0+o*.028+V3(sd*.012,.015,-.03); e=V3(sd*rs.uniform(.085,.150),rs.uniform(.055,.125) if az>105 else rs.uniform(-.015,.05),1.62-L+.06); c=e+V3(sd*.028,.020,.022); r=rs.uniform(.012,.020); lock(s,[p0,q,(q+e)/2+o*.020,e,c,c+V3(-sd*.004,.004,.020)],[r*.7,r*1.2,r*1.15,r,r*.55,.0012],'wave',lambda V:hw_(s,V),8,15,tint=(.8+.2*rs.rand())*np.ones(3))
    for r_ in range(2):
        for i in range(13): # crown cover, swept back
            az=(-78+156*(i+.5*r_)/12.5); sd=np.sign(az) or 1; el=44+10*np.cos(rad(az))+r_*16; p0=H.P(H.dir(az,el),.003); K=[H.P(nm(H.dir(az,el)*(1-t)+H.dir(180-(180-abs(az))*0-sd*0+0,20)*t),.012+.012*np.sin(np.pi*t)) for t in (.33,.66,1.)]; lock(s,[p0]+K,[.010,.0175,.0175,.012],'wave',HW,8,11,wx=1.7)
    for nm_,sd in (('hairA',1),('hairB',-1)):
        pth=[[sd*.045,.085,1.69],[sd*.060,.125,1.60],[sd*.075,.175,1.48],[sd*.085,.205,1.34],[sd*.095,.215,1.20]]; s.chain(nm_,'Head',spline(pth,5))
        for k in range(5): o=V3((k-2)*.024,rs.uniform(-.012,.016),0); pp=np.array(pth)+o*np.array([.6,1,1.15,1.3,1.5])[:,None]; X=spline(pp,18); lock(s,pp,[.014,.022,.021,.016,.0015],'wave',lambda V,nm_=nm_:s.cw(nm_,np.clip((1.69-V[:,2])/.49,0,1)*5,.6),8,18)
    s.chain('hairBeard','Head',[[0,-.128,1.575],[0,-.155,1.50],[0,-.172,1.42],[0,-.180,1.33]]); BWt=lambda V:s.cw('hairBeard',np.clip((1.585-V[:,2])/.25,0,1)*3*(V[:,2]<1.60),.9)
    for i in range(23):
        x=-1+2*(i+.5)/23; a=x*Q(98); z0=1.592+.052*abs(x)**1.4; o=V3(np.sin(a)*.3,-np.cos(a)*.3-.02,z0); p0=hit(o,nm(V3(0,-.02,z0)-o)); n_=nm(V3(np.sin(a),-np.cos(a),0)); L=(.255-.150*abs(x)**1.2)*rs.uniform(.85,1.08); e=V3(p0[0]*.55+rs.uniform(-.016,.016),-.165+.050*abs(x),z0-L); sg=1 if x>0 else -1; r=.0135; lock(s,[p0,p0+n_*.018+V3(0,0,-.03),(p0+e)/2+n_*.016+V3(sg*.010,0,0),e,e+V3(sg*.020,-.008,.004),e+V3(sg*.016,-.008,.024)],[r*.8,r*1.2,r*1.15,r*.9,r*.5,.001],'wave',BWt,8,16)
    for sd in (1,-1):
        for k in range(3): p0=hit((sd*(.004+.008*k),-.4,1.631-.002*k),(0,1,0)); lock(s,[p0,p0+V3(sd*.022,-.012,-.004),p0+V3(sd*.044,.002,-.030),p0+V3(sd*(.052+.006*k),.010,-.075-.015*k),p0+V3(sd*(.066+.006*k),.006,-.080-.01*k)],[.0050,.0085,.0080,.0055,.001],'wave',HW,7,13)
    # crown: gold band, scallop, coral branches in the player colour, pearls
    K=s.ball(48,96,8,tree=s.ptree); a_=np.linspace(-np.pi,np.pi,44); eb=lambda a:Q(31+4*np.cos(a)-7*(1-np.cos(a))*.5); P,N=K.P(eb(a_),a_,.018),K.N(eb(a_),a_); s.band(P,N,.026,'gilt',.005,W=HW,loop=True,cols=3)
    for q0 in (-1,1): s.tube(K.P(eb(a_)+q0*.14,a_,.022),.0038,'gilt',4,W=HW,loop=True)
    def coral(p,d,L,r,dep,seed):
        rs2=np.random.RandomState(seed); q=p+d*L; m=(p+q)/2+rs2.randn(3)*L*.10; s.tube(spline(np.array([p,m,q]),4),np.linspace(r,r*.62,4),'coral',5,W=HW)
        if dep==0: s.lathe([(.0001,.0045),(.0045,.003),(.007,-.003)],q-d*.002,d,'foam',7,W=HW); return
        for g in (1,-1): e=nm(d+np.cross(d,nm(rs2.randn(3)*.4+V3(0,1,0)))*g*rs2.uniform(.45,.75)+V3(0,0,.12)); coral(q,e,L*rs2.uniform(.62,.8),r*.66,dep-1,seed*3+g+5)
    for i in range(9): a0=Q(-128+32*i); p0=K.P(eb(a0)+.10,a0,.018); n_=K.N(eb(a0),a0); coral(p0,nm(UZ+n_*.35),.056-.006*abs(i-4)*.6,.0082,2 if abs(i-4)<3 else 1,11+i)
    shell_fan(s,K.P(eb(0.)-.07,0.,.022),(0,-1,.25),(0,0,1),.072,'pearl',HW,7,1.2,.30,'gilt'); s.lathe([(.0001,.012),(.007,.010),(.011,.004),(.012,0)],K.P(eb(0.)+.06,0.,.044),(0,-1,.1),'glow',14,W=HW)
    for i in range(-6,7):
        if i: s.lathe([(.0001,.0065),(.005,.005),(.008,0)],K.P(eb(Q(22*i)),Q(22*i),.022),K.N(eb(Q(22*i)),Q(22*i)),'glow' if i%2 else 'foam',8,W=HW)
    s.finish()
# ---- surtr ---------------------------------------------------------------------------------------
def fl(s,O,d,L,w,W,seed=0,ghost=False,mat='flame'):
    """One tongue of fire: a twisting double blade."""
    rs=np.random.RandomState(seed); d=nm(V3(*d)); a=rs.rand()*6.28; R=geo.frame(d); e=R@V3(np.cos(a),np.sin(a),0); g=np.cross(d,e); x=np.linspace(0,1,9); C=np.asarray(O)+np.outer(x*L,d)+np.outer(np.sin(x*5.2+a)*L*.10*x,e)+np.outer(x**2*L*.22,UZ); r=w*np.interp(x,[0,.22,.5,.8,1],[.55,1,.72,.34,.02]); s.tube(C,r,mat,5,W=W,up=g,wx=1.5,wy=.55,ghost=ghost,tint=lambda P:np.ones((len(P),3)))
def surtr():
    bb=bodybuild(1.52,1.42,1.24,1.42,1.35)
    def prep(fg):
        bb(fg); J=fg.J; P=fg.P; w=np.clip(1-fg.grp(['Arm','Hand','Finger','UpperArm','Forearm']),0,1)*sm(1.0,1.25,P[:,2]); P=P+(P-[0,J['Spine2'][1],0])*[.12,.16,0]*w[:,None]; fg.P=P; WP.rekd(fg)
    s=god('surtr','sports_male_01',prep); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(8); s.headkeep[:]=False; s.keepmask[:]=False
    # body of glowing magma, plates of cooled rock on top
    shellpart(s,'magma',lambda V:V[:,2]<J['Neck'][2]+.06,.003,3,9500,wr=.004,seed=2)
    TW=s.torso(1.0,1.50,36,96,4); rk=lambda W,it,Wt,seed,sub=1,pr=.35:crags(s,W,it,'crust',Wt,seed,sub,None,pr)
    it=[(1.385,sd*Q(24),.066,.088,.030) for sd in (1,-1)]+[(z,sd*Q(17),.028,.042,.020) for z in (1.265,1.205,1.145) for sd in (1,-1)]+[(z,sd*Q(56),.036,.050,.022) for z in (1.30,1.22,1.14) for sd in (1,-1)]+[(1.455,0.,.024,.050,.020)]; rk(TW,it,sw,20,2)
    it=[(z,sd*Q(180-a),.044,.054,.026) for z,a in ((1.42,22),(1.34,24),(1.25,20),(1.16,18),(1.33,56),(1.23,52)) for sd in (1,-1)]; rk(TW,it,sw,60)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; Th={S_+'_Thigh':1}; U={S_+'_UpperArm':1}; FW={S_+'_Forearm':1}; W=s.limb('leg',sd,.0,1.99,40,36,bridge=6)
        rk(W,[(1.32,0.,.075,.050,.024),(1.56,Q(8),.075,.046,.022),(1.78,0.,.065,.044,.020),(1.36,Q(82),.075,.045,.020),(1.36,Q(-82),.075,.045,.020),(1.64,Q(80),.075,.040,.018),(1.64,Q(-80),.075,.040,.018),(1.38,Q(180),.085,.050,.024),(1.68,Q(180),.075,.040,.020)],C,100+sd*3); rk(W,[(1.01,0.,.056,.054,.032)],{S_+'_Calf':.6,S_+'_Thigh':.4},140+sd,2)
        rk(W,[(.40,Q(10),.075,.056,.022),(.66,Q(-4),.080,.054,.022),(.50,Q(75),.085,.052,.022),(.78,Q(80),.065,.046,.020),(.52,Q(-75),.080,.045,.018)],Th,160+sd*3)
        ft=J[S_+'_Foot']; tq=J[S_+'_Toe0']; d=nm((tq-ft)*[1,1,0]); 
        for k,(q,h,L,w,t) in enumerate(((.02,.090,.055,.052,.036),(.085,.060,.050,.056,.032),(.150,.042,.040,.052,.026))): flat(s,geo.crag((w,L,t),200+k+sd,13,1),ft*[1,1,0]+d*q+UZ*h,np.stack([np.cross(d,UZ),d,UZ],1),'crust',{S_+'_Foot':1} if k<2 else {S_+'_Toe0':.8,S_+'_Foot':.2},shade=.2)
        for k in (-1,0,1): p0=ft*[1,1,0]+d*.185+np.cross(d,UZ)*k*.030+UZ*.034; s.tube(np.array([p0,p0+d*.030+UZ*.004,p0+d*.055-UZ*.020]),[.014,.011,.001],'crust',6,W={S_+'_Toe0':1})
        W=s.limb('arm',sd,.0,2.0,44,36,bridge=6); rk(W,[(.42,Q(0),.070,.052,.022),(.62,Q(-50),.065,.044,.020),(.62,Q(55),.065,.044,.020),(.80,Q(0),.050,.046,.020),(.55,Q(180),.075,.045,.020)],U,220+sd*3)
        rk(W,[(1.24,Q(0),.060,.056,.030),(1.46,Q(-4),.070,.062,.032),(1.72,Q(4),.070,.055,.028),(1.36,Q(80),.065,.050,.024),(1.62,Q(84),.065,.046,.022),(1.36,Q(-80),.065,.050,.024),(1.62,Q(-84),.065,.046,.022),(1.45,Q(180),.075,.050,.022)],FW,240+sd*3)
        for k,t0 in enumerate((1.18,1.40,1.62)): n_=W.N(t0,Q(6)); fl_=nm(n_+nm(J[S_+'_Forearm']-J[S_+'_Hand'])*.8); p0=W.P(t0,Q(6),.030); xx=np.linspace(0,1,7); s.tube(p0+np.outer(xx*.115,fl_)+np.outer(xx**2*.03,UZ),np.interp(xx,[0,.5,1],[.022,.014,.001]),'crust',6,W=FW)
        # shoulder: a small mountain with a burning vent
        A_=J[S_+'_UpperArm']; W3={S_+'_Clavicle':.6,S_+'_UpperArm':.4}; up=nm(V3(sd*.45,0,1)); O=A_+up*.085
        flat(s,geo.crag((.135,.120,.085),260+sd,20,2),O,geo.frame(up),'crust',W3,shade=.15)
        for k in range(6): a=k/6*2*np.pi+.3; e=nm(up*.9+geo.frame(up)@V3(np.cos(a),np.sin(a),0)*.75); L=.155 if k%2 else .115; flat(s,geo.crystal(L,.036,270+k,5,.75),O+geo.frame(up)@V3(np.cos(a)*.070,np.sin(a)*.065,.030),geo.frame(e),'crust',W3,shade=.25)
        for k in range(7): a=k*2.4; fl(s,O+geo.frame(up)@V3(np.cos(a)*.032,np.sin(a)*.032,.055),up+V3(sd*.1,.35,0)+rs.randn(3)*.16,rs.uniform(.12,.22),.026,W3,k+20)
        flat(s,geo.crag((.050,.052,.026),290+sd,12,1),J[S_+'_Hand']+hand_frame(s,sd)[3]*.040+hand_frame(s,sd)[5]*.020,np.stack(hand_frame(s,sd)[4:5]+hand_frame(s,sd)[3:4]+hand_frame(s,sd)[5:6],1),'crust',{S_+'_Hand':1}); finger_plates(s,sd,'crust',.0135,claw=.034,ov=.95)
    # belt, burning war cloth
    P0=dict(thigh=.84); panel(s,'cloth',22,178,1.02,.44,.130,off=.018,amp=.016,nf=7,seed=4,rag=.22,names=['hemL'],nb=4,nv=16,step=5.,trim=None,tint=dust((.9,.8,.7),.5,.4,1.,3),**P0); panel(s,'cloth',-178,-22,1.02,.44,.130,off=.018,amp=.016,nf=7,seed=9,rag=.22,names=['hemR'],nb=4,nv=16,step=5.,tint=dust((.9,.8,.7),.5,.4,1.,5),**P0)
    panel(s,'sash',-24,24,1.04,.26,.170,off=.055,amp=.010,nf=5,seed=2,rag=.14,names=['flapF'],nb=5,nv=22,step=3.4,**P0)
    s.cinch(.985,1.10,.012); s.belt(.975,1.105,.010,fold=.003,mat='leather',rows=6,n=44); W=s.torso(.94,1.16,14,72,5)
    for i in range(13): a=Q(28+304*i/12.); flat(s,geo.crag((.032,.050,.018),320+i,13,1),W.P(1.040,a,.008),np.stack([np.cross(UZ,nm(W.N(1.04,a)*[1,1,0])),UZ,nm(W.N(1.04,a)*[1,1,0])],1),'crust',BW)
    place(s,'skull_m',W.P(1.050,0.,.035),facing((0,-1,.05)),.92,'crust',BW); 
    for sd in (1,-1): s.lathe([(.0001,.014),(.010,.010),(.012,0)],W.P(1.050,0.,.035)+V3(sd*.0245,-.050,-.005),(0,-1,0),'flame',10,W=BW)
    # cape of the player colour, burnt away at the hem
    capecloth(s,'cape','sash',1.44,.22,.20,.44,3,rag=.34,seed=5,nv=26,nu=29,nb=5,flare=.16,nf=6,amp=.030,off=.060,tint=lambda P:np.clip(sm(.24,.62,P[:,2]+.16*noise(P,.10,5)),.06,1)[:,None]*np.ones(3)); q=[p for p in s.f.parts if p['mat']=='sash'][-1]; X=q['P'].reshape(26,29,3); Wc=q['W'].reshape(26,29,-1); s.sheet(np.stack([X[-1]+[0,.002,.0],X[-1]+(X[-2]-X[-1])*.45+[0,.004,0]]),'flame',False,np.array([0,1.,0]),W=np.stack([Wc[-1],Wc[-1]]),ghost=True)
    # head: giant skull of magma, helm of rock, horns, beard and mane of fire
    C0=J['Head']+V3(0,-.030,.100); R0=facing((0,-1,-.10)); s.tube(np.array([[0,.012,1.46],[0,.010,1.55],[0,.004,1.66]]),[.105,.090,.080],'magma',16,W=lambda V:hw_(s,V)); place(s,'skull',C0,R0,1.42,'magma',HW)
    for sd in (1,-1): s.lathe([(.0001,.0150),(.008,.0125),(.013,.006),(.014,-.004)],C0+R0@(V3(sd*.0265,-.060,-.0055)*1.42),(0,-1,-.02),'flame',12,W=HW)
    Hd=lambda a,el,r:C0+V3(np.sin(a)*np.cos(el)*.112,-np.cos(a)*np.cos(el)*.135+.028,np.sin(el)*.118+.045)*r
    for i,(a,el,L,w,t) in enumerate([(0,.42,.055,.034,.022),(0,1.0,.060,.044,.026),(0,1.75,.070,.050,.028),(0,2.5,.070,.056,.030),(.55,.36,.050,.050,.024),(-.55,.36,.050,.050,.024),(.85,.85,.060,.050,.026),(-.85,.85,.060,.050,.026),(1.45,.25,.060,.052,.024),(-1.45,.25,.060,.052,.024),(2.2,.35,.065,.055,.026),(-2.2,.35,.065,.055,.026),(3.14,-.05,.070,.060,.026),(1.55,-.40,.062,.036,.018),(-1.55,-.40,.062,.036,.018)]): p0=Hd(a,el,1.0); n_=nm(p0-C0-V3(0,.028,.045)); u=UZ-n_*(UZ@n_); u=nm(u if np.linalg.norm(u)>.2 else V3(0,1,0)-n_*n_[1]); flat(s,geo.crag((w,L,t),340+i,14,1),p0,np.stack([np.cross(u,n_),u,n_],1),'crust',HW,shade=.2)
    for sd in (1,-1):
        pth=spline(np.array([[sd*.080,.0,1.800],[sd*.170,.010,1.830],[sd*.265,.0,1.880],[sd*.320,-.045,1.985],[sd*.300,-.105,2.090],[sd*.245,-.135,2.150]]),30); x=np.linspace(0,1,30); r=np.interp(x,[0,.3,.7,1],[.050,.043,.024,.002])*(1+.07*np.sin(x*60)); s.tube(pth[:22],r[:22],'crust',11,W=HW); s.tube(pth[21:],r[21:]*1.02,'flame',9,W=HW)
        for k in (4,8,12,16): s.tube(pth[k:k+2],r[k:k+2]*1.05,'flame',10,W=HW)
    for i in range(30):
        x=-1+2*(i+.5)/30; a=x*1.5; z0=1.600+.06*abs(x)**1.6; p0=V3(np.sin(a)*.088,-np.cos(a)*.112-.008,z0-.02); fl(s,p0,V3(np.sin(a)*.35,-.35*np.cos(a),-1),(.235-.12*abs(x))*rs.uniform(.8,1.15),.019,HW,60+i)
    for i in range(26): a=np.pi+(rs.rand()-.5)*3.0; el=rs.uniform(-.1,1.45); p0=Hd(a,el,1.02); fl(s,p0,nm(p0-C0)*.8+V3(0,.55,.55),rs.uniform(.13,.24),.028,HW,100+i)
    s.finish()
# ---- shared strokes for the last three ------------------------------------------------------------
def dense(P,step=.004):
    P=np.asarray(P,float); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; n=max(4,int(L[-1]/step)); q=np.linspace(0,L[-1],n); return np.stack([np.interp(q,L,P[:,k]) for k in range(P.shape[1])],1)
def zig(p,q,k,amp,seed):
    """Lightning line in a plane."""
    rs=np.random.RandomState(seed); p=np.asarray(p,float); q=np.asarray(q,float); t=np.linspace(0,1,k); t[1:-1]+=rs.uniform(-.25,.25,k-2)/k; d=q-p; n=nm(V3(-d[1],d[0],0))[:2]; z=rs.uniform(.55,1.2,k)*np.where(np.arange(k)%2,1,-1); z[0]=z[-1]=0; return p+np.outer(t,d)+np.outer(z*amp,n)
def wbolt(s,W,t0,a0,x1,y1,w,seed,mat='glow',axis=1.,k=6,amp=.013,br=2,Wt=None,on=.0021):
    """Branching lightning on a wrap: from (t0,a0) by x1,y1 metres (across, along)."""
    r=float(W.rad(np.array([t0]),np.array([a0]))[0]); rs=np.random.RandomState(seed); M=zig((0,0),(x1,y1),k,amp,seed); L=[(M,w)]
    for b in range(br): i=rs.randint(1,k-1); d=M[-1]-M[0]; an=rs.choice([-1,1])*rs.uniform(.5,.95); R=np.array([[np.cos(an),-np.sin(an)],[np.sin(an),np.cos(an)]]); L.append((zig(M[i],M[i]+R@d*rs.uniform(.28,.48),4,amp*.7,seed*7+b),w*.62))
    for m,ww in L:
        m=dense(m,.008); t=t0+m[:,1]/axis; a=a0+m[:,0]/r; ok=(t>W.ts[0])&(t<W.ts[-1])
        if ok.sum()>4: s.mark(W.P(t[ok],a[ok],0.),W.N(t[ok],a[ok]),ww,mat,h=on,W=Wt,step=.011)
def gstroke(s,p,nv,uv,w,mat,h=.0035,taper=True,step=.012):
    """Stroke on a cloth grid; uv = (down, across) fractions. It moves with the cloth."""
    P=p['P'].reshape(nv,-1,3); nu=P.shape[1]; Wt=p['W'].reshape(nv,nu,-1); N=p['N'].reshape(nv,nu,3); Lv=np.linalg.norm(np.diff(P[:,nu//2],axis=0),axis=1).sum(); Lu=np.linalg.norm(np.diff(P[nv//2],axis=0),axis=1).sum(); M=dense(np.asarray(uv,float)*[Lv,Lu],step); T=nm(np.gradient(M,axis=0)); B=np.stack([-T[:,1],T[:,0]],1); ww=w*(np.sin(np.linspace(.12,np.pi-.12,len(M)))**.6 if taper else np.ones(len(M)))
    G=np.stack([M+B*(ww*.5)[:,None],M-B*(ww*.5)[:,None]],1)/[Lv,Lu]; v=np.clip(G[...,0],0,1)*(nv-1); u=np.clip(G[...,1],0,1)*(nu-1); i=np.minimum(v.astype(int),nv-2); j=np.minimum(u.astype(int),nu-2); f=(v-i)[...,None]; g=(u-j)[...,None]; I=lambda A:(A[i,j]*(1-g)+A[i,j+1]*g)*(1-f)+(A[i+1,j]*(1-g)+A[i+1,j+1]*g)*f; n=nm(I(N)); s.sheet(I(P)+n*h,mat,False,n,W=I(Wt),ghost=True,ao=1.)
def tomoe(s,O,R,r,mat,W,h=.0,n=3,ph=0.,sg=1):
    """Swirling commas in the plane of R[:,0],R[:,1]; axis R[:,2]."""
    for i in range(n):
        a0=ph+i/n*2*np.pi; x=np.linspace(0,1,9); a=a0+sg*x*2.35; q=r*lerp(.52,.97,x**.8); w=r*np.interp(x,[0,.05,.16,.32,.6,1],[.06,.24,.31,.25,.13,.008]); w[-1]=.0006; s.tube(np.asarray(O)+np.outer(np.cos(a)*q,R[:,0])+np.outer(np.sin(a)*q,R[:,1])+R[:,2]*h,w,mat,4,W=W,up=R[:,2],wx=1.,wy=.16,ghost=True)
def zblade(s,O,d,side,up,L,w,mat,W,seed=0,k=5,amp=.10,th=.35,ghost=False):
    """Solid bolt of lightning tapering to a point."""
    M=zig((0,0),(L,0),k,amp*L,seed); M=dense(M,L/16); x=np.linspace(0,1,len(M)); s.tube(np.asarray(O)+np.outer(M[:,0],nm(V3(*d)))+np.outer(M[:,1],nm(V3(*side))),w*np.interp(x,[0,.12,.6,1],[.8,1,.62,.02]),mat,4,W=W,up=up,wy=th,ghost=ghost,flat=True)
# ---- raijin --------------------------------------------------------------------------------------
def oni(P):
    A=np.c_[np.abs(P[:,0]),P[:,1:]]; d=ell(A,(0,-.012,1.700),(.092,.112,.128)); d=sU(d,ell(A,(0,-.050,1.604),(.066,.078,.050)),.030)
    d=sU(d,path_(A,[(.004,-.126,1.718),(.030,-.128,1.722),(.060,-.106,1.748),(.082,-.062,1.772)],[.013,.018,.016,.007],.008),.010); d=sU(d,ell(A,(.056,-.094,1.668),(.024,.026,.020)),.012); d=sU(d,path_(A,[(0,-.120,1.722),(0,-.138,1.700),(0,-.156,1.674)],[.010,.013,.018],.01),.010); d=sU(d,ell(A,(.017,-.140,1.670),(.013,.014,.010)),.006)
    d=sU(d,path_(A,[(0,-.128,1.650),(.034,-.120,1.654),(.066,-.080,1.660),(.062,-.082,1.612),(.036,-.116,1.592),(0,-.126,1.586)],[.013,.013,.012,.011,.013,.014],.008),.008)
    d=sS(d,path_(A,[(0,-.142,1.621),(.030,-.132,1.623),(.056,-.094,1.638)],[.0225,.0215,.010],.006),.004); d=sS(d,path_(A,[(.017,-.128,1.696),(.034,-.122,1.700),(.054,-.104,1.711)],[.0085,.0125,.007],.006),.004); d=sS(d,ell(A,(.014,-.158,1.662),(.006,.010,.005)),.003)
    for a in ([(.024,-.138,1.676),(.046,-.118,1.656),(.074,-.074,1.640)],[(.020,-.112,1.752),(.040,-.104,1.768),(.066,-.076,1.788)],[(0,-.118,1.760),(.018,-.112,1.772),(.034,-.100,1.794)],[(.010,-.140,1.742),(.006,-.128,1.760)]): d=sS(d,path_(A,a,.0030,.002),.004)
    return np.maximum(d,A[:,1]-.006)
def raijin():
    s=god('raijin','sports_male_01',bodybuild(1.44,1.30,1.16,1.30,1.35)); J=s.J; fg=s.f; HW,SW,BW,sw=s.HW,s.SW,s.BW,s.sw; rs=np.random.RandomState(5); s.headkeep=fg.P[:,2]<1.625
    TONE=np.array([.50,.47,.98]); s.keepmask=fg.P[:,2]>.98; bp=skin_tone(s,'body',TONE,1.7); creases(bp,.95,(.40,.32,.52)); bp.save(86); skin_tone(s,'head',TONE,1.4).save(84)
    TB=s.torso(1.04,1.49,44,96,0,tree=s.ptree); AB={sd:s.limb('arm',sd,-.05,2.0,40,40,.14,0,tree=s.ptree) for sd in (1,-1)}
    # lightning burnt into the skin
    for sd in (1,-1):
        for i,(t0,a0,x,y,w,b) in enumerate(((1.375,.10,.150,.050,.0120,2),(1.350,.12,.130,-.060,.0100,2),(1.285,.10,.085,-.030,.0080,1),(1.215,.12,.095,-.045,.0080,1),(1.150,.10,.070,-.050,.0070,1))): wbolt(s,TB,t0,sd*a0,sd*x,y,w,31+i*3+(sd>0)*50,br=b)
        for i,(t0,a0,x,y,w,b) in enumerate(((1.42,2.95,-.140,.030,.011,2),(1.34,2.95,-.150,-.050,.011,2),(1.24,2.98,-.110,-.060,.009,2))): wbolt(s,TB,t0,sd*a0,sd*x,y,w,81+i*3+(sd>0)*50,br=b)
        for i,(t0,a0,x,y,w) in enumerate(((.05,.1,.02,.235,.0115),(.10,1.2,-.03,.190,.0095),(.10,-1.3,.03,.190,.0095),(.12,2.6,.02,.170,.0085))): wbolt(s,AB[sd],t0,a0,x,y,w,121+i*3+(sd>0)*50,axis=.29,k=8,br=3)
    s.mark(TB.P(np.linspace(1.10,1.42,30),np.full(30,np.pi),0.),TB.N(np.linspace(1.10,1.42,30),np.full(30,np.pi)),.012)
    # trousers, boots, iron greaves
    trousers(s,'cloth',[.02,.2,.5,.85,1.10,1.26],[.004,.014,.026,.036,.032,.004],amp=.013,seed=6,nt=20,na=28); shellpart(s,'cloth',lambda V:(V[:,2]>.72)&(V[:,2]<1.02)&(s.armw(s.WP)<.4),.006,8,800); boots(s,'leather','leather',top=.20)
    for sd in (1,-1):
        S_='L' if sd>0 else 'R'; C={S_+'_Calf':1}; W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); t=np.linspace(1.16,1.96,8)[:,None]; A=np.broadcast_to(np.arange(26)/26*2*np.pi,(8,26)); s.sheet(W.P(t,A,smp(t,[1.16,1.2,1.5,1.8,1.96],[.010,.006,.005,.004,.010])),'leather',True,W=C)
        for t0,t1,h in ((1.60,1.95,.010),(1.38,1.70,.012),(1.16,1.48,.013)): lame(s,W,t1,t0,Q(-104),Q(104),'iron',h,h+.007,5,13,'gilt',point=-.07,crease=.014,Wt=C,tr=.0030)
        for t0 in (1.27,1.88): s.ring(W,t0,.026,'sash',.012,W=C,n=22)
        W2=s.limb('leg',sd,.84,1.22,12,32,bridge=6); KW={S_+'_Calf':.75,S_+'_Thigh':.25}; lame(s,W2,1.13,.88,Q(-58),Q(58),'iron',.012,.018,7,13,'gilt',round_=.2,point=-.05,dome=.016,crease=.006,Wt=KW,tr=.0032); n_=W2.N(1.02,0.); R=facing(n_); R=np.stack([R[:,0],R[:,2],n_],1); s.lathe([(.0001,.007),(.024,.005),(.028,-.004)],W2.P(1.02,0.,.034),n_,'gilt',18,W=KW); tomoe(s,W2.P(1.02,0.,.041),R,.022,'glow',KW,sg=sd)
        W=s.limb('leg',sd,1.0,1.99,24,36,bridge=6); on_cloth(s,lambda:[wbolt(s,W,1.40,a0,x,.170,.0125,200+i+(sd>0)*9,axis=.40,k=7,br=1,Wt=C) for i,(a0,x) in enumerate(((.55,.02),(-.55,-.02)))])
    # war skirt with storm marks
    P0=dict(thigh=.84)
    for sd,n_ in ((1,'hemL'),(-1,'hemR')):
        a0,a1=(20,178) if sd>0 else (-178,-20); k=len(s.f.parts); P=panel(s,'cloth',a0,a1,1.03,.40,.150,off=.008,amp=.018,nf=7,seed=4+sd,rag=.12,names=[n_],nb=4,nv=18,step=4.6,trim='gilt',trimw=.016,tint=dust((.9,.85,1.),.75,.4,1.,3),**P0); p=s.f.parts[k]
        for i in range(5): u=(i+.7)/5.4; M=zig((.93,u),(.36+.12*(i%2),u+rs.uniform(-.04,.04)),7,.045,300+i+(sd>0)*20); gstroke(s,p,len(P),M,.017,'glow'); gstroke(s,p,len(P),zig(M[2],M[2]+[-.16,.07*(1 if i%2 else -1)],4,.022,320+i),.010,'glow')
    k=len(s.f.parts); P=panel(s,'sash',-20,20,1.04,.24,.172,off=.052,amp=.007,nf=4,seed=2,names=['flapF'],nb=5,trim='gilt',trimw=.013,point=.08,nv=24,step=3.,**P0); p=s.f.parts[k]
    gstroke(s,p,len(P),[(.30,.62),(.55,.30),(.53,.58),(.84,.42)],.034,'glow',h=.005)
    s.cinch(.985,1.10,.006); W=s.torso(.70,1.06,18,72,6,gap=.40); tw=thighmix(s,.72)
    for i in range(8):
        a=Q(34+i*(360-68)/7.); G=polar_plate(s,W,a,np.pi/9*1.02,1.000,.800,.014,.036,'iron','gilt',Wt=tw,crease=.008,nv=5); N_=gridN(G); N_=N_*np.sign((N_*(G-[0,0,G[...,2].mean()])).sum()); s.lathe([(.0001,.007),(.007,.005),(.010,0)],G[3,3]+N_[3,3]*.002,N_[3,3],'glow',9,W=tw)
    s.belt(.990,1.100,.003,fold=.003,mat='leather',rows=6,n=44); W=s.torso(.94,1.16,14,72,5); an=np.linspace(0,2*np.pi,48,endpoint=False); rope(s,W.P(1.050-.018*np.cos(an),an,.012),.026,'sash',BW,3,18,4,130)
    c=W.P(1.035,0.,.055); n_=nm(V3(0,-1,.12)); R=facing(n_); R=np.stack([R[:,0],R[:,2],n_],1); s.lathe([(.0001,.010),(.050,.010),(.054,.018),(.062,.018),(.068,.010),(.070,-.02)],c,n_,'gilt',28,W=BW); s.lathe([(.0001,.0112),(.050,.0112)],c,n_,'iron',24,W=BW); tomoe(s,c+n_*.0135,R,.045,'glow',BW)
    for sd,l in ((1,.46),(-1,.38)): k0=c+[sd*.055,.02,-.02]; ribbon_tail(s,'sashK','Pelvis',[k0,k0+[sd*.035,-.030,-.12],k0+[sd*.055,-.045,-.28],k0+[sd*.060,-.050,-l]],[.030,.044,.052,.046],'sash',seed=6+sd,nb=4,rag=.05,nv=14,nu=5,use='sashK' if sd<0 else None)
    # arms: iron gauntlets with bolt fins; one-piece shoulder caps
    for sd in (1,-1):
        S_,H,K,d,a,o=hand_frame(s,sd); FW={S_+'_Forearm':1}; U={S_+'_UpperArm':1}; W=s.limb('arm',sd,1.0,2.0,26,40,bridge=8); t=np.linspace(1.22,1.98,13)[:,None]; A=np.broadcast_to(np.arange(28)/28*2*np.pi,(13,28)); s.sheet(W.P(t,A,smp(t,[1.22,1.26,1.55,1.80,1.98],[.018,.014,.011,.014,.020])),'iron',True,W=FW)
        for t0,t1 in ((1.62,1.95),(1.22,1.70)): lame(s,W,t1,t0,Q(-90),Q(98),'iron',.018,.032,5,15,'gilt',point=-.06,crease=.010,Wt=FW,tr=.0032)
        for t0 in (1.235,1.965): s.ring(W,t0,.020,'gilt',.020,W=FW,n=24)
        s.ring(W,1.58,.028,'sash',.016,W=FW,n=24); on_cloth(s,lambda:[wbolt(s,W,1.30,a0,.0,.150,.0110,240+i+(sd>0)*9,axis=.26,k=7,br=1,Wt=FW) for i,a0 in enumerate((Q(28),Q(-28),Q(180)))])
        bd=nm(J[S_+'_Forearm']-H)
        for i,(t0,L) in enumerate(((1.34,.150),(1.56,.115),(1.78,.085))): n_=W.N(t0,0.); zblade(s,W.P(t0,0.,.022),bd*.75+n_*.62,n_*.75-bd*.62,np.cross(bd,n_),L,.018,'gilt',FW,4,5,.09)
        finger_plates(s,sd,'iron',.0125,claw=.026,clawmat='gilt',ov=1.0); MC=(K[0]+K[3])/2; flat(s,geo.crag((.050,.052,.016),7,15,2,box=.9),H*.45+MC*.55+o*.018,np.stack([a,d,o],1),'iron',{S_+'_Hand':1}); R=np.stack([a,d,o],1); tomoe(s,H*.45+MC*.55+o*.0345,R,.022,'glow',{S_+'_Hand':1},sg=sd)
        W4=s.limb('arm',sd,.2,1.0,16,32,bridge=5)
        for t0,w_,m_,h_ in ((.70,.030,'gilt',.004),(.70,.012,'iron',.0072)): s.ring(W4,t0,w_,m_,h_,W=U,n=24)
        out,(A_,d2,u,v)=pauldron(s,sd,'iron','gilt',3,1.10,drop=.105,flare=.018,point=.026,crease=.010,over=1.45,base=.112,rise=.006,tr=.0034); W3={S_+'_Clavicle':.6,S_+'_UpperArm':.4}
        for i,(x,L) in enumerate(((-.030,.115),(.010,.165),(.052,.120))): zblade(s,A_+d2*x+u*.092,nm(u*.9+d2*(.25+.18*i)),nm(d2-u*.4),v,L,.022,'gilt',W3,9+i,5,.10)
    # scarf and prayer beads in the player colour
    neckwrap(s,'sash',r=(.070,.135),z=(.050,-.070),K=4,amp=.008,seed=2,nu=44,nv=15,front=.03,bulge=.024)
    for sd,l in ((1,.0),(-1,.08)): ribbon_tail(s,'scarf'+'LR'[sd<0],'Spine2',[[sd*.035,.110,1.475],[sd*.085,.190,1.42],[sd*.120,.235,1.20],[sd*.150,.260,.98],[sd*.165,.290,.74+l]],[.040,.070,.085,.090,.070],'sash',seed=3+sd,nb=5,rag=.09,nv=22,nu=6,twist=.6,root=.3)
    # drums of thunder on a broken ring behind the back
    C=V3(0,.315,1.530); RR=.455; X_,Z_,Y_=V3(1,0,0),UZ,V3(0,-1,0); rp=lambda a,r=RR,y=0.:C+np.outer(np.sin(a),X_)*np.reshape(r,(-1,1))+np.outer(np.cos(a),Z_)*np.reshape(r,(-1,1))+Y_*y; aa=np.linspace(Q(-158),Q(158),64)
    s.tube(rp(aa),.0125,'iron',7,W=SW,ghost=True)
    for q0 in (-1,1): s.tube(rp(aa,RR+q0*.0155,0.),.0042,'gilt',4,W=SW,ghost=True)
    for sd in (1,-1): e=nm(rp(np.array([Q(162*sd)]))[0]-rp(np.array([Q(152*sd)]))[0]); zblade(s,rp(np.array([Q(156*sd)]))[0],e,np.cross(e,Y_),Y_,.150,.026,'gilt',SW,3,5,.10,ghost=True)
    RT=np.stack([X_,Z_,Y_],1)
    for i in range(7):
        a=Q(-135+45*i); c=rp(np.array([a]))[0]; k=1. if i%2 else 1.12; k=1.22 if i==3 else k; r=.082*k; h=.050*k
        s.lathe([(r*.90,-h),(r*1.02,-h*.6),(r*1.10,0),(r*1.02,h*.6),(r*.90,h)],c,Y_,'mask',22,W=SW,ghost=True)
        for q0 in (-1,1): s.lathe([(.0001,h*1.02),(r*.80,h*1.02),(r*.84,h*1.12),(r*.94,h*1.16),(r*1.01,h*1.02),(r*1.0,h*.80)],c,Y_*q0,'gilt',22,W=SW,ghost=True); s.lathe([(.0001,h*1.06),(r*.81,h*1.06)],c,Y_*q0,'bone',22,W=SW,ghost=True); tomoe(s,c+Y_*q0*h*1.10,np.stack([X_,Z_,Y_*q0],1),r*.74,'glow',SW,ph=.4*i,sg=q0)
        s.lathe([(r*1.105,-.008*k),(r*1.12,0),(r*1.105,.008*k)],c,Y_,'sash',22,W=SW,ghost=True)
        e=nm(c-C); 
        if i%2: zblade(s,c+e*r*1.08,e,np.cross(e,Y_),Y_,.115,.018,'glow',SW,12+i,5,.12,ghost=True)
        else:
            for q0 in (-.30,0,.30): e2=nm(e+np.cross(e,Y_)*q0*1.5); zblade(s,c+e2*r*1.06,e2,np.cross(e2,Y_),Y_,.075 if q0 else .110,.015,'gilt',SW,22+i,4,.10,ghost=True)
    for i in range(6): # arcs jumping from drum to drum
        a0,a1=Q(-135+45*i+11),Q(-135+45*(i+1)-11)
        for j,(r0,w) in enumerate(((.040,.0052),(-.036,.0042))): x=np.linspace(0,1,9); z=np.random.RandomState(40+i*2+j).uniform(.4,1,9)*np.where(np.arange(9)%2,1,-1)*.026; z[0]=z[-1]=0; P=dense(rp(lerp(a0,a1,x),RR+r0*np.sin(np.pi*x)+z,.01+.02*j),.018); s.tube(P,w*np.interp(np.linspace(0,1,len(P)),[0,.1,.9,1],[.3,1,1,.3]),'arc' if j else 'glow',4,W=SW,ghost=True)
    for sd in (1,-1): p0=V3(sd*.070,.115,1.40); p1=rp(np.array([Q(sd*112)]))[0]; s.tube(spline([p0,p0+[sd*.06,.11,.02],p1],9),[.012,.011,.010,.009,.008,.008,.008,.008,.009],'iron',6,W=SW,ghost=True)
    # oni face
    V,F,_=WP.iso(oni,(-.12,-.20,1.53),(.12,.03,1.85),.0036,6400,name='oni'); sculpt(s,oni,V,F,np.eye(3),V3(0,0,0),'mask',HW,tint=lambda P:np.clip(1-.75*np.exp(-((P[:,2]-1.622)/.016)**2)*(np.abs(P[:,0])<.05)*(P[:,1]>-.122),.1,1)[:,None]*np.ones(3))
    s.lathe([(.0001,.012),(.052,.006),(.060,-.02)],V3(0,-.094,1.622),(0,-1,0),'arc',18,W=HW)
    for sd in (1,-1):
        e=V3(sd*.0345,-.1095,1.7005); s.tube(np.array([e+[-sd*.017,-.004,-.0045],e+[-sd*.006,-.004,-.0005],e+[sd*.006,-.002,.003],e+[sd*.019,.008,.0085]]),[.003,.0078,.0074,.002],'glow',7,W=HW,wx=.95,wy=.6,up=(0,-1,0))
        for i,(x,y,z,L,r) in enumerate(((.007,-.138,1.643,-.014,.0055),(.020,-.134,1.644,-.014,.0055),(.035,-.124,1.647,-.040,.0088),(.049,-.103,1.650,-.016,.0052),(.008,-.134,1.601,.014,.0055),(.023,-.128,1.602,.036,.0085),(.038,-.112,1.606,.015,.0055),(.049,-.095,1.614,.013,.0050))): s.tube(np.array([[sd*x,y+.004,z-L*.25],[sd*x,y,z+L*.25],[sd*(x+.05*abs(L)),y-.10*abs(L),z+L*.65],[sd*(x+.02*abs(L)),y-.02*abs(L),z+L]]),[r,r,r*.7,.0005],'bone',7,W=HW)
        # gold brows shaped like bolts, horns
        zblade(s,V3(sd*.010,-.141,1.730),(sd*.80,.34,.50),(-sd*.5,.0,.8),V3(sd*.3,-1,.2),.098,.0125,'gilt',HW,2,4,.09)
        O=V3(sd*.052,-.074,1.792); P=horn(s,O,[[0,0,-.02],[sd*.030,-.026,.040],[sd*.075,-.030,.105],[sd*.095,-.010,.185],[sd*.075,.015,.255],[sd*.085,.020,.300]],[.026,.025,.020,.014,.008,.001],'iron',wx=1.1,wy=1.,n=9,m=22)
        for k_ in (3,6,9,12): s.tube(P[k_:k_+2],np.interp([k_,k_+1],np.linspace(0,21,6),[.026,.025,.020,.014,.008,.001])*1.07,'glow',9,W=HW,wx=1.1,wy=1.)
        s.lathe([(.030,-.010),(.034,0),(.030,.010),(.024,.012)],O,(sd*.4,-.3,1),'gilt',16,W=HW)
    flat(s,geo.crystal(.036,.010,3),V3(0,-.128,1.762),np.stack([V3(1,0,0),V3(0,-.94,-.35),V3(0,-.35,.94)],1),'glow',HW); s.tube(np.array([[-.066,-.078,1.792],[-.034,-.106,1.789],[0,-.116,1.786],[.034,-.106,1.789],[.066,-.078,1.792]]),.0060,'gilt',6,W=HW)
    # mane standing on end
    Hc=V3(0,.0,1.715); s.lathe([(.001,.118),(.045,.108),(.078,.076),(.092,.030),(.090,-.03),(.078,-.085),(.055,-.11)],Hc,UZ,'hair',20,W=HW)
    for i in range(64):
        g=i*2.39996; el=np.interp(i,[0,64],[1.50,-.55]); D=V3(np.cos(el)*np.sin(g),np.cos(el)*abs(np.cos(g))*1.0+.05,np.sin(el)); D=nm(D); p0=Hc+D*[.086,.092,.108]
        L=rs.uniform(.20,.36)*(1-.35*max(0,-np.sin(el))*1.); e=nm(D*[1.0,.75,.8]+V3(0,.22,.95)); sd=np.sign(D[0]) or 1; kx=rs.choice([-1,1]); n2=nm(np.cross(e,V3(0,-1,.1))); P=np.array([p0-D*.02,p0+D*.045+e*L*.10,p0+D*.055+e*L*.42+n2*kx*.022,p0+D*.040+e*L*.72-n2*kx*.018,p0+D*.050+e*L+n2*kx*.016]); r=rs.uniform(.017,.026); m='glow' if i%7==3 else 'hair'; lock(s,P,[r*.8,r*1.15,r*.95,r*.55,.0008],m,HW,7,12,tint=None if m=='glow' else (.70+.3*rs.rand())*np.ones(3),wx=1.35)
    for sd in (1,-1):
        for i in range(5): p0=V3(sd*(.078-.004*i),-.030-.014*i,1.640-.016*i); lock(s,[p0+[-sd*.01,.01,0],p0+[sd*.028,.0,-.012],p0+[sd*.048,.006,-.050],p0+[sd*.064,.010,-.066-.008*i]],[.010,.015,.010,.0006],'hair',HW,7,10)
    s.finish()
