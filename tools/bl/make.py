import sys;sys.path.insert(0,'@TOOLS@/bl')
import time;t0=time.time()
from suit import *
import looks
for c in sys.argv[sys.argv.index('--')+1:]:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    getattr(looks,c)(); print('MADE',c,round(time.time()-t0,1))
