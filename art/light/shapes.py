"""Builds meshes from the parts a foundry knows: boxes with rounded edges, turned columns, drawn mouldings, bent pipes.
Every part brings its normals, a plain UV in metres and a chart for the light map. No Blender in here, only numpy."""
import math
import numpy as np


class Shapes:
    """Collects parts. `frame` puts them in place: origin and three axes (along the front, out to the street, up)."""

    def __init__(self):
        self.v, self.n, self.uv, self.lm, self.f, self.mat, self.charts, self.fchart = [], [], [], [], [], [], [], []
        self.count = 0
        self.origin, self.axes = np.zeros(3), np.eye(3)
        self.density = 1.0
        self.plain = False  # for houses that nobody comes close to: no rounded edges, half the segments

    def frame(self, origin, along, out):
        self.origin = np.array(origin, float)
        self.axes = np.array([along, out, (0, 0, 1)], float)

    def add(self, v, n, uv, lm, faces, size, mat):
        """`lm` and `size` in metres: where each point lies in its chart and how large the chart is."""
        v, n = np.asarray(v, float) @ self.axes + self.origin, np.asarray(n, float) @ self.axes
        pos, nor = v, n
        self.v.append(v)
        self.n.append(n)
        self.uv.append(np.asarray(uv, float))
        self.lm.append(np.asarray(lm, float))
        chart = len(self.charts)
        self.charts.append((max(size[0], 0.004), max(size[1], 0.004), self.density))
        for face in faces:
            g = [i + self.count for i in face]
            # A face looks where its normals look, whichever way its corners were given.
            m = np.cross(pos[face[1]] - pos[face[0]], pos[face[2]] - pos[face[0]]) + np.cross(pos[face[-2]] - pos[face[0]], pos[face[-1]] - pos[face[0]])
            self.f.append(g[::-1] if m @ sum(nor[i] for i in face) < 0 else g)
            self.mat.append(mat)
            self.fchart.append(chart)
        self.count += len(v)

    # ---------- parts ----------

    def box(self, lo, hi, mat, bevel=0.006, skip=''):
        """`skip`: sides nobody sees, of 'x X y Y z Z' (small the lower one)."""
        lo, hi = np.array(lo, float), np.array(hi, float)
        if self.plain:
            bevel = 0
        b = min(bevel, float((hi - lo).min()) * 0.45)
        for axis in range(3):
            for s in (0, 1):
                if 'xyz'[axis].upper() * s + 'xyz'[axis] * (1 - s) in skip:
                    continue
                p, q = (axis + 1) % 3, (axis + 2) % 3
                w, h = hi[p] - lo[p], hi[q] - lo[q]
                pts, nor, uv, lm = [], [], [], []
                normal = np.zeros(3)
                normal[axis] = 1 if s else -1
                if bevel <= 0:
                    for i, j in ((0, 0), (w, 0), (w, h), (0, h)):
                        c = np.zeros(3)
                        c[p], c[q], c[axis] = lo[p] + i, lo[q] + j, hi[axis] if s else lo[axis]
                        pts.append(c)
                        nor.append(normal)
                        uv.append((c[p], c[q]))
                        lm.append((i, j))
                    self.add(pts, nor, uv, lm, [[0, 1, 2, 3] if s else [3, 2, 1, 0]], (w, h), mat)
                    continue
                # The flat side, and round it a rim that bends half way to the neighbours.
                ring = [(b, b), (w - b, b), (w - b, h - b), (b, h - b)]
                outer = [(b * .3, b * .3), (w - b * .3, b * .3), (w - b * .3, h - b * .3), (b * .3, h - b * .3)]
                for k, (i, j) in enumerate(ring + outer):
                    c = np.zeros(3)
                    c[p], c[q] = lo[p] + i, lo[q] + j
                    c[axis] = hi[axis] if s else lo[axis]
                    m = normal.copy()
                    if k >= 4:
                        c[axis] += (-b * .3) if s else (b * .3)
                        m[p] += -0.7 if k in (4, 7) else 0.7
                        m[q] += -0.7 if k in (4, 5) else 0.7
                        m /= np.linalg.norm(m)
                    pts.append(c)
                    nor.append(m)
                    uv.append((c[p] if axis != 0 else c[1], c[q]) if axis != 1 else (c[0], c[2]))
                    lm.append((i, j))
                faces = [[0, 1, 2, 3]] + [[4 + k, 4 + (k + 1) % 4, (k + 1) % 4, k] for k in range(4)]
                if not s:
                    faces = [g[::-1] for g in faces]
                self.add(pts, nor, uv, lm, faces, (w, h), mat)

    @staticmethod
    def _smooth(profile, sharp=0.75):
        """Points of a line with their normals (to the right of the way), doubled where it has an edge."""
        p = np.asarray(profile, float)
        d = np.diff(p, axis=0)
        length = np.hypot(d[:, 0], d[:, 1])
        keep = length > 1e-7
        d, length = d[keep] / length[keep][:, None], length[keep]
        p = np.vstack([p[:-1][keep], p[-1:]])
        side = np.stack([d[:, 1], -d[:, 0]], 1)
        out = [(p[0], side[0], 0.0)]
        gone, runs, run = 0.0, [], [0]
        for i in range(1, len(p) - 1):
            gone += length[i - 1]
            if d[i - 1] @ d[i] > sharp:
                m = side[i - 1] + side[i]
                out.append((p[i], m / np.linalg.norm(m), gone))
                run.append(len(out) - 1)
            else:
                out.append((p[i], side[i - 1], gone))
                run.append(len(out) - 1)
                runs.append(run)
                out.append((p[i], side[i], gone))
                run = [len(out) - 1]
        gone += length[-1]
        out.append((p[-1], side[-1], gone))
        run.append(len(out) - 1)
        runs.append(run)
        return out, runs, gone

    def lathe(self, at, profile, mat, seg=20, start=0.0, turn=2 * math.pi, flutes=0, deep=0.0):
        """`profile`: (radius, height) from below. `at`: the foot. `start`, `turn`: a part of the round only, 0 is along the front, a quarter out."""
        if self.plain:
            seg, flutes = max(6, seg // 3 if seg > 24 else seg // 2), 0
        pts, runs, tall = self._smooth(profile)
        full = abs(turn - 2 * math.pi) < 1e-6
        n = seg + 1
        v, nor, uv, lm = [], [], [], []
        widest = max(r for (r, _), _, _ in pts)
        for (r, z), (nr, nz), gone in pts:
            for k in range(n):
                a = start + turn * k / seg
                c, s = math.cos(a), math.sin(a)
                rr = r
                if flutes:
                    rr = r - deep * (0.5 - 0.5 * math.cos(a * flutes)) ** 0.7
                v.append((at[0] + rr * c, at[1] + rr * s, at[2] + z))
                nor.append((nr * c, nr * s, nz))
                uv.append((widest * a, z))
                lm.append((widest * turn * k / seg, gone))
        faces = []
        for run in runs:
            for i, j in zip(run[:-1], run[1:]):
                for k in range(seg):
                    faces.append([i * n + k, i * n + k + 1, j * n + k + 1, j * n + k])
        del full
        self.add(v, nor, uv, lm, faces, (widest * turn, tall), mat)

    def drawn(self, u0, u1, profile, mat, ends=True):
        """A moulding along the front. `profile`: (out, up) points, from above and outside to below, so that its right side is the outside."""
        pts, runs, tall = self._smooth(profile)
        cuts = max(1, int((u1 - u0) / 1.2))
        n = cuts + 1
        v, nor, uv, lm = [], [], [], []
        for (d, z), (nd, nz), gone in pts:
            for k in range(n):
                u = u0 + (u1 - u0) * k / cuts
                v.append((u, d, z))
                nor.append((0, -nd, -nz))  # the way goes down, so its right side is the wall
                uv.append((u, gone))
                lm.append((u - u0, gone))
        faces = []
        for run in runs:
            for i, j in zip(run[:-1], run[1:]):
                for k in range(cuts):
                    faces.append([i * n + k, j * n + k, j * n + k + 1, i * n + k + 1])
        self.add(v, nor, uv, lm, faces, (u1 - u0, tall), mat)
        if ends:
            p = np.asarray(profile, float)
            lo = p.min(0)
            back = lo[0]
            line = [tuple(q) for q in p]
            for u, s in ((u0, -1), (u1, 1)):
                # A fan of strips to the wall: right for every moulding that never turns back under itself.
                v = [(u, d, z) for d, z in line] + [(u, back, z) for _, z in line]
                m = len(line)
                faces = [[i, i + 1, m + i + 1, m + i] for i in range(m - 1)]
                if s > 0:
                    faces = [g[::-1] for g in faces]
                self.add(v, [(s, 0, 0)] * len(v), [(d, z) for _, d, z in v], [(d - back, z - lo[1]) for _, d, z in v], faces, tuple(p.max(0) - lo), mat)

    def pipe(self, path, radius, mat, seg=10):
        """A round bar along a line of points. `radius`: one number or one for each point."""
        p = np.asarray(path, float)
        r = np.full(len(p), radius, float) if np.isscalar(radius) else np.asarray(radius, float)
        d = np.gradient(p, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None]
        side = np.cross(d[0], (0, 0, 1) if abs(d[0][2]) < 0.9 else (1, 0, 0))
        v, nor, uv, lm = [], [], [], []
        gone = 0.0
        n = seg + 1
        for i in range(len(p)):
            if i:
                gone += float(np.linalg.norm(p[i] - p[i - 1]))
            side = side - d[i] * (side @ d[i])
            side /= np.linalg.norm(side)
            other = np.cross(d[i], side)
            for k in range(n):
                a = 2 * math.pi * k / seg
                m = side * math.cos(a) + other * math.sin(a)
                v.append(p[i] + m * r[i])
                nor.append(m)
                uv.append((r.max() * a, gone))
                lm.append((r.max() * a, gone))
        faces = [[i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k] for i in range(len(p) - 1) for k in range(seg)]
        self.add(v, nor, uv, lm, faces, (2 * math.pi * r.max(), gone), mat)

    def sheet(self, grid, mat):
        """A piece of ground or cloth: points in rows and columns, seen from the side where (column x row) points."""
        g = np.asarray(grid, float)
        rows, cols, _ = g.shape
        du, dv = np.gradient(g, axis=1), np.gradient(g, axis=0)
        nor = np.cross(du, dv)
        nor /= np.linalg.norm(nor, axis=2)[..., None]
        su = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g[0], axis=0), axis=1))])
        sv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(g[:, 0], axis=0), axis=1))])
        lm = np.stack(np.meshgrid(su, sv), 2)
        faces = [[r * cols + c, r * cols + c + 1, (r + 1) * cols + c + 1, (r + 1) * cols + c] for r in range(rows - 1) for c in range(cols - 1)]
        self.add(g.reshape(-1, 3), nor.reshape(-1, 3), lm.reshape(-1, 2), lm.reshape(-1, 2), faces, (su[-1], sv[-1]), mat)

    # ---------- the light map ----------

    def pack(self, size, gap=3):
        """Lays all charts into one square of `size` texels. Gives the texels for one metre, and the places in 0..1."""
        w = np.array([c[0] * c[2] for c in self.charts])
        h = np.array([c[1] * c[2] for c in self.charts])
        turned = h > w
        w2, h2 = np.where(turned, h, w), np.where(turned, w, h)
        order = np.argsort(-h2)

        def lay(k):
            place = np.zeros((len(w), 2))
            x = y = row = gap
            tw, th = np.ceil(w2 * k).astype(int) + 1, np.ceil(h2 * k).astype(int) + 1
            if tw.max() > size - 2 * gap:
                return None
            y = x = gap
            row = 0
            for i in order:
                if x + tw[i] + gap > size:
                    x = gap
                    y += row + gap
                    row = 0
                if y + th[i] + gap > size:
                    return None
                place[i] = (x + 0.5, y + 0.5)
                x += tw[i] + gap
                row = max(row, th[i])
            return place

        lo, hi = 0.5, 400.0
        for _ in range(22):
            mid = math.sqrt(lo * hi)
            if lay(mid) is None:
                hi = mid
            else:
                lo = mid
        place, k = lay(lo), lo
        uv = []
        chart_of = np.concatenate([np.full(len(l), i) for i, l in enumerate(self.lm)])
        lm = np.vstack(self.lm)
        d = np.array([c[2] for c in self.charts])[chart_of]
        t = turned[chart_of]
        a = np.where(t, lm[:, 1], lm[:, 0]) * d * k + place[chart_of, 0]
        b = np.where(t, lm[:, 0], lm[:, 1]) * d * k + place[chart_of, 1]
        uv = np.stack([a, b], 1) / size
        return k, uv

    def arrays(self):
        return np.vstack(self.v), np.vstack(self.n), np.vstack(self.uv), self.f, np.array(self.mat)
