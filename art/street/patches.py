"""Everything in a front is a patch: a grid of points. So normals, texture places and light map places come out of the same numbers.
Frame of a front: u along the street to the north, y up, o out of the wall towards the road. Rows go up, columns go to +u, then the face looks to +o. Owner: O3."""
import numpy as np

def lin(hex_, k=1.0):
    c = np.array([(hex_ >> 16) & 255, (hex_ >> 8) & 255, hex_ & 255]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) * k

class Patches:
    def __init__(self, lod=2):
        self.lod, self.items, self.color, self.stuff, self.density = lod, [], lin(0xffffff), 'iron', None
        self.arc, self.turn = 8, 1.0      # steps of a rounded corner, share of the steps of a turned shape: fewer high up, where nobody counts them
    def paint(self, stuff, hex_, k=1.0, density=None):
        self.stuff, self.color, self.density = stuff, lin(hex_, k), density
        return self
    def patch(self, P, size=None):
        P = np.asarray(P, float)
        if P.shape[0] < 2 or P.shape[1] < 2: return
        # lengths along both ways: true size of the chart in metres
        dj = np.linalg.norm(np.diff(P, axis=1), axis=2).max(axis=0); di = np.linalg.norm(np.diff(P, axis=0), axis=2).max(axis=1)
        a = np.concatenate([[0], np.cumsum(dj)]); b = np.concatenate([[0], np.cumsum(di)])
        if a[-1] < 1e-5 or b[-1] < 1e-5: return
        self.items.append((self.stuff, P, a, b, self.color, self.density))

    # ---------- pieces ----------
    def sweep(self, path, prof):
        """Moulding along a line in plan [(u,o)], outline [(out,y)] from below to above, with mitres."""
        path = np.asarray(path, float); d = np.diff(path, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
        n = np.stack([-d[:, 1], d[:, 0]], 1); m = np.zeros_like(path); m[0], m[-1] = n[0], n[-1]
        for i in range(1, len(path) - 1): m[i] = (n[i - 1] + n[i]) / max(0.35, 1 + float(n[i - 1] @ n[i]))
        out = np.array([q[0] for q in prof])[:, None, None]; y = np.array([q[1] for q in prof])
        xy = path[None] + out * m[None]; P = np.zeros((len(prof), len(path), 3))
        P[:, :, 0], P[:, :, 2], P[:, :, 1] = xy[:, :, 0], xy[:, :, 1], y[:, None]
        self.patch(P)
    def trim(self, path, prof):
        """Moulding along a line in the wall [(u,y)] that runs up on the left, over the head and down on the right; outline [(away from the opening, o)]."""
        path = np.asarray(path, float); d = np.diff(path, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
        n = np.stack([-d[:, 1], d[:, 0]], 1); m = np.zeros_like(path); m[0], m[-1] = n[0], n[-1]
        for i in range(1, len(path) - 1): m[i] = (n[i - 1] + n[i]) / max(0.35, 1 + float(n[i - 1] @ n[i]))
        P = np.zeros((len(prof), len(path), 3))
        for i, (a, o) in enumerate(prof): P[i, :, :2] = path + a * m; P[i, :, 2] = o
        self.patch(P)
    def quad(self, a, b, c, d): self.patch([[a, b], [d, c]])
    def cells(self, a, b, c, d, size=0.7):
        a, b, c, d = map(lambda q: np.array(q, float), (a, b, c, d)); n = max(1, round(np.linalg.norm(b - a) / size)); m = max(1, round(np.linalg.norm(d - a) / size))
        u = np.linspace(0, 1, n + 1)[None, :, None]; v = np.linspace(0, 1, m + 1)[:, None, None]; self.patch((a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v)
    def face(self, u0, u1, y0, y1, o): self.quad((u0, y0, o), (u1, y0, o), (u1, y1, o), (u0, y1, o))
    def block(self, u0, u1, y0, y1, o0, o1, b=0.004, top=True, bottom=True, back=False):
        """Box with rounded edges, open at the back."""
        if self.lod < 2: b = 0
        if b:
            k = 0.29 * b
            path = [(u0, o0), (u0, o1 - b), (u0 + k, o1 - k), (u0 + b, o1), (u1 - b, o1), (u1 - k, o1 - k), (u1, o1 - b), (u1, o0)]
            prof = ([(-b, y0), (-k, y0 + k)] if bottom else []) + [(0, y0 + (b if bottom else 0)), (0, y1 - (b if top else 0))] + ([(-k, y1 - k), (-b, y1)] if top else [])
        else: path = [(u0, o0), (u0, o1), (u1, o1), (u1, o0)]; prof = [(0, y0), (0, y1)]
        self.sweep(path, prof)
        if top: self.quad((u0 + b, y1, o1 - b), (u1 - b, y1, o1 - b), (u1 - b, y1, o0), (u0 + b, y1, o0))
        if bottom: self.quad((u0 + b, y0, o0), (u1 - b, y0, o0), (u1 - b, y0, o1 - b), (u0 + b, y0, o1 - b))
        if back: self.quad((u1, y0, o0), (u0, y0, o0), (u0, y1, o0), (u1, y1, o0))
    def panel(self, u0, u1, y0, y1, o, w=0.05, deep=0.02):
        """Flat field with a sunken panel."""
        if self.lod < 2 or min(u1 - u0, y1 - y0) < 2.6 * w: return self.face(u0, u1, y0, y1, o)
        a = [(u0, y0), (u0, y1), (u1, y1), (u1, y0), (u0, y0)]
        rows = []
        for inset, dz in [(0, 0), (w, 0), (w + 0.006, -0.004), (w + 0.018, -deep * 0.55), (w + 0.03, -deep)]:
            rows.append([(u + (inset if u == u0 else -inset), y + (inset if y == y0 else -inset), o + dz) for u, y in a])
        self.patch(rows[::-1])
        i = w + 0.03; self.face(u0 + i, u1 - i, y0 + i, y1 - i, o - deep)
    def lathe(self, u, o, prof, n=24, half=False, flutes=0, deep=0.0):
        """Turned shape. prof [(r, y)] from below. Flutes: hollows round the shaft."""
        n = {2: max(5, round(n * self.turn)), 1: max(8, n // 3), 0: 6}[self.lod] if not (flutes and self.lod == 2) else flutes * 4
        A = np.pi / 2 if half else np.pi; a = np.linspace(-A, A, n + 1); r = np.array([p[0] for p in prof])[:, None]; y = np.array([p[1] for p in prof])
        k = np.zeros(n + 1)
        if flutes and self.lod == 2: k = np.array([0, 0.75, 1, 0.75] * flutes + [0])[: n + 1] * deep
        R = r - k[None] * (r > 1e-4); P = np.zeros((len(prof), n + 1, 3)); P[:, :, 0] = u + R * np.sin(a); P[:, :, 2] = o + R * np.cos(a); P[:, :, 1] = y[:, None]
        self.patch(P)
    def console(self, u, w, line, wall, edge=0.006):
        """Scroll bracket: side view `line` [(o,y)] from below to above, `w` wide, flat on the wall at o = wall."""
        line = np.asarray(line, float); u0, u1 = u - w / 2, u + w / 2
        if self.lod < 2: edge = 0
        cols = [(u0, -edge), (u0 + edge, 0), (u0 + w * 0.3, 0), (u0 + w * 0.36, -edge * 1.6), (u1 - w * 0.36, -edge * 1.6), (u1 - w * 0.3, 0), (u1 - edge, 0), (u1, -edge)] if edge else [(u0, 0), (u1, 0)]
        self.patch([[(cu, y, o + d) for cu, d in cols] for o, y in line])
        self.patch([[(u0, y, wall), (u0, y, o - edge)] for o, y in line]); self.patch([[(u1, y, o - edge), (u1, y, wall)] for o, y in line])

    def capital(self, u, y0, y1, o, r, half=False, rich=True):
        """Corinthian: bell, two rows of leaves that curl, four scrolls, hollow slab."""
        h = y1 - y0; slab = h * 0.13; R = r * 1.62
        self.lathe(u, o, [(r * 1.0, y0), (r * 1.14, y0 + h * 0.02), (r * 1.14, y0 + h * 0.055), (r * 0.98, y0 + h * 0.08), (r * 0.98, y0 + h * 0.45), (r * 1.06, y0 + h * 0.7), (r * 1.34, y1 - slab)], 16, half)
        # slab with hollow sides
        side, pts = R / 1.12, []
        for k in range(3 if half else 4):
            t = np.linspace(-1, 1, 7 if self.lod == 2 else 2)[:-1]
            for q in t:
                d = side * (1 - 0.13 * (1 - q * q) * (self.lod == 2)); a = -np.pi / 2 + k * np.pi / 2
                pts.append((q * side, d, a))
        ring = []
        for q, d, a in pts: ring.append((u + d * np.sin(a) + q * np.cos(a), o + d * np.cos(a) - q * np.sin(a)))
        ring.append(ring[0] if not half else (u + side, o - side))
        c = np.array(ring); mid = np.array([u, o]); ys = [(0.9, y1 - slab), (0.97, y1 - slab * 0.55), (0.94, y1 - slab * 0.5), (1.0, y1 - slab * 0.2), (1.0, y1)]
        P = np.zeros((len(ys) + 2, len(c), 3)); ys = [(0.5, y1 - slab)] + ys + [(0.05, y1)]
        for i, (k, y) in enumerate(ys): q = mid + (c - mid) * k; P[i, :, 0], P[i, :, 2], P[i, :, 1] = q[:, 0], q[:, 1], y
        self.patch(P)
        if self.lod < 2 or not rich: return
        for tier, (base, tall, count, turn, wide) in enumerate([(0.06, 0.40, 8, 0.5, 0.40), (0.10, 0.66, 8, 0.0, 0.40)]):
            for i in range(count):
                a = 2 * np.pi * (i + turn) / count
                a = (a + np.pi) % (2 * np.pi) - np.pi
                if half and abs(a) > 1.75: continue
                line = [(0.00, 0.0, 0.62), (0.015, 0.22, 0.95), (0.02, 0.42, 0.78), (0.045, 0.60, 1.05), (0.07, 0.76, 0.82), (0.15, 0.93, 0.86), (0.24, 1.0, 0.62), (0.32, 0.95, 0.42), (0.33, 0.86, 0.12)]
                across, hollow = ([-1, -0.45, 0, 0.45, 1], [-0.09, 0.05, 0.015, 0.05, -0.09])
                if rich == 2:   # near the eye: lobes along the edge, a rib in the middle
                    q = np.linspace(0, len(line) - 1, 17); line = [tuple(np.interp(z, range(len(line)), [w[c] for w in line]) * (1 if c < 2 else [1.0, 1.16, 1.1, 0.84][e % 4]) for c in range(3)) for e, z in enumerate(q)]
                    across, hollow = ([-1, -0.72, -0.4, -0.12, 0, 0.12, 0.4, 0.72, 1], [-0.13, -0.01, 0.055, 0.01, 0.05, 0.01, 0.055, -0.01, -0.13])
                P = np.zeros((len(line), len(across), 3))
                for m, (out, up, wd) in enumerate(line):
                    for n, t in enumerate(across):
                        rr = r * (1.0 + 0.04 * tier + out * 1.25) + r * hollow[n] * (1 if up < 0.94 or out < 0.2 else 0.35); ang = a + t * wd * wide * 0.98 / (1 + out)
                        P[m, n] = (u + rr * np.sin(ang), y0 + h * base + (h * tall - h * base) * up - (abs(t) * h * 0.02 if out > 0.06 else 0), o + rr * np.cos(ang))
                self.patch(P)
        for k in range(4):
            a = -3 * np.pi / 4 + k * np.pi / 2 if not half else (-np.pi / 4 if k == 0 else np.pi / 4)
            if half and k > 1: continue
            d = np.array([np.sin(a), np.cos(a)]); s = np.array([np.cos(a), -np.sin(a)]); line = [(r * 1.0, y0 + h * 0.52), (r * 1.08, y0 + h * 0.66), (r * 1.3, y0 + h * 0.8)]
            c0, y_c, q = r * 1.52, y0 + h * 0.755, h * 0.095
            for i in range(22 if rich == 2 else 11): z = i * (0.5 if rich == 2 else 1); t = 2.4 - z * 0.62; rr = q * (1 - z * 0.075); line.append((c0 + rr * np.cos(t), y_c + rr * np.sin(t)))
            P = np.zeros((len(line), 4, 3))
            for i, (rd, y) in enumerate(line):
                for j, (w, dd) in enumerate([(-0.034, -0.004), (-0.022, 0.004), (0.022, 0.004), (0.034, -0.004)]):
                    q2 = np.array([u, o]) + d * (rd + dd) + s * w * (1 if i < 12 else 1.25); P[i, j] = (q2[0], y, q2[1])
            self.patch(P); self.patch(P[:, ::-1] * 1.0)

    # ---------- out ----------
    def mesh(self, stuff, place, mirror, density, atlas, margin=3):
        """One mesh of all patches of a stuff: corners, faces, normals, uv in metres, uv2 (rectangles set by `pack`)."""
        V, F, N, U, U2, C, base = [], [], [], [], [], [], 0
        for it in [q for q in self.items if q[0] == stuff]:
            _, P, a, b, col, _ = it; m, n, _ = P.shape; rect = self.rects[id(it)]
            dj, di = np.diff(P, axis=1), np.diff(P, axis=0)
            f = 0.5 * np.cross(P[1:, 1:] - P[:-1, :-1], P[1:, :-1] - P[:-1, 1:]); area = np.linalg.norm(f, axis=2); unit = f / np.maximum(area, 1e-12)[..., None]
            pad = np.zeros((m + 1, n + 1, 3)); pad[1:-1, 1:-1] = f; upad = np.zeros((m + 1, n + 1, 3)); upad[1:-1, 1:-1] = unit
            corner = []
            for (ci, cj) in [(0, 0), (0, 1), (1, 1), (1, 0)]:
                s = np.zeros((m - 1, n - 1, 3))
                for (ai, aj) in [(0, 0), (0, 1), (1, 0), (1, 1)]:
                    q = pad[ci + ai:ci + ai + m - 1, cj + aj:cj + aj + n - 1]; w = upad[ci + ai:ci + ai + m - 1, cj + aj:cj + aj + n - 1]
                    s += q * ((w * unit).sum(2) > 0.74)[..., None]
                corner.append(s / np.maximum(np.linalg.norm(s, axis=2), 1e-12)[..., None])
            good = area > 1e-10
            ii, jj = np.nonzero(good)
            idx = lambda x, y: base + x * n + y
            quad = np.stack([idx(ii, jj), idx(ii, jj + 1), idx(ii + 1, jj + 1), idx(ii + 1, jj)], 1)
            nor = np.stack([corner[k][ii, jj] for k in range(4)], 1)
            ua, ub = np.meshgrid(a, b); uv = np.stack([ua, ub], 2).reshape(-1, 2)
            uv1 = uv + (P[0, 0, 0], P[0, 0, 1])
            x, y, sx, sy, turn = rect; q = uv / (a[-1], b[-1])
            if turn: q = q[:, ::-1]
            uv2 = np.stack([x + q[:, 0] * sx, y + q[:, 1] * sy], 1) / atlas
            if mirror: quad = quad[:, ::-1]; nor = nor[:, ::-1]
            V.append(place(P.reshape(-1, 3))); F.append(quad); N.append(nor.reshape(-1, 3)); U.append(uv1); U2.append(uv2); C.append(np.tile(col, (m * n, 1))); base += m * n
        if not V: return None
        n = np.concatenate(N); zero = place(np.zeros((1, 3)))
        return dict(v=np.concatenate(V), f=np.concatenate(F), n=place(n) - zero, uv=np.concatenate(U), uv2=np.concatenate(U2), c=np.concatenate(C))
    def pack(self, density, atlas, margin=3):
        """Shelves, tallest first. `density(height above the road)` gives texels a metre. Scales all down when it does not fit."""
        scale = 1.0
        while True:
            boxes = []
            for it in self.items:
                _, P, a, b, _, own = it; d = (own or density(P[..., 1].mean())) * scale; w, h = max(1.0, a[-1] * d), max(1.0, b[-1] * d); limit = atlas - 2 * margin
                turn = h > w; w, h = (h, w) if turn else (w, h); boxes.append((min(w, limit), min(h, limit), turn, id(it)))
            boxes.sort(key=lambda q: -q[1]); x = y = margin; shelf = 0; rects = {}; ok = True
            for w, h, turn, key in boxes:
                if x + w + margin > atlas: x = margin; y += np.ceil(shelf) + margin; shelf = 0
                if y + h + margin > atlas: ok = False; break
                rects[key] = (x, y, w, h, turn); x += np.ceil(w) + margin; shelf = max(shelf, h)
            if ok: self.rects = rects; return scale
            scale *= 0.94
