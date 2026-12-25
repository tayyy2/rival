import numpy as np
def ico(sub):
    p=(1+5**.5)/2; V=[(-1,p,0),(1,p,0),(-1,-p,0),(1,-p,0),(0,-1,p),(0,1,p),(0,-1,-p),(0,1,-p),(p,0,-1),(p,0,1),(-p,0,-1),(-p,0,1)]; F=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]; V=[np.array(v)/np.linalg.norm(v) for v in V]
    for _ in range(sub):
        C={};G=[]
        def mid(a,b):
            k=(min(a,b),max(a,b))
            if k not in C: m=V[a]+V[b]; V.append(m/np.linalg.norm(m)); C[k]=len(V)-1
            return C[k]
        for a,b,c in F: x,y,z=mid(a,b),mid(b,c),mid(c,a); G+=[(a,x,z),(b,y,x),(c,z,y),(x,y,z)]
        F=G
    return np.array(V),np.array(F)
_I={}
def crag(half,seed,planes=16,sub=2,rough=.0,box=.0):
    """Broken rock: a sphere cut by random planes. Returns triangles (n,3,3), flat normals."""
    if sub not in _I: _I[sub]=ico(sub)
    D,F=_I[sub]; rs=np.random.RandomState(seed); N=rs.randn(planes,3); N/=np.linalg.norm(N,axis=1,keepdims=True); h=rs.uniform(.72,1.,planes)
    if box: N=np.r_[N*1.,np.eye(3),-np.eye(3)]; h=np.r_[h*1.18,np.full(6,box)]
    q=D@N.T; r=np.where(q>1e-3,h/np.maximum(q,1e-3),9).min(1); r=np.minimum(r,1.25); V=D*r[:,None]*np.asarray(half,float); T=V[F]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); a=np.linalg.norm(n,axis=1); k=a>1e-12; return T[k],n[k]/a[k,None]
def crystal(L,r,seed,n=6,tip=.30,base=.0):
    """Six-sided crystal standing on the origin along +z."""
    rs=np.random.RandomState(seed); a=(np.arange(n)+rs.uniform(-.18,.18,n))/n*2*np.pi; R=lambda k,z:np.stack([np.cos(a)*r*k,np.sin(a)*r*k,np.full(n,z)+0*a],1); A=R(.78,base); B=R(1.,L*(1-tip)); B[:,2]+=rs.uniform(-.10,.10,n)*L*tip*1.5; top=np.array([rs.uniform(-.25,.25)*r,rs.uniform(-.25,.25)*r,L]); T=[]
    for i in range(n): j=(i+1)%n; T+=[(A[i],A[j],B[j]),(A[i],B[j],B[i]),(B[i],B[j],top)]
    T=np.array(T); q=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); return T,q/np.linalg.norm(q,axis=1,keepdims=True)
def frame(d,up=(0,0,1)):
    d=np.asarray(d,float); d=d/np.linalg.norm(d); u=np.asarray(up,float); u=u if abs(u@d)<.95 else np.array([1.,0,0]); x=np.cross(u,d); x/=np.linalg.norm(x); return np.stack([x,np.cross(d,x),d],1)
def tribox(T,N,s=1.):
    ax=np.abs(N).argmax(1); uv=np.zeros((len(T),3,2))
    for k,(a,b) in enumerate(((1,2),(0,2),(0,1))): m=ax==k; uv[m,:,0]=T[m][:,:,a]*s; uv[m,:,1]=T[m][:,:,b]*s
    return uv
