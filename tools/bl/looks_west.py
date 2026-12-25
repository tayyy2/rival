from west_parts import *
E_='polish'
# ============================================================================ VALKYRIE
def wings(s,mats=('steel','gold')):
    """Folded metal wings; every joint opens by a positive turn about its local Z axis."""
    st,go=mats; rs=np.random.RandomState(3)
    for sd,S_ in ((1,'L'),(-1,'R')):
        M=np.array([sd,1,1.]); al=math.radians(33); e=V3(math.cos(al),math.sin(al),0); z=V3(0,0,1); a=np.cross(z,e); D=lambda g:e*math.cos(math.radians(g))+z*math.sin(math.radians(g))
        A=V3(.066,.150,1.265); d0=D(57); W=A+d0*.43; hd=D(-66); H=W+hd*.05
        def ori(x,zz): x=unit(x); return np.stack([x,np.cross(zz,x),zz],1)
        Ms=np.diag(M)
        def B(x,zz):
            if sd<0: x=Ms@x; zz=-(Ms@zz)
            return ori(x,zz)
        b0=s.bone(f'wing_{S_}_0',A*M,'Spine2',B(d0,a)); b1=s.bone(f'wing_{S_}_1',W*M,b0,B(hd,-a)); b2=s.bone(f'wing_{S_}_2',H*M,b1,B(D(-84),-a))
        def add(m,mat,w,hard=50): V=m[0]*M; F=m[1] if sd>0 else m[1][:,::-1]; s.addm((V,F,m[2]),mat,w,hard=hard)
        def fe(o,ang,L,Wd,mat,w,lay,side=1,tilt=9,**k):
            y=D(ang); nn=rot(y,tilt*side)@(a*side); m=place(featherm(L,Wd,**k),o+a*lay,y,nn); add(m,mat,w)
        bl=lambda t:{b1:1-t+1e-6,b2:t+1e-6}
        n=11 # primaries
        for i in range(n):
            t=i/(n-1); o=W+hd*(.02+.17*t); L=.80+.30*math.sin(t*2.0)*(1-.12*t)+rs.rand()*.012; fe(o,-97+20*t,L,.098-.012*t,st,bl(t),.0045*(i-5),camber=.10,rows=8,cols=3,tip=.26,curve=.03)
        m_=9 # secondaries along the arm
        for i in range(m_):
            t=i/(m_-1); o=A+d0*(.12+.33*t); w={b0:1-t*.75,b1:t*.75+1e-6}; fe(o,-94+2*t,.56+.22*t+rs.rand()*.012,.092,st,w,-.024-.0040*(m_-i),camber=.10,rows=7,cols=3,tip=.28,curve=.02)
        for side in (1,-1): # coverts on the back and on the inside
            q=.032*side
            for i in range(10): t=i/9; o=W+hd*(.0+.165*t); fe(o,-98+23*t,.40+.10*math.sin(t*2.2),.078,go if i%2 else st,bl(t),q+side*.0035*i,side,rows=5,cols=3,tip=.34)
            for i in range(8): t=i/7; o=A+d0*(.10+.36*t); w={b0:1-t*.75,b1:t*.75+1e-6}; fe(o,-95+3*t,.27+.10*t,.080,go if i%2 else st,w,q-side*.004*(7-i)*.8,side,rows=5,cols=3,tip=.34)
            for i in range(9): t=i/8; o=W+hd*(-.01+.155*t)+z*.012; fe(o,-98+25*t,.21+.05*math.sin(t*2.4),.064,go,bl(t),q+side*(.016+.003*i),side,rows=4,cols=3,tip=.4)
            for i in range(8): t=i/7; o=A+d0*(.08+.38*t); w={b0:1-t*.6,b1:t*.6+1e-6}; fe(o,-92+3*t,.145,.066,go,w,q+side*(.014+.002*i),side,rows=4,cols=3,tip=.4)
        # leading edge: jointed arm with overlapping lames
        arm=bez(A-d0*.02,A+d0*.2-e*.02,W,n=4); add(tube(arm,np.linspace(.030,.034,4),8,sy=1.25),st,b0)
        for i in range(5):
            c=A+d0*(.10+.075*i)-e*.004; add(lathe([(.037,-.026),(.0425,-.022),(.040,.0),(.036,.026)],10,c,d0),go if i%2 else st,b0,32)
        hand=bez(W,W+hd*.08+e*.022,W+hd*.22+e*.010,n=5); add(tube(hand,np.linspace(.033,.008,5),7,sy=1.3),go,b1)
        for r_,o,w in ((.052,W,b1),(.050,A,b0)):
            for sg in (1,-1): add(lathe([(r_,0),(r_,.012),(r_*.86,.019),(r_*.74,.013),(r_*.3,.032),(.001,.036)],14,o+a*sg*.026,a*sg),go,w,30); add(ball(o+a*sg*.058,r_*.26,7),'gem',w,80)
        # crest feathers over the wrist
        for i in range(4): fe(W+z*.004+e*(.018-.010*i),28+24*i,.105+.03*math.sin(i*1.1),.044,go if i%2 else st,b1,.006*(i-1.5),rows=5,cols=3,tip=.45,camber=.2)
def dec(s,p,n):
    o=mesh_obj('d',p['P'],p['F']); s.decimate(o,n); V=co(o); F=tris(polys(o)); N=norms(o); bpy.data.objects.remove(o); kd=KDTree(len(p['P'])); [kd.insert(v,i) for i,v in enumerate(p['P'])]; kd.balance(); i=np.array([kd.find(v)[1] for v in V]); return {**p,'P':V,'F':F,'N':N,'UV':p['UV'][i],'W':p['W'][i],'C':np.ones(len(V))}
def valkyrie():
    def prep(fg): cut_head(fg,lambda c:(c[:,1]>.108)&(c[:,2]>1.50))
    s=WT('valkyrie','sports_female_01',prep); s.smat={'gold':'goldp'}; J=s.J; nk=J['Neck']; ht=headtree(s)
    # --- under layers
    s.tights('mail',.09,1.0,.006,tris=2200); s.feet('glove',top=.15,sole='glove'); s.f.parts[-3]=dec(s,s.f.parts[-3],900); s.gloves()
    s.relief(lambda V:(V[:,2]<.125),.0085,lambda V,N:.004*np.abs(np.sin(V[:,1]*95))*(V[:,2]>.022),smooth=5,tris_=1500,clear=False,W=None)
    s.relief(lambda V:(V[:,2]>.90)&(V[:,2]<nk[2]+.0)&~((V[:,2]>nk[2]-.05)&(np.hypot(V[:,0],V[:,1]-nk[1]+.02)<.062))&(s.legw(s.WP)<.75)&(s.arm_t(V)[0]<1.95),.006,mat='mail',smooth=6,tris_=3000,clear=False)
    # --- cuirass with a single strong keel, no moulding
    def disp(V,N):
        x=V[:,0];z=V[:,2]; f=np.clip(-N[:,1],0,1); d=f*(.013*np.exp(-(np.abs(x)/.020)**1.2)*sm(1.04,1.12,z)*sm(1.37,1.30,z)); u=np.abs(x)-.052-.10*np.clip(z-1.08,0,1); d+=f*.0045*np.exp(-(u/.006)**2)*sm(1.05,1.10,z)*sm(1.36,1.3,z); d+=-.004*np.exp(-((z-1.085)/.006)**2)+.004*np.exp(-((z-1.100)/.007)**2); b=np.clip(N[:,1],0,1); return d+b*.006*np.exp(-(np.abs(x)/.03)**1.5)
    def flat(V): # one smooth ridged shell instead of moulding
        x=V[:,0];z=V[:,2]; y0=np.interp(z,[1.0,1.06,1.14,1.22,1.29,1.36],[-.098,-.104,-.128,-.140,-.118,-.050])+1.9*x*x+.10*np.abs(x)*.5; k=sm(.125,.085,np.abs(x))*sm(1.02,1.07,z)*sm(1.37,1.32,z)*(V[:,1]<.01); V=V.copy(); V[:,1]=np.where(V[:,1]<.01,V[:,1]*(1-k)+np.minimum(y0,V[:,1]+.004)*k,V[:,1]); return V
    s.top=s.relief(lambda V:(V[:,2]>1.012)&(s.armw(s.WP)<.33)&~((V[:,2]>nk[2]-.075)&(np.hypot(V[:,0],(V[:,1]-nk[1]+.01)*.9)<.088))&(V[:,2]<nk[2]),.015,disp,smooth=34,mat='steel',tris_=3600,hem=.014,post=flat)
    # winged breast emblem: gold feathers sweeping from the keel to the shoulders
    for sd in (1,-1):
        for r_ in range(2):
            for i in range(5):
                t=i/4; g_=math.radians(26-62*t-4*r_); o=V3(sd*(.012-.004*t+.004*r_),-.3,1.292-.016*t-.002*r_); d=V3(sd*math.cos(g_),0,math.sin(g_)); L=(.120-.045*t)*(1-.35*r_); m=featherm(L,.034,rows=8,cols=3,camber=.1,tip=.42); m=place(m,o,d,(0,-1,0)); V=m[0]
                for k,v in enumerate(V):
                    h=s.top.ray_cast(Vector((v[0],-.5,v[2])),Vector((0,1,0)),1); V[k,1]=(h[0][1] if h[0] is not None else -.05)-.003-.0016*(5-i)-.007*r_-(.3+v[1])*-1*0
                s.addm((V,m[1],m[2]),'gold','Spine2',hard=60)
    h=s.cast((0,-.5,1.286),(0,1,0),tree=s.outer(True)); disc(s,h[0]+[0,.004,0],(0,-1,.12),.030,'gold','Spine2','gem')
    # --- waist
    def rg(z,off): a,r,c=s.ring(z,64,off=off); return np.c_[np.sin(a)*r+c[0],-np.cos(a)*r+c[1],np.full(64,z)]
    lo=rg(.965,.010); hi=rg(1.045,.006); mid=np.maximum(np.linalg.norm(lo-lo.mean(0),axis=1),np.linalg.norm(hi-hi.mean(0),axis=1))
    s.strapband([hi+[0,0,.0],(hi+lo)/2+ (lo-lo.mean(0))*[.02,.02,0],lo],'trim',W=s.one({'Pelvis':.5,'Spine':.5}),scale=1/.09)
    for R in (hi,lo): s.addm(tubering((R+(R-R.mean(0))*[.02,.02,0])[::2],.006,5),'gold',s.one({'Pelvis':.5,'Spine':.5}),uv='cube')
    # --- skirts: cloth below, three rows of feather plates above
    s.skirt('cloth',1.0,.60,.055,((22,158),(-158,-22)),fold=.010,off=.004,rows=12)
    ot=s.outer(True)
    for r_,(z0,L,Wd,n,dz) in enumerate(((.985,.32,.082,17,.0),(.995,.225,.078,16,.0),(1.0,.135,.070,15,.0))):
        for i in range(n):
            g=math.radians(26+(154-26)*(i+.5*(r_%2))/(n-1)*2/2) if False else None
        for sd in (1,-1):
            k=n//2+1
            for i in range(k):
                g=math.radians(27+(150-27)*(i+(.5 if r_%2 else 0))/(k-.5)); D=V3(sd*math.sin(g),-math.cos(g),0); r=s.far(V3(0,0,z0),D,.32,tree=ot) or .15; o=V3(0,0,z0)+D*(r+.004); hip=max(s.far(V3(0,0,z),D,.34,tree=ot) or 0 for z in (.93,.88,.82,.76)); LL=L*(1+.10*math.cos(g*2)); dr=unit(D*(max(hip-r,0)+.006+.010*(2-r_)+.01)+V3(0,0,-.16)); m=place(featherm(LL,Wd,rows=6,cols=3,camber=.22,curve=.03,tip=.36),o+D*.004*(r_)+D*(i%2)*.004,dr,D); s.addm(m,'gold' if (r_==2 or (r_==0 and i%3==0)) else 'steel',thighw(s,m[0],.80,.97,.66) if 0 else np.tile(thighw(s,(o+dr*LL*.55)[None],.8,.98,.62),(len(m[0]),1)),hard=50)
    # --- hanging panels front and back
    def panel(name,g0,g1,z1,mat,n,fold,out,chains,nb,flare,w):
        P=[]; g=np.radians(np.linspace(g0,g1,n)); 
        for i in range(12):
            t=i/11; z=.985+(z1-.985)*t; row=[]
            for k,q in enumerate(g):
                D=V3(math.sin(q),-math.cos(q),0); r=max((s.far(V3(0,0,zz),D,.36,tree=ot) or .12) for zz in (z,min(.985,z+.05),.93)) if z>.70 else P[-1][k][3] ; r=max(r,P[-1][k][3]) if P else r; row.append([*(D*(r+.014+flare*t+fold*math.sin(k*1.9)*sm(.05,.8,t))+V3(0,0,z)),r])
            P.append(row)
        P=np.array(P)[:,:,:3]; u=np.linspace(-1,1,n); P[:,:,2]-= (.07*(1-np.abs(u)))[None]*np.linspace(0,1,12)[:,None]**2; X=P.mean(1,keepdims=True); P=X+(P-X)*(1+w*np.linspace(0,1,12)[:,None,None]*[1,0,0])
        cs,W,N=s.hang(name,P,mat,'Pelvis',chains,nb,out=out,wfade=.12,mix=.4 if out[1]<0 else .15); nv=12; idx=[(r,0) for r in range(1,nv)]+[(nv-1,c) for c in range(1,n)]+[(r,n-1) for r in range(nv-2,0,-1)]; s.trimline(P,W,N,idx,'trim',.020,.003); return P,W,N
    P,W,N=panel('tabard',-24,24,.40,'cloth',9,.006,(0,-1,0),1,5,.02,.15); 
    P2,W2,N2=panel('flapback',138,222,.30,'cloth',15,.012,(0,1,0),3,5,.05,.25)
    # tabard emblem: a feather in gold
    for i,g in enumerate((-32,0,32)):
        m=place(featherm(.16-.03*abs(i-1),.036,rows=7,cols=3,tip=.4),(0,-.4,.66),V3(math.sin(math.radians(g)),0,math.cos(math.radians(g))),(0,-1,0)); V=m[0]; r_=np.clip((.985-V[:,2])/(.985-.40)*11,0,10.99).astype(int); V[:,1]=P[r_,np.clip(4+np.round(V[:,0]/.035).astype(int),0,8),1]-.006; s.addm((V,m[1],m[2]),'gold',W[r_,4],hard=80)
    # --- limbs
    for sd,S_ in ((1,'L'),(-1,'R')):
        X,O,a=guard(s,'arm',sd,1.10,1.92,'steel',.007,10,lambda t,a:.006*np.exp(-((np.abs((a+np.pi/2*0+np.pi)%(2*np.pi)-np.pi))/.22)**1.3)+.010*(1-t)**4+.004*np.exp(-((t-.5)/.03)**2),n=24,trim='gold')
        guard(s,'arm',sd,1.42,1.62,'belt' if 0 else 'gold',.002,3,n=20)
        for i in range(4): # flared cuff feathers at the elbow
            g=math.radians(60+34*i)*1; c,d,f,u=O[0]; q=f*math.cos(g)+u*math.sin(g); m=place(featherm(.15-.012*abs(i-1.5),.050,rows=7,cols=5,tip=.4,camber=.2),c+d*.05+q*.046,unit(-d*.94+q*.34),q); s.addm(m,'gold' if i%2 else 'steel',S_+'_Forearm',hard=50)
        guard(s,'leg',sd,1.10,1.88,'steel',.008,12,lambda t,a:.010*np.exp(-(np.abs((a+np.pi)%(2*np.pi)-np.pi)/.16)**1.2)+.010*(1-t)**5+.008*t**6,n=24,trim='gold')
        # knee cop and leg wings
        kn=J['L_Calf']*[sd,1,1]; h=s.cast(kn+[0,-.4,.01],(0,1,0)); disc(s,h[0]+[0,.012,0],(0,-1,.1),.060,'steel',{S_+'_Calf':.55,S_+'_Thigh':.45},None,.55); s.addm(ball(h[0]+[0,-.016,0],.016,10),'gem',{S_+'_Calf':.55,S_+'_Thigh':.45})
        for i in range(5):
            g=math.radians(18+17*i); c=kn+V3(sd*.062,-.012,-.075-.012*i); dd=V3(sd*.22,math.sin(g)*.75,math.cos(g)); m=place(featherm(.20-.020*i,.045,rows=7,cols=3,tip=.42,camber=.18),c+V3(sd*.003*(5-i),0,0),dd,V3(sd,-.15,0)); s.addm(m,'gold' if i%2 else 'steel',S_+'_Calf',hard=50)
        guard(s,'leg',sd,.52,.80,'steel',.010,7,None,{S_+'_Thigh':1.},trim='gold') if 0 else None
        # --- layered feather pauldrons
        A=J['L_UpperArm']*[sd,1,1]; Bv=J['L_Forearm']*[sd,1,1]; d=unit(Bv-A); up=unit(V3(0,0,1)-d*d[2]); fr=np.cross(d,up)*sd; fr=fr if fr[1]<0 else -fr; w=shoulderw(s,S_,.55); c=A+up*.012-d*.01
        dome=lambda g,t,k:c+d*(-.045+.13*t)*1.+ (up*math.cos(g)+fr*math.sin(g))*(.082+.012*k-.03*(1-t)**2)
        P=[[dome(g,t,0) for g in np.radians(np.linspace(-92,92,9))] for t in np.linspace(0,1,4)]; s.addm(slab(P,.004,(c-up*.05,)),'steel',w)
        for r_ in range(4):
            k=11-r_; 
            for i in range(k):
                g=math.radians(-92+184*(i+.5)/k); q=up*math.cos(g)+fr*math.sin(g); o=c+q*(.076+.0065*r_+(i%2)*.0025)+d*(.055-.034*r_); m=place(featherm(.150-.020*r_,.054,rows=6,cols=3,tip=.36,camber=.24,curve=-.02),o,unit(d*1.+q*(.24+.05*r_)),q); s.addm(m,'gold' if r_ in (1,3) else 'steel',w,hard=50)
        h_=c+up*.088-d*.05; disc(s,h_,unit(up*.9-d*.45),.034,'gold',w,'gem')
    # --- collar: steel gorget and white fur
    c=V3(0,.040,0); a=np.arange(40)/40*2*np.pi; D=np.c_[np.sin(a),-np.cos(a),0*a]; ot=s.outer(True); R=[]
    for z,r,fw in ((1.360,.094,.030),(1.385,.080,.016),(1.410,.071,.006),(1.432,.074,.0)): R.append(V3(0,.040+(.018 if z>1.39 else .01),z)+D*(r+fw*(.5+.5*np.cos(a))[:,None])-V3(0,0,1)*(.026*(.5+.5*np.cos(a)))[:,None])
    V,F,_=gridm(np.array(R)[::-1],True); F=facing(V,F,V[F].mean(1)-[0,.045,1.38]); s.addm((V,F,metres(np.array(R)[::-1],True)),'steel',{'Spine2':.6,'Neck':.4}); s.addm(tubering(R[-1],.0045,6),'gold',{'Spine2':.6,'Neck':.4},uv='cube')
    rs=np.random.RandomState(5); pts=[];ns=[];ot=s.outer(False)
    while len(pts)<1300:
        g=rs.rand()*2*np.pi; r=.088+.062*rs.rand()**.8; x=math.sin(g)*r*1.18; y=.045-math.cos(g)*r*.92
        if y<-.045 and abs(x)<.03: continue
        h=ot.ray_cast(Vector((x,y,1.445)),Vector((0,0,-1)),.6)
        if h[0] is None or h[0][2]>1.43 or h[0][2]<1.29: continue
        pts.append(h[0]);ns.append(h[1] if h[1][2]>0 else -h[1])
    pts=np.array(pts);ns=np.array(ns); fl=nm((pts-[0,.045,0])*[1,1,0]+[0,0,-.03]); Wf=weights(s.f,pts,np.zeros((0,2),int),0); s.fur(pts,ns,fl,.064,.034,'fur',Wf,tint=(.66,1.),segs=3,lift=.6)
    # --- wings and harness
    wings(s)
    h=[s.cast((x,.5,1.275),(0,-1,0),tree=s.top) for x in (.062,-.062)]
    for q,sd in zip(h,(1,-1)): s.addm(lathe([(.050,.0),(.048,.018),(.034,.026),(.030,.06)],18,q[0]-[0,.012,0],(0,1,0)),'gold','Spine2')
    # --- head: diadem with temple wings
    zf=lambda a:1.612+.012*math.cos(a)+.010*(1-math.cos(a))*0
    A_=np.linspace(-math.pi,math.pi,61)[:-1]; lo=headring(s,A_,lambda a:zf(a)-.008,.0035,ht); pk=lambda a:.013+.036*math.exp(-(abs(a)/.20)**1.1)+.010*math.exp(-((abs(a)-1.05)/.35)**2)
    hi=np.array([headring(s,[a],zf(a)+pk(a),.0045+.004*math.exp(-(a/.3)**2),ht)[0] for a in A_]); hi[:,2]=[zf(a)+pk(a) for a in A_]; md=(lo+hi)/2+nm((lo-[0,.02,0])*[1,1,0])*.004
    V,F,_=gridm(np.array([lo+(hi-lo)*0-nm((lo-[0,.02,0])*[1,1,0])*.004,lo,md,hi,hi-nm((hi-[0,.02,0])*[1,1,0])*.004]),True); F=facing(V,F,V[F].mean(1)-[0,.02,1.62]); s.addm((V,F,None),'steel','Head',uv='cube'); s.addm(tubering(lo,.0032,6),'gold','Head',uv='cube'); s.addm(tubering(hi,.0028,6),'gold','Head',uv='cube')
    g0=md[30]; s.addm(ball(g0+[0,-.003,.006],.010,12,(.8,.6,1.25)),'gem','Head'); s.addm(tubering(g0+[0,-.004,.006]+np.c_[np.cos(a)*.0095,0*a,np.sin(a)*.0145],.0025,6),'gold','Head',uv='cube')
    for sd in (1,-1):
        t0=headring(s,[sd*1.25],1.622,.010,ht)[0]; disc(s,t0,(sd,-.25,.05),.020,'gold','Head','gem',seg=16)
        for r_ in range(2):
            for i in range(7-2*r_):
                t=i/(6-2*r_); g=math.radians(8+74*t); L=(.245-.10*t)*(1-.40*r_); dd=V3(sd*(.20+.10*t),math.cos(g),math.sin(g)*1.0); m=place(featherm(L,.034-.004*r_,rows=7,cols=3,tip=.40,camber=.16,curve=-.10),t0+V3(sd*(.004+.0025*(6-i)+.010*r_),.004,.002),dd,V3(sd,-.22,.05)); s.addm(m,'gold' if (r_ or i%3==2) else 'steel','Head',hard=50)
        # cheek guards
        cg=headring(s,[sd*1.18],1.60,.006,ht)[0]
    # --- hair: swept back, long behind, two heavy braids in front
    haircap(s,lambda c:(c[:,2]>np.where(c[:,1]<0,1.628,np.maximum(1.628-c[:,1]*1.9,1.49)))&~((np.abs(c[:,0])>.068)&(c[:,1]<.05)&(c[:,2]<1.60)))
    hc=V3(0,.030,1.570); rs=np.random.RandomState(11); roots=[];ds=[];ln=[]
    for i in range(2600):
        v=unit(rs.randn(3)); 
        if v[2]<-.35: continue
        q=ht.ray_cast(Vector(hc+v*.3),Vector(-v),.3)
        if q[0] is None: continue
        p=np.array(q[0]); fr=p[1]
        line=1.628 if fr<.0 else 1.628-(fr-.0)*1.9 # hairline drops towards the ear, then to the nape
        if p[1]<.012 and p[2]<1.652: continue
        if p[2]<max(line,1.50) or (abs(p[0])>.07 and p[1]<.045 and p[2]<1.60): continue
        roots.append(p); G=V3(np.sign(p[0])*.03,.125,1.50); ds.append(unit(G-p)+np.array(q[1])*.25); ln.append(.50+.14*rs.rand())
    roots,ds,ln=np.array(roots)[:470],np.array(ds)[:470],np.array(ln)[:470]; print('hair roots',len(roots))
    col=BVHTree.FromPolygons([tuple(v) for v in s.f.P]+[tuple(v) for v in s.VP],[tuple(map(int,f)) for f in s.f.F['head']]+[tuple(int(i)+len(s.f.P) for i in f) for f in s.PP])
    def flow(p,k):
        if p[2]>1.51 and p[1]<.13: return unit(V3(p[0]*.35,.132,1.475)-p)
        return unit(V3((p[0])*.8,.10*(p[2]>1.36),-1.))
    PP,NN=s.march(roots,ds,ln,11,col,.012+.014*np.random.RandomState(1).rand(len(roots)),flow,grav=.25,stiff=.55,noise=.25)
    zt,ze=1.47,1.02; ch=[s.chain(f'hair{i}',[V3(x,.150+.012*k,zt+(ze-zt)*k/5) for k in range(6)],'Head') for i,x in enumerate((.045,-.045))]
    def hw(P):
        V=P.reshape(-1,3); t=(zt-V[:,2])/(zt-ze); W=np.tile(s.one('Head'),(len(V),1)); m=t>0; l=sm(-.05,.05,V[:,0]); w=s.along(ch[0],t)*l[:,None]+s.along(ch[1],t)*(1-l)[:,None]; g=np.clip(t/.06,0,1)[:,None]; return W*(1-g)+w*g
    rs2=np.random.RandomState(2); s.cards(PP,.026+.012*rs2.rand(len(PP)),NN,'hair',hw,cols=2,col=np.where(rs2.rand(len(PP))<.75,1,2),tint=(np.linspace(.80,1.,11)[None]*(.78+.3*rs2.rand(len(PP)))[:,None]).clip(0,1),jitter=.14,taper=.45,cup=.16,root=.9)
    ot=s.outer(False)
    for sd,S_ in ((1,'L'),(-1,'R')):
        k=[V3(sd*.068,.062,1.560),V3(sd*.082,.040,1.500),V3(sd*.088,-.002,1.435),V3(sd*.094,-.070,1.350),V3(sd*.092,-.12,1.255),V3(sd*.088,-.13,1.15),V3(sd*.086,-.135,1.05),V3(sd*.084,-.135,.945)]; path=[]
        L=np.linspace(0,7,60); kk=np.array(k); X=np.stack([np.interp(L,np.arange(8),kk[:,i]) for i in range(3)],1); 
        for _ in range(6): X[1:-1]=(X[:-2]+2*X[1:-1]+X[2:])/4
        for i,p in enumerate(X):
            if p[2]<1.40: h=ot.ray_cast(Vector((p[0],-.6,p[2])),Vector((0,1,0)),.8); X[i,1]=min(p[1],(h[0][1] if h[0] is not None else 0)-.026)
        for i in range(1,60): X[i,1]=min(X[i,1],X[i-1,1]+.004) if X[i,2]<1.40 else X[i,1]
        for _ in range(3): X[1:-1]=(X[:-2]+2*X[1:-1]+X[2:])/4
        ts=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]; ts/=ts[-1]; i0=np.searchsorted(-X[:,2],-1.50); pts=np.stack([np.interp(np.linspace(ts[i0],1,7),ts,X[:,q]) for q in range(3)],1); c_=s.chain(f'braid{S_}',pts,'Head')
        def bw(V,X=X,ts=ts,i0=i0,c_=c_): d=((V[:,None]-X[None])**2).sum(2).argmin(1); t=(ts[d]-ts[i0])/(1-ts[i0]); W=s.along(c_,np.clip(t,0,1)); g=np.clip(t/.05,0,1)[:,None]; return np.tile(s.one('Head'),(len(V),1))*(1-g)+W*g
        s.side=[1.,0,0]; s.braid(X[:-4],.0185,'hair',bw,turns=8.5,tip=.62,per=6,n=6)
        for q in (.36,.985): i=int(q*55); s.addm(lathe([(.017,-.018),(.021,-.016),(.0215,0),(.021,.016),(.017,.018)] if q>.9 else [(.020,-.008),(.023,-.006),(.023,.006),(.020,.008)],14,X[i],X[i+1]-X[i-1]),'gold',bw(X[i:i+1])[0],hard=35)
        tl=np.stack([np.linspace(X[55],X[55]+V3(sd*.01*x,-.004*y,-.085),5) for x in (-1.5,-.5,.5,1.5) for y in (-1,1)]); tl[:,1:3,:2]+= (tl[:,1:3,:2]-X[55][:2])*.9; s.cards(tl,.022,np.tile(np.array([0,-1,.0]),(8,5,1)),'hair',lambda P:bw(P.reshape(-1,3)),col=1,jitter=1.2,tint=.9)
    # --- face: kohl round the eyes, a few freckles, darker roots
    def face(P,N,c):
        x=np.abs(P[:,0]); e=np.exp(-(((x-.033)/.021)**2+((P[:,2]-1.566)/.010)**2)**1.5)*(P[:,1]<.0); c=c*(1-.42*e)[:,None]; l=c.mean(1,keepdims=True); hr=np.clip(sm(1.622,1.634,P[:,2])+sm(.045,.06,P[:,1])*(np.abs(P[:,0])<.071),0,1)[:,None]; return c*(1-hr)+hr*np.clip(l*1.5,0,1)*np.array([.93,.76,.47])
    s.paint('head',face,2048,88); s.finish()
# ============================================================================ WARDEN
def tan(k,mix=.0,col=(0,0,0)): return lambda P,N,c:np.clip(c*np.array(k),0,1)
def corinthian(s,mat='bronze',trim='goldp'):
    J=s.J; e=np.abs(J['LEye'] if 'LEye' in J else V3(.032,-.105,1.678)); ex,ez=abs(e[0]),e[2]; print('eye',e)
    cy=-.022
    def body(P):
        x,y,z=P.T; yy=y-cy; t=np.clip((1.70-z)/.17,0,1); bk=np.clip(yy/.1,0,1); rx=.114-.010*t+.020*bk*t**2; ry=np.where(yy<0,.150-.004*t,.128-.012*t+.045*t**2.5); d=np.sqrt((x/rx)**2+(yy/ry)**2); side=(d-1)*np.minimum(rx,ry); dome=ell(P,(0,cy,1.70),(.114,.146,.136)); return np.where(z>1.70,dome,np.maximum(side,1.52-z)*.9)
    def f(P0):
        P=np.c_[np.abs(P0[:,0]),P0[:,1:]]; x,y,z=P.T; o=body(P); inn=body(P)+.010; d=np.maximum(o,-np.maximum(inn,1.50-z))
        fr=y<-.02
        # brow and face plate stand proud
        brow=np.abs(z-(ez+.040+.10*x-1.1*x*x*4*.3))-.004; d=np.where(fr,np.minimum(d,np.maximum.reduce([o-.0045,brow,x-.095])),d)
        # almond eyes, slit between the cheek plates, cheek points and jaw line
        u=(x-ex-.002)/.031; w=(z-ez-.013-(x-ex)*.22)/(.0145*(1-.30*u)); eye=(np.sqrt(u*u+np.abs(w)**1.7)-1)*.015
        nas=np.maximum(x-(.0085+.004*sm(ez,ez-.05,z)),(ez-.055)-z); gap=x-np.interp(z,[1.50,1.56,1.60,ez-.01,ez+.013],[.034,.0185,.0155,.0165,.0165]); slit=np.maximum(np.maximum(gap,z-ez-.013),-nas)
        jaw=(1.532+np.where(y<-.02,.95*np.clip(x-.035,0,1)-.25*np.clip(.035-x,0,1)*0,0.026+.0*x)-.45*np.clip(y-.03,0,1)*1.0)-z; jaw=np.where(y<-.02,jaw,np.interp(y,[-.02,.02,.06,.14],[1.588,1.598,1.565,1.540])-z)
        cut=np.minimum(eye,slit); d=np.where(fr,sS(d,cut,.002),d); d=sI(d,jaw,.002)
        ridge=np.maximum(np.abs(x)-.007-.004*sm(.1,-.1,y),o-.008); d=np.where(z>ez+.02,sU(d,np.maximum(ridge,-inn),.004),d); return d
    m=iso(f,(-.15,-.20,1.50),(.15,.19,1.86),.0028,7500,name='corinth'); s.addm(m,mat,'Head',uv='cube',hard=34)
    return body
def warden():
    def prep(fg): muscle(fg,1.10,1.06,1.05,forearm=1.05,chest=1.02)
    s=WT('warden','sports_male_01',prep); J=s.J; nk=J['Neck']; ht=headtree(s)
    s.keepmask=s.f.grp(['Hand','Finger','Forearm','UpperArm','Calf','Foot','Toe','Thigh'])>.25
    s.relief(lambda V:(V[:,2]>.68)&(V[:,2]<1.03)&(s.armw(s.WP)<.3),.005,mat='cloth',smooth=4,tris_=900,clear=False)
    # tunic edge at the neck and sleeves
    s.relief(lambda V:(V[:,2]>1.02)&(s.arm_t(V)[0]<.30)&~((V[:,2]>nk[2]-.055)&(np.hypot(V[:,0],V[:,1]-nk[1])<.082))&(V[:,2]<nk[2]+.01),.006,mat='cloth',smooth=6,tris_=1500,clear=False)
    s.top=s.relief(lambda V:(V[:,2]>1.005-.035*np.clip(1-np.abs(V[:,0])/.12,0,1)*(V[:,1]<0))&(s.armw(s.WP)<.33)&~((V[:,2]>nk[2]-.085+.02*(V[:,1]>0))&(np.hypot(V[:,0],(V[:,1]-nk[1])*.9)<.105))&(V[:,2]<nk[2]),.013,musc(1.15),smooth=10,mat='bronze',tris_=9000,hem=.012,rim=('goldp',.0055))
    # shoulder straps with lion-disc brooches
    for sd,S_ in ((1,'L'),(-1,'R')):
        # layered leather strips on the upper arm
        A=J['L_UpperArm']*[sd,1,1]; B=J['L_Forearm']*[sd,1,1]; d=unit(B-A); X,O,a,_=limbrings(s,'arm',sd,[.12,.30,.48,.62],26,.010,.2); w=s.one({S_+'_UpperArm':.85,S_+'_Clavicle':.15})
        for i in range(13):
            k=i*2; P=[]; 
            for r_ in range(4): c=O[r_][0]; q=X[r_]; ln=lambda f:q[int(k+f)%26]*(1-(f%1))+q[(int(k+f)+1)%26]*(f%1); fl=.010*r_/3; P.append([ln(.12)+unit(ln(.12)-c)*fl,ln(1.)+unit(ln(1.)-c)*(fl+.002),ln(1.88)+unit(ln(1.88)-c)*fl])
            out=unit(P[1][1]-O[1][0]); m=slab(P,.004,out); s.addm(m,'leather',w,hard=35); s.addm(ball(np.array(P[3][1])+out*.001-d*.012,.006,6),'goldp',w,hard=80)
        # bronze cap over the shoulder
        up=unit(V3(0,0,1)-d*d[2]); fr=np.cross(d,up)*sd; fr=fr if fr[1]<0 else -fr
        P=[[A+d*(-.085+.175*t)+up*.006+(up*math.cos(g)+fr*math.sin(g))*(.046+.062*math.sin(min(1,t*1.5)*np.pi/2)**.8+.006*t) for g in np.radians(np.linspace(-100,100,17))] for t in np.linspace(0,1,8)]; s.addm(slab(P,.005,(A-up*.05,)),'bronze',shoulderw(s,S_)); s.addm(tube(np.array(P[-1]),.005,5),'goldp',shoulderw(s,S_),uv='cube'); s.addm(tube(np.array(P[0]),.004,5),'goldp',shoulderw(s,S_),uv='cube')
        disc(s,A+up*.100+d*.015,unit(up+d*.12),.034,'goldp',shoulderw(s,S_),None,.5)
        # forearms and greaves
        vein=lambda t,a:.007*np.exp(-(np.abs((a+np.pi)%(2*np.pi)-np.pi)/.2)**1.3)+.006*(1-t)**4+.004*np.exp(-((t-.82)/.03)**2)+.004*np.exp(-((t-.18)/.03)**2)
        guard(s,'arm',sd,1.13,1.90,'bronze',.006,12,vein,n=24,trim='goldp')
        for q in (.35,.6): guard(s,'arm',sd,1.13+.77*q,1.13+.77*q+.05,'leather',.003,3,n=18)
        guard(s,'leg',sd,1.02,1.88,'bronze',.007,14,lambda t,a:.008*np.exp(-(np.abs((a+np.pi)%(2*np.pi)-np.pi)/.14)**1.2)+.008*np.exp(-(np.abs(np.abs((a+np.pi)%(2*np.pi)-np.pi)-1.0)/.25)**2)*sm(.1,.3,t)*sm(.8,.5,t)+.016*np.exp(-((t-.03)/.10)**2)*np.exp(-(np.abs((a+np.pi)%(2*np.pi)-np.pi)/.7)**2),n=28,trim='goldp')
        kn=J['L_Calf']*[sd,1,1]; h=s.cast(kn+[0,-.4,-.012],(0,1,0)); disc(s,h[0]+[0,.006,0],(0,-1,.1),.034,'goldp',S_+'_Calf',None,.5)
        # sandal straps
        for y0,z0 in ((-.075,.060),(-.035,.078),(.0,.10)):
            c=J['L_Foot']*[sd,1,1]*[1,0,0]+V3(sd*.012*(1 if y0<-.05 else 0),y0,.03); R=[]
            for a in np.linspace(-.35*np.pi,1.35*np.pi,16): v=V3(math.cos(a),0,math.sin(a)); h=s.tree.ray_cast(Vector(c+v*.12),Vector(-v),.12); R.append((np.array(h[0]) if h[0] is not None else c+v*.04)+v*.003)
            R=np.array(R); s.addm(slab([[p+[0,-.006,0],p+[0,.006,0]] for p in R],.003,(c,)),'leather',None)
    # sandal soles
    for sd in (1,-1):
        Q=s.VP[(s.VP[:,2]<.05)&(s.VP[:,0]*sd>0)][:,:2]; c=Q.mean(0); a=np.arange(28)/28*2*np.pi; D=np.c_[np.cos(a),np.sin(a)]; r=((Q-c)@D.T).max(0); r=np.array([min(r[k]/max(D[k]@D[i],.3) for k in range(28) if D[k]@D[i]>.3) for i in range(28)])+.005; pts=c+D*r[:,None]; R=[np.c_[c+(pts-c)*k,np.full(28,z)] for z,k in ((-.002,.5),(-.002,1),(.012,1.),(.012,.6))]; V,F,uv=gridm(np.array(R),True); s.addm((V,F,None),'leather',None,uv='cube')
    # belt, tunic skirt, two rows of studded leather strips
    s.skirt('cloth',1.0,.565,.055,((-180,180),),fold=.012,nf=11,off=.004,rows=14)
    strips(s,-180,180,22,.995,.33,.046,'leather',0,'goldp',flare=.030); strips(s,-172,188,20,1.0,.185,.050,'leather2',1.6,'goldp',flare=.024)
    a,r,c=s.ring(1.005,56,off=.007); f=lambda z,e:np.c_[np.sin(a)*(r+e)+c[0],-np.cos(a)*(r+e)+c[1],np.full(56,z)]; w=s.one({'Pelvis':.55,'Spine':.45}); s.strapband([f(1.030,0),f(1.005,.003),f(.980,0)],'trim',W=w,scale=1/.05); [s.addm(tubering(f(z,.001)[::2],.005,5),'goldp',w,uv='cube') for z in (1.031,.979)]
    h=s.cast((0,-.6,1.005),(0,1,0)); disc(s,h[0]+[0,.004,0],(0,-1,0),.045,'goldp',w,'gem',.4)
    # --- helmet with a tall crest
    for n in ('head',): pass
    body=corinthian(s)
    cx=V3(0,-.022,1.700); ang=np.radians(np.linspace(-38,152,64)); R0=lambda g:1/np.sqrt((math.sin(g)/.150)**2+(math.cos(g)/.142)**2) if math.cos(g)>0 else .150-.0*g
    base=np.array([cx+V3(0,-math.cos(g+np.pi/2)*-1*0+math.sin(g)*R0(g),math.cos(g)*R0(g)) for g in ang])
    base[:,2]=np.where(ang>np.pi/2,1.70-(ang-np.pi/2)*.15,base[:,2]); base[:,1]=np.where(ang>np.pi/2,-.022+.150+.012*(ang-np.pi/2),base[:,1])
    T=nm(np.gradient(base,axis=0)); ou=nm(np.c_[0*T[:,0],-T[:,2],T[:,1]]); ou=np.where((ou*(base-cx)).sum(1,keepdims=True)<0,-ou,ou)
    P=[np.array([b+V3(x,0,0)+o_*h for x,h in ((-.013,-.004),(-.016,.018),(-.011,.026),(.011,.026),(.016,.018),(.013,-.004))]) for b,o_ in zip(base[2:56:3],ou[2:56:3])]; V,F,uv=gridm(np.array(P)); F=facing(V,F,V[F].mean(1)-cx); s.addm((V,F,None),'goldp','Head',uv='cube',hard=35)
    rs=np.random.RandomState(6); K=[];N=[];col=[];ln=[]; n=64
    for i in range(0,64):
        g=i/63; L=(.125+.035*math.sin(g*2.6+.2))*(1. if g>.06 else .75)
        for q in (-1.,-.35,.35,1.):
            b=base[i]+V3(q*.0085,0,0)+ou[i]*.020; d=unit(ou[i]+T[i]*(.20+.25*g)+V3(q*.07+rs.randn()*.02,rs.randn()*.03,0)); X=[b+d*L*(.94+.1*rs.rand())*t+T[i]*.02*t*t for t in np.linspace(0,1,4)]; K.append(X); N.append([V3(q,0,.05)]*4); col.append(0 if abs(q)<.5 else 1)
    s.cards(np.array(K),.034,np.array(N),'crest','Head',col=np.array(col),tint=np.linspace(.42,1.,4)[None]*(.85+.2*rs.rand(len(K)))[:,None],cols=2,cup=0,root=.75,taper=-.25,vspan=(0,.93))
    # the tail of the crest falls down the back
    tp=np.stack([np.linspace(0,1,7)*0,np.interp(np.linspace(0,1,7),[0,.2,.6,1],[.150,.176,.188,.192]),np.linspace(1.62,1.20,7)],1); tc=s.chain('crest',tp[:6],'Head'); K=[];N=[]
    for i in range(70):
        q=rs.rand()*2-1; z0=1.665-.10*rs.rand(); L=.34+.16*rs.rand(); t=np.linspace(0,1,7); K.append(np.c_[q*.020*(1+.5*t),np.interp(z0-L*t,tp[::-1,2],tp[::-1,1])+.012*rs.randn()-.02*(t==0),z0-L*t]); N.append([V3(q*.8,1,0)]*7)
    s.cards(np.array(K),.030,np.array(N),'crest',lambda P:s.along(tc,(1.62-P.reshape(-1,3)[:,2])/(1.62-1.26),'Head',.12),col=1,tint=np.linspace(.6,1,7)[None],cols=2,jitter=.6)
    # --- cloak hung from the left shoulder
    P=s.capegrid(1.475,.20,.165,.33,.046,.030,7,n=34,rows=26,shift=.045,seed=5,wrap=.02); par=['Spine2']*4; cs,W,N=s.hang('cape',P,'cape','Spine2',4,5,out=(0,1,0),wfade=.10,th=0); nv,nu=P.shape[:2]
    s.trimline(P,W,N,[(r,0) for r in range(1,nv)]+[(nv-1,c) for c in range(1,nu)]+[(r,nu-1) for r in range(nv-2,0,-1)],'trim',.024,.0035)
    # rolled fold over the chest and the brooch that holds it
    ot=s.outer(True); ks=[V3(.205,.05,1.50),V3(.175,-.06,1.475),V3(.10,-.20,1.40),V3(.0,-.24,1.33),V3(-.10,-.22,1.25),V3(-.175,-.10,1.17),V3(-.19,.03,1.14),V3(-.12,.16,1.20),V3(.0,.20,1.30),V3(.12,.18,1.42),V3(.185,.12,1.485)]
    q=np.linspace(0,11,72)[:-1]; kk=np.array(ks+[ks[0]]); X=np.stack([np.interp(q,np.arange(12),kk[:,i]) for i in range(3)],1)
    for _ in range(8): X=(np.roll(X,1,0)+2*X+np.roll(X,-1,0))/4
    c0=V3(0,0,0); 
    for i,p in enumerate(X):
        o=V3(p[0]*.25,.0,p[2]); d=unit((p-o)*[1,1,0]) if p[2]<1.44 else unit(p-V3(p[0]*.6,.01,1.36)); f_=s.far(o,d,.32,tree=ot); X[i]=o+d*((f_ or .13)+.012)
    for _ in range(4): X=(np.roll(X,1,0)+2*X+np.roll(X,-1,0))/4
    nr=np.array([unit((p-V3(p[0]*.25,0,p[2]))*[1,1,0]+[0,0,.4*(p[2]>1.42)]) for p in X]); T=nm(np.roll(X,-1,0)-np.roll(X,1,0)); B=np.cross(T,nr); G=[]
    for i in range(len(X)): wd=.040+.012*math.sin(i*.35); G.append([X[i]+B[i]*wd*u+nr[i]*(.016*(1-u*u)+.006*math.sin(u*7+i*.12)-.008) for u in np.linspace(-1,1,11)])
    G=np.array(G+[G[0]]); V,F,_=gridm(G); F=facing(V,F,np.repeat(np.r_[nr,nr[:1]],11,0)[F].mean(1)); s.addm((V,F,metres(G)),'cape',None,only=s.f.grp(['Spine','Clavicle','Pelvis'])>.4 if 0 else None,hard=80)
    b=s.outer(True).find_nearest(Vector((.135,-.13,1.50))); disc(s,np.array(b[0]),unit(V3(.3,-.8,.6)),.040,'goldp',{'Spine2':.7,'L_Clavicle':.3},'gem',.5)
    # --- skin: sun-browned, scars, dark under the helmet
    s.paint('body',lambda P,N,c:np.clip(c*np.array([.86,.72,.60]),0,1)*(1-.25*np.clip(N[:,2:]*-1,0,1)),2048,84)
    s.paint('head',lambda P,N,c:np.clip(c*np.array([.80,.66,.55]),0,1)*(1-.35*sm(1.66,1.58,P[:,2]))[:,None],1024,86); s.shrink('head',512,80,('normalTexture','metallicRoughnessTexture','roughnessTexture')); s.finish()
# ============================================================================ VALIANT
FULL=['torso','pauldron','arm','vambrace','tasset','thigh','greave','boot']
def saveuv(s,mat):
    p=[x for x in s.f.parts if x['mat']==mat]; T=np.concatenate([x['UV'][x['F']] for x in p]).copy(); T[...,1]=1-T[...,1]; np.save(S+'/west/plate_uv.npy',T)
def valiant():
    s=WT('valiant','police_male_07'); J=s.J; ht=headtree(s); suit(s,FULL,'plate'); saveuv(s,'plate'); s.gloves(); s.keepmask[:]=False
    gw=s.one({'Pelvis':.6,'Spine':.4})
    # belt and long surcoat panels
    a,r,c=s.ring(1.035,56,off=.006); f=lambda z,e:np.c_[np.sin(a)*(r+e)+c[0],-np.cos(a)*(r+e)+c[1],np.full(56,z)]; s.strapband([f(1.060,0),f(1.035,.004),f(1.010,0)],'trim',W=gw,scale=1/.05); [s.addm(tubering(f(z,.001)[::2],.005,5),'gold',gw,uv='cube') for z in (1.061,1.009)]
    h=s.cast((0,-.6,1.035),(0,1,0)); lionhead(s,h[0]+[0,-.004,0],(0,-1,.05),(0,0,1),.34,'gold',gw,1500)
    ot=s.outer(True)
    def panel(name,g0,g1,z1,n,out,chains,nb,flare,w,fold=.007):
        P=[]; nv=12
        for i in range(nv):
            t=i/(nv-1); z=1.005+(z1-1.005)*t; row=[]
            for k,q in enumerate(np.radians(np.linspace(g0,g1,n))): D=V3(math.sin(q),-math.cos(q),0); r=max((s.far(V3(0,0,zz),D,.36,tree=ot) or .12) for zz in (z,.95,.90,.85,.80) if zz>=min(z,.95)-.001) if z>.80 else P[-1][k][3]; r=max(r,P[-1][k][3]) if P else r; row.append([*(D*(r+.012+.030*sm(0,.35,t)+flare*t+fold*math.sin(k*1.9)*sm(.05,.8,t))+V3(0,0,z)),r])
            P.append(row)
        P=np.array(P)[:,:,:3]; u=np.linspace(-1,1,n); t=np.linspace(0,1,nv); P[:,:,2]-=(.09*(1-np.abs(u)))[None]*t[:,None]**2; X=P.mean(1,keepdims=True); P=X+(P-X)*(1+w*t[:,None,None]*[1,0,0]); cs,W,N=s.hang(name,P,'cloth','Pelvis',chains,nb,out=out,wfade=.12,mix=.45); s.trimline(P,W,N,[(r,0) for r in range(1,nv)]+[(nv-1,c) for c in range(1,n)]+[(r,n-1) for r in range(nv-2,0,-1)],'trim',.022,.003); return P,W,N
    kt=s.outer(True)
    P,W,N=panel('tabard',-25,25,.36,9,(0,-1,0),2,5,.03,.05)
    # sun emblem on the surcoat
    for i in range(12):
        g=i*math.pi/6; L=.060 if i%2==0 else .040; m=place(featherm(L,.016,rows=5,cols=3,tip=.6),(math.sin(g)*.020,-.5,.66+math.cos(g)*.020),(math.sin(g),0,math.cos(g)),(0,-1,0)); V=m[0].copy(); ri=np.clip((1.005-V[:,2])/(1.005-.36)*11,0,10.99); ci=np.clip(4+V[:,0]/.036,0,7.99); r0=ri.astype(int);c0=ci.astype(int); fr=(ri-r0);fc=(ci-c0); Y=lambda r,c:P[r,c,1]; V[:,1]=(Y(r0,c0)*(1-fc)+Y(r0,c0+1)*fc)*(1-fr)+(Y(r0+1,c0)*(1-fc)+Y(r0+1,c0+1)*fc)*fr-.006; s.addm((V,m[1],m[2]-[2,0]),'gold',W[r0,4],hard=80,uv='cube')
    # --- lion pauldrons over the plate
    for sd,S_ in ((1,'L'),(-1,'R')):
        A=J['L_UpperArm']*[sd,1,1]; w=shoulderw(s,S_,.42); d=unit(J['L_Forearm']*[sd,1,1]-A); up=unit(V3(0,0,1)-d*d[2]); fr=np.cross(d,up)*sd; fr=fr if fr[1]<0 else -fr
        lionhead(s,A+V3(sd*.052,-.034,.062),V3(sd*.74,-.68,-.12),(0,0,1),1.28,'gold',w,3600)
        for r_ in range(3): # lames below the head
            t0=.18+.17*r_; P=[[A+d*(t0+.0+.20*t)*.29+(up*math.cos(g)+fr*math.sin(g))*(.112-.004*r_+.012*t) for g in np.radians(np.linspace(-105,105,17))] for t in np.linspace(0,1,4)]; s.addm(slab(P,.004,(A-up*.05,)),'steel',s.one({S_+'_UpperArm':.55+.15*r_,S_+'_Clavicle':.45-.15*r_})); s.addm(tube(np.array(P[-1]),.0045,5),'gold',s.one({S_+'_UpperArm':.55+.15*r_,S_+'_Clavicle':.45-.15*r_}),uv='cube')
        kn=J['L_Calf']*[sd,1,1]; h=s.cast(kn+[0,-.5,.015],(0,1,0),tree=kt); lionhead(s,h[0]+[0,.002,0],(0,-1,.05),(0,0,1),.42,'gold',{S_+'_Calf':.6,S_+'_Thigh':.4},1100)
    # --- cape first, fur mantle over it
    P=s.capegrid(1.50,.13,.185,.44,.030,.055,8,n=40,rows=26,seed=8,wrap=.03); cs,W,N=s.hang('cape',P,'cape','Spine2',4,5,out=(0,1,0),wfade=.10,th=0); nv,nu=P.shape[:2]; s.trimline(P,W,N,[(r,0) for r in range(1,nv)]+[(nv-1,c) for c in range(1,nu)]+[(r,nu-1) for r in range(nv-2,0,-1)],'trim',.034,.0035)
    for i in range(16): # great sun on the cape
        g=i*math.pi/8; L=.150 if i%2==0 else .095; m=place(featherm(L,.034,rows=6,cols=3,tip=.65,camber=0),(math.sin(g)*.045,.5,.98+math.cos(g)*.045),(math.sin(g),0,math.cos(g)),(0,1,0)); V=m[0].copy(); d=((V[:,None,[0,2]]-P.reshape(1,-1,3)[:,:,[0,2]])**2).sum(2); k3=np.argsort(d,1)[:,:4]; ww=1/(np.take_along_axis(d,k3,1)+1e-5); ww/=ww.sum(1,keepdims=True); V[:,1]=(P.reshape(-1,3)[k3,1]*ww).sum(1)+.007; s.addm((V,m[1],None),'gold',(W.reshape(-1,W.shape[-1])[k3]*ww[:,:,None]).sum(1),uv='cube',hard=80)
    rs=np.random.RandomState(5); pts=[];ns=[]; ot=s.outer(False)
    while len(pts)<1900:
        g=rs.rand()*2*np.pi; bk=.5-.5*math.cos(g); r=.092+(.075+.085*bk)*rs.rand()**.8; x=math.sin(g)*r*1.22; y=.018-math.cos(g)*r*.95
        if y<-.055 and abs(x)<.045: continue
        h=ot.ray_cast(Vector((x,y,1.62)),Vector((0,0,-1)),.6)
        if h[0] is None or h[0][2]<1.36 or h[0][2]>1.535: continue
        pts.append(h[0]);ns.append(h[1] if h[1][2]>0 else -h[1])
    pts=np.array(pts);ns=nm(np.array(ns)+[0,0,.6]); fl=nm((pts-[0,.018,0])*[1,1,0]+[0,0,-.05]); Wf=weights(s.f,pts,np.zeros((0,2),int),0,only=s.f.grp(['Spine','Clavicle'])>.35); s.fur(pts,ns,fl,.072,.028,'fur',Wf,tint=(.55,1.),segs=3,lift=.38)
    for sd in (1,-1): h=s.cast((sd*.105,-.6,1.440),(0,1,0),tree=s.outer(True)); disc(s,h[0]+[0,-.012,0],(sd*.2,-1,.2),.036,'gold','Spine2','gem',.5)
    pt=[s.cast((x,-.6,1.440-.045*(1-(x/.105)**2)),(0,1,0),tree=s.outer(True))[0]+[0,-.014,0] for x in np.linspace(-.105,.105,12)]; chainlink(s,pt,.010,'gold','Spine2',gap=1.5)
    # --- head: crown, long hair, beard
    line=lambda p:float(np.interp(p[1],[-.12,-.085,-.03,.015,.035,.09],[1.752,1.744,1.722,1.690,1.590,1.560]))
    haircap(s,lambda c:c[:,2]>np.interp(c[:,1],[-.12,-.085,-.03,.015,.035,.09],[1.757,1.750,1.728,1.700,1.600,1.560]))
    fgP=s.f.P; col_=BVHTree.FromPolygons([tuple(v) for v in fgP],[tuple(map(int,f)) for f in s.f.F['head']]); longhair(s,ht,'hair',line,320,(.33,.44),(.05,-.05),1.56,1.36,(.055,.115,1.63),col_tree=s.outer(False),yb=.125,down=(.35,.12),w=.030,skip=lambda p:p[1]<-.072)
    beard(s,ht,'hair',380,(.060,.115),point=(0,-.150,1.46),w=.016)
    A_=np.linspace(-math.pi,math.pi,49)[:-1]; zf=lambda a:1.742-.028*(1-math.cos(a))*.5; lo=headring(s,A_,lambda a:zf(a)-.010,.0085,ht,-.015); d=nm((lo-[0,-.015,0])*[1,1,0]); lo[:,2]=[zf(a)-.010 for a in A_]; rr=np.linalg.norm((lo-[0,-.015,0])[:,:2],axis=1); rr=np.maximum(rr,(np.roll(rr,2)+np.roll(rr,-2))/2); lo=d*rr[:,None]+[0,-.015,0]+lo*[0,0,1]
    b=lambda k,h:lo+d*k+[0,0,h]; V,F,_=gridm(np.array([b(-.004,0),b(0,0),b(.003,.012),b(.001,.024),b(-.004,.024)]),True); F=facing(V,F,V[F].mean(1)-[0,-.015,1.74]); s.addm((V,F,None),'gold','Head',uv='cube'); [s.addm(tubering(b(.001,z),.003,5),'gold','Head',uv='cube') for z in (0,.024)]
    for i in range(12):
        k=i*4; big=i%2==0; o=lo[k]+[0,0,.022]; H=.052 if i==6 else .040 if big else .024; m=place(featherm(H,.026 if big else .018,rows=6,cols=3,tip=.55,camber=.1),o,V3(0,0,1)+d[k]*.14,d[k]); s.addm((m[0],m[1],None),'gold','Head',uv='cube',hard=40); s.addm(ball(o+[0,0,H+.001]+d[k]*H*.14,.0045,6),'gold','Head',hard=80); s.addm(ball(lo[k]+d[k]*.004+[0,0,.012],.0052 if big else .0035,6),'gem','Head',hard=80)
    def face(P,N,c):
        c=c*np.array([1.0,.93,.88]); e=np.exp(-(((np.abs(P[:,0])-.032)/.024)**2+((P[:,2]-1.690)/.012)**2)**1.5)*(P[:,1]<-.06); c=c*(1-.28*e)[:,None]; l=c.mean(1,keepdims=True); hr=sm(-.004,.006,P[:,2]-np.interp(P[:,1],[-.12,-.085,-.03,.015,.035,.09],[1.757,1.750,1.728,1.700,1.600,1.560]))[:,None]; c=c*(1-hr)+hr*np.clip(l*1.6,.12,1)*np.array([.60,.42,.24]); bz=(sm(1.632,1.604,P[:,2])*(P[:,1]<-.0)*(1-np.exp(-((P[:,0]/.026)**4+((P[:,2]-1.612)/.011)**4))))[:,None]*.6; c=c*(1-bz)+bz*c.mean(1,keepdims=True)*np.array([.80,.56,.36]); return scars(P,c,[((.018,-.125,1.725),(.050,-.105,1.640),.0016,.55)])
    s.paint('head',face,2048,88); s.finish()
# ============================================================================ DRAGOON
def dragonhelm(P):
    A=np.c_[np.abs(P[:,0]),P[:,1:]]; x,y,z=A.T; d=ell(A,(0,-.015,1.705),(.106,.136,.122)); d=sU(d,cap_(A,(0,.03,1.640),(0,.015,1.575),.098,.088),.03)
    d=sU(d,cap_(A,(0,-.105,1.690),(0,-.232,1.650),.064,.034),.030); d=sU(d,box_(A,(0,-.215,1.655),(.030,.040,.020),.016),.014) # snout
    d=sU(d,path_(A,[(.004,-.250,1.668),(.018,-.200,1.700),(.040,-.150,1.738),(.082,-.085,1.765),(.110,.005,1.772)],[.008,.013,.018,.018,.012],.01),.007) # brow ridge
    d=sU(d,path_(A,[(0,-.245,1.676),(0,-.17,1.728),(0,-.08,1.812),(0,.02,1.840),(0,.12,1.80)],[.007,.010,.011,.012,.008],.01),.008)
    d=sU(d,path_(A,[(.030,-.205,1.640),(.070,-.125,1.650),(.100,-.03,1.655),(.108,.05,1.68)],[.010,.018,.022,.010],.01),.010) # cheek
    d=sU(d,ell(A,(.018,-.238,1.672),(.011,.012,.008)),.005); d=sS(d,cap_(A,(.017,-.262,1.668),(.021,-.236,1.670),.0055),.003) # nostril
    jaw=path_(A,[(.088,.01,1.590),(.062,-.085,1.585),(.026,-.165,1.598),(0,-.196,1.604)],[.020,.022,.017,.016],.012); d=sU(d,jaw,.006); d=sU(d,cap_(A,(0,-.190,1.598),(0,-.215,1.570),.012,.003),.008)
    g=1.617+.10*np.clip(-.05-y,0,.2)*.35; mouth=np.maximum(np.maximum(np.abs(z-g)-.0085,y+.055),-(x-.0)*1-1); d=sS(d,mouth,.003)
    eye=(np.linalg.norm(((A-V3(.060,-.128,1.708))@rot((0,1,0),-22).T@rot((0,0,1),-38).T)/[.030,.030,.0095],axis=1)-1)*.0095; d=sS(d,eye,.003)
    for i in range(7): # plate edges running back over the skull and the neck
        yy=-.045+.032*i; w=np.abs(y-yy-.22*np.clip(x,0,.12)+.10*(z-1.76)); d=d+np.where((z>1.66)&(y>-.09),.0030*np.exp(-(w/.0035)**2),0)
    for i in range(6): # teeth
        ty=-.225+.030*i; tx=.012+.0135*i+.002*i*0; d=np.minimum(d,cap_(A,(tx+.006,ty,g.min()+.012+.0*i),(tx+.004,ty-.004,1.606+.004*(i%2)),.0052,.0008))
    return sS(d,1.545-z,.004) if False else np.maximum(d,1.548-z)
def dragoon():
    s=WT('dragoon','police_male_07'); J=s.J; s.keepmask[:]=False; s.headkeep=np.zeros(len(s.f.P),bool)
    noarm=s.f.grp(['Spine','Pelvis','Neck'])>.4
    s.relief(lambda V:(V[:,2]>.10)&(V[:,2]<1.56)&(s.arm_t(V)[0]<1.92),.004,mat='ember',smooth=5,tris_=6500,clear=False); s.gloves('glove',.003)
    # scale mail shows at the inner joints
    s.relief(lambda V:(V[:,2]<.13),.009,lambda V,N:.005*np.abs(np.sin(V[:,1]*85))*(V[:,2]>.02),smooth=5,tris_=1500,clear=False,mat='steel',tint=.55)
    s.relief(lambda V:(V[:,2]>.78)&(V[:,2]<1.10)&(s.armw(s.WP)<.3),.010,mat='scale',smooth=8,tris_=1300,clear=False)
    # torso: chevron lames front and back
    X,C=torsofield(s,1.475,1.00,26,60); lames(s,X,C,[.02,.20,.36,.50,.63,.75,.86,.97],'steel',None,off=(.005,.027),jag=.40,k=8,point=.65,trim='ember',phase=math.pi/8*0,keel=.006)
    gd=lambda V:weights(s.f,V,np.zeros((0,2),int),0,only=noarm)
    # breast ridge plate with glowing heart
    def rid(V,N): x=np.abs(V[:,0]);z=V[:,2]; return .020*np.exp(-(x/.03)**1.1)+.007*np.maximum(0,np.sin((z*1.0+x*.9)*70))**2
    h=s.cast((0,-.6,1.345),(0,1,0)); disc(s,h[0]+[0,.006,0],(0,-1,.1),.034,'steel','Spine2',None,.3); s.addm(ball(h[0]+[0,-.010,0],.019,12,(1,.7,1.25)),'glow','Spine2',hard=80)
    # gorget of upright scales
    for r_,(z,rr,n,L) in enumerate(((1.500,.118,13,.085),(1.485,.142,13,.075))):
        for i in range(n): g=2*np.pi*(i+.5*r_)/n; D=V3(math.sin(g),-math.cos(g),0); m=place(featherm(L,.062,rows=5,cols=3,camber=.25,tip=.5,curve=-.25),D*rr*[1.12,.92,1]+V3(0,.012,z-.018*(.5+.5*math.cos(g))),V3(0,0,1)+D*(.30+.35*r_),D); s.addm((m[0],m[1],None),'steel',{'Spine2':.7,'Neck':.3},uv='cube',hard=30,tint=edged(m))
    # spine spikes
    for i in range(0):
        z=1.46-.068*i; h=s.cast((0,.6,z),(0,-1,0)); p=h[0]; L=.105-.009*abs(i-1.5); spike(s,bez(p-[0,.02,0],p+[0,L*.6,.0],p+[0,L,-L*.55],n=6),.017,'horn','Spine2' if z>1.28 else 'Spine1' if z>1.14 else 'Spine')
    # limbs
    for sd,S_ in ((1,'L'),(-1,'R')):
        U,FA,TH,CA=[S_+x for x in ('_UpperArm','_Forearm','_Thigh','_Calf')]; A=J['L_UpperArm']*[sd,1,1]; E=J['L_Forearm']*[sd,1,1]; d=unit(E-A); up=unit(V3(0,0,1)-d*d[2]); fr=np.cross(d,up)*sd; fr=fr if fr[1]<0 else -fr
        X,C=limbfield(s,'arm',sd,.30,.93,14,28); lames(s,X,C,[.05,.36,.66,.95],'steel',U,off=(.005,.015),jag=.45,k=5,keel=.004)
        X,C=limbfield(s,'arm',sd,1.06,1.93,18,28); lames(s,X,C,[.02,.24,.45,.65,.84],'steel',FA,off=(.006,.018),jag=.45,k=5,keel=.005)
        X,C=limbfield(s,'leg',sd,.16,.92,18,30); lames(s,X,C,[.06,.30,.54,.78],'steel',TH,off=(.006,.020),jag=.42,k=5,trim='ember',keel=.005,arc=(-150,150))
        X,C=limbfield(s,'leg',sd,1.02,1.90,18,30); lames(s,X,C,[.06,.27,.47,.66,.84,.98],'steel',CA,off=(.006,.019),jag=.42,k=5,keel=.005)
        # elbow, forearm blades, knee, toes
        out=unit(-(d+unit(J['L_Hand']*[sd,1,1]-E))*0+V3(sd*.25,.95,.15)); spike(s,bez(E+out*.03,E+out*.10,E+out*.13+V3(0,.0,.10),n=6),.026,'horn',{U:.4,FA:.6})
        W0=J['L_Hand']*[sd,1,1]; fd=unit(W0-E); sdv=unit(np.cross(fd,V3(0,-1,0))*sd); sdv=sdv if sdv[2]>0 else -sdv
        for i in range(3): c=E+(W0-E)*(.28+.22*i)+sdv*.040; spike(s,bez(c,c+sdv*.045+fd*(-.005),c+sdv*(.085-.012*i)-fd*.075,n=6),.0150,'horn',FA,sx=.55)
        K=J['L_Calf']*[sd,1,1]; h=s.cast(K+[0,-.5,.01],(0,1,0)); kw={CA:.55,TH:.45}; 
        for i,(g,L) in enumerate(((-38,.10),(0,.13),(38,.10))): D=V3(math.sin(math.radians(g)),-math.cos(math.radians(g)),0); c=K+D*(abs(h[0][1]-K[1])-.004)+V3(0,0,.0); m=place(featherm(L+.02,.075,rows=6,cols=3,camber=.3,tip=.5,curve=-.15),c-V3(0,0,.055),V3(0,0,1)+D*.10,D); s.addm((m[0],m[1],None),'steel',kw,uv='cube',hard=30,tint=edged(m))
        spike(s,bez(h[0]+[0,.012,0],h[0]+[0,-.045,.0],h[0]+[0,-.060,.060],n=6),.019,'horn',kw)
        for i in range(3): x=(i-1)*.026; p=V3(J['L_Toe0'][0]*sd+sd*(x+.004),J['L_Toe0'][1]-.052+abs(i-1)*.012,.036); spike(s,bez(p+[0,.02,0],p+[0,-.03,.014],p+[0,-.062,-.028],n=5),.0125,'horn',S_+'_Toe0')
        # shoulders: three layered jagged plates and a crown of horns
        w=shoulderw(s,S_,.5)
        for r_ in range(3):
            n=19; P=[]; 
            for q in np.linspace(0,1,6):
                row=[]
                for g in np.radians(np.linspace(-108,108,n)): tri=(1-abs(2*((g*7/(2*np.pi)+.5)%1)-1)); t=(-.075+.055*r_)+(.115+.045*tri*q)*q; rad=.050+.058*math.sin(min(1,(q*.6+.28*r_)*1.35)*np.pi/2)+.014*q+.010*tri*q; row.append(A+d*t+up*(.018)+(up*math.cos(g)+fr*math.sin(g))*rad*(1+.10*(2-r_)*(q>.5)*0))
                P.append(row)
            s.addm(slab(P,.005,(A-up*.05+d*.02,)),'steel',s.one({U:.40+.2*r_,S_+'_Clavicle':.6-.2*r_}),uv='cube',hard=32,tint=np.tile(.40+.6*np.repeat(np.linspace(0,1,6),n)**1.5,2))
        for i,(g,t,L,r) in enumerate(((-6,.005,.26,.028),(34,.02,.19,.022),(-46,.02,.17,.021),(8,.075,.16,.019))):
            g=math.radians(g); q=up*math.cos(g)+fr*math.sin(g); c=A+d*t+up*.018+q*.085; spike(s,bez(c,c+q*L*.5+d*L*.35,c+q*L*.75+V3(sd*.02,.02,L*.55),n=9),r,'horn',w,rings=9,n=9)
    # hips: two rows of pointed keeled plates, torn cloth between the legs
    ot=s.outer(True)
    for r_,(z0,L,Wd,n) in enumerate(((1.0,.36,.125,9),(1.015,.21,.115,10))):
        for i in range(n):
            g=math.radians(24+(360-48)*(i+.5)/n); D=V3(math.sin(g),-math.cos(g),0); r=s.far(V3(0,0,z0),D,.36,tree=ot) or .16; hip=max(s.far(V3(0,0,z),D,.36,tree=ot) or 0 for z in (.94,.88,.82,.76)); o=V3(0,0,z0)+D*(r+.004); m=place(featherm(L,Wd,rows=7,cols=5,camber=.20,tip=.45,base=.8,curve=.02),o+D*.010*r_+D*.004*(i%2),unit(D*(max(hip-r,0)+.045)+V3(0,0,-L)),D,1.); V2,F2,_=m; s.addm((np.r_[V2,V2-D*.004],np.r_[F2,F2[:,::-1]+len(V2)],None),'steel',np.tile(thighw(s,(o+V3(0,0,-L*.55))[None],.8,.98,.62),(2*len(V2),1)),uv='cube',hard=30,tint=np.tile(edged(m),2))
    f_=lambda z,e:(lambda a,r,c:np.c_[np.sin(a)*(r+e)+c[0],-np.cos(a)*(r+e)+c[1],np.full(48,z)])(*s.ring(1.02,48)); s.strapband([f_(1.045,.004),f_(1.02,.010),f_(.995,.004)],'steel',uv='cube',W=s.one({'Pelvis':.6,'Spine':.4})); h=s.cast((0,-.6,1.02),(0,1,0)); disc(s,h[0]+[0,.004,0],(0,-1,0),.050,'steel','Pelvis',None,.5); s.addm(ball(h[0]+[0,-.018,0],.020,10,(1.3,.7,.9)),'glow','Pelvis',hard=80)
    ot=s.outer(True)
    for nm_,g0,g1,z1,out,ch,seed in (('tabard',-24,24,.38,(0,-1,0),2,3),('flapback',150,210,.30,(0,1,0),2,4)):
        P=[]; n=22
        for i in range(14):
            t=i/13; z=1.0+(z1-1.0)*t; row=[]
            for k,q in enumerate(np.radians(np.linspace(g0,g1,n))): D=V3(math.sin(q),-math.cos(q),0); r=max((s.far(V3(0,0,zz),D,.36,tree=s.ptree if 0 else ot) or .13) for zz in (1.0,.96)) ; row.append(D*(r-.004+.030*t+.010*math.sin(k*1.1+seed)*sm(.1,.8,t))+V3(0,0,z))
            P.append(row)
        P=s.tatter(np.array(P),.38,np.random.RandomState(seed),5); s.hang(nm_,P,'cape','Pelvis',ch,4,out=out,wfade=.12,mix=.35,th=0)
    # --- torn cape
    P=s.capegrid(1.475,.16,.17,.40,.070,.05,7,n=60,rows=30,seed=4); P=s.tatter(P,.42,np.random.RandomState(9),7); s.hang('cape',P,'cape','Spine2',4,5,out=(0,1,0),wfade=.10,th=0)
    # --- helmet
    m=iso(dragonhelm,(-.17,-.29,1.53),(.17,.20,1.87),.0030,9000,name='dragon'); y=m[0][:,1]; ed=np.clip(.62+.38*sm(1.70,1.80,m[0][:,2])+.3*sm(-.18,-.25,y),0,1); s.addm(m,'steel','Head',uv='cube',hard=36,tint=ed)
    for sd in (1,-1):
        c=V3(sd*.060,-.120,1.707); s.addm(ball(c,.022,12,(1.15,1.25,.55)),'glow','Head',hard=80)
        spike(s,bez((sd*.070,-.030,1.775),(sd*.135,.04,1.830),(sd*.175,.17,1.840),(sd*.150,.265,1.965),n=15),.031,'horn','Head',rings=15,n=10)
        spike(s,bez((sd*.092,.00,1.735),(sd*.150,.05,1.735),(sd*.175,.16,1.760),n=9),.020,'horn','Head',rings=8)
        spike(s,bez((sd*.095,-.01,1.655),(sd*.150,.03,1.640),(sd*.165,.12,1.680),n=8),.017,'horn','Head',rings=6)
        spike(s,bez((sd*.080,-.02,1.590),(sd*.120,.02,1.565),(sd*.130,.09,1.575),n=7),.014,'horn','Head')
    for i in range(6): g=math.radians(-28+28*i); p=V3(0,-.015+math.sin(g)*.130,1.705+math.cos(g)*.130); q=V3(0,math.sin(g),math.cos(g)); b=V3(0,math.cos(g),-math.sin(g)); L=.060-.005*abs(i-2); spike(s,bez(p,p+q*L*.6+b*L*.3,p+q*L*.8+b*L*1.1,n=5),.0125,'horn','Head',sx=1.,sy=1.)
    # glow inside the throat of the helmet
    s.addm(ball((0,-.10,1.622),.045,12,(1.1,1.5,.5)),'glow','Head',hard=80); s.finish()
# ============================================================================ BREAKER
def breaker():
    def prep(fg):
        graft_head(fg,'male_adult_05',1.03,(0,.004,.006),zcut=1.50); fg.F.pop('opacity',None); muscle(fg,1.30,1.22,1.12,forearm=1.22,chest=1.05); rekd(fg)
    s=WT('breaker','sports_male_01',prep); J=s.J; ht=headtree(s); s.keepmask=s.f.grp(['Hand','Finger','Forearm','UpperArm','Spine','Clavicle','Neck'])>.2; s.keepmask|=s.f.P[:,2]>1.0
    sp=s.one({'Pelvis':.6,'Spine':.4})
    s.tights('cloth2',.30,1.0,.010,tris=1400); s.relief(lambda V:(V[:,2]<.34),.012,None,smooth=6,mat='leather',tris_=1200,clear=False)
    for sd in (1,-1): Q=s.VP[(s.VP[:,2]<.05)&(s.VP[:,0]*sd>0)][:,:2]; c=Q.mean(0); a=np.arange(24)/24*2*np.pi; D=np.c_[np.cos(a),np.sin(a)]; r=((Q-c)@D.T).max(0); r=np.array([min(r[k]/max(D[k]@D[i],.3) for k in range(24) if D[k]@D[i]>.3) for i in range(24)])+.013; pts=c+D*r[:,None]; V,F,_=gridm(np.array([np.c_[c+(pts-c)*k,np.full(24,z)] for z,k in ((-.002,.5),(-.002,1),(.022,1.),(.024,.7))]),True); s.addm((V,F,None),'leather',None,uv='cube')
    # kidney belt of leather with iron plates
    s.relief(lambda V:(V[:,2]>.985)&(V[:,2]<1.17+.03*np.abs(V[:,0])*0+.05*(V[:,1]>0))&(s.armw(s.WP)<.3),.012,None,smooth=14,mat='leather',tris_=1000,rim=('iron',.006))
    f_=lambda z,e:(lambda a,r,c:np.c_[np.sin(a)*(r+e)+c[0],-np.cos(a)*(r+e)+c[1],np.full(56,z)])(*s.ring(1.03,56)); s.strapband([f_(1.075,.004),f_(1.03,.012),f_(.985,.004)],'iron',uv='cube',W=sp); [s.addm(tubering(f_(z,.007)[::2],.008,5),'iron',sp,uv='cube') for z in (1.078,.982)]
    a,r,c=s.ring(1.03,24); [s.addm(ball(V3(math.sin(x)*(q+.010),-math.cos(x)*(q+.010)+c[1],1.03),.013,5),'brass',sp,hard=80) for x,q in zip(a,r) if abs(math.sin(x))>.42 or math.cos(x)<0]
    # great buckle: beast skull on an iron plate
    h=s.cast((0,-.6,1.03),(0,1,0)); disc(s,h[0]+[0,.006,0],(0,-1,0),.092,'iron',sp,None,.12,seg=20); [spike(s,[h[0]+[math.sin(g)*.078,-.004,math.cos(g)*.078],h[0]+[math.sin(g)*.118,-.012,math.cos(g)*.118]],.013,'iron',sp,n=5) for g in np.arange(8)*math.pi/4+math.pi/8]
    SK=iso(skull,(-.09,-.16,-.11),(.09,.11,.09),.003,2100,name='skull'); SK2=iso(skull,(-.09,-.16,-.11),(.09,.11,.09),.005,1000,name='skull'); q=put(s,SK2,h[0]+[0,-.022,.012],(0,-.75,-.66),(0,-.6,.75),.62,'bone',sp,hard=50)
    kt=s.outer(True) # before the kilt, for the knees
    s.skirt('hide',1.0,.52,.06,((30,150),(-150,-30)),fold=.010,off=.006,rows=12); strips(s,28,152,6,1.0,.42,.085,'leather',1.,'iron',flare=.035,th=.006); strips(s,-152,-28,6,1.0,.42,.085,'leather',1.,'iron',flare=.035,th=.006)
    ot=s.outer(True)
    for nm_,g0,g1,z1,out,ch,seed in (('tabard',-23,23,.36,(0,-1,0),2,3),('flapback',152,208,.34,(0,1,0),1,4)):
        P=[]; n=22
        for i in range(13):
            t=i/12; z=1.0+(z1-1.0)*t; P.append([V3(math.sin(g),-math.cos(g),0)*((s.far(V3(0,0,.99),V3(math.sin(g),-math.cos(g),0),.36,tree=ot) or .14)+.004+.045*t+.010*math.sin(k*1.1+seed)*sm(.1,.8,t))+V3(0,0,z) for k,g in enumerate(np.radians(np.linspace(g0,g1,n)))])
        P=s.tatter(np.array(P),.22,np.random.RandomState(seed),4); s.hang(nm_,P,'cloth','Pelvis',ch,4,out=out,wfade=.12,mix=.4,th=0)
    # chest harness and chains
    ch_=s.f.grp(['Spine','Clavicle','Pelvis'])>.35
    for sd in (1,-1): strapline(s,[(sd*.125,.0,1.515),(sd*.115,-.12,1.45),(sd*.055,-.2,1.33),(-sd*.02,-.2,1.255),(-sd*.10,-.18,1.18),(-sd*.17,-.05,1.12),(-sd*.13,.12,1.16),(0,.2,1.29),(sd*.09,.16,1.43)],.050,'leather',.004,.005,closed=True,studs='iron',only=ch_)
    h=s.cast((0,-.6,1.275),(0,1,0)); disc(s,h[0]+[0,.004,0],(0,-1,.05),.062,'iron','Spine2',None,.35,seg=18); s.addm(tubering(h[0]+[0,-.012,0]+np.c_[np.sin(a)*.036,0*a,np.cos(a)*.036],.007,5),'brass','Spine2',uv='cube')
    for k_,(dz,x0) in enumerate(((.135,.150),(.200,.165))): pts=[s.cast((x,-.6,1.455-dz*(1-(x/x0)**2)),(0,1,0),tree=s.outer(True))[0]+[0,-.012,0] for x in np.linspace(-x0,x0,18)]; chainlink(s,pts,.017,'iron',lambda V:weights(s.f,V,np.zeros((0,2),int),0,only=ch_),gap=1.55,n=3,seg=6)
    for sd in (1,-1): # chain swag on the hips
        P=[]; 
        for t in np.linspace(0,1,14): g=math.radians(28+100*t); D=V3(sd*math.sin(g),-math.cos(g),0); z=1.0-.16*math.sin(math.pi*t); P.append(V3(0,0,z)+D*((s.far(V3(0,0,z),D,.4,tree=s.outer(True)) or .2)+.010))
        chainlink(s,P,.017,'iron',lambda V:thighw(s,V,.6,.98,.6),gap=1.55,n=3,seg=6)
    # arms: straps, bracers with iron bands and spikes
    for sd,S_ in ((1,'L'),(-1,'R')):
        U,FA=S_+'_UpperArm',S_+'_Forearm'; guard(s,'arm',sd,1.22,1.93,'leather',.006,9,None,n=16)
        for t in (1.27,1.52,1.80): guard(s,'arm',sd,t,t+.10,'iron',.004,4,lambda q,a:.004*np.sin(np.pi*q),n=16)
        X,O,a,_=limbrings(s,'arm',sd,[1.32,1.57],22,.003,.2); [spike(s,[X[r_][k],X[r_][k]+unit(X[r_][k]-O[r_][0])*.042],.012,'iron',FA,n=6) for r_ in (0,1) for k in (6,11,16,1)]
        guard(s,'arm',sd,.50,.60,'leather',.003,4,n=16); guard(s,'arm',sd,.72,.78,'cloth',.003,3,n=16); X,O,a,_=limbrings(s,'arm',sd,[.55],22,.004,.2); [s.addm(ball(X[0][k],.007,6),'iron',U,hard=80) for k in range(0,22,3)]
        if sd<0: # chain wound round the right arm
            X,C=limbfield(s,'arm',sd,.10,.46,10,24); q=np.linspace(0,1,40); P=[]; 
            for t in q: m_=t*8.99; i=int(m_); g=(t*3.2*24)%24; k=int(g); p=(X[i][k]*(1-g+k)+X[i][(k+1)%24]*(g-k))*(1-m_+i)+(X[i+1][k]*(1-g+k)+X[i+1][(k+1)%24]*(g-k))*(m_-i); cc=C[i]; P.append(p+unit(p-cc)*.010)
            chainlink(s,P,.016,'iron',U,gap=1.6,n=3,seg=6)
        # fur boots bound with straps, iron knee
        X,C=limbfield(s,'leg',sd,1.02,1.86,14,28); X=C[:,None]+(X-C[:,None])*1.10; Nn=nm(X-C[:,None]); w=np.tile(s.one(S_+'_Calf'),(14,29,1)); X2=np.concatenate([X,X[:,:1]],1); V,F,m_=gridm(X2); F=facing(V,F,np.concatenate([Nn,Nn[:,:1]],1).reshape(-1,3)[F].mean(1)); s.addm((V,F,metres(X2)),'hide',S_+'_Calf',tint=1.); pelt(s,X2,np.concatenate([Nn,Nn[:,:1]],1),330,.10,.032,'fur',w,lift=.24,rs=np.random.RandomState(4+sd))
        for t in (1.22,1.45,1.68): guard(s,'leg',sd,t,t+.045,'leather',.016,3,n=20)
        Q=s.f.P*1.; m0=(Q[:,2]<.075)&(Q[:,0]*sd>0)&(Q[:,1]<-.075); tp=Q[m0]; cx=tp[:,0].mean(); y0=tp[:,1].min(); wd=(tp[:,0].max()-tp[:,0].min())/2+.014; G=[[V3(cx+math.sin(g)*wd*sm(-.25,.45,t)**.5*(1 if t else .55),y0-.012-.004*(t>0)+.085*t,.004+(t>0)*(.050+.018*t)*max(0,math.cos(g))**.7) for g in np.radians(np.linspace(-90,90,13))] for t in np.linspace(0,1,6)]; s.addm(slab(G,.004,(V3(cx,y0+.05,.0),)),'iron',S_+'_Toe0',uv='cube',hard=40)
        K=J['L_Calf']*[sd,1,1]; h=s.cast(K+[0,-.5,.0],(0,1,0),tree=kt); disc(s,h[0]+[0,.010,0],(0,-1,.15),.066,'iron',{S_+'_Calf':.55,S_+'_Thigh':.45},None,.45,seg=16); spike(s,[h[0]+[0,-.020,.0],h[0]+[0,-.062,.012]],.018,'iron',{S_+'_Calf':.55,S_+'_Thigh':.45},n=7)
    # --- mantle: a bear pelt over shoulders and back
    tr=s.ptree; P,D=mantlefield(s,56,-6,11,46,c=(0,.030,1.375),off=.028); Wm=weights(s.f,P.reshape(-1,3),np.zeros((0,2),int),0,only=s.f.grp(['Spine','Clavicle','Neck','UpperArm'])>.3); Wm=np.stack([lap_rows(Wm.reshape(11,46,-1)[i][:,None])[:,:] if 0 else Wm.reshape(11,46,-1)[i] for i in range(11)])
    for _ in range(4): Wm=(np.roll(Wm,1,1)+2*Wm+np.roll(Wm,-1,1))/4
    # open at the front: keep the chest free
    G=np.degrees(np.arange(46)/46*2*np.pi); G=np.minimum(G,360-G); K=np.clip((G-26)/34,0,1); 
    Q=np.zeros_like(P); Wq=np.zeros_like(Wm)
    for i in range(11): m_=i*(.40+.60*K); j=np.minimum(m_.astype(int),9); f=(m_-j)[:,None]; k=np.arange(46); Q[i]=P[j,k]*(1-f)+P[j+1,k]*f; Wq[i]=Wm[j,k]*(1-f)+Wm[j+1,k]*f
    Q=np.concatenate([Q,Q[:,:1]],1); Wq=np.concatenate([Wq,Wq[:,:1]],1); dd=nm(Q-V3(0,.03,1.36)); V,F,_=gridm(Q); F=facing(V,F,dd.reshape(-1,3)[F].mean(1)); s.addm((V,F,metres(Q)),'hide',Wq.reshape(-1,Wq.shape[-1]),tint=1.,hard=80); pelt(s,Q,dd,1500,.150,.039,'fur',Wq,flow='down',lift=.42,rs=np.random.RandomState(6),edge=.22)
    # pelt cape down the back
    P=s.capegrid(1.40,.42,.20,.30,.040,.03,5,n=26,rows=20,seed=6); P=s.tatter(P,.16,np.random.RandomState(2),4); cs,Wc,Nc=s.hang('cape',P,'hide','Spine2',3,4,out=(0,1,0),wfade=.12,th=0,tint=np.full(26*20,1.)); pelt(s,P,Nc,680,.155,.042,'fur',Wc,lift=.25,rs=np.random.RandomState(9),edge=.25)
    # horned skull on the left shoulder, iron cap with spikes on the right
    A=J['L_UpperArm']; w=shoulderw(s,'L',.4); at=put(s,SK,A+V3(.078,-.012,.092),(.80,-.55,-.30),(.30,.0,1),1.22,'bone',w,hard=48)
    for sd in (1,-1): spike(s,[at(p) for p in bez((sd*.046,.030,.030),(sd*.100,.050,.055),(sd*.150,.040,.095),(sd*.150,.0,.175),n=12)],.029,'horn',w,rings=12,n=9)
    A=A*[-1,1,1]; w=shoulderw(s,'R',.45); d=unit(J['R_Forearm']-A); up=unit(V3(0,0,1)-d*d[2]); fr=unit(np.cross(d,up)); fr=fr if fr[1]<0 else -fr
    for r_ in range(3):
        P=[[A+d*(-.055+.060*r_+.105*t)+up*.034+(up*math.cos(g)+fr*math.sin(g))*(.060+.068*math.sin(min(1,(t*.7+.25*r_)*1.3)*np.pi/2)+.006*t) for g in np.radians(np.linspace(-96,96,17))] for t in np.linspace(0,1,5)]; ww=s.one({'R_UpperArm':.35+.2*r_,'R_Clavicle':.65-.2*r_}); s.addm(slab(P,.006,(A-up*.05,)),'iron',ww,uv='cube',tint=.9); s.addm(tube(np.array(P[-1]),.006,5),'iron',ww,uv='cube')
    for g,t,L in ((-30,.01,.10),(8,.0,.13),(44,.01,.10),(-10,.08,.09),(28,.08,.09)): g=math.radians(g); q=up*math.cos(g)+fr*math.sin(g); c=A+d*t+up*.034+q*.112; spike(s,[c,c+q*L*.5+d*.004,c+q*L+d*.020],.021,'iron',w,n=7)
    # --- head: mohawk into a long braid, braided beard, war paint and scars
    rs=np.random.RandomState(3); K=[];N=[]; hc=V3(0,-.012,1.71)
    for i in range(230):
        g=math.radians(-52+165*rs.rand()); x=(rs.rand()*2-1)*.021; dr=V3(0,math.sin(g),math.cos(g)); q=ht.ray_cast(Vector(hc+[x,0,0]+dr*.3),Vector(-dr),.3); b=np.array(q[0]); tn=V3(0,math.cos(g),-math.sin(g)); L=(.085+.030*math.sin((math.degrees(g)+52)/165*math.pi))*(.85+.3*rs.rand()); K.append([b+dr*(L*t*(1-.35*t))+tn*L*(.25*t+.75*t*t)+V3(x*.6*t+rs.randn()*.006*t,0,0) for t in np.linspace(0,1,5)]); N.append([V3(1 if x>0 else -1,0,.35)]*5)
    s.cards(np.array(K),.030,np.array(N),'hair','Head',cols=2,col=np.where(rs.rand(230)<.6,1,3),tint=(np.linspace(.55,1,5)[None]*(.8+.3*rs.rand(230))[:,None]).clip(0,1),jitter=.7,taper=.1,rs=rs)
    X=bez((0,.085,1.735),(0,.165,1.70),(0,.180,1.58),(0,.200,1.45),(0,.235,1.33),(0,.215,1.18),n=50); tc=s.chain('hair',[X[int(q)] for q in np.linspace(4,49,6)],'Head'); bw=lambda V:s.along(tc,(1.70-V[:,2])/(1.70-1.18),'Head',.06); s.side=[1.,0,0]; s.braid(X,.021,'hair',bw,turns=9,tip=.55,per=5,n=5)
    for i in (3,26,47): s.addm(lathe([(.021,-.012),(.026,-.009),(.026,.009),(.021,.012)],12,X[i],X[min(49,i+1)]-X[i-1]),'iron',bw(X[i:i+1])[0],hard=35)
    beard(s,ht,'hair',420,(.070,.125),point=(0,-.165,1.42),w=.017,pull=.5)
    for nm_,x0,L,r_ in (('braidC',0,.235,.019),('braidL',.040,.165,.0125),('braidR',-.040,.165,.0125)):
        p0=V3(x0,-.128,1.570); X=bez(p0,p0+[x0*.2,-.065,-.03],p0+[x0*.1,-.112,-L*.55],p0+[-x0*.1,-.118,-L],n=26); tc=s.chain(nm_,[X[int(q)] for q in np.linspace(3,25,4)],'Head'); z0,z1=X[3,2],X[25,2]; bw=lambda V,tc=tc,z0=z0,z1=z1:s.along(tc,(z0-V[:,2])/(z0-z1),'Head',.1); s.braid(X,r_,'hair',bw,turns=5.5 if x0==0 else 5,tip=.7,per=5,n=4)
        for i in ((12,24) if x0==0 else (22,)): s.addm(lathe([(r_*.95,-.010),(r_*1.22,-.008),(r_*1.22,.008),(r_*.95,.010)],10,X[i],X[min(25,i+1)]-X[i-1]),'iron' if i<20 else 'brass',bw(X[i:i+1])[0],hard=35)
        tl=np.array([[X[25]+V3(math.cos(g)*.006*(1+t),math.sin(g)*.006*(1+t),-.045*t) for t in np.linspace(0,1,3)] for g in np.arange(5)*1.256]); s.cards(tl,r_*1.3,np.array([[V3(math.cos(g),math.sin(g),0)]*3 for g in np.arange(5)*1.256]),'hair',lambda P,bw=bw:bw(P.reshape(-1,3)),cols=2,col=1,tint=.9)
    sc=[((.052,-.10,1.735),(.030,-.13,1.630),.0021,.75),((-.030,-.13,1.725),(-.062,-.09,1.640),.0015,.5)]
    def face(P,N,c):
        x,y,z=P.T; l=c.mean(1,keepdims=True); hr=(sm(-.004,.006,z-np.interp(y,[-.12,-.085,-.03,.015,.035,.09],[1.762,1.752,1.728,1.690,1.600,1.560])))[:,None]; skin=np.array([.70,.50,.40]); c=c*np.array([.93,.80,.72]); n_=.03*np.sin(x*900)*np.sin(y*870)*np.sin(z*910); c=c*(1-hr)+hr*(skin*.80+n_[:,None]-.05); wp=np.zeros(len(P)); bz=(sm(-.004,.008,np.where(np.abs(x)>.030,1.606+.9*np.maximum(0,np.abs(x)-.030),1.632)-z)*sm(-.01,-.03,y)*(1-np.exp(-((x/.024)**2+((z-1.612)/.0065)**2)**2)))[:,None]*.75; c=c*(1-bz)+bz*(np.array([.34,.17,.09])+n_[:,None]*1.5); mw=(sm(.012,.006,np.abs(z-1.628))*sm(.034,.024,np.abs(x))*(y<-.05))[:,None]*.6; c=c*(1-mw)+mw*np.array([.36,.19,.10])
        wp=np.maximum(wp,sm(.0155,.0125,np.abs(z-1.688-.006*np.sin(x*60)))*(y<-.055)*sm(.092,.080,np.abs(x))); 
        for xx in (.036,): wp=np.maximum(wp,sm(.0062,.0045,np.abs(np.abs(x)-xx-.006*np.sin(z*70)))*(z<1.69)*(z>1.625)*(y<-.06))
        wp=np.maximum(wp,sm(.0065,.0045,np.abs(x))*(z>1.70)*(y<-.03)); wp=np.clip(wp*(.86+.3*np.sin(x*330+z*170)*np.sin(z*410)),0,1)[:,None]*.9; c=c*(1-wp)+wp*np.array([.085,.075,.075]); return scars(P,c,sc)
    s.paint('head',face,1536,88)
    bs=[((.10,-.15,1.42),(-.01,-.15,1.33),.0030,.8),((-.05,-.15,1.44),(-.13,-.12,1.36),.0024,.7),((.30,-.03,1.36),(.36,.0,1.27),.0026,.8),((-.32,-.04,1.33),(-.29,-.05,1.29),.0026,.8)]
    def body(P,N,c):
        x,y,z=P.T; c=c*np.array([.93,.80,.72])*(1-.22*np.clip(-N[:,2:],0,1)); ax=np.abs(x); t,_=s.arm_t(P); wp=np.zeros(len(P)); arm=ax>.235
        for t0,w in ((.62,.030),(.70,.018),(.40,.022)): wp=np.maximum(wp,sm(w,w*.75,np.abs(t-t0-.03*np.sin(np.arctan2(y,z-1.3)*5)))*arm*(t<1.1))
        wp=np.maximum(wp,sm(.012,.009,np.abs(z-1.40-.55*np.abs(ax-.09)))*(y<0)*(ax>.03)*(ax<.17)); wp=np.clip(wp*(.85+.3*np.sin(x*260)*np.sin(z*310)),0,1)[:,None]*.85; c=c*(1-wp)+wp*np.array([.10,.09,.09]); return scars(P,c,bs)
    s.paint('body',body,2048,85); s.shrink('body',1024,82,('normalTexture',)); s.finish()
# ============================================================================ EXECUTIONER
def hoodsdf(P):
    x,y,z=P.T; ax=np.abs(x); A=np.c_[ax,y,z]; d=ell(P,(0,-.034,1.705),(.128,.186,.150)); d=sU(d,cap_(P,(0,.03,1.79),(0,.215,1.915),.085,.009),.05); d=sU(d,cap_(P,(0,-.06,1.80),(0,-.205,1.842),.055,.012),.035); t=np.clip((1.66-z)/.20,0,1); rx=.116+.030*t**1.4; ry=.142+.004*t; low=np.maximum((np.sqrt((x/rx)**2+((y+.002)/ry)**2)-1)*np.minimum(rx,ry)*.9,np.maximum(z-1.70,1.455-z)); d=sU(d,low,.03)
    an=np.arctan2(x,y); d=d+.0045*np.sin(an*9+z*14)*sm(1.66,1.52,z)+.0030*np.sin((z*1.0-y*.7)*85+ax*20)*sm(-.02,.05,y)*sm(1.62,1.70,z)
    op=np.sqrt((x/np.interp(z,[1.50,1.56,1.64,1.72,1.79,1.835],[.034,.060,.078,.080,.056,.008]))**2+0*z)-1; op=np.maximum(op*.05,np.maximum(z-1.832,1.505-z)); op=np.maximum(op,y+.045); inn=d+.010; roll=np.maximum(np.abs(op)-.007,np.abs(d+.002)-.0085); s_=np.maximum(d,-inn); s_=sS(s_,op,.004); s_=sU(s_,np.where(y<-.03,roll,1),.006); return np.maximum(s_,1.46-z)
def masksdf(P):
    x,y,z=P.T; ax=np.abs(x); t=np.clip((1.66-z)/.13,0,1); rx=.094-.030*t**1.7; ry=.152+.006*np.sin(np.clip((1.72-z)/.12,0,1)*np.pi)-.004*t; o=(np.sqrt((x/rx)**2+((y+.012)/ry)**2)-1)*np.minimum(rx,ry); o=np.maximum(o,(np.sqrt((x/.100)**2+((z-1.69)/.145)**2)-1)*.09); d=o; A=np.c_[ax,y,z]
    d=sU(d,path_(A,[(0,-.168,1.712),(0,-.186,1.650),(0,-.178,1.640)],[.008,.014,.012],.006),.010); d=sU(d,path_(A,[(.004,-.166,1.712),(.040,-.156,1.722),(.078,-.110,1.742)],[.010,.0105,.008],.006),.007)
    d=np.where(np.abs(z-1.745)<.012,np.minimum(d,o-.004),d); d=np.where((ax<.0095)&(z>1.70),np.minimum(d,o-.0045),d); d=np.where((np.abs(ax-.062+.25*(1.64-z))<.0075)&(z<1.655),np.minimum(d,o-.004),d)
    sh=np.maximum(d,-(o+.007)); eye=np.maximum(np.maximum(np.abs(z-1.694-.24*(ax-.032))-.0052,ax-.055),.012-ax); sh=sS(sh,eye,.0015)
    for i in range(4):
        for k in range(3): sh=np.maximum(sh,-np.maximum(np.hypot(ax-(.0+.0125*i),z-(1.592+.0125*k))-.0036,y+.10))
    return np.maximum(np.maximum(sh,y+.040),1.545-z)
def executioner():
    s=WT('executioner','male_adult_20'); J=s.J; s.keepmask[:]=False; s.headkeep=np.zeros(len(s.f.P),bool); sp=s.one({'Pelvis':.6,'Spine':.4})
    s.gloves(); s.tights('cloth2',.30,1.0,.006,tris=1800); s.relief(lambda V:(V[:,2]<.45),.010,lambda V,N:.004*np.sin(V[:,2]*60)*(V[:,2]>.10),smooth=6,mat='leather',tris_=2400,clear=False)
    s.kimono(mat='cloth',under=None,band=None,sleeve=1.55,wide=.014,drop=.012,vneck=1.47,neck=.085,tris=4200); s.top=s.relief(lambda V:(V[:,2]>.96)&(s.armw(s.WP)<.33)&(V[:,2]<1.50)&~((V[:,2]>1.42)&(np.hypot(V[:,0],V[:,1]-.01)<.10)),.018,lambda V,N:.004*np.maximum(0,np.sin(V[:,2]*46))**8,smooth=18,mat='leather',tris_=3000)
    for sd in (1,-1): # iron forearms, spikes, knees and shin plates
        S_='L' if sd>0 else 'R'; FA=S_+'_Forearm'; guard(s,'arm',sd,1.16,1.92,'iron',.007,9,lambda t,a:.010*(1-t)**3+.004*np.maximum(0,np.sin(t*18))**4,n=22); [guard(s,'arm',sd,t,t+.05,'leather',.004,3,n=20) for t in (1.36,1.66)]
        X,O,a,_=limbrings(s,'arm',sd,[1.27,1.50,1.76],20,.003,.2)
        for r_ in range(3):
            for k in (2,6,10,14,18): c=X[r_][k]; spike(s,[c,c+unit(c-O[r_][0])*(.046-.006*r_)],.0105,'iron',FA,n=5)
        guard(s,'leg',sd,1.08,1.80,'iron',.007,8,lambda t,a:.010*np.exp(-(np.abs((a+np.pi)%(2*np.pi)-np.pi)/.2)**1.3)+.008*(1-t)**3,n=22); [guard(s,'leg',sd,t,t+.045,'leather',.004,3,n=20) for t in (1.25,1.60)]
        K=J['L_Calf']*[sd,1,1]; h=s.cast(K+[0,-.5,.0],(0,1,0)); disc(s,h[0]+[0,.008,0],(0,-1,.1),.056,'iron',{S_+'_Calf':.55,S_+'_Thigh':.45},None,.5); spike(s,[h[0]+[0,-.022,0],h[0]+[0,-.062,.008]],.014,'iron',{S_+'_Calf':.55,S_+'_Thigh':.45},n=6)
    # belts, buckle, apron
    f_=lambda z,e:(lambda a,r,c:np.c_[np.sin(a)*(r+e)+c[0],-np.cos(a)*(r+e)+c[1],np.full(56,z)])(*s.ring(1.02,56)); s.strapband([f_(1.052,.002),f_(1.02,.008),f_(.988,.002)],'leather2',W=sp); [s.addm(tubering(f_(z,.004)[::2],.0045,5),'iron',sp,uv='cube') for z in (1.054,.986)]
    # long ragged coat: open front, three hanging parts on springs
    ot=s.outer(True)
    def coat(name,g0,g1,z1,n,ch,seed,rag,mat='coat',off=.012,flare=.13,z0=1.03,fold=.020,out=(0,1,0),mix=.25,rows=20,lin=None):
        P=[]; prev=None
        for i in range(rows):
            t=i/(rows-1); z=z0+(z1-z0)*t; row=[];rr=[]
            for k,g in enumerate(np.radians(np.linspace(g0,g1,n))): D=V3(math.sin(g),-math.cos(g),0); r=(s.far(V3(0,0,z),D,.36,tree=ot) or 0) if z>.74 else 0; r=max(r,prev[k] if prev is not None else .12); rr.append(r); row.append(D*(r+off+flare*t+fold*math.sin(k*2*math.pi/9+seed+math.sin(k*.35))*sm(.02,.7,t))+V3(0,0,z))
            prev=rr; P.append(row)
        P=s.tatter(np.array(P),rag,np.random.RandomState(seed),max(3,(g1-g0)/20)); s.hang(name,P,mat,'Pelvis',ch,4,out=out,wfade=.10,mix=mix,th=0); 
        if lin: Q=P*1.; Q[:,:,:2]*=.985; V,F,_=gridm(Q)
        return P
    coat('coatB',112,248,.10,54,3,2,.26); coat('coatL',34,112,.17,30,2,5,.28,mix=.4); coat('coatR',-112,-34,.17,30,2,7,.28,mix=.4)
    coat('apron',-27,27,.40,16,2,3,.16,'apron',off=.020,flare=.045,fold=.006,out=(0,-1,0),mix=.45,rows=14,z0=1.0)
    SK=iso(skull,(-.09,-.16,-.11),(.09,.11,.09),.0042,1700,name='skull'); h=s.cast((0,-.6,1.02),(0,1,0)); disc(s,h[0]+[0,.004,0],(0,-1,0),.062,'iron',sp,None,.12,seg=18); put(s,SK,h[0]+[0,-.018,.012],(0,-.7,-.7),(0,-.6,.75),.50,'bone',sp,hard=50)
    # bandolier with hooks and keys, crossed chains
    ch_=s.f.grp(['Spine','Clavicle','Pelvis'])>.35; X,N=strapline(s,[(.135,.0,1.515),(.120,-.13,1.45),(.065,-.2,1.34),(.0,-.2,1.24),(-.08,-.19,1.15),(-.165,-.05,1.07),(-.12,.13,1.10),(0,.2,1.25),(.10,.16,1.43)],.062,'leather2',.004,.006,closed=True,studs='iron',sgap=.044,only=ch_)
    X1,N1=strapline(s,[(-.135,.0,1.515),(-.120,-.13,1.45),(-.06,-.2,1.33),(.02,-.2,1.21),(.10,-.18,1.12),(.17,-.03,1.06),(.12,.13,1.10),(0,.2,1.26),(-.10,.16,1.43)],.001,'iron',.010,.0,closed=True,only=ch_); chainlink(s,np.r_[X1,X1[:1]],.0165,'iron',lambda V:weights(s.f,V,np.zeros((0,2),int),0,only=ch_),gap=1.55,n=3,seg=6)
    f0=[i for i in range(len(X)) if X[i][1]<-.08]; 
    for k,i in enumerate(f0[1:-1:2]):
        c=X[i]+N[i]*.014; w=weights(s.f,c[None],np.zeros((0,2),int),0,only=ch_)[0]; s.addm(tubering(c+[0,-.002,-.022]+np.c_[np.sin(np.linspace(0,6.28,13)[:-1])*.012,np.zeros(12),np.cos(np.linspace(0,6.28,13)[:-1])*.012],.0028,5),'iron',w,uv='cube')
        if k%2: hk=np.array([c+V3(0,-.006,-.032)+V3(a_,0,b_) for a_,b_ in ((0,0),(0,-.030),(.002,-.052),(.014,-.066),(.028,-.060),(.032,-.044),(.028,-.034))]); s.addm(tube(hk,np.linspace(.0048,.0012,7),6),'iron',w,uv='cube')
        else:
            for q in (-.012,.0,.013): o=c+V3(q,-.006-.002*abs(q)*50,-.034); e=o+V3(q*1.4,0,-.062); s.addm(tube([o,e],.0032,5),'iron',w,uv='cube'); s.addm(box8(e+[.007,0,.006],(.008,.0022,.0035)),'iron',w,uv='cube'); s.addm(box8(e+[.006,0,.017],(.006,.0022,.0025)),'iron',w,uv='cube')
    for sd in (1,-1): # hip chains
        P=[]
        for t in np.linspace(0,1,14): g=math.radians(24+84*t); D=V3(sd*math.sin(g),-math.cos(g),0); z=1.0-(.15 if sd>0 else .22)*math.sin(math.pi*t); P.append(V3(0,0,z)+D*((s.far(V3(0,0,z),D,.4,tree=s.outer(True)) or .2)+.012))
        chainlink(s,P,.0155,'iron',lambda V:thighw(s,V,.5,.98,.6),gap=1.55,n=3,seg=6)
    # ragged shoulder cape under the hood
    P,D=mantlefield(s,60,-16,15,96,c=(0,.020,1.375),off=.014); W=weights(s.f,P.reshape(-1,3),np.zeros((0,2),int),0,only=s.f.grp(['Spine','Clavicle','Neck','UpperArm'])>.3).reshape(15,96,-1)
    for _ in range(6): W=(np.roll(W,1,1)+2*W+np.roll(W,-1,1))/4
    P=P+D*(.008*np.sin(np.arange(96)*2*np.pi/8)[None]*np.linspace(0,1,15)[:,None])[:,:,None]; P=np.concatenate([P,P[:,:1]],1); W=np.concatenate([W,W[:,:1]],1); P2=s.tatter(P,.26,np.random.RandomState(12),14); P2[:,-1]=P2[:,0]; V,F,_=gridm(P2); F=facing(V,F,nm(P2-V3(0,.02,1.36)).reshape(-1,3)[F].mean(1)); s.addm((V,F,metres(P2)),'coat',W.reshape(-1,W.shape[-1]),hard=70)
    # spiked iron collar
    c=V3(0,.004,1.492); a=np.arange(28)/28*2*np.pi; R=lambda z,e:c+np.c_[np.sin(a)*(.172+e),-np.cos(a)*(.172+e),np.full(28,z)]+V3(0,0,-.034)*(.5+.5*np.cos(a))[:,None]; Q=np.array([R(.046,-.026),R(.046,-.016),R(.050,-.010),R(.040,-.008),R(.012,.006),R(-.018,.022),R(-.026,.030),R(-.034,.026)]); V,F,_=gridm(Q,True); F=facing(V,F,V[F].mean(1)-c); wc={'Spine2':.75,'Neck':.25}; s.addm((V,F,metres(Q,True)),'iron',wc,uv='cube',hard=32)
    for k in range(0,28,2): p=Q[4][k]; o=unit((p-c)*[1,1,0]+[0,0,.05]); spike(s,[p-o*.004,p+o*.045,p+o*.098],.0155,'iron',wc,n=6)
    # one shoulder in riveted iron, chains over the other
    A=J['L_UpperArm']*[-1,1,1]; d=unit(J['R_Forearm']-A); up=unit(V3(0,0,1)-d*d[2]); fr=unit(np.cross(d,up)); fr=fr if fr[1]<0 else -fr; w=shoulderw(s,'R',.45)
    for r_ in range(4):
        P=[[A+d*(-.060+.060*r_+.105*t)+up*.022+(up*math.cos(g)+fr*math.sin(g))*(.066+.064*math.sin(min(1,(t*.7+.25*r_)*1.3)*np.pi/2)+.006*t) for g in np.radians(np.linspace(-100,100,17))] for t in np.linspace(0,1,5)]; ww=s.one({'R_UpperArm':.35+.17*r_,'R_Clavicle':.65-.17*r_}); s.addm(slab(P,.006,(A-up*.05,)),'iron',ww,uv='cube',tint=.8); s.addm(tube(np.array(P[-1]),.0055,5),'iron',ww,uv='cube'); [s.addm(ball(P[3][k],.0085,6),'iron',ww,hard=80) for k in (2,5,8,11,14)]
    for g,t,L in ((-34,.01,.10),(2,.0,.14),(38,.01,.10)): g=math.radians(g); q=up*math.cos(g)+fr*math.sin(g); c=A+d*t+up*.022+q*.112; spike(s,[c,c+q*L*.5+d*.004,c+q*L+d*.020],.020,'iron',w,n=7)
    B=J['L_UpperArm']; w=shoulderw(s,'L',.6)
    for t0 in (.10,.26):
        X,O,a_,_=limbrings(s,'arm',1,[t0],20,.013,.3); chainlink(s,np.r_[X[0],X[0][:1]],.0165,'iron',w if t0<.2 else 'L_UpperArm',gap=1.55,n=3,seg=6)
    # toe caps
    for sd,S_ in ((1,'L'),(-1,'R')): Q=s.f.P*1.; m0=(Q[:,2]<.075)&(Q[:,0]*sd>0)&(Q[:,1]<-.075); tp=Q[m0]; cx=tp[:,0].mean(); y0=tp[:,1].min(); wd=(tp[:,0].max()-tp[:,0].min())/2+.014; G=[[V3(cx+math.sin(g)*wd*sm(-.25,.45,t)**.5*(1 if t else .55),y0-.012-.004*(t>0)+.085*t,.004+(t>0)*(.050+.018*t)*max(0,math.cos(g))**.7) for g in np.radians(np.linspace(-90,90,13))] for t in np.linspace(0,1,6)]; s.addm(slab(G,.004,(V3(cx,y0+.05,.0),)),'iron',S_+'_Toe0',uv='cube',hard=40)
    # hood, mask, eyes
    m=iso(hoodsdf,(-.20,-.26,1.44),(.20,.25,1.95),.0042,7000,name='hood'); wh=np.zeros((len(m[0]),len(s.f.names))); k=sm(1.50,1.60,m[0][:,2])[:,None]; wh=s.one('Head')[None]*k+s.one({'Neck':.5,'Spine2':.5})[None]*(1-k); s.addm(m,'coat',wh,uv='cube',hard=70)
    m=iso(masksdf,(-.12,-.22,1.52),(.12,.02,1.86),.0024,6500,name='mask'); s.addm(m,'iron','Head',uv='cube',hard=36)
    s.addm(ball((0,-.055,1.68),.085,14,(.98,.92,1.35)),'void','Head',hard=80)
    for sd in (1,-1):
        s.addm(ball((sd*.034,-.138,1.695),.0105,10,(1.35,.7,.75)),'glow','Head',hard=80)
        for z,x in ((1.745,.022),(1.745,.052),(1.745,.078),(1.640,.066),(1.60,.054)): h=s.cast((sd*x,-.5,z),(0,1,0),tree=s.outer(True)); s.addm(ball(h[0],.0042,6),'iron','Head',hard=80) if h else None
    s.finish()
def box8(c,h):
    c=np.array(c,float); s_=np.array([(a,b,d) for a in (-1,1) for b in (-1,1) for d in (-1,1)],float); V=c+s_*np.array(h); F=np.array([(0,1,3),(0,3,2),(4,6,7),(4,7,5),(0,4,5),(0,5,1),(2,3,7),(2,7,6),(0,2,6),(0,6,4),(1,5,7),(1,7,3)]); return V,F,None
