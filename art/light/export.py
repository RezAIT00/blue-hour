"""The shapes of the proof as the game loads them, and what each paint is made of.
blender -b out/O2/bake/proof.blend -P art/light/export.py -- --out public/light/proof"""
import json
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import arguments  # noqa: E402

out = os.path.abspath(arguments()['out'])
os.makedirs(out, exist_ok=True)
for o in bpy.data.objects:
    for key in list(o.keys()):
        if key not in ('atlas', 'glass', 'ground'):
            del o[key]
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'street.glb'), export_format='GLB', export_extras=True, export_yup=True, export_apply=False, export_normals=True, export_texcoords=True, export_materials='EXPORT', export_animations=False, export_cameras=False, export_lights=False)
print('street.glb', os.path.getsize(os.path.join(out, 'street.glb')) / 1e6, 'MB')
