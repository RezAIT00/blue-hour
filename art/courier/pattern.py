"""From a surface to pattern pieces: even triangles, clean cuts along seams, flat pieces in metres, packed into one sheet. O4."""
import ctypes as C, os
import numpy as np
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from look import OUT
_r = C.CDLL(os.path.join(OUT, 'bin/remesh.dll'), winmode=0)
_p = lambda a, k: a.ctypes.data_as(C.POINTER(k))


def remesh(x, t, L, times=8):
    """Triangles with edges of about L. Returns points, triangles and `carry`, which brings anything on the old points to the new ones."""
    x = np.ascontiguousarray(x, np.float64); t = np.ascontiguousarray(t, np.int32); m = 400000; ox, of, ow, ot, n = np.empty((m, 3)), np.empty(m, np.int32), np.empty((m, 3)), np.empty((m * 2, 3), np.int32), C.c_int()
    k = _r.remesh(len(x), _p(x, C.c_double), len(t), _p(t, C.c_int), C.c_double(L), times, m, _p(ox, C.c_double), _p(of, C.c_int), _p(ow, C.c_double), m * 2, _p(ot, C.c_int), C.byref(n)); assert k > 0, k
    face, w = t[of[:k]], ow[:k].copy(); return ox[:k].copy(), ot[:n.value].astype(np.int64), lambda a: (np.asarray(a)[face] * (w if np.ndim(a) == 1 else w[..., None])).sum(1)


class Piece:
    """Points with everything that hangs on them, triangles with a label. `cut` splits triangles along the zero line of a field."""
    def __init__(s, x, t, **at): s.x, s.t, s.at, s.label = x, t, dict(at), np.zeros(len(t), np.int64)

    def cut(s, field, mask=None, snap=.32):
        f = np.asarray(field, float).copy(); f[f == 0] = 1e-9; f0 = f.copy(); mask = np.ones(len(s.t), bool) if mask is None else mask; t = s.t
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel(); live = np.zeros(len(u), bool); live[inv[np.tile(mask, 3)]] = True
        rim = np.zeros(len(s.x), bool); rim[u[cnt == 1].ravel()] = True; cr = live & (f[u[:, 0]] * f[u[:, 1]] < 0); a, b = u[cr].T; k = f[a] / (f[a] - f[b]); edge_rim = cnt[cr] == 1
        # Points close to the line move onto it, so that no slivers come out.
        near = np.where(k < .5, k, 1 - k); v = np.where(k < .5, a, b); w = np.where(k < .5, b, a); ok = (near < snap) & (~rim[v] | edge_rim); o = np.flatnonzero(ok)[np.argsort(near[ok])]; _, first = np.unique(v[o], return_index=True); o = o[first]; v, w, near = v[o], w[o], near[o][:, None]
        old = {n: q.copy() for n, q in s.at.items()}; x0 = s.x.copy(); s.x[v] += (x0[w] - x0[v]) * near
        for n, q in s.at.items(): q[v] += (old[n][w] - old[n][v]) * (near if q.ndim > 1 else near[:, 0])
        f[v] = 0; cr = live & (f[u[:, 0]] * f[u[:, 1]] < 0); a, b = u[cr].T; k = f[a] / (f[a] - f[b]); new = np.full(len(u), -1); new[cr] = len(s.x) + np.arange(cr.sum())
        s.x = np.concatenate([s.x, s.x[a] + (s.x[b] - s.x[a]) * k[:, None]])
        for n, q in s.at.items(): kk = k[:, None] if q.ndim > 1 else k; s.at[n] = np.concatenate([q, q[a] + (q[b] - q[a]) * kk])
        f = np.concatenate([f, np.zeros(cr.sum())]); m = new[inv].reshape(3, -1).T; n = (m >= 0).sum(1); T, src = [t[n == 0]], [np.flatnonzero(n == 0)]
        for i in range(3):
            j, l = (i + 1) % 3, (i + 2) % 3; q = np.flatnonzero((n == 1) & (m[:, i] >= 0)); A, B, D, M = t[q, i], t[q, j], t[q, l], m[q, i]; T += [np.stack([A, M, D], 1), np.stack([M, B, D], 1)]; src += [q, q]      # one split side
            q = np.flatnonzero((n == 2) & (m[:, i] >= 0) & (m[:, l] >= 0)); A, B, D, M, N = t[q, i], t[q, j], t[q, l], m[q, i], m[q, l]; T += [np.stack([A, M, N], 1), np.stack([M, B, D], 1), np.stack([M, D, N], 1)]; src += [q, q, q]   # corner A alone
        T, src = np.concatenate(T), np.concatenate(src); side = f[T].sum(1); flat = (f[T] == 0).all(1); side = np.where(flat, f0[t[src]].sum(1), side) > 0; lab = s.label[src] * 2 + (mask[src] & side); s.t, s.label = T, lab; return side

    def whole(s):
        """Labels 0..n, one for each connected piece."""
        out = np.zeros(len(s.t), int); k = 0
        for l in np.unique(s.label):
            q = np.flatnonzero(s.label == l); t = s.t[q]; g = csr_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (len(s.x), len(s.x))); _, c = connected_components(g, False); c = c[t[:, 0]]
            for i, n in zip(*np.unique(c, return_counts=True)):
                if n >= 200: out[q[c == i]] = k; k += 1
                else: out[q[c == i]] = -1
        # Crumbs go to the neighbour they share the longest edge with.
        while (out < 0).any():
            e = np.sort(np.concatenate([s.t[:, [0, 1]], s.t[:, [1, 2]], s.t[:, [2, 0]]]), 1); _, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); own = np.tile(out, 3); best = np.full(inv.max() + 1, -1); np.maximum.at(best, inv, own); take = best[inv].reshape(3, -1).max(0); hit = (out < 0) & (take >= 0)
            if not hit.any(): out[out < 0] = 0; break
            out[hit] = take[hit]
        return out


def flatten(x, t, up, times=40):
    """As rigid as cloth: the piece laid flat with the least stretching. `up` grows upwards on the sheet. Metres."""
    a, b, c = x[t[:, 0]], x[t[:, 1]], x[t[:, 2]]; l = np.linalg.norm(b - a, axis=1); ex = (b - a) / l[:, None]; n = np.cross(b - a, c - a); A2 = np.linalg.norm(n, axis=1); ey = np.cross(n / A2[:, None], ex)
    q = np.zeros((len(t), 3, 2)); q[:, 1, 0] = l; q[:, 2, 0] = ((c - a) * ex).sum(1); q[:, 2, 1] = ((c - a) * ey).sum(1); N = len(x)
    # conformal start, two points held
    r = np.arange(len(t)); e = np.stack([q[:, 2] - q[:, 1], q[:, 0] - q[:, 2], q[:, 1] - q[:, 0]], 1) / np.sqrt(A2)[:, None, None]; I, J, V = [], [], []
    for k in range(3): I += [r, r, r + len(t), r + len(t)]; J += [t[:, k], t[:, k] + N, t[:, k], t[:, k] + N]; V += [e[:, k, 0], -e[:, k, 1], e[:, k, 1], e[:, k, 0]]
    M = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (2 * len(t), 2 * N)).tocsc(); i0, i1 = int(np.argmin(up)), int(np.argmax(up)); pins = [i0, i1, i0 + N, i1 + N]; free = np.setdiff1d(np.arange(2 * N), pins); val = np.array([0, 0, 0, np.linalg.norm(x[i1] - x[i0])])
    F = M[:, free]; u = np.zeros(2 * N); u[pins] = val; u[free] = splu((F.T @ F + 1e-12 * coo_matrix((np.ones(len(free)), (np.arange(len(free)),) * 2))).tocsc()).solve(-(F.T @ (M[:, pins] @ val))); u = np.stack([u[:N], u[N:]], 1)
    cot = np.stack([((q[:, (k + 1) % 3] - q[:, k]) * (q[:, (k + 2) % 3] - q[:, k])).sum(1) / A2 for k in range(3)], 1).clip(.02, 20)      # at corner k, for the side across
    I, J, V = [], [], []
    for k in range(3): i, j, w = t[:, (k + 1) % 3], t[:, (k + 2) % 3], cot[:, k]; I += [i, j, i, j]; J += [i, j, j, i]; V += [w, w, -w, -w]
    L = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (N, N)).tocsc(); lu = splu(L + 1e-9 * coo_matrix((np.ones(N), (np.arange(N),) * 2)).tocsc())
    for _ in range(times):
        S = np.zeros((len(t), 2, 2))
        for k in range(3): i, j = (k + 1) % 3, (k + 2) % 3; S += cot[:, k, None, None] * np.einsum('ni,nj->nij', u[t[:, i]] - u[t[:, j]], q[:, i] - q[:, j])
        an = np.arctan2(S[:, 1, 0] - S[:, 0, 1], S[:, 0, 0] + S[:, 1, 1]); R = np.stack([np.cos(an), -np.sin(an), np.sin(an), np.cos(an)], 1).reshape(-1, 2, 2); B = np.zeros((N, 2))
        for k in range(3): i, j = (k + 1) % 3, (k + 2) % 3; d = cot[:, k, None] * np.einsum('nij,nj->ni', R, q[:, i] - q[:, j]); np.add.at(B, t[:, i], d); np.add.at(B, t[:, j], -d)
        u = lu.solve(B)
    g = np.linalg.lstsq(np.c_[u, np.ones(N)], up, rcond=None)[0][:2]; g /= np.linalg.norm(g); u = np.stack([u @ [g[1], -g[0]], u @ g], 1); u -= u.min(0)
    d = u[t]; area = np.cross(d[:, 1] - d[:, 0], d[:, 2] - d[:, 0]) if False else (d[:, 1, 0] - d[:, 0, 0]) * (d[:, 2, 1] - d[:, 0, 1]) - (d[:, 1, 1] - d[:, 0, 1]) * (d[:, 2, 0] - d[:, 0, 0]); return u, area / A2


def pack(sizes, width, gap):
    """Skyline: places boxes (metres) into a strip of this width. Returns corners and the height used."""
    order = np.argsort([-h for w, h in sizes]); sky = [(0., width, 0.)]; at = [None] * len(sizes)
    for i in order:
        w, h = sizes[i][0] + gap, sizes[i][1] + gap; best = None
        for k, (x0, _, _) in enumerate(sky):
            if x0 + w > width + 1e-9: continue
            y = max(yy for xa, xw, yy in sky if xa < x0 + w - 1e-9 and xa + xw > x0 + 1e-9)
            if best is None or y + h < best[0]: best = (y + h, x0, y)
        if best is None: return None, np.inf
        top, x0, y = best; at[i] = (x0 + gap / 2, y + gap / 2); new = []
        for xa, xw, yy in sky:
            l, r = xa, xa + xw
            if r <= x0 or l >= x0 + w: new.append((l, xw, yy)); continue
            if l < x0: new.append((l, x0 - l, yy))
            if r > x0 + w: new.append((x0 + w, r - x0 - w, yy))
        sky = sorted(new + [(x0, w, top)])
    return at, max(y for _, _, y in sky)
