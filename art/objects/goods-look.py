"""Blender 5.3, --background --factory-startup, through the GPU queue."""
from pathlib import Path
import bpy
from mathutils import Vector

root=Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.render.resolution_x=1760
scene.render.resolution_y=840
scene.render.resolution_percentage=100
world=bpy.data.worlds.new("Studio")
world.color=(.21,.21,.21)
scene.world=world
bpy.ops.mesh.primitive_plane_add(size=40, location=(0,0,0))
mat=bpy.data.materials.new('Clay')
mat.diffuse_color=(.147,.136,.12,1)
bpy.context.object.data.materials.append(mat)
names=['books','cloth','shoes','bottles','plant','chair','lamp']
for name,x,y in zip(names,[-.995,-.552,-.152,.217,.779,-.37,.193],[-.282,-.307,-.384,-.264,-.312,.31,.294]):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(root/'art'/'objects'/'goods'/(name+'.glb')))
    objects=[o for o in bpy.context.selected_objects if o.type=='MESH']
    assert len(objects)==1
    geo=objects[0]
    assert len(geo.data.polygons)<400
    assert min((geo.matrix_world@v.co).z for v in geo.data.vertices)>-.0001
    geo.location.x+=x
    geo.location.y+=y
    print(name,geo.dimensions[:])
def point(obj,target): obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(1.9,-7,3.12))
scene.camera=bpy.context.object
point(scene.camera,(-.055,0,.39))
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=3.09
for power,at,colour in [(264,(-1.8,-2.1,3.5),(1.,.78,.58)),(145,(2.3,1.2,2.9),(.65,.79,1.))]:
    bpy.ops.object.light_add(type='AREA',location=at)
    lamp=bpy.context.object
    lamp.data.energy=power
    lamp.data.color=colour
    lamp.data.size=2.4
    point(lamp,(0,0,.18))
scene.render.filepath=str(root/'out'/'S2'/'goods02.png')
bpy.ops.render.render(write_still=True)
