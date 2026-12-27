"""blender -b --factory-startup -P art/street/bake_rooms.py -- [--only a,b] [--samples 160] [--minutes 2.5] [--look 1]     (through the queue)
Lights every room of interiors.py with its own lamps, path traced, and keeps light, colour and glow as out/O3/rooms/<name>.npz.
Goes on where it stopped, prints LEFT <n>. Then pack_rooms.py. `--look 1` draws each room through its window instead. Owner: O3."""
import json, math, os, sys, time
import bpy, numpy as np
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here))
sys.path.insert(0, here); sys.path.insert(0, os.path.join(root, 'art', 'light'))
import interiors  # noqa: E402
from common import NITS, card, kelvin  # noqa: E402
began = time.time()
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
a = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv) - 1, 2)}
out = os.path.join(root, 'out', 'O3', 'rooms'); os.makedirs(out, exist_ok=True)
minutes, samples, look, meter = float(a.get('minutes', 2.5)), int(a.get('samples', 160)), a.get('look'), a.get('meter')  # --meter 1: only how much light comes out of each window
bpy.ops.wm.read_factory_settings(use_empty=True)
s = card(); s.cycles.max_bounces, s.cycles.diffuse_bounces = 8, 7
w = s.world = bpy.data.worlds.new('dusk'); w.use_nodes = True
next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.35, 0.55, 1.0, 1); next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = 1.2 * NITS
lin = lambda h: tuple((c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)))

# ---------- pictures of our own, from numbers ----------
def picture(name, px):
    if name in bpy.data.images: return bpy.data.images[name]
    h, wd = px.shape[:2]; im = bpy.data.images.new(name, wd, h, float_buffer=True, is_data=True)
    im.pixels.foreach_set(np.dstack([np.clip(px, 0, 1), np.ones((h, wd))]).astype(np.float32).ravel()); im.pack(); return im
def cloud(h, wd, rng, first=3, rows=6):
    """Soft noise 0..1."""
    t = np.zeros((h, wd)); amp = 1
    for o in range(rows):
        n = first * 2 ** o
        if n > min(h, wd): break
        g = rng.random((n + 1, n + 1)); y, x = np.linspace(0, n - 1e-6, h), np.linspace(0, n - 1e-6, wd); i, j = y.astype(int), x.astype(int); fy, fx = (y - i)[:, None], (x - j)[None]
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        t += amp * ((g[i][:, j] * (1 - fx) + g[i][:, j + 1] * fx) * (1 - fy) + (g[i + 1][:, j] * (1 - fx) + g[i + 1][:, j + 1] * fx) * fy); amp *= 0.55
    return (t - t.min()) / (t.max() - t.min())
def spines(k):
    rng = np.random.default_rng(200 + k); px = np.zeros((256, 1024, 3)); x = 0
    while x < 1024:
        wd = int(rng.integers(14, 46)); c = np.array(lin(interiors.GOODS[rng.integers(len(interiors.GOODS))] if rng.random() < 0.7 else ['8a7a60', 'c9bca0', '5a4a3c', '7a2f28', '33414c'][rng.integers(5)])) * rng.uniform(0.6, 1.1); high = int(256 * rng.uniform(0.74, 1.0))
        shade = 0.55 + 0.45 * np.sin(np.linspace(0.25, np.pi - 0.25, wd)); px[:high, x:x + wd] = (c * shade[:, None])[:1024 - x]
        if rng.random() < 0.7:  # bands and a label, no letters
            for y in rng.integers(20, high - 20, rng.integers(1, 4)): px[y:y + rng.integers(3, 9), x + 2:x + wd - 2] = np.array(lin('d8c48a')) * rng.uniform(0.3, 1)
        if rng.random() < 0.4: y = int(high * rng.uniform(0.45, 0.7)); px[y:y + 34, x + 3:x + wd - 3] = np.array(lin('e6dfd0')) * 0.8
        px[:, x:x + 1] *= 0.15; x += wd
    return px
def art(k):
    rng = np.random.default_rng(40 + k); n = 512; y, x = np.mgrid[0:n, 0:n] / n; pal = [np.array(lin(c)) for c in (('e8e0cf', '24405c', 'c65a34', 'd9b14a'), ('d9cdb8', '7d2f2a', '1f2a30', 'c98f5a'), ('efe9dc', '2f5a4a', 'd98a6a', '28282a'), ('c9d2d0', '1f3a5a', 'e0a030', '8a3a2a'), ('e9e2d2', '1c1c1e', 'b8452c', '8a8a80'), ('d8c8a8', '4a5a3a', '2a2a2c', 'b86a3a'), ('e4dccb', 'b04a30', '2b4a62', 'd6a94c'), ('ece6da', '3a3a44', '9aa8a0', 'c77a4a'))[k % 8]]
    px = np.broadcast_to(pal[0], (n, n, 3)).copy()
    lay = lambda m, c: np.copyto(px, px * (1 - m[..., None]) + c * m[..., None])
    soft = lambda d: np.clip(d * 90 + 0.5, 0, 1); wob = (cloud(n, n, rng, 5, 3) - 0.5) * 0.03
    if k in (0, 6):
        for q in range(7): lay(soft(0.02 + 0.045 * rng.random() - np.abs(y - 0.12 - q * 0.125 - 0.06 * np.sin(x * (3 + q) + q) + wob)), pal[1 + q % 3])
        lay(soft(0.17 - np.hypot(x - 0.66, y - 0.62) + wob), pal[2])
    elif k in (1, 4):
        for q in range(9): cx, cy, r0 = rng.random(3) * (1, 1, 0.2) + (0, 0, 0.05); lay(soft(r0 - np.maximum(np.abs(x - cx), np.abs(y - cy) * rng.uniform(0.6, 1.8)) + wob), pal[1 + q % 3] * rng.uniform(0.7, 1.2))
    elif k in (2, 7):
        lay(soft(y - 0.45 + 0.5 * wob + 0.08 * np.sin(x * 5)), pal[1] * 1.2); lay(soft(y - 0.7 + wob + 0.05 * np.cos(x * 7)), pal[2]); lay(soft(0.12 - np.hypot(x - 0.3, y - 0.3) + wob), pal[3])
    else:
        for q in range(5): t = rng.uniform(0, np.pi); lay(soft(0.05 - np.abs((x - 0.5) * np.cos(t) + (y - 0.5) * np.sin(t) + rng.uniform(-0.3, 0.3)) + wob * 2), pal[1 + q % 3])
        lay(soft(0.2 - np.abs(np.hypot(x - 0.45, y - 0.52) - 0.24) * 2.5 + wob), pal[1])
    return px * (0.82 + 0.3 * cloud(n, n, rng, 20, 5)[..., None])
def rug(k):
    n = 512; y, x = np.mgrid[0:n, 0:n] / n; c = [np.array(lin(q)) for q in (('6b2a24', 'c9a870', '22303c'), ('2c4a52', 'd8c8a4', '8a3a2c'), ('b8a888', '4a4a42', '9a4a34'))[k]]; e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    px = np.broadcast_to(c[0], (n, n, 3)).copy(); px[(e > 0.05) & (e < 0.065)] = c[1]; px[(e > 0.09) & (e < 0.16)] = c[2]; z = (np.abs((x * 12) % 1 - 0.5) + np.abs((y * 12) % 1 - 0.5)); px[(e > 0.1) & (e < 0.15) & (z < 0.28)] = c[1]; d = np.abs(x - 0.5) * 1.3 + np.abs(y - 0.5); px[(d < 0.3) & (e > 0.16)] = c[2]; px[(d < 0.2)] = c[1] * 0.8; px[(d < 0.12)] = c[0]
    px[(e > 0.17) & (d > 0.32) & (z < 0.16)] = c[1] * 0.8
    return px * (0.7 + 0.5 * np.random.default_rng(k).random((n, n))[..., None])
def chalk():
    rng = np.random.default_rng(9); px = np.full((512, 768, 3), 0.02) + 0.03 * cloud(512, 768, rng)[..., None]
    for row in range(8):  # rows of strokes that only look like writing
        x = 60 + 30 * (row % 3)
        while x < (330 if row % 2 else 640):
            for _ in range(int(rng.integers(2, 5))):
                t = np.linspace(0, 1, 40); q = np.clip((440 - row * 52 + 11 * np.sin(t * rng.uniform(3, 9) + rng.uniform(0, 6))).astype(int), 0, 510); p = np.clip((x + t * 11).astype(int), 0, 766); px[q, p] = px[q + 1, p] = 0.55; x += 12
            x += 16
    return px
IMAGES = {'spines': spines, 'art': art, 'rug': rug, 'chalk': lambda k: chalk()}

# ---------- paints ----------
mats = {}
def material(name, dim):
    kind, *more = name.split(':'); key = (name, dim if kind == 'lamp' else 0)
    if key in mats: return mats[key]
    m = mats[key] = bpy.data.materials.new(name + str(dim)); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N, link = nt.nodes.new, nt.links.new
    end = N('ShaderNodeOutputMaterial')
    if kind == 'lamp':
        if dim: e = N('ShaderNodeBsdfDiffuse'); e.inputs[0].default_value = (0.75, 0.72, 0.65, 1)
        else: e = N('ShaderNodeEmission'); e.inputs[0].default_value = (*kelvin(float(more[1])), 1); e.inputs[1].default_value = float(more[0]) * NITS
        link(e.outputs[0], end.inputs[0]); return m
    d = N('ShaderNodeBsdfDiffuse')
    def uv(layer): u = N('ShaderNodeUVMap'); u.uv_map = layer; return u.outputs[0]
    def scaled(v, x, y): q = N('ShaderNodeVectorMath'); q.operation = 'MULTIPLY'; link(v, q.inputs[0]); q.inputs[1].default_value = (x, y, 1); return q.outputs[0]
    def noise(v, scale, detail=4): n = N('ShaderNodeTexNoise'); link(v, n.inputs['Vector']); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; return n.outputs[0]
    def ramp(f, lo, hi, x=0.3, y=0.7): r = N('ShaderNodeMapRange'); link(f, r.inputs[0]); r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = x, y, lo, hi; return r.outputs[0]
    def times(c, f):
        q = N('ShaderNodeVectorMath'); q.operation = 'SCALE'
        if isinstance(c, tuple): q.inputs[0].default_value = c
        else: link(c, q.inputs[0])
        link(f, q.inputs['Scale']); return q.outputs[0]
    def bricks(v, c, wd, h, gap, grout, vary, offset=0.5):
        b = N('ShaderNodeTexBrick'); link(v, b.inputs['Vector']); b.offset = offset; b.inputs['Scale'].default_value = 1; b.inputs['Brick Width'].default_value = wd; b.inputs['Row Height'].default_value = h; b.inputs['Mortar Size'].default_value = gap; b.inputs['Mortar Smooth'].default_value = 0.3
        b.inputs['Color1'].default_value = (*(q * (1 - vary) for q in c), 1); b.inputs['Color2'].default_value = (*(min(1, q * (1 + vary)) for q in c), 1); b.inputs['Mortar'].default_value = (*grout, 1)
        bump = N('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.01; q = N('ShaderNodeMath'); q.operation = 'SUBTRACT'; q.inputs[0].default_value = 1; link(b.outputs['Fac'], q.inputs[1]); link(q.outputs[0], bump.inputs['Height']); link(bump.outputs[0], d.inputs['Normal']); return b.outputs[0]
    metres, long, own = uv('uvMetres'), uv('uvLong'), uv('uvOwn')
    if kind in IMAGES:
        t = N('ShaderNodeTexImage'); t.image = picture(name, IMAGES[kind](int(more[0]))); link(own if kind != 'spines' else uv('uvSpine'), t.inputs[0]); colour = t.outputs[0]
    else:
        c = lin(more[0])
        if kind == 'wood': colour = times(times(c, ramp(noise(scaled(long, 1.6, 34), 1.0, 6), 0.62, 1.28)), ramp(noise(long, 1.1, 2), 0.85, 1.12))
        elif kind == 'boards': colour = times(times(bricks(long, c, 2.3, 0.115, 0.0035, tuple(q * 0.12 for q in c), 0.24, 0.37), ramp(noise(scaled(long, 1.4, 30), 1.0, 6), 0.7, 1.22)), ramp(noise(metres, 0.8, 3), 0.8, 1.1))
        elif kind == 'bricks': colour = times(times(bricks(metres, c, 0.213, 0.071, 0.007, tuple(0.5 * q + 0.12 for q in c), 0.22), ramp(noise(metres, 26), 0.78, 1.18)), ramp(noise(metres, 1.3, 5), 0.68, 1.15))
        elif kind == 'tiles': colour = times(bricks(metres, c, 0.152, 0.076, 0.0022, (0.3, 0.29, 0.26), 0.05), ramp(noise(metres, 1.7), 0.86, 1.05))
        elif kind == 'checker':
            k = N('ShaderNodeTexChecker'); link(metres, k.inputs[0]); k.inputs['Scale'].default_value = 1 / 0.3; k.inputs[1].default_value = (*c, 1); k.inputs[2].default_value = (0.035, 0.04, 0.042, 1); colour = times(k.outputs[0], ramp(noise(metres, 2.2, 5), 0.72, 1.1))
        elif kind == 'tin':  # pressed sheet: squares with a rose in each
            b = bricks(metres, c, 0.61, 0.61, 0.012, tuple(q * 0.55 for q in c), 0.03, 0.0); v = N('ShaderNodeTexVoronoi'); link(metres, v.inputs['Vector']); v.inputs['Scale'].default_value = 1 / 0.152; v.inputs['Randomness'].default_value = 0; colour = times(times(b, ramp(v.outputs[0], 1.12, 0.8, 0.1, 0.6)), ramp(noise(metres, 1.2, 5), 0.72, 1.08))
        elif kind == 'concrete': colour = times(times(c, ramp(noise(metres, 1.1, 8), 0.68, 1.2)), ramp(noise(metres, 14, 4), 0.88, 1.1))
        elif kind == 'plaster': colour = times(times(c, ramp(noise(metres, 1.6, 8), 0.45, 1.25, 0.35, 0.6)), ramp(noise(metres, 9), 0.85, 1.12))
        elif kind == 'cloth': colour = times(times(c, ramp(noise(scaled(long, 3, 60), 4.0, 2), 0.72, 1.2)), ramp(noise(metres, 7, 3), 0.72, 1.18))
        elif kind == 'blind': colour = times(c, ramp(noise(scaled(metres, 60, 4), 3.0, 3), 0.86, 1.08))
        elif kind == 'meter': colour = None; d.inputs[0].default_value = (1, 1, 1, 1)
        elif kind == 'paint': colour = times(times(c, ramp(noise(metres, 1.2, 7), 0.82, 1.1)), ramp(noise(scaled(metres, 5, 0.7), 1.6, 4), 0.9, 1.06))
        else: colour = times(c, ramp(noise(metres, 11, 3), 0.84, 1.12))
    if colour is not None: link(colour, d.inputs[0])
    if kind == 'blind':
        t, x = N('ShaderNodeBsdfTranslucent'), N('ShaderNodeMixShader'); link(colour, t.inputs[0]); x.inputs[0].default_value = 0.6; link(d.outputs[0], x.inputs[1]); link(t.outputs[0], x.inputs[2]); link(x.outputs[0], end.inputs[0])
    else: link(d.outputs[0], end.inputs[0])
    return m

def scene(name):
    """The room as three things: itself, the blind, the sheet that measures."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    room, per, uv2 = interiors.built(name); dim = interiors.ROOMS[name][4]
    v, n, uv = np.vstack(room.v), np.vstack(room.n), np.vstack(room.uv); lm = np.vstack(room.lm); chart = np.concatenate([np.full(len(q), i) for i, q in enumerate(room.lm)])
    rng = np.random.default_rng(3); shift = rng.random((len(room.charts), 2)) * 7; size = np.array([c[:2] for c in room.charts]); turned = size[:, 1] > size[:, 0]
    long = np.where(turned[chart][:, None], lm[:, ::-1], lm) + shift[chart]
    m = np.where((np.abs(n[:, 2]) > 0.7)[:, None], v[:, :2], np.where((np.abs(n[:, 1]) > np.abs(n[:, 0]))[:, None], v[:, [0, 2]], v[:, [1, 2]])) + 20
    low = np.full(len(room.charts), 1e9); high = -low; np.minimum.at(low, chart, v[:, 2]); np.maximum.at(high, chart, v[:, 2])
    spine = np.stack([(m[:, 0] + shift[chart, 0]) / 1.05, (v[:, 2] - low[chart]) / np.maximum(0.05, high[chart] - low[chart]) * 0.99], 1)
    kinds = np.array(room.mat); parts = {}
    for label, take in (('room', lambda q: not q.startswith(('blind', 'meter'))), ('blind', lambda q: q.startswith('blind')), ('meter', lambda q: q.startswith('meter'))):
        faces = [f for f, q in zip(room.f, room.mat) if take(q)]; own = [q for q in room.mat if take(q)]
        used = np.unique(np.concatenate([np.asarray(f) for f in faces])); at = np.full(len(v), -1); at[used] = np.arange(len(used))  # loose points stop OptiX
        me = bpy.data.meshes.new(label); me.from_pydata(v[used].tolist(), [], [[int(at[i]) for i in f] for f in faces]); loops = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', loops); loops = used[loops]
        first = {}
        cold = lambda f: dim is not None and v[f[0], 1] > dim
        for q, f in zip(own, faces): first.setdefault((q, bool(q.startswith('lamp') and cold(f))), len(first))
        for (q, off) in first: me.materials.append(material(q, off))
        me.polygons.foreach_set('material_index', [first[(q, bool(q.startswith('lamp') and cold(f)))] for q, f in zip(own, faces)])
        for layer, data in (('UV2', uv2), ('uvMetres', m), ('uvLong', long), ('uvOwn', uv), ('uvSpine', spine)): me.uv_layers.new(name=layer).data.foreach_set('uv', data[loops].astype(np.float32).ravel())  # never call one P: that is Cycles' own name for the points
        me.polygons.foreach_set('use_smooth', np.ones(len(faces), bool)); me.normals_split_custom_set_from_vertices(n[used].tolist())
        o = parts[label] = bpy.data.objects.new(label, me); s.collection.objects.link(o)
        if label != 'room':
            for key in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(o, 'visible_' + key, False)
    if dim is None:
        for k, (at, to, candela, warm, cone) in enumerate(room.spots):
            l = bpy.data.lights.new(f'spot{k}', 'SPOT'); l.spot_size, l.spot_blend, l.shadow_soft_size = cone * 1.7, 0.7, 0.03; l.color = kelvin(warm); l.energy = candela * NITS * 4 * math.pi * math.pi / math.pi
            o = bpy.data.objects.new(f'spot{k}', l); s.collection.objects.link(o); o.location = at
            from mathutils import Vector
            o.rotation_euler = Vector(to).to_track_quat('-Z', 'Y').to_euler()
    return room, parts

if look:
    s.render.resolution_x, s.render.resolution_y = 960, 640; s.cycles.samples, s.cycles.use_denoising = 128, True; s.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in s.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'; s.view_settings.exposure = -3.2 + math.log2(1 / NITS) - 3.4
todo = [n for n in (a['only'].split(',') if 'only' in a else interiors.ROOMS) if look or meter or not os.path.exists(os.path.join(out, n + '.npz'))]; done = 0; longest = 0
print(f'READY {time.time() - began:.1f} s, {len(todo)} rooms', flush=True)
for name in todo:
    if time.time() - began + longest * 1.2 > minutes * 60: break
    t0 = time.time(); room, parts = scene(name); W, D, H = room.W, room.D, room.H
    if look:
        parts['blind'].hide_render = parts['meter'].hide_render = True
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.data.lens = 26; cam.location = (W * 0.36, 3.6, 1.75); cam.rotation_euler = (math.pi / 2, 0, math.pi + 0.06)
        s.render.filepath = os.path.join(out, 'look_' + name + '.png'); bpy.ops.render.render(write_still=True)
    elif meter:
        im = bpy.data.images.new('to', 1024, 1024, float_buffer=True, is_data=True, alpha=True); px = np.full(1024 * 1024 * 4, -1, np.float32); im.pixels.foreach_set(px); o = parts['meter']
        for m in {q.material for o in parts.values() for q in o.material_slots}: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.name = 'to'; t.image = im; m.node_tree.nodes.active = t
        s.cycles.samples, s.cycles.use_denoising = 256, False; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.active = o.data.uv_layers['UV2']
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=False); im.pixels.foreach_get(px); q = px.reshape(-1, 4)[:, :3]; q = q[q[:, 0] >= 0].mean(0) / NITS; bpy.data.images.remove(im)
        for m in {q.material for o in parts.values() for q in o.material_slots}: m.node_tree.nodes.remove(m.node_tree.nodes['to'])
        print('METER', name, q, flush=True); json.dump([float(k) for k in q], open(os.path.join(out, name + '.meter.json'), 'w'))
    else:
        size = interiors.ROOMS[name][1]; got = {}
        for what, kind, passes, n in (('light', 'DIFFUSE', {'DIRECT', 'INDIRECT'}, samples), ('colour', 'DIFFUSE', {'COLOR'}, 12), ('glow', 'EMIT', None, 1)):
            im = bpy.data.images.new('to', size, size, float_buffer=True, is_data=True, alpha=True); px = np.full(size * size * 4, -1, np.float32); im.pixels.foreach_set(px)
            for m in {q.material for o in parts.values() for q in o.material_slots}:
                t = next((q for q in m.node_tree.nodes if q.name == 'to'), None) or m.node_tree.nodes.new('ShaderNodeTexImage'); t.name = 'to'; t.image = im; m.node_tree.nodes.active = t
            s.cycles.samples, s.cycles.use_denoising = n, False
            for o in parts.values():
                bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.active = o.data.uv_layers['UV2']
                bpy.ops.object.bake(type=kind, **(dict(pass_filter=passes) if passes else {}), margin=0, use_clear=False)
            im.pixels.foreach_get(px); q = px.reshape(size, size, 4)[..., :3]; got[what] = q.astype(np.float16) if what != 'light' else (q / NITS * np.where(q < 0, NITS, 1)).astype(np.float32); bpy.data.images.remove(im)
        got['glow'] = (np.maximum(got['glow'], 0) / NITS).astype(np.float32); np.savez(os.path.join(out, name + '.part.npz'), **got); os.replace(os.path.join(out, name + '.part.npz'), os.path.join(out, name + '.npz'))
    done += 1; longest = max(longest, time.time() - t0); print(f'DONE {name} in {time.time() - t0:.1f} s', flush=True)
print('LEFT', len(todo) - done, flush=True)
