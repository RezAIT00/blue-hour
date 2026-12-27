"""blender -b --factory-startup -P art/street/proof.py     (through the queue)
Writes art/street/bake/proof.blend: front of 28-30 Greene (atlas cg_28), ground of the block (atlas cg_ground), all other houses as blockers.
Axes as in D1: x right, y ahead, z up, origin at the start of the block in the middle of the road. Owner: O3."""
import json, os, sys, time
import bpy, numpy as np
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); root = os.path.dirname(os.path.dirname(here))
import build
from patches import lin
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene; scene.unit_settings.system = 'METRIC'
blender = lambda p: np.stack([build.FRONT - p[:, 2], build.AT + p[:, 0], p[:, 1]], 1)

mats = {}
def material(name, color=None, rough=0.6, nits=0, kelvin=2900):
    if name in mats: return mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Roughness'].default_value = rough
    if color is None:
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'; nt.links.new(a.outputs[0], p.inputs['Base Color'])
    else: p.inputs['Base Color'].default_value = (*color, 1)
    mats[name] = m; return m
def mesh(name, verts, faces, mat, uv=None, uv2=None, colour=None, normals=None, **props):
    me = bpy.data.meshes.new(name); k = faces.shape[1]
    me.vertices.add(len(verts)); me.vertices.foreach_set('co', verts.astype(np.float32).ravel())
    me.loops.add(faces.size); me.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
    me.polygons.add(len(faces)); me.polygons.foreach_set('loop_start', np.arange(0, faces.size, k, dtype=np.int32)); me.update(calc_edges=True)
    for layer, data in (('UVMap', uv), ('UV2', uv2)):
        if data is not None: me.uv_layers.new(name=layer).data.foreach_set('uv', data[faces.ravel()].astype(np.float32).ravel())
    if colour is not None: a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[colour, np.ones(len(colour))].astype(np.float32).ravel())
    me.materials.append(mat)
    if normals is not None: me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool)); me.normals_split_custom_set(normals.astype(np.float32).tolist())
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    for a, b in props.items(): o[a] = b
    return o

# ---------- the front ----------
import front28
k, lamps = front28.build(2); k.pack(build.density, build.ATLAS); lampitems = [q for q in k.items if q[0] == 'lamp']
for s in build.STUFF:
    if s == 'lamp': continue
    m = k.mesh(s, blender, True, build.density, build.ATLAS)
    if not m: continue
    props = dict(glass=1) if s == 'glass' else dict(atlas='cg_28')
    mesh('cg_28_' + s, m['v'], m['f'], material(s, None, {'iron': 0.45, 'steel': 0.5, 'brass': 0.3}.get(s, 0.7)), m['uv'], m['uv2'], m['c'], m['n'], **props)
for i, (l, item) in enumerate(zip(lamps, lampitems)):
    k.items = [item]; m = k.mesh('lamp', blender, True, build.density, build.ATLAS)
    mesh(f'cg_28_lamp{i}', m['v'], m['f'], material('lamp', (0.8, 0.8, 0.8)), nits=l['nits'], kelvin=l['kelvin'], r=l['r'])

# ---------- ground: the same numbers as src/world/street/ground.ts ----------
F, K, L, HALF, SIZE, STRIPS = 7.62, 4.2, 143.4, 8.22, 2048, 4
def profile(x): a = abs(x); return -0.09 * (a / K) ** 2 if a < K else 0.06 + 0.02 * min(a - K, F - K)
def gmap(x, d, mid):
    long = L / STRIPS; s = min(STRIPS - 1, int(mid // long)); return ((4 + (d - s * long) / long * (SIZE - 8)) / SIZE, (s * SIZE / STRIPS + 2 + (x + HALF) / (2 * HALF) * (SIZE / STRIPS - 4)) / SIZE)
def strip(name, xs, colour, **props):
    v, f, u = [], [], []; long = L / STRIPS; step = long / 6
    for q in range(STRIPS * 6):
        a, b = q * step, (q + 1) * step
        for (x0, h0), (x1, h1) in zip(xs[:-1], xs[1:]):
            i = len(v); v += [(x0, a, h0), (x1, a, h1), (x1, b, h1), (x0, b, h0)]; f.append((i, i + 1, i + 2, i + 3)); u += [gmap(x0, a, (a + b) / 2), gmap(x1, a, (a + b) / 2), gmap(x1, b, (a + b) / 2), gmap(x0, b, (a + b) / 2)]
    v = np.array(v); u = np.array(u); mesh(name, v, np.array(f), material(name, colour, 0.8), v[:, :2], u, atlas='cg_ground', ground=1, **props)
strip('cg_road', [(x, profile(np.sign(x) * min(abs(x), K - 1e-6)) if x else 0.0) for x in np.linspace(-K, K, 13)], (0.15, 0.145, 0.14))
for s, n in ((-1, 'left'), (1, 'right')):
    line = [(s * K, -0.09), (s * (K + 0.004), 0.05), (s * (K + 0.018), 0.06), (s * (K + 0.15), 0.063)]; strip('cg_kerb_' + n, line if s > 0 else line[::-1], (0.3, 0.295, 0.285))
    line = [(s * (K + 0.15), 0.063), (s * 6.0, profile(6.0)), (s * F, profile(F)), (s * HALF, profile(F))]; strip('cg_pavement_' + n, line if s > 0 else line[::-1], (0.27, 0.262, 0.25))

# ---------- the other houses ----------
plain = json.load(open(os.path.join(root, 'out/O3/build/plain_canalGrand.json')))
for stuff, q in plain.items():
    p = np.array(q['position']).reshape(-1, 3); v = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1); f = np.array(q['index']).reshape(-1, 3); c = np.array(q['colour']).reshape(-1, 3)
    props = dict(lit=dict(nits=26, kelvin=2900), inside=dict(nits=35, kelvin=2900), bulb=dict(nits=2800, kelvin=2850), pane=dict(glass=1)).get(stuff, {})
    mesh('plain_' + stuff, v, f, material('plain_' + stuff, (0.03, 0.035, 0.04) if stuff == 'glass' else None, 0.1 if stuff == 'glass' else 0.7), colour=c, **props)
path = os.path.join(here, 'bake', 'proof.blend'); bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
# Faces of the front must look out into the street or the room.
print('PROOF', round(os.path.getsize(path) / 1e6, 1), 'MB,', len(bpy.data.objects), 'objects,', sum(len(o.data.polygons) for o in bpy.data.objects), 'faces,', round(time.time() - t0, 1), 's')
