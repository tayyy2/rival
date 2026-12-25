from sew import *
SJ={'Pelvis':(0,.03,.34),'Neck':(0,.08,2.2),'Head':(0,.05,2.43),'L_UpperArm':(.76,.33,2.08),'L_Forearm':(1.30,.33,1.66),'L_Hand':(1.88,-.05,1.16),'L_Thigh':(.34,.03,.34),'L_Calf':(.40,-.04,-.66),'L_Foot':(.52,.12,-1.95)}
_c=None
def suit(s,parts,mat='steel',sides='LR',grow=1.0,collar=.45,wing=1.0):
    """Fits the CC-BY plate suit onto this fighter. parts: subset of torso,pauldron,arm,elbow,tasset,thigh,greave,boot."""
    with bpy.data.libraries.load(S+'/bl/parts.blend') as (a,b): b.objects=['P00','P01']
    J=s.J; k=.333*grow
    for o in b.objects:
        M=np.array(o.matrix_world) if o.matrix_world!=Matrix.Identity(4) else None
        V=co(o); me=o.data; MW=np.array([[.03,0,0,0],[0,0,-.03,0],[0,.03,0,-2.3095],[0,0,0,1]]); V=(np.c_[V,np.ones(len(V))]@MW.T)[:,:3]
        sd=np.where(V[:,0]>=0,1.,-1.); Q=V*np.c_[sd,np.ones((len(V),2))]; SP={n:np.array(x,float) for n,x in SJ.items()}
        x,y,z=Q.T
        def seg(p,q): d=SP[q]-SP[p]; return ((Q-SP[p])@d)/(d@d)
        ta=seg('L_UpperArm','L_Forearm'); tf=seg('L_Forearm','L_Hand'); arm=sm(-.45,.25,ta)*sm(1.3,1.7,z+ (x-.7)*1.2)*(x>.5); fo=sm(-.12,.12,tf)*arm; ha=sm(.9,1.02,tf)*arm; leg=sm(.40,.02,z)*(1-arm); ca=sm(-.52,-.78,z)*leg; ft=sm(-1.86,-2.02,z)*leg
        w={'tor':(1-arm)*(1-leg),'ua':arm-fo,'fa':fo-ha,'ha':ha,'th':leg-ca,'ca':ca-ft,'ft':ft}
        def fit(p,q,perp=k,end=None):
            a,b_=SP[p],SP[q]; A,B=J[p],J[q]; L=np.linalg.norm(b_-a); d0=(b_-a)/L; d1=(B-A)/np.linalg.norm(B-A); al=np.linalg.norm(B-A)/L
            R=np.array(Vector(d0).rotation_difference(Vector(d1)).to_matrix()); r=Q-a; par=(r@d0)[:,None]*d0; return A+((r-par)*perp+par*al)@R.T
        tor=np.c_[x*k,(y-.03)*k+J['Pelvis'][1]+.008,0*x]; zt=(z-.34)/(2.2-.34); hh=J['Neck'][2]-.895; tor[:,2]=.895+np.where(zt<1,zt*hh,hh+(z-2.2)*k*collar)
        nk=sm(1.9,2.4,z); tor[:,1]+=nk*(J['Neck'][1]-.0)
        fa=fit('L_Forearm','L_Hand'); hand=J['L_Hand']+(fa-J['L_Hand'])
        ca_=fit('L_Calf','L_Foot'); foot=J['L_Foot']+np.c_[(x-SP['L_Foot'][0])*k,(y-SP['L_Foot'][1])*k,(z+2.35)*k*(.105/.133)-J['L_Foot'][2]]
        P=sum(ww[:,None]*q for ww,q in ((w['tor'],tor),(w['ua'],fit('L_UpperArm','L_Forearm')),(w['fa'],fa),(w['ha'],hand),(w['th'],fit('L_Thigh','L_Calf')),(w['ca'],ca_),(w['ft'],foot)))
        P*=np.c_[sd,np.ones((len(P),2))]
        # region masks in source space
        helm=(z>2.2)&((x/.275)**2+((y-.02)/.35)**2<1); hands=tf>.86
        paul=(x>.42)&(z>1.86+(.9-x)*.12)&(ta<.85)
        reg=np.where(z<-.74,'greave',np.where(leg>.5,'thigh','torso')); reg=np.where((arm>.5)|(x>.8)&(z>1),'arm',reg); reg=np.where((reg=='arm')&(tf>.04),'vambrace',reg); ab=SP['L_Forearm']-SP['L_UpperArm']; ab/=np.linalg.norm(ab); rq=Q-SP['L_UpperArm']; pd=np.linalg.norm(rq-(rq@ab)[:,None]*ab,axis=1); plate=paul&((pd>.34)|(ta<.05)) if 'arm' not in parts else paul; reg=np.where(plate,'pauldron',reg); reg=np.where((z<-1.86),'boot',reg)
        if len(V)<2000: reg[:]='tasset'
        keep=np.isin(np.where(sd>0,'L','R'),list(sides))&~(helm|((arm>.5)&hands))&np.isin(reg,parts)
        if len(parts)<6: # cut-out pieces: clean outline, no stray scraps
            E0=np.array([tuple(e.vertices) for e in me.edges]); m=lap(keep.astype(float)[:,None],E0,6)[:,0]>.52; lab=np.arange(len(V)); e=E0[m[E0].all(1)]
            for _ in range(300):
                l=lab.copy(); np.minimum.at(l,e[:,0],lab[e[:,1]]); np.minimum.at(l,e[:,1],lab[e[:,0]]); l=l[l]
                if (l==lab).all(): break
                lab=l
            keep=m&(np.bincount(lab,minlength=len(V))[lab]>110)
        # skin weights from the same parameters
        n=s.f.names; W=np.zeros((len(V),len(n))); bi=s.f.bi; zz=P[:,2]; sp=[('Pelvis',J['Pelvis'][2]),('Spine',J['Spine'][2]),('Spine1',J['Spine1'][2]),('Spine2',J['Spine2'][2])]
        t=w['tor']; g=[np.ones(len(V))]+[sm(h-.05,h+.05,zz) for _,h in sp[1:]]+[np.zeros(len(V))]
        for i,(b_,_) in enumerate(sp): W[:,bi[b_]]+=t*(g[i]-g[i+1])
        nw=sm(2.45,2.75,z)*t*.25; W[:,bi['Spine2']]-=nw; W[:,bi['Neck']]+=nw
        for S_,m in (('L',sd>0),('R',sd<0)):
            cl=t*sm(.25,.7,x)*sm(1.6,2.0,z)*.6; W[m,bi['Spine2']]-=np.minimum(cl,W[:,bi['Spine2']])[m]; W[m,bi[S_+'_Clavicle']]+=np.minimum(cl,t)[m]
            pf=np.where(paul,.45,1.) # pauldrons float halfway between collarbone and arm
            for b_,ww in (('UpperArm',w['ua']*pf),('Clavicle',w['ua']*(1-pf)),('Forearm',w['fa']+w['ha']),('Thigh',w['th']),('Calf',w['ca']),('Foot',w['ft'])): W[m,bi[S_+'_'+b_]]+=ww[m]
            if len(V)<2000: pass
        if len(V)<2000: # tassets swing partly with the thighs
            h=sm(.35,-.15,z)*.55; W[:]=0; W[:,bi['Pelvis']]=1-h; l=sm(-.45,.45,V[:,0]); W[:,bi['L_Thigh']]=h*l; W[:,bi['R_Thigh']]=h*(1-l)
        W=np.maximum(W,0); W/=np.maximum(W.sum(1,keepdims=True),1e-6)
        uvl=me.uv_layers.active; F=[];C=[]
        for p in me.polygons:
            v=list(p.vertices); li=list(p.loop_indices)
            if not all(keep[v]): continue
            for i in range(1,len(v)-1): F.append((v[0],v[i],v[i+1])); C.append((li[0],li[i],li[i+1]))
        if not F: continue
        F=np.array(F);C=np.array(C); uvs=np.zeros(len(uvl.data)*2); uvl.data.foreach_get('uv',uvs); uvs=uvs.reshape(-1,2); uv=uvs[C]; 
        E=np.concatenate([F[:,:2],F[:,1:]]); W2=lap(W,E,3); N=np.zeros_like(P); fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
        for i in range(3): np.add.at(N,F[:,i],fn)
        N=nm(N); key=np.c_[F.ravel(),np.round(uv.reshape(-1,2)*8192).astype(int)]; u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); vi=F.ravel()[ix]; q=uv.reshape(-1,2)[ix]*[1,-1]+[0,1]
        s.f.parts.append({'mat':mat,'P':P[vi],'N':N[vi],'UV':q,'W':W2[vi],'F':inv.reshape(-1,3),'C':np.ones(len(vi))})
