"""The truth: Cycles draws the same place with the camera of a shot, wet ground and glass in it. To compare the game with.
blender -b out/O2/bake/proof.blend -P art/light/look.py -- --out out/O2/truth --shots wet,facade --samples 96 --offset 28.5 --width 1280"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Light, NITS, arguments, card, repeat  # noqa: E402

a = arguments()
s = card()
light = Light()
repeat(1)
light.set('both')
for m in bpy.data.materials:
    p = next((q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'), None) if m.node_tree else None
    if not p:
        continue
    if m.name in ('shopGlass', 'window'):
        n, l = m.node_tree.nodes, m.node_tree.links
        clear, mirror, mix, f = n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeBsdfGlossy'), n.new('ShaderNodeMixShader'), n.new('ShaderNodeFresnel')
        mirror.inputs['Roughness'].default_value = 0
        l.new(f.outputs[0], mix.inputs[0]); l.new(clear.outputs[0], mix.inputs[1]); l.new(mirror.outputs[0], mix.inputs[2])
        l.new(mix.outputs[0], next(q for q in n if q.type == 'OUTPUT_MATERIAL').inputs[0])
        continue
    p.inputs['Roughness'].default_value = 0.16 if m.name in ('road', 'pave', 'vault', 'kerb') else 0.4
s.cycles.samples = int(a.get('samples', 64))
s.cycles.use_denoising = True
s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = int(a.get('width', 1280)), int(a.get('width', 1280)) * 9 // 16, 100
s.view_settings.view_transform = 'AgX'
s.view_settings.exposure = math.log2(300 / 1e4 / NITS * 1.0)
s.render.image_settings.file_format = 'PNG'
shots = {q['name']: q for q in json.load(open(os.path.join(os.path.dirname(__file__), '../../tools/shots.json')))}
if 'file' in a:
    shots.update({q['name']: q for q in json.load(open(a['file']))})
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
s.collection.objects.link(cam)
s.camera = cam
for name in a.get('shots', 'wet,facade').split(','):
    q = shots[name]
    at = q['at'] - float(a.get('offset', 0))
    p, t = (Vector((v[0], at + v[2], v[1])) for v in (q['position'], q['target']))
    cam.location, cam.rotation_euler = p, (t - p).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens, cam.data.sensor_width, cam.data.clip_start = q['focalLengthMm'], 36, 0.05
    s.render.filepath = os.path.abspath(os.path.join(a.get('out', 'out/O2/truth'), name + '.png'))
    bpy.ops.render.render(write_still=True)
