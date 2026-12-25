import bpy,sys,math
from mathutils import Vector
S,out,parts,scale,cz=sys.argv[-5:]
sc=bpy.context.scene
for o in bpy.data.objects:
    if parts!='all': o.hide_render=not(o.name in parts.split(','))
sc.render.engine='BLENDER_WORKBENCH'
sc.display.shading.light='STUDIO';sc.display.shading.color_type='TEXTURE';sc.display.shading.show_cavity=True
sc.render.resolution_x=900;sc.render.resolution_y=1000;sc.render.film_transparent=False
cam=bpy.data.objects.new('C',bpy.data.cameras.new('C'));sc.collection.objects.link(cam);sc.camera=cam
cam.data.type='ORTHO';cam.data.ortho_scale=float(scale)
for n,a in [('f',0),('s',90),('b',180)]:
    r=math.radians(a);cam.location=(20*math.sin(r),-20*math.cos(r),float(cz));cam.rotation_euler=(math.pi/2,0,r)
    sc.render.filepath=out+'_'+n+'.png';bpy.ops.render.render(write_still=True)
