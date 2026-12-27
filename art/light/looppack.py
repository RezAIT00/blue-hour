"""Takes the portions of loop.py together, cleans them of noise and writes what the game loads.
blender -b --factory-startup -P art/light/looppack.py -- --in out/O2/bake/loop --out public/light/loop --only field.sky     (looppack.mjs runs all of them side by side)
Field: how much light comes to a point, and below it in the same picture from where (`way`: x right, y up, z towards us, 0.5 is from everywhere the same). BC6H, slices above each other."""
import json
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bc6h  # noqa: E402
import pack  # noqa: E402

a, src, dst, info = pack.a, pack.src, pack.dst, pack.info
part, layer = a['only'].split('.')
t0 = time.time()
LUM = np.array([0.2126, 0.7152, 0.0722])
load = lambda name: np.load(os.path.join(src, name + '.npy'))
said = lambda text: print(f'PACK {part}.{layer}: {text}, {time.time() - t0:.0f} s', flush=True)


def put(name, *levels):
    open(os.path.join(dst, name), 'wb').write(b''.join(bc6h.encode(q) for q in levels))


def halves(im):
    return (im[0::2, 0::2] + im[1::2, 0::2] + im[0::2, 1::2] + im[1::2, 1::2]) / 4


def field():
    S, U, L = 2 * len(info['slices']), info['up'], info['along']
    cube = lambda what: np.stack([load(f'field{k}.{what}') for k in range(6)]).reshape(6, S, U, L, -1)
    there = (cube('inside').mean(0) < 0.22)[..., 0]
    e = np.maximum(cube(layer), 0).astype(np.float32)
    # Points in a wall take the light of their neighbours, first of the one nearer to the middle of the street.
    w, start = there.astype(np.float32), there.mean()
    e *= w[None, ..., None]
    middle = np.where(np.arange(S) < S // 2, 1, -1)
    for _ in range(14):
        if (w > 0).all():
            break
        sum_, got = np.zeros_like(e), np.zeros_like(w)

        def add(q, qw, k):
            nonlocal sum_, got
            sum_ += q * (qw * k)[None, ..., None]
            got += qw * k
        inner, innerw = np.zeros_like(e), np.zeros_like(w)
        for s in range(S):
            inner[:, s], innerw[s] = e[:, s + middle[s]], w[s + middle[s]]
        add(inner, innerw, 6.0)
        for axis, by in ((1, 1), (1, -1), (2, 1), (2, -1)):
            q, qw = np.roll(e, by, axis + 1), np.roll(w, by, axis).copy()
            if axis == 1:
                qw[:, 0 if by == 1 else -1] = 0
            add(q, qw, 1.0)
        new = (w == 0) & (got > 0)
        e = np.where(new[None, ..., None], sum_ / np.maximum(got, 1e-9)[None, ..., None], e)
        w = np.where(new, 1.0, w).astype(np.float32)
    said(f'{(1 - start) * 100:.0f} % of the points lie in walls')
    clean = pack.denoiser()
    m = 16
    for k in range(6):
        for s in range(S):
            q = np.concatenate([e[k, s][:, -m:], e[k, s], e[k, s][:, :m]], 1)  # a ring
            e[k, s] = clean(q)[:, m:-m]
    # Blender's sides: +x -x +y -y +z -z. Light that falls on a face that looks along n is about light * (1 + way . n).
    y = e @ LUM
    light = e.mean(0)
    way = np.stack([y[0] - y[1], y[4] - y[5], y[3] - y[2]], -1) / 2 / np.maximum(y.mean(0), 1e-9)[..., None]
    way = np.clip(way, -1, 1)
    back = lambda k, n: light * (1 + way @ np.array(n))[..., None] - e[k]
    err = [float(np.sqrt((back(k, n)[there] ** 2).mean()) / e[k][there].mean()) for k, n in enumerate(((1, 0, 0), (-1, 0, 0), (0, 0, -1), (0, 0, 1), (0, 1, 0), (0, -1, 0)))]
    said('left over by the simple form, of the mean: ' + ' '.join(f'{q:.2f}' for q in err))
    # Right behind a shop window it is ten times brighter than on the wall beside it, and the edge of every column would take that for its own light.
    lum = (light @ LUM)[..., None] * 1e4
    light = light * np.where(lum > 26, (26 + (lum - 26) * 0.3) / np.maximum(lum, 1e-6), 1)
    # Whoever asks for a point inside a wall is in a corner or a narrow gap: the top of a capital close under its beam shone white before every shop.
    light *= np.where(there, 1, 0.4)[..., None]
    light, way = light.reshape(S * U, L, 3), way.reshape(S * U, L, 3) * 0.5 + 0.5
    np.save(os.path.join(src, f'field.{layer}.clean.npy'), light.astype(np.float32))
    if layer == 'sky':
        way = halves(way * light) / np.maximum(halves(light), 1e-9)
        light = halves(light)
    put(f'field.{layer}.bin', light, way)  # one below the other in one picture: a shader may hold sixteen, and the road needs them all
    said(f'mean {light.mean() * 1e4:.2f} lux, {light.shape}')


def rounds():
    """With the lamps, and below them in the same picture with the sky."""
    # What a smooth thing mirrors stands in the pictures of the fronts: here 128 dots a side are enough. The game asks for level rough ** 0.8 * 4.
    N, LEVELS, rough = 128, 5, [0.0, 0.18, 0.42, 0.7, 1.0]
    out, many = [], len(info['rounds'])
    for j in range(2 * many):
        pano = load(f"round{j % many}.{'sky' if j >= many else 'lamps'}").astype(np.float32)
        chain = [pano]
        while chain[-1].shape[0] > 16:
            chain.append(halves(chain[-1]))
        data = []
        for k in range(LEVELS):
            n = N >> k
            d = pack.rotation_free_octahedral(n)
            if rough[k] == 0:
                data.append(pack.look(pano, d))
                continue
            al, count = rough[k] ** 2, 64
            from_ = chain[min(1 if rough[k] < 0.3 else 2 if rough[k] < 0.8 else 3, len(chain) - 1)]
            xi = (np.arange(count) + 0.5) / count
            cos = np.sqrt((1 - xi) / (1 + (al * al - 1) * xi))
            sin, phi = np.sqrt(1 - cos * cos), 2.399963 * np.arange(count)
            up = np.where(np.abs(d[..., 1:2]) < 0.9, np.array([0, 1, 0]), np.array([1, 0, 0]))
            tx = np.cross(up, d)
            tx /= np.linalg.norm(tx, axis=2)[..., None]
            ty = np.cross(d, tx)
            c, total = 0, 0
            for q in range(count):
                h = tx * sin[q] * np.cos(phi[q]) + ty * sin[q] * np.sin(phi[q]) + d * cos[q]
                l = 2 * cos[q] * h - d
                w = np.maximum(0, (l * d).sum(2))[..., None]
                c, total = c + pack.look(from_, l) * w, total + w
            data.append(c / np.maximum(total, 1e-6))
        out.append(data)
    across = 8
    down = -(-many // across)
    empty = [np.zeros_like(q) for q in out[0]]
    tile = lambda k, y, x: (out[(many if y >= down else 0) + (y % down) * across + x] if (y % down) * across + x < many else empty)[k]
    put('rounds.bin', *[np.concatenate([np.concatenate([tile(k, y, x) for x in range(across)], 1) for y in range(2 * down)], 0) for k in range(LEVELS)])
    said(f'{len(out)} of {N}, {across} x {2 * down}, levels {LEVELS}')


def fronts():
    """Right side, left side with the lamps, then both with the sky in half the height. Rows from the road upwards."""
    get = lambda side, what: np.concatenate([load(f'front{side}{j}.{what}') for j in range(8)], 1).astype(np.float32)
    flat = lambda im: (im[0::2] + im[1::2]) / 2
    level = np.concatenate([get('R', 'lamps'), get('L', 'lamps'), flat(get('R', 'sky')), flat(get('L', 'sky'))], 0)
    data = [level]
    while len(data) < 5:
        data.append(halves(data[-1]))
    put('fronts.bin', *data)
    said(f'{level.shape}, {(level.sum(2) == 0).mean():.2f} empty')


# Baked fine, kept half as large: 4 cm a dot is enough where nobody stands still, and it is a megabyte less before the first run. Not `cg_28`: its islands lie so close that lamp light ran along the panels as golden lines.
HALF = {'bs_72'}


def map_():
    name, size = part, info['maps'][part]
    im = load(f'{name}.{layer}')
    if os.path.exists(os.path.join(src, f'{name}+.{layer}.npy')):  # patches that lie on the road
        over = load(f'{name}+.{layer}')
        im = np.where(over[..., :1] >= 0, over, im)
    there = (im[..., :1] >= 0).astype(np.float64)
    full, w = pack.grow(np.maximum(im, 0), there, 2)
    full = pack.denoiser()(pack.fill(full, w).astype(np.float32)).astype(np.float64)
    full = pack.fill(*pack.grow(full * there, there, 2))
    level, data = full[::-1], []  # the game counts v from the first row
    if name in HALF:
        level = halves(level)
    if layer == 'sky':
        level = halves(level)
    while len(data) < (1 if layer == 'sky' else 2):  # as many as src/materials/baked.ts takes
        data.append(level)
        level = halves(level)
    put({'cg': 'cg_ground', 'bs': 'bs_ground'}.get(name, name) + f'.{layer}.bin', *data)
    said(f'{size}, mean {full[there[..., 0] > 0].mean() * 1e4:.2f} lux')


{'field': field, 'rounds': rounds, 'fronts': fronts}.get(part, map_)()
