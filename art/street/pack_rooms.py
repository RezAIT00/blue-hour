"""python art/street/pack_rooms.py     after bake_rooms.py; needs no card.
Takes the noise out of the light, multiplies it with the paint, lays all rooms into one picture (public/street/rooms) and writes their shapes
(public/street/rooms.bin) and what is where (src/world/street/rooms.json). Owner: O3."""
import ctypes, json, os, subprocess, sys
import cv2, numpy as np
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(os.path.dirname(here)); sys.path.insert(0, here)
import interiors
#: What 1.0 in the picture is, cd/m2. Lamps are cut off here.
PEAK = 500
#: The picture holds the root of the light, `emitter` squares it (`root`): half of a room lies below 2 cd/m2 of 500, that would be seven steps of 255 and coloured squares.
#: Rooms with less than DARK on their walls are drawn without their smallest things.
DARK = 4
#: The lamps are 2300 to 3000 K. How far towards 3500 K each shop is moved, so that they do not all shine in one yellow.
COOL, WARMTH = dict(ceramics=0.5, books=0.3, tailor=0.6, gallery=0.45, lamps=0.2, cafe=0.5, painter=0.9, living=0.05, office=1.35, works=0.3, store=0.5, flowers=0.8, press=0.6, kitchen=0.5, music=0.0), np.array([0.83, 1.07, 2.15])
#: Stops the light has lost at the back wall, falling away from 1.6 m behind the glass on: white goods stand clear of a white wall (S5, 01:36, O2, 01:55). Walls a little back beside bright
#: goods. The brightest a lamp of a room may be, cd/m2 (O2, 01:44).
FALL, WALLS, CAP = dict(ceramics=2.1, tailor=2.1, flowers=1.2), dict(gallery=0.85, flowers=0.85), dict(gallery=200)
#: Other walls than in the bake, by the names of the paints in interiors.py. All lofts were one cream, seen from the street like one window twenty times over (O1, 02:20).
REPAINT = dict(living={'paint:d5cec1': '8a4f3a', 'paint:dad4c8': '7c8468', 'paint:e0dacd': 'c9b796'}, kitchen={'bricks:cfc6b8': '9a5c46', 'paint:d8d2c5': '8fa3a0', 'paint:dcd7cb': 'c4c6bb'},
               music={'paint:8a9490': '2f4a55', 'paint:cfc9bb': '5b3f3a', 'paint:d8d2c5': '8d8471'}, office={'paint:c9cabf': 'a7b1b5', 'paint:d6d6cc': 'c3cace'}, painter={'plaster:cfc8ba': 'd8d8d4'})
#: Paints that the street may colour anew, shop by shop (`TINTS` in rooms.ts), so that no two rooms of one kind look alike: every corner of a face with one of them gets its number, 1 is the first, 0 stays as it is.
DYED = dict(cafe=['tiles:e8e4d8', 'paint:dcd7cb', 'checker:d8d2c4', 'boards:39544c', 'wood:9a6a40', 'cloth:6b2f2a'], flowers=['tiles:dfe3da', 'paint:7f8f82', 'concrete:87837a'], lamps=['paint:d2ccc0', 'paint:d8d2c5', 'boards:4a3322', 'cloth:3d4a3c'],
            books=['paint:d6d0c3', 'paint:77817a', 'tin:c9c1ae'], gallery=['concrete:8d8a84'], living=['paint:d5cec1', 'paint:dad4c8', 'cloth:3d4a3c', 'paint:e0dacd'], kitchen=['bricks:cfc6b8', 'paint:d8d2c5', 'boards:33433e', 'paint:dcd7cb'],
            office=['paint:c9cabf', 'bricks:b9a08c'], music=['paint:8a9490', 'paint:cfc9bb', 'rug:0'], painter=['bricks:d6cfc2', 'plaster:cfc8ba'])
raw, tmp = os.path.join(root, 'out', 'O3', 'rooms'), os.path.join(root, 'out', 'O3', 'rooms', 'png'); os.makedirs(tmp, exist_ok=True)
Y = np.array([0.2126, 0.7152, 0.0722])

def encode():
    png, TH = os.path.join(tmp, 'rooms-root.png'), interiors.ATLAS[1]
    jobs = [subprocess.Popen(['node', 'tools/ktx.mjs', '--preset', 'color-hero', '--rdo', rdo, '--size', str(side), '--out', os.path.join(public, f'rooms{tag}.ktx2'), png], cwd=root, stdout=subprocess.DEVNULL) for tag, side, rdo in (('', 1024, '2'), ('.4k', TH, '0.5'))]
    if 'encode' in sys.argv: jobs.append(subprocess.Popen([sys.executable, os.path.join(root, 'art', 'street', 'vault.py'), '--encode'], cwd=root)) # the pavement glass in the same turn
    assert not any([j.wait() for j in jobs])
def denoiser():
    """Open Image Denoise out of Blender's folder, on the processor (as art/light/pack.py of O2)."""
    folder = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.shared'; os.add_dll_directory(folder); lib = ctypes.CDLL(os.path.join(folder, 'OpenImageDenoise.dll')); P, S, I = ctypes.c_void_p, ctypes.c_size_t, ctypes.c_int
    for name, result, args in (('oidnNewDevice', P, [I]), ('oidnCommitDevice', None, [P]), ('oidnNewFilter', P, [P, ctypes.c_char_p]), ('oidnSetSharedFilterImage', None, [P, ctypes.c_char_p, P, I, S, S, S, S, S]), ('oidnSetFilterBool', None, [P, ctypes.c_char_p, ctypes.c_bool]), ('oidnCommitFilter', None, [P]), ('oidnExecuteFilter', None, [P]), ('oidnReleaseFilter', None, [P]), ('oidnGetDeviceError', I, [P, ctypes.POINTER(ctypes.c_char_p)])):
        fn = getattr(lib, name); fn.restype, fn.argtypes = result, args
    device = lib.oidnNewDevice(1); lib.oidnCommitDevice(device)
    def clean(im):
        h, w, _ = im.shape; scale = max(1e-9, float(np.percentile(im, 90))); given, got = np.ascontiguousarray(im / scale, np.float32), np.empty((h, w, 3), np.float32); f = lib.oidnNewFilter(device, b'RT'); lib.oidnSetFilterBool(f, b'hdr', True)
        lib.oidnSetSharedFilterImage(f, b'color', given.ctypes.data, 3, w, h, 0, 0, 0); lib.oidnSetSharedFilterImage(f, b'output', got.ctypes.data, 3, w, h, 0, 0, 0); lib.oidnCommitFilter(f); lib.oidnExecuteFilter(f)
        text = ctypes.c_char_p()
        if lib.oidnGetDeviceError(device, ctypes.byref(text)): raise RuntimeError(text.value)
        lib.oidnReleaseFilter(f); return np.maximum(got, 0) * scale
    return clean
clean = denoiser()

def fill(im, there):
    """Empty texels take the nearest full ones, so that nothing dark leaks over an edge."""
    steps = [(im * there, there)]
    while steps[-1][0].shape[0] > 4:
        q, w = steps[-1]; four = lambda t: t[0::2, 0::2] + t[1::2, 0::2] + t[0::2, 1::2] + t[1::2, 1::2]; s = four(w); steps.append((four(q * w) / np.maximum(s, 1e-9), np.minimum(1, s)))
    out = steps[-1][0]
    for q, w in steps[-2::-1]: out = np.where(w > 0, q, out.repeat(2, 0).repeat(2, 1))
    return out

trial = 'trial' in sys.argv  # trial: everything into out/O3/rooms/trial, nothing the game reads
public, facts = (os.path.join(raw, 'trial'),) * 2 if trial else (os.path.join(root, 'public', 'street'), os.path.join(root, 'src', 'world', 'street')); os.makedirs(public, exist_ok=True)
if 'encode' in sys.argv: encode(); sys.exit()
rng = np.random.default_rng(1); TW, TH = interiors.ATLAS; atlas = np.zeros((TH, TW, 3), np.uint8)
shapes, meta, blob = {}, {}, bytearray()
shapes_only = 'shapes' in sys.argv  # python art/street/pack_rooms.py shapes: the pictures stay as they are
old = json.load(open(os.path.join(root, 'src', 'world', 'street', 'rooms.json')))['rooms'] if shapes_only else {}
for name, (fn, size, (ax, ay), target, dim) in interiors.ROOMS.items():
    file = os.path.join(raw, name + '.npz')
    if not os.path.exists(file): print('MISSING', name); continue
    room, per, uv = interiors.built(name); base = name.replace('_dim', '')
    chart = np.concatenate([np.full(len(q), i) for i, q in enumerate(room.lm)]); of = {}
    for f, m, c in zip(room.f, room.mat, room.fchart): of.setdefault(m.split(':')[0], set()).add(c)
    spot = lambda kind: (lambda q: (q.min(0), q.max(0)))(uv[np.isin(chart, list(of[kind]))])
    pos = np.vstack(room.v)
    if shapes_only: meta[name] = old[name]
    else:
        d = np.load(file); light, colour, glow = (d[k].astype(np.float32) for k in ('light', 'colour', 'glow')); there = (light[..., :1] >= 0).astype(np.float32)
        for old_paint, new_paint in REPAINT.get(base, {}).items():
            lin = lambda h: (lambda q: np.where(q <= 0.04045, q / 12.92, ((q + 0.055) / 1.055) ** 2.4))(np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255); ratio = (lin(new_paint) / lin(old_paint.split(':')[1])).astype(np.float32); own = {c for m, c in zip(room.mat, room.fchart) if m == old_paint}
            if not own: raise SystemExit(f'{name}: no {old_paint}')
            for c in own:
                t = uv[chart == c] * size; a, b = np.maximum(t.min(0) - 1, 0).astype(int), np.minimum(t.max(0) + 2, size).astype(int); colour[a[1]:b[1], a[0]:b[0]] *= ratio
        light = clean(fill(np.maximum(light, 0), there)); colour = fill(np.maximum(colour, 0), there)
        seen = np.array(json.load(open(os.path.join(raw, name + '.meter.json')))); white = WARMTH ** COOL[base]; seen = seen * white; lit = light * white; dark = target < DARK
        # What only the dusk outside lights (fronts of tables and plinths behind the glass) would be deep blue beside a shop full of lamps: two thirds of that go.
        q = (lit @ Y)[..., None]; blue = np.clip((lit[..., 2:] - lit[..., :1]) / np.maximum(q, 1e-6) * 2, 0, 1) * 0.68; lit = lit + (q * np.array([1.06, 1.0, 0.9]) - lit) * blue; paint = lit * colour
        # After closing much of the little light is dusk from the street: the eye of a camera set for the lamps sees it far too blue.
        if dim is not None: q = paint @ Y; paint = q[..., None] + (paint - q[..., None]) * 0.45; seen = seen @ Y + (seen - seen @ Y) * 0.45
        lum = paint @ Y; dull = (there[..., 0] > 0) & (glow @ Y < 1)
        # `target` is what a well lit wall has (92 of 100 texels are darker: undersides, backs, corners). White walls throw so much light about that a room looks flat: what lies further from a lamp is taken down a little, a corner to about a third (O1, 00:04).
        mark = float(np.percentile(lum[dull], 92)); gain = target / mark; paint = paint * (np.maximum(lum, 1e-6) / mark)[..., None] ** 0.22
        back = np.ones((size, size), np.float32)
        if (base in FALL or base in WALLS) and dim is None:
            ends = lambda q, a: np.all(np.abs(q - a) < 2e-3); order = np.argsort(chart, kind='stable'); cut = np.searchsorted(chart[order], np.arange(chart.max() + 2)); walls = set()
            for f, c in zip(room.f, room.fchart):
                q = pos[f]
                if (ends(q[:, 0], 0) or ends(q[:, 0], room.W) or ends(q[:, 1], -room.D)) and np.prod(np.sort(np.ptp(q, 0))[1:]) > 0.8: walls.add(c)
            for c in range(len(cut) - 1):
                own = order[cut[c]:cut[c + 1]]
                if not len(own): continue
                t = uv[own] * size; a, b = np.maximum(t.min(0) - 2, 0).astype(int), np.minimum(t.max(0) + 3, size).astype(int); y, x = np.mgrid[a[1]:b[1], a[0]:b[0]]
                # How deep in the room a texel lies: a plane through the corners of its piece.
                k = np.linalg.lstsq(np.c_[t, np.ones(len(t))], -pos[own, 1], rcond=None)[0]; deep = np.clip(k[0] * x + k[1] * y + k[2], -pos[own, 1].max(), -pos[own, 1].min())
                back[a[1]:b[1], a[0]:b[0]] = 2.0 ** (-FALL.get(base, 0) * np.clip((deep - 1.6) / (room.D - 1.6), 0, 1)) * (WALLS.get(base, 1) if c in walls else 1)
        shine = (paint * back[..., None] + glow * white) * gain; shine = np.minimum(fill(shine, there), CAP.get(base, PEAK)) / PEAK
        # Lamps are cut off without losing their colour.
        top = np.maximum(shine.max(-1, keepdims=True), 1e-9); shine = np.where(top > 1, 0.75 * shine / top + 0.25, shine)
        shine = np.sqrt(np.maximum(shine, 0)); s = np.where(shine <= 0.0031308, shine * 12.92, 1.055 * np.maximum(shine, 1e-9) ** (1 / 2.4) - 0.055); s = np.clip(s * 255 + rng.random(s.shape[:2])[..., None] - 0.5, 0, 255).round().astype(np.uint8)
        atlas[ay:ay + size, ax:ax + size] = s
        lo, hi = spot('blind')
        inner = (shine[there[..., 0] > 0] ** 2) @ Y * PEAK
        meta[name] = dict(shape=base, dark=bool(dark), tile=[ax / TW, ay / TH, size / TW, size / TH], blind=[round(float(q), 5) for q in (*(lo + 0.004), *(hi - 0.004))], nits=round(target * 0.8, 1), tint=[round(float(q), 3) for q in seen / (seen @ Y)])
        print(f'{name:13s} gain {gain:7.3f}, median {np.median(inner):6.1f}, 95 % {np.percentile(inner, 95):6.1f} cd/m2, window {np.round(seen / (seen @ Y), 2)}')
    if base in shapes: continue
    v, W, D, H = np.vstack(room.v), room.W, room.D, room.H; box = np.array([[-1, -D - 3, 0], [W + 1, 0.2, H]])
    # Big faces and lamps first: far away and in the mirror only those are drawn.
    area = lambda f: float(np.linalg.norm(sum(np.cross(v[f[k]] - v[f[0]], v[f[k + 1]] - v[f[0]]) for k in range(1, len(f) - 1)))) / 2
    keep = sorted(((-area(f) * (12 if m.startswith('lamp') else 1), f) for f, m in list(zip(room.f, room.mat)) + [(room.f[k][::-1], 'back') for k in room.free] if not m.startswith(('blind', 'meter'))), key=lambda q: q[0])
    # A turned shape that ends in a point has faces without area there.
    full = lambda a, b, c: np.linalg.norm(np.cross(v[b] - v[a], v[c] - v[a])) > 1e-8
    tri = lambda faces: [(f[0], f[k], f[k + 1]) for _, f in faces for k in range(1, len(f) - 1) if full(f[0], f[k], f[k + 1])]
    big, little = tri([q for q in keep if -q[0] > 0.12]), tri([q for q in keep if -q[0] <= 0.12]); t = np.array(big + little); middle = len(big) + len(tri([q for q in keep if 0.008 < -q[0] <= 0.12]))
    used = np.unique(t); new = np.full(len(v), -1); new[used] = np.arange(len(used)); t = new[t].astype(np.uint16)
    p = np.round(np.clip((v[used] - box[0]) / (box[1] - box[0]), 0, 1) * 65535).astype(np.uint16); q = np.round(np.clip(uv[used], 0, 1) * 65535).astype(np.uint16)
    assert len(used) < 65536
    dye = np.zeros(len(v), np.uint8); names = DYED.get(base, [])
    for n in names: assert n in room.mat, (base, n)
    for f, m in zip(room.f, room.mat):
        if m in names: dye[list(f)] = names.index(m) + 1
    at = len(blob); blob += p.tobytes() + q.tobytes() + t.tobytes() + dye[used].tobytes(); blob += b'\0' * (-len(blob) % 4)
    print(f'{base}: {len(t)} triangles, {middle} without small things, {len(big)} far away')
    shapes[base] = dict(at=at, vertices=len(used), triangles=len(t), coarse=len(big), middle=middle, size=[W, D, H], box=box.round(3).tolist())
def plain(root_png, out):
    """The same picture without the root and half as large: the light bake of the street (art/light/loop.py) lets the rooms shine with it."""
    p = np.arange(256) / 255; q = np.where(p <= 0.04045, p / 12.92, ((p + 0.055) / 1.055) ** 2.4) ** 2; q = np.where(q <= 0.0031308, q * 12.92, 1.055 * np.maximum(q, 1e-9) ** (1 / 2.4) - 0.055)
    a = cv2.imread(root_png); cv2.imwrite(out, cv2.LUT(cv2.resize(a, (a.shape[1] // 2, a.shape[0] // 2), interpolation=cv2.INTER_AREA), np.clip(q * 255, 0, 255).round().astype(np.uint8)))


with open(os.path.join(public, 'rooms.bin.new'), 'wb') as file: file.write(blob)
os.replace(os.path.join(public, 'rooms.bin.new'), os.path.join(public, 'rooms.bin'))  # a new file: finished pages share the old one by hard links
json.dump(dict(peak=PEAK, knee=interiors.KNEE, shapes=shapes, rooms=meta), open(os.path.join(facts, 'rooms.json'), 'w', newline='\n'), indent=1)
if not shapes_only:
    # `picture`: everything but the two .ktx2, those with `encode` afterwards. Together they take longer than a turn in the queue may.
    png = os.path.join(tmp, 'rooms-root.png'); cv2.imwrite(png, atlas[..., ::-1])
    plain(png, os.path.join(tmp, 'rooms.png'))
    if 'picture' not in sys.argv: encode()
print('rooms.bin', len(blob) // 1024, 'KB;', {f: os.path.getsize(os.path.join(public, f)) // 1024 for f in os.listdir(public) if f.startswith('rooms.')})
