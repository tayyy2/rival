# Elemental gods: poseidon, surtr, raijin, fujin, gaia
import looks_new as LN, geo
from looks_new import *
from wp_copy import ell,cap_,path_,box_,sU,sS
class God(New):
    def finish(s):
        J=s.J
        for n,par,p in (('fx_chest','Spine2',(0,-.17,1.36)),('fx_head','Head',(0,-.02,1.72)),('fx_back','Spine2',(0,.24,1.38)),*((f'fx_hand_{S_}',S_+'_Hand',J[S_+'_Hand']+nm(J[S_+'_Finger2']-J[S_+'_Hand'])*.075) for S_ in 'LR')): s.bones.append((n,par,np.asarray(p,float),False))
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
