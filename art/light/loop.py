"""Path traces the whole loop of the game (canalGrand, grand, broomeSpring, spring) as scene.mjs found it, in two layers, `sky` and `lamps`.
blender -b --factory-startup -P art/light/loop.py -- --in out/O2/bake/loop --out out/O2/bake/loop --minutes 2.4 [--samples 96] [--things 1] [--only field,round,map]
What comes out: a field of light (a small cube every 25 cm along, 30 cm up, in slices that stand close together at the fronts), light maps, round pictures.
Small portions, each kept on disk; goes on where it stopped. Prints LEFT <n>. Then looppack.py."""
import json
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import Light, NITS, arguments, card, kelvin  # noqa: E402

began = time.time()
a = arguments()
out = os.path.abspath(a['out'])
os.makedirs(out, exist_ok=True)
minutes, samples = float(a.get('minutes', 2.4)), int(a.get('samples', 96))
told = json.load(open(a['in'] + '.json'))
raw = open(a['in'] + '.bin', 'rb').read()
LONG = told['long']
s = card()
for o in list(s.objects):
    bpy.data.objects.remove(o)
take = lambda q, kind, wide: np.frombuffer(raw, kind, q[1], q[0]).reshape(-1, wide)

# What the plain colour of each stuff is, where the game puts a picture or a tint on it (linear).
BASE = {'block': (0.15 * 0.55,) * 3, 'kerb': (0.3 * 0.55,) * 3, 'pavement': (0.26 * 0.55,) * 3, 'asphalt': (0.092 * 0.55,) * 3, 'glass': (0.02, 0.022, 0.022), 'brass': (0.5, 0.36, 0.16), 'castIron': (0.42, 0.4, 0.36), 'stone': (0.33, 0.31, 0.28)}


SHEETS = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'out', 'O3', 'rooms', 'png')


def matter(name, glow, flat=None, sheet=None):
    """Diffuse from the corner colours, or shining with them. `flat`: one colour for all. `sheet`: one of O3's pictures of finished rooms."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, links = m.node_tree.nodes, m.node_tree.links
    n.clear()
    mo = n.new('ShaderNodeOutputMaterial')
    e = n.new('ShaderNodeEmission' if glow else 'ShaderNodeBsdfDiffuse')
    if sheet:
        c = n.new('ShaderNodeTexImage')
        c.image = bpy.data.images.load(os.path.join(SHEETS, sheet + '.png'), check_existing=True)
        links.new(c.outputs[0], e.inputs[0])
    elif flat is None:
        c = n.new('ShaderNodeVertexColor')
        c.layer_name = 'paint'
        links.new(c.outputs[0], e.inputs[0])
    else:
        e.inputs[0].default_value = (*flat, 1)
    links.new(e.outputs[0], mo.inputs[0])
    return m, e


def shape(name, points, tris, colour=None, uv=None):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(points))
    me.vertices.foreach_set('co', points.astype(np.float32).ravel())
    me.loops.add(tris.size)
    me.loops.foreach_set('vertex_index', tris.astype(np.int32).ravel())
    n = tris.shape[1]
    me.polygons.add(len(tris))
    me.polygons.foreach_set('loop_start', np.arange(0, tris.size, n, dtype=np.int32))
    me.update(calc_edges=True)
    if colour is not None:
        c = np.ones((len(points), 4), np.float32)
        c[:, :3] = colour
        me.attributes.new('paint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c.ravel())
    if uv is not None:
        me.uv_layers.new(name='UV2').data.foreach_set('uv', uv[tris.ravel()].astype(np.float32).ravel())
    o = bpy.data.objects.new(name, me)
    s.collection.objects.link(o)
    return o


glowing, solids, maps = [], [], {}
for k, q in enumerate(told['meshes']):
    if q['id'] == 'shopGlass':
        continue  # clear panes let light through as if they were not there
    p, c, i = take(q['p'], np.float32, 3), take(q['c'], np.float32, 3), take(q['i'], np.uint32, 3)
    name = f"{q['piece']} {q['name']} {k}"
    if q.get('sheet'):
        o = shape(name, p, i, None, take(q['u'], np.float32, 2))
        m, e = matter(name, True, sheet=q['sheet'])
        e['times'], e['room'] = float(q['nits']), 1
        glowing.append(e)
    elif q.get('nits') is not None:
        c = c * q['nits'] if q['room'] else np.broadcast_to(kelvin(q.get('kelvin') or 2900) * q['nits'], p.shape)
        o = shape(name, p, i, c)
        m, e = matter(name, True)
        e['room'] = int(bool(q['room']))
        glowing.append(e)
    else:
        base = BASE.get(q['id'], (0.8,) * 3)
        if q['painted']:
            c = c * 0.9
        else:
            c = c * np.array(base)
        if q['id'] == 'glass':
            c = np.broadcast_to(base, p.shape)
        o = shape(name, p, i, np.clip(c, 0, 0.88), take(q['l'], np.float32, 2) if 'l' in q else None)
        m, _ = matter(name, False)
        solids.append(o)
        if 'l' in q:
            # What lies on the road has the same place in its map as the road beneath it: baked by itself, and laid over it by looppack.py.
            maps.setdefault(q['atlas'] + ('+' if q['name'] == 'crossroad' else ''), []).append(o)
    o.data.materials.append(m)

if int(a.get('things', 0)):
    pts, quads = [], []
    from mathutils import Matrix, Quaternion, Vector
    for t in told['things']:
        x, y, z = t['at']
        qx, qy, qz, qw = t['turn']
        turn = Matrix.Rotation(t['yaw'], 3, 'Y') @ Quaternion((qw, qx, qy, qz)).to_matrix()
        mid = Matrix.Rotation(t['yaw'], 3, 'Y') @ Vector(t['a'])
        n = len(pts)
        for sx, sy, sz in ((-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)):
            w = mid + turn @ Vector((sx * t['b'][0], sy * t['b'][1], sz * t['b'][2]))
            pts.append((x + w.x, y - w.z, z + w.y))
        quads += [tuple(n + q for q in f) for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3))]
    if pts:
        o = shape('things', np.array(pts), np.array(quads))
        o.data.materials.append(matter('things', False, (0.08, 0.085, 0.09))[0])
        o.visible_camera = False  # they throw their shadow, but nobody sees boxes in a mirror

# Street lamps: a glowing ball under an iron shade that is open below.
for x, y, z, cd, k, r in told['lamps']:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=r, location=(x, y, z))
    o = bpy.context.object
    m, e = matter('lamp', True, tuple(kelvin(k) * cd / (np.pi * r * r) / 1000))
    e['times'] = 1000.0
    glowing.append(e)
    o.data.materials.append(m)
    n = 32
    ring = lambda q, h: [(x + q * np.cos(2 * np.pi * i / n), y + q * np.sin(2 * np.pi * i / n), h) for i in range(n)]
    low, high = z + r * 0.03, z + r * 1.73
    pts = np.array(ring(r * 1.75, low) + ring(r * 0.3, high))
    quads = np.array([(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + 0, n + 8, n + 16, n + 24)])
    shape('shade', pts, quads).data.materials.append(matter('shade', False, (0.3, 0.3, 0.3))[0])

light = Light()  # the sky
# What rooms throw on the street against how bright one sees them. They are as bright as the film can still show, real ones are two to four times brighter:
# with 1 the pavement before a lit shop lay in the dark. In mirrors and panes they stay as they are seen.
SPILL = float(a.get('spill', 2.2))


def lamps(spill):
    light.lamps = [(e, e.get('times', 1.0) * NITS * (spill if e.get('room') else 1)) for e in glowing]


lamps(1)

# The street is a ring: it is its own neighbour.
for o in [o for o in s.objects if o.type == 'MESH']:
    for k in (-1, 1):
        c = o.copy()
        c.location.y += k * LONG
        s.collection.objects.link(c)

# ---- the maps
for name, parts in list(maps.items()):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    maps[name] = parts[0]

# ---- the field: six sides, in one picture each. A slice is `up` rows high, a row is a strip along the whole street.
ALONG, UP = 1280, 72
SLICES = [0.8, 2.6, 4.2, 5.4, 6.3, 6.8, 7.15, 7.42, 7.75, 8.1, 8.6]
XS = np.array([-v for v in SLICES[::-1]] + SLICES)
STEP = 0.3
ZS = 0.08 + STEP * np.arange(UP)
W, H = ALONG, UP * len(XS)
fields = {}
e = 0.01
for side, n in enumerate(((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1))):
    S, K = (q.ravel() for q in np.meshgrid(np.arange(len(XS)), np.arange(UP), indexing='ij'))
    if n[1]:  # upright strips that look along the street
        S, J = (q.ravel() for q in np.meshgrid(np.arange(len(XS)), np.arange(ALONG), indexing='ij'))
        x, y = XS[S], (J + 0.5) * LONG / ALONG
        z0, z1 = ZS[0] - STEP / 2, ZS[-1] + STEP / 2
        c = [np.stack([x + dx * e, y, np.full_like(x, z)], 1) for dx, z in ((-1, z0), (1, z0), (1, z1), (-1, z1))]
        t = [np.stack([(J + du) / W, (S + dv) * UP / H], 1) for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1))]
        flip = n[1] > 0
    else:
        x, z = XS[S], ZS[K]
        d = (0, e) if n[0] else (e, 0)
        c = [np.stack([x + q * d[0], np.full_like(x, y), z + q * d[1]], 1) for y, q in ((0, -1), (LONG, -1), (LONG, 1), (0, 1))]
        t = [np.stack([np.full(len(S), u), (S * UP + K + dv) / H], 1) for u, dv in ((0, 0), (1, 0), (1, 1), (0, 1))]
        flip = (n[0] < 0) if n[0] else (n[2] > 0)
    v = np.stack(c, 1).reshape(-1, 3)
    uv = np.stack(t, 1).reshape(-1, 2)
    f = np.arange(len(v)).reshape(-1, 4)
    if flip:
        f = f[:, ::-1]
    o = shape(f'field{side}', v, f, None, uv)
    got = np.zeros(3)
    got[:] = o.data.polygons[0].normal
    assert np.allclose(got, n, atol=1e-3), (side, n, got)
    for key in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'):
        setattr(o, 'visible_' + key, False)
    o.data.materials.append(matter(f'field{side}', False, (0.8,) * 3)[0])
    fields[f'field{side}'] = o

SIZES = dict((k, int(v)) for k, v in (q.split(':') for q in a.get('sizes', 'cg:2048,cg_28:2048,bs:2048,bs_72:2048').split(',')))
targets = {}
for name, o in {**fields, **maps}.items():
    w, h = (W, H) if name.startswith('field') else (SIZES[name.rstrip('+')],) * 2
    im = bpy.data.images.new('bake ' + name, w, h, float_buffer=True, is_data=True, alpha=True)
    for slot in o.material_slots:
        t = slot.material.node_tree.nodes
        q = t.new('ShaderNodeTexImage')
        q.image = im
        t.active = q
    targets[name] = (o, im, w, h)

ROUNDS = round(LONG / 8)
# Both rows of houses seen straight on, for what glass, paint and metal mirror: 8 tiles of 512 x 320, 78 mm a pixel.
TILES, TILE = 8, (512, 320)
where = [[0.0, (j + 0.5) * LONG / ROUNDS, 2.4] for j in range(ROUNDS)]
json.dump({'long': LONG, 'along': ALONG, 'up': UP, 'step': STEP, 'low': float(ZS[0]), 'slices': SLICES, 'rounds': where, 'maps': {k: SIZES[k] for k in maps if k[-1] != '+'}, 'order': told['order']}, open(os.path.join(out, 'info.json'), 'w'))
jobs = [(f, 'inside') for f in fields] + [(n, layer) for n in [*fields, *maps] for layer in ('sky', 'lamps')] + [('round%d' % j, layer) for j in range(ROUNDS) for layer in ('sky', 'lamps')] + [(f'front{side}{j}', layer) for side in 'RL' for j in range(TILES) for layer in ('sky', 'lamps')]
only = tuple(a['only'].split(',')) if a.get('only') else None
if only:
    jobs = [j for j in jobs if (j[0] if j[0].startswith(('field', 'round', 'front')) else 'map').startswith(only)]
file = lambda j: os.path.join(out, '%s.%s.npy' % j)
left = [j for j in jobs if not os.path.exists(file(j))]
print(f'READY after {time.time() - began:.1f} s, {len(left)} of {len(jobs)} portions to do', flush=True)

cam = bpy.data.objects.new('round', bpy.data.cameras.new('round'))
s.collection.objects.link(cam)
s.camera = cam
cam.data.type = 'PANO'
(cam.data if hasattr(cam.data, 'panorama_type') else cam.data.cycles).panorama_type = 'EQUIRECTANGULAR'
cam.data.clip_start = 0.02
s.render.resolution_percentage = 100
s.render.image_settings.file_format = 'OPEN_EXR'
s.render.image_settings.color_mode = 'RGBA'
s.render.image_settings.color_depth = '16'

# Which points of the field lie in a wall: everything shines backwards, and only there one sees the backs of things.
back = bpy.data.materials.new('back')
back.use_nodes = True
n_ = back.node_tree.nodes
n_.clear()
g_, e_, o_ = n_.new('ShaderNodeNewGeometry'), n_.new('ShaderNodeEmission'), n_.new('ShaderNodeOutputMaterial')
back.node_tree.links.new(g_.outputs['Backfacing'], e_.inputs[1])
back.node_tree.links.new(e_.outputs[0], o_.inputs[0])
dressed = [(slot, slot.material) for o in s.objects if o.type == 'MESH' and o.name.split('.')[0] not in fields for slot in o.material_slots]


def bake(name, count):
    o, im, w, h = targets[name]
    px = np.full(w * h * 4, -1, np.float32)
    im.pixels.foreach_set(px)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    s.cycles.samples, s.cycles.use_denoising = count, False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=False)
    im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[..., :3]
    return np.where(px < 0, -1, px * np.pi)


longest, done = 0, 0
for job in left:
    if time.time() - began + longest * 1.15 > minutes * 60:
        break
    t0 = time.time()
    name, layer = job
    s.cycles.seed = 3 if layer == 'sky' else 11
    if layer == 'inside':
        light.set('lamps')
        for slot, _ in dressed:
            slot.material = back
        bounces, s.cycles.max_bounces = s.cycles.max_bounces, 0
        px = bake(name, 24)[..., :1] / np.pi
        s.cycles.max_bounces = bounces
        for slot, m in dressed:
            slot.material = m
    else:
        lamps(1 if name.startswith(('round', 'front')) else SPILL)
        light.set(layer)
        if name.startswith(('round', 'front')):
            front = name.startswith('front')
            if front:
                right, wide, j = name[5] == 'R', LONG / TILES, int(name[6:])
                cam.location, cam.rotation_euler = (0, (j + 0.5) * wide, wide * TILE[1] / TILE[0] / 2), (np.pi / 2, 0, -np.pi / 2 if right else np.pi / 2)
                cam.data.type, cam.data.ortho_scale = 'ORTHO', wide
                size = TILE
            else:
                cam.location, cam.rotation_euler, cam.data.type, size = where[int(name[5:])], (np.pi / 2, 0, -np.pi / 2), 'PANO', (512, 256)
            s.render.resolution_x, s.render.resolution_y = size
            s.render.film_transparent = front  # above the roofs it is empty
            s.cycles.samples, s.cycles.use_denoising = 256, True
            s.render.filepath = os.path.join(out, 'round.exr')
            bpy.ops.render.render(write_still=True)
            im = bpy.data.images.load(s.render.filepath, check_existing=False)
            im.colorspace_settings.is_data = True
            px = np.empty(size[0] * size[1] * 4, np.float32)
            im.pixels.foreach_get(px)
            bpy.data.images.remove(im)
            px = px.reshape(size[1], size[0], 4)
            px = np.where(front & (px[..., 3:] < 0.5), 0, np.maximum(px[..., :3] / NITS / 1e4, 4e-6 if front else 0))
            if front and right:
                px = px[:, ::-1]  # along the street from left to right
        else:
            px = bake(name, samples)
            px = np.where(px < 0, -1, px / NITS / 1e4)
    np.save(file(job)[:-4] + '.part.npy', px.astype(np.float32))
    os.replace(file(job)[:-4] + '.part.npy', file(job))
    spent = time.time() - t0
    longest = max(longest, spent)
    done += 1
    print(f'DONE {name} {layer} in {spent:.1f} s, mean {px[px > 0].mean() if (px > 0).any() else 0:.5f}, empty {(px[..., 0] < 0).mean():.2f}', flush=True)
print('LEFT', len(left) - done, flush=True)
