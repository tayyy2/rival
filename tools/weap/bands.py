from lib import *
def V01(h): return ((np.arange(h)+.5)/h)[:,None]+np.zeros((1,W))
def blade(h,Lu,Lv,kind='plain',edge=.22,seedn=1,groove=None,yoko=None,tone=0.,dirt=1.):
    """v=0 cutting edge, v=1 back / centre line"""
    seed(seedn);U,V=grid(h,Lu,Lv);v=V01(h);d=v*Lv
    brush=.7*noise(h,W,40,.5)+.7*noise(h,W,14,.6);blot=fbm(h,W,60,1.5);fine=fbm(h,W,6)
    sc=scratches(h,W,170,20,160,-.35,.35)*.8;sc2=scratches(h,W,150,5,30,-np.pi,np.pi)*.7
    grind=noise(h,W,.6,14)
    if kind=='nihonto':
        wave=(noise(1,W,60,1)[0]*.035+noise(1,W,9,1)[0]*.022+.045*np.abs(np.sin(np.arange(W)*2*np.pi*26/W+noise(1,W,60,1)[0]*1.5)))
        hl=edge+wave[None,:]; k=hl-v; ha=sst(-.05,.03,k); nioi=.8*np.exp(-((k+.004)/.026)**2)+.35*np.exp(-((k-.03)/.06)**2)
        nie=np.clip(noise(h,W,1.1,1.1)-.6,0,1)*np.exp(-((k+.03)/.06)**2)
        rgb=mix(np.full((h,W,3),1.)*col(.66,.67,.68),np.full((h,W,3),1.)*col(.775,.78,.78),ha); rgb=mix(rgb,np.ones((h,W,3))*col(.90,.90,.895),np.clip(nioi*.7+nie*.5,0,1))
        grain=noise(h,W,40,2.5)+.7*noise(h,W,14,1.6); rgb*=(1+.022*grain*(1-ha))[...,None]
        ridge=sst(.66,.69,v); rgb=mix(rgb,np.ones((h,W,3))*col(.60,.61,.62),ridge*.9)
        rough=lerp(.27,.36,ha)+.05*nioi-.05*ridge+.02*brush+.035*blot; hg=brush*1.0e-6+grain*1.2e-6*(1-ha); metal=np.ones((h,W))
        if yoko: # polished point section: cross-polished, a touch whiter
            y=sst(yoko,yoko+.003,U/Lu); rgb=mix(rgb,np.ones((h,W,3))*col(.80,.805,.81),y*.55);rough=rough+y*.06
        sc*=.45;sc2*=.35
    else:
        b=sst(edge+.02,edge-.02,v); rgb=np.ones((h,W,3))*col(.70+tone,.705+tone,.71+tone);rgb=mix(rgb,np.ones((h,W,3))*col(.86,.86,.855),b)
        ox=sst(.35,1.7,blot+.35*fine)*(1-b*.8)*(.35+.65*v)*dirt; rgb=mix(rgb,np.ones((h,W,3))*col(.43,.415,.39),ox*.62)
        rgb*=(1+.03*brush+.02*fine)[...,None]; rough=.34+.030*brush+.035*blot+.20*ox-.06*b+.02*grind*b; hg=brush*1.2e-6+grind*b*1.2e-6-ox*2.5e-5+blot*2e-5; metal=1-.25*ox
        pit=np.clip(noise(h,W,2,2)-2.4,0,1)*(1-b);hg-=pit*1.2e-4;rgb*=(1-.5*np.clip(pit,0,1))[...,None]
    s=np.clip(sc+sc2,0,1);hg-=s*1.4e-5;rough+=s*.13;rgb=rgb*(1-.10*s[...,None])
    nick=sst(.045,0,v+.02*noise(h,W,8,3));rgb=mix(rgb,np.ones((h,W,3))*col(.95,.95,.945),nick*.8);rough=rough-.05*nick
    if groove:
        a,bb,u0,u1,dep=groove; q=np.clip((d-a)/(bb-a),0,1);inside=((d>a)&(d<bb))*sst(u0,u0+.006,U)*sst(u1,u1-.02,U);hg=hg-dep*np.sqrt(np.clip(1-(2*q-1)**2,0,1))*inside
        rgb*=(1-.30*inside)[...,None];rough+=.10*inside
    return Band(rgb,hg,np.clip(rough,.12,.9),np.clip(metal,0,1),Lu,Lv,nstr=1.5)
def metal(h,Lu,Lv,base,dark,seedn=2,rough=.36,hammer=4e-5,pat=.5,verd=None,wrapv=True,wear=.5,mdark=.6,sc=1.):
    seed(seedn);blot=fbm(h,W,46);fine=fbm(h,W,7);ham=noise(h,W,17,17);br=noise(h,W,30,.7)
    p=sst(-.2+(.5-pat)*2,1.6+(.5-pat)*2,blot*.5+fine*.6-ham*.3)
    rgb=mix(np.ones((h,W,3))*base,np.ones((h,W,3))*dark,p*.9);rg=rough+.26*p+.04*fine;m=1-(1-mdark)*p
    if verd is not None:
        g=sst(.9,2.1,fbm(h,W,16)+.5*blot-.4*ham);rgb=mix(rgb,np.ones((h,W,3))*verd,g*.7);m-=g*.55;rg+=.22*g
    s=scratches(h,W,int(260*sc),8,90,-np.pi,np.pi);rgb=mix(rgb,np.ones((h,W,3))*np.clip(base*1.18,0,1),s*wear);rg-=.05*s
    hg=ham*hammer+fine*8e-6-s*9e-6;rgb*=(1+.03*br+.03*fine)[...,None]
    return Band(rgb,hg,np.clip(rg,.15,.95),np.clip(m,0,1),Lu,Lv,wrapv,1.4)
STEEL=(col(.70,.70,.70),col(.36,.345,.33));IRON=(col(.33,.325,.32),col(.15,.145,.14));BRONZE=(col(.73,.54,.33),col(.32,.225,.13));BRASS=(col(.76,.60,.36),col(.36,.26,.15))
def wood(h,Lu,Lv,src,gain,rot=False,rough=.42,seedn=3,dirt=.35,sat=1.,contrast=1.,crop=(0,.35),relief=6e-5,rep=2,gloss=0):
    seed(seedn);a=load(os.path.join(TEX,src+'_diff.jpg'));a=a.transpose(1,0,2) if rot else a
    n=a.shape[0];k0=int(crop[0]*n);k1=int(crop[1]*n);x=max(4,h//6);a=resize(a[k0:k1],h+x,W) if rep==1 else resize(np.concatenate([a[k0:k1]]*1,1),h+x,W);a=seamv(a,x)
    m=a.mean((0,1));a=(a-m)*contrast+m;g=a.mean(-1,keepdims=True);a=g+(a-g)*sat;a=a*np.array(gain);l=g[...,0]-blur(g[...,0],14)
    pores=scratches(h,W,1500,10,45,-.03,.03,.3);bl=fbm(h,W,50,3);a=a*(1-.35*pores-.0*bl)[...,None]*(1+.055*bl)[...,None]
    dd=sst(.3,2.,fbm(h,W,34,2.5));a=a*(1-dirt*dd)[...,None];s=scratches(h,W,90,10,80,-.5,.5);a=a*(1+.16*s)[...,None]
    hg=l*relief*6-pores*3e-5-s*3e-5+bl*2.5e-5
    return Band(a,hg,np.clip(rough+.09*dd+.05*bl+.2*pores,.1,.95),0.,Lu,Lv,True,1.5)
def lacquer(h,Lu,Lv,c,seedn=4,rough=.2,wearc=col(.30,.17,.10),wear=.25,speck=None):
    seed(seedn);b=fbm(h,W,60,3);f=fbm(h,W,9);s=scratches(h,W,130,10,110,-.6,.6);a=np.ones((h,W,3))*c*(1+.07*b)[...,None]
    w=sst(1.5,2.4,b+.55*f)*wear;a=mix(a,np.ones((h,W,3))*wearc,w);a=mix(a,np.ones((h,W,3))*(c*2.2+.05),s*.45)
    m=np.zeros((h,W))
    if speck is not None: # gold / shell flakes under the lacquer
        q=np.clip(noise(h,W,1.6,1.6)-1.9,0,1)*2*sst(-.4,1.2,fbm(h,W,70,2));q=np.clip(q,0,1);a=mix(a,np.ones((h,W,3))*speck,q);m=q*.8
    return Band(a,b*1.2e-5-s*1.1e-5-w*4e-5,np.clip(rough+.05*b+.28*s+.3*w,.08,.9),m,Lu,Lv,True,1.4)
def leather(h,Lu,Lv,gain,pitch,src='brown_leather',seedn=5,rough=.55,dep=5e-4,turns=1,stitch=False):
    """spiral strip wrap: `turns` starts per revolution, pitch m"""
    seed(seedn);n=max(1,round(Lu/pitch));U,V=grid(h,Lu,Lv);a=load(os.path.join(FAB,src+'_diff.jpg'));x=h//6;a=seamv(resize(a[:, :],h+x,W),x)
    ph=(U/Lu*n+V/Lv*turns+.02*noise(h,W,80,30))%1; prof=np.where(ph<.86,(1-((ph/.86-.45)/.62)**2)*.85+.3*ph,-.2*np.ones_like(ph));prof=blur(prof,1.3)
    gr=noise(h,W,2.2,2.2);wr=noise(h,W,9,4);bl=fbm(h,W,40)
    edge=np.clip((blur(prof,5)-prof)*1.8,0,1);hi=np.clip((prof-blur(prof,9))*1.5,0,1)
    a=a*np.array(gain)*(1+.14*bl+.05*gr)[...,None]*(1-.72*edge)[...,None];a=mix(a,a*1.7+.02,hi*.45)
    hg=prof*dep+gr*2.4e-5+wr*3e-5;return Band(a,hg,np.clip(rough+.08*bl-.12*hi+.2*edge,.2,.95),0.,Lu,Lv,True,1.)
def cord(h,Lu,Lv,c,pitch=.0035,seedn=6,rough=.8,accent=None,dep=.5):
    seed(seedn);n=round(Lu/pitch);U,V=grid(h,Lu,Lv);ph=(U/Lu*n+V/Lv+.05*noise(h,W,30,25))%1;x=2*ph-1;r=pitch/2;pr=np.sqrt(np.clip(1-x*x,0,1))
    tw=np.sin(2*np.pi*(V/Lv*round(Lv/.0022)+x*.55*1.));f=noise(h,W,1.2,1.2);bl=fbm(h,W,40)
    a=np.ones((h,W,3))*c
    if accent is not None: a=mix(a,np.ones((h,W,3))*accent[0],((U/Lu*n+V/Lv)%accent[1]<1).astype(float))
    a=a*(.35+.75*pr**.8)[...,None]*(1+.16*tw*pr+.10*f+.06*bl)[...,None]
    fz=sst(.4,2,bl);a=mix(a,a*1.35+.025,fz*.5)
    return Band(a,pr*r*dep+tw*pr*6e-5+f*1.2e-5,np.clip(rough+.05*f,0,1),0.,Lu,Lv,True,1.)
def ito(h,Lu,Lv,c,P=.034,seedn=7,skin=col(.80,.76,.66),hw=.29,dep=.0014):
    """crossed silk wrap with ray-skin diamonds; diamonds sit on the flat sides (+X/-X)"""
    seed(seedn);n=round(Lu/P);U,V=grid(h,Lu,Lv);uu=U/Lu*n;th=(V/Lv)%1;side=(th<.5);q=((th%.5)/.25-1) # -1..1 across each flat
    q=np.where(side,q,-q);wob=.012*noise(h,W,40,30)
    def st(sg):
        x=uu-sg*q*.25+wob;k=np.round(x);e=(x-k)/hw;return e,k
    eA,kA=st(1);eB,kB=st(-1);ov=np.exp(-(q/.35)**2)
    pr=lambda e: np.where(np.abs(e)<1,np.clip(1-np.abs(e)**5,0,1)**.6*.62+.0,0)
    hA=pr(eA);hB=pr(eB);tA=hA+(.38*ov*(kA%2==0)*(hA>0));tB=hB+(.38*ov*(kB%2!=0)*(hB>0))
    top=np.maximum(tA,tB);e=np.where(tA>=tB,eA,eB);on=(top>.02).astype(float);on=np.clip(blur(on,.7),0,1)
    ribs=np.cos(e*np.pi*4.5);weave=np.sin(uu*2*np.pi*22+np.where(tA>=tB,1,-1)*q*40)
    f=noise(h,W,1.1,1.1);bl=fbm(h,W,45);bump=np.clip(noise(h,W,3.4,3.4),0,2.4)
    cv=np.clip((blur(top,5)-top)*1.5,0,1);silk=np.ones((h,W,3))*c*(1+.10*ribs+.05*weave+.07*f+.12*bl)[...,None]*(1-.6*cv)[...,None]
    silk=mix(silk,silk*1.35+.03,np.clip(top-.65,0,.4)*sst(-.3,1.6,bl))
    sk=np.ones((h,W,3))*skin*(.62+.2*bump)[...,None]*(1-.65*np.clip(blur(on,5)*1.3-.15,0,1))[...,None]
    hg=top*dep+on*ribs*3e-5+on*weave*1.2e-5+(1-on)*(bump*1.3e-4)
    return Band(mix(sk,silk,on),blur(hg,.6),np.clip(lerp(.42,.70,on)+.05*f,0,1),0.,Lu,Lv,True,1.)
FRET=np.array([[int(c) for c in r] for r in("1111111110","1000000010","1011111010","1010001010","1010101010","1010111010","1010000010","1011111110","1000000000","1111111111")])
def engraved(h,Lu,Lv,base,dark,kind,seedn=8,verd=None,dep=.0007,rough=.30):
    """relief chased into metal; u runs along the weapon over exactly Lu"""
    b=metal(h,Lu,Lv,base,dark,seedn,rough,1.2e-5,.38,verd,sc=.6);U,V=grid(h,Lu,Lv);rel=np.zeros((h,W))
    def fret(u0,u1):
        s=u1-u0;k=round(Lv/s);i=np.clip(((U-u0)/s*10),0,9.999).astype(int);j=((V/Lv*k*10)%10).astype(int);z=FRET[i,j]*1.;z[(U<u0)|(U>=u1)]=0;return z
    def ring(u,w): return np.clip(1-((U-u)/w)**2,0,1)**.5
    if kind=='dragon':
        m=.017;rel=np.maximum(rel,.75*np.maximum(fret(.005,.0145),fret(Lu-.0145,Lu-.005)));
        for u in(.0025,m,Lu-m,Lu-.0025): rel=np.maximum(rel,ring(u,.0014))
        a0,a1=m+.004,Lu-m-.004;lam=(a1-a0)/2.1;A=Lv*.23
        s=np.linspace(0,1,260);cu=a0+.012+(a1-a0-.018)*s;cv=Lv/2+A*np.sin(2*np.pi*(cu-a0)/lam)
        for sh in(0,): # body, periodic round the shaft
            d,t=polydist(U,V,np.c_[cu,cv]);wd=.0064*np.clip(np.sin(np.pi*np.clip(t*.93+.07,0,1))**.55,.12,1);
            slope=A*2*np.pi/lam*np.cos(2*np.pi*(U-a0)/lam);sg=np.sign(V-(Lv/2+A*np.sin(2*np.pi*(U-a0)/lam)));L=t*np.linalg.norm(np.diff(np.c_[cu,cv],axis=0),axis=1).sum()
            body=np.sqrt(np.clip(1-(d/wd)**2,0,1));e=sg*d
            row=np.round(e/.0017);px=((L/.0030+(row%2)*.5)%1);sc=np.hypot((px-.35)*1.,(e/.0017-row)*.8);body*=.80+.30*np.clip(1-sc*1.5,0,1)-.16*(px>.9)
            sp=np.abs(((L/.0055)%1)-.5)*2;ht=.0036*sp*np.clip(np.sin(np.pi*t),0,1)**.5;spk=((e>wd*.8)&(e<wd+ht)&(t>.04)&(t<.94))*.62
            rel=np.maximum(rel,np.maximum(body,spk))
        hx,hy=cu[-1],cv[-1]
        def blob(x,y,rx,ry,k=1.,rot=0.):
            c,s_=np.cos(rot),np.sin(rot);X=(U-x)*c+(V-y)*s_;Y=-(U-x)*s_+(V-y)*c;return k*np.sqrt(np.clip(1-(X/rx)**2-(Y/ry)**2,0,1))
        def line(p,w,k=.8): 
            d,t=polydist(U,V,p);return k*np.sqrt(np.clip(1-(d/(w*(1-.6*t)))**2,0,1))
        dirv=np.sign(cv[-1]-cv[-8]) or 1
        for z in(blob(hx-.001,hy,.0072,.0062,1.05),blob(hx+.005,hy+.0015,.0055,.0032,1.),blob(hx+.0035,hy-.0036,.0045,.0018,.8,.2),blob(hx+.0012,hy+.0032,.0014,.0012,1.5),
            line([(hx-.004,hy+.004),(hx-.010,hy+.009),(hx-.017,hy+.010)],.0014,.9),line([(hx-.005,hy-.003),(hx-.011,hy-.008),(hx-.018,hy-.008)],.0014,.9),line([(hx+.008,hy+.003),(hx+.009,hy+.010),(hx+.003,hy+.015),(hx-.004,hy+.014)],.0009,.7)): rel=np.maximum(rel,z)
        for f_,o in((.24,1),(.43,-1),(.62,1),(.8,-1)): # legs with claws
            i=int(f_*259);x,y=cu[i],cv[i];k=(x+.004,y+o*.010);e_=(x+.011,y+o*.013);rel=np.maximum(rel,line([(x,y),k,e_],.0026,.85))
            for a_ in(-.7,0,.7): rel=np.maximum(rel,line([e_,(e_[0]+.0052*np.cos(a_),e_[1]+.0052*np.sin(a_))],.0009,.8))
        rr=np.random.default_rng(5);bg=np.zeros_like(rel)
        for _ in range(26): # cloud scrolls
            x,y=rr.uniform(a0+.004,a1-.004),rr.uniform(0,Lv);q=np.linspace(0,1,26);r0=rr.uniform(.0035,.006);an=q*2*np.pi*1.5+rr.uniform(0,6);r_=r0*(1-.85*q)
            dv=(V-y+Lv/2)%Lv-Lv/2;d,_t=polydist(U-x,dv,np.c_[r_*np.cos(an),r_*np.sin(an)]);bg=np.maximum(bg,np.clip(1-(d/.0007)**2,0,1)**.5)
        near=blur((rel>.05)*1.,4)<.12;inside=(U>a0)&(U<a1);rel=np.where(inside&near,np.maximum(rel,bg*.42),rel);stip=np.clip(noise(h,W,1.7,1.7),0,2);rel=rel-.05*stip*(rel<.05)*inside
    elif kind=='scroll':
        s=Lv/3;k=round(Lu/s);x=(U/Lu*k)%1-.5;y=(V/Lv*3)%1-.5
        q=np.linspace(0,1,60)
        for sx in(1,-1):
            an=q*2*np.pi*1.6;r_=.24*(1-.8*q);d,_=polydist(x,y,np.c_[sx*(.23-r_*np.cos(an)),sx*(r_*np.sin(an))]);rel=np.maximum(rel,np.clip(1-(d/.035)**2,0,1)**.5)
        d=np.abs(y)-.0;rel=np.maximum(rel,.9*np.clip(1-((np.abs(y)-.46)/.04)**2,0,1)**.5);rel=np.maximum(rel,np.clip(1-((np.hypot(x*1.,y))/.05)**2,0,1)**.5)
    elif kind=='fret': 
        n=round(Lu/(Lv/9));s=Lu/n;i=((U/s*10)%10).astype(int);j=((V/Lv*9*10)%10).astype(int);rel=FRET[i,j]*1.
    rel=blur(rel,.8);cv_=np.clip((blur(rel,4)-rel)*1.7+.25*(rel<.08),0,1)
    b.rgb=mix(b.rgb,np.ones((h,W,3))*(dark*.55 if verd is None else dark*.5+verd*.12),cv_*.88);b.rgb=mix(b.rgb,np.ones((h,W,3))*np.clip(base*1.12,0,1),np.clip(rel-blur(rel,6),0,1)*.8)
    b.rough=np.clip(b.rough+.3*cv_-.06*rel,.15,.95);b.metal=np.clip(b.metal-.4*cv_,0,1);b.hgt=b.hgt+rel*dep;b.nstr=1.;return b
