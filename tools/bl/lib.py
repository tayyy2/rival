import bpy,bmesh,json,struct,math,sys
import numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
S='@TOOLS@'
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def nm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def sm(a,b,x):
    t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)
class Glb:
    def __init__(s,path):
        b=open(path,'rb').read(); l=struct.unpack_from('<I',b,12)[0]; s.j=json.loads(b[20:20+l]); s.bin=b[28+l:]
    def acc(s,i):
        a=s.j['accessors'][i]; bv=s.j['bufferViews'][a['bufferView']]; n=NC[a['type']]; t=CT[a['componentType']]
        off=bv.get('byteOffset',0)+a.get('byteOffset',0); st=bv.get('byteStride') or n*np.dtype(t).itemsize
        r=np.ndarray((a['count'],n),t,s.bin,off,(st,np.dtype(t).itemsize)).copy()
        if a.get('normalized'): r=r.astype(np.float32)/np.iinfo(t).max
        return r
def local(n):
    if 'matrix' in n: return np.array(n['matrix'],float).reshape(4,4).T
    t=n.get('translation',[0,0,0]);q=n.get('rotation',[0,0,0,1]);c=n.get('scale',[1,1,1])
    m=np.eye(4);m[:3,:3]=np.array(Matrix.LocRotScale(None,__import__('mathutils').Quaternion((q[3],q[0],q[1],q[2])),None).to_3x3())*np.array(c)[None,:];m[:3,3]=t;return m
Y2Z=np.array([[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1.]])
class Fighter:
    """Reads a fighter GLB. All geometry is handled in Blender axes (x left, -y front, z up), metres, hips at 0.895."""
    def __init__(s,name):
        g=s.g=Glb(f'{S}/base/{name}.glb'); j=g.j; s.name=name
        W={}
        def rec(i,m):
            W[i]=m@local(j['nodes'][i])
            for c in j['nodes'][i].get('children',[]): rec(c,W[i])
        for r in j['scenes'][0]['nodes']: rec(r,np.eye(4))
        s.mi=next(i for i,n in enumerate(j['nodes']) if 'mesh' in n); sk=j['skins'][j['nodes'][s.mi]['skin']]; s.joints=sk['joints']
        ibm=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float)
        s.names=[j['nodes'][i]['name'].replace('Bip01_','') for i in s.joints]; s.bi={n:i for i,n in enumerate(s.names)}
        M=np.array([W[i]@ibm[k] for k,i in enumerate(s.joints)]); print('bind spread',np.abs(M-M[0]).max())
        pel=W[s.joints[s.bi['Pelvis']]][1,3]; k=0.895/pel
        s.toW=Y2Z@np.diag([k,k,k,1])@M[0]; s.toM=np.linalg.inv(s.toW)
        s.J={n:(Y2Z@np.diag([k,k,k,1])@W[i])[:3,3] for n,i in zip(s.names,s.joints)}
        pr=j['meshes'][j['nodes'][s.mi]['mesh']]['primitives']; a=pr[0]['attributes']
        s.P=(np.c_[g.acc(a['POSITION']),np.ones(j['accessors'][a['POSITION']]['count'])]@s.toW.T)[:,:3]
        s.N=nm(g.acc(a['NORMAL'])@np.linalg.inv(s.toW[:3,:3])); s.UV=g.acc(a['TEXCOORD_0']); s.JO=g.acc(a['JOINTS_0']).astype(int); s.WE=g.acc(a['WEIGHTS_0']).astype(float); s.WE/=s.WE.sum(1,keepdims=True)
        s.F={}
        for p in pr:
            n=j['materials'][p['material']]['name']; n='head' if 'head' in n else 'opacity' if 'opac' in n else 'body'
            s.F.setdefault(n,[]).append((g.acc(p['indices']).reshape(-1,3).astype(int),p['material']))
        s.mat={n:v[0][1] for n,v in s.F.items()}; s.F={n:np.concatenate([x[0] for x in v]) for n,v in s.F.items()}
        s.WD=np.zeros((len(s.P),len(s.names))); np.add.at(s.WD,(np.arange(len(s.P))[:,None],s.JO),s.WE)
        used=np.unique(np.concatenate([s.F['body'],s.F['head']])); s.used=used
        s.kd=KDTree(len(used)); [s.kd.insert(s.P[i],int(i)) for i in used]; s.kd.balance()
        s.parts=[]
    def grp(s,pats): # summed weight of all bones whose name matches
        idx=[i for i,n in enumerate(s.names) if any(p in n for p in pats)]; return s.WD[:,idx].sum(1)
def mesh_obj(name,V,F):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V],[],[tuple(int(i) for i in f) for f in F]); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def co(o):
    a=np.zeros(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',a); return a.reshape(-1,3)
def setco(o,V): o.data.vertices.foreach_set('co',np.asarray(V,float).ravel()); o.data.update()
def norms(o):
    a=np.zeros(len(o.data.vertices)*3); o.data.vertices.foreach_get('normal',a); return a.reshape(-1,3)
def edges(o):
    a=np.zeros(len(o.data.edges)*2,int); o.data.edges.foreach_get('vertices',a); return a.reshape(-1,2)
def polys(o): return [tuple(p.vertices) for p in o.data.polygons]
def lap(X,E,it,lam=.5,mask=None):
    X=np.array(X,float); n=len(X); d=np.bincount(E.ravel(),minlength=n).astype(float); iso=d==0; d[iso]=1
    for _ in range(it):
        A=np.zeros_like(X); np.add.at(A,E[:,0],X[E[:,1]]); np.add.at(A,E[:,1],X[E[:,0]]); D=(A/d[:,None]-X)*lam; D[iso]=0
        if mask is not None: D*=mask[:,None]
        X+=D
    return X
def active(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    bpy.context.view_layer.objects.active=o; o.select_set(True)
def apply(o):
    active(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
def bvh(o): return BVHTree.FromPolygons([tuple(v) for v in co(o)],polys(o))
def weights(fg,V,E,smooth=6,rigid=False,k=6,only=None):
    """Skin weights from the nearest body surface, relaxed over the garment."""
    kd=fg.kd
    if only is not None:
        ids=[i for i in fg.used if only[i]>.5]; kd=KDTree(len(ids)); [kd.insert(fg.P[i],int(i)) for i in ids]; kd.balance()
    W=np.zeros((len(V),len(fg.names)))
    for i,v in enumerate(V):
        r=kd.find_n(v,k); w=np.array([1/(x[2]+.004) for x in r]); w/=w.sum(); W[i]=(fg.WD[[x[1] for x in r]]*w[:,None]).sum(0)
    if smooth: W=lap(W,E,smooth)
    if rigid: W[:]=W.mean(0)
    return W/W.sum(1,keepdims=True)
def merge_toes_fingers(fg,W):
    return W
def tube_uv(nu,nv): pass
def cloth(o,proxy,pin,frames=40,mass=.02,bend=.5,tension=15,shrink=0.,gravity=1.,quality=6,selfc=False,press=0.,limit=.4):
    V0=co(o); E0=edges(o); L0=np.linalg.norm(V0[E0[:,0]]-V0[E0[:,1]],axis=1)
    vg=o.vertex_groups.new(name='pin'); 
    for i,p in enumerate(pin):
        if p>0.001: vg.add([i],float(p),'REPLACE')
    c=proxy.modifiers.get('Collision') or proxy.modifiers.new('Collision','COLLISION'); proxy.collision.thickness_outer=.004; proxy.collision.cloth_friction=8
    m=o.modifiers.new('cl','CLOTH'); s=m.settings; s.quality=quality; s.mass=mass*.1; s.tension_stiffness=tension; s.compression_stiffness=tension; s.shear_stiffness=tension/2; s.bending_stiffness=bend; s.air_damping=2
    s.vertex_group_mass='pin'; s.pin_stiffness=1; s.shrink_min=shrink; s.effector_weights.gravity=gravity
    if press: s.use_pressure=True; s.uniform_pressure_force=press
    m.collision_settings.distance_min=.004; m.collision_settings.collision_quality=3; m.collision_settings.use_self_collision=selfc; m.collision_settings.self_distance_min=.004
    m.point_cache.frame_start=1; m.point_cache.frame_end=frames
    sc=bpy.context.scene; sc.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    d=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(d); V=np.array([tuple(v.co) for v in e.data.vertices]); o.modifiers.clear(); o.vertex_groups.clear(); sc.frame_set(1)
    fin=np.isfinite(V).all(1); V=np.where(fin[:,None],V,V0); L=np.linalg.norm(V[E0[:,0]]-V[E0[:,1]],axis=1); bad=(~fin|(np.linalg.norm(V-V0,axis=1)>limit)).astype(float); np.maximum.at(bad,E0[L>2.2*L0+.004].ravel(),1.)
    if bad.any(): # a few vertices escaped: put their neighbourhood back where the cloth started
        print('cloth repaired',int(bad.sum()),'of',len(V))
        for _ in range(4): n_=bad.copy(); np.maximum.at(n_,E0[:,0],bad[E0[:,1]]); np.maximum.at(n_,E0[:,1],bad[E0[:,0]]); bad=n_
        b=np.minimum(lap(bad[:,None],E0,6)*1.3,1); b[bad>0]=1; V=V0*b+V*(1-b)
    setco(o,V); return V
def write(fg,path,keep):
    """Writes the fighter with covered body faces removed plus all garment parts, one primitive per material."""
    g=fg.g; j=json.loads(json.dumps(g.j)); out=bytearray(); bvs=[]; accs=[]
    def bv(data,target=None):
        while len(out)%4: out.append(0)
        bvs.append({'buffer':0,'byteOffset':len(out),'byteLength':len(data),**({'target':target} if target else {})}); out.extend(data); return len(bvs)-1
    def acc(a,t,ty,target,norm=False,mm=False):
        a=np.ascontiguousarray(a); d={'bufferView':bv(a.tobytes(),target),'componentType':{'uint8':5121,'uint16':5123,'uint32':5125,'float32':5126}[a.dtype.name],'count':len(a),'type':ty}
        if norm: d['normalized']=True
        if mm: d['min']=a.min(0).tolist(); d['max']=a.max(0).tolist()
        accs.append(d); return len(accs)-1
    sk=j['skins'][0] if len(j['skins'])==1 else j['skins'][j['nodes'][fg.mi]['skin']]
    ib=g.acc(sk['inverseBindMatrices']).astype(np.float32); sk['inverseBindMatrices']=acc(ib,0,'MAT4',None)
    for im in j.get('images',[]):
        b=g.j['bufferViews'][im['bufferView']]; o=b.get('byteOffset',0); im['bufferView']=bv(g.bin[o:o+b['byteLength']])
    prims=[]; mats=[json.loads(json.dumps(m)) for m in j['materials']]; NT=np.linalg.inv(fg.toW[:3,:3]).T
    def prim(P,N,UV,JO,WE,F,mi,C=None):
        P=(np.c_[P,np.ones(len(P))]@fg.toM.T)[:,:3].astype(np.float32); N=nm(N@fg.toW[:3,:3]).astype(np.float32)
        o=np.argsort(-WE,axis=1)[:,:4] if WE.shape[1]>4 else None
        if o is not None: JO=o; WE=np.take_along_axis(WE,o,1)
        WE=WE/WE.sum(1,keepdims=True); q=np.round(WE*255).astype(int); q[:,0]+=255-q.sum(1); JO=np.where(q>0,JO,0)
        at={'POSITION':acc(P,0,'VEC3',34962,mm=True),'NORMAL':acc(N,0,'VEC3',34962),'TEXCOORD_0':acc(UV.astype(np.float32),0,'VEC2',34962),'JOINTS_0':acc(JO.astype(np.uint8),0,'VEC4',34962),'WEIGHTS_0':acc(q.astype(np.uint8),0,'VEC4',34962,norm=True)}
        if C is not None: c=np.round(np.clip(C,0,1)*255).astype(np.uint8); at['COLOR_0']=acc(np.c_[c,c,c,np.full(len(c),255,np.uint8)],0,'VEC4',34962,norm=True)
        prims.append({'attributes':at,'indices':acc(F.astype(np.uint16 if len(P)<65536 else np.uint32).reshape(-1,1),0,'SCALAR',34963),'material':mi})
    for n,F in fg.F.items():
        if n=='body': F=F[keep[F].all(1)]
        if not len(F): continue
        u,inv=np.unique(F,return_inverse=True); prim(fg.P[u],fg.N[u],fg.UV[u],fg.JO[u],fg.WE[u],inv.reshape(-1,3),fg.mat[n])
    by={}
    for p in fg.parts: by.setdefault(p['mat'],[]).append(p)
    for n,ps in by.items():
        mats.append({'name':n,'pbrMetallicRoughness':{'metallicFactor':0,'roughnessFactor':.8},**({'doubleSided':True})}); off=0; A=[[] for _ in range(6)]
        for p in ps:
            for a,x in zip(A,[p['P'],p['N'],p['UV'],p['W'],p['F']+off,p['C']]): a.append(x)
            off+=len(p['P'])
        P,N,UV,W,F,C=[np.concatenate(a) for a in A]; prim(P,N,UV,None,W,F,len(mats)-1,C)
    j['materials']=mats; j['meshes'][j['nodes'][fg.mi]['mesh']]={'name':'fighter','primitives':prims}; j['accessors']=accs; j['bufferViews']=bvs; j.pop('animations',None)
    while len(out)%4: out.append(0)
    j['buffers']=[{'byteLength':len(out)}]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
    open(path,'wb').write(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(out),len(js),b'JSON')+js+struct.pack('<I4s',len(out),b'BIN\0')+bytes(out)); print('WROTE',path,len(out)//1024,'KB',{n:sum(len(p['F']) for p in ps) for n,ps in by.items()})
def bake_ao(fg,keep,rays=28,dist=.22):
    V=[];F=[];o=0
    for n in ('head','body'):
        f=fg.F[n]; f=f if n=='head' else f[keep[f].all(1)]; F+= [tuple(map(int,x)) for x in f+o]
    V+=[tuple(p) for p in fg.P]; o=len(V)
    for p in fg.parts: V+=[tuple(x) for x in p['P']]; F+=[tuple(map(int,x)) for x in p['F']+o]; o+=len(p['P'])
    t=BVHTree.FromPolygons(V,F); i=np.arange(rays)+.5; ph=i*2.399963; z=np.sqrt(1-i/rays); r=np.sqrt(1-z*z); H=np.c_[r*np.cos(ph),r*np.sin(ph),z]
    for p in fg.parts:
        P=p['P'];N=p['N'];E=np.concatenate([p['F'][:,[0,1]],p['F'][:,[1,2]]]); up=np.where(np.abs(N[:,2:])<.9,[[0,0,1.]],[[1.,0,0]]); T=nm(np.cross(up,N)); B=np.cross(N,T); C=np.zeros(len(P))
        for k in range(len(P)):
            s0=Vector(P[k]+N[k]*.003); D=H@np.array([T[k],B[k],N[k]]); hit=0
            for d in D:
                h=t.ray_cast(s0,Vector(d),dist)
                if h[0] is not None: hit+=1-(h[3]/dist)**.7
            C[k]=1-hit/rays
        p['C']=np.clip(lap(C[:,None],E,4)[:,0]*1.12,p.get('ao',.24),1)**1.2
