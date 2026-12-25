import sys;sys.path.insert(0,'@TOOLS@/bl')
import time,traceback;t0=time.time()
from east_parts import *
import looks_elem as looks_new
a=sys.argv[sys.argv.index('--')+1:]
for c in a:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    try: getattr(looks_new,c)(); print('MADE',c,round(time.time()-t0,1))
    except Exception: traceback.print_exc()
