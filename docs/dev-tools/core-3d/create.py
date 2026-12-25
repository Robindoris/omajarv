import bpy, math, json
original=bpy.context.window.scene
scene=bpy.data.scenes.new('JARVIS Interactive Core')
bpy.context.window.scene=scene
scene.frame_end=240
scene.render.fps=30
mat=bpy.data.materials.new('Core emission'); mat.diffuse_color=(0.2,0.8,1,1)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=.55)
bpy.context.object.name='Nucleus'
bpy.context.object.data.materials.append(mat)
for i in range(3):
 bpy.ops.mesh.primitive_torus_add(major_segments=64,minor_segments=8,major_radius=.85+i*.25,minor_radius=.035)
 o=bpy.context.object;o.name='Orbit_'+str(i);o.rotation_euler=(math.pi/3*i,.4*i,0);o.data.materials.append(mat)
 o.keyframe_insert(data_path='rotation_euler',frame=1)
 o.rotation_euler.z=math.tau*(1 if i%2 else -1)
 o.keyframe_insert(data_path='rotation_euler',frame=240)
scene.frame_set(1)
# Export only the new scene, retaining the user's original scene and file.
bpy.ops.export_scene.gltf(filepath='/home/h3man/.local/share/omarchy-jarvis/workspace/reactor-3d/core.glb',use_active_scene=True,export_animations=True)
bpy.data.libraries.write('/home/h3man/.local/share/omarchy-jarvis/workspace/reactor-3d/core.blend',{scene})
bpy.context.window.scene=original
print('Core scene and animated GLB exported.')
