"""No capsule may reach far beyond her while she flies or runs: that would be a hit by nothing. First where a capsule of each bone may be, over every
moment of poses.ts: a grid that says how far each place is outside of her at the worst. Then all capsules of a bone together: cover as much of her as
they can and stay in there. Those of the pack once for each of the three machines. After capsules.py and poses.ts. O4.
python trim.py [--measure | --mend] [--from file] [--fit]     -> src/courier/capsules.json, an entry of the machine has the other two in `or`: [[ax, ay, az, bx, by, bz, r], …]"""
import json, os, sys, time
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.ndimage import map_coordinates
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import capsules as cp, engines, figure as fg, look
from capsules import OUT, sdf
from figure import BONES, IX
AIM, CELL = .0118, .010; ENGINE = {f'{n}{s}' for n in ('turbineCase', 'turbineHot', 'turbineSteel', 'pipe', 'jet') for s in (-1, 1)}
row = lambda c: np.array([*c['a'], *c['b'], c['r']], float)
r4 = lambda v: [round(float(q), 4) for q in v]


def machine(k, pose):
    """The outside of a machine as points: places, weights, normals."""
    rng = np.random.default_rng(k); X, W, N = [], [], []
    for name, mat, x, t, w, *_ in engines.collect(k):
        a = np.cross(x[t[:, 1]] - x[t[:, 0]], x[t[:, 2]] - x[t[:, 0]]); l = np.linalg.norm(a, axis=1); n = max(40, int(l.sum() / 2 * 26000)); f = rng.choice(len(t), n, p=l / l.sum()); u = np.sort(rng.uniform(size=(n, 2)), 1); b = np.column_stack([u[:, 0], u[:, 1] - u[:, 0], 1 - u[:, 1]]); joint = engines.JOINTS[int(w[0, :len(engines.JOINTS)].argmax())]; joint = 'pack' if joint.startswith('wheel') else joint; R, o = pose[joint]; at = np.array(fg.CARRIED[joint]); q = np.zeros((n, len(BONES))); q[:, IX[joint]] = 1
        X.append((np.einsum('ij,ijk->ik', b, x[t[f]]) - at) @ R.T + o); N.append((a[f] / np.maximum(l[f], 1e-12)[:, None]) @ R.T); W.append(q)
    x, w = np.concatenate(X), np.concatenate(W)
    for nz in ('nozzleL', 'nozzleR'):       # the open mouth counts as closed: what stands in it touches nothing before the rim does
        R, o = pose[nz]; q = (x[w[:, IX[nz]] > .5] - o) @ R; y = q[:, 1].min(); wide = np.hypot(*q[q[:, 1] < y + .006][:, [0, 2]].T).max(); n = int(np.pi * wide ** 2 * 26000); r, th = wide * np.sqrt(rng.uniform(size=n)), rng.uniform(size=n) * 2 * np.pi; g = np.zeros((n, len(BONES))); g[:, IX[nz]] = 1; X.append(np.stack([r * np.cos(th), np.full(n, y), r * np.sin(th)], 1) @ R.T + o); N.append(np.tile(-R[:, 1], (n, 1))); W.append(g)
    R, o = pose['pack']; q = (x[w[:, IX['pack']] > .5] - o) @ R
    for side in (-1, 1):                    # and so do the two intakes on top: a lid on the rim, as it leans
        p = q[(np.sign(q[:, 0]) == side) & (np.abs(q[:, 0]) > .05)]; high = p[p[:, 1] > p[:, 1].max() - .035]; c = (high.min(0) + high.max(0)) / 2; at = (np.arctan2(high[:, 2] - c[2], high[:, 0] - c[0]) / (2 * np.pi) * 20).astype(int) % 20; wide = np.hypot(high[:, 0] - c[0], high[:, 2] - c[2]); ring = np.array([max(high[(at == i) & (wide > .8 * wide[at == i].max())], key=lambda v: v[1]) for i in range(20) if (at == i).any()]); m = ring.mean(0); up = np.linalg.svd(ring - m)[2][2]; up *= np.sign(up[1]); wide = np.median(np.linalg.norm(ring - m, axis=1)); n = int(np.pi * wide ** 2 * 26000); e = np.cross(up, [1., 0, 0]); e /= np.linalg.norm(e); f = np.cross(up, e); r, th = wide * np.sqrt(rng.uniform(size=n)), rng.uniform(size=n) * 2 * np.pi; g = np.zeros((n, len(BONES))); g[:, IX['pack']] = 1; X.append((m + (r * np.cos(th))[:, None] * e + (r * np.sin(th))[:, None] * f) @ R.T + o); N.append(np.tile(R @ up, (n, 1))); W.append(g); LIDS.append((k, side, m.round(3), up.round(2), round(float(wide), 3)))
    return map(np.concatenate, (X, W, N))


LIDS = []
def moments(cut):
    J = json.load(open(os.path.join(look.OUT, 'work/poses.json'))); R0 = np.array([cut[b][0] for b in BONES]); o0 = np.array([cut[b][1] for b in BONES]); out = []
    for P in J['poses']:
        if P['name'].startswith('way'): R = Rotation.from_quat(np.array(P['g']).reshape(-1, 4)).as_matrix(); o = np.array(P['p']).reshape(-1, 3); A = R @ R0.transpose(0, 2, 1); out.append((P['name'], R, o, A, o - np.einsum('bij,bj->bi', A, o0)))
    return out


def moved(m, x, w, n): _, R, o, A, t = m; w = w / w.sum(1, keepdims=True); T = np.tensordot(w, A, 1); return np.einsum('nij,nj->ni', T, x) + w @ t, np.einsum('nij,nj->ni', T, n)


def winding(s, x, n, every=3):
    """Winding number over every third point: above a half inside of her, also where the nearest cloth turns its back (neck, under the hem)."""
    o = np.zeros(len(s), np.float32); x, n, s = (q.astype(np.float32) for q in (x[::every], n[::every], s)); xn, xx = (x * n).sum(1), (x * x).sum(1)
    for i in range(0, len(s), 256): q = s[i:i + 256]; d = np.maximum((q * q).sum(1)[:, None] + xx - 2 * q @ x.T, 1e-6); o[i:i + 256] = ((xn - q @ n.T) / (d * np.sqrt(d))).sum(1) * every / 26000 / (4 * np.pi)
    return o


def rough(s, x, n, wide=.03):
    """The same for very many places away from her surface, where it hardly changes: between the points of a lattice."""
    lo = s.min(0) - wide; size = np.ceil((s.max(0) + wide - lo) / wide).astype(int) + 1; g = lo + np.stack(np.meshgrid(*(np.arange(c) for c in size), indexing='ij'), -1).reshape(-1, 3) * wide; near = cKDTree(s).query(g, distance_upper_bound=wide * 1.8)[0] < np.inf; w = np.zeros(len(g), np.float32); w[near] = winding(g[near], x, n, 9); return map_coordinates(w.reshape(size), ((s - lo) / wide).T, order=1, mode='nearest')


# Between sleeve and glove, hem and boot, collar and helmet nothing is modelled, for nobody sees it. What lies this near to her bones there is inside of her.
LIMBS = [(IX[f'farm{s}'], IX[f'hand{s}'], .022) for s in 'LR'] + [(IX[f'calf{s}'], IX[f'foot{s}'], .03) for s in 'LR'] + [(IX['chest'], IX['head'], .045)]
def hollows(m, k):
    """In this moment, with this machine: the gaps in her clothes, and the inside of both housings below the lid."""
    o = m[2]; R, p = m[1][IX['pack']], m[2][IX['pack']]; return [(o[a], o[b], r) for a, b, r in LIMBS] + [(R @ c + p, R @ (c - [0, .20, 0]) + p, .80 * wide) for q, side, c, up, wide in LIDS if q == k]
def outside(s, y, n, T, least, o):
    """How far each point lies outside of her, 0 inside, 5 cm at the most. o: hollows, from where to where and how wide."""
    d, j = T.query(s, k=5, distance_upper_bound=.05); ok = np.isfinite(d); j = np.where(ok, j, 0); away = (np.where(ok, ((s[:, None] - y[j]) * n[j]).sum(2), 1) > 0).mean(1) > .5; e = np.where(away, np.minimum(d[:, 0], .05), 0); ask = np.flatnonzero(e > least)
    if len(ask) > 60000:
        far = ask[e[ask] > .022]; ask = ask[e[ask] <= .022]
        if len(far): w = rough(s[far], y, n); e[far[w > .8]] = 0; ask = np.concatenate([ask, far[(w > .15) & (w <= .8)]])     # in between only the exact number tells
    if len(ask): e[ask[winding(s[ask], y, n) > .5]] = 0
    for a, b, r in o: d = b - a; h = np.clip((s - a) @ d / (d @ d), 0, 1); e[np.linalg.norm(s - a - h[:, None] * d, axis=1) < r] = 0
    return e


# Even directions: capsules.py draws 26 by chance, with holes of 45 degrees between them, too few to find the furthest point.
def even(n): i = np.arange(n) + .5; z = 1 - 2 * i / n; f = np.pi * (1 + 5 ** .5) * i; return np.stack([np.sqrt(1 - z * z) * np.cos(f), np.sqrt(1 - z * z) * np.sin(f), z], 1)
SOME, FINE = (even(96), 18, 7), (even(420), 36, 13); EACH, EACHF = (len(d) + a * b for d, a, b in (SOME, FINE))
def surface(q, how=SOME):
    """Points on a capsule, how far along each lies and which way is out."""
    d = q[3:6] - q[:3]; L = np.linalg.norm(d); u = d / max(L, 1e-9); e = np.cross(u, [1., 0, 0] if abs(u[0]) < .8 else [0, 1., 0]); e /= max(np.linalg.norm(e), 1e-9); f = np.cross(u, e); DIRS, ROUND, LONG = how; a = np.arange(ROUND) / ROUND * 2 * np.pi; ring = np.cos(a)[:, None] * e + np.sin(a)[:, None] * f
    along = np.concatenate([(DIRS @ u > 0) * 1., np.repeat((np.arange(LONG) + .5) / LONG, ROUND)]); out = np.concatenate([DIRS, np.tile(ring, (LONG, 1))]); return q[:3] + along[:, None] * d + out * q[6], along, out


CLOUD, GRID, MS = {}, {}, []
def begin(grid, clouds, ms, lids): GRID.update(grid); CLOUD.update(clouds); MS.extend(ms); LIDS.extend(lids)


def places(a):
    """One moment: how far outside of her each place of the grids lies."""
    k, i = a; m = MS[i]; y, n = moved(m, *CLOUD[k]); T = cKDTree(y); o = {}
    for (b, kk), (lo, size, ask) in GRID.items():
        if kk == k: q = lo + np.stack(np.unravel_index(ask, size), 1) * CELL; o[b, k] = outside(q @ m[1][b].T + m[2][b], y, n, T, .009, hollows(m, k)).astype(np.float32)
    return o


def fit(a):
    """All capsules of one bone (and machine) together. p: her surface near them, F: the grid."""
    c0, p, F, lo = a; m = len(c0); rng = np.random.default_rng(4); at = lambda s: map_coordinates(F, ((s - lo) / CELL).T, order=1, mode='nearest')
    def res(v, p, few):
        c = v.reshape(m, 7); f = sdf(p, c).min(1); s = np.concatenate([surface(q)[0][few] for q in c]); over = np.maximum(at(s) - AIM + .0008, 0); cover = np.maximum(f - .005, 0); small = np.maximum(.006 - c[:, 6], 0)
        return np.concatenate([cover * (1 + cover / .012), over * 7 * np.sqrt(len(p) / len(s)), small * 20, (v - c0.ravel()) * .004 * np.sqrt(len(p) / 7 / m)])
    few = np.arange(0, EACH, 3); v = c0.ravel().copy()
    for go in range(3): q = p if len(p) <= 420 else p[rng.choice(len(p), 420, replace=False)]; f = sdf(p, v.reshape(m, 7)).min(1); q = np.concatenate([q, p[np.argsort(-f)[:60]]]); v = least_squares(res, v, args=(q, few + go), max_nfev=14, x_scale=.01).x
    c = v.reshape(m, 7).copy(); c[:, 6] = np.abs(c[:, 6])
    for i in range(m):          # the last millimetres: smaller where it still looks out
        for _ in range(60):
            s, along, out = surface(c[i]); e = at(s); j = e.argmax()
            if e[j] <= AIM + .0006 or c[i, 6] < .003: break
            d = min(e[j] - AIM + .0004, .003) * .5; c[i, 6] -= d; c[i, :3] -= out[j] * d * (1 - along[j]); c[i, 3:6] -= out[j] * d * along[j]
    return c


def check(a):
    """One moment: the furthest any capsule stands out, and the furthest she stands out of them."""
    name, x, n, seen, c, o = a; e = outside(np.concatenate([surface(q, FINE)[0] for q in c]), x, n, cKDTree(x), .012, o); f = sdf(x[seen], c).min(1); i = e.argmax(); return name, e.max(), int(i // EACHF), f.max(), np.percentile(f, 99), (f > .04).mean()


def stands(a):
    """One moment: how far each point of these capsules (in their bones) lies outside of her."""
    k, i, c, bones = a; m = MS[i]; y, n = moved(m, *CLOUD[k]); return outside(np.concatenate([surface(q, FINE)[0] @ m[1][b].T + m[2][b] for q, b in zip(c, bones)]), y, n, cKDTree(y), .012, hollows(m, k)).astype(np.float32)


def mend(ex, k, c, bones, rounds=8, most=.0144):
    """The grid is coarse: what still stands out further at some moment is taken back where it does."""
    c = np.array(c, float); todo = np.arange(len(c))
    for go in range(rounds):
        e = np.max(list(ex.map(stands, [(k, i, c[todo], [bones[j] for j in todo]) for i in range(len(MOMENTS))])), 0).reshape(len(todo), EACHF); bad = e.max(1) > most; print(f'machine {k}: {bad.sum()} capsules reach further than {most * 1000:.1f} mm, the worst {e.max() * 1000:.1f}', flush=True)
        for j, w in zip(todo[bad], e[bad]):
            _, along, out = surface(c[j], FINE); q = w.argmax(); d = min(w[q] - most + .0006, .006) * (.62 if go < 2 else 1); c[j, 6] = max(c[j, 6] - d, .002)
            if go >= 2: continue        # moving it aside did not help: only thinner
            c[j, :3] -= out[q] * d * (1 - along[q]); c[j, 3:6] -= out[q] * d * along[q]
        todo = todo[bad]
        if not len(todo): break
    return c


MOMENTS = []
if __name__ == '__main__':
    t0 = time.time(); arg = sys.argv; cut, names, X, B, M, W, N, All, AllB, AllW, AllN = cp.cloud(); mine = np.isin(M, [names.index(n) for n in ENGINE if n in names]); allM = np.isin(AllB, [IX['nozzleL'], IX['nozzleR']]); PACK = IX['pack']
    # Everything of machine 0 lies at one of its own points.
    gone = allM | (cKDTree(X[mine]).query(All)[0] < 1e-6); body, bW, bN = All[~gone], AllW[~gone], AllN[~gone]; ms = moments(cut); MOMENTS.extend(ms); caps = json.load(open(arg[arg.index('--from') + 1] if '--from' in arg else OUT)); N_ = range(len(caps)); bone = [c['bone'] for c in caps]
    engine = sorted([i for i in N_ if bone[i] in (IX['nozzleL'], IX['nozzleR'])] + [i for i in N_ if bone[i] == PACK][:12]); order = [i for i in engine if bone[i] == PACK] + [i for s in 'LR' for i in engine if bone[i] == IX['nozzle' + s]]
    P = [dict(zip('xwn', machine(k, cut))) for k in range(3)]; clouds = {-1: (body, bW, bN), **{k: tuple(np.concatenate(q) for q in ((body, P[k]['x']), (bW, P[k]['w']), (bN, P[k]['n']))) for k in range(3)}}; print(f'{len(caps)} capsules, {len(engine)} of the machine, {len(ms)} moments, {time.time() - t0:.0f} s; lids {LIDS}', flush=True)
    keep = os.path.join(look.OUT, 'work/machines.npy'); groups, grid = {}, {}
    if '--fit' in arg or not os.path.exists(keep):      # the machines from nothing, each side for itself
        some = lambda p, seed: p[np.random.default_rng(seed).choice(len(p), min(420, len(p)), replace=False)]; fits = []
        for k in (1, 2):
            x, w = P[k]['x'], P[k]['w']
            for side in (-1, 1): p = x[(np.sign(x[:, 0]) == side) & (w[:, PACK] > .5)]; fits.append((some(p, k), 6, p, k))
            for nz in 'LR': p = x[w[:, IX['nozzle' + nz]] > .5]; fits.append((some(p, 3), 1, p, 5))
        with ProcessPoolExecutor(5) as ex: np.save(keep, np.concatenate(list(ex.map(cp.fit, fits))))
        print(f'machines fitted, {time.time() - t0:.0f} s', flush=True)
    if '--measure' not in arg and '--mend' not in arg:
        done = np.load(keep).reshape(2, 14, 7); C = np.array([[*(cut[BONES[c['bone']]][0] @ c['a'] + cut[BONES[c['bone']]][1]), *(cut[BONES[c['bone']]][0] @ c['b'] + cut[BONES[c['bone']]][1]), c['r']] for c in caps])
        for k in (-1, 0, 1, 2):
            here = C.copy()
            if k > 0: here[order] = done[k - 1]
            pts = X[~mine] if k < 0 else P[k]['x']; whose = np.concatenate([sdf(q, here).argmin(1) for q in np.array_split(pts, 12)])
            for b in sorted({bone[i] for i in N_ if (i in engine) == (k >= 0)}):
                ids = [i for i in N_ if bone[i] == b and (i in engine) == (k >= 0)]; R, o = cut[BONES[b]]; q = pts[np.isin(whose, ids)]; q = q[np.random.default_rng(1).permutation(len(q))[:6000]]; c = np.column_stack([(here[ids, :3] - o) @ R, (here[ids, 3:6] - o) @ R, here[ids, 6]]); r = c[:, 6:]; ends = np.concatenate([c[:, :3] - r, c[:, :3] + r, c[:, 3:6] - r, c[:, 3:6] + r]); lo, hi = ends.min(0) - .03, ends.max(0) + .03
                groups[b, k] = (ids, c, (q - o) @ R); size = np.ceil((hi - lo) / CELL).astype(int) + 1; near = np.concatenate([sdf(e, c).min(1) for e in np.array_split(lo + np.stack(np.unravel_index(np.arange(np.prod(size)), size), 1) * CELL, 8)]); grid[b, k] = (lo, size, np.flatnonzero(np.abs(near) < .03))
        print(f'{len(groups)} groups, {sum(len(e) for *_, e in grid.values())} places', flush=True)
    with ProcessPoolExecutor(5, initializer=begin, initargs=(grid, clouds, ms, LIDS)) as ex:
        if groups:
            F = {}
            for o in ex.map(places, [(-1, i) for i in range(len(ms))] + [(k, i) for k in range(3) for i in range(0, len(ms), 6)]):
                for g, e in o.items(): F[g] = np.maximum(F[g], e) if g in F else e
            for g, (lo, size, ask) in grid.items(): e = np.full(int(np.prod(size)), np.nan, np.float32); e[ask] = F[g]; e = e.reshape(size); hole = np.isnan(e); deep = np.concatenate([sdf(q, groups[g][1]).min(1) for q in np.array_split(lo + np.stack(np.unravel_index(np.arange(np.prod(size)), size), 1) * CELL, 8)]).reshape(size) < 0; e[hole] = np.where(deep, 0, .05)[hole]; F[g] = e
            print(f'where they may be, {time.time() - t0:.0f} s', flush=True); keys = list(groups); got = dict(zip(keys, ex.map(fit, [(groups[g][1], groups[g][2], F[g], grid[g][0]) for g in keys])))
            for c in caps: c.pop('or', None)
            for k in (-1, 0, 1, 2):
                for (b, kk), c in got.items():
                    for i, v in zip(groups[b, kk][0], c) if kk == k else ():
                        if k <= 0: caps[i].update(a=r4(v[:3]), b=r4(v[3:6]), r=round(float(v[6]), 4))
                        else: caps[i].setdefault('or', []).append(r4(v))
            print(f'fitted, {time.time() - t0:.0f} s', flush=True)
        if '--measure' not in arg:
            for i, v in enumerate(mend(ex, 0, [row(c) for c in caps], bone)): caps[i].update(a=r4(v[:3]), b=r4(v[3:6]), r=round(float(v[6]), 4))
            for k in (1, 2):
                for i, v in zip(engine, mend(ex, k, [caps[i]['or'][k - 1] for i in engine], [bone[i] for i in engine])): caps[i]['or'][k - 1] = r4(v)
            json.dump(caps, open(OUT, 'w'), separators=(',', ':')); print(f'mended, {time.time() - t0:.0f} s', flush=True)
        for k in map(int, os.environ.get('MACHINES', '012')):
            x, w, n = clouds[k]; seen = np.concatenate([cKDTree(X[~mine]).query(body)[0] < 1e-6, np.ones(len(P[k]['x']), bool)]); L = []
            for m in ms:
                y, ny = moved(m, x, w, n); own = [(np.array(q['or'][k - 1]) if k and 'or' in q else row(q), q['bone']) for q in caps]; L.append((m[0], y, ny, seen, np.array([[*(m[1][b] @ v[:3] + m[2][b]), *(m[1][b] @ v[3:6] + m[2][b]), v[6]] for v, b in own]), hollows(m, k)))
            kinds = {}
            for q in ex.map(check, L): kinds.setdefault(q[0].rstrip('0123456789 '), []).append(q)
            for g, rs in kinds.items(): w_ = max(rs, key=lambda q: q[1]); u = max(rs, key=lambda q: q[3]); print(f"machine {k} {g}: capsules stand out at most {w_[1] * 1000:.1f} mm ({w_[0]}, {w_[2]} {caps[w_[2]]['part']}), she out of them at most {u[3] * 1000:.1f} mm ({u[0]}), 99% {max(q[4] for q in rs) * 1000:.1f}, over 40 mm {max(q[5] for q in rs) * 100:.2f} %; {time.time() - t0:.0f} s", flush=True)
