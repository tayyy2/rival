import sys,os;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from bands import *
JADE=col(.085,.26,.20)
def nihon(m,B,y0,L,Wd,Th,center,tipk=1.35,flare=lambda f:1.,n=46,ub=0.):
    """katana-type blade. center(y)=z of the blade centre line; +Z edge"""
    yk=y0+L-tipk*Wd;ys=np.r_[np.linspace(y0,yk,n),yk+(y0+L-yk)*np.sin(np.linspace(0,1,12)*np.pi/2)[1:]]
    W0=Wd*np.array([flare((y-y0)/L) for y in ys]);s=np.clip((ys-yk)/(y0+L-yk),0,1);
    zs=np.array([center(y) for y in ys])-W0/2 # spine
    w=W0*(1-s**2.3);w=np.maximum(w,.0004);t=Th/2*(1-.22*np.clip((ys-y0)/L,0,1))*np.maximum(np.minimum(1,(w/W0))**.6,.06)
    # spine side dips a little so the very tip meets the back
    st=[]
    for i in range(len(ys)):
        e=zs[i]+w[i];sh=zs[i]+w[i]*.31;md=zs[i]+w[i]*.66;c=zs[i]+.0011*min(1,w[i]/W0[i]);T=t[i]
        st.append([(0,ys[i],e),(T*.60,ys[i],md),(T,ys[i],sh),(T*.74,ys[i],c),(0,ys[i],zs[i]),(-T*.74,ys[i],c),(-T,ys[i],sh),(-T*.60,ys[i],md)])
    st=np.array(st);f=np.array([0,.34,.69,.965,1.,.965,.69,.34,0.]);v=np.clip(f[None,:]*w[:,None]/Wd,0,1)
    m.loft(st,B,(ys-y0)/L*.994+.003,v,hc=(0,2,3,4,5,6),hr=(n-1,),cap0=False,cap1=False)
    return zs,ys
def shaft(m,B,y0,y1,r0,r1,n=18,joints=(),shape=None,step=.045,cap0=True,cap1=True):
    ys=shaft_y(y0,y1,step,joints);m.lathe([(y,lerp(r0,r1,(y-y0)/(y1-y0))) for y in ys],B,n,shape=shape,cap0=cap0,cap1=cap1)
def sq(n=4,k=6.):  # superellipse multiplier (square with round corners, sides facing +-X/+-Z)
    return lambda th:(np.abs(np.cos(th))**k+np.abs(np.sin(th))**k)**(-1/k)
def collar(m,B,y,r,h=.006,n=18,ex=1.,ez=1.,b=.0016,bend=None,shape=None,rin=.6): m.lathe(rnd([(y-h/2,r*rin,0),(y-h/2,r,b),(y+h/2,r,b),(y+h/2,r*rin,0)],k=2),B,n,ex=ex,ez=ez,bend=bend,shape=shape,cap0=False,cap1=False)

def spear():
    m=Mesh();wd=wood(230,.9,.105,'ash_veneer',(.86,.70,.50),contrast=1.7,sat=1.25,crop=(.1,.42),rough=.44,dirt=.38)
    lt=leather(150,.36,.105,(.95,.78,.70),.0165,dep=6e-4);bz=metal(170,.30,.10,*BRONZE,verd=col(.30,.42,.34),seedn=12,rough=.33,pat=.42)
    bl=blade(200,.36,.034,edge=.20,seedn=13,dirt=.6);seed(14)
    # recolour the blade strip to cast bronze
    g=bl.rgb.mean(-1,keepdims=True)/.72;bl.rgb=np.clip(g*col(.76,.56,.34),0,1);p=sst(0,1.8,fbm(200,W,40)+.5*fbm(200,W,8))*sst(.1,.75,V01(200));bl.rgb=mix(bl.rgb,np.ones((200,W,3))*col(.42,.30,.17),p*.75);bl.metal-=.3*p;bl.rough+=.16*p
    en=engraved(130,.0999,.0999,*BRONZE,'fret',verd=col(.30,.42,.34),dep=.0005,seedn=15)
    r0,r1=.0160,.0142;sh=lambda y:lerp(r0,r1,(y+.5)/1.6)
    shaft(m,wd,-.50,1.10,r0,r1,18,(-.485,-.105,.125,1.065))
    m.lathe(rnd([(-.105,sh(0)*.9,0),(-.105,sh(0)+.0016),(.125,sh(0)+.0016),(.125,sh(0)*.9,0)]),lt,20,cap0=False,cap1=False)
    m.lathe([(y,sh(0)+.0017) for y in np.linspace(-.1035,.1235,40)],lt,20,cap0=False,cap1=False,disp=True)
    for y in(-.107,.127): collar(m,lt,y,sh(0)+.0030,.007)
    # head: socket with rings, engraved band, midrib running to the point
    y=1.065;so=[(y,.0150,0),(y,.0205,.0012),(y+.007,.0205,.0012),(y+.008,.0184,.0006),(y+.012,.0184,.0006)]
    m.lathe(rnd(so),bz,22,cap1=False);m.lathe([(y+.012,.0184),(y+.045,.0172)],en,22,cap0=False,cap1=False,rep=1,swap=(.02,.98,1) if 0 else None)
    m.lathe(rnd([(y+.045,.0172,0),(y+.045,.0198),(y+.051,.0198),(y+.052,.0168,.001),(y+.085,.0132,.004),(y+.150,.0092,.004),(y+.28,.0068,.004),(1.488,.0021,.001),(1.496,.0006,0)],.0012),bz,20,cap0=False)
    y0,y1=1.150,1.50;ys=np.r_[y0+(y1-y0)*(np.linspace(0,1,40)**1.15)];f=(ys-y0)/(y1-y0)
    prof=np.interp(f,[0,.05,.12,.2,.28,.36,.46,.58,.7,.82,.92,1],[.17,.30,.62,.88,.985,1.,.96,.85,.68,.46,.235,.012]);prof=np.convolve(np.pad(prof,2,'edge'),[.1,.2,.4,.2,.1],'valid');prof[-1]=.012
    w=.0325*prof;h=np.interp(f,[0,.3,.85,1],[.0036,.0036,.0024,.0004]);k=[(1,.05),(.80,.36),(.42,.60),(.0,1.),(-.42,.60),(-.80,.36),(-1,.05)]
    ring=k+[(a,-b) for a,b in k[::-1]];st=np.array([[(b*h[i],ys[i],a*w[i]) for a,b in ring] for i in range(len(ys))]);v=np.array([[(1-abs(a))*w[i]/.034 for a,b in ring]+[0] for i in range(len(ys))])
    m.loft(st,bl,(ys-y0)/.36,v,hc=(0,1,5,6,7,8,12,13),cap0=True,cap1=False)
    # sauroter
    y=-.475;m.lathe(rnd([(y+.012,.0150,0),(y+.012,.0200),(y+.004,.0200),(y+.003,.0182),(y-.030,.0176),(y-.031,.0200),(y-.038,.0200),(y-.039,.0168),(y-.060,.0122,.004),(y-.066,.0150,.003),(y-.073,.0150,.003),(y-.079,.0118,.002)],.0011),bz,22)
    m.lathe([(y-.076,.0125),(y-.095,.0128),(y-.150,.0094),(y-.205,.0045),(y-.224,.0006)],bz,4,shape=lambda th:np.ones_like(th),phase=.5,hr=()) if 0 else sq_spike(m,bz,y-.074,-.70,.0118)
    for s in(1,-1): rivet(m,bz,s*.0176,1.095,0,.0036,.0022,s)
    export('bronze_spear',m,[wd,lt,bz,bl,en],q=(92,91,84))
def sq_spike(m,B,y0,y1,r,n=4,bulge=.12):
    """four-sided tapering spike with crisp arrises"""
    f=np.array([0,.06,.14,.3,.5,.7,.86,.95,1.]);rr=r*np.interp(f,[0,.14,1],[1,1+bulge,.04]);ys=lerp(y0,y1,f);c=.12
    ring=[(1,-c),(1,c),(c,1),(-c,1),(-1,c),(-1,-c),(-c,-1),(c,-1)]
    st=np.array([[(a*R_,y,b*R_) for a,b in ring] for y,R_ in zip(ys,rr)]);m.loft(st,B,ys/B.Lu,[0,.05,.45,.5,.95,1.,.55,.5,.05] if 0 else np.linspace(0,1,9),hc=(0,1,2,3,4,5,6,7))
def naginata():
    m=Mesh();Lb=.585;y0=.965
    bl=blade(190,Lb,.046,'nihonto',edge=.30,seedn=21,yoko=None,groove=(.0265,.0325,.05,.30,.0011))
    lq=lacquer(170,.7,.105,col(.055,.040,.036),wearc=col(.24,.12,.07),speck=col(.45,.80,.66),wear=.15)
    cj=cord(120,.21,.105,JADE*1.15,.0035,seedn=22);rs=ito(140,.306,.105,JADE*.95,seedn=23)
    br=metal(110,.25,.10,*BRASS,seedn=24,rough=.30,pat=.35);ir=metal(110,.25,.10,*IRON,seedn=25,rough=.42,pat=.5,mdark=.8);en=engraved(100,.105,.105,*BRASS,'scroll',seedn=26,dep=.0005)
    r=.0162;ex,ez=.95,1.06
    J=(-.655,-.115,.135,.52,.56,.60,.905,.66,.72);ys=shaft_y(-.675,.93,.045,J);m.lathe([(y,r) for y in ys],lq,20,ex=ex,ez=ez)
    def wrap(B,a,b,dr,st,n=20,disp=True): m.lathe([(y,r+dr) for y in np.linspace(a,b,st)],B,n,ex=ex,ez=ez,disp=disp,cap0=False,cap1=False)
    wrap(rs,-.115,.135,.0004,56,18)
    for y in(-.118,.138): collar(m,br,y,r+.0026,.007,ex=ex,ez=ez)
    for a,b in((.545,.585),(.615,.625),(-.36,-.32),(-.39,-.38)): wrap(cj,a,b,.0010,4);collar(m,br,a,r+.0016,.0028,ex=ex,ez=ez,b=.0008);collar(m,br,b,r+.0016,.0028,ex=ex,ez=ez,b=.0008)
    wrap(cj,.675,.885,.0010,14) # long binding below the head
    for y in(.675,.745,.815,.885): collar(m,br,y,r+.0030,.007,ex=ex,ez=ez)
    m.lathe(rnd([(.888,r*.8,0),(.888,r+.0022),(.945,r+.0030),(.945,r*.7,0)]),en,22,ex=ex,ez=ez,cap0=False)
    guard(m,ir,br,.951,.040,.0046,lambda th:(1-.055*np.cos(4*th)**8*0-.07*np.exp(-((((th*2/np.pi+.5)%1)-.5)/.10)**2)),ex=.90,n=32)
    m.lathe(rnd([(.953,.006,0),(.953,.0200),(.957,.0200),(.957,.006,0)]),br,20,ex=.62,cap0=False)
    c=lambda y:.0030+.010*sst(0,.5,(y-y0)/Lb)-.118*max(0,(y-y0-.17))**2/.415**2*.52
    fl=lambda f:.80+.20*sst(.25,.85,f)
    nihon(m,bl,y0,Lb,.045,.0085,c,1.55,fl,32)
    habaki(m,br,y0-.008,.040,.0364,.0098,c(y0))
    m.lathe(rnd([(-.652,r*.8,0),(-.652,r+.0032),(-.660,r+.0032),(-.661,r+.0018),(-.690,r+.0026),(-.700,r-.001,.004),(-.703,.004,0)],.0014),ir,22,ex=ex,ez=ez);collar(m,br,-.664,r+.0040,.0045,ex=ex,ez=ez)
    for s in(1,-1): rivet(m,br,s*(r+.0022)*ex,.916,0,.0042,.0022,s)
    export('naginata',m,[bl,lq,cj,rs,br,ir,en],q=(92,91,84))
def guard(m,face,rim,y,R_,T,shape,ex=1.,ez=1.,n=48,bend=0.,rw=.075):
    xf=(lambda P:P+np.array([0,0,bend]))
    m.lathe(rnd([(y-T/2*.62,.004,0),(y-T/2*.62,R_*(1-rw),0),(y+T/2*.62,R_*(1-rw),0),(y+T/2*.62,.004,0)]),face,n,ex=ex,ez=ez,shape=shape,swap=(.05,.95,2),xf=xf,hr=(1,2))
    m.lathe(rnd([(y-T/2*.6,R_*(1-rw*1.3),0),(y-T/2,R_*(1-rw)),(y-T/2,R_),(y+T/2,R_),(y+T/2,R_*(1-rw)),(y+T/2*.6,R_*(1-rw*1.3),0)],T*.28),rim,n,ex=ex,ez=ez,shape=shape,swap=(.1,.9,2),xf=xf,cap0=False,cap1=False)
def habaki(m,B,y0,h,w,t,z):
    """blade collar: snug box with chamfers"""
    ring=[(1,-.8),(1,.55),(.35,1),(-.35,1),(-1,.55),(-1,-.8),(-.75,-1),(.75,-1)];st=[]
    for f,k in((0,1.02),(.02,1.06),(.93,1.0),(1,.90)): st.append([(a*t/2*k,y0+h*f,z+b*w/2*k) for a,b in ring])
    m.loft(np.array(st),B,[0,.004,.036,.04],np.linspace(0,1,9),hc=tuple(range(8)),hr=(1,2))
def grip_oval(m,B,y0,y1,rx,rz,n=24,st=60,bend=None,disp=True,wa=0.):
    ys=np.linspace(y0,y1,st);f=np.linspace(-1,1,st);k=1+wa*(f*f-.4);st_=[(y,rz*q) for y,q in zip(ys,k)];m.lathe(st_,B,n,ex=rx/rz,disp=disp,bend=bend)
def ninjato():
    m=Mesh();y0=.069;bl=blade(200,.735,.031,'nihonto',edge=.20,seedn=51,yoko=.945);bl.rgb*=.80;bl.rough+=.07
    cd=cord(150,.21,.088,col(.075,.075,.082),.0042,seedn=52,rough=.72,dep=.75);it=ito(170,.264,.088,col(.07,.07,.078),.033,seedn=53,skin=col(.17,.17,.18))
    ir=metal(150,.25,.10,*IRON,seedn=54,rough=.45,pat=.5,mdark=.85);gs=metal(110,.25,.10,col(.50,.49,.47),col(.22,.21,.20),seedn=55,rough=.34,pat=.4)
    rx,rz=.0118,.0150
    m.lathe([(y,rz) for y in(-.25,.06)],cd,20,ex=rx/rz)
    grip_oval(m,cd,-.243,.052,rx+.0004,rz+.0004,24,78)
    q=sq(4,5.)
    m.lathe(rnd([(.046,rz*.8,0),(.046,rz+.0026),(.0605,rz+.0030),(.0605,rz*.6,0)],.0012),ir,24,ex=(rx+.0026)/(rz+.0026),cap0=False)
    m.lathe(rnd([(-.236,rz*.8,0),(-.236,rz+.0028),(-.252,rz+.0026),(-.262,rz-.001,.005),(-.264,.004,0)],.0012),ir,24,ex=(rx+.0026)/(rz+.0026))
    for s in(1,-1): rivet(m,gs,s*(rx+.0012),-.035,0,.0050,.0022,s);
    guard(m,ir,ir,.0635,.0355,.0056,sq(4,9.),n=56,rw=.10)
    for y in(.0600,.0670): m.lathe(rnd([(y-.0008,.005,0),(y-.0008,.0190),(y+.0008,.0190),(y+.0008,.005,0)],.0004),gs,24,ex=.66)
    nihon(m,bl,y0,.80-y0,.0305,.0078,lambda y:0.,1.15,n=30);habaki(m,gs,y0-.003,.027,.0325,.0096,0.)
    export('ninjato',m,[bl,cd,ir,gs],q=(93,92,86))
def odachi():
    m=Mesh();y0=.072;L=1.35-y0;bl=blade(230,L,.043,'nihonto',edge=.30,seedn=61,yoko=.956,groove=(.0305,.0370,.05,.86,.0012))
    it=ito(230,.306,.092,col(.34,.045,.04),.034,seedn=62);br=metal(150,.25,.10,*BRASS,seedn=63,rough=.30,pat=.38);ir=metal(130,.25,.10,*IRON,seedn=64,rough=.42,pat=.45,mdark=.85);en=engraved(130,.092,.092,*BRASS,'scroll',seedn=65,dep=.0005)
    Y=np.linspace(-.5,1.4,800);sl=np.interp(Y,[-.5,-.05,.12,1.4],[.045,.022,.050,.050]);sl=sl-np.clip(Y-.05,0,None)*.142;Z=np.cumsum(sl)*(Y[1]-Y[0]);Z-=np.interp(0,Y,Z);bend=lambda y:np.interp(y,Y,Z)
    rx,rz=.0118,.0155;k=rx/rz
    grip_oval(m,it,-.372,.052,rx+.0002,rz+.0002,22,110,bend=bend,wa=.05)
    m.lathe(rnd([(.040,rz*.8,0),(.040,rz+.0030),(.0635,rz+.0036),(.0635,rz*.6,0)],.0012),en,26,ex=k*1.06,cap0=False,bend=bend)
    m.lathe(rnd([(-.358,rz*.8,0),(-.358,rz+.0032),(-.366,rz+.0032),(-.367,rz+.0024),(-.392,rz+.0020),(-.402,rz-.002,.005),(-.405,.004,0)],.0012),br,26,ex=k*1.06,bend=bend)
    for s in(1,-1): rivet(m,br,s*(rx+.0014),-.045,bend(-.045),.0044,.0020,s)
    mk=lambda th:1-.10*np.exp(-((((th*2/np.pi+.5)%1)-.5)/.13)**2)
    zg=float(bend(.066));guard(m,ir,br,.0665,.052,.0062,mk,ex=.95,n=64,bend=zg)
    for y in(.0622,.0708): m.lathe(rnd([(y-.0010,.005,0),(y-.0010,.0235),(y+.0010,.0235),(y+.0010,.005,0)],.0005),br,28,ex=.66,bend=bend)
    nihon(m,bl,y0,L,.0415,.0088,lambda y:float(bend(y)),1.35,lambda f:1-.20*f,64);habaki(m,br,y0-.002,.038,.0436,.0106,float(bend(y0+.017)))
    export('odachi',m,[bl,it,br,ir,en],q=(93,92,86))
def greatsword():
    m=Mesh();y0=.075;L=1.30-y0
    bl=blade(250,L,.031,edge=.27,seedn=71,tone=.05,dirt=.35);lt=leather(170,.24,.095,(.30,.27,.30),.0135,seedn=72,rough=.5,dep=4.5e-4);st_=metal(200,.35,.10,*STEEL,seedn=73,rough=.30,pat=.14,mdark=.8);br=metal(120,.25,.10,*BRASS,seedn=74,rough=.28,pat=.3);en=engraved(130,.10,.10,*BRASS,'scroll',seedn=75,dep=.0005)
    # blade: hexagonal section with a true ground fuller over the lower 60 %
    fe=y0+L*.62;ys=np.r_[np.linspace(y0,fe-.03,26),np.linspace(fe-.03,fe+.012,8)[1:],np.linspace(fe+.012,1.225,16)[1:],1.225+.075*np.sin(np.linspace(0,1,10)*np.pi/2)[1:]]
    st=[];v=[]
    for y in ys:
        f=(y-y0)/L;w=.0290*(1-.38*f);T=.0050*(1-.36*f)
        if y>1.225: q=(y-1.225)/.075;w*=np.sqrt(max(0,1-q**1.75))*1.0+1e-5;T*=max(.08,(1-q**2.2))
        if y<y0+.10: T*=1.06
        g=np.clip((fe-y)/.032,0,1);g=np.sqrt(1-(1-g)**2);dp=.0024*g*(1-.2*f);gw=min(.0098*(1-.30*f)*(.25+.75*g),w*.38);b=w*.66
        top=[(w,.0004),(b,T*.80),(gw,T),(gw*.72,T-dp*.62),(0,T-dp),(-gw*.72,T-dp*.62),(-gw,T),(-b,T*.80),(-w,.0004)]
        ring=top+[(a,-c) for a,c in top[::-1]];st.append([(c,y,a) for a,c in ring]);v.append([(1-abs(a)/w)*w/.031 if abs(a)>gw+1e-6 else .62+.36*(1-abs(a)/gw) for a,c in ring]+[(0.)])
    m.loft(np.array(st),bl,(ys-y0)/L*.994+.003,np.array(v),hc=(0,1,2,6,7,8,9,10,11,15,16,17),cap0=True,cap1=False)
    # grip: two leather sections either side of a riser
    rx,rz=.0128,.0150;k=rx/rz
    def gr(a,b,w0,w1,st): 
        ys=np.linspace(a,b,st);m.lathe([(y,lerp(w0,w1,(y-a)/(b-a))) for y in ys],lt,20,ex=k,disp=True)
    gr(-.348,-.150,.0128,.0152,36);gr(-.150,.058,.0152,.0146,38)
    collar(m,br,-.150,.0186,.009,24,ex=k,b=.0030);collar(m,br,-.150,.0200,.003,24,ex=k,b=.0012);collar(m,br,.0545,.0178,.006,24,ex=k);collar(m,br,-.347,.0162,.006,24,ex=k)
    # cross guard: octagonal block + flared, slightly drooping arms
    c=np.linspace(-1,1,45);z=c*.142;yy=.066+.026*np.abs(c)**2.3;ha=np.interp(np.abs(c),[0,.10,.16,.25,.8,.9,.96,1.],[.0125,.0125,.0085,.0072,.0062,.0098,.0100,.0070]);hx=np.interp(np.abs(c),[0,.10,.16,.25,.8,.9,.96,1.],[.0125,.0125,.0090,.0078,.0066,.0098,.0100,.0070])
    q=.55;sect=[(1,q),(q,1),(-q,1),(-1,q),(-1,-q),(-q,-1),(q,-1),(1,-q)];sweep(m,np.c_[yy,z],ha,hx,st_,sect,hc=tuple(range(8)))
    for s in(1,-1):
        m.lathe(rnd([(.0,.0100,0),(.0,.0118),(.003,.0118),(.0038,.0092),(.0062,.0052,.002),(.0066,.0004,0)],.0008),br,20,xf=lambda P,s=s:np.stack([s*(.0112+P[...,1]),.066+P[...,0],P[...,2]],-1))
        # langet-like ecusson over the ricasso
    # wheel pommel (axis along X)
    yp=-.383;W_=.0290
    xf=lambda P:np.stack([P[...,1],yp+P[...,0],P[...,2]],-1)
    m.lathe(rnd([(-.0150,.0004,0),(-.0150,.0135),(-.0118,.0185),(-.0085,.0262),(-.0055,W_),(.0055,W_),(.0085,.0262),(.0118,.0185),(.0150,.0135),(.0150,.0004,0)],.0016),st_,36,xf=xf,swap=(.05,.95,1))
    for s in(1,-1):
        m.lathe(rnd([(.0145,.0126,0),(.0162,.0126),(.0162,.0104),(.0154,.0100)],.0006),br,28,xf=lambda P,s=s:np.stack([s*P[...,1],yp+P[...,0],P[...,2]],-1),cap0=False,cap1=False)
        disc=np.linspace(0,1,5) # engraved roundel
        m.lathe([(.0153,.0103),(.0156,.007),(.0157,.0035),(.0157,.0003)],en,28,xf=lambda P,s=s:np.stack([s*P[...,1],yp+P[...,0],P[...,2]],-1),swap=(.02,.33,1),cap0=False,cap1=False)
    m.lathe(rnd([(-.352,.0125,0),(-.352,.0140),(-.362,.0125,.003)],.001),st_,20,ex=k) ;m.lathe(rnd([(-.408,.0062,0),(-.414,.0062),(-.418,.0042),(-.4185,.0004,0)],.0010),br,16)
    export('greatsword',m,[bl,lt,st_,br,en],q=(93,92,86))
def greataxe():
    m=Mesh();wd=wood(230,.9,.11,'oak_veneer_01',(.42,.33,.26),rot=True,contrast=1.1,crop=(.1,.42),rough=.5,dirt=.5,seedn=81)
    bl=blade(260,.84,.255,edge=.145,seedn=82,tone=0.,dirt=.7);ir=metal(190,.35,.10,*IRON,seedn=83,rough=.46,pat=.5,hammer=9e-5,mdark=.85);lt=leather(150,.30,.11,(.62,.50,.46),.022,seedn=84);st_=metal(110,.30,.10,*STEEL,seedn=85,rough=.38,pat=.5,mdark=.7)
    # forge-black cheek, bright ground bevel
    h=bl.h;V=V01(h);seed(86);k=sst(.205,.225,V+.007*noise(h,W,30,8));f=fbm(h,W,30);ham=noise(h,W,13,13);bk=np.ones((h,W,3))*col(.31,.30,.295)*(1+.07*f+.07*fbm(h,W,7))[...,None];wr=scratches(h,W,160,10,80,-np.pi,np.pi)
    bk=mix(bk,np.ones((h,W,3))*col(.62,.61,.60),np.clip(wr*.55+.25*sst(1,2.2,ham),0,1));bl.rgb=mix(bl.rgb,bk,k*.94);bl.rough=np.clip(lerp(bl.rough,.50+.05*f-.1*wr,k),0,1);bl.hgt=bl.hgt+k*(ham*5e-5+f*1e-5+noise(h,W,7,7)*2.2e-5)
    r=.0168;oc=poly(8);ov=dict(ex=.92,ez=1.08)
    ys=shaft_y(-.56,1.09,.045,(-.52,-.12,.14,.83,1.05));m.lathe([(y,r+.0022*max(0,(-y-.45)/.1)) for y in ys],wd,24,**ov)
    m.lathe([(y,r+.0011) for y in np.linspace(-.12,.14,42)],lt,24,disp=True,cap0=False,cap1=False,**ov)
    for y in(-.122,.142):collar(m,ir,y,r+.0032,.009,24,**ov)
    m.lathe([(y,r+.0011) for y in np.linspace(-.46,-.33,22)],lt,24,disp=True,cap0=False,cap1=False,**ov)
    for y in(-.462,-.328):collar(m,ir,y,r+.0032,.008,24,**ov)
    # eye block (rounded box) and poll
    q=sq(4,5.);m.lathe(rnd([(.868,r*.8,0),(.868,r+.0062),(.876,r+.0074),(1.046,r+.0074),(1.054,r+.0062),(1.054,r*.7,0)],.002),ir,28,shape=q,ex=.90,ez=1.04,cap0=False)
    for y in(.862,1.060): m.lathe(rnd([(y-.007,r*.8,0),(y-.007,r+.0052),(y+.007,r+.0052),(y+.007,r*.7,0)],.002),st_,24,**ov)
    c=np.c_[np.full(8,.961),np.linspace(-.018,-.082,8)];sweep(m,c,np.array([.042,.036,.031,.030,.032,.036,.038,.034]),np.array([.0150,.0140,.0135,.014,.0165,.019,.020,.017]),ir,[(1,.6),(.7,1),(-.7,1),(-1,.6),(-1,-.6),(-.7,-1),(.7,-1),(1,-.6)],hc=tuple(range(8)),hr=(6,))
    a0=(.892,.016);a1=(1.030,.016);e0=(.745,.205);e1=(1.130,.190)
    axeblade(m,bl,bez(a0,a1),bez(e0,(.830,.268),(1.030,.272),e1),bez(a0,(.893,.090),(.865,.145),e0),bez(a1,(1.030,.080),(1.062,.140),e1),.0100,.0042,.0003,.72,.255,30)
    for s in(1,-1):
        for y in(.905,1.017): rivet(m,st_,s*(r+.0074)*.90,y,0,.0062,.0035,s,12)
        for z in(.045,): rivet(m,st_,s*.0083,.961,z,.0055,.003,s,12)
    m.lathe(rnd([(1.054,r*.95,0),(1.086,r*.95),(1.094,.010,.003),(1.095,.0004,0)],.003),wd,20,**ov)
    m.lathe(rnd([(-.505,r*.8,0),(-.505,r+.0055),(-.552,r+.0065),(-.562,r+.003,.004),(-.565,.0004,0)],.002),ir,24,**ov)
    # head tilt keeps the top horn as the highest point (tip)
    export('great_axe',m,[wd,bl,ir,lt,st_],q=(92,91,84))
ALL=dict(spear=spear,naginata=naginata,ninjato=ninjato,odachi=odachi,greatsword=greatsword,greataxe=greataxe)
for n in sys.argv[sys.argv.index('--')+1:]: ALL[n]()
