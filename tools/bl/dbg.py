import sys;sys.path.insert(0,'@TOOLS@/bl')
import looks_elem as L
from looks_elem import *
def fin(s):
    for q in ((0,1.42),(.04,1.42),(0,1.45),(.03,1.40)):
        o=[]
        for p in s.f.parts:
            t=BVHTree.FromPolygons([tuple(v) for v in p['P']],[tuple(map(int,f)) for f in p['F']]); h=t.ray_cast(Vector((q[0],-.6,q[1])),Vector((0,1,0)),.6)
            if h[0]: o.append((round(h[0][1],3),p['mat'],p.get('src','add')))
        h=s.ptree.ray_cast(Vector((q[0],-.6,q[1])),Vector((0,1,0)),1); print('DBG',q,'body',h[0] and round(h[0][1],3),sorted(o)[:4])
God.finish=fin; L.raijin()
