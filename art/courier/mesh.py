"""Meshes as arrays: subdivision, smoothing, topology, and the solids of the machine (lathes, sweeps, rounded boxes). O4."""
import numpy as np
from scipy.sparse import csr_matrix, coo_matrix, diags


def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def quad_edges(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]]); k = np.sort(e, 1); u, inv, n = np.unique(k, axis=0, return_inverse=True, return_counts=True)
    return u, inv.reshape(4, -1).T, n


def subdivide(f, nv):
    """Catmull-Clark on quads. Returns new quads and the sparse matrix that makes the new points (or weights, or anything) from the old ones."""
    e, fe, cnt = quad_edges(f); ne, nf = len(e), len(f)
    Fm = csr_matrix((np.full(nf * 4, .25), (np.repeat(np.arange(nf), 4), f.ravel())), (nf, nv))
    ef = csr_matrix((np.ones(nf * 4), (fe.ravel(), np.repeat(np.arange(nf), 4))), (ne, nf))
    mid = csr_matrix((np.full(ne * 2, .5), (np.repeat(np.arange(ne), 2), e.ravel())), (ne, nv))
    inner = cnt == 2
    Em = diags(np.where(inner, .5, 1.)) @ mid + diags(np.where(inner, .25, 0.)) @ (ef @ Fm)
    val = np.bincount(e.ravel(), minlength=nv).astype(float); border = np.zeros(nv, bool); border[e[~inner].ravel()] = True
    vf = csr_matrix((np.ones(nf * 4), (f.ravel(), np.repeat(np.arange(nf), 4))), (nv, nf)); ve = csr_matrix((np.ones(ne * 2), (e.ravel(), np.repeat(np.arange(ne), 2))), (nv, ne))
    n = np.maximum(val, 1); fn = np.maximum(np.asarray(vf.sum(1)).ravel(), 1)
    Vin = diags(1 / n / fn) @ vf @ Fm + diags(2 / n / n) @ ve @ mid + diags((n - 3) / n)
    be = e[~inner]; vb = csr_matrix((np.ones(len(be) * 2), (np.r_[be[:, 0], be[:, 1]], np.r_[be[:, 1], be[:, 0]])), (nv, nv))
    Vbo = diags(np.full(nv, .75)) + vb * .125
    Vm = diags((~border & (val > 0)).astype(float)) @ Vin + diags((border & (val > 0)).astype(float)) @ Vbo + diags((val == 0).astype(float))
    from scipy.sparse import vstack
    S = vstack([Vm, Em, Fm]).tocsr(); a, b = nv, nv + ne
    q = np.concatenate([np.stack([f[:, i], a + fe[:, i], b + np.arange(nf), a + fe[:, (i + 3) % 4]], 1) for i in range(4)])
    return q, S


def compact(f, nv):
    """Drops unused points. Returns faces and the old index of every new point."""
    used = np.unique(f); new = np.full(nv, -1); new[used] = np.arange(len(used)); return new[f], used


def tris(q, alternate=True):
    if not alternate: return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    odd = (np.arange(len(q)) % 2).astype(bool); a, b = q[~odd], q[odd]
    return np.concatenate([a[:, [0, 1, 2]], a[:, [0, 2, 3]], b[:, [0, 1, 3]], b[:, [1, 2, 3]]])


def adjacency(f, n):
    e = np.concatenate([f[:, [i, (i + 1) % f.shape[1]]] for i in range(f.shape[1])]); a = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); a.data[:] = 1; return a


def smooth(x, f, times, amount=.5, hold=None):
    A = adjacency(f, len(x)); P = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A; x = x.copy()
    for _ in range(times):
        d = (P @ x - x) * amount
        if hold is not None: d *= (1 - hold)[:, None]
        x += d
    return x


def topology(tri):
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); far = np.concatenate([tri[:, 2], tri[:, 0], tri[:, 1]]); key = np.sort(e, 1); o = np.lexsort((key[:, 1], key[:, 0])); k = key[o]
    new = np.r_[True, np.any(k[1:] != k[:-1], 1)]; start = np.flatnonzero(new); cnt = np.diff(np.r_[start, len(k)]); two = start[cnt == 2]; i, j = o[two], o[two + 1]
    return k[start], np.stack([e[i, 0], e[i, 1], far[i], far[j]], 1), k[start][cnt == 1]


def loops(border):
    """Chains the border edges to closed rings of points."""
    nx = {}
    for a, b in border: nx.setdefault(a, []).append(b); nx.setdefault(b, []).append(a)
    out, seen = [], set()
    for s in nx:
        if s in seen: continue
        ring, prev, cur = [s], None, s; seen.add(s)
        while True:
            c = [k for k in nx[cur] if k != prev and (k not in seen)]
            if not c: break
            prev, cur = cur, c[0]; seen.add(cur); ring.append(cur)
        out.append(np.array(ring))
    return out
