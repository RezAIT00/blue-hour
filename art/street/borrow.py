"""The coarse version of a front takes its light from the light map of the fine one: every coarse face reads the spot of the fine front that lies nearest and looks the same way.
Without this the far model reads the map with places of its own, black and sky-blue slabs (O1, 27 Dec 05:56). Used by build.py. Owner: O3."""
import numpy as np
from scipy.spatial import cKDTree

def samples(m, step=0.35):
    q = m['v'][m['f']]; uv = m['uv2'][m['f']]; n = m['n'].reshape(-1, 4, 3).mean(1); a = np.linalg.norm(q[:, 1] - q[:, 0], axis=1); b = np.linalg.norm(q[:, 3] - q[:, 0], axis=1)
    na, nb = np.clip(np.ceil(a / step), 1, 40).astype(int), np.clip(np.ceil(b / step), 1, 40).astype(int); P, U, N = [], [], []
    for i, j in np.unique(np.c_[na, nb], axis=0):
        s = np.nonzero((na == i) & (nb == j))[0]
        for x in (np.arange(i) + 0.5) / i:
            for y in (np.arange(j) + 0.5) / j:
                w = np.array([(1 - x) * (1 - y), x * (1 - y), x * y, (1 - x) * y])[None, :, None]; P.append((q[s] * w).sum(1)); U.append((uv[s] * w).sum(1)); N.append(n[s])
    return np.concatenate(P), np.concatenate(U), np.concatenate(N)

def borrow(far, near, size=2048, cut=0.9):
    """`far` with uv2 out of the map of `near`. Faces are cut to about a metre, so that light still falls off along them. Where all four corners find their spots side by side in the map,
    as far from each other as on the wall, each keeps its own and the light runs smoothly over the face; else the whole face reads the one spot at its middle, so that none runs over the gaps."""
    P, U, N = samples(near, 0.1); V, F, NN, UV, C = [], [], [], [], []; base = 0
    # What lies behind something else of the front there, a joint between two blocks, the wall behind a leaf, is dark and nobody sees it from afar: the outermost surface goes first.
    cell = np.floor(np.c_[P[:, 1], P[:, 2]] / 0.17).astype(int); cell -= cell.min(0); key = cell[:, 0] * (cell[:, 1].max() + 1) + cell[:, 1]; front = N[:, 0] < -0.3; best = np.full(key.max() + 1, np.inf)
    np.minimum.at(best, key[front], P[front, 0]); behind = np.clip(P[:, 0] - best[key], 0, 0.055) * 5; behind[~np.isfinite(behind)] = 0
    tree = cKDTree(np.c_[P, N * 0.35, behind]); ask = lambda p, n: tree.query(np.c_[p, n * 0.35, np.zeros(len(p))])[1]
    q, uv, c, n = far['v'][far['f']], far['uv'][far['f']], far['c'][far['f']], far['n'].reshape(-1, 4, 3)
    la = np.linalg.norm(q[:, 1] - q[:, 0], axis=1); lb = np.linalg.norm(q[:, 3] - q[:, 0], axis=1)
    for f in range(len(q)):
        i, j = int(np.clip(np.ceil(la[f] / cut), 1, 18)), int(np.clip(np.ceil(lb[f] / cut), 1, 18))
        for x in range(i):
            for y in range(j):
                g = [(x / i, y / j), ((x + 1) / i, y / j), ((x + 1) / i, (y + 1) / j), (x / i, (y + 1) / j)]; w = np.array([[(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t] for s, t in g])
                V.append(w @ q[f]); NN.append(w @ n[f]); UV.append(w @ uv[f]); C.append(w @ c[f]); F.append(np.arange(4) + base); base += 4
    V, NN = np.array(V), np.array(NN); mid, nm = V.mean(1), NN.mean(1); nm /= np.maximum(np.linalg.norm(nm, axis=1), 1e-9)[:, None]
    k = ask(mid, nm); U2 = np.repeat(U[k][:, None], 4, 1)
    # Corners, taken a little inwards, away from the seams.
    inner = V + (mid[:, None] - V) * 0.12; own = np.stack([U[ask(inner[:, e], nm)] for e in range(4)], 1)
    smooth = np.ones(len(V), bool)
    for a, b in [(0, 1), (1, 2), (2, 3), (3, 0), (0, 2), (1, 3)]:
        wall, spot = np.linalg.norm(inner[:, a] - inner[:, b], axis=1), np.linalg.norm(own[:, a] - own[:, b], axis=1) * size; smooth &= spot < wall * 75 + 10
    smooth &= np.linalg.norm(own.mean(1) - U[k], axis=1) * size < 24
    U2[smooth] = own[smooth]
    print('  borrowed', len(V), 'faces from', len(q), '; smooth %.0f%%' % (100 * smooth.mean()))
    return dict(v=V.reshape(-1, 3), f=np.array(F), n=NN.reshape(-1, 3), uv=np.array(UV).reshape(-1, 2), uv2=U2.reshape(-1, 2), c=np.array(C).reshape(-1, 3))
