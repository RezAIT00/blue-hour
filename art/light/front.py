"""The proof of light: 47.8 m of street with one cast-iron front of three bays in full depth, its lit shop, one street lamp, neighbours, road and pavement.
blender -b --factory-startup -P art/light/front.py -- out/O2/bake/proof.blend
Axes: x right (east), y ahead, z up, metres. The stretch repeats, so its houses are their own neighbours."""
import json
import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rooms import PAINT, build, column, cornice, double_door, frame, globe, neon, pane, pier, room, shop, upper  # noqa: E402
from shapes import Shapes  # noqa: E402

LONG, FRONT, KERB, STEP = 47.8, 7.62, 4.2, 0.15
MAIN = (12.0, 27.0)  # the proof front, metres along this stretch


def house(S, G, R, E, side, at, w, bays, storeys, iron, sash, seed, lit=0.35, shop_lit=True, fine=False, cols=True):
    """S iron and stone, G panes, R rooms, E what shines."""
    rng = random.Random(seed)
    for part in (S, G, R, E):
        if side == 'right':
            part.frame((FRONT, at, STEP), (0, 1, 0), (-1, 0, 0))
        else:
            part.frame((-FRONT, at + w, STEP), (0, -1, 0), (1, 0, 0))
    G0, U = 4.75, 4.05
    bw = w / bays
    total = G0 + U * (storeys - 1) + 1.15
    # ---- the shop front
    S.density = 1.0
    head = 3.98
    S.box((0, -0.45, 0), (w, 0.16, 0.10), 'granite', 0.012, 'zxXy')
    piers = [0.24] + [k * bw for k in range(1, bays)] + [w - 0.24]
    for u in piers:
        pier(S, u, 0.48, 0.10, head - 0.10, iron)
    for k in range(bays):
        mid = (k + 0.5) * bw
        if cols:
            column(S, mid, -0.10, 0.10, head - 0.10, 0.115, iron)
        else:
            pier(S, mid, 0.28, 0.10, head - 0.10, iron)
        left, right = piers[k] + 0.24, piers[k + 1] - 0.24
        for i, (a, b) in enumerate(((left, mid - 0.10), (mid + 0.10, right))):
            door = k == bays // 2 and i == 0
            if door:
                double_door(S, G, a, b, 0.10, head, sash)
                continue
            S.box((a, -0.36, 0.10), (b, -0.22, 0.52), iron, 0.006, 'xXz')
            for p, q in ((a + 0.08, (a + b) / 2 - 0.05), ((a + b) / 2 + 0.05, b - 0.08)):
                frame(S, p, q, 0.17, 0.46, -0.215, 0.03, iron, 0.03)
            S.drawn(a, b, [(-0.36, 0.565), (-0.17, 0.555), (-0.155, 0.54), (-0.16, 0.52), (-0.19, 0.51), (-0.22, 0.495)], sash, False)
            frame(S, a, b, 0.55, head, -0.30, 0.05, sash, 0.09)
            S.box((a + 0.05, -0.35, 3.02), (b - 0.05, -0.24, 3.10), sash, 0.008, 'xX')
            m = (a + b) / 2
            S.box((m - 0.02, -0.33, 3.10), (m + 0.02, -0.27, head - 0.05), sash, 0.004, 'zZ')
            pane(G, a + 0.04, b - 0.04, 0.60, 3.03, -0.30, 'shopGlass')
            pane(G, a + 0.04, m - 0.015, 3.09, head - 0.04, -0.30, 'shopGlass')
            pane(G, m + 0.015, b - 0.04, 3.09, head - 0.04, -0.30, 'shopGlass')
    S.drawn(0, w, cornice(G0, G0 - head, 0.42), iron)
    if fine:
        for u in np.arange(0.06, w - 0.1, 0.17):
            S.box((u, 0.09, G0 - 0.31), (u + 0.09, 0.185, G0 - 0.215), iron, 0, 'yZ')
    if shop_lit:
        shop(R, E, w, 4.35, rng, seed in (33, 51))
        if seed in (33, 51):
            neon(E, 0.7, w - 0.7, 3.5, 'neonBlue' if seed == 33 else 'neonRed')
    else:
        room(R, 0.2, w - 0.2, 5.0, 0.1, 4.3, 'plasterDark', 'floor', 'plasterDark')
        globe(E, (w * 0.3, -4.2, 2.6), 0.08, 'dim')
    # ---- the floors above
    for f in range(1, storeys):
        S.density = 1.0 if f == 1 else 0.6 if f == 2 else 0.4
        z = G0 + U * (f - 1)
        tall = U - 0.62
        for u in piers:
            pier(S, u, 0.44, z, tall, iron, 0.05)
        for k in range(bays):
            mid = (k + 0.5) * bw
            if cols:
                column(S, mid, -0.10, z, tall, 0.10, iron, 14 if f < 3 else 0)
            else:
                pier(S, mid, 0.30, z, tall, iron, 0.03)
            left, right = piers[k] + 0.22, piers[k + 1] - 0.22
            # the wall below the sills
            for a, b in ((left, mid - 0.09), (mid + 0.09, right)):
                S.box((a, -0.34, z - 0.02), (b, -0.12, z + 0.42), iron, 0.006, 'xXz')
                frame(S, a + 0.07, b - 0.07, z + 0.07, z + 0.36, -0.115, 0.035, iron, 0.03)
                upper(S, G, R, E, a, b, z + 0.42, tall - 0.42, rng, iron, sash, fine)
            burning = rng.random() < lit
            deep = rng.uniform(4.5, 6.5)
            room(R, k * bw + 0.1, (k + 1) * bw - 0.1, deep, z + 0.02, z + U - 0.40, 'plaster' if burning or rng.random() < 0.4 else 'plasterDark', 'floor')
            if burning:
                for n in range(rng.choice([1, 2, 3])):
                    u, d, low = k * bw + rng.uniform(1.0, bw - 1), -rng.uniform(1.4, 3.6), z + rng.uniform(2.1, 2.8)
                    globe(E, (u, d, low), rng.uniform(0.11, 0.18), 'opal' if rng.random() < 0.6 else 'dim')
                    R.pipe([(u, d, low + 0.12), (u, d, z + U - 0.4)], 0.006, 'black', 4)
                R.box((k * bw + 0.6, -deep, z + 0.02), (k * bw + bw * 0.6, -deep + 0.4, z + 2.2), 'shelf', 0.01, 'zy')
                R.box((k * bw + bw * 0.68, -deep, z + 1.2), (k * bw + bw * 0.9, -deep + 0.04, z + 2.3), rng.choice(['cobalt', 'terracotta', 'celadon']), 0.004, 'y')
        last = f == storeys - 1
        S.drawn(0, w, cornice(z + U + (0.55 if last else 0), (1.17 if last else 0.62), 0.78 if last else 0.27, 0, 0.40), iron)
        if last:
            n = bays * 4
            for i in range(n + 1):
                u = 0.12 + (w - 0.24) * i / n
                top = z + U + 0.55 - 1.17 * 0.27
                S.drawn(u - 0.07, u + 0.07, [(0.02, top + 0.002), (0.48, top), (0.50, top - 0.05), (0.47, top - 0.10), (0.36, top - 0.13), (0.24, top - 0.15), (0.17, top - 0.22), (0.15, top - 0.32), (0.10, top - 0.38), (0.04, top - 0.40)], iron)
        elif fine and f < 3:
            for u in np.arange(0.06, w - 0.1, 0.17):
                S.box((u, 0.06, z + U - 0.255), (u + 0.09, 0.13, z + U - 0.185), iron, 0, 'yZ')
    # ---- roof and side walls, seldom seen, but they stop the sky
    S.density = 0.15
    top = G0 + U * (storeys - 1)
    S.sheet(np.array([[(0, -12, top + 0.3), (w, -12, top + 0.3)], [(0, -0.3, top + 0.3), (w, -0.3, top + 0.3)]]), 'plasterDark')
    S.sheet(np.array([[(0, -0.35, 0), (0, -12, 0)], [(0, -0.35, top + 0.6), (0, -12, top + 0.6)]]), 'brick')
    S.sheet(np.array([[(w, -12, 0), (w, -0.35, 0)], [(w, -12, top + 0.6), (w, -0.35, top + 0.6)]]), 'brick')
    S.density = 1.0
    del total


def street_lamp(S, E, x, y, mat='lampPost'):
    """A crook lamp on the kerb, bending over the road, 7 m."""
    s = -1 if x > 0 else 1  # towards the road
    S.frame((x, y, STEP), (s, 0, 0), (0, s, 0))
    E.frame((x, y, STEP), (s, 0, 0), (0, s, 0))
    S.box((-0.21, -0.21, 0), (0.21, 0.21, 0.09), mat, 0.02, 'z')
    S.lathe((0, 0, 0.09), [(0.195, 0), (0.195, 0.10), (0.18, 0.13), (0.165, 0.14), (0.165, 0.62), (0.175, 0.64), (0.18, 0.67), (0.165, 0.70), (0.13, 0.76), (0.105, 0.90), (0.10, 0.98), (0.115, 1.0), (0.118, 1.03), (0.10, 1.06), (0.082, 1.10)], mat, 24, flutes=8, deep=0.012)
    S.lathe((0, 0, 1.18), [(0.078, 0), (0.066, 2.6), (0.055, 4.55)], mat, 48, flutes=12, deep=0.008)
    S.lathe((0, 0, 5.70), [(0.056, 0), (0.085, 0.02), (0.09, 0.05), (0.07, 0.08), (0.05, 0.11), (0.045, 0.14)], mat, 20)
    way = [(0, 0, 5.8), (0, 0, 6.3)] + [(0.62 - 0.62 * math.cos(a), 0, 6.3 + 0.66 * math.sin(a)) for a in np.linspace(0.12, math.pi * 1.0, 18)] + [(1.24, 0, 6.18), (1.24, 0, 6.08)]
    S.pipe(way, np.linspace(0.044, 0.026, len(way)), mat, 12)
    S.pipe([(0.03 + 0.34 * (1 - math.exp(-t * 0.42)) * math.cos(t + 2.2) + 0.33, 0, 6.35 + 0.30 * math.exp(-t * 0.25) * math.sin(t + 2.2)) for t in np.linspace(0, 9, 34)], np.linspace(0.016, 0.008, 34), mat, 8)
    S.lathe((1.24, 0, 5.70), [(0.255, 0), (0.262, 0.012), (0.25, 0.03), (0.215, 0.10), (0.15, 0.19), (0.095, 0.25), (0.075, 0.30), (0.075, 0.36), (0.05, 0.39), (0.028, 0.42)], mat, 28)
    S.lathe((1.24, 0, 5.70), [(0.14, 0.17), (0.205, 0.095), (0.24, 0.03), (0.252, 0.0)], 'white', 28)  # white inside of the shade
    E.lathe((1.24, 0, 5.57), [(0.004, 0), (0.06, 0.012), (0.105, 0.045), (0.128, 0.10), (0.125, 0.16), (0.10, 0.22), (0.07, 0.26)], 'street', 20)


def ground(S):
    S.frame((0, 0, 0), (1, 0, 0), (0, 1, 0))

    def flat(x0, x1, y0, y1, z, mat):
        nx, ny = max(1, int((x1 - x0) / 1.5)), max(2, int((y1 - y0) / 1.5))
        S.sheet(np.array([[(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z) for i in range(nx + 1)] for j in range(ny + 1)]), mat)
    half = LONG / 2
    for k in range(2):
        a, b = k * half, (k + 1) * half
        flat(-KERB, KERB, a, b, 0, 'road')
        flat(-FRONT, -KERB - 0.2, a, b, STEP, 'pave')
        lo, hi = max(a, MAIN[0]), min(b, MAIN[1])
        flat(KERB + 0.2, FRONT - 1.55, a, b, STEP, 'pave')
        for p, q, m in ((a, lo, 'pave'), (lo, hi, 'vault'), (hi, b, 'pave')):
            if q > p:
                flat(FRONT - 1.55, FRONT, p, q, STEP, m)
        for s in (-1, 1):  # behind the joints
            x0, x1 = sorted((s * (KERB + 0.008), s * (KERB + 0.2)))
            S.box((x0, a, -0.02), (x1, b, STEP - 0.006), 'kerb', 0, 'zyY')
        n = 6
        for j in range(n):
            p, q = a + half * j / n, a + half * (j + 1) / n
            for s in (-1, 1):
                x0, x1 = sorted((s * KERB, s * (KERB + 0.2)))
                S.box((x0, p + 0.003, -0.02), (x1, q - 0.003, STEP + 0.001), 'kerb', 0.03, 'zyY')


def main():
    out = sys.argv[sys.argv.index('--') + 1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    main_, near, inside, inside2, glass, lamp, flat = (Shapes() for _ in range(7))
    near.plain = inside2.plain = True
    house(main_, glass, inside, lamp, 'right', MAIN[0], MAIN[1] - MAIN[0], 3, 5, 'cream', 'ironDark', 11, 0.42, True, True)
    street_lamp(main_, lamp, KERB + 0.42, MAIN[0] + 6.4)
    rows = [('right', 0.0, 12.0, 3, 5, 'ironGreen', 'ironDark', 21, 0.3, False), ('right', 27.0, 11.2, 3, 6, 'ironRust', 'ironDark', 33, 0.35, True), ('right', 38.2, 9.6, 2, 5, 'ironBlue', 'door', 42, 0.3, False),
            ('left', 0.0, 9.4, 2, 5, 'ironBlue', 'ironDark', 51, 0.35, True), ('left', 9.4, 13.6, 3, 5, 'ironDark', 'ironDark', 63, 0.4, False), ('left', 23.0, 11.6, 3, 6, 'cream', 'ironGreen', 74, 0.3, True), ('left', 34.6, 13.2, 3, 5, 'ironGreen', 'ironDark', 85, 0.35, False)]
    for side, at, w, bays, floors, iron, sash, seed, lit, open_ in rows:
        house(near, glass, inside2, lamp, side, at, w, bays, floors, iron, sash, seed, lit, open_, False)
    ground(flat)
    build('main', main_, 2048, 'main')
    build('near', near, 2048, 'near')
    build('inside', inside, 1024, 'inside')
    build('inside2', inside2, 2048, 'inside2')
    build('ground', flat, 1024, 'ground')
    build('lamp', lamp, 0, None)
    build('glass', glass, 0, None)
    bpy.context.scene['long'] = LONG
    paints = {k: {'id': v[1], 'params': {'color': v[0], **v[2]} if v[1] != 'emitter' else v[2]} for k, v in PAINT.items()}
    os.makedirs('public/light/proof', exist_ok=True)
    json.dump({'long': LONG, 'paints': paints}, open('public/light/proof/paints.json', 'w'), indent=1)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=False)


main()
