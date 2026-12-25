import sys;sys.path.insert(0,'@TOOLS@/bl')
import time;t0=time.time()
from west_parts import *
import looks_west
for c in sys.argv[sys.argv.index('--')+1:]:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    getattr(looks_west,c)(); print('MADE',c,round(time.time()-t0,1))
