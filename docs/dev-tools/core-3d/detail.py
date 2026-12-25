import bpy, math, base64
original=bpy.context.window.scene
scene=bpy.data.scenes.new('JARVIS Detailed Core');bpy.context.window.scene=scene
scene.frame_end=240;scene.render.fps=30

def join(parts,name):
 bpy.ops.object.select_all(action='DESELECT')
 for o in parts:o.select_set(True)
 bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();o=bpy.context.object;o.name=name
 for p in o.data.polygons:p.use_smooth=True
 return o

def torus(radius,tube):
 bpy.ops.mesh.primitive_torus_add(major_segments=64,minor_segments=8,major_radius=radius,minor_radius=tube)
 return bpy.context.object
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=.38);bpy.context.object.name='Plasma'
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.48);bpy.context.object.name='Lattice'
for k in range(3):
 parts=[];lamps=[];r=.73+k*.22
 for i in range(24):
  a=i*math.tau/24
  bpy.ops.mesh.primitive_cube_add(size=1,location=(r*math.cos(a),r*math.sin(a),0))
  o=bpy.context.object;o.scale=(.12,.14,.07);o.rotation_euler.z=a
  bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
  bevel=o.modifiers.new('Machined edges','BEVEL');bevel.width=.018;bevel.segments=2;bpy.ops.object.modifier_apply(modifier=bevel.name);parts.append(o)
  bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=4,radius=.024,location=(r*math.cos(a),r*math.sin(a),.06));lamps.append(bpy.context.object)
 armor=join(parts,'Armor_'+str(k));lights=join(lamps,'Lamps_'+str(k))
 rails=join([torus(r-.09,.012),torus(r+.09,.012)],'Rails_'+str(k))
 root=bpy.data.objects.new('Orbit_'+str(k),None);scene.collection.objects.link(root)
 for o in [armor,lights,rails]:o.parent=root;o.matrix_parent_inverse=root.matrix_world.inverted()
 root.rotation_euler=(.6+k*.7,.35*k,.2*k);root.keyframe_insert(data_path='rotation_euler',frame=1);root.rotation_euler.z+=math.tau*(1 if k%2 else -1);root.keyframe_insert(data_path='rotation_euler',frame=240)
# Three intertwined energy coils, merged into one mesh.
coils=[]
for j in range(3):
 curve=bpy.data.curves.new('Coil','CURVE');curve.dimensions='3D';curve.bevel_depth=.012;curve.bevel_resolution=2
 spline=curve.splines.new('POLY');spline.points.add(191)
 for i,p in enumerate(spline.points):
  a=i/191*math.tau*3+j*math.tau/3;r=.53
  p.co=(r*math.cos(a),r*math.sin(a),(i/191-.5)*.8,1)
 o=bpy.data.objects.new('Coil',curve);scene.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');coils.append(bpy.context.object);o.select_set(False)
join(coils,'EnergyCoils')
scene.frame_set(1)
bpy.ops.export_scene.gltf(filepath='/tmp/jarvis-detailed.glb',use_active_scene=True,export_animations=True)
bpy.data.libraries.write('/tmp/jarvis-detailed.blend',{scene})
print('ASSET_GLB:'+base64.b64encode(open('/tmp/jarvis-detailed.glb','rb').read()).decode())
print('ASSET_BLEND:'+base64.b64encode(open('/tmp/jarvis-detailed.blend','rb').read()).decode())
bpy.context.window.scene=original
