import sys;sys.path.insert(0,'@TOOLS@/bl')
from sculpts import *
from east_parts import S
def grad(f,V): return np.stack([(f(V+e)-f(V-e)) for e in np.eye(3)*.001],1)
def dump(n,f,lo,hi,h,t): V,F,_=WP.iso(f,lo,hi,h,t,name=n); G=grad(f,V); G/=np.linalg.norm(G,axis=1,keepdims=True)+1e-12; fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); F=F if (fn*G[F[:,0]]).sum()>0 else F[:,::-1]; np.savez(f'{S}/east/sculpt_{n}.npz',V=V,F=F,N=G)
dump('skull',skull,(-.10,-.13,-.14),(.10,.13,.13),.0030,1800)
