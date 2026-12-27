"""Rooms, shops, sashes, doors and lamps of the proof, for every front of the street. Runs in Blender beside shapes.py.

A lit shop in one line, in any file of Blender (objects with UV1, UV2, atlas and emitters, ready for art/light/bake.py):
    import sys; sys.path.insert(0, 'art/light'); from rooms import put_shop
    put_shop('cg_28_shop', at=(7.62, 91.2, 0.13), along=(0, 1, 0), out=(-1, 0, 0), w=15.0, h=4.35, seed=11)
`at` is the foot of the front at its lower end, `along` runs along the front, `out` points into the street; the room lies behind.
Single parts: S = Shapes(); S.frame(at, along, out); then upper() for a window with two sashes and a blind, double_door(), column(), pier(), globe(), pot().
The objects are called `<name>.<paint>`; PAINT says which material of src/materials that is, public/light/proof/paints.json is the same for the game."""
import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import Shapes  # noqa: E402

# name: colour as a painter gives it, id in src/materials, knobs
PAINT = {
    'cream': (0xcfc6b2, 'castIron', {'chips': 0.3, 'dirt': 0.55}), 'ironDark': (0x2e3532, 'castIron', {'chips': 0.35, 'dirt': 0.4}),
    'ironGreen': (0x4c5f55, 'castIron', {'chips': 0.4, 'dirt': 0.5}), 'ironBlue': (0x6b7783, 'castIron', {'chips': 0.4, 'dirt': 0.6}),
    'ironRust': (0x8a5b48, 'castIron', {'chips': 0.5, 'dirt': 0.6}), 'lampPost': (0x20261f, 'castIron', {'chips': 0.2, 'dirt': 0.4}),
    'brick': (0x7c4a3a, 'brick', {}), 'granite': (0x8b8880, 'stone', {}), 'door': (0x3a2a20, 'timber', {'wet': 0.2}), 'brass': (0xc9a45c, 'brass', {'wet': 0.2}),
    'plaster': (0xd9d2c6, 'plaster', {'wet': 0, 'detail': 0.25}), 'plasterDark': (0x7d776d, 'plaster', {'wet': 0, 'detail': 0.25}), 'floor': (0x7a5a3e, 'timber', {'wet': 0}), 'shelf': (0x9a7651, 'timber', {'wet': 0}),
    'wall': (0x59645c, 'plaster', {'wet': 0, 'detail': 0.3}), 'ceiling': (0xb9b1a3, 'plaster', {'wet': 0, 'detail': 0.2}), 'brickIn': (0x9a5f48, 'brick', {'wet': 0}),
    'white': (0xe6e0d4, 'plaster', {'wet': 0, 'roughness': 0.45}), 'celadon': (0x8fae9b, 'plaster', {'wet': 0, 'roughness': 0.3}), 'cobalt': (0x2f4f86, 'plaster', {'wet': 0, 'roughness': 0.3}),
    'terracotta': (0xb0623f, 'plaster', {'wet': 0, 'roughness': 0.7}), 'black': (0x26241f, 'plaster', {'wet': 0, 'roughness': 0.4}), 'cloth': (0xc9bda4, 'canvas', {'wet': 0, 'twoSided': 1}),
    'road': (0x3f4144, 'asphalt', {}), 'pave': (0x77766f, 'pavement', {}), 'kerb': (0x84827b, 'kerb', {'gutter': 0}), 'vault': (0x4a4c4a, 'vaultGlass', {}),
    'shopGlass': (0xffffff, 'shopGlass', {'dirt': 0.05}), 'window': (0xffffff, 'shopGlass', {'density': 0.3, 'dirt': 0.07}), 'opal': (0xffffff, 'emitter', {'kelvin': 2900, 'nits': 3400}),
    'stripCool': (0xffffff, 'emitter', {'kelvin': 5200, 'nits': 1500}), 'opalCool': (0xffffff, 'emitter', {'kelvin': 4600, 'nits': 3000}),
    'neonBlue': (0xffffff, 'emitter', {'color': 0x2a5cff, 'nits': 420}), 'neonRed': (0xffffff, 'emitter', {'color': 0xff3a22, 'nits': 900}),
    'strip': (0xffffff, 'emitter', {'kelvin': 3600, 'nits': 1100}), 'street': (0xffffff, 'emitter', {'kelvin': 3000, 'nits': 15000}), 'dim': (0xffffff, 'emitter', {'kelvin': 2700, 'nits': 2200}),
}


def cornice(top, tall, out, back=0.0, frieze=0.45):
    """An entablature from above to below: crown, corona, bed, frieze, architrave. (out, up) points."""
    p = [(back - 0.35, top + 0.02), (out - 0.02, top - 0.01), (out, top - 0.03)]
    crown = tall * 0.16
    for i in range(1, 7):  # cyma: hollow above, round below
        a = i / 6
        p.append((out - out * 0.30 * (a - math.sin(2 * math.pi * a) / (2 * math.pi) * 0.9), top - 0.03 - crown * a))
    z = top - 0.03 - crown
    o = out * 0.70
    p += [(o - 0.02, z), (o - 0.02, z - tall * 0.09), (o - 0.045, z - tall * 0.09), (o * 0.42 + 0.02, z - tall * 0.10)]
    z -= tall * 0.10
    for i in range(1, 5):
        a = i / 4 * math.pi / 2
        p.append((o * 0.42 + 0.02 - (o * 0.42 - 0.05) * math.sin(a), z - tall * 0.09 * (1 - math.cos(a))))
    z -= tall * 0.09 + 0.01
    p += [(0.045, z), (0.045, z - tall * frieze)]
    z -= tall * frieze
    p += [(0.085, z - 0.012), (0.095, z - 0.03), (0.085, z - 0.048), (0.065, z - 0.05), (0.065, z - tall * 0.09), (0.05, z - tall * 0.09 - 0.004), (0.05, top - tall), (-0.30, top - tall)]
    return p


def column(S, u, d, z, tall, r, mat, flutes=16):
    """A slim cast column: plinth, attic base, fluted shaft, collar, bell with two rows of leaves, abacus."""
    S.box((u - r * 1.45, d - r * 1.45, z), (u + r * 1.45, d + r * 1.45, z + r * 0.7), mat, 0.006, 'z')
    b = z + r * 0.7
    S.lathe((u, d, b), [(r * 1.38, 0)] + [(r * (1.22 + 0.18 * math.cos(a)), r * (0.25 + 0.25 * math.sin(a))) for a in np.linspace(-1.2, 1.5, 6)]
            + [(r * 1.12, r * 0.55), (r * 1.08, r * 0.72)] + [(r * (1.10 + 0.12 * math.cos(a)), r * (0.88 + 0.16 * math.sin(a))) for a in np.linspace(-1.3, 1.4, 5)] + [(r * 1.0, r * 1.08)], mat, 20)
    foot, head = r * 1.79, tall - r * 3.6
    S.lathe((u, d, z), [(r, foot), (r, foot + (head - foot) * 0.33), (r * 0.94, foot + (head - foot) * 0.7), (r * 0.87, head)], mat, flutes * 3 if flutes else 20, flutes=flutes, deep=r * 0.13)
    S.lathe((u, d, z), [(r * 0.90, head - 0.01), (r * 1.02, head + 0.005), (r * 1.02, head + 0.03), (r * 0.9, head + 0.04), (r * 0.88, head + r * 0.5), (r * 0.95, head + r * 1.6), (r * 1.2, head + r * 2.6), (r * 1.42, tall - r * 0.42)], mat, 20)
    for row, (n, up, high, lean) in enumerate(() if S.plain else ((8, 0.35, 1.25, 0.42), (8, 1.35, 1.35, 0.62))):
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * row) / n
            c, s = math.cos(a), math.sin(a)
            grid = []
            for t in np.linspace(0, 1, 6):
                out = r * (0.93 + 0.06 * t + lean * max(0, t - 0.45) ** 1.6 * 2.2)
                h = head + r * (up + high * (t - 0.55 * max(0, t - 0.72) ** 1.3 * 4))
                wide = r * 0.36 * math.sqrt(max(0.02, 1 - (t * 0.95) ** 3))
                grid.append([(u + c * out - s * q * wide, d + s * out + c * q * wide - 0.0, z + h - 0.10 * r * q * q) for q in (1, 0.5, 0, -0.5, -1)])
            S.sheet(np.array(grid)[:, ::-1], mat)
    S.box((u - r * 1.5, d - r * 1.5, z + tall - r * 0.45), (u + r * 1.5, d + r * 1.5, z + tall), mat, 0.006, '')


def pier(S, u, w, z, tall, mat, out=0.07):
    """A square cast pilaster with a sunk panel, plinth and moulded head."""
    S.box((u - w / 2, -0.34, z), (u + w / 2, out - 0.022, z + tall), mat, 0.004, 'zZy')
    for a, b in ((u - w / 2, u - w / 2 + 0.075), (u + w / 2 - 0.075, u + w / 2)):
        S.box((a, out - 0.03, z + 0.5), (b, out, z + tall - 0.36), mat, 0.007, 'y')
    for a, b in ((z + 0.30, z + 0.52), (z + tall * 0.52, z + tall * 0.52 + 0.12), (z + tall - 0.42, z + tall - 0.3)):
        S.box((u - w / 2, out - 0.03, a), (u + w / 2, out + 0.001, b), mat, 0.007, 'y')
    S.lathe((u, out - 0.024, z + tall * 0.52 + 0.06), [(0.055, 0.0)], mat) if False else None
    S.box((u - w / 2 - 0.03, -0.3, z), (u + w / 2 + 0.03, out + 0.035, z + 0.30), mat, 0.012, 'zy')
    for k, (a, h) in enumerate(((0.02, 0.05), (0.045, 0.05), (0.075, 0.07))):
        S.box((u - w / 2 - a, -0.3, z + tall - 0.17 + k * 0.05), (u + w / 2 + a, out + a, z + tall - 0.17 + k * 0.05 + h), mat, 0.01, 'y')


def frame(S, a, b, z0, z1, d, thick, mat, deep=0.06):
    """Four bars round an opening."""
    S.box((a, d - deep / 2, z0), (a + thick, d + deep / 2, z1), mat, 0.005)
    S.box((b - thick, d - deep / 2, z0), (b, d + deep / 2, z1), mat, 0.005)
    S.box((a + thick, d - deep / 2, z0), (b - thick, d + deep / 2, z0 + thick * 1.2), mat, 0.005, 'xX')
    S.box((a + thick, d - deep / 2, z1 - thick), (b - thick, d + deep / 2, z1), mat, 0.005, 'xX')


def pane(G, a, b, z0, z1, d, mat):
    """No two panes hang quite alike: each leans by up to half a degree, so each mirrors another piece of the street."""
    lean = random.Random(f'{a:.2f} {z0:.2f} {G.origin[0]:.1f} {G.origin[1]:.1f}')
    u, v = (lean.gauss(0, 0.0035) for _ in range(2))
    at = lambda x, z: (x, d + max(-0.012, min(0.012, u * (x - (a + b) / 2) + v * (z - (z0 + z1) / 2))), z)
    G.sheet(np.array([[at(b, z0), at(a, z0)], [at(b, z1), at(a, z1)]]), mat)


def room(R, a, b, deep, z0, z1, wall, floor, ceiling='plaster'):
    """Five inner sides, seen from inside."""
    def side(p, q, r, m, nu, nv):
        p, q, r = map(np.array, (p, q, r))
        R.sheet(np.array([[p + (q - p) * i / nu + (r - p) * j / nv for i in range(nu + 1)] for j in range(nv + 1)]), m)
    f = -0.36
    side((a, -deep, z0), (b, -deep, z0), (a, f, z0), floor, 4, 4)
    side((b, -deep, z1), (a, -deep, z1), (b, f, z1), ceiling, 4, 4)
    side((b, -deep, z0), (a, -deep, z0), (b, -deep, z1), wall, 4, 2)
    side((a, -deep, z0), (a, f, z0), (a, -deep, z1), wall, 4, 2)
    side((b, f, z0), (b, -deep, z0), (b, f, z1), wall, 4, 2)


def double_door(S, G, a, b, z, head, sash):
    """Two glazed leaves with brass handles under a light, in a cast frame."""
    frame(S, a, b, z, head, -0.31, 0.07, sash, 0.12)
    S.box((a + 0.07, -0.37, 2.62), (b - 0.07, -0.25, 2.72), sash, 0.006, 'xX')
    pane(G, a + 0.06, b - 0.06, 2.71, head - 0.06, -0.31, 'shopGlass')
    m = (a + b) / 2
    for p, q in ((a + 0.075, m - 0.004), (m + 0.004, b - 0.075)):
        frame(S, p, q, 0.115, 2.61, -0.33, 0.11, 'door', 0.05)
        S.box((p + 0.11, -0.352, 0.24), (q - 0.11, -0.308, 0.62), 'door', 0.006, 'xXz')
        pane(G, p + 0.10, q - 0.10, 0.61, 2.51, -0.33, 'shopGlass')
        S.box((p + 0.02, -0.307, 0.13), (q - 0.02, -0.301, 0.34), 'brass', 0.002, 'y')
    for u in (m - 0.075, m + 0.075):
        S.pipe([(u, -0.305, 1.02), (u, -0.245, 1.03), (u, -0.24, 1.06), (u, -0.24, 1.44), (u, -0.245, 1.47), (u, -0.305, 1.48)], 0.012, 'brass', 8)


def globe(E, at, r, mat):
    E.lathe(at, [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(-1.55, 1.55, 9)], mat, 14)


def pot(R, at, rng, size=1.0):
    kind = rng.randrange(5)
    mat = rng.choice(['white', 'white', 'celadon', 'cobalt', 'terracotta', 'black', 'celadon'])
    h, r = size * rng.uniform(0.16, 0.42), size * rng.uniform(0.07, 0.13)
    shape = [lambda t: 0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.15)), lambda t: 0.4 + 0.6 * math.sin(math.pi * t * 0.9 + 0.25) if t < 0.75 else 0.32 + 0.2 * (t - 0.75) * 4,
             lambda t: 0.5 + 0.5 * t ** 0.7, lambda t: 1 - 0.72 * t ** 2.2, lambda t: 0.8 + 0.2 * math.cos(6 * t)][kind]
    if kind == 2:
        h *= 0.45
        r *= 1.7
    R.lathe(at, [(0.55 * r * shape(0), 0)] + [(r * shape(t), h * t) for t in np.linspace(0.02, 1, 9)] + [(r * shape(1) * 0.86, h * 0.985), (r * 0.5 * shape(1), h * 0.6)], mat, 16)


def neon(E, a, b, z, mat, d=-0.5):
    """One line of glass tube behind the panes: along the head and down one side."""
    E.pipe([(a, d, z - 1.5), (a, d, z - 0.12), (a + 0.03, d, z - 0.03), (a + 0.12, d, z), (b, d, z)], 0.011, mat, 8)


def shop(R, E, w, h, rng, cool=False):
    """A lit shop for lamps and pots, 9 m deep."""
    room(R, 0.2, w - 0.2, 9.0, 0.10, h, 'wall', 'floor', 'ceiling')
    # The side walls: old brick with pictures on it, and a low shelf in front.
    for a, b, k in ((0.2, 0.225, 1), (w - 0.225, w - 0.2, -1)):
        R.box((a, -9.0, 0.1), (b, -0.45, h), 'brickIn', 0, 'zZyY')
        edge = b if k > 0 else a
        for d, z, l, t, c in ((-1.5, 1.5, 0.8, 1.1, 'cobalt'), (-2.7, 1.65, 0.6, 0.8, 'white'), (-3.7, 1.45, 0.9, 1.2, 'terracotta'), (-5.6, 1.6, 0.9, 0.7, 'celadon')):
            x = sorted((edge, edge + k * 0.035))
            R.box((x[0], d - l / 2, z), (x[1], d + l / 2, z + t), 'black', 0.004)
            x = sorted((edge + k * 0.03, edge + k * 0.038))
            R.box((x[0], d - l / 2 + 0.05, z + 0.05), (x[1], d + l / 2 - 0.05, z + t - 0.05), 'white', 0)
            x = sorted((edge + k * 0.036, edge + k * 0.041))
            R.box((x[0], d - l * 0.22, z + t * 0.25), (x[1], d + l * 0.2, z + t * 0.7), c, 0)
        x = sorted((edge + k * 0.01, edge + k * 0.36))
        for z in (0.45, 0.9):
            R.box((x[0], -7.5, z), (x[1], -1.0, z + 0.035), 'shelf', 0.004)
            for q in range(18):
                if rng.random() < 0.75:
                    pot(R, ((x[0] + x[1]) / 2, -1.25 - q * 0.35, z + 0.035), rng, 0.9)
    for u in np.arange(1.3, w - 0.8, 2.45):  # light strips under the ceiling
        E.box((u, -8.2, h - 0.12), (u + 0.07, -1.0, h - 0.09), 'stripCool' if cool else 'strip', 0, 'xXyYZ')
        R.box((u - 0.03, -8.25, h - 0.09), (u + 0.10, -0.95, h - 0.02), 'black', 0, 'Z')
    for u in (w * 0.33, w * 0.67):  # iron columns of the loft
        column(R, u, -4.6, 0.1, h - 0.1, 0.10, 'white', 0)
    for u0 in np.arange(0.7, w - 2.2, 2.35):  # shelves on the back wall
        for z in (0.55, 1.05, 1.55, 2.05, 2.55):
            R.box((u0, -8.98, z), (u0 + 2.1, -8.62, z + 0.035), 'shelf', 0.004, 'y')
            for k in range(6):
                if rng.random() < 0.85:
                    pot(R, (u0 + 0.2 + k * 0.34, -8.79, z + 0.035), rng, 0.85)
        for u in (u0, u0 + 2.06):
            R.box((u, -8.98, 0.1), (u + 0.04, -8.62, 2.9), 'shelf', 0.004, 'yz')
    for u, d, a, b, z in ((1.7, -1.35, 1.7, 0.7, 0.62), (4.1, -1.6, 1.0, 1.0, 0.85), (5.75, -1.2, 0.9, 0.6, 0.55), (10.6, -1.4, 1.5, 0.7, 0.7), (12.9, -1.35, 1.5, 0.8, 0.55), (5.6, -4.0, 2.6, 0.9, 0.95), (10.0, -4.2, 2.6, 0.9, 0.95), (2.4, -4.6, 1.6, 0.9, 0.9), (12.9, -5.4, 1.4, 1.0, 0.9)):
        if u + a / 2 > w - 0.4:
            continue
        R.box((u - a / 2, d - b / 2, z - 0.05), (u + a / 2, d + b / 2, z), 'shelf', 0.006, 'z')
        for x in (-1, 1):
            for y in (-1, 1):
                R.box((u + x * (a / 2 - 0.08) - 0.025, d + y * (b / 2 - 0.08) - 0.025, 0.1), (u + x * (a / 2 - 0.08) + 0.025, d + y * (b / 2 - 0.08) + 0.025, z - 0.05), 'black', 0, 'zZ')
        for k in range(int(a / 0.3)):
            pot(R, (u - a / 2 + 0.2 + k * 0.3, d + rng.uniform(-0.2, 0.2) * b, z), rng, 1.15)
    lamps = [(u, rng.uniform(-2.3, -0.95), rng.uniform(2.15, 3.0), rng.uniform(0.10, 0.17)) for u in np.arange(0.9, w - 0.6, 1.02)] + [(u, -4.3, 2.35, 0.17) for u in np.arange(2.0, w - 1, 2.3)]
    for u, d, z, r in lamps:
        globe(E, (u, d, z), r, 'opalCool' if cool else 'opal')
        R.pipe([(u, d, z + r * 0.95), (u, d, z + r + 0.06)], 0.03, 'brass', 8)
        R.pipe([(u, d, z + r + 0.06), (u, d, h)], 0.004, 'black', 4)


def upper(S, G, R, E, a, b, z0, h, rng, mat, sash, fine):
    """One window opening with two sashes, the outer one above."""
    z1 = z0 + h
    S.drawn(a, b, [(-0.32, z0 + 0.10), (0.10, z0 + 0.075), (0.115, z0 + 0.06), (0.115, z0 + 0.035), (0.10, z0 + 0.03), (0.08, z0), (0.0, z0 - 0.02)], mat, True)
    z0 += 0.09
    frame(S, a, b, z0, z1, -0.27, 0.055, sash, 0.16)
    a, b, z0, z1 = a + 0.055, b - 0.055, z0 + 0.06, z1 - 0.055
    mid = (z0 + z1) / 2
    frame(S, a, b, mid - 0.02, z1, -0.235, 0.05, sash, 0.045)
    up = 0.0 if rng.random() < 0.8 else 0.35
    frame(S, a, b, z0 + up, mid + 0.02 + up, -0.29, 0.05, sash, 0.045)
    pane(G, a + 0.04, b - 0.04, mid + 0.02, z1 - 0.04, -0.235, 'window')
    pane(G, a + 0.04, b - 0.04, z0 + 0.05 + up, mid - 0.02 + up, -0.29, 'window')
    if rng.random() < 0.55:  # a blind, somewhere on its way down
        low = z1 - (z1 - z0) * rng.choice([0.25, 0.4, 0.55, 0.9])
        R.sheet(np.array([[(b - 0.03, -0.42, low), (a + 0.03, -0.42, low)], [(b - 0.03, -0.42, z1), (a + 0.03, -0.42, z1)]]), 'cloth')


def build(name, S, size, atlas, k_ground=False):
    """One object for each paint, all of one atlas."""
    per, lm = S.pack(size) if size else (0, None)
    v, n, uv, faces, mats = S.arrays()
    print(f'{name}: {len(faces)} faces, {len(S.charts)} charts, {per:.1f} texels a metre at {size}')
    for mat in sorted(set(mats)):
        pick = [f for f, m in zip(faces, mats) if m == mat]
        used = np.unique(np.concatenate([np.array(f) for f in pick]))
        new = np.full(len(v), -1)
        new[used] = np.arange(len(used))
        mesh = bpy.data.meshes.new(f'{name}.{mat}')
        mesh.from_pydata(v[used].tolist(), [], [[int(new[i]) for i in f] for f in pick])
        loops = np.zeros(len(mesh.loops), int)
        mesh.loops.foreach_get('vertex_index', loops)
        for layer, data in (('UV1', uv), ('UV2', lm)):
            if data is not None:
                mesh.uv_layers.new(name=layer).data.foreach_set('uv', data[used][loops].ravel())
        mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), bool))
        mesh.normals_split_custom_set_from_vertices(n[used].tolist())
        mesh.materials.append(material(mat))
        o = bpy.data.objects.new(f'{name}.{mat}', mesh)
        bpy.context.collection.objects.link(o)
        paint = PAINT[mat]
        if paint[1] == 'emitter':
            o['nits'], o['kelvin'], o['color'] = float(paint[2]['nits']), float(paint[2].get('kelvin', 2900)), int(paint[2].get('color', 0))
        elif 'Glass' in paint[1] and mat != 'vault':
            o['glass'] = 1
        elif atlas:
            o['atlas'], o['atlasSize'] = atlas, size
        if paint[1] in ('asphalt', 'pavement', 'kerb', 'vaultGlass'):
            o['ground'] = 1


def material(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    node = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
    c = PAINT[name][0]
    lin = [((c >> s & 255) / 255) for s in (16, 8, 0)]
    node.inputs['Base Color'].default_value = [q / 12.92 if q <= 0.04045 else ((q + 0.055) / 1.055) ** 2.4 for q in lin] + [1]
    return m


def put_shop(name, at, along, out, w, h=4.35, seed=1, cool=False, size=1024):
    """A whole lit shop with everything in it, and its lamps as `<name>_lamps`."""
    R, E = Shapes(), Shapes()
    for part in (R, E):
        part.frame(at, along, out)
    shop(R, E, w, h, random.Random(seed), cool)
    build(name, R, size, name)
    build(f'{name}_lamps', E, 0, None)
