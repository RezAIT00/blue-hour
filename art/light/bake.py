"""Path traces the light of a piece into its light maps, light grid and round pictures, in two layers: `sky` and `lamps`.
blender -b <piece>.blend -P art/light/bake.py -- --out out/O2/bake/<piece> --minutes 2.5 [--samples 64] [--passes 2] [--only main,probes]
Works in small portions, keeps every one on disk and goes on where it stopped. Prints LEFT <n>; at 0 it is finished. Then pack.py."""
import json
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Light, NITS, arguments, card, repeat  # noqa: E402

began = time.time()
a = arguments()
out = os.path.abspath(a['out'])
os.makedirs(out, exist_ok=True)
minutes, samples, passes = float(a.get('minutes', 2.5)), int(a.get('samples', 64)), int(a.get('passes', 1))
s = card()
long = s.get('long', 0.0)  # a stretch that repeats
length = long or float(a.get('length', 143.4))
sizes = dict(q.split(':') for q in a.get('sizes', '').split(',') if q)  # map:texels, where the file does not say it itself

# ---- lamps that other files know: [x across, y ahead, z up, candela, kelvin, radius]
for i, (x, y, z, cd, k, r) in enumerate(json.load(open(a['lamps'])) if 'lamps' in a else []):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=r, location=(x, y, z))
    o = bpy.context.object
    o['nits'], o['kelvin'] = cd / (np.pi * r * r), k
    o.data.materials.append(bpy.data.materials.new('lamp'))
    # Its iron shade: without it the lamp lights the upper floors as brightly as the road, and they are blue in every photograph.
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=r * 1.75, radius2=r * 0.3, depth=r * 1.7, end_fill_type='NGON', location=(x, y, z + r * 0.88))
    shade = bpy.context.object
    shade.data.polygons.foreach_set('use_smooth', [False] * len(shade.data.polygons))
    low = [p.index for p in shade.data.polygons if p.normal.z < -0.9]  # open below
    import bmesh
    b = bmesh.new()
    b.from_mesh(shade.data)
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[b.faces[k] for k in low], context='FACES_ONLY')
    b.to_mesh(shade.data)
    b.free()
    shade.data.materials.append(bpy.data.materials.new('shade'))

# ---- one object for each light map
sets = {}
for o in s.objects:
    if o.type == 'MESH':
        if o.get('glass'):
            o.hide_render = True
        elif o.get('atlas'):
            sets.setdefault(o['atlas'], []).append(o)
for name, parts in sets.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    size = int(parts[0].get('atlasSize', sizes.get(name, 1024)))
    if len(parts) > 1:
        bpy.ops.object.join()
    parts[0]['size'] = size
    parts[0].name = 'atlas ' + name
    sets[name] = parts[0]
light = Light()
repeat(2)

# ---- the grid of light: six small faces at every point
NX, NY, NZ = 8, round(length / 2), 10
wide = float(a.get('front', 7.62)) - 0.42
step = length / NY
ROUNDS = round(length / 6)
points = np.array([(-wide + 2 * wide * i / (NX - 1), (j + 0.5) * step, 0.12 + 20 * (k / (NZ - 1)) ** 2) for k in range(NZ) for j in range(NY) for i in range(NX)])
axes = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)], float)
W = NX * NY
H = NZ * 6
v, f, uv = [], [], []
for side, n in enumerate(axes):
    p = np.roll(np.abs(n), 1)
    q = np.cross(n, p)
    for i, c in enumerate(points):
        k = len(v)
        v += [tuple(c + n * 0.01 + 0.002 * (x * p + y * q)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f.append((k, k + 1, k + 2, k + 3))
        x, y = i % W, i // W + NZ * side
        uv += [((x + dx) / W, (y + dy) / H) for dx, dy in ((0.02, 0.02), (0.98, 0.02), (0.98, 0.98), (0.02, 0.98))]
mesh = bpy.data.meshes.new('grid')
mesh.from_pydata(v, [], f)
mesh.uv_layers.new(name='UV2').data.foreach_set('uv', np.array(uv).ravel())
grid = bpy.data.objects.new('grid', mesh)
s.collection.objects.link(grid)
for key in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
    setattr(grid, 'visible_' + key, False)
mesh.materials.append(bpy.data.materials.new('grid'))
mesh.materials[0].use_nodes = True

targets = {}


def image_for(name, o, w, h):
    """The picture that is baked, active in every material of the object. Materials belong to one object only."""
    im = bpy.data.images.new('bake ' + name, w, h, float_buffer=True, is_data=True, alpha=True)
    own = {}
    for slot in o.material_slots:
        m = slot.material
        if m not in own:
            c = own[m] = m.copy()
            n = c.node_tree.nodes
            base = next((q.inputs['Base Color'] for q in n if q.type == 'BSDF_PRINCIPLED'), None)
            colour = tuple(base.default_value) if base else (0.8, 0.8, 0.8, 1)
            painted = base.links[0].from_node.layer_name if base and base.is_linked and base.links[0].from_node.type == 'VERTEX_COLOR' else None
            n.clear()
            d, mo, t = n.new('ShaderNodeBsdfDiffuse'), n.new('ShaderNodeOutputMaterial'), n.new('ShaderNodeTexImage')
            wet = 0.55 if any(m.name.startswith(k) for k in ('road', 'pave', 'kerb', 'vault', 'cg_')) else 1
            d.inputs[0].default_value = tuple(q * wet for q in colour[:3]) + (1,)
            if painted is not None:
                v_ = n.new('ShaderNodeVertexColor')
                v_.layer_name = painted
                c.node_tree.links.new(v_.outputs[0], d.inputs[0])
            c.node_tree.links.new(d.outputs[0], mo.inputs[0])
            t.image = im
            n.active = t
        slot.material = own[m]
    return im


jobs = []
for name, o in {**sets, 'grid': grid}.items():
    size = (W, H) if name == 'grid' else (o['size'],) * 2
    targets[name] = (o, image_for(name, o, *size), size)
    for p in range(passes):
        for layer in ('sky', 'lamps'):
            jobs.append((name, layer, p))
json.dump({'long': length, 'repeats': bool(long), 'nx': NX, 'ny': NY, 'nz': NZ, 'wide': wide, 'samples': samples, 'passes': passes, 'atlases': {k: o['size'] for k, o in sets.items()},
           'rounds': [[0.0, (j + 0.5) * length / ROUNDS, 2.4] for j in range(ROUNDS)]}, open(os.path.join(out, 'info.json'), 'w'))
jobs += [('round%d' % j, layer, 0) for j in range(ROUNDS) for layer in ('sky', 'lamps')]
only = a.get('only', '').split(',') if a.get('only') else None
jobs = [j for j in jobs if (not only or any(j[0].startswith(k) for k in only))]
file = lambda j: os.path.join(out, '%s.%s.%d.npy' % j)
left = [j for j in jobs if not os.path.exists(file(j))]
print(f'READY after {time.time() - began:.1f} s, {len(left)} of {len(jobs)} portions to do', flush=True)

cam = bpy.data.objects.new('round', bpy.data.cameras.new('round'))
s.collection.objects.link(cam)
s.camera = cam
cam.data.type = 'PANO'
(cam.data if hasattr(cam.data, 'panorama_type') else cam.data.cycles).panorama_type = 'EQUIRECTANGULAR'
cam.data.clip_start = 0.02
cam.rotation_euler = (np.pi / 2, 0, -np.pi / 2)  # looks along +x: then the picture lies like the sky's
s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 512, 256, 100
s.render.image_settings.file_format = 'OPEN_EXR'
s.render.image_settings.color_mode = 'RGB'
s.render.image_settings.color_depth = '16'

longest = 0
done = 0
for job in left:
    if time.time() - began + longest * 1.15 > minutes * 60:
        break
    t0 = time.time()
    name, layer, p = job
    light.set(layer)
    s.cycles.seed = p * 7 + (3 if layer == 'sky' else 0)
    if name.startswith('round'):
        cam.location = json.load(open(os.path.join(out, 'info.json')))['rounds'][int(name[5:])]
        s.cycles.samples, s.cycles.use_denoising = 256, True
        s.render.filepath = os.path.join(out, 'round.exr')
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(s.render.filepath, check_existing=False)
        im.colorspace_settings.is_data = True
        px = np.empty(512 * 256 * 4, np.float32)
        im.pixels.foreach_get(px)
        bpy.data.images.remove(im)
        px = px.reshape(256, 512, 4)[..., :3]
    else:
        o, im, (w, h) = targets[name]
        blank = np.full(w * h * 4, -1, np.float32)
        im.pixels.foreach_set(blank)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        o.data.uv_layers.active = o.data.uv_layers['UV2']
        s.cycles.samples, s.cycles.use_denoising = (2048 if name == 'grid' else samples), False
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=False)
        im.pixels.foreach_get(blank)
        px = blank.reshape(h, w, 4)[..., :3]
        px = np.where(px < 0, px, px * np.pi)  # Cycles gives light / pi
    np.save(file(job)[:-4] + '.part.npy', (np.where(px < 0, -1, px / NITS / 1e4)).astype(np.float32))
    os.replace(file(job)[:-4] + '.part.npy', file(job))
    spent = time.time() - t0
    longest = max(longest, spent)
    done += 1
    print(f'DONE {name} {layer} {p} in {spent:.1f} s, mean {px[px > 0].mean() if (px > 0).any() else 0:.4f}', flush=True)
print('LEFT', len(left) - done, flush=True)
