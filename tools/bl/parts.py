import bpy,bmesh,os,sys
from mathutils import Vector
S=sys.argv[-1]
for n in ['color','metalness','nmap','rough']:
    im=bpy.data.images['armor_default_%s.png'%n]; im.filepath_raw=S+'/bl/arm_%s.png'%n; im.file_format='PNG'; im.save()
o=bpy.data.objects['Group61487']
for x in list(bpy.data.objects):
    if x!=o: bpy.data.objects.remove(x)
print('MAT',o.matrix_world)
bpy.context.view_layer.objects.active=o; o.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0004)
bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
import colorsys
obs=sorted(bpy.data.objects,key=lambda o:-len(o.data.vertices))
for i,o in enumerate(obs):
    vs=[o.matrix_world@v.co for v in o.data.vertices]
    lo=[min(v[k] for v in vs) for k in range(3)];hi=[max(v[k] for v in vs) for k in range(3)]
    o.name='P%02d'%i
    print('P%02d'%i,len(vs),len(o.data.polygons),'x %.2f..%.2f y %.2f..%.2f z %.2f..%.2f'%(lo[0],hi[0],lo[1],hi[1],lo[2],hi[2]))
bpy.ops.wm.save_as_mainfile(filepath=S+'/bl/parts.blend')
