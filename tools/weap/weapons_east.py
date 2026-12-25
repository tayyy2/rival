import sys,os,re;H='@TOOLS@';sys.path.insert(0,H+'/weap')
src=open(H+'/weap/weapons.py').read(); exec(src[:src.index('ALL=dict(')].replace("os.path.dirname(os.path.abspath(__file__))","'"+H+"/weap'"))
L_=open(H+'/weap/lib.py').read(); e=L_[L_.index('def export('):L_.index('# ---------- profile helpers')]
e=e.replace("d=os.path.join('@REPO@/public/assets/weapons',name);os.makedirs(d,exist_ok=True)","d='"+H+"/east/wout'"); assert 'east/wout' in e; exec(e)
def cavity(b): return b
def sdfpart(m,name,band,O,R,scale,tint=1.,uvk=1.):
    z=np.load(f'{H}/east/sculpt_{name}.npz'); V,F,N=z['V'],z['F'],z['N']; R=np.asarray(R,float); X=(V*scale)@R.T+np.asarray(O,float); T=X[F]; ax=np.abs(N[F].mean(1)).argmax(1); U=V[F]*scale; uv=np.zeros((len(F),3,2)); 
    for k,(a,b) in enumerate(((1,2),(0,2),(0,1))): q=ax==k; uv[q,:,0]=U[q][:,:,a]/band.Lu; uv[q,:,1]=np.abs(((U[q][:,:,b]/band.Lv*1.)+.5)%2-1)*.9+.05
    m.tris(T,uv,np.zeros(len(F),int),band,tint)
def bend_shaft(m,B,y0,y1,r,n,bend,step=.035,joints=(),ex=1.,ez=1.,shape=None,disp=False,cap0=True,cap1=True): 
    ys=shaft_y(y0,y1,step,joints); rr=r(ys) if callable(r) else np.full(len(ys),r); m.lathe(list(zip(ys,rr)),B,n,ex=ex,ez=ez,bend=bend,shape=shape,disp=disp,cap0=cap0,cap1=cap1)
def ringsweep(m,B,yc,zc,R0,r,n=16,k=8,ang=0.): # torus in the y-z plane
    pass
BONE=(col(.80,.73,.58),col(.40,.32,.21))
def edgeblade(m,B,c,wd,th,Lv,tipcap=False,bev=.45,n_=None,spinew=.7,nick=0.):
    """Curved single-edged blade: centreline of the back c, width profile towards the cutting side, in the y-z plane."""
    c=np.asarray(c,float); t=np.gradient(c,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); nr=np.stack([-t[:,1],t[:,0]],1); st=[];v=[]
    prof=[(0.,.55),(.05,1.),(.50,.92),(.70,.72),(1.,.0),(.70,-.72),(.50,-.92),(.05,-1.),(0.,-.55)]
    for i in range(len(c)):
        w=wd[i]; h=th[i]; st.append([(b*h,c[i,0]+nr[i,0]*a*w,c[i,1]+nr[i,1]*a*w) for a,b in prof]); v.append([(1-a)*w/Lv for a,b in prof]+[w/Lv])
    s_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]; m.loft(np.array(st),B,s_/B.Lu,np.clip(np.array(v),0,1),hc=(0,1,3,4,5,7,8),cap1=False)
def bright(b,w0,w1,k=.94):
    """Honed edge that stays light from every angle: pale, half-metal, softly polished."""
    U,V=grid(b.h,b.Lu,b.Lv); e=np.clip((w1-V)/(w1-w0),0,1); e=e*e*(3-2*e); b.rgb=mix(b.rgb,np.ones((b.h,W,3))*k,e*.90); b.metal=b.metal*(1-.55*e) if np.ndim(b.metal) else b.metal; b.rough=b.rough*(1-e)+.36*e
def scythe():
    m=Mesh(); seed(91)
    wd=wood(190,.9,.105,'ash_veneer',(.34,.30,.29),contrast=1.5,sat=.6,crop=(.1,.42),rough=.5,dirt=.5); bl=blade(230,1.0,.215,edge=.10,seedn=92,tone=0.,dirt=.9); bl.rgb*=.66; bl.rough+=.06; bright(bl,.030,.052)
    ir=metal(150,.35,.10,*IRON,seedn=93,rough=.44,pat=.55,hammer=9e-5,mdark=.85); lt=leather(116,.30,.105,(.34,.28,.28),.018,seedn=94); bo=metal(170,.30,.10,*BONE,seedn=95,rough=.55,pat=.5,mdark=0.); bo.metal*=0; bo.rough=np.clip(bo.rough+.18,0,1)
    en=engraved(90,.105,.105,col(.42,.41,.40),col(.12,.115,.11),'scroll',seedn=96,dep=.0006)
    bend=lambda y:np.where(np.asarray(y)>.25,-.44*np.clip((np.asarray(y)-.25)/1.15,0,1)**2*(1-np.clip((np.asarray(y)-.25)/1.15,0,1)),np.where(np.asarray(y)<-.25,.035*((np.asarray(y)+.25)/.45)**2,0.))
    r=.0158; bend_shaft(m,wd,-.640,1.330,lambda y:r+(.0011*np.sin(y*37)+.0009*np.sin(y*91))*sst(.2,.3,np.abs(y)),18,bend,.030)
    for a,b in ((-.13,.13),(.42,.60),(-.52,-.44)):
        bend_shaft(m,lt,a,b,r+.0022,20,bend,.012,disp=True,cap0=False,cap1=False)
        for y in (a-.004,b+.004): collar(m,ir,y,r+.0052,.010,20,bend=bend)
    # vertebrae climbing the upper shaft
    for i,y in enumerate(np.linspace(.70,1.17,9)):
        k=.85+.045*i; z=float(bend(y)); collar(m,bo,y,(r+.0085)*k,.026,14,b=.006,bend=bend)
        f=np.linspace(0,1,7); 
        for s in (-1,): sweep(m,np.c_[y+.020*f**1.4+.004,z-(r+.004)-.040*k*f],np.interp(f,[0,.4,1],[.0100,.0072,.0010])*k,np.interp(f,[0,1],[.0065,.0008]),bo,[(1,0),(.6,.8),(0,1),(-.6,.8),(-1,0),(-.6,-.8),(0,-1),(.6,-.8)],cap1=False)
        for s in (1,-1): 
            P0=len(m.P); f=np.linspace(0,1,5); st=np.array([[(s*(r+.002+.022*k*t),y-.004+.010*t+np.sin(a)*.0062*(1-.72*t)*k,z+np.cos(a)*.0058*(1-.72*t)*k) for a in np.arange(7)/7*2*np.pi] for t in f]); m.loft(st,bo,f*.03/bo.Lu,np.linspace(0,.4,8),cap0=False)
    # iron head: socket and skull
    z1=float(bend(1.29)); 
    m.lathe(rnd([(1.205,r*.8,0),(1.205,r+.0070),(1.216,r+.0070),(1.218,r+.0045),(1.240,r+.0045)],.0012),ir,22,bend=bend,cap1=False); m.lathe([(1.240,r+.0045),(1.275,r+.0058)],en,22,bend=bend,cap0=False,cap1=False); m.lathe(rnd([(1.275,r+.0058,0),(1.276,r+.0085),(1.360,r+.0100),(1.372,r+.0060),(1.390,.012,.004),(1.440,.0040,.003),(1.450,.0004,0)],.0016),ir,22,bend=lambda y:np.full(np.shape(y),z1),cap0=False)
    # blade: long crescent, cutting edge inside
    f=np.linspace(0,1,44); q=bez((1.352,z1-.055),(1.560,.33),(1.420,1.02),(.700,1.150))(f); wd_=np.interp(f,[0,.04,.10,.22,.5,.8,.93,1],[.046,.090,.150,.186,.178,.110,.050,.0012]); wd_=np.convolve(np.pad(wd_,2,'edge'),[.1,.2,.4,.2,.1],'valid'); wd_[-1]=.001; th=np.interp(f,[0,.1,.6,1],[.0100,.0084,.0056,.0006]); edgeblade(m,bl,q,wd_,th,.215)
    # rib along the back with thorns
    t=np.gradient(q,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); up=np.stack([t[:,1],-t[:,0]],1); oc8=[(np.cos(a),np.sin(a)) for a in np.arange(8)/8*2*np.pi]; sweep(m,q[:40]+up[:40]*.002,np.interp(f[:40],[0,1],[.0115,.0040]),np.interp(f[:40],[0,1],[.0135,.0040]),ir,oc8)
    for f0,L,w in ((.10,.105,.024),(.23,.085,.021),(.36,.065,.018),(.49,.048,.014),(.62,.034,.010)):
        i=int(f0*43); g=np.linspace(0,1,8)[:,None]; base=q[i]; P=base+up[i]*L*g-t[i]*L*.75*g**1.8; sweep(m,P,np.interp(g[:,0],[0,.4,1],[w,w*.62,.0006]),np.interp(g[:,0],[0,1],[.0070,.0006]),ir,[(1,0),(0,1),(-1,0),(0,-1)],hc=(0,1,2,3),cap1=False)
    # short counter-hook behind
    g=np.linspace(0,1,14); P=bez((1.335,z1-.012),(1.350,z1-.100),(1.320,z1-.190),(1.190,z1-.240))(g); sweep(m,P,np.interp(g,[0,.2,.6,1],[.032,.029,.020,.0007]),np.interp(g,[0,.6,1],[.0085,.0055,.0006]),bl,[(1,0),(.4,.85),(0,1),(-.5,.8),(-1,0),(-.5,-.8),(0,-1),(.4,-.85)],hc=(0,4),v=[0,.1,.2,.1,0,.1,.2,.1,0],cap1=False)
    for s in (1,-1): # skull on both faces of the socket, looking sideways
        sdfpart(m,'skull',bo,(s*.020,1.335,z1+.018),np.stack([V3_(0,0,-s),V3_(-s,0,0),V3_(0,1,0)],1),.74)
        for y,z in ((1.295,.010),(1.375,.062),(1.372,-.028)): rivet(m,ir,s*(.0095 if z>.03 or z<0 else r+.0085),y,z1+z,0+.0055,.004,s,10)
    # pointed ferrule
    b0=float(bend(-.62)); m.lathe(rnd([(-.560,r*.8,0),(-.560,r+.0050),(-.572,r+.0050),(-.574,r+.0028),(-.622,r+.0022),(-.624,r+.0048),(-.634,r+.0048),(-.640,.0125),(-.698,.0010,.002),(-.700,.0004,0)],.0014),ir,18,bend=bend)
    export('scythe',m,[wd,bl,ir,lt,bo,en],q=(92,91,84))
V3_=lambda *a:np.array(a,float)
def waraxe():
    m=Mesh(); seed(101)
    wd=wood(210,.8,.105,'oak_veneer_01',(.72,.52,.38),contrast=1.5,sat=1.1,crop=(.1,.42),rough=.46,dirt=.45); bl=blade(250,.60,.290,edge=.13,seedn=102,tone=0.,dirt=.75); bright(bl,.012,.040,.88); ir=metal(150,.35,.10,*IRON,seedn=103,rough=.44,pat=.5,hammer=8e-5,mdark=.85); lt=leather(150,.30,.105,(.52,.36,.30),.016,seedn=104); br=metal(90,.25,.10,*BRASS,seedn=105,rough=.32,pat=.4); cj=cord(80,.21,.105,col(.22,.14,.10),.0036,seedn=106)
    # runes and a knotwork border etched into the cheek of the blade
    h=bl.h; U,V=grid(h,bl.Lu,bl.Lv); E=np.zeros((h,W)); rs=np.random.default_rng(9)
    glyph=[[((0,0),(0,1)),((0,1),(.5,.7)),((0,.6),(.5,.3))],[((0,0),(0,1)),((0,1),(.5,.5)),((.5,.5),(0,.2))],[((0,0),(0,1)),((0,.5),(.5,1)),((0,.5),(.5,0))],[((.25,0),(.25,1)),((0,.7),(.5,.4))],[((0,0),(0,1)),((.5,0),(.5,1)),((0,.7),(.5,.35))],[((0,0),(.25,1)),((.25,1),(.5,0))],[((.25,0),(.25,1)),((.25,1),(0,.7)),((.25,1),(.5,.7))]]
    k=0
    for u0 in np.arange(.0,.58,.048):
        g=glyph[k%7]; k+=1
        for a,b in g: d,_=polydist(U,V,[(u0+.006+a[0]*.046,.100+a[1]*.048),(u0+.006+b[0]*.046,.100+b[1]*.048)]); E=np.maximum(E,np.exp(-(d/.0026)**2))
    for v0 in (.086,.162): E=np.maximum(E,np.exp(-((V-v0)/.0016)**2))
    kn=np.exp(-((V-(.190+.011*np.sin(U/.60*2*np.pi*14)))/.0026)**2)+np.exp(-((V-(.190-.011*np.sin(U/.60*2*np.pi*14)))/.0026)**2); E=np.clip(np.maximum(E,kn),0,1); bl.hgt-=E*4e-4; bl.rgb=mix(bl.rgb,np.ones((h,W,3))*col(.13,.115,.10),E*.9); bl.rough=np.clip(bl.rough+.25*E,0,1)
    r=.0148; bend=lambda y:.012*np.sin((np.asarray(y)+.15)/.75*np.pi)*1.-.0075; ex=.82
    ys=shaft_y(-.140,.560,.03); m.lathe([(y,r*(1+.10*np.exp(-((y+.13)/.03)**2))) for y in ys],wd,20,ex=ex,bend=bend)
    m.lathe([(y,r+.0018) for y in np.linspace(-.095,.085,40)],lt,20,ex=ex,bend=bend,disp=True,cap0=False,cap1=False)
    for y in (-.099,.089): collar(m,br,y,r+.0040,.008,20,ex=ex,bend=bend)
    for a,b in ((.17,.20),(.32,.345)): m.lathe([(y,r+.0016) for y in np.linspace(a,b,6)],cj,20,ex=ex,bend=bend,cap0=False,cap1=False,disp=True)
    zb=float(bend(.55)); y0=.545
    # eye with langets and hammer poll
    m.lathe(rnd([(y0-.050,r*.7,0),(y0-.050,r+.0060),(y0-.040,r+.0078),(y0+.050,r+.0078),(y0+.060,r+.0060),(y0+.060,r*.6,0)],.002),ir,24,shape=sq(4,4.),ex=.86,bend=lambda y:np.full(np.shape(y),zb),cap0=False)
    for s in (1,-1):
        yy=np.array([.34,.348,.365,.40,.497]); wz=np.array([.0008,.0050,.0072,.0060,.0068]); x0=r*ex*.95; t=.0032; st=np.array([[(s*(x0-.002),a,float(bend(a))-b),(s*(x0+t),a,float(bend(a))-b*.7),(s*(x0+t),a,float(bend(a))+b*.7),(s*(x0-.002),a,float(bend(a))+b)] for a,b in zip(yy,wz)]); m.loft(st,ir,yy/ir.Lu,[0,.1,.5,.6,.7],hc=(0,1,2,3))
        for q in (.372,.44): rivet(m,br,s*(x0+t),q,float(bend(q)),.0045,.003,s)
        rivet(m,br,s*(r+.0074)*.86,y0,zb,.0072,.004,s,12)
    c=np.c_[np.full(8,y0+.002),zb+np.linspace(-.014,-.062,8)]; sweep(m,c,np.array([.040,.032,.026,.024,.025,.028,.029,.026]),np.array([.0135,.0125,.012,.0125,.0140,.0155,.0160,.0140]),ir,[(1,.6),(.7,1),(-.7,1),(-1,.6),(-1,-.6),(-.7,-1),(.7,-1),(1,-.6)],hc=tuple(range(8)),hr=(6,))
    # bearded blade: top edge almost straight, long beard hooking back to the shaft
    a0=(y0-.042,zb+.013); a1=(y0+.050,zb+.013); e0=(.250,zb+.170); e1=(.732,zb+.235)
    axeblade(m,bl,bez(a0,a1),bez(e0,(.370,zb+.318),(.600,zb+.330),e1),bez(a0,(y0-.050,zb+.050),(.420,zb+.092),e0),bez(a1,(y0+.052,zb+.060),(y0+.100,zb+.170),e1),.0100,.0046,.0003,.74,.290,32)
    m.lathe(rnd([(.560,r*.9,0),(.612,r*.86),(.620,.009,.003),(.621,.0004,0)],.002),wd,16,ex=ex,bend=lambda y:np.full(np.shape(y),zb))
    m.lathe(rnd([(-.128,r*.8,0),(-.128,r+.0050),(-.142,r+.0062),(-.148,r+.002,.004),(-.150,.0004,0)],.002),br,20,ex=ex,bend=bend)
    export('war_axe',m,[wd,bl,ir,lt,br,cj],q=(92,91,84))
def khopesh():
    m=Mesh(); seed(111)
    GOLD=(col(.86,.64,.30),col(.42,.27,.11)); bl=blade(230,.95,.130,edge=.17,seedn=112,tone=.02,dirt=.5); g=bl.rgb.mean(-1,keepdims=True)/.72; bl.rgb=np.clip(g*col(.84,.63,.37),0,1); bright(bl,.003,.017,np.array([1.,.90,.70])); ga=metal(150,.25,.10,*GOLD,seedn=113,rough=.28,pat=.35,mdark=.9); lt=leather(130,.24,.095,(.30,.24,.24),.0135,seedn=114); lz=lacquer(110,.30,.10,col(.030,.085,.33),wearc=col(.45,.33,.12),speck=col(.72,.56,.24),wear=.10,seedn=115); en=engraved(110,.105,.105,*GOLD,'fret',seedn=116,dep=.0006)
    # etched line along the back of the blade
    U,V=grid(bl.h,bl.Lu,bl.Lv); E=np.exp(-((V-.045)/.0008)**2)+np.exp(-((V-.0485)/.0006)**2)+np.clip(np.exp(-((np.abs(((U/.95*46)%1)-.5)*.0205-(V-.0535)*.8)/.0009)**2),0,1)*(V>.0490)*(V<.062); E=np.clip(E,0,1); bl.hgt-=E*3e-4; bl.rgb=mix(bl.rgb,np.ones((bl.h,W,3))*col(.20,.12,.05),E*.85)
    rx,rz=.0118,.0150; grip_oval(m,lt,-.098,.080,rx,rz,22,60,wa=.10)
    for y in (-.10,-.012,.082): collar(m,ga,y,rz+.0032,.008,22,ex=(rx+.0032)/(rz+.0032))
    # pommel: lapis drop in a gold cup
    m.lathe(rnd([(-.100,rz*.8,0),(-.104,rz+.002),(-.112,rz+.006),(-.126,rz+.0085),(-.134,rz+.0060),(-.138,rz*.8)],.0015),ga,22,cap1=False); m.lathe([(-.136,rz*.95),(-.146,rz*1.0),(-.158,rz*.72),(-.165,rz*.3),(-.167,.0004)],lz,18,cap0=False)
    # guard: winged disc
    m.lathe(rnd([(.084,.006,0),(.084,.020),(.090,.0235),(.098,.0235),(.104,.018),(.126,.0125),(.140,.0118)],.0016),ga,24,ex=.80,cap0=False); m.lathe([(.104,.0186),(.124,.0133)],en,24,ex=.80,cap0=False,cap1=False)
    for s in (1,-1):
        for i in range(3): f=np.linspace(0,1,8); P=np.c_[.094+(.030-.012*i)*f**1.6-.004*i,s*(.018+(.052-.012*i)*f)]; sweep(m,P,np.interp(f,[0,.5,1],[.0058,.0064,.0010]),np.interp(f,[0,1],[.0062-.0014*i,.0012]),ga if i!=1 else lz,[(1,0),(.6,.8),(-.6,.8),(-1,0),(-.6,-.8),(.6,-.8)],cap1=False)
        c_=np.stack([np.full(1,0)]); rivet(m,lz,s*.0170,.094,0,.0085,.0045,s,14)
    # blade: straight ricasso, then the sickle bow swelling to +z and a hooked tip that ends at 0.95
    f=np.linspace(0,1,56); back=np.array(bez((.130,-.0105),(.250,-.012),(.330,-.012))(np.linspace(0,1,14))); b2=bez((.330,-.012),(.420,-.010),(.420,.120),(.565,.140),(.710,.146),(.850,.075),(.950,-.030))(np.linspace(0,1,44)); c=np.r_[back[:-1],b2]; t=np.gradient(c,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); n_=np.stack([-t[:,1],t[:,0]],1); s_=np.linspace(0,1,len(c)); wd_=np.interp(s_,[0,.18,.28,.40,.62,.82,.94,1],[.0260,.0285,.040,.066,.080,.062,.028,.0010]); wd_=np.convolve(np.pad(wd_,2,'edge'),[.1,.2,.4,.2,.1],'valid'); wd_[-1]=.001; th=np.interp(s_,[0,.2,.6,1],[.0070,.0064,.0052,.0006]); edgeblade(m,bl,c,wd_,th,.130)
    # gold binding where the bow begins
    for y in (.150,.300,.316): m.loft(np.array([[(a*.0074,y+dy,.0003+b*.0135) for a,b in ((1,-.8),(1,.7),(.3,1),(-.3,1),(-1,.7),(-1,-.8),(-.6,-1),(.6,-1))] for dy in (0,.0015,.0075,.009)]),ga,[0,.01,.03,.04],np.linspace(0,1,9),hc=tuple(range(8)),hr=(1,2))
    export('khopesh',m,[bl,ga,lt,lz,en],q=(92,91,84))
A=dict(scythe=scythe,war_axe=waraxe,khopesh=khopesh)
for n in sys.argv[sys.argv.index('--')+1:]: A[n]()
