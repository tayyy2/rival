import sys,os; S='@TOOLS@'; sys.path.insert(0,S+'/weap')
import lib
_j=os.path.join; _op=os.path; _os=os
class _P:
    def __getattr__(s,k): return getattr(_op,k)
    def join(s,*a): return _j(*[x.replace('@REPO@/public/assets/weapons',S+'/wout/weapons') for x in a])
class _O:
    path=_P()
    def __getattr__(s,k): return getattr(_os,k)
lib.os=_O()
_av=sys.argv; sys.argv=['x','--']; from weapons import *; sys.argv=_av
SILVER=(col(.86,.88,.91),col(.42,.43,.46)); GOLD=(col(.93,.70,.34),col(.45,.29,.12))
def sky_spear():
    m=Mesh();seed(81)
    wd=wood(200,.9,.105,'ash_veneer',(1.0,.97,.93),contrast=1.2,sat=.35,crop=(.1,.42),rough=.36,dirt=.25,seedn=81); lt=leather(130,.30,.105,(.30,.42,.80),.0165,seedn=82); gd=metal(150,.30,.10,*GOLD,seedn=83,rough=.26,pat=.25); bl=blade(210,.52,.046,edge=.20,seedn=84,dirt=.25,tone=.05); bl.rgb=np.clip(bl.rgb*1.12,0,1); en=engraved(120,.105,.105,*GOLD,'scroll',seedn=85,dep=.0006); sv=metal(120,.30,.10,*SILVER,seedn=86,rough=.24,pat=.2)
    r=.0158; shaft(m,wd,-.60,1.03,r,r*.95,20,(-.58,-.12,.14,.60,1.0))
    m.lathe([(y,r+.0012) for y in np.linspace(-.12,.14,42)],lt,22,disp=True,cap0=False,cap1=False)
    for y in (-.124,.144): collar(m,gd,y,r+.0036,.009)
    for a,b in ((.60,.68),(-.42,-.36)): m.lathe([(y,r+.0016) for y in (a,b)],en,22,cap0=False,cap1=False); collar(m,gd,a,r+.0034,.006); collar(m,gd,b,r+.0034,.006)
    # socket
    y=.985; m.lathe(rnd([(y,r*.8,0),(y,r+.0058),(y+.010,r+.0058),(y+.011,r+.0032),(y+.018,r+.0032)],.0012),gd,24,cap1=False); m.lathe([(y+.018,r+.0032),(y+.060,r+.0032)],en,24,cap0=False,cap1=False)
    m.lathe(rnd([(y+.060,r+.0032,0),(y+.060,r+.0062),(y+.070,r+.0062),(y+.072,r+.0030),(y+.125,.0142,.004),(y+.130,.0185,.003),(y+.142,.0185,.003),(y+.147,.0130),(y+.21,.0086,.004),(y+.34,.0050,.003),(1.44,.0014,0)],.0013),gd,22,cap0=False)
    # leaf blade with a waist and swept shoulders
    y0,y1=1.115,1.50;f=np.r_[np.linspace(0,1,46)];ys=y0+(y1-y0)*f;prof=np.interp(f,[0,.04,.10,.17,.24,.30,.40,.55,.70,.84,.94,1],[.20,.30,.62,.98,1.,.90,.80,.74,.60,.38,.17,.01]);prof=np.convolve(np.pad(prof,1,'edge'),[.25,.5,.25],'valid');prof[-1]=.008
    w=.044*prof;h=np.interp(f,[0,.3,.85,1],[.0044,.0044,.0028,.0004]);k=[(1,.04),(.80,.34),(.40,.62),(0,1.),(-.40,.62),(-.80,.34),(-1,.04)];ring=k+[(a,-b) for a,b in k[::-1]]
    st=np.array([[(b*h[i],ys[i],a*w[i]) for a,b in ring] for i in range(len(ys))]);v=np.array([[np.clip((1-abs(a))*w[i]/.046,0,1) for a,b in ring]+[0] for i in range(len(ys))]);m.loft(st,bl,(ys-y0)/.52,v,hc=(0,1,3,5,6,7,8,10,12,13),cap1=False)
    # wings: three layers of metal feathers on both sides of the socket
    sect=[(1,.10),(.45,.75),(0,1.),(-.45,.75),(-1,.10),(-1,-.10),(-.45,-.75),(0,-1.),(.45,-.75),(1,-.10)]
    for s in (1,-1):
        for i in range(6):
            t=i/5;L=.235-.135*t;g=math.radians(66-62*t);p0=np.array([1.075-.030*t,s*.014]);d=np.array([math.sin(g),s*math.cos(g)]);n=np.array([math.cos(g),-s*math.sin(g)]);q=bez(p0,p0+d*L*.45-n*L*.13*1.,p0+d*L*.95+n*L*.10)(np.linspace(0,1,14));u=np.linspace(0,1,14);ha=np.interp(u,[0,.12,.45,.75,.92,1],[.006,.0098,.0125,.0110,.0060,.0006])*(1-.22*t);hx=np.interp(u,[0,.6,1],[.0040,.0028,.0005]);x=.0018*(i%2*2-1)
            sweep(m,q,ha,hx,sv if i%2 else gd,sect,hc=(0,2,4,5,7,9),cap1=False); 
        for i in range(4):
            t=i/3;L=.115-.055*t;g=math.radians(62-52*t);p0=np.array([1.070-.020*t,s*.013]);d=np.array([math.sin(g),s*math.cos(g)]);n=np.array([math.cos(g),-s*math.sin(g)]);q=bez(p0,p0+d*L*.5-n*L*.10,p0+d*L+n*L*.06)(np.linspace(0,1,8));u=np.linspace(0,1,8);sweep(m,q,np.interp(u,[0,.4,.85,1],[.008,.0115,.0065,.0006]),np.interp(u,[0,.7,1],[.0068,.0052,.0006]),gd if i%2 else sv,sect,hc=(0,2,4,5,7,9),cap1=False)
    for s in (1,-1): rivet(m,gd,s*.0175,1.068,0,.0095,.006,s,14)
    # butt: ring, small wings and a spike
    y=-.57;m.lathe(rnd([(y,r*.8,0),(y,r+.0050),(y-.010,r+.0050),(y-.011,r+.0030),(y-.050,r+.0024),(y-.051,r+.0052),(y-.061,r+.0052),(y-.064,.0135),(y-.090,.0120,.003),(y-.120,.0085,.003),(-.752,.0006,0)],.0012),gd,22)
    for s in (1,-1):
        for i in range(3): t=i/2;L=.080-.030*t;g=math.radians(-(60-50*t));p0=np.array([-.612+.012*t,s*.014]);d=np.array([math.sin(g),s*math.cos(g)]);q=np.array([p0+d*L*x for x in np.linspace(0,1,7)]);u=np.linspace(0,1,7);sweep(m,q,np.interp(u,[0,.4,.85,1],[.006,.0085,.005,.0005]),np.interp(u,[0,1],[.004,.0005]),sv if i%2 else gd,sect,hc=(0,2,4,5,7,9),cap1=False)
    export('sky_spear',m,[wd,lt,gd,bl,en,sv],q=(92,91,84))
def bronze_shield():
    """Round hoplite shield: grip at the origin behind the bowl, face towards +Z, 0.92 m across."""
    m=Mesh();seed(91);bz=metal(330,.42,.21,col(.80,.55,.30),col(.42,.26,.13),seedn=91,rough=.28,pat=.35); dk=metal(120,.42,.21,col(.50,.33,.17),col(.24,.15,.08),verd=col(.24,.36,.30),seedn=92,rough=.42,pat=.6); en=engraved(150,.0999,.0999,*BRONZE,'fret',verd=col(.28,.40,.32),dep=.0006,seedn=93); gd=metal(130,.30,.12,*GOLD,seedn=94,rough=.26,pat=.3)
    R0=.46; xf=lambda P:np.stack([P[...,0],P[...,2],P[...,1]],-1) # lathe axis y -> z
    dome=lambda q:.018+.115*np.sqrt(np.clip(1-(q/.41)**2*.86,0,1)) if np.ndim(q)==0 else .018+.115*np.sqrt(np.clip(1-(q/.41)**2*.86,0,1))
    rr=np.linspace(.397,.004,16); m.lathe([(dome(q),q) for q in rr],bz,56,xf=xf,cap0=False,cap1=False,swap=(.02,.98,5)); n0=len(m.P); m.lathe([(dome(q)-.007,q) for q in rr],dk,40,xf=xf,cap0=False,cap1=False,swap=(.02,.98,5)); m.P[-1]=m.P[-1][:,::-1]; m.UV[-1]=m.UV[-1][:,::-1]
    m.lathe(rnd([(.046,.380,0),(.079,.384),(.079,.400),(.056,.405)],.003),gd,56,xf=xf,cap0=False,cap1=False); m.lathe([(.056,.403),(.050,.440)],en,56,xf=xf,cap0=False,cap1=False,swap=(.02,.98,26)); m.lathe(rnd([(.050,.439,0),(.062,.441),(.062,.456),(.046,.462),(.030,.456),(.030,.385,0)],.004),gd,56,xf=xf,cap0=False,cap1=False)
    # sun-ray emblem in relief around a lion-like boss of rings
    sect=[(1,.0),(.5,.55),(0,1.),(-.5,.55),(-1,.0)]
    for i in range(16):
        a=i*math.pi/8; big=i%2==0; L0,L1=(.105,.350) if big else (.105,.275); q=np.linspace(L0,L1,9); wd=np.interp(q,[L0,L0+.05,L1],[.012,.026 if big else .018,.0008]); hh=np.interp(q,[L0,L1],[.011,.002]); st=[]
        for c,w_,h_ in zip(q,wd,hh): st.append([(c*math.cos(a)-b*w_*math.sin(a),c*math.sin(a)+b*w_*math.cos(a),dome(math.hypot(c,b*w_))-.001+t*h_) for b,t in sect]+[(c*math.cos(a),c*math.sin(a),dome(c)-.006)])
        m.loft(np.array(st),gd,q/.30,[0,.2,.45,.2,0,.5,0],hc=(0,2,4),cap0=True,cap1=False)
    m.lathe(rnd([(dome(.105)-.004,.112,0),(dome(.105)+.012,.108),(dome(.095)+.012,.092),(dome(.09)+.004,.088),(dome(.07)+.010,.070,.01),(dome(.04)+.026,.045,.01),(dome(.0)+.034,.018,.008),(dome(0)+.038,.0005,0)],.003),gd,36,xf=xf,cap0=False,cap1=False)
    for i in range(24): a=i*math.pi/12; m.lathe([(-.002,.007),(.004,.0068),(.007,.004),(.0075,.0008)],bz,8,xf=lambda P,a=a:np.stack([.4215*math.cos(a)+P[...,0],.4215*math.sin(a)+P[...,2],.053+P[...,1]],-1),cap0=False)
    export('bronze_shield',m,[bz,dk,en,gd],q=(90,90,82))
for n in sys.argv[sys.argv.index('--')+1:]: globals()[n]()
