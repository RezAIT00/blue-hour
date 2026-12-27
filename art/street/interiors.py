"""What stands behind the windows: shops and lofts as plain numbers. No Blender in here. Owner: O3.
A room lies behind its front: x along the front 0..W, y towards the street (0 at the glass, -D at the back wall), z up. `bake_rooms.py` lights it once with
its own lamps, `pack_rooms.py` lays all rooms into two pictures. All goods, pictures and patterns are invented, nothing carries a name or a letter."""
import functools, json, math, os, random, struct, sys
import numpy as np
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(root, 'art', 'light'))
from shapes import Shapes  # noqa: E402

SHOP, LOFT, LONG = (6.2, 6.6, 4.4), (4.6, 5.0, 3.5), (6.2, 13.4, 4.4)
#: What lies above this height is stretched to the storey in the game, what lies below keeps its size.
KNEE = 2.7
GOODS = ['b0452c', '2f5a7a', 'c7a13c', '31415c', '8aa07a', 'c06a40', 'e6dfd0', '4a3038', 'd8b8a0', '274a40', 'eae6da', '26282c']
CLOTH = ['2b3444', '6b2f2a', 'b39a6a', '3d4a3c', '8a8378', '1f2226', 'a85a3a', 'd8cfbe', '55606e', '7a5a48', '9c3c34', '4b5a4a']


@functools.lru_cache(None)
def good(name):
    """One of S2's goods (art/objects/goods, glTF: x right, y up, z towards us) as patches: (points, normals, places in metres, faces, size, paint). x right, y towards the street, z up."""
    raw = open(os.path.join(root, 'art', 'objects', 'goods', name + '.glb'), 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]; g, blob = json.loads(raw[20:20 + n]), raw[28 + n:]; out = []
    def numbers(i):
        a = g['accessors'][i]; view = g['bufferViews'][a['bufferView']]; kind = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        return np.frombuffer(blob, kind, a['count'] * {'SCALAR': 1, 'VEC3': 3}[a['type']], view.get('byteOffset', 0) + a.get('byteOffset', 0)).astype(float if kind == np.float32 else int)
    for q in g['meshes'][0]['primitives']:
        v = numbers(q['attributes']['POSITION']).reshape(-1, 3); v = np.stack([-v[:, 0], v[:, 2], v[:, 1]], 1); t = numbers(q['indices']).reshape(-1, 3) if 'indices' in q else np.arange(len(v)).reshape(-1, 3); stuff = g['materials'][q['material']]['name']
        m = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); size = np.linalg.norm(m, axis=1); t, m = t[size > 1e-10], m[size > 1e-10]; unit = m / np.linalg.norm(m, axis=1, keepdims=True)
        spot = [tuple(k) for k in np.round(v * 5000).astype(int)]; at = {}
        for f, tri in enumerate(t):
            for i in tri: at.setdefault(spot[i], []).append(f)
        # Faces that touch and look the same way (of six) are one patch of the light picture.
        way = np.argmax(np.abs(unit), 1) * 2 + (np.take_along_axis(unit, np.argmax(np.abs(unit), 1)[:, None], 1)[:, 0] > 0); mine = -np.ones(len(t), int); k = 0
        for f in range(len(t)):
            if mine[f] >= 0: continue
            todo = [f]; mine[f] = k
            while todo:
                for i in t[todo.pop()]:
                    for o in at[spot[i]]:
                        if mine[o] < 0 and way[o] == way[f]: mine[o] = k; todo.append(o)
            k += 1
        for c in range(k):
            own = np.flatnonzero(mine == c); points, normals, faces = [], [], []
            for f in own:
                faces.append([len(points), len(points) + 1, len(points) + 2])
                for i in t[f]: near = [o for o in at[spot[i]] if unit[o] @ unit[f] > 0.72]; w = sum(m[o] for o in near); points.append(v[i]); normals.append(w / np.linalg.norm(w))
            points = np.array(points); flat = points[:, [q for q in range(3) if q != way[own[0]] // 2]]; flat = flat - flat.min(0)
            out.append((points, np.array(normals), flat, faces, tuple(flat.max(0)), stuff))
    return out

#: The paints of S2's goods, darker and paler ones by `other`.
STUFF = {'indigo': 'cloth:26334b', 'page': 'paint:e8dfc8', 'straw': 'cloth:c9a35c', 'walnut': 'wood:67432a', 'wine': 'cloth:6b2026', 'pine': 'cloth:31533f', 'slate': 'cloth:373b40', 'greenGlass': 'glaze:33513f', 'brass': 'metal:b08a48', 'parchment': 'paint:efe6cd', 'amber': 'glaze:87471f',
         'oak': 'wood:9a6636', 'stone': 'cloth:a39a84', 'sage': 'cloth:82907f', 'cream': 'cloth:e6dcc4', 'fired': 'glaze:b0562a', 'linen': 'cloth:efe8d8', 'terracotta': 'paint:a15f3d', 'dirt': 'paint:3a2a1c', 'leaf': 'paint:47633a', 'lightLeaf': 'paint:7a9759', 'shadeLeaf': 'paint:2b4b38', 'sole': 'paint:231c18', 'leather': 'glaze:85462b', 'lace': 'paint:efd9ae'}


class Room(Shapes):
    """`small`: left out when the room is far away. `lamps`: what burns, `spots`: lamps with a cone that nobody sees."""

    def __init__(self, size, seed):
        super().__init__()
        self.W, self.D, self.H = size
        self.rng = random.Random(seed)
        self.little, self.is_small, self.spots, self.free, self.back = [], False, [], [], (0, 0)

    def add(self, *a, **k):
        before = len(self.f)
        super().add(*a, **k)
        self.little += [self.is_small] * (len(self.f) - before)

    def small(self, yes=True, density=None):
        self.is_small = yes
        self.density = density if density else (0.9 if yes else 1.0)
        return self

    def b(self, x0, x1, y0, y1, z0, z1, mat, skip=''):
        self.box((min(x0, x1), min(y0, y1), z0), (max(x0, x1), max(y0, y1), z1), mat, 0, skip)

    def flat(self, p, q, r, mat, uv=None):
        """One face from corner p to q and p to r, looking to (q - p) x (r - p). `uv`: the picture fills it once."""
        p, q, r = (np.array(k, float) for k in (p, q, r))
        w, h = np.linalg.norm(q - p), np.linalg.norm(r - p)
        n = np.cross(q - p, r - p); n /= np.linalg.norm(n); face = [0, 1, 2, 3]
        if abs(n[2]) < 0.5 and not mat.startswith(('blind', 'meter')):
            # What stands upright near a wall looks away from it, whatever the order of its corners. What stands free is seen from both sides.
            x, y, _ = (q + r) / 2; inner = -self.D if y > -self.D - 0.05 else -self.D - 2.4; near = sorted(((x if y > -self.D - 0.05 else x - self.back[0], (1, 0)), (self.W - x if y > -self.D - 0.05 else self.back[1] - x, (-1, 0)), (y - inner, (0, 1))), key=lambda k: k[0])
            away = next((k[1] for k in near if abs(np.dot(k[1], n[:2])) > 0.5), None)
            if near[0][0] > 0.9: self.free.append(len(self.f))
            elif np.dot(away, n[:2]) < 0: n = -n; face = [0, 3, 2, 1]
        m = [(0, 0), (w, 0), (w, h), (0, h)]
        self.add([p, q, q + r - p, r], [n] * 4, uv or m, m, [face], (w, h), mat)

    def good(self, name, x, y, z, turn=0.0, scale=1.0, other=None, density=0.8):
        """Something of S2's, its front to the street. `other`: another paint for one of its stuffs."""
        if name == 'plant': return self.potted(x, y, z, 0.6 * scale, turn)  # S2's has seven flat blades: too few for a window one flies past at 2 m
        c, d = math.cos(turn), math.sin(turn); spin = np.array([[c, d, 0], [-d, c, 0], [0, 0, 1]]); self.small(True, density)
        for v, n, flat, faces, size, stuff in good(name): self.add(v * scale @ spin + (x, y, z), n @ spin, flat * scale, flat * scale, faces, (size[0] * scale, size[1] * scale), (other or {}).get(stuff) or STUFF[stuff])
        self.small(False)

    def pick(self, of):
        return of[self.rng.randrange(len(of))]

    def r(self, a, b):
        return self.rng.uniform(a, b)

    # ---------- the shell ----------
    def shell(self, back, left, right, floor, ceiling, door=None, dado=None, behind='paint:8f8a7c'):
        """Walls, floor, ceiling. `door`: (x0, x1, height) of an opening in the back wall into another room."""
        W, D, H = self.W, self.D, self.H
        self.small(False)
        levels = (0, KNEE, H)
        self.flat((0, 0, 0), (0, -D, 0), (W, 0, 0), floor) if False else self.flat((0, -D, 0), (W, -D, 0), (0, 0, 0), floor)
        self.flat((0, 0, H), (W, 0, H), (0, -D, H), ceiling)
        for a, c in zip(levels, levels[1:]):
            self.flat((0, 0, a), (0, -D, a), (0, 0, c), left)
            self.flat((W, -D, a), (W, 0, a), (W, -D, c), right)
        x0, x1, h = door or (0, 0, 0); self.back = (x0 - 0.6, x1 + 0.6)
        if door:
            for a, c, z0, z1 in ((0, x0, 0, KNEE), (x1, W, 0, KNEE), (x0, x1, h, KNEE), (0, W, KNEE, H)):
                self.flat((a, -D, z0), (c, -D, z0), (a, -D, z1), back)
            # The room behind it, with a shelf and a lamp of its own.
            e = D + 2.4
            self.density = 0.6
            self.flat((x0 - 0.6, -e, 0), (x1 + 0.6, -e, 0), (x0 - 0.6, -e, 2.8), behind)
            self.flat((x0 - 0.6, -D, 0), (x0 - 0.6, -e, 0), (x0 - 0.6, -D, 2.8), behind); self.flat((x1 + 0.6, -e, 0), (x1 + 0.6, -D, 0), (x1 + 0.6, -e, 2.8), behind)
            self.flat((x0 - 0.6, -e, 0), (x1 + 0.6, -e, 0), (x0 - 0.6, -D, 0), floor); self.flat((x0 - 0.6, -D, 2.8), (x1 + 0.6, -D, 2.8), (x0 - 0.6, -e, 2.8), 'paint:b8b2a2')
            self.density = 0.9
            for z in (0.5, 1.0, 1.5, 2.0):
                self.b(x0 + 0.1, x1 + 0.4, -e, -e + 0.3, z, z + 0.03, 'wood:7a5a3e')
                for k in range(4):
                    if self.rng.random() < 0.75: u = x0 + 0.2 + k * 0.3; self.b(u, u + self.r(0.14, 0.26), -e + 0.04, -e + 0.27, z + 0.03, z + self.r(0.16, 0.36), f'paint:{self.pick(["b99a6c", "a88452", "8d8577", "c9c0ae"])}')
            self.density = 1.0
            for a, c, z0, z1 in ((x0 - 0.09, x0, 0, h + 0.09), (x1, x1 + 0.09, 0, h + 0.09), (x0, x1, h, h + 0.09)): self.b(a, c, -D, -D + 0.035, z0, z1, 'wood:3a2c22')
        else:
            for a, c in zip(levels, levels[1:]): self.flat((0, -D, a), (W, -D, a), (0, -D, c), back)
        # Skirting, and boards to breast height where the shop has them.
        for (a, c, y0, y1) in ((0, 0.02, -D, -0.2), (W - 0.02, W, -D, -0.2)): self.b(a, c, y0, y1, 0, 0.16, dado or 'wood:e0dacb', 'z')
        for a, c in (((0, x0 - 0.09), (x1 + 0.09, W)) if door else ((0, W),)):
            self.b(a, c, -D, -D + 0.02, 0, 0.16, dado or 'wood:e0dacb', 'z')
            if dado: self.b(a, c, -D, -D + 0.012, 0.16, 1.05, 'boards:' + dado.split(':')[1]); self.b(a, c, -D, -D + 0.045, 1.05, 1.1, dado)
        if dado:
            for a, c, e in ((0, 0.012, 0.045), (W, W - 0.012, W - 0.045)): self.b(a, c, -D, -0.3, 0.16, 1.05, 'boards:' + dado.split(':')[1]); self.b(a, e, -D, -0.3, 1.05, 1.1, dado)

    def joists(self, mat, n=8, deep=0.2):
        for i in range(n): y = -self.D * (i + 0.5) / n; self.b(0, self.W, y - 0.05, y + 0.05, self.H - deep, self.H, mat, 'ZxX')

    def cornice(self, mat='paint:d8d2c2'):
        W, D, H = self.W, self.D, self.H
        for k, q in ((0.14, 0.05), (0.09, 0.1)): self.b(0, W, -D, -D + q, H - k, H, mat, 'Z'); self.b(0, q, -D, -0.1, H - k, H, mat, 'Z'); self.b(W - q, W, -D, -0.1, H - k, H, mat, 'Z')

    def duct(self, y, z, x0=0.0, x1=None, r=0.17):
        """Air duct of folded sheet along the ceiling, with straps."""
        x1 = x1 or self.W
        n = int((x1 - x0) / 0.8)
        self.pipe([(x0 + (x1 - x0) * i / n, y, z) for i in range(n + 1)], r, 'metal:9aa0a2', 10)
        for i in range(1, n, 2): x = x0 + (x1 - x0) * i / n; self.small(True).b(x - 0.015, x + 0.015, y - r - 0.01, y + r + 0.01, z - r - 0.01, self.H, 'metal:55595a'); self.small(False)

    def pipework(self, mat='metal:7a2a22'):
        H = self.H
        self.pipe([(self.W * 0.72, -0.4, H - 0.12), (self.W * 0.72, -self.D * 0.5, H - 0.12), (self.W * 0.72, -self.D, H - 0.12)], 0.022, mat, 6)
        self.small(True)
        for k in range(3): y = -1.2 - k * 2.0; self.lathe((self.W * 0.72, y, H - 0.21), [(0.03, 0), (0.012, 0.02), (0.012, 0.08)], 'metal:b8a878', 6)
        self.small(False)

    def column(self, x, y, mat='paint:e2ddd0'):
        H = self.H
        self.b(x - 0.15, x + 0.15, y - 0.15, y + 0.15, 0, 0.12, mat, 'z')
        self.lathe((x, y, 0), [(0.125, 0.12), (0.125, 0.18), (0.1, 0.22), (0.095, 1.3), (0.085, KNEE), (0.08, H - 0.42), (0.11, H - 0.4), (0.09, H - 0.34), (0.17, H - 0.12)], mat, 12)
        self.b(x - 0.19, x + 0.19, y - 0.19, y + 0.19, H - 0.12, H, mat, 'Z')

    def radiator(self, x, y, n=9):
        for k in range(n): self.b(x + k * 0.06, x + k * 0.06 + 0.042, y - 0.07, y + 0.07, 0.08, 0.78, 'paint:cfc8b8')

    # ---------- light ----------
    def globe(self, x, y, z, r, nits=2600, kelvin=2800, rod='metal:8a6c38', round=(9, 20)):
        """An opal globe on a rod."""
        self.small(False, 0.5)
        self.lathe((x, y, z), [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(-1.5, 1.5, round[0])], f'lamp:{nits}:{kelvin}', round[1])
        self.small(True); self.pipe([(x, y, z + r), (x, y, self.H)], 0.008, rod, 4); self.lathe((x, y, z + r * 0.93), [(0.045, 0), (0.045, 0.05), (0.01, 0.07)], rod, 8)
        self.lathe((x, y, self.H - 0.04), [(0.06, 0), (0.06, 0.04)], rod, 8); self.small(False)

    def shade(self, x, y, z, r, mat, nits=5200, kelvin=2800, deep=0.7, sides=22):
        """An enamel shade, open below, with a bulb in it."""
        self.small(False, 0.8)
        self.lathe((x, y, z), [(r, 0), (r * 0.92, r * deep * 0.45), (r * 0.5, r * deep * 0.85), (0.05, r * deep), (0.03, r * deep + 0.08)], mat, sides)
        self.lathe((x, y, z), [(r * 0.985, 0.002), (r * 0.9, r * deep * 0.44), (r * 0.48, r * deep * 0.83), (0.0, r * deep * 0.97)][::-1], 'paint:efe9da', sides)
        self.small(False, 0.5); self.lathe((x, y, z + r * deep * 0.22), [(0.0, 0), (0.045, 0.03), (0.05, 0.06), (0.03, 0.11)], f'lamp:{nits}:{kelvin}', 8)
        self.small(True); self.pipe([(x, y, z + r * deep + 0.07), (x, y, self.H)], 0.006, 'paint:1c1c1c', 4); self.small(False)

    def tube(self, x0, x1, y, z, nits=1700, kelvin=3600):
        self.b(x0, x1, y - 0.06, y + 0.06, z + 0.03, z + 0.09, 'metal:b8bcbc')
        self.small(False, 0.4); self.b(x0 + 0.03, x1 - 0.03, y - 0.02, y + 0.02, z, z + 0.03, f'lamp:{nits}:{kelvin}', 'Z')
        self.small(True)
        for x in (x0 + 0.2, x1 - 0.2): self.pipe([(x, y, z + 0.09), (x, y, self.H)], 0.004, 'metal:999999', 4)
        self.small(False)

    def track(self, y, aims, z=None, candela=900, kelvin=3000):
        """A rail with small spots, each aimed at a place."""
        z = z or self.H - 0.35
        self.b(0.4, self.W - 0.4, y - 0.018, y + 0.018, z + 0.12, z + 0.15, 'paint:1d1d1d')
        self.small(True)
        for x in (0.8, self.W - 0.8): self.pipe([(x, y, z + 0.15), (x, y, self.H)], 0.006, 'paint:1d1d1d', 4)
        self.small(False)
        for a in aims:
            x = min(max(a[0], 0.5), self.W - 0.5)
            to = np.array(a, float) - (x, y, z); to /= np.linalg.norm(to)
            self.pipe([(x, y, z + 0.12), (x, y, z + 0.04)], 0.012, 'paint:1d1d1d', 5)
            p = np.array((x, y, z)); self.pipe([p - to * 0.05, p + to * 0.09], 0.042, 'paint:1d1d1d', 9)
            self.small(False, 0.5); self.pipe([p + to * 0.091, p + to * 0.096], [0.036, 0.034], f'lamp:4000:{kelvin}', 9); self.small(False)
            self.spots.append((tuple(p + to * 0.11), tuple(to), candela, kelvin, 0.62))

    # ---------- furniture ----------
    def table(self, x, y, w, d, h, mat, legs='wood:3a2c22', low=False):
        self.small(False)
        self.b(x - w / 2, x + w / 2, y - d / 2, y + d / 2, h - 0.045, h, mat)
        self.b(x - w / 2 + 0.05, x + w / 2 - 0.05, y - d / 2 + 0.05, y + d / 2 - 0.05, h - 0.13, h - 0.045, legs, 'Z')
        if low: self.b(x - w / 2 + 0.06, x + w / 2 - 0.06, y - d / 2 + 0.06, y + d / 2 - 0.06, 0.2, 0.23, mat)
        for a in (-1, 1):
            for c in (-1, 1): self.b(x + a * (w / 2 - 0.07) - 0.03, x + a * (w / 2 - 0.07) + 0.03, y + c * (d / 2 - 0.07) - 0.03, y + c * (d / 2 - 0.07) + 0.03, 0, h - 0.045, legs, 'zZ')

    def pot(self, x, y, z, size=1.0, mat=None, seg=0):
        g = self.rng
        kind, h, r = g.randrange(6), size * g.uniform(0.17, 0.40), size * g.uniform(0.07, 0.125)
        line = [[(0.5, 0), (0.95, 0.35), (0.9, 0.6), (0.4, 0.86), (0.5, 1)], [(0.55, 0), (0.7, 0.4), (1, 0.93), (0.94, 1)], [(0.6, 0), (1, 0.22), (0.42, 0.62), (0.28, 0.9), (0.4, 1)],
                [(0.4, 0), (1.5, 0.75), (1.6, 1)], [(0.85, 0), (0.95, 0.5), (0.85, 1)], [(0.5, 0), (1, 0.42), (0.55, 0.78), (0.22, 0.84), (0.2, 1)]][kind]
        if kind == 3: h *= 0.4; r *= 0.9
        seg = max(seg, 15 if y > -1.7 else 10)
        if seg > 10: line = [line[0]] + [((a[0] * (1 - t) + b[0] * t), (a[1] * (1 - t) + b[1] * t)) for a, b in zip(line, line[1:]) for t in (0.25, 0.75)] + [line[-1]]  # turned on a wheel, no corners
        self.small(True)
        self.lathe((x, y, z), [(r * a, h * c) for a, c in line], mat or f'glaze:{self.pick(["efe9dc", "e6dfd0", "efe9dc", "d9d2c2", "e6dfd0", "26241f", "cfc2a6", "a9a598", "d9c9b0", "8d8a7f", "94a096", "3a4a66", "9c5a3c"])}', seg)
        self.small(False)

    def shelf(self, x0, x1, y, side, zs, deep, mat, fill, wall='back', sides=True):
        """Boards on a wall. `wall` back, left or right; x0..x1 runs along it. `fill(place, z, width)` puts things on a board: place(t) gives x, y."""
        W, D = self.W, self.D
        def bx(a, c, o0, o1, z0, z1, m, skip=''):
            if wall == 'back': self.b(a, c, -D + o0, -D + o1, z0, z1, m, skip)
            elif wall == 'left': self.b(o0, o1, -c, -a, z0, z1, m, skip)
            else: self.b(W - o1, W - o0, -c, -a, z0, z1, m, skip)
        self.small(False)
        for z in zs: bx(x0, x1, 0, deep, z - 0.03, z, mat)
        if sides:
            n = max(1, round((x1 - x0) / 1.3))
            for i in range(n + 1): a = x0 + (x1 - x0 - 0.035) * i / n; bx(a, a + 0.035, 0, deep, 0, zs[-1] + 0.36, mat, 'z')
        for z in zs: fill(bx, x0 + 0.05, x1 - 0.05, z)
        self.small(False)

    def pots_on(self, chance=0.82, size=0.85, step=0.3):
        def fill(bx, a, c, z):
            x = a + 0.12
            while x < c - 0.08:
                if self.rng.random() < chance: self._at(bx, x, z, size)
                x += step * self.r(0.8, 1.25)
        return fill

    def _at(self, bx, x, z, size):
        got = []
        keep = self.b
        self.b = lambda x0, x1, y0, y1, *_: got.append(((x0 + x1) / 2, (y0 + y1) / 2))
        bx(x - 0.01, x + 0.01, 0.13, 0.19, z, z + 0.1, '')
        self.b = keep
        self.pot(*got[0], z, size, seg=7)

    def books_on(self, high=0.27, full=0.86):
        """Rows of spines as one block with a picture of spines, gaps, and a few that lean or lie."""
        def fill(bx, a, c, z):
            x = a
            while x < c - 0.1:
                w = min(c - x, self.r(0.35, 0.95)); h = high * self.r(0.82, 1.06)
                self.small(False)
                bx(x, x + w, 0.02, self.r(0.19, 0.24), z, z + h, f'spines:{self.rng.randrange(4)}', 'z')
                x += w
                if self.rng.random() > full or self.rng.random() < 0.35:
                    self.small(True)
                    for k in range(self.rng.randrange(1, 4)): bx(x + 0.01, x + 0.24, 0.03, 0.2, z + k * 0.035, z + k * 0.035 + 0.032, f'paint:{self.pick(GOODS)}', 'z')
                    x += 0.27
        return fill

    def boxes_on(self, chance=0.8):
        def fill(bx, a, c, z):
            x = a
            while x < c - 0.3:
                w = self.r(0.22, 0.42)
                if self.rng.random() < chance: self.small(True); bx(x, x + w, 0.03, 0.3, z, z + self.r(0.14, 0.32), f'paint:{self.pick(["b99a6c", "a88452", "8d8577", "c9c0ae", "6a7a84", "39434a"])}', 'z')
                x += w + 0.03
        return fill

    def stack(self, x, y, z, n, w=0.2, d=0.27, colours=GOODS):
        self.small(True)
        for _ in range(n):
            h, a, c = self.r(0.02, 0.05), self.r(-0.02, 0.02), self.r(-0.02, 0.02)
            self.b(x - w / 2 + a, x + w / 2 + a, y - d / 2 + c, y + d / 2 + c, z, z + h, f'paint:{self.pick(colours)}', 'z'); z += h
        self.small(False)

    def chair(self, x, y, turn, mat='wood:6a4a30', seat=None, flip=0.0):
        """A plain chair; `flip`: stands upside down on a table of that height."""
        s = -1 if flip else 1
        f = lambda z: flip + 0.46 - z if flip else z
        keep = self.frame_now()
        c, q = math.cos(turn), math.sin(turn)
        self.frame((x, y, 0), (c, q, 0), (-q, c, 0))
        def bb(a, b_, y0, y1, z0, z1, m): z0, z1 = sorted((f(z0), f(z1))); self.b(a, b_, y0, y1, z0, z1, m)
        self.small(True)
        bb(-0.2, 0.2, -0.2, 0.2, 0.43, 0.46, seat or mat)
        for a in (-0.19, 0.155):
            for e in (-0.19, 0.155): bb(a, a + 0.035, e, e + 0.035, 0, 0.43, mat)
            bb(a, a + 0.035, -0.2, -0.17, 0.46, 0.9, mat)
        for z in (0.62, 0.8): bb(-0.19, 0.19, -0.195, -0.175, z, z + 0.08, mat)
        self.small(False)
        self.origin, self.axes = keep

    def frame_now(self): return self.origin.copy(), self.axes.copy()

    def sofa(self, x, y, w, mat, turn=0.0):
        keep = self.frame_now(); c, q = math.cos(turn), math.sin(turn)
        self.frame((x, y, 0), (c, q, 0), (-q, c, 0))
        self.b(-w / 2, w / 2, -0.42, 0.42, 0.12, 0.3, mat); n = max(1, round(w / 0.75))
        for i in range(n): a = -w / 2 + 0.14 + (w - 0.28) * i / n; e = a + (w - 0.28) / n - 0.015; self.b(a, e, -0.24, 0.42, 0.3, 0.45, mat, 'z'); self.b(a, e, -0.32, -0.16, 0.42, 0.84, mat)
        self.b(-w / 2, w / 2, -0.44, -0.3, 0.3, 0.78, mat); self.b(-w / 2, -w / 2 + 0.13, -0.42, 0.42, 0.3, 0.6, mat); self.b(w / 2 - 0.13, w / 2, -0.42, 0.42, 0.3, 0.6, mat)
        for a in (-1, 1):
            for e in (-1, 1): self.b(a * (w / 2 - 0.08) - 0.025, a * (w / 2 - 0.08) + 0.025, e * 0.36 - 0.025, e * 0.36 + 0.025, 0, 0.12, 'wood:3a2c22', 'zZ')
        self.small(True); self.b(-w / 2 + 0.16, -w / 2 + 0.52, -0.2, -0.05, 0.46, 0.78, f'cloth:{self.pick(["c7a13c", "b0452c", "d8cfbe", "2f5a7a"])}'); self.small(False)
        self.origin, self.axes = keep

    def art(self, x, z, w, h, k, wall='back', frame='wood:26221d', mat=0.07):
        """A framed picture on a wall."""
        W, D = self.W, self.D
        def bx(a, c, o0, o1, z0, z1, m, skip=''):
            if wall == 'back': self.b(a, c, -D + o0, -D + o1, z0, z1, m, skip)
            elif wall == 'left': self.b(o0, o1, -c, -a, z0, z1, m, skip)
            else: self.b(W - o1, W - o0, -c, -a, z0, z1, m, skip)
        self.small(False); a, c = x - w / 2, x + w / 2
        for p in ((a - 0.03, a, z, z + h), (c, c + 0.03, z, z + h), (a - 0.03, c + 0.03, z - 0.03, z), (a - 0.03, c + 0.03, z + h, z + h + 0.03)): bx(p[0], p[1], 0.0, 0.045, p[2], p[3], frame)
        q = [(0, 0), (1, 0), (1, 1), (0, 1)]
        def face(e, m, o, uv=None):
            if wall == 'back': self.flat((a + e, -D + o, z + e), (c - e, -D + o, z + e), (a + e, -D + o, z + h - e), m, uv)
            elif wall == 'left': self.flat((o, -a - e, z + e), (o, -c + e, z + e), (o, -a - e, z + h - e), m, uv)
            else: self.flat((W - o, -c + e, z + e), (W - o, -a - e, z + e), (W - o, -c + e, z + h - e), m, uv)
        if mat: face(0, 'paint:efece2', 0.02)
        self.density = 1.3; face(mat, f'art:{k}', 0.026, q); self.density = 1.0

    def leaf(self, at, way, up, long, wide, droop, mat, shape=(0.12, 0.95, 0.85, 0.04), fold=0.16):
        """One leaf from `at` along `way`: folded along its middle, hanging at its end, seen from both sides."""
        at, way, up = (np.array(q, float) for q in (at, way, up)); way /= np.linalg.norm(way); side = np.cross(way, up); side /= np.linalg.norm(side); up = np.cross(side, way); n = len(shape)
        grid = []
        for i, k in enumerate(shape):
            t = i / (n - 1); mid = at + way * long * t + np.array((0, 0, -1)) * droop * long * t * t; half = side * wide * k / 2; high = up * fold * wide * k
            grid.append([mid - half + high, mid, mid + half + high])
        first = len(self.f); self.sheet(np.array(grid), mat); self.free += range(first, len(self.f))

    def pottery(self, x, y, z, r, h, mat, seg=20):
        """A flower pot with a rim, the earth in it. Gives the height of the earth."""
        self.lathe((x, y, z), [(r * 0.66, 0), (r * 0.7, h * 0.02), (r * 0.9, h * 0.74), (r * 0.91, h * 0.76), (r * 1.0, h * 0.77), (r * 1.02, h * 0.98), (r * 0.98, h), (r * 0.9, h), (r * 0.87, h * 0.86)], mat, seg)
        self.lathe((x, y, z), [(r * 0.88, h * 0.86), (r * 0.4, h * 0.9), (0.0, h * 0.89)], 'concrete:33261b', 12); return z + h * 0.88

    def potted(self, x, y, z, high, turn=0.0, pot=None, kind=None, leaves=30):
        """A plant `high` metres with its pot. `kind` 0: broad leaves up three stems, 1: long leaves in a fountain, 2: hangs over its rim."""
        g = self.rng; kind = g.randrange(2) if kind is None else kind; k = high / 0.6; self.small(False, 0.8); r = min(0.17, 0.115 * k ** 0.8)
        top = self.pottery(x, y, z, r, r * 1.75, f'glaze:{pot or g.choice(["b0623f", "a5583a", "c7bfae", "4c5a55"])}'); left = max(0.12, z + high - top); self.density = 0.9
        greens = g.choice((("3c5a30", "4a6b38", "2f4a2a", "587a42"), ("4f6b3a", "3f5a34", "6b7f45", "55703f"), ("2f5140", "3a6049", "27453a", "4a7257")))
        if kind == 0:
            stems = []
            for j in range(3):
                a = turn + j * 2.1 + g.uniform(-0.4, 0.4); lean, tall = left * g.uniform(0.08, 0.24), left * (0.92, 0.72, 0.56)[j]
                path = [np.array((x + math.cos(a) * (0.02 + lean * t ** 1.5), y + math.sin(a) * (0.02 + lean * t ** 1.5), top - 0.02 + tall * t)) for t in (0, 0.35, 0.7, 1)]
                self.pipe(path, [0.009 * k ** 0.5, 0.008, 0.006, 0.004], 'wood:5a4a2e', 5); stems.append((path, a))
            for i in range(leaves):
                path, a0 = stems[i % 3]; t = 0.22 + 0.78 * (i // 3) / max(1, leaves // 3 - 1); q = t * 3; j = min(2, int(q)); at = path[j] + (path[j + 1] - path[j]) * (q - j); a = a0 + i * 2.4; rise = 0.25 + 0.9 * t ** 2; self.is_small = i > 17
                self.leaf(at, (math.cos(a), math.sin(a), rise), (0, 0, 1), left * g.uniform(0.24, 0.34) * (1.1 - 0.35 * t), left * g.uniform(0.12, 0.16), g.uniform(0.15, 0.4), f'leaf:{g.choice(greens)}')
        elif kind == 1:
            for i in range(leaves):
                a, t = turn + i * 2.4, (i + 0.5) / leaves; rise = 2.6 * (1 - t) ** 1.2 + 0.35; long = left * g.uniform(0.85, 1.08) * (1.0 if t < 0.5 else 0.8); self.is_small = i > 17
                self.leaf((x + 0.02 * math.cos(a), y + 0.02 * math.sin(a), top - 0.01), (math.cos(a), math.sin(a), rise), (0, 0, 1), long, 0.035 * k ** 0.6 * g.uniform(0.8, 1.3), 0.18 + 0.5 * t, f'leaf:{g.choice(greens)}', (0.5, 1.0, 0.75, 0.05), 0.22)
        else:
            for j in range(7):
                a = turn + j * 0.9; reach, down = r * g.uniform(1.2, 1.9), left * g.uniform(0.5, 1.4); path = [np.array((x + math.cos(a) * reach * q, y + math.sin(a) * reach * q, top + h)) for q, h in ((0.3, 0), (0.85, 0.05), (1.0, -down * 0.4), (1.02, -down))]; self.small(True, 0.7); self.pipe(path, 0.003, 'leaf:4a6b38', 3)
                for i in range(6): q = 0.6 + i * 0.45; b = min(2, int(q)); at = path[b] + (path[b + 1] - path[b]) * (q - b); c = a + (i % 2 - 0.5) * 2.2; self.leaf(at, (math.cos(c), math.sin(c), 0.1), (0, 0, 1), 0.07 * k ** 0.5, 0.055 * k ** 0.5, 0.5, f'leaf:{g.choice(greens)}', (0.3, 1.0, 0.05))
        self.small(False)

    def plant(self, x, y, z, size=1.0, pot='b0623f'):
        """A bigger one that stands on the floor or a stool."""
        self.potted(x, y, z, 1.02 * size, self.rng.uniform(0, 6), pot, None, 36)

    def bunch(self, x, y, z, high, spread, colour, n=15, size=0.032, leaves=5):
        """Cut flowers that stand in something at height z: stems, heads of five sides, some green."""
        g = self.rng; self.small(True, 0.75)
        for i in range(n):
            a, q = i * 2.4 + g.uniform(-0.3, 0.3), math.sqrt((i + 0.5) / n); up = high * (1.02 - 0.26 * q * q + g.uniform(-0.06, 0.06)); cx, cy = x + math.cos(a) * spread * q, y + math.sin(a) * spread * q; r = size * g.uniform(0.8, 1.2)
            if i % 3 == 0: self.pipe([(x + (cx - x) * 0.25, y + (cy - y) * 0.25, z), (cx, cy, z + up)], 0.0035, 'leaf:4a6b38', 3)
            self.lathe((cx, cy, z + up - r * 0.4), [(0.25 * r, 0), (r, r * 0.7), (0.0, r * 1.35)], f'paint:{g.choice(colour)}', 6)
        for i in range(leaves): a = i * 2.4 + 1; self.leaf((x, y, z + high * 0.35), (math.cos(a), math.sin(a), 1.5), (0, 0, 1), high * 0.6, 0.05, 0.25, f'leaf:{g.choice(("4a6b38", "5d7d48", "3c5a30"))}')
        self.small(False)

    def ladder(self, x, y, h, lean, turn=0.0, mat='wood:b08a58', w=0.42):
        """Leans towards -out by `lean` metres."""
        keep = self.frame_now(); c, q = math.cos(turn), math.sin(turn); self.frame((x, y, 0), (c, q, 0), (-q, c, 0))
        for a in (-w / 2, w / 2): self.pipe([(a, 0, 0), (a, -lean, h)], 0.024, mat, 4)
        self.small(True)
        for i in range(1, int(h / 0.28)): t = i * 0.28 / h; self.b(-w / 2, w / 2, -lean * t - 0.03, -lean * t + 0.03, h * t - 0.012, h * t + 0.012, mat)
        self.small(False); self.origin, self.axes = keep

    def rug(self, x, y, w, d, k): self.small(False); self.b(x - w / 2, x + w / 2, y - d / 2, y + d / 2, 0.0, 0.012, 'cloth:3a2a26', 'zZ'); self.flat((x - w / 2, y - d / 2, 0.0125), (x + w / 2, y - d / 2, 0.0125), (x - w / 2, y + d / 2, 0.0125), f'rug:{k}', [(0, 0), (1, 0), (1, 1), (0, 1)])

    def blind(self):
        """A piece of lit roller blind and a sheet that measures the light in the window. Both stand in the way of nothing."""
        self.small(False, 0.45)
        self.flat((self.W * 0.3, -0.05, self.H - 2.0), (self.W * 0.3 + 1.2, -0.05, self.H - 2.0), (self.W * 0.3, -0.05, self.H - 0.2), 'blind:d8ccb0')
        self.density = 0.03; self.flat((0, 0.0, 0.4), (self.W, 0.0, 0.4), (0, 0.0, self.H - 0.4), 'meter:ffffff'); self.density = 1.0


# ---------- shops ----------
def ceramics():
    s = Room(SHOP, 11); W, D, H = SHOP
    s.shell('paint:dcd7ca', 'bricks:96685a', 'paint:dcd7ca', 'boards:7d5c3d', 'tin:cfc9bb', door=(4.6, 5.5, 2.2)); s.cornice(); s.pipework()
    s.shelf(0.35, 4.3, 0, 0, (0.45, 0.92, 1.39, 1.86, 2.33), 0.32, 'wood:a07a50', s.pots_on())
    s.shelf(1.2, 5.6, 0, 0, (0.75, 1.3, 1.85), 0.28, 'wood:a07a50', s.pots_on(0.72, 0.95, 0.36), 'right', False)
    for k, (x, z, w, h) in enumerate(((1.4, 1.35, 0.8, 1.05), (2.7, 1.5, 0.6, 0.8), (3.9, 1.3, 0.9, 1.15), (5.3, 1.5, 0.7, 0.7))): s.art(x, z, w, h, k, 'left')
    for x, y, w, d, h in ((1.45, -1.15, 1.9, 0.75, 0.62), (4.3, -1.05, 1.7, 0.7, 0.8), (3.0, -3.3, 2.9, 0.95, 0.9)):
        s.table(x, y, w, d, h, 'wood:9c7348', low=h > 0.7)
        for i in range(int(w / 0.23)): s.pot(x - w / 2 + 0.16 + i * 0.23, y + s.r(-0.22, 0.22) * d / 0.75, h, 1.15)
        if h > 0.7:
            for i in range(4): s.pot(x - w / 2 + 0.3 + i * 0.4, y, 0.23, 0.9)
    s.b(4.9, 5.35, -0.75, -0.3, 0, 0.95, 'paint:e4dfd2'); s.pot(5.12, -0.52, 0.95, 1.7, 'glaze:2f4f86', 14); s.b(0.3, 0.65, -0.6, -0.25, 0, 0.5, 'paint:e4dfd2'); s.pot(0.47, -0.42, 0.5, 1.6, 'glaze:efe9dc', 14)
    s.table(1.2, -5.2, 1.5, 0.7, 0.92, 'wood:6a4a30'); s.stack(0.8, -5.2, 0.92, 4); s.plant(5.75, -5.9, 0, 1.25); s.column(3.1, -4.6)
    for i, (x, y) in enumerate(((0.9, -1.3), (2.25, -2.0), (3.6, -1.2), (5.1, -1.7), (1.7, -4.0), (4.3, -4.1))): s.globe(x, y, 2.45 + 0.35 * ((i * 7) % 3) / 2, (0.15, 0.12, 0.17)[i % 3])
    s.shade(5.05, -7.6, 2.1, 0.16, 'metal:3a4a42', 5000)
    s.good('plant', 4.75, -0.62, 0.8, 0.4, 1.5); s.good('chair', 0.62, -4.45, 0, 2.6); s.good('books', 1.55, -5.15, 0.92, 0.2)
    s.blind(); return s


def books():
    s = Room(SHOP, 23); W, D, H = SHOP
    s.shell('paint:77817a', 'paint:d6d0c3', 'paint:d6d0c3', 'boards:5e432c', 'tin:c9c1ae', door=(2.7, 3.6, 2.25)); s.cornice('paint:cfc9bb')
    zs = (0.12, 0.46, 0.8, 1.14, 1.48, 1.82, 2.16, 2.5)
    s.shelf(0.05, 2.55, 0, 0, zs, 0.3, 'wood:5a3d28', s.books_on()); s.shelf(3.75, 6.15, 0, 0, zs, 0.3, 'wood:5a3d28', s.books_on())
    s.shelf(0.7, 6.2, 0, 0, zs, 0.28, 'wood:5a3d28', s.books_on(), 'left'); s.shelf(0.7, 6.2, 0, 0, zs, 0.28, 'wood:5a3d28', s.books_on(), 'right')
    for x, y, w, d in ((1.75, -1.2, 1.7, 0.85), (4.45, -1.25, 1.7, 0.85), (3.1, -3.6, 2.3, 1.0)):
        s.table(x, y, w, d, 0.78, 'wood:74512f', low=True)
        for i in range(int(w / 0.27)):
            for q in (-0.2, 0.18): s.stack(x - w / 2 + 0.18 + i * 0.27, y + q * d / 0.85, 0.78, s.rng.randrange(1, 6))
    for x in (0.55, 1.2, 1.9, 2.6, 3.6, 4.3, 5.0, 5.65):  # stood up in the window
        s.small(True); h = s.r(0.24, 0.34); s.b(x - 0.1, x + 0.1, -0.42, -0.39, 0.3, 0.3 + h, f'paint:{s.pick(GOODS)}'); s.b(x - 0.075, x + 0.075, -0.388, -0.386, 0.3 + h * 0.5, 0.3 + h * 0.85, f'paint:{s.pick(GOODS)}')
    s.small(False); s.b(0.2, W - 0.2, -0.6, -0.2, 0, 0.3, 'wood:74512f')
    s.ladder(5.5, -3.4, 2.9, 0.45, -math.pi / 2); s.rug(3.1, -3.0, 2.9, 3.4, 0); s.sofa(1.35, -4.7, 0.95, 'cloth:6b2f2a', 0.6)
    for x, y in ((1.75, -1.3), (4.45, -1.3), (3.1, -3.5)): s.shade(x, y, 2.35, 0.27, 'paint:2c5a48', 11000, 2750)
    for x, y in ((1.2, -4.4), (5.0, -4.9)): s.globe(x, y, 2.75, 0.14, 2300)  # at night only the second one stays on
    s.shade(3.1, -7.7, 2.1, 0.16, 'metal:3a4a42', 5200)
    s.good('chair', 2.75, -2.3, 0, 0.7); s.good('chair', 5.2, -4.0, 0, -1.9); s.good('plant', 3.1, -0.4, 0.3, 0, 1.7); s.good('lamp', 3.75, -3.35, 0.78, 0, 1, {'linen': 'lamp:320:2650'}, 0.6); s.good('books', 2.4, -3.4, 0.78, 0.5)
    s.blind(); return s


def tailor():
    s = Room(SHOP, 37); W, D, H = SHOP
    s.shell('paint:d8d2c6', 'paint:d8d2c6', 'bricks:cfc6b8', 'boards:8c7350', 'paint:d5cfc2', door=(0.7, 1.65, 2.3)); s.joists('wood:8a6a48'); s.duct(-3.0, H - 0.52)
    def coats(x0, x1, y, z=1.74):
        s.small(False); s.pipe([(x0, y, 0.02), (x0, y, z), (x1, y, z), (x1, y, 0.02)], 0.016, 'metal:2a2a2a', 6)
        x = x0 + 0.09
        run = s.pick(CLOTH)
        while x < x1 - 0.07:
            if s.rng.random() < 0.3: run = s.pick(CLOTH)
            h, w = s.r(0.72, 1.12), s.r(0.2, 0.24)
            s.small(s.rng.random() < 0.6)
            s.density = 0.75
            g = np.array([[(x + 0.03 * k, y - w * 0.5, z - 0.05), (x + 0.03 * k, y + w * 0.5, z - 0.05)] if False else [(x + 0.028 * k, y - q * w, zz), (x + 0.028 * k, y + q * w, zz)] for k, zz, q in ((0, z - 0.05, 0.35), (0.6, z - 0.12, 1.0), (1, z - 0.4, 0.92), (0.8, z - h, 1.08))])
            s.sheet(g, f'cloth:{run}'); g2 = g[:, ::-1].copy(); g2[:, :, 0] = 2 * x - g2[:, :, 0]; s.sheet(g2, f'cloth:{run}')
            x += s.r(0.055, 0.1)
        s.small(False)
    def bust(x, y, colour, z=0.0, coat=None):
        s.small(False); s.lathe((x, y, z), [(0.024, 0.16), (0.02, 0.3), (0.017, 0.84)], 'wood:3a2c22', 10); s.lathe((x, y, z), [(0.0, 0.1), (0.05, 0.12), (0.055, 0.17), (0.024, 0.21)], 'wood:3a2c22', 12)
        for k in range(3): c, d = math.cos(k * 2.094 + 0.5), math.sin(k * 2.094 + 0.5); s.pipe([(x + 0.02 * c, y + 0.02 * d, z + 0.17), (x + 0.13 * c, y + 0.13 * d, z + 0.13), (x + 0.21 * c, y + 0.21 * d, z + 0.02)], 0.014, 'wood:3a2c22', 7)
        s.lathe((x, y, z), [(0.05, 1.635), (0.056, 1.645), (0.05, 1.665), (0.018, 1.675), (0.02, 1.69), (0.026, 1.705), (0.018, 1.722), (0.0, 1.728)], 'wood:6a4a30', 14)
        n0 = len(s.v); s.lathe((x, y, z), [(0.12, 0.835), (0.158, 0.85), (0.172, 0.9), (0.174, 0.95), (0.166, 1.02), (0.152, 1.09), (0.144, 1.15), (0.147, 1.21), (0.158, 1.28), (0.168, 1.34), (0.173, 1.4), (0.172, 1.45), (0.16, 1.495), (0.13, 1.53), (0.088, 1.555), (0.06, 1.575), (0.052, 1.6), (0.05, 1.638)], f'cloth:{colour}', 22)
        if coat:  # a long coat, open at the neck, sleeves hanging
            s.lathe((x, y, z), [(0.3, 0.52), (0.285, 0.7), (0.235, 1.0), (0.2, 1.2), (0.215, 1.4), (0.21, 1.5), (0.13, 1.575), (0.085, 1.6)], f'cloth:{coat}', 22)
        for k in range(n0, len(s.v)): s.v[k][:, 1] = y + (s.v[k][:, 1] - y) * 0.68; s.n[k][:, 1] /= 0.68; s.n[k] /= np.maximum(1e-6, np.linalg.norm(s.n[k], axis=1, keepdims=True))
        if coat:
            for q in (-1, 1): s.pipe([(x + q * 0.19, y, z + 1.5), (x + q * 0.27, y + 0.01, z + 1.22), (x + q * 0.29, y + 0.05, z + 0.86)], 0.062, f'cloth:{coat}', 8)
            for q in (-1, 1):
                low, wide, up = (x + q * 0.012, y + 0.152, z + 1.12), (x + q * 0.078, y + 0.146, z + 1.32), (x + q * 0.03, y + 0.128, z + 1.35)
                s.flat(low, *((up, wide) if q > 0 else (wide, up)), 'cloth:4a4c52')
    coats(2.1, 5.7, -5.9); coats(3.4, 5.6, -4.0)
    s.b(0.25, W - 0.25, -1.05, -0.25, 0, 0.14, 'wood:c0a784')
    for x, c, coat in ((0.8, 'd6ccb8', None), (1.75, '232326', None), (3.3, 'd6ccb8', '34363b'), (4.55, 'd6ccb8', None)): bust(x, -0.65 + s.r(-0.12, 0.12), c, 0.14, coat)
    # Bolts of cloth on the left wall, their ends towards us.
    for j in range(5):
        for i in range(9):
            if s.rng.random() < 0.88: y, z = -1.5 - i * 0.2 - (j % 2) * 0.1, 0.62 + j * 0.19; s.small(j > 2); s.pipe([(0.02, y, z), (0.75, y, z)], 0.088, f'cloth:{s.pick(CLOTH + GOODS)}', 8); s.pipe([(0.75, y, z), (0.752, y, z)], [0.087, 0.002], f'cloth:{s.pick(CLOTH)}', 8)
    s.small(False); s.b(0, 0.8, -3.6, -1.3, 0.48, 0.52, 'wood:8a6a48')
    s.table(2.6, -2.55, 2.4, 1.05, 0.9, 'wood:b08a58', low=True); s.b(1.7, 2.9, -2.95, -2.2, 0.9, 0.915, 'cloth:55606e'); s.b(3.0, 3.35, -2.8, -2.4, 0.9, 0.99, 'cloth:d8cfbe'); s.stack(3.55, -2.3, 0.9, 5, 0.3, 0.3, CLOTH)
    s.b(5.98, 6.2, -2.6, -1.6, 0.25, 2.25, 'wood:3a2c22'); s.flat((5.975, -2.55, 0.3), (5.975, -1.65, 0.3), (5.975, -2.55, 2.2), 'paint:b9c2c4')
    for k in range(12): a = 0.72 + k * 0.045; s.b(a, a + 0.04, -D + 0.05, -D + 0.09 + (k % 2) * 0.03, 0.03, 2.25, 'cloth:6b2f2a', 'zZ')  # half a curtain before the door
    s.art(4.0, 2.75, 1.7, 0.9, 5); s.plant(5.75, -5.2, 0, 1.4, '26241f')
    for x, y, a, c in ((1.27, -0.5, 0.3, None), (2.35, -0.42, -0.4, 'glaze:2a211c'), (2.72, -0.5, 0.2, None), (3.95, -0.45, 0.5, 'glaze:4a2a1c'), (5.2, -0.45, -0.3, 'glaze:231e1b')): s.good('shoes', x, y, 0.14, a, 1.0, {'leather': c} if c else None)
    s.good('cloth', 1.35, -0.72, 0.14, 0.2); s.good('cloth', 4.05, -0.8, 0.14, -0.3, 1.0, {'wine': 'cloth:3d4a3c', 'straw': 'cloth:8a8378'}); s.good('cloth', 5.35, -0.75, 0.14, 0.5); s.good('cloth', 2.15, -2.3, 0.915, 0.1); s.good('cloth', 3.2, -2.55, 0.99, 0.6); s.good('plant', 5.85, -0.6, 0.14, 0, 1.9)
    s.track(-0.2, [(0.9, -0.7, 1.3), (1.9, -0.7, 1.2), (3.2, -0.7, 1.3), (4.3, -0.7, 1.2), (5.2, -0.7, 1.3)], candela=1700); s.track(-3.6, [(2.2, -5.8, 1.2), (3.4, -5.9, 1.1), (4.7, -5.9, 1.1), (0.4, -2.5, 1.1), (4.0, -6.6, 3.1)], candela=1500)
    s.shade(2.6, -2.5, 2.2, 0.3, 'paint:26282c', 9000); s.globe(1.2, -7.7, 2.2, 0.1, 1500)
    s.blind(); return s


def gallery():
    """One of the two long views: a white store right through to the yard, its iron columns in a row, the largest picture at the far end."""
    s = Room(LONG, 41); W, D, H = LONG
    s.shell('paint:e9e6de', 'paint:e9e6de', 'paint:e9e6de', 'concrete:8d8a84', 'paint:dedad0', door=(4.9, 5.8, 2.5), behind='paint:c9c4b8'); s.joists('paint:d8d4ca', 14, 0.26); s.duct(-4.6, H - 0.5, r=0.2)
    s.art(2.6, 0.7, 3.7, 2.35, 6, frame='wood:b89a70', mat=0.0)
    for k in range(4): s.column(4.15, -2.6 - k * 3.0, 'paint:e6e2d8')
    for x, z, w, h, k in ((1.6, 1.0, 1.25, 1.6, 1), (3.5, 1.05, 1.45, 1.45, 7), (5.4, 1.1, 1.0, 1.4, 4), (7.6, 0.9, 1.9, 1.7, 2), (10.2, 1.05, 1.3, 1.5, 0), (12.0, 1.1, 1.0, 1.2, 5)): s.art(x, z, w, h, k, 'left', 'wood:26221d', 0.0)
    for x, z, w, h, k in ((1.5, 1.0, 1.3, 1.3, 3), (3.4, 0.95, 1.5, 1.75, 0), (5.3, 1.2, 0.9, 1.1, 2), (7.4, 1.0, 1.4, 1.5, 5), (9.8, 0.95, 1.7, 1.6, 1)): s.art(x, z, w, h, k, 'right', 'wood:d8d2c4', 0.0)
    def turned(x, y, h, c, kind=0, k=1.0):
        s.b(x - 0.2, x + 0.2, y - 0.2, y + 0.2, 0, h, 'paint:efece4', 'z')
        s.lathe((x, y, h), [(q * k, u * k) for q, u in ([(0.09, 0), (0.05, 0.05), (0.13, 0.14), (0.16, 0.22), (0.12, 0.31), (0.07, 0.4), (0.11, 0.46), (0.13, 0.52), (0.09, 0.6), (0.04, 0.68), (0.0, 0.7)], [(0.1, 0), (0.15, 0.12), (0.17, 0.26), (0.14, 0.42), (0.05, 0.52), (0.045, 0.62), (0.08, 0.7), (0.0, 0.71)])[kind]], f'glaze:{c}', 22)
    turned(1.2, -1.15, 1.05, '26241f'); turned(5.2, -1.5, 0.95, 'c06a40', 1); turned(1.5, -6.4, 0.9, '2f4f86', 1); turned(1.3, -9.4, 1.0, '8d8a7f')
    for y in (-4.1, -8.0): s.b(1.9, 3.5, y - 0.2, y + 0.2, 0.38, 0.45, 'wood:8a6a48'); [s.b(x, x + 0.06, y - 0.18, y + 0.18, 0, 0.38, 'metal:2a2a2a', 'zZ') for x in (2.05, 3.29)]
    s.b(4.7, 6.0, -11.4, -10.7, 0, 1.02, 'paint:efece4', 'z'); s.stack(5.0, -11.0, 1.02, 3); s.pot(5.7, -11.1, 1.02, 0.9, 'glaze:e6dfd0'); s.chair(5.3, -11.7, 0, 'wood:26221d')
    for q, aims in ((-2.2, [(0, -1.6, 1.8), (0, -3.4, 1.8), (W, -1.5, 1.7), (W, -3.4, 1.8), (1.2, -1.15, 1.4), (5.2, -1.5, 1.3)]), (-6.4, [(0, -5.4, 1.8), (0, -7.6, 1.8), (W, -5.3, 1.7), (W, -7.4, 1.8), (1.5, -6.4, 1.2)]), (-10.6, [(1.5, -D, 1.9), (2.6, -D, 1.9), (3.8, -D, 1.9), (0, -10.2, 1.8), (W, -9.8, 1.8), (0, -12.0, 1.7)])): s.track(q, aims, candela=1600, kelvin=3300)
    s.tube(0.9, 5.3, -1.2, H - 0.42, 900, 3500); s.globe(5.35, -14.6, 2.3, 0.1, 1300)
    s.good('chair', 5.2, -5.6, 0, 0.5, 1, {'straw': 'cloth:26221d'}); s.potted(5.5, -3.4, 0, 1.5, 0.4, 'c7bfae', 0, 36)
    s.blind(); return s


FLOWERS = (("d8c4c8", "c98a96", "e6d8d6"), ("c7a13c", "d9b85a", "b98a2c"), ("e9e4d6", "f0ece0", "d8d2c0"), ("7a3a5a", "95506e", "5a2a48"), ("b0452c", "c65a34", "96382a"), ("6a6fa0", "8a8fc0", "4f5488"), ("d98a6a", "e6a98a", "c8704e"))


def flowers():
    """Buckets in steps behind the glass, a long table to tie at, a cold cupboard with a light of its own."""
    s = Room(SHOP, 131); W, D, H = SHOP; g = s.rng
    s.shell('tiles:dfe3da', 'paint:7f8f82', 'tiles:dfe3da', 'concrete:87837a', 'tin:cfd0c4', door=(4.95, 5.8, 2.2)); s.cornice('paint:cfd2c6'); s.pipework('metal:6d7a72')
    def bucket(x, y, z, r=0.13, h=0.27, mat='metal:9aa0a0'):
        s.small(False, 0.8); s.lathe((x, y, z), [(r * 0.74, 0), (r * 0.98, h * 0.96), (r * 1.05, h), (r * 0.9, h * 0.8)], mat, 12); s.lathe((x, y, z + h * 0.8), [(r * 0.9, 0), (0, 0.001)], 'paint:2f3a34', 10); return z + h * 0.8
    for row, (y, z) in enumerate(((-0.42, 0.0), (-0.8, 0.3), (-1.18, 0.6))):
        if row: s.b(0.25, 3.95, y - 0.19, y + 0.19, z - 0.03, z, 'wood:8a7a60'); [s.b(x, x + 0.05, y - 0.17, y + 0.17, 0, z - 0.03, 'wood:8a7a60', 'zZ') for x in (0.3, 1.5, 2.7, 3.85)]
        for i in range(10):
            x = 0.45 + i * 0.37 + (row % 2) * 0.1
            if x > 3.9 or g.random() < 0.07: continue
            top = bucket(x, y, z, 0.13 if row else 0.145); s.bunch(x, y, top, g.uniform(0.24, 0.42), g.uniform(0.14, 0.185), FLOWERS[(i * 3 + row * 2) % 7], g.randrange(13, 20), g.uniform(0.036, 0.062), 4)
    s.table(2.4, -3.3, 2.9, 0.95, 0.88, 'wood:7a5a3e', low=True); s.pipe([(1.15, -3.45, 0.97), (1.75, -3.45, 0.97)], 0.085, 'paint:b99a6c', 14); s.flat((1.3, -3.36, 0.884), (2.3, -3.36, 0.884), (1.3, -2.95, 0.884), 'paint:c3a578')
    for x, c, q in ((2.6, 4, 0.3), (3.3, 2, 0.36), (3.65, 5, 0.28)): top = bucket(x, -3.3, 0.88, 0.075, 0.2, 'glaze:efe9dc'); s.bunch(x, -3.3, top, q, 0.13, FLOWERS[c], 16, 0.045, 6)
    # The cold cupboard: a frame of steel, white inside, a cool tube, two boards of buckets. Its doors stand open.
    s.b(0.3, 3.9, -D, -D + 0.04, 0.1, 2.4, 'paint:e8ece8', 'y'); s.b(0.3, 3.9, -D, -D + 0.62, 0, 0.12, 'metal:7f8686'); s.b(0.3, 3.9, -D, -D + 0.62, 2.36, 2.5, 'metal:7f8686')
    for x in (0.3, 2.08, 3.86): s.b(x, x + 0.05, -D, -D + 0.62, 0.12, 2.36, 'metal:7f8686', 'zZ')
    s.b(0.35, 3.86, -D + 0.04, -D + 0.52, 1.18, 1.2, 'metal:b8bcbc'); s.small(False, 0.4); s.b(0.4, 3.8, -D + 0.5, -D + 0.54, 2.31, 2.35, 'lamp:2600:5200'); s.small(False)
    for z in (0.12, 1.2):
        for i in range(8): x = 0.6 + i * 0.43; top = bucket(x, -D + 0.3, z, 0.11, 0.24, 'paint:3a4a42'); s.bunch(x, -D + 0.3, top, g.uniform(0.3, 0.44), 0.16, FLOWERS[(i * 2 + int(z)) % 7], 12, 0.05, 2)
    for x, y, h, k in ((4.55, -0.6, 1.5, 0), (5.35, -0.75, 1.15, 1), (5.8, -1.6, 1.8, 0), (5.7, -2.7, 0.9, 1), (4.75, -1.35, 0.8, 1)): s.potted(x, y, 0, h, g.uniform(0, 6), None, k, 34)
    s.shelf(3.2, 5.6, 0, 0, (0.9, 1.4, 1.9), 0.28, 'wood:8a7a60', s.pots_on(0.75, 0.9, 0.34), 'right', False)
    for x, y, z in ((1.0, -2.2, 2.75), (2.9, -2.0, 2.95), (4.6, -2.3, 2.7)): s.small(True); s.pipe([(x, y, z + 0.2), (x, y, H)], 0.004, 'paint:4a4436', 3); s.small(False); s.potted(x, y, z, 0.5, 1.0, 'c7bfae', 2)
    for x in (1.2, 2.5, 3.8): s.shade(x, -3.2, 2.2, 0.2, 'paint:39544c', 9500, 2900)
    for x, y in ((1.4, -1.9), (4.3, -2.6), (2.6, -4.9)): s.globe(x, y, 2.9, 0.2, 2300, 3000)
    s.track(-0.15, [(0.9, -0.9, 0.9), (2.0, -0.9, 0.9), (3.1, -0.9, 0.9), (5.2, -1.0, 0.9)], candela=1300, kelvin=3100); s.shade(5.35, -7.6, 2.1, 0.16, 'metal:3a4a42', 4500)
    s.blind(); return s


def press():
    """The other long view: a printing workshop, presses and type drawers down both sides, sheets drying on lines, one lamp behind the other."""
    s = Room(LONG, 149); W, D, H = LONG; g = s.rng
    s.shell('bricks:8a5c4a', 'bricks:cfc6b8', 'bricks:8f5f4c', 'boards:7d6044', 'paint:cdc6b6', door=(2.5, 3.5, 2.3)); s.joists('paint:b9b09c', 16, 0.26); s.pipework('metal:55595a')
    INK, IRON = 'paint:1d1f21', 'metal:2c3032'
    def ring(x, y, z, r, across, thick=0.035, seg=26):
        """A wheel that stands along the room."""
        s.pipe([(x, y + math.cos(a) * r, z + math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, seg)], thick, IRON, 7)
        for k in range(5): a = k * 1.257 + 0.3; s.pipe([(x, y, z), (x, y + math.cos(a) * r, z + math.sin(a) * r)], 0.016, IRON, 5)
        s.pipe([(x - across, y, z), (x + 0.05, y, z)], 0.03, 'metal:7f8686', 8)
    def platen(x, y, flip=1):
        """A small press driven by a wheel: two cheeks, a bed, a round plate for the ink, a feed board."""
        s.small(False)
        for q in (-0.3, 0.3): s.b(x + q - 0.035, x + q + 0.035, y - 0.32, y + 0.3, 0.0, 0.92, IRON, 'z'); s.b(x + q - 0.05, x + q + 0.05, y - 0.45, y + 0.42, 0.0, 0.1, IRON, 'z')
        s.b(x - 0.27, x + 0.27, y - 0.12, y - 0.04, 0.55, 1.22, IRON); s.flat((x - 0.24, y + 0.03, 0.86), (x + 0.24, y + 0.03, 0.86), (x - 0.24, y - 0.03, 1.2), 'paint:d8cfbe'); s.b(x - 0.29, x + 0.29, y + 0.12, y + 0.5, 0.94, 0.965, 'wood:9c7348')
        s.lathe((x, y - 0.2, 1.3), [(0.0, 0), (0.24, 0.0), (0.25, 0.02), (0.24, 0.035), (0.0, 0.036)], 'glaze:b0452c', 24); s.pipe([(x, y - 0.2, 1.05), (x, y - 0.2, 1.3)], 0.03, IRON, 8)
        ring(x + flip * 0.46, y - 0.05, 0.62, 0.42, 0.4 * flip); s.stack(x, y + 0.3, 0.965, 5, 0.3, 0.22, ['efece2', 'e6dfd0'])
    platen(1.15, -1.6); platen(1.15, -4.2); platen(1.15, -6.9)
    # Type: cupboards of flat drawers with a brass pull each, slanted tops with trays.
    for k in range(6):
        y0 = -1.0 - k * 1.75; s.small(False); s.b(W - 0.72, W, y0 - 1.45, y0, 0, 1.04, 'wood:74512f', 'zX')
        for i in range(9): z = 0.1 + i * 0.103; s.small(False); s.b(W - 0.735, W - 0.72, y0 - 1.41, y0 - 0.04, z, z + 0.09, 'wood:8a6238', 'X'); s.small(True, 0.5); [s.b(W - 0.76, W - 0.735, y0 - q - 0.05, y0 - q + 0.05, z + 0.03, z + 0.055, 'metal:b08a48', 'X') for q in (0.4, 1.05)]
        s.small(False); s.flat((W - 0.74, y0, 1.05), (W - 0.74, y0 - 1.45, 1.05), (W, y0, 1.36), 'wood:9a7a50'); s.b(W - 0.4, W, y0 - 1.45, y0, 1.04, 1.3, 'wood:5a3d28', 'zZ')
        if k % 2: s.b(W - 0.62, W - 0.2, y0 - 1.1, y0 - 0.4, 1.12, 1.2, 'metal:8d9294')
        else: s.shelf(0.0 - y0 + 0.05, 1.4 - y0, 0, 0, (1.75, 2.1), 0.26, 'wood:5a3d28', s.boxes_on(0.85), 'right', False)
    s.table(3.1, -3.6, 1.15, 2.1, 0.92, 'wood:4f3826', low=True); s.b(2.7, 3.5, -4.3, -3.0, 0.92, 0.97, 'metal:9aa0a2'); s.stack(3.1, -2.8, 0.92, 7, 0.4, 0.3, ['efece2', 'e6dfd0', 'd8cfbe'])
    s.table(3.1, -8.2, 1.15, 2.4, 0.92, 'wood:4f3826', low=True); [s.stack(3.1 + q, -7.5 - i * 0.6, 0.92, g.randrange(5, 13), 0.42, 0.3, ['efece2', 'e6dfd0', 'c9d2d0', 'd8cfbe']) for i in range(3) for q in (-0.28, 0.28)]
    [s.lathe((0.35 + (k % 2) * 0.24, -9.4 - (k // 2) * 0.26, 0.95), [(0.085, 0), (0.085, 0.13), (0.075, 0.14), (0.0, 0.14)], f'glaze:{c}', 14) for k, c in enumerate(('b0452c', '24405c', 'c7a13c', '1f2226', '2f5a4a', 'e6dfd0'))]; s.b(0.05, 0.9, -10.3, -9.1, 0, 0.95, 'wood:4f3826', 'z')
    # Sheets on lines across the room, printed in our own shapes.
    for k in range(6):
        y = -2.4 - k * 1.9; s.small(True); s.pipe([(0, y, 2.62), (W * 0.5, y, 2.55), (W, y, 2.62)], 0.004, 'paint:cfc8b8', 3); s.small(False)
        x = 0.9 + (k % 2) * 0.25
        while x < 5.2:
            w, h = g.choice(((0.42, 0.56), (0.5, 0.36), (0.36, 0.5)))
            if g.random() < 0.8:
                q = g.uniform(-0.05, 0.05); first = len(s.f); s.density = 0.9; s.flat((x + w, y + q, 2.55 - h), (x, y - q, 2.55 - h), (x + w, y + q, 2.55), 'paint:efece2'); s.flat((x + w - 0.05, y + q + 0.004, 2.6 - h), (x + 0.05, y - q + 0.004, 2.6 - h), (x + w - 0.05, y + q + 0.004, 2.5), f'art:{g.randrange(8)}', [(0, 0), (1, 0), (1, 1), (0, 1)]); s.density = 1.0
            x += w + g.uniform(0.07, 0.2)
    for x, z, w, h, k in ((2.3, 1.45, 0.8, 1.1, 1), (3.4, 1.4, 0.75, 1.0, 3), (5.7, 1.5, 0.85, 1.1, 6), (8.4, 1.45, 0.8, 1.1, 2), (10.9, 1.4, 1.0, 1.3, 7)): s.art(x, z, w, h, k, 'left', 'wood:9c7348')
    s.art(1.2, 1.2, 1.3, 1.7, 4, frame='wood:9c7348'); s.art(4.8, 1.2, 1.3, 1.7, 0, frame='wood:9c7348'); s.good('chair', 3.9, -5.6, 0, 1.1); s.potted(0.45, -0.55, 0, 1.0, 0, None, 0); s.good('bottles', 3.35, -4.6, 0.92, 0.2)
    for k in range(6): s.shade(3.1, -1.5 - k * 2.05, 2.28, 0.25, 'paint:26282c' if k % 2 else 'paint:39544c', 10500, 2850)
    for y in (-1.9, -7.0): s.shade(1.15, y, 2.2, 0.18, 'paint:26282c', 7000, 2850)
    for k in range(5): s.tube(1.0, 5.2, -1.3 - k * 2.6, H - 0.75, 1500, 3700)
    s.globe(3.0, -14.5, 2.2, 0.13, 2300, 2700)
    s.blind(); return s


def lamps():
    s = Room(SHOP, 53); W, D, H = SHOP
    s.shell('paint:d2ccc0', 'paint:d8d2c5', 'paint:d2ccc0', 'boards:4f3826', 'tin:b9ae98', door=(4.9, 5.75, 2.2), dado='wood:4a3322'); s.cornice('paint:a8977c')
    s.rug(2.0, -1.9, 2.8, 2.1, 1); s.rug(4.7, -4.3, 2.4, 2.6, 2)
    s.sofa(1.9, -2.6, 1.95, 'cloth:3d4a3c'); s.sofa(4.7, -1.5, 0.95, 'cloth:b39a6a', 0.7); s.sofa(4.6, -4.9, 1.8, 'cloth:55606e')
    s.table(1.9, -1.45, 1.2, 0.6, 0.4, 'wood:9c7348'); s.stack(1.6, -1.45, 0.4, 3); s.pot(2.15, -1.4, 0.4, 0.8)
    s.b(0.4, 2.6, -D, -D + 0.45, 0.12, 0.82, 'wood:7a5232'); [s.b(0.45 + k * 0.54, 0.95 + k * 0.54, -D + 0.45, -D + 0.462, 0.2, 0.76, 'wood:8a6040') for k in range(4)]
    for x in (0.75, 1.5, 2.25): s.small(True); s.lathe((x, -D + 0.24, 0.82), [(0.08, 0), (0.02, 0.05), (0.05, 0.2), (0.015, 0.34)], f'glaze:{s.pick(GOODS)}', 8); s.small(False, 0.6); s.lathe((x, -D + 0.24, 1.12), [(0.17, 0), (0.11, 0.24)], 'lamp:420:2700', 12)
    def floorlamp(x, y, h, r, nits=520, kelvin=2700):
        s.small(False); s.lathe((x, y, 0), [(0.15, 0), (0.15, 0.025), (0.014, 0.04), (0.012, h)], 'metal:8a6c38', 8); s.small(False, 0.6); s.lathe((x, y, h - 0.08), [(r, 0), (r * 0.72, r * 1.05)], f'lamp:{nits}:{kelvin}', 14)
    floorlamp(0.55, -2.5, 1.55, 0.24); floorlamp(5.75, -1.1, 1.5, 0.22); floorlamp(3.35, -5.2, 1.65, 0.23); floorlamp(5.85, -3.4, 1.4, 0.2, 700)
    s.table(3.35, -0.75, 1.0, 0.55, 0.62, 'wood:26221d'); s.small(False, 0.6); s.lathe((3.35, -0.75, 0.9), [(0.02, -0.27), (0.02, 0.0)], 'metal:8a6c38', 6); s.lathe((3.35, -0.75, 0.88), [(0.2, 0), (0.17, 0.2)], 'lamp:480:2700', 14)
    r = random.Random(5)
    for i in range(13):  # what hangs from the ceiling: globes, enamel, paper
        x, y, z = 0.6 + (i % 5) * 1.22 + r.uniform(-0.2, 0.2), -0.9 - (i // 5) * 1.75 + r.uniform(-0.3, 0.3), r.uniform(2.25, 3.35)
        k = i % 4
        if k == 0: s.globe(x, y, z, r.uniform(0.1, 0.16), 2000, 2700)
        elif k == 1: s.shade(x, y, z, r.uniform(0.18, 0.28), f'paint:{r.choice(["2c5a48", "b0452c", "26282c", "c7a13c"])}', 7000, 2700)
        elif k == 2: s.globe(x, y, z, r.uniform(0.2, 0.27), 420, 2700)
        else: s.globe(x, y, z, 0.075, 3800, 2500)
    s.art(3.7, 1.35, 1.2, 1.0, 2); s.art(3.2, 1.5, 0.9, 1.1, 5, 'left', 'wood:8a6c38'); s.art(4.6, 1.45, 0.7, 0.9, 7, 'left'); s.art(2.6, 1.4, 1.1, 0.8, 3, 'right', 'wood:8a6c38'); s.plant(0.45, -4.6, 0, 1.6, '2f4f86')
    s.globe(5.3, -7.7, 2.2, 0.1, 1600)
    s.good('chair', 3.35, -1.5, 0, 3.0); s.good('lamp', 1.55, -1.5, 0.4, 0, 1, {'linen': 'lamp:420:2700'}, 0.6); s.good('lamp', 3.7, -0.72, 0.62, 0.3, 0.9, {'linen': 'lamp:380:2650', 'fired': 'glaze:2f4f86'}, 0.6); s.good('books', 2.3, -1.5, 0.4, 0.4)
    s.blind(); return s


def cafe():
    s = Room(SHOP, 67); W, D, H = SHOP
    s.shell('tiles:e8e4d8', 'paint:dcd7cb', 'tiles:e8e4d8', 'checker:d8d2c4', 'tin:d4cebf', door=(4.95, 5.8, 2.2)); s.cornice()
    s.b(0.3, 4.4, -4.65, -4.0, 0, 1.0, 'boards:39544c', 'z'); s.b(0.22, 4.48, -4.72, -3.92, 1.0, 1.05, 'paint:e6e1d6')
    s.b(0.6, 2.4, -4.55, -4.08, 1.05, 1.08, 'metal:b8bcbc'); s.b(0.6, 2.4, -4.55, -4.08, 1.42, 1.44, 'metal:b8bcbc')  # the case, its glass left out
    for x in (0.6, 1.5, 2.39): s.b(x, x + 0.015, -4.55, -4.08, 1.08, 1.42, 'metal:b8bcbc')
    for i in range(9): s.small(True); s.lathe((0.75 + i * 0.19, -4.3 + (i % 2) * 0.1, 1.08), [(0.075, 0), (0.085, 0.04), (0.05, 0.09), (0.0, 0.1)], f'paint:{s.pick(["b5793a", "9a5f2a", "c99a58", "7a4a22"])}', 7)
    s.small(False); s.b(3.0, 3.75, -4.6, -4.15, 1.05, 1.5, 'metal:c4c6c4'); s.b(3.06, 3.69, -4.15, -4.1, 1.16, 1.24, 'paint:26282c'); s.b(3.02, 3.73, -4.55, -4.2, 1.5, 1.52, 'metal:8a6c38'); [s.pot(3.12 + k * 0.13, -4.38, 1.52, 0.4, 'glaze:efe9dc') for k in range(5)]
    def baskets(bx, a, c, z):
        x = a
        while x < c - 0.4: s.small(True); bx(x, x + 0.46, 0.02, 0.3, z, z + 0.13, 'cloth:a8834e', 'z'); [bx(x + 0.03 + q * 0.14, x + 0.15 + q * 0.14, 0.05, 0.27, z + 0.1, z + 0.2, f'paint:{s.pick(["b5793a", "9a5f2a", "c99a58"])}', 'z') for q in range(3) if s.rng.random() < 0.8]; x += 0.52
    s.shelf(0.4, 2.6, 0, 0, (1.35, 1.75, 2.15), 0.32, 'wood:9c7348', baskets, 'back', False); s.b(2.9, 4.6, -D, -D + 0.03, 1.35, 2.5, 'wood:5a3d28'); s.flat((2.95, -D + 0.032, 1.4), (4.55, -D + 0.032, 1.4), (2.95, -D + 0.032, 2.45), 'chalk:0', [(0, 0), (1, 0), (1, 1), (0, 1)])
    for i, (x, y) in enumerate(((0.95, -1.05), (2.55, -1.2), (4.2, -1.0), (5.5, -1.5), (1.6, -2.5), (3.4, -2.6), (5.3, -3.1))):
        s.small(False); s.lathe((x, y, 0), [(0.2, 0), (0.19, 0.03), (0.03, 0.06), (0.028, 0.7), (0.1, 0.72)], 'paint:26282c', 9); s.lathe((x, y, 0.72), [(0.34, 0), (0.34, 0.03), (0.0, 0.031)], 'paint:dcd6c8', 14)
        if i < 3: s.chair(x - 0.17, y, 0.4 * i, 'wood:9a6a40', flip=0.76); s.chair(x + 0.2, y - 0.03, 2.2 + i, 'wood:9a6a40', flip=0.76)  # closed: the chairs are up
        else: s.chair(x - 0.55, y, -math.pi / 2, 'wood:9a6a40'); s.chair(x + 0.55, y, math.pi / 2, 'wood:9a6a40'); s.pot(x, y, 0.75, 0.5)
    s.b(0.02, 0.5, -3.4, -0.5, 0.42, 0.47, 'wood:9c7348'); s.b(0.02, 0.1, -3.4, -0.5, 0.47, 0.95, 'cloth:6b2f2a')
    for k in range(3): s.art(1.0 + k * 0.9, 1.5, 0.62, 0.8, 1 + k * 2, 'left', 'wood:c0a784')
    for x in (0.9, 1.9, 2.9, 3.9): s.shade(x, -4.3, 2.25, 0.2, 'paint:efe9da', 9500, 2750)
    for x, y in ((1.7, -1.9), (4.4, -1.9)): s.globe(x, y, 2.75, 0.17, 1500, 2750)
    s.plant(5.8, -0.6, 0, 1.3, '39544c'); s.shade(5.35, -7.6, 2.1, 0.16, 'metal:3a4a42', 4500)
    s.good('bottles', 2.62, -4.3, 1.05, 0.1); s.good('bottles', 4.05, -4.25, 1.05, -0.4); s.good('plant', 4.2, -1.0, 0.75, 0, 0.9); s.good('plant', 0.95, -4.2, 1.44, 0.8, 1.1); s.good('bottles', 5.3, -3.1, 0.75, 0.6, 0.8)
    s.blind(); return s


# ---------- lofts ----------
def painter():
    s = Room(LOFT, 71); W, D, H = LOFT
    s.shell('bricks:d6cfc2', 'plaster:cfc8ba', 'bricks:d6cfc2', 'boards:8a6d4a', 'boards:7d6c56'); s.joists('wood:6a4e36', 8, 0.24); s.pipework('metal:b9b4a8')
    for x, y, t, k, w, h in ((1.1, -1.9, 0.5, 6, 1.1, 1.3), (3.3, -2.6, -0.4, 4, 0.9, 1.2)):
        keep = s.frame_now(); c, q = math.cos(t), math.sin(t); s.frame((x, y, 0), (c, q, 0), (-q, c, 0))
        for a in (-0.35, 0.35): s.pipe([(a, 0.05, 0), (a * 0.2, -0.12, 2.15)], 0.02, 'wood:b08a58', 4)
        s.pipe([(0, -0.7, 0), (0, -0.12, 2.0)], 0.02, 'wood:b08a58', 4); s.b(-0.45, 0.45, 0.0, 0.09, 0.78, 0.82, 'wood:b08a58'); s.b(-w / 2, w / 2, -0.02, 0.02, 0.82, 0.82 + h, 'paint:e6e0d2'); s.flat((w / 2 - 0.01, 0.022, 0.83), (-w / 2 + 0.01, 0.022, 0.83), (w / 2 - 0.01, 0.022, 0.81 + h), f'art:{k}', [(0, 0), (1, 0), (1, 1), (0, 1)])
        s.origin, s.axes = keep
    for i in range(6): s.b(0.4 + i * 0.09, 0.44 + i * 0.09, -D + 0.05, -D + 1.1 + 0.08 * (i % 3), 0.02, 1.0 + 0.2 * (i % 2), f'paint:{s.pick(["e6e0d2", "d8cdb8", "b9a27c"])}')
    s.art(3.2, 1.0, 1.5, 1.6, 0); s.ladder(2.3, -D + 0.75, 2.6, 0.55); s.table(3.9, -1.0, 0.9, 0.6, 0.8, 'wood:9c7348'); [s.pot(3.6 + k * 0.17, -1.0 + s.r(-0.15, 0.15), 0.8, 0.5) for k in range(5)]
    s.plant(0.45, -0.7, 0, 1.7); s.plant(2.2, -0.55, 0.5, 0.9); s.b(2.0, 2.4, -0.75, -0.35, 0, 0.5, 'wood:8a6a48')
    s.shade(1.6, -2.3, 2.35, 0.26, 'paint:e6e0d2', 9000, 3000); s.shade(3.5, -2.0, 2.45, 0.26, 'paint:e6e0d2', 9000, 3000)
    s.good('chair', 2.75, -2.6, 0, 0.6); s.good('bottles', 3.7, -1.1, 0.8, 0.2, 0.9)
    s.blind(); return s


def living():
    s = Room(LOFT, 83); W, D, H = LOFT
    s.shell('paint:d5cec1', 'paint:dad4c8', 'paint:dad4c8', 'boards:6a4a30', 'paint:e0dacd', door=(3.4, 4.2, 2.1)); s.cornice(); s.rug(2.0, -2.3, 2.8, 2.4, 0)
    s.shelf(0.15, 1.7, 0, 0, (0.12, 0.46, 0.8, 1.14, 1.48, 1.82, 2.16), 0.28, 'wood:e0dacb', s.books_on(0.26, 0.7)); s.sofa(2.4, -3.6, 1.7, 'cloth:3d4a3c'); s.sofa(0.8, -2.0, 0.9, 'cloth:b39a6a', -0.9)
    s.art(2.55, 1.45, 1.1, 0.85, 3, frame='wood:8a6c38'); s.art(1.5, 1.4, 0.8, 1.0, 5, 'left'); s.art(1.6, 1.3, 1.2, 0.9, 2, 'right'); s.table(2.1, -2.2, 1.0, 0.55, 0.42, 'wood:74512f'); s.stack(1.9, -2.2, 0.42, 3)
    for x, y, h, r in ((3.55, -3.7, 1.55, 0.25), (0.5, -0.9, 1.4, 0.2)): s.lathe((x, y, 0), [(0.15, 0), (0.15, 0.025), (0.014, 0.04), (0.012, h)], 'metal:8a6c38', 8); s.small(False, 0.6); s.lathe((x, y, h - 0.08), [(r, 0), (r * 0.7, r * 1.1)], 'lamp:900:2650', 14); s.small(False)
    s.plant(4.1, -0.6, 0, 1.5, 'e6dfd0'); s.plant(2.6, -0.35, 0.55, 0.7, 'b0623f'); s.b(2.3, 2.9, -0.55, -0.2, 0.5, 0.55, 'wood:9c7348'); s.globe(2.3, -2.4, 2.55, 0.2, 700, 2700); s.globe(3.8, -6.6, 2.2, 0.1, 1200)
    s.good('lamp', 2.45, -2.2, 0.42, 0, 1, {'linen': 'lamp:520:2650'}, 0.6); s.good('chair', 3.5, -1.6, 0, 1.2); s.good('books', 2.75, -0.38, 0.55, 0.2)
    s.blind(); return s


def kitchen():
    """A long table, open boards, copper over the stove."""
    s = Room(LOFT, 163); W, D, H = LOFT; g = s.rng
    s.shell('tiles:e2ddd0', 'bricks:cfc6b8', 'paint:d8d2c5', 'boards:8a6a48', 'paint:dcd7cb'); s.cornice(); s.b(0.2, 4.4, -D, -D + 0.62, 0, 0.88, 'boards:33433e', 'z'); s.b(0.15, 4.45, -D, -D + 0.65, 0.88, 0.92, 'wood:a9835a')
    s.b(1.5, 2.15, -D + 0.02, -D + 0.66, 0.1, 0.94, 'metal:b8bcbc'); s.b(1.42, 2.23, -D, -D + 0.45, 1.75, 2.3, 'metal:8d9294'); s.b(1.7, 1.95, -D, -D + 0.24, 2.3, H, 'metal:8d9294', 'zZ')
    s.shelf(2.5, 4.4, 0, 0, (1.42, 1.8, 2.18), 0.26, 'wood:a9835a', s.pots_on(0.85, 0.75, 0.2), 'back', False); s.shelf(0.2, 1.25, 0, 0, (1.42, 1.8), 0.26, 'wood:a9835a', s.pots_on(0.9, 0.7, 0.18), 'back', False)
    s.small(True); s.pipe([(1.0, -3.9, 2.12), (2.7, -3.9, 2.12)], 0.012, 'metal:2a2a2a', 6)
    for k in range(6): x, r0 = 1.12 + k * 0.29, g.uniform(0.07, 0.12); s.lathe((x, -3.9, 1.78 - r0 * 0.4), [(0.0, 0), (r0 * 0.9, 0.0), (r0, 0.012), (r0, r0 * 0.8), (r0 * 0.96, r0 * 0.8)], 'metal:b0663a', 14); s.pipe([(x, -3.9, 1.8 + r0 * 0.4), (x, -3.9, 2.1)], 0.007, 'metal:b0663a', 4)
    s.table(2.35, -1.95, 2.7, 0.92, 0.75, 'wood:9c6f42'); [s.chair(1.35 + k * 0.68, -1.22, math.pi, 'wood:3a2c22') for k in range(4)]; [s.chair(1.35 + k * 0.68, -2.68, 0, 'wood:3a2c22') for k in range(4)]
    for k in range(4): s.small(True); s.lathe((1.35 + k * 0.68, -1.72, 0.75), [(0.0, 0.004), (0.11, 0.006), (0.13, 0.016)], 'glaze:efe9dc', 14); s.pot(1.55 + k * 0.68, -1.95, 0.75, 0.32, 'glaze:efe9dc')
    s.lathe((2.4, -2.0, 0.75), [(0.05, 0), (0.09, 0.08), (0.06, 0.2), (0.07, 0.22)], 'glaze:3a4a66', 14); s.bunch(2.4, -2.0, 0.93, 0.34, 0.15, FLOWERS[2], 12, 0.034, 6); s.good('bottles', 3.2, -2.05, 0.75, 0.4)
    s.b(0.05, 0.75, -3.3, -2.6, 0, 1.9, 'paint:d6d8d2', 'z'); s.potted(4.15, -0.55, 0, 1.3, 0.5, None, 0, 34); s.potted(0.4, -0.45, 0.5, 0.55, 0, None, 1); s.b(0.15, 0.65, -0.7, -0.2, 0.0, 0.5, 'wood:8a6a48'); s.art(1.7, 1.35, 0.9, 1.1, 2, 'left'); s.art(2.6, 1.3, 1.2, 0.9, 5, 'right')
    for x in (1.6, 3.1): s.shade(x, -1.95, 1.85, 0.21, 'metal:b0663a', 9500, 2750)
    s.tube(1.5, 2.15, -D + 0.3, 1.7, 1500, 3000); s.globe(0.8, -3.9, 2.6, 0.13, 1500, 2750); s.blind(); return s


def music():
    """An upright piano, stands with sheets, a bass in the corner."""
    s = Room(LOFT, 173); W, D, H = LOFT; g = s.rng
    s.shell('paint:8a9490', 'paint:8a9490', 'paint:cfc9bb', 'boards:7a5636', 'paint:d8d2c5', door=(3.5, 4.3, 2.1)); s.cornice(); s.rug(2.2, -2.3, 3.0, 2.3, 0)
    s.b(0.5, 2.0, -D + 0.03, -D + 0.42, 0.0, 1.26, 'wood:2c1c14', 'z'); s.b(0.44, 2.06, -D + 0.02, -D + 0.46, 1.26, 1.3, 'wood:2c1c14'); s.b(0.5, 2.0, -D + 0.42, -D + 0.72, 0.62, 0.7, 'wood:2c1c14'); s.b(0.56, 1.94, -D + 0.5, -D + 0.7, 0.7, 0.722, 'paint:efe9dc', 'z'); [s.b(0.5 + q, 0.57 + q, -D + 0.42, -D + 0.7, 0, 0.62, 'wood:2c1c14', 'zZ') for q in (0, 1.43)]
    s.small(True); [s.b(0.6 + k * 0.0365, 0.618 + k * 0.0365, -D + 0.5, -D + 0.62, 0.722, 0.732, 'paint:1c1c1c', 'z') for k in range(36) if k % 7 not in (2, 6)]; s.small(False); s.flat((1.45, -D + 0.5, 0.95), (1.05, -D + 0.5, 0.95), (1.45, -D + 0.43, 1.22), 'paint:efece2')
    s.b(0.95, 1.6, -D + 1.0, -D + 1.32, 0.46, 0.52, 'cloth:3a2a26'); [s.b(x, x + 0.04, y, y + 0.04, 0, 0.46, 'wood:2c1c14', 'zZ') for x in (0.98, 1.53) for y in (-D + 1.02, -D + 1.26)]
    for x, y, a in ((1.7, -1.75, 0.3), (2.9, -1.6, -0.35), (3.6, -2.6, -1.0)):
        c, q = math.cos(a), math.sin(a); s.small(False); s.pipe([(x, y, 0.35), (x, y, 1.08)], 0.011, 'metal:2a2a2a', 6); s.small(True); [s.pipe([(x, y, 0.36), (x + 0.24 * math.cos(k * 2.094), y + 0.24 * math.sin(k * 2.094), 0.0)], 0.008, 'metal:2a2a2a', 5) for k in range(3)]; s.small(False)
        s.flat((x + 0.25 * c, y + 0.25 * q, 1.05), (x - 0.25 * c, y - 0.25 * q, 1.05), (x + 0.25 * c - 0.09 * q, y + 0.25 * q - 0.09 * c, 1.38), 'metal:2a2a2a'); s.flat((x + 0.21 * c, y + 0.21 * q + 0.006, 1.08), (x - 0.21 * c, y - 0.21 * q + 0.006, 1.08), (x + 0.21 * c - 0.08 * q, y + 0.21 * q - 0.08 * c + 0.006, 1.37), 'paint:efece2')
        s.chair(x - 0.1 * q, y - 0.62, a, 'wood:6a4a30')
    # A double bass that leans in the corner: an outline of its own, as thick as a hand.
    line = [(0.0, 0.33), (0.12, 0.34), (0.22, 0.26), (0.32, 0.31), (0.36, 0.28), (0.52, 0.2), (0.6, 0.19), (0.68, 0.23), (0.8, 0.25), (0.95, 0.2), (1.04, 0.08)]; line = [(z, (0.1 if i == 0 else w)) for i, (z, w) in enumerate(line)]; bx, by, bz = 3.05, -D + 0.4, 0.12
    front = np.array([[(bx + w, by + 0.1 - 0.12 * z, bz + z), (bx, by + 0.135 - 0.12 * z, bz + z), (bx - w, by + 0.1 - 0.12 * z, bz + z)] for z, w in line]); s.sheet(front, 'wood:7a3f1e')
    for q in (-1, 1): e = np.array([[(bx + q * w, by - 0.1 - 0.12 * z, bz + z), (bx + q * w, by + 0.1 - 0.12 * z, bz + z)] for z, w in line]); s.sheet(e if q > 0 else e[:, ::-1], 'wood:5a2c16'); s.free += [len(s.f) - 1 - k for k in range(len(line) - 1)]
    s.pipe([(bx, by + 0.12, bz + 0.75), (bx, by - 0.02, bz + 1.62)], [0.035, 0.024], 'wood:1f1612', 6); s.lathe((bx, by - 0.03, bz + 1.6), [(0.03, 0), (0.05, 0.05), (0.03, 0.12), (0.0, 0.14)], 'wood:5a2c16', 10)
    s.shelf(0.6, 2.4, 0, 0, (0.4, 0.75, 1.1, 1.45), 0.3, 'wood:8a6a48', s.books_on(0.27, 0.8), 'left'); s.art(1.3, 1.62, 1.1, 0.8, 1); s.art(2.6, 1.3, 0.9, 1.2, 6, 'right'); s.potted(4.15, -0.6, 0, 1.45, 0.2, None, 0, 34)
    for x, y, h, q in ((0.35, -3.35, 1.5, 0.21), (4.2, -3.3, 1.6, 0.23)): s.small(False); s.lathe((x, y, 0), [(0.15, 0), (0.15, 0.025), (0.014, 0.04), (0.012, h)], 'metal:8a6c38', 10); s.small(False, 0.6); s.lathe((x, y, h - 0.08), [(q, 0), (q * 0.7, q * 1.1)], 'lamp:850:2700', 18)
    s.good('lamp', 0.75, -D + 0.24, 1.3, 0, 1, {'linen': 'lamp:480:2700'}, 0.6); s.globe(2.2, -2.2, 2.55, 0.22, 1100, 2800); s.globe(3.9, -6.6, 2.2, 0.1, 1200); s.blind(); return s


def office():
    s = Room(LOFT, 97); W, D, H = LOFT
    s.shell('paint:c9cabf', 'paint:c9cabf', 'bricks:b9a08c', 'boards:9a7a54', 'paint:d6d6cc', door=(0.5, 1.35, 2.1)); s.duct(-3.4, H - 0.4, r=0.15)
    for x in (1.2, 3.3):
        s.table(x, -1.5, 1.6, 0.8, 0.76, 'wood:c0a784', 'metal:2a2a2a'); s.b(x - 0.5, x + 0.3, -1.7, -1.3, 0.76, 0.763, 'paint:efece2'); s.stack(x + 0.6, -1.6, 0.76, 4); s.chair(x, -2.25, 0, 'metal:2a2a2a', 'cloth:55606e')
        s.pipe([(x - 0.65, -1.75, 0.76), (x - 0.5, -1.75, 1.2), (x - 0.2, -1.6, 1.36)], 0.012, 'metal:2a2a2a', 5); s.lathe((x - 0.16, -1.58, 1.24), [(0.09, 0), (0.05, 0.1), (0.02, 0.14)], 'metal:2a2a2a', 9)
    s.shelf(1.7, 4.4, 0, 0, (0.4, 0.8, 1.2, 1.6, 2.0), 0.34, 'metal:8d9294', s.boxes_on()); s.table(3.0, -3.4, 2.0, 0.9, 0.9, 'wood:9c7348')
    for k in range(7): x = 2.2 + k * 0.23; s.small(True); s.b(x, x + s.r(0.1, 0.18), -3.6, -3.4, 0.9, 0.9 + s.r(0.1, 0.5), 'paint:e6e0d2')  # a model of houses
    s.small(False); s.art(2.1, 1.1, 1.5, 1.1, 4, 'left', 'wood:d8d2c4', 0.0); s.plant(0.4, -0.5, 0, 1.4, 'e6dfd0')
    for y in (-1.5, -3.2): s.tube(0.5, W - 0.5, y, 2.55, 1500, 4000)
    s.good('plant', 2.0, -1.5, 0.76, 0, 1.3); s.good('books', 3.9, -1.3, 0.76, 0.3)
    s.shade(0.9, -6.7, 2.1, 0.16, 'metal:3a4a42', 3000); s.blind(); return s


def works():
    """Under repair: bare bricks, a ladder, sheets, one work lamp on the floor."""
    s = Room(LOFT, 101); W, D, H = LOFT
    s.shell('bricks:7d4a3a', 'plaster:b9ab94', 'bricks:7d4a3a', 'boards:6d5c48', 'boards:5a4c3c'); s.joists('wood:5d4632', 9, 0.24)
    s.ladder(1.5, -2.4, 2.7, 0.9); s.ladder(1.5, -4.0, 2.7, -0.7); s.b(1.2, 1.8, -3.6, -2.9, 2.0, 2.04, 'wood:b08a58')
    for k in range(5): s.b(3.3 + k * 0.05, 3.33 + k * 0.05, -D + 0.05, -D + 0.6, 0.02, 2.4, 'paint:cfc9bc')
    for i in range(9): x = 2.4 + i * 0.22; s.small(False); s.b(x, x + 0.1, -0.35, -0.25, 0.0, H, 'wood:a8834e', 'zZ') if i % 4 == 0 else None
    s.table(3.4, -2.6, 1.4, 0.7, 0.85, 'wood:a8834e'); [s.lathe((2.9 + k * 0.28, -2.6, 0.85), [(0.1, 0), (0.1, 0.2), (0.0, 0.2)], f'metal:{c}', 9) for k, c in enumerate(('9aa0a2', 'b8bcbc', '6b2f2a', '9aa0a2'))]
    for k in range(6): s.small(True); s.b(0.3 + 0.32 * (k % 3), 0.58 + 0.32 * (k % 3), -4.6, -4.2, 0.12 * (k // 3), 0.11 + 0.12 * (k // 3), 'paint:b9b1a0')
    s.small(False); s.b(2.1, 2.3, -3.3, -3.24, 0.25, 0.4, 'metal:c7a13c'); s.small(False, 0.5); s.flat((2.28, -3.238, 0.27), (2.12, -3.238, 0.27), (2.28, -3.238, 0.38), 'lamp:16000:3300'); s.small(False)
    s.pipe([(2.4, -2.5, H - 0.25), (2.4, -2.5, 2.3)], 0.006, 'paint:1c1c1c', 4); s.lathe((2.4, -2.5, 2.18), [(0.0, 0), (0.05, 0.04), (0.03, 0.12)], 'lamp:9000:2700', 8)
    s.blind(); return s


def store():
    """Racks and boxes, a lamp far back."""
    s = Room(LOFT, 113); W, D, H = LOFT
    s.shell('paint:8d8a7c', 'paint:8d8a7c', 'bricks:8a5c4a', 'boards:5e4a34', 'paint:a9a595', door=(3.2, 4.1, 2.2)); s.joists('wood:5a4430', 6, 0.22)
    s.shelf(0.8, 4.6, 0, 0, (0.3, 0.8, 1.3, 1.8, 2.3), 0.45, 'wood:7a5a3e', s.boxes_on(0.85), 'left'); s.shelf(0.2, 2.9, 0, 0, (0.3, 0.8, 1.3, 1.8, 2.3), 0.4, 'wood:7a5a3e', s.boxes_on(0.8))
    for k in range(8): x, y = 1.4 + (k % 4) * 0.62, -1.2 - (k // 4) * 0.7; s.b(x, x + 0.5, y - 0.45, y, 0, s.r(0.3, 0.95), f'paint:{s.pick(["b99a6c", "a88452", "8d8577"])}', 'z')
    s.lathe((4.1, -1.2, 0), [(0.17, 0), (0.17, 0.02), (0.02, 0.05), (0.018, 0.86), (0.17, 0.87), (0.19, 0.95), (0.125, 1.16), (0.17, 1.38), (0.18, 1.48), (0.05, 1.6), (0.045, 1.68), (0.0, 1.7)], 'cloth:d8cfbe', 12)
    s.shade(3.5, -4.0, 2.4, 0.2, 'metal:3a4a42', 9000, 2700); s.globe(3.6, -6.4, 2.2, 0.1, 1800); s.blind(); return s


#: name: (builder, tile side in texels, its place in the one picture (x, y) from below, light on a well lit wall in cd/m2, lamps that burn: None all, else only those deeper than this y).
#: The dim ones are the same rooms after closing: one lamp far back.
ROOMS = {
    'ceramics': (ceramics, 2048, (0, 0), 50, None), 'books': (books, 2048, (2048, 0), 40, None), 'tailor': (tailor, 2048, (0, 2048), 46, None), 'gallery': (gallery, 2048, (2048, 2048), 46, None),
    'lamps': (lamps, 2048, (0, 4096), 44, None), 'cafe': (cafe, 2048, (2048, 4096), 40, None), 'flowers': (flowers, 2048, (0, 6144), 48, None), 'press': (press, 2048, (2048, 6144), 38, None),
    'painter': (painter, 1024, (4096, 0), 24, None), 'living': (living, 1024, (4096, 1024), 9, None), 'office': (office, 1024, (4096, 2048), 30, None), 'works': (works, 1024, (4096, 3072), 7, None),
    'store': (store, 1024, (4096, 4096), 3.5, None), 'kitchen': (kitchen, 1024, (4096, 5120), 15, None), 'music': (music, 1024, (4096, 6144), 6, None),
    'ceramics_dim': (ceramics, 512, (4096, 7168), 1.0, -6.7), 'books_dim': (books, 512, (4608, 7168), 2.6, -4.6), 'tailor_dim': (tailor, 512, (4096, 7680), 1.4, -6.7), 'press_dim': (press, 512, (4608, 7680), 1.6, -11.0),
}
#: Width and height of the picture.
ATLAS = (5120, 8192)


def built(name):
    """The room with its places in the light picture, 0..1 of its own tile. Always the same for one name."""
    fn, size, *_ = ROOMS[name]
    s = fn()
    per, uv2 = s.pack(2048 if name.endswith('_dim') else size, 4)
    return s, per, uv2


if __name__ == '__main__':
    for name in ROOMS:
        s, per, uv2 = built(name)
        tri = lambda keep: sum(len(f) - 2 for f, l, m in zip(s.f, s.little, s.mat) if keep or not l)
        print(f'{name:13s} {tri(True):6d} triangles, {tri(False):6d} without small things, {len(s.charts):5d} charts, {per:5.0f} texels a metre, {len(set(s.mat)):3d} paints')
