import bpy,sys,numpy as np
# mont.py out size img...
out,sz,*f=sys.argv[sys.argv.index('--')+1:]; sz=int(sz); R=[]
for p in f:
    im=bpy.data.images.load(p); im.scale(sz,sz); a=np.zeros(sz*sz*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(sz,sz,4); R.append(a)
A=np.concatenate(R,1); im=bpy.data.images.new('o',A.shape[1],A.shape[0]); im.pixels.foreach_set(A.ravel()); im.file_format='JPEG'; im.filepath_raw=out; im.save()
