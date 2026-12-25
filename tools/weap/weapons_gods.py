import sys;H='@TOOLS@';sys.path.insert(0,H+'/bl')
src=open(H+'/weap/weapons_east.py',encoding='utf8').read(); exec(src[:src.index('A=dict(')]); import geo
def export(name,mesh,bands,H_=1024,q=(92,91,84),tip=1.,strength=2.2,mid=None):
    rgb,nor,arm=atlas(bands,H_); p,n,uv,ao,idx=mesh.build(); gl=np.array([getattr(b,'glow',0)>0 for b in mesh.B]); I=[idx[~gl],idx[gl]]
    raw=[p.astype('<f4').tobytes(),n.astype('<f4').tobytes(),uv.astype('<f4').tobytes(),np.c_[np.repeat(np.round(ao*255)[:,None],3,1),np.full(len(ao),255)].astype('u1').tobytes(),I[0].astype('<u2').tobytes(),I[1].astype('<u2').tobytes()]
    jp=[srgb_img(a,f'{name}_{k}',qq) for a,k,qq in ((rgb,'diff',q[0]),(nor,'nor',q[1]),(arm,'arm',q[2]))]; buf=b'';bv=[]
    for i,b in enumerate(raw+jp):
        buf+=b'\0'*(-len(buf)%4); d={'buffer':0,'byteOffset':len(buf),'byteLength':len(b)}; 
        if i<6: d['target']=34962 if i<4 else 34963
        bv.append(d); buf+=b
    buf+=b'\0'*(-len(buf)%4); at={'POSITION':0,'NORMAL':1,'TEXCOORD_0':2,'COLOR_0':3}; c=len(p); pbr={'baseColorTexture':{'index':0},'metallicRoughnessTexture':{'index':2}}
    J={'asset':{'version':'2.0','generator':'strikebound weapon builder'},'extensionsUsed':['KHR_materials_emissive_strength'],'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':name,'children':[1,2,3,4]},{'mesh':0,'name':name+'_body'},{'mesh':1,'name':name+'_glow'},{'name':'fx_tip','translation':[0,float(tip),0]},{'name':'fx_mid','translation':mid or [0,float(tip)*.6,0]}],
     'meshes':[{'name':name,'primitives':[{'attributes':at,'indices':4,'material':0}]},{'name':name+'_glow','primitives':[{'attributes':at,'indices':5,'material':1}]}],
     'accessors':[{'bufferView':0,'componentType':5126,'count':c,'type':'VEC3','min':p.astype('<f4').min(0).tolist(),'max':p.astype('<f4').max(0).tolist()},{'bufferView':1,'componentType':5126,'count':c,'type':'VEC3'},{'bufferView':2,'componentType':5126,'count':c,'type':'VEC2'},{'bufferView':3,'componentType':5121,'normalized':True,'count':c,'type':'VEC4'}]+[{'bufferView':4+i,'componentType':5123,'count':int(I[i].size),'type':'SCALAR'} for i in (0,1)],
     'bufferViews':bv,'buffers':[{'byteLength':len(buf)}],'samplers':[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':33071}],'images':[{'mimeType':'image/jpeg','name':f'{name}_{k}','bufferView':6+i} for i,k in enumerate(('diff','nor','arm'))],'textures':[{'sampler':0,'source':i} for i in range(3)],
     'materials':[{'name':name,'pbrMetallicRoughness':pbr,'normalTexture':{'index':1},'occlusionTexture':{'index':2}},{'name':name+'_glow','pbrMetallicRoughness':pbr,'normalTexture':{'index':1},'emissiveTexture':{'index':0},'emissiveFactor':[1,1,1],'extensions':{'KHR_materials_emissive_strength':{'emissiveStrength':strength}}}]}
    js=json.dumps(J,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); out=struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf; open(f'{H}/east/wout/{name}.glb','wb').write(out)
    print('BUILT',name,'tris',mesh.stats[0],'glow',int(gl.sum()),'KB',len(out)//1024,'y',p[:,1].min().round(3),p[:,1].max().round(3),'z',p[:,2].min().round(3),p[:,2].max().round(3),'tip',tip)
def glowband(h,Lu,Lv,c0,c1,seedn,sc=26,pat=.5):
    """Self-lit strip: c0 deep colour, c1 hot colour."""
    seed(seedn); f=fbm(h,W,sc,2.); k=sst(-1.2+(.5-pat)*2,1.5+(.5-pat)*2,f); b=Band(mix(np.ones((h,W,3))*c0,np.ones((h,W,3))*c1,k),k*2e-4,.5,0.,Lu,Lv,True); b.glow=1; return b
def rockband(h,Lu,Lv,base,dark,seedn,rough=.85): seed(seedn); f=fbm(h,W,30); g=fbm(h,W,6); k=sst(-1.3,1.6,f*.6+g*.6); return Band(mix(np.ones((h,W,3))*dark,np.ones((h,W,3))*base,k)*(1+.05*noise(h,W,1,1))[...,None],(f*.5+g*.6)*3.5e-4,rough,0.,Lu,Lv,True)
def put(m,T,N,O,R,B,tint=1.,flat=True):
    """Triangles from geo, moved to O with axes R; one smoothing group per facet."""
    R=np.asarray(R,float); X=T@R.T+np.asarray(O,float); uv=geo.tribox(T,N); uv[...,0]/=B.Lu; uv[...,1]=(uv[...,1]/B.Lv)%1. if 0 else np.abs((uv[...,1]/B.Lv+.5)%2-1)*.96+.02; k=np.unique(np.round(N,2),axis=0,return_inverse=True)[1].ravel(); m.tris(X,uv,k,B,tint)
def zyx(d): return geo.frame(d,(1,0,0))
def helix(m,B,y0,y1,r,turns,w,n=110,ph=0.,bend=None,h=.0012):
    t=np.linspace(0,1,n); a=ph+t*turns*2*np.pi; y=lerp(y0,y1,t); st=[]
    for i in range(n):
        ww=w*min(1,8*t[i]+.1,8*(1-t[i])+.1); z0=float(bend(y[i])) if bend else 0.; st.append([(np.sin(a[i])*(r(y[i])+dr),y[i]+dy*ww,z0+np.cos(a[i])*(r(y[i])+dr)) for dr,dy in ((-.001,-1),(h,-.75),(h,.75),(-.001,1))])
    m.loft(np.array(st),B,t*4,np.linspace(0,.5,5),hc=(0,1,2,3))
def trident():
    m=Mesh(); G=(col(.80,.60,.32),col(.25,.36,.32)); ga=metal(170,.30,.10,*G,seedn=201,rough=.30,pat=.45,verd=col(.18,.46,.44)); sh=metal(150,.35,.105,col(.10,.27,.33),col(.04,.12,.17),seedn=202,rough=.36,pat=.5,mdark=.8); gl=glowband(120,.4,.10,col(.0,.46,.66),col(.10,.90,.92),203); bl=blade(210,.6,.090,edge=.2,seedn=204,tone=0.,dirt=.3); g=bl.rgb.mean(-1,keepdims=True)/.72; bl.rgb=np.clip(g*col(.42,.80,.88),0,1); bright(bl,.006,.020,np.array([.86,1.,1.])); lt=leather(120,.30,.105,(.20,.36,.42),.0135,seedn=205); pe=rockband(60,.2,.10,col(.93,.95,.90),col(.70,.84,.84),206,.25)
    r0=.0170; R=lambda y:r0+.0010*np.sin(np.asarray(y)*60); bend_shaft(m,sh,-.62,1.06,R,20,lambda y:0*np.asarray(y),.03)
    for ph in (0,np.pi): helix(m,gl,.20,1.03,lambda y:r0+.0002,3.2,.0065,ph=ph); helix(m,gl,-.58,-.16,lambda y:r0+.0002,1.6,.0060,60,ph=ph)
    m.lathe([(y,r0+.0024) for y in np.linspace(-.13,.13,46)],lt,20,disp=True,cap0=False,cap1=False)
    for y in (-.135,.135,-.60,1.00): collar(m,ga,y,r0+.0062,.014,20)
    m.lathe(rnd([(-.60,r0,0),(-.615,r0+.004),(-.640,r0+.002),(-.655,.012),(-.700,.0006,0)],.002),ga,16)
    # hub: scallop shells on both faces around a pearl
    m.lathe(rnd([(1.01,r0,0),(1.02,.026),(1.05,.030),(1.09,.024),(1.12,.020),(1.13,.006)],.003),ga,20)
    for s in (1,-1):
        th=np.linspace(-1.25,1.25,29); rr=np.linspace(.0,1,6); P=np.array([[(s*(.020+.022*np.sin(np.pi*min(1,q*.9+.1))*(1+.16*np.cos(a*11))-.016*q**3),1.035+q*.105*np.cos(a)*(1+.05*np.cos(a*11)),q*.105*np.sin(a)*(1+.05*np.cos(a*11))) for a in th] for q in rr]); T=[];U=[]
        for i in range(5):
            for j in range(28): a,b,c,d=P[i,j],P[i,j+1],P[i+1,j+1],P[i+1,j]; ua=[(j/28.,i/6.),((j+1)/28.,i/6.),((j+1)/28.,(i+1)/6.),(j/28.,(i+1)/6.)]; T+=[(a,b,c),(a,c,d)]; U+=[(ua[0],ua[1],ua[2]),(ua[0],ua[2],ua[3])]
        T=np.array(T); n_=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); T=T if (n_[:,0]*s).sum()>0 else T[:,::-1]; back=T.copy(); back[...,0]=s*.012; B2=np.r_[T,back[:,::-1]]; m.tris(B2,np.array(U+U),np.zeros(len(B2),int),pe)
        D,F=geo.ico(2); X=D*.020+[s*.040,1.055,0]; m.tris(X[F],D[F][...,:2]*.25+.5,np.zeros(len(F),int),gl)
    # prongs: blades in the y-z plane with a lit spine
    def prong(c,w,t):
        c=np.asarray(c); n=len(c); tg=np.gradient(c,axis=0); tg/=np.linalg.norm(tg,axis=1,keepdims=True); nr=np.stack([-tg[:,1],tg[:,0]],1); ring=((1,0),(.55,.62),(.16,1.),(-.16,1.),(-.55,.62),(-1,0),(-.55,-.62),(-.16,-1.),(.16,-1.),(.55,-.62)); st=np.array([[(b*t[i],c[i,0]+nr[i,0]*a*w[i],c[i,1]+nr[i,1]*a*w[i]) for a,b in ring] for i in range(n)]); s_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(c,axis=0),axis=1))]; m.loft(st,bl,s_/.6,np.array([[(1-abs(a))*w[i]/.09 for a,b in ring]+[0] for i in range(n)]),hc=(0,2,3,5,7,8),cap1=False)
        for s in (1,-1): k=slice(2,n-5); sweep(m,c[k],np.interp(np.linspace(0,1,n-7),[0,.1,.9,1],[.001,.0050,.0032,.0005]),np.full(n-7,.0016),gl,[(1,0),(.5,1),(-.5,1),(-1,0),(-.5,-1),(.5,-1)]) if 0 else m.loft(np.array([[(s*(t[i]*(1.0)+dx),c[i,0]+nr[i,0]*a,c[i,1]+nr[i,1]*a) for dx,a in ((-.002,-q),(.0014,-q*.6),(.0014,q*.6),(-.002,q))] for i,q in zip(range(2,n-4),np.interp(np.linspace(0,1,n-6),[0,.12,.8,1],[.001,.0100,.0130,.0008]))]),gl,s_[2:n-4]/.4,np.linspace(0,.4,5),hc=(0,1,2,3))
    f=np.linspace(0,1,30); w=lambda k:np.interp(f,[0,.12,.55,.62,.70,.74,.90,1],[.016,.019,.017,.020,.062,.064,.022,.0008])*k; t_=np.interp(f,[0,.7,1],[.0110,.0085,.0008])
    prong(np.c_[lerp(1.10,1.56,f),0*f],w(1.0),t_)
    for s in (1,-1): prong(bez((1.105,s*.012),(1.070,s*.30),(1.23,s*.250),(1.475,s*.185))(f),w(.92),t_)
    for s in (1,-1): # crest waves under the prongs
        for k,(L,y) in enumerate(((.085,1.085),(.060,1.045))): g=np.linspace(0,1,12); P=np.c_[y-.055*np.sin(g*2.6),s*(.020+L*g)]; sweep(m,P,np.interp(g,[0,.5,1],[.011,.008,.0008]),np.interp(g,[0,1],[.008,.001]),ga,[(1,0),(.6,.8),(-.6,.8),(-1,0),(-.6,-.8),(.6,-.8)],cap1=False)
    export('trident',m,[ga,sh,gl,bl,lt,pe],tip=1.56,mid=[0,1.10,0],strength=.9)
def flamesword():
    m=Mesh(); rk=rockband(200,.5,.16,col(.20,.17,.165),col(.055,.045,.045),211,.8); gl=glowband(250,.8,.11,col(.98,.12,.0),col(1.,.52,.03),212,22); ir=metal(150,.35,.10,col(.24,.21,.20),col(.09,.075,.07),seedn=213,rough=.46,pat=.55,hammer=9e-5,mdark=.8); lt=leather(130,.24,.095,(.26,.17,.14),.0145,seedn=214)
    # molten blade with a wavering edge
    n=70; f=np.linspace(0,1,n); y=lerp(.09,1.40,f); w0=np.interp(f,[0,.04,.12,.6,.86,.95,1],[.040,.060,.066,.058,.050,.028,.0008]); wv=.0075*np.sin(f*2*np.pi*6.5)*np.interp(f,[0,.1,.9,1],[0,1,1,.2]); t_=np.interp(f,[0,.8,1],[.0100,.0070,.0008]); ring=((1,0),(.72,.45),(.30,1),(-.30,1),(-.72,.45),(-1,0),(-.72,-.45),(-.30,-1),(.30,-1),(.72,-.45)); wv2=np.roll(wv,3)
    st=np.array([[(b*t_[i],y[i],a*w0[i]+(wv[i] if a>0 else wv2[i])*abs(a)) for a,b in ring] for i in range(n)]); m.loft(st,gl,y/.8,np.array([[abs(a)*w0[i]/.11 for a,b in ring]+[w0[i]/.11] for i in range(n)]),hc=(0,5),cap1=False)
    # crust of cooled rock riding on the flats
    rs=np.random.RandomState(4)
    for s in (1,-1):
        for i in range(17): yy=.13+.068*i+rs.uniform(-.01,.01); ww=float(np.interp((yy-.09)/1.31,[0,.1,.6,.9,1],[.036,.042,.036,.026,.01])); T,N=geo.crag((.0085,.041,ww),40+i+(50 if s<0 else 0),18,2); put(m,T,N,(s*.0060,yy,rs.uniform(-.006,.006)),np.eye(3),rk)
    # guard of rock horns
    T,N=geo.crag((.036,.045,.062),7,18,2); put(m,T,N,(0,.062,0),np.eye(3),rk)
    for s in (1,-1):
        g=np.linspace(0,1,16); P=bez((.055,s*.03),(.030,s*.13),(.085,s*.215),(.215,s*.200))(g); sweep(m,P,np.interp(g,[0,.3,1],[.027,.024,.0010]),np.interp(g,[0,1],[.024,.0010]),rk,[(1,0),(.6,.75),(-.5,.85),(-1,0),(-.5,-.85),(.6,-.75)],hc=tuple(range(6)),cap1=False)
        for k in (3,6,9): sweep(m,P[k:k+2]+[[0,0],[0,0]],np.array([1.,1.])*float(np.interp(g[k],[0,.3,1],[.0275,.0245,.001])),np.array([1.,1.])*float(np.interp(g[k],[0,1],[.0250,.001])),gl,[(1,0),(.6,.75),(-.5,.85),(-1,0),(-.5,-.85),(.6,-.75)])
        T,N=geo.crag((.010,.022,.022),9,14,2); put(m,T,N,(s*.036,.062,0),np.eye(3),gl)
    ys=np.linspace(-.335,.030,70); m.lathe([(a,.0150+.0012*np.sin((a+.335)*9)) for a in ys],lt,20,ex=.88,disp=True)
    for a in (-.150,-.335,.022): collar(m,ir,a,.0200,.012,20,ex=.92)
    T,N=geo.crag((.030,.036,.034),15,18,2); put(m,T,N,(0,-.372,0),np.eye(3),rk); T,N=geo.crag((.033,.014,.037),16,16,2); put(m,T,N,(0,-.372,0),np.eye(3),gl)
    export('flame_sword',m,[rk,gl,ir,lt],tip=1.40,mid=[0,.80,0],strength=.95)
def thunderclub():
    m=Mesh(); ir=metal(180,.35,.105,col(.24,.22,.30),col(.10,.09,.15),seedn=221,rough=.36,pat=.45,hammer=9e-5,mdark=.85); go=metal(130,.25,.10,col(.90,.68,.30),col(.45,.28,.10),seedn=222,rough=.28,pat=.35); gl=glowband(120,.4,.10,col(1.,.62,.0),col(1.,.88,.16),223); vi=glowband(90,.4,.10,col(.34,.06,1.),col(.58,.28,1.),224); lt=leather(130,.24,.095,(.30,.22,.42),.0135,seedn=225)
    m.lathe([(y,.0155) for y in np.linspace(-.100,.105,44)],lt,20,disp=True)
    for y in (-.104,.108): collar(m,go,y,.0205,.012,20)
    m.lathe(rnd([(-.108,.012,0),(-.112,.020),(-.125,.026),(-.140,.020),(-.150,.0006,0)],.002),go,18); m.lathe([(-.121,.0268),(-.130,.0262)],vi,18,cap0=False,cap1=False)
    oc=poly(8); prof=[(.112,.016,0),(.150,.021),(.300,.036),(.540,.054),(.690,.060),(.735,.050),(.752,.030),(.760,.0006,0)]; m.lathe(rnd(prof,.004),ir,40,shape=oc); R=lambda y:np.interp(y,[p[0] for p in prof],[p[1] for p in prof])
    for y in (.170,.330,.705): collar(m,go,y,float(R(y))+.0050,.018,32)
    # bolts of light down four faces, studs down the others
    for k in range(8):
        a=(k+.0)*np.pi/4+np.pi/8*0; e=np.array([np.sin(a),0,np.cos(a)]); s_=np.array([np.cos(a),0,-np.sin(a)])
        if k%2==0:
            z=np.array([.190,.250,.242,.330,.318,.430,.415,.520,.505,.600,.588,.685]); x=np.array([.0,.009,-.007,.010,-.012,.014,-.013,.016,-.014,.014,-.010,.0]); w=np.interp(np.arange(12),[0,2,8,11],[.0015,.0050,.0062,.0010]); st=np.array([[e*(float(R(yy))*.985+d)+s_*(xx+q*ww)+np.array([0,yy+q*ww*.8,0]) for d,q in ((-.004,-1),(.0030,-.7),(.0030,.7),(-.004,1))] for yy,xx,ww in zip(z,x,w)]); m.loft(st,gl,z/.4,np.linspace(0,.4,5),hc=(0,1,2,3))
        else:
            for i,y in enumerate((.385,.455,.525,.595,.660)):
                h=.024+.003*i; r=float(R(y)); xf=lambda P,e=e,y=y,r=r,s_=s_:e*(r*.95+P[...,1:2])+s_*P[...,0:1]+np.array([0,1,0])*(P[...,2:3]+y); m.lathe([(0,.0125),(.006,.0118),(h,.0006)],go,10,xf=xf,cap0=False)
    for y in (.352,.728): m.lathe([(y-.005,float(R(y))+.0010),(y,float(R(y))+.0045),(y+.005,float(R(y))+.0010)],vi,32,cap0=False,cap1=False)
    export('thunder_club',m,[ir,go,gl,vi,lt],tip=.76,mid=[0,.50,0],strength=.9)
def warfan():
    m=Mesh(); ir=metal(170,.35,.10,col(.40,.44,.43),col(.16,.19,.19),seedn=231,rough=.34,pat=.4,mdark=.85); go=metal(110,.25,.10,col(.84,.82,.66),col(.40,.42,.32),seedn=232,rough=.30,pat=.3); gl=glowband(90,.4,.10,col(.22,.95,.66),col(.80,1.,.88),233); lt=leather(120,.24,.095,(.40,.52,.48),.0130,seedn=234)
    # leaf: silk strip painted with wind; u runs over the arc, v from the inner to the outer rim
    seed(235); h=300; U,V=grid(h,1.,1.); f=fbm(h,W,60); base=mix(np.ones((h,W,3))*col(.16,.36,.33),np.ones((h,W,3))*col(.55,.80,.70),V**1.1+.08*f); E=np.zeros((h,W)); rs=np.random.default_rng(3)
    for cx,cy,r,t0,sg in ((.13,.55,.060,0,1),(.32,.42,.050,2.4,-1),(.50,.60,.070,.8,1),(.69,.42,.050,.6,-1),(.87,.55,.060,3.2,1)):
        t=np.linspace(0,1,60); a=t0+sg*t*11; q=r*(1-t)**.8; tail=np.linspace(0,1,14)[:,None]; P=np.c_[cx+q*np.cos(a),cy+q*np.sin(a)*2.4]; P=np.r_[np.c_[P[0,0]+(1-tail[:,0])*-.09*sg,P[0,1]+.10*np.sin(tail[:,0]*3.1)],P]; d,_=polydist(U,V*.42,np.c_[P[:,0],P[:,1]*.42]); E=np.maximum(E,sst(.0075,.0045,d))
    for v0 in (.06,.93): E=np.maximum(E,sst(.022,.014,np.abs(V-v0)))
    leaf=Band(mix(base,np.ones((h,W,3))*col(.80,1.,.90),E),E*2e-4,.6,0.,1.,1.); leaf.glow=1
    n=12; A=np.radians(56); L0,L1=.20,.62; y0=-.02; sides=[]; ks=2*n+1; an=np.linspace(-A,A,ks); px=lambda j:.0085*(1 if j%2 else -1); rr=np.linspace(L0,L1,5); G=np.array([[(px(j)*(.4+.6*(r-L0)/(L1-L0)),y0+r*np.cos(an[j])*(1+.012*(j%2)),r*np.sin(an[j])) for j in range(ks)] for r in rr]); T=[];Uv=[];Sg=[]
    for s in (1,-1):
        for i in range(4):
            for j in range(ks-1):
                q=[G[i,j],G[i,j+1],G[i+1,j+1],G[i+1,j]]; q=[p+np.array([s*.0008,0,0]) for p in q]; u=[(j/(ks-1),i/4),((j+1)/(ks-1),i/4),((j+1)/(ks-1),(i+1)/4),(j/(ks-1),(i+1)/4)]
                for tr in ((0,1,2),(0,2,3)): tt=[q[k] for k in tr]; uu=[u[k] for k in tr]; nx=np.cross(tt[1]-tt[0],tt[2]-tt[0])[0]; o=slice(None,None,1 if nx*s>0 else -1); T.append(tt[o]); Uv.append(uu[o]); Sg.append(j+(ks if s<0 else 0))
    leaf.glow=.5; m.tris(np.array(T),np.array(Uv)*[1,.94]+[0,.03],np.array(Sg),leaf)
    for j in range(0,ks,2): # iron ribs, the outer two are blades
        a=an[j]; big=j in (0,ks-1); d=np.array([np.cos(a),np.sin(a)]); g=np.linspace(0,1,12); L=L1+(.045 if big else .022); P=np.c_[y0+g*L*d[0],g*L*d[1]]; w=np.interp(g,[0,.15,.9,1],[.010,.012,.024,.002]) if big else np.interp(g,[0,.2,.92,1],[.0065,.0060,.0066,.0008]); t=np.full(12,.0060 if big else .0045)*np.interp(g,[0,.9,1],[1,1,.3])
        P3=np.stack([np.interp(g*L,[0,L0,L1],[0,px(j)*.4,px(j)]),P[:,0],P[:,1]],1); nr=np.array([-d[1],d[0]]); st=np.array([[(P3[i,0]+b*t[i]*(2.0 if not big else 1.6),P3[i,1]+nr[0]*q*w[i],P3[i,2]+nr[1]*q*w[i]) for q,b in ((1,0),(.4,.8),(-.4,.8),(-1,0),(-.4,-.8),(.4,-.8))] for i in range(12)]); m.loft(st,ir,g*L/.35,np.linspace(0,1,7),hc=tuple(range(6)))
    m.lathe([(y,.0150) for y in np.linspace(-.125,.075,42)],lt,20,ex=.85,disp=True)
    for y in (-.130,.080): collar(m,go,y,.0200,.012,20,ex=.92)
    m.lathe(rnd([(-.136,.012,0),(-.140,.018),(-.156,.014),(-.164,.0006,0)],.002),go,16)
    for s in (1,-1): m.lathe(rnd([(.0,.030,0),(.010,.030),(.016,.022),(.018,.0006,0)],.002),go,22,xf=lambda P,s=s:np.stack([s*(.008+P[...,1]),.088+P[...,0],P[...,2]],-1)); m.lathe([(.022,.013),(.028,.009),(.030,.0006)],gl,16,xf=lambda P,s=s:np.stack([s*(P[...,1]+.0025),.088+P[...,0],P[...,2]],-1),cap0=False)
    export('war_fan',m,[ir,go,gl,lt,leaf],tip=.62,mid=[0,.40,0],strength=.7)
def stonehammer():
    m=Mesh(); wd=wood(190,.9,.115,'ash_veneer',(.50,.38,.27),contrast=1.7,sat=1.1,crop=(.1,.42),rough=.62,dirt=.5); rk=rockband(230,.6,.34,col(.60,.57,.52),col(.33,.32,.30),241,.88); ms=rockband(120,.25,.12,col(.46,.60,.20),col(.16,.26,.07),242,.95); gl=glowband(130,.4,.12,col(.0,.52,.14),col(.25,.92,.22),243); am=glowband(80,.4,.12,col(1.,.38,.0),col(1.,.66,.08),244); lt=leather(110,.30,.105,(.44,.36,.24),.0150,seedn=245)
    bend=lambda y:.010*np.sin(np.asarray(y)*5.2); r=lambda y:.0190+.0022*np.sin(np.asarray(y)*23)+.0012*np.sin(np.asarray(y)*51); bend_shaft(m,wd,-.52,1.16,r,18,bend,.03)
    for a,b in ((-.12,.14),(.36,.56)): m.lathe([(y,.0225) for y in np.linspace(a,b,44)],lt,20,disp=True,cap0=False,cap1=False,bend=bend)
    for ph,t in ((0,2.2),(2.1,2.6),(4.2,1.8)): # roots winding up the shaft
        q=np.linspace(0,1,60); yy=lerp(.52,.93,q); a=ph+q*t*2*np.pi; st=[]
        for i in range(60): c=np.array([np.sin(a[i])*.024*(1+.9*q[i]**3),yy[i],float(bend(yy[i]))+np.cos(a[i])*.024*(1+.9*q[i]**3)]); e=np.array([np.sin(a[i]),0,np.cos(a[i])]); rr=np.interp(q[i],[0,.2,1],[.0015,.0070,.0125]); st.append([c+e*np.cos(k)*rr+np.array([0,1,0])*np.sin(k)*rr for k in np.arange(6)/6*2*np.pi])
        m.loft(np.array(st),wd,yy/.9,np.linspace(0,1,7))
    # head: great block along z, lit fissures between the slabs
    c=np.array([0,1.035,.0]); T,N=geo.crag((.128,.150,.165),21,26,3,box=.80); put(m,T,N,c+[0,0,.10],np.eye(3),rk); T,N=geo.crag((.120,.138,.130),22,24,3,box=.82); put(m,T,N,c-[0,0,.115],np.eye(3),rk,.96); T,N=geo.crag((.124,.146,.110),23,20,3,box=.84); put(m,T,N,c,np.eye(3),gl)
    T,N=geo.crag((.112,.128,.060),24,18,2,box=.84); put(m,T,N,c+[0,0,.232],np.eye(3),rk,.9)
    rs=np.random.RandomState(6)
    for i in range(7): x=rs.uniform(-.08,.08); z=rs.uniform(-.17,.18); T,N=geo.crag((.050,.018,.052),60+i,16,2); put(m,T,N,(x,1.150-.10*abs(x)-.05*abs(z),z),np.eye(3),ms)
    for i,(d,L,rr,o) in enumerate((((0,.55,-1),.20,.034,(0,1.05,-.17)),((.35,.75,-.75),.14,.025,(.04,1.09,-.15)),((-.40,.60,-.85),.155,.027,(-.045,1.07,-.16)),((.25,-.10,-1),.13,.024,(.03,.99,-.18)),((-.25,-.35,-1),.11,.022,(-.03,.96,-.17)),((0,1,-.15),.135,.026,(.0,1.13,-.045)),((.35,1,.2),.095,.020,(.045,1.12,.0)),((-.3,1,.3),.085,.019,(-.045,1.12,.02)))): T,N=geo.crystal(L,rr,80+i); put(m,T,N,o,zyx(d),gl if i%4!=3 else am)
    for s in (1,-1):
        for i,(y,z,L) in enumerate(((1.07,.08,.055),(1.00,.13,.045),(1.02,-.08,.060))): T,N=geo.crystal(L,.017,120+i); put(m,T,N,(s*.092,y,z),zyx((s,.35,.2*(i-1))),am if i==1 else gl)
    T,N=geo.crag((.032,.040,.032),31,18,2); put(m,T,N,(0,-.535,0),np.eye(3),rk); T,N=geo.crystal(.075,.020,33); put(m,T,N,(0,-.555,0),zyx((0,-1,0)),gl)
    export('stone_hammer',m,[wd,rk,ms,gl,am,lt],tip=1.18,mid=[0,1.03,0],strength=.7)
A=dict(trident=trident,flame_sword=flamesword,thunder_club=thunderclub,war_fan=warfan,stone_hammer=stonehammer)
for n in sys.argv[sys.argv.index('--')+1:]:
    try: A[n]()
    except Exception: import traceback; traceback.print_exc()
