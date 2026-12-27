"""Takes the portions of bake.py together, cleans them of noise and writes the files the game loads.
blender -b --factory-startup -P art/light/pack.py -- --in out/O2/bake/proof --out public/light/proof
Light maps: BC6H (bc6h.py) with their small versions behind each other, the sky in half the size. Grid: half floats, six sides above each other in height.
Round pictures: eight-sided unfolding, half floats, small versions blurred like rougher and rougher surfaces."""
import ctypes
import glob
import json
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bc6h  # noqa: E402
from common import arguments  # noqa: E402
import bpy  # noqa: E402

a = arguments()
src, dst = os.path.abspath(a['in']), os.path.abspath(a['out'])
os.makedirs(dst, exist_ok=True)
info = json.load(open(os.path.join(src, 'info.json')))
LAYERS = ('sky', 'lamps')


# ---------- noise ----------
def denoiser():
    folder = os.path.join(os.path.dirname(bpy.app.binary_path), 'blender.shared')
    os.add_dll_directory(folder)
    lib = ctypes.CDLL(os.path.join(folder, 'OpenImageDenoise.dll'))
    P, S, I = ctypes.c_void_p, ctypes.c_size_t, ctypes.c_int
    for name, result, args in (('oidnNewDevice', P, [I]), ('oidnCommitDevice', None, [P]), ('oidnNewFilter', P, [P, ctypes.c_char_p]), ('oidnSetSharedFilterImage', None, [P, ctypes.c_char_p, P, I, S, S, S, S, S]),
                               ('oidnSetFilterBool', None, [P, ctypes.c_char_p, ctypes.c_bool]), ('oidnCommitFilter', None, [P]), ('oidnExecuteFilter', None, [P]), ('oidnReleaseFilter', None, [P]),
                               ('oidnGetDeviceError', I, [P, ctypes.POINTER(ctypes.c_char_p)])):
        fn = getattr(lib, name)
        fn.restype, fn.argtypes = result, args
    device = lib.oidnNewDevice(1)  # the processor: needs no turn and no memory of the card
    lib.oidnCommitDevice(device)

    def clean(im):
        h, w, _ = im.shape
        scale = max(1e-9, float(np.percentile(im, 90)))
        given, got = np.ascontiguousarray(im / scale, np.float32), np.empty((h, w, 3), np.float32)
        f = lib.oidnNewFilter(device, b'RT')  # Blender's own build has no weights for light maps
        lib.oidnSetFilterBool(f, b'hdr', True)
        lib.oidnSetSharedFilterImage(f, b'color', given.ctypes.data, 3, w, h, 0, 0, 0)
        lib.oidnSetSharedFilterImage(f, b'output', got.ctypes.data, 3, w, h, 0, 0, 0)
        lib.oidnCommitFilter(f)
        lib.oidnExecuteFilter(f)
        text = ctypes.c_char_p()
        if lib.oidnGetDeviceError(device, ctypes.byref(text)):
            raise RuntimeError(text.value)
        lib.oidnReleaseFilter(f)
        return np.maximum(got, 0) * scale
    return clean


def half(im, w):
    """Half the size, weighed."""
    a4 = lambda q: q[0::2, 0::2] + q[1::2, 0::2] + q[0::2, 1::2] + q[1::2, 1::2]
    s = a4(w)
    return a4(im * w) / np.maximum(s, 1e-9), np.minimum(1, s)


def fill(im, there):
    """Empty texels take the light of the nearest full ones, so that nothing dark leaks over an edge."""
    steps = [(im * there, there)]
    while steps[-1][0].shape[0] > 1:
        steps.append(half(*steps[-1]))
    out = steps[-1][0]
    for im_, w in steps[-2::-1]:
        out = np.where(w > 0, im_, out.repeat(2, 0).repeat(2, 1))
    return out


def grow(im, there, times=2):
    """Edge texels first from their full neighbours: finer than `fill`."""
    for _ in range(times):
        s, w = np.zeros_like(im), np.zeros_like(there)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            r = np.roll(there, (dy, dx), (0, 1))
            s += np.roll(im, (dy, dx), (0, 1)) * r
            w += r
        im = np.where(there > 0, im, s / np.maximum(w, 1e-9))
        there = np.where((there > 0) | (w > 0), 1.0, 0.0)
    return im, there


def portions(name, layer):
    files = sorted(glob.glob(os.path.join(src, f'{name}.{layer}.[0-9]*.npy')))
    files = [f for f in files if '.part.' not in f]
    if not files:
        return None
    all_ = [np.load(f) for f in files]
    return sum(all_) / len(all_)


def rotation_free_octahedral(n):
    """Direction (game axes) for every texel of the eight-sided unfolding, first row first."""
    u, v = np.meshgrid((np.arange(n) + 0.5) / n * 2 - 1, (np.arange(n) + 0.5) / n * 2 - 1)
    y = 1 - np.abs(u) - np.abs(v)
    x = np.where(y >= 0, u, (1 - np.abs(v)) * np.where(u >= 0, 1, -1))
    z = np.where(y >= 0, v, (1 - np.abs(u)) * np.where(v >= 0, 1, -1))
    d = np.stack([x, y, z], 2)
    return d / np.linalg.norm(d, axis=2)[..., None]


def look(pano, d):
    """Colour of a round picture (Cycles) in the game's direction d, blended between four pixels."""
    h, w, _ = pano.shape
    bx, by, bz = d[..., 0], -d[..., 2], d[..., 1]
    u = (0.5 - np.arctan2(by, bx) / (2 * np.pi)) * w - 0.5
    v = (np.arcsin(np.clip(bz, -1, 1)) / np.pi + 0.5) * h - 0.5
    x0, y0 = np.floor(u).astype(int), np.clip(np.floor(v).astype(int), 0, h - 2)
    fx, fy = (u - x0)[..., None], np.clip(v - y0, 0, 1)[..., None]
    g = lambda y, x: pano[y, x % w]
    return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy


def main():
    only = a['only'].split(',') if 'only' in a else None  # several of these may run side by side, one for each light map
    t0 = time.time()
    clean = denoiser()
    facts = {k: info[k] for k in ('long', 'repeats', 'nx', 'ny', 'nz', 'wide', 'rounds') if k in info}
    facts['atlases'] = {k: {'size': n} for k, n in info['atlases'].items()}
    for name, size in info['atlases'].items():
        if only and name not in only:
            continue
        for layer in LAYERS:
            im = portions(name, layer)
            if im is None:
                continue
            there = (im[..., :1] >= 0).astype(np.float64)
            full, w = grow(np.maximum(im, 0), there, 2)
            full = clean(fill(full, w).astype(np.float32)).astype(np.float64)
            full = fill(*grow(full * there, there, 2))
            data, level, n = [], full[::-1], size  # glTF counts v from above
            if layer == 'sky':  # soft light
                level, n = half(level, np.ones(level.shape[:2] + (1,)))[0], n // 2
            while n >= 32:
                data.append(bc6h.encode(level))
                level, n = half(level, np.ones(level.shape[:2] + (1,)))[0], n // 2
            open(os.path.join(dst, f'{name}.{layer}.bin'), 'wb').write(b''.join(data))
            np.save(os.path.join(src, f'{name}.{layer}.clean.npy'), full.astype(np.float32))
            print(f'{name}.{layer}: {size}, mean {full[there[..., 0] > 0].mean() * 1e4:.2f} lux, {time.time() - t0:.0f} s', flush=True)
    if only and 'probes' not in only:
        return
    # ---- grid: x across, y = height and the six sides of both layers above each other, z along the street
    g = [portions('grid', layer) for layer in LAYERS]
    if all(q is not None for q in g):
        nx, ny, nz = info['nx'], info['ny'], info['nz']
        # sides in Blender: +x -x +y -y +z -z; in the game +x -x -z +z +y -y
        vol = np.zeros((ny, nz * 12, nx, 4), np.float16)
        vol[..., 3] = 1
        for l, im in enumerate(g):
            im = np.maximum(im, 0).reshape(6, nz, ny, nx, 3)
            for side in range(6):
                vol[:, (l * 6 + side) * nz:(l * 6 + side + 1) * nz, :, :3] = np.transpose(im[side], (1, 0, 2, 3))
        vol.tofile(os.path.join(dst, 'grid.bin'))
        print('grid', vol.shape, 'mean up', [float(np.maximum(q, 0).reshape(6, nz, ny, nx, 3)[4, 1].mean() * 1e4) for q in g], 'lux')
    # ---- round pictures
    N, LEVELS = 256, 6
    rough = [0.0, 0.16, 0.3, 0.48, 0.7, 1.0]
    rng = np.random.default_rng(5)
    rounds = []
    for layer in LAYERS:
        for j in range(len(info['rounds'])):
            pano = portions(f'round{j}', layer)
            if pano is None:
                print('no round', j, layer)
                return write(facts)
            chain = [pano.astype(np.float32)]
            while chain[-1].shape[0] > 32:
                q = chain[-1]
                chain.append((q[0::2, 0::2] + q[1::2, 0::2] + q[0::2, 1::2] + q[1::2, 1::2]) / 4)
            data = []
            for k in range(LEVELS):
                n = N >> k
                d = rotation_free_octahedral(n)
                if k == 0:
                    c = look(pano, d)
                else:
                    # What a surface of this roughness mirrors when one looks straight at it (Karis 2013), from a smaller picture so that lamps do not sparkle.
                    al, count = rough[k] ** 2, 96
                    from_ = chain[min(k // 2 + 0, len(chain) - 1)]
                    xi = (np.arange(count) + 0.5) / count
                    cos = np.sqrt((1 - xi) / (1 + (al * al - 1) * xi))
                    sin = np.sqrt(1 - cos * cos)
                    phi = 2.399963 * np.arange(count)
                    up = np.where(np.abs(d[..., 1:2]) < 0.9, np.array([0, 1, 0]), np.array([1, 0, 0]))
                    tx = np.cross(up, d)
                    tx /= np.linalg.norm(tx, axis=2)[..., None]
                    ty = np.cross(d, tx)
                    turn = rng.uniform(0, 2 * np.pi, d.shape[:2])[..., None] if False else 0
                    c, total = 0, 0
                    for q in range(count):
                        h = tx * sin[q] * np.cos(phi[q] + turn) + ty * sin[q] * np.sin(phi[q] + turn) + d * cos[q]
                        l = 2 * cos[q] * h - d
                        w = np.maximum(0, (l * d).sum(2))[..., None]
                        c, total = c + look(from_, l) * w, total + w
                    c = c / np.maximum(total, 1e-6)
                data.append(c)
            rounds.append(data)
    # One picture of tiles: first all of the sky, then all of the lamps. Every level by itself.
        # Tiles beside each other, a power of two across and down.
    across = 4 if len(rounds) <= 16 else 8
    down = 1 << int(np.ceil(np.log2(len(rounds) / across)))
    facts['tiles'] = [across, down]
    empty = [np.zeros_like(q) for q in rounds[0]]
    level = lambda k: np.concatenate([np.concatenate([(rounds[y * across + x] if y * across + x < len(rounds) else empty)[k] for x in range(across)], 1) for y in range(down)], 0)
    open(os.path.join(dst, 'rounds.bin'), 'wb').write(b''.join(bc6h.encode(level(k)) for k in range(LEVELS)))
    facts['round'] = {'size': N, 'levels': LEVELS, 'rough': rough}
    print('rounds', len(rounds), f'{time.time() - t0:.0f} s')
    write(facts)


def write(facts):
    json.dump(facts, open(os.path.join(dst, 'info.json'), 'w'))


if __name__ == '__main__':
    main()
