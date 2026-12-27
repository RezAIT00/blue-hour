"""Clothes of the passers-by: cut round a body as an even skin, sewn in pieces, hung by the cloth solver (art/courier/cloth) while the body stands or walks. O4.
python dress.py <who> [--quick]     -> out/O4/people/<who>.npz and <who>.png (about a minute each)"""
import os, sys, time
import bodies as bo
import numpy as np
from bodies import D, ROOT, norm, rx, ry, rz
import figure as fg, garments, look, mesh as ms, parts, pattern
from figure import BONES, IX, PARENT, fk, skin
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial import cKDTree
OUT = os.path.join(ROOT, 'out/O4/people'); os.makedirs(OUT, exist_ok=True); QUICK = '--quick' in sys.argv
smin = parts.smin


def nets(d, o, h):
    """Even quads round the zero of a field on a grid (surface nets)."""
    X, Y, Z = d.shape; s = d < 0; c = np.zeros((X - 1, Y - 1, Z - 1), int); corner = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for i, j, k in corner: c += s[i:X - 1 + i, j:Y - 1 + j, k:Z - 1 + k]
    cell = np.argwhere((c > 0) & (c < 8)); at = np.full((X - 1, Y - 1, Z - 1), -1); at[tuple(cell.T)] = np.arange(len(cell)); p, n = np.zeros((len(cell), 3)), np.zeros(len(cell))
    for a in corner:
        for ax in range(3):
            if a[ax]: continue
            b = list(a); b[ax] = 1; u, v = d[tuple((cell + a).T)], d[tuple((cell + b).T)]; m = (u < 0) != (v < 0); t = np.zeros(len(u)); t[m] = u[m] / (u[m] - v[m]); q = np.tile(np.array(a, float), (len(u), 1)); q[:, ax] = t; p[m] += q[m]; n[m] += 1
    x = o + (cell + p / n[:, None]) * h; f = []
    for ax in range(3):
        e = np.moveaxis(s, ax, 0); b, c_ = (ax + 1) % 3, (ax + 2) % 3; m = np.argwhere(np.diff(s.astype(int), axis=ax) != 0); m = m[(m[:, b] > 0) & (m[:, c_] > 0) & (m[:, b] < d.shape[b] - 1) & (m[:, c_] < d.shape[c_] - 1)]; q = []
        for i, j in ((0, 0), (-1, 0), (-1, -1), (0, -1)): w = m.copy(); w[:, b] += i; w[:, c_] += j; q.append(at[tuple(w.T)])
        q = np.stack(q, 1); inside = s[tuple(m.T)]; q[~inside] = q[~inside][:, ::-1]; f.append(q)
    return x, np.concatenate(f)


def cut_pose(g, walk):
    """Arms well away from the trunk, feet under the hips: so that a sleeve can be cut."""
    t = {'pelvis': rx(0), 'chest': rx(-2 * D)}
    for s, x in (('L', -1), ('R', 1)): t['uarm' + s] = rz(x * 36 * D) @ rx(6 * D); t['farm' + s] = rx(26 * D); t['thigh' + s] = rz(x * 1.5 * D)
    return t


def turns_of(P): return {b: (P[PARENT[b]][0].T @ P[b][0] if PARENT[b] else P[b][0]) for b in BONES}


def between(g, a, b, k):
    """From one set of places to another, joint by joint."""
    A, B = turns_of(a), turns_of(b); t = {n: A[n] @ bo.from_axis(bo.axis_angle(A[n].T @ B[n]) * k) for n in BONES}; lift = lambda P: P['pelvis'][1] - P['root'][1] - g.off['pelvis']; return fk(g, t, lift(a) * (1 - k) + lift(b) * k)


class Cut:
    """The field a garment is cut from, on a grid, and the skin round it."""
    def __init__(s, lo, hi, h=.013): s.h, s.o = h, np.array(lo, float); n = np.ceil((np.array(hi) - lo) / h).astype(int) + 1; s.p = s.o + np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1) * h; s.d = np.full(n, 9.)
    def add(s, d, k): s.d = smin(s.d, d, k) if s.d.min() < 8 else d
    def skin(s, L, even=True): x, f = nets(s.d, s.o, s.h); x = ms.smooth(x, f, 3, .5); t = ms.tris(f); return pattern.remesh(x, t, L)[:2]


def tube(p, pts, r):
    q = p.reshape(-1, 3); d = np.full(len(q), 9.)
    for i in range(len(pts) - 1): d = np.minimum(d, parts.capsule(q, pts[i], pts[i + 1], r[i], r[i + 1]))
    return d.reshape(p.shape[:-1])


def slices(x, w, ys, n=48, near=.014):
    """Support of the convex outline at every height: how far cloth stands off that goes round it."""
    th = np.arange(n) / n * 2 * np.pi; ray = np.stack([np.sin(th), np.cos(th)], 1); H = np.full((len(ys), n), np.nan); q = x[w]
    for i, y in enumerate(ys):
        m = q[np.abs(q[:, 1] - y) < near][:, [0, 2]]
        if len(m) > 8: H[i] = (m @ ray.T).max(0)
    return ray, H


def trunk_field(c, ray, ys, H): 
    """Distance from a convex, height by height changing outline."""
    p = c.p; y = np.clip((p[0, :, 0, 1] - ys[0]) / (ys[1] - ys[0]), 0, len(ys) - 1.001); i = y.astype(int); f = (y - i)[:, None]; h = H[i] * (1 - f) + H[i + 1] * f; d = np.full(p.shape[:-1], -9.)
    for k in range(len(ray)): d = np.maximum(d, p[..., 0] * ray[k, 0] + p[..., 2] * ray[k, 1] - h[None, :, None, k])
    over = p[..., 1] - ys[-1]; under = ys[0] - p[..., 1]; return np.maximum(np.maximum(d, over), under)


def unweld(p, on, side):
    """Opens a seam: triangles on one side get points of their own along it."""
    used = np.zeros(len(p.x), bool); used[p.t[side].ravel()] = True; other = np.zeros(len(p.x), bool); other[p.t[~side].ravel()] = True; v = np.flatnonzero(used & other & on); new = np.arange(len(p.x)); new[v] = len(p.x) + np.arange(len(v)); p.t = p.t.copy(); p.t[side] = new[p.t[side]]; p.x = np.concatenate([p.x, p.x[v]])
    for k, q in p.at.items(): p.at[k] = np.concatenate([q, q[v]])
    return v, len(p.x) - len(v) + np.arange(len(v))


def keep(p, m): p.t, p.label = p.t[m], p.label[m]


def tidy(p): used, inv = np.unique(p.t, return_inverse=True); p.t = inv.reshape(-1, 3); p.x = p.x[used]; p.at = {k: q[used] for k, q in p.at.items()}; return used


def weights(g, pose, x, but=()):
    """Weights of the nearest skin, softened."""
    b = skin(g, pose); d, j = cKDTree(b).query(x, 8); w = 1 / (d + .01) ** 2; W = (g.W[j] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)
    for k in but: W[:, IX[k]] = 0
    return W / W.sum(1, keepdims=True)


# What each of them wears. hem: height over the ground; belt: height or 0; collar: how far it stands up; flare: how much wider a metre lower
WEAR = {'awning': dict(pocket='LR', shoulder=.018, hem=.42, belt=1.045, collar=.050, flare=.055, ease=.026, sleeve=(.080, .064, .047), open=.70, vent=.72, full=1.07, bend=1100., density=.40),
        'window': dict(shoulder=.015, pocket='LR', hem=.70, belt=0, collar=.060, flare=.05, ease=.030, sleeve=(.088, .078, .064), open=.0, vent=.0, full=1.02, bend=3400., density=.42),
        'grey': dict(shoulder=.018, pocket='L', hem=.50, belt=0, collar=.060, flare=.12, ease=.026, sleeve=(.086, .074, .064), open=.86, vent=.84, full=1.05, bend=2200., density=.48),
        'rain': dict(shoulder=.010, pocket='L', hem=.70, belt=0, collar=.045, flare=.12, ease=.030, sleeve=(.086, .070, .054), open=.0, vent=.0, full=1.06, bend=3600., density=.34, long=.045),
        'cream': dict(shoulder=.012, pocket='R', hem=.47, belt=1.035, collar=.070, flare=.20, ease=.022, sleeve=(.076, .066, .058), open=.74, vent=.78, full=1.07, bend=4200., density=.34)}


def coat(g, pose, q, L):
    """Coat with sleeves and collar, in the cutting pose. Pieces: sleeves in two halves, two fronts, back, collar or hood."""
    k = g.v[:, 1].max() / 1.72; body = skin(g, pose, garments.padded(g, lambda h: .012, True)); W = g.W; at = lambda b: pose[b][1]; arms = W[:, [IX[b + s] for s in 'LR' for b in ('uarm', 'uarmT', 'farm', 'farmT', 'hand')]].sum(1) + W[:, [IX[f'{f}{j}{s}'] for f in fg.FINGERS for j in (1, 2, 3) for s in 'LR']].sum(1); head = W[:, [IX['head'], IX['neck']]].sum(1)
    ys = np.arange(q['hem'] - .06, at('neck')[1] + .03, .01); ray, H = slices(body, (arms < .35) & (head < .6), ys); hip = int(np.argmin(np.abs(ys - .90 * k)))
    for i in range(len(ys) - 2, -1, -1): H[i] = np.where(np.isnan(H[i]), H[i + 1], H[i])
    for i in range(1, len(ys)): H[i] = np.where(np.isnan(H[i]), H[i - 1] - .02, H[i])
    for i in range(hip, -1, -1): H[i] = np.maximum(H[i] * 0 + H[min(hip + 6, len(ys) - 1)] * 0, np.maximum(H[i + 1], H[hip])) + q['flare'] * .01
    H = gf(gf(H, 2.2, axis=1, mode='wrap'), 2.0, axis=0, mode='nearest') + q['ease']; c = Cut((-.95, q['hem'] - .05, -.55), (.95, (1.95 if q.get('hood') else at('neck')[1] + .17), .60)); c.add(trunk_field(c, ray, ys + .012, H), .03)
    n0, n1 = at('neck') + [0, -.03, .0], at('head') + [0, .02, -.012]; r = .066 * k + .020; c.add(tube(c.p, [n0, n1 + (n1 - n0) * .8], [r + .016, r + .006]), .035)
    if q.get('hood'):
        h = at('head') + pose['head'][0] @ np.array([0, .085, -.012]); e = (c.p - h) @ pose['head'][0] / np.array([.118, .158, .142]); l = np.linalg.norm(e, axis=-1); c.add((l - 1) * .13, .05)
    for s in 'LR': a, b, w = at('uarm' + s), at('farm' + s), at('hand' + s); c.add(tube(c.p, [a + (b - a) * .06, b, w + norm(w - b) * .08], np.array([*q['sleeve'][:2], q['sleeve'][2] * .98]) * (.6 + .4 * k)), .045)
    x, t = c.skin(L); p = pattern.Piece(x, t, W=weights(g, pose, x), v0=x.copy()); drop = lambda f: (p.cut(f), keep(p, p.label % 2 == 0), p.label.__imul__(0))
    drop(q['hem'] - p.x[:, 1])
    for s in 'LR': w, d = at('hand' + s), norm(at('hand' + s) - at('farm' + s)); near = np.linalg.norm(p.x - w, axis=1) < .20; drop(np.where(near, (p.x - w) @ d - .012, -1.))
    if q.get('hood'):
        R, o = pose['head']; f = R @ norm(np.array([0, .10, -1.])); m = o + R @ np.array([0, .07, -.098]); near = (p.x[:, 1] > o[1] - .062); drop(np.where(near, (p.x - m) @ f, -1.))
    else: up = norm(np.array([0, 1, -.45])); m = at('neck') + [0, q['collar'], 0]; near = np.linalg.norm((p.x - at('neck'))[:, [0, 2]], axis=1) < .16; drop(np.where(near & (p.x[:, 1] > at('neck')[1] - .02), (p.x - m) @ up, -1.))
    tidy(p); p.label[:] = 0; sew(g, pose, p, q); return p, body


def sew(g, pose, p, q):
    """Seams: sleeve, side, middle of the front, collar, along the sleeve. Then front and vent are opened from below."""
    at = lambda b: pose[b][1]; import tailor; soft = lambda f, n: tailor.soft(f, p.t, n); arm = soft(p.at['W'][:, [IX[b + s] for s in 'LR' for b in ('uarm', 'uarmT', 'farm', 'farmT', 'hand')]].sum(1), 10); far = np.abs(p.x[:, 0]) > .12; p.cut(np.where(far, arm - .56, -.5)); sleeve = p.label == 1
    top = at('neck')[1] - (.012 if not q.get('hood') else .0); up = norm(np.array([0, 1, -.22])); f = (p.x - [0, top, 0]) @ up; p.cut(soft(f, 4), ~sleeve); collar = p.label % 2 == 1; sleeve = p.label // 2 == 1
    ky = np.round(p.x[:, 1] / .03).astype(int); tr = np.unique(p.t[~sleeve & ~collar]); mz = np.zeros(ky.max() + 1); 
    for k in range(ky.max() + 1): m = tr[ky[tr] == k]; mz[k] = (p.x[m, 2].min() + p.x[m, 2].max()) / 2 if len(m) else mz[k - 1]
    z = soft(p.x[:, 2] - gf(mz, 2)[ky], 6) - .005; p.cut(z, ~sleeve & ~collar); back = p.label % 2 == 1; collar, sleeve = p.label // 2 % 2 == 1, p.label // 4 == 1
    p.cut(p.x[:, 0] - .012, ~sleeve & ~back & ~collar); right = p.label % 2 == 1; back, collar, sleeve = p.label // 2 % 2 == 1, p.label // 4 % 2 == 1, p.label // 8 == 1
    if q['vent']: p.cut(p.x[:, 0].copy(), back); half = p.label % 2 == 1; right, back, collar, sleeve = p.label // 2 % 2 == 1, p.label // 4 % 2 == 1, p.label // 8 % 2 == 1, p.label // 16 == 1
    else: half = np.zeros(len(p.t), bool)
    lab = np.where(sleeve, 5, np.where(collar, 4, np.where(back, 2 + half, right * 1))); side = p.x[p.t].mean(1)[:, 0] > 0
    for s in 'LR':
        a, b = at('uarm' + s), at('hand' + s); d = norm(b - a); hind = np.cross(d, [0, 0, 1.]); hind = norm(hind); hind = hind if hind[1] > 0 else -hind; r = p.x - a; r = r - (r @ d)[:, None] * d; p.label = lab; side = p.x[p.t].mean(1)[:, 0] > 0; m = ~side if s == 'L' else side; mk = (lab == 5) & m; p.cut(soft((r @ hind) + .01, 3), mk); under = p.label % 2 == 1; lab = p.label // 2; side = p.x[p.t].mean(1)[:, 0] > 0; m = ~side if s == 'L' else side; lab = np.where((lab == 5) & m, (6 if s == 'L' else 8) + under, lab)
    p.label = lab; p.piece = crumbs(p.t, lab); p.names = {0: 'frontL', 1: 'frontR', 2: 'backL', 3: 'backR', 4: 'collar', 6: 'sleeveInL', 7: 'sleeveOutL', 8: 'sleeveInR', 9: 'sleeveOutR'}
    p.seams = p.x.copy(); y = p.x[:, 1]; n0 = len(p.x); p.pairs = []
    if q['open']: p.pairs.append(unweld(p, y < q['open'], np.isin(p.piece, [1])  | np.isin(p.piece, [3]) & False))
    if q['vent']: y = p.x[:, 1]; z = p.x[:, 2]; p.pairs.append(unweld(p, (y < q['vent']) & (z > 0), p.piece == 3))
    tidy(p); whole = islands(p.t, len(p.x)); n = np.bincount(whole[p.t[:, 0]]); m = n[whole[p.t[:, 0]]] > 400; p.t, p.piece, p.label = p.t[m], p.piece[m], p.piece[m]; tidy(p)


def pads(g, v, much):
    """What sits under the cloth on the shoulder: wider and a little squarer than the body."""
    rest = fk(g, {}); v = v.copy()
    for s, x in (('L', -1), ('R', 1)): c = rest['uarm' + s][1] + [x * .012, .030, 0]; d = (v - c) / [.075, .060, .085]; own = np.sign(v[:, 0]) == x; v += (np.exp(-(d ** 2).sum(1)) * own * much)[:, None] * norm(np.array([x * .85, .62, 0.]))
    return v


def islands(t, n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; e = np.concatenate([t[:, :2], t[:, 1:]]); return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)[1]


def crumbs(t, piece, least=120):
    import tailor
    while True:
        n = np.bincount(piece); small = np.flatnonzero((n > 0) & (n < least))
        if not len(small): return piece
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); f = np.tile(np.arange(len(t)), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, f = e[o], f[o]; same = (e[1:] == e[:-1]).all(1); a, b = piece[f[:-1][same]], piece[f[1:][same]]; k = small[0]; other = np.concatenate([b[(a == k) & (b != k)], a[(b == k) & (a != k)]]); piece = np.where(piece == k, np.bincount(other).argmax() if len(other) else np.bincount(piece).argmax(), piece)


def lbs(P0, P1, W, x):
    o = np.zeros_like(x); W = W / W.sum(1, keepdims=True)
    for b, i in IX.items():
        if (W[:, i] > 1e-4).any(): R = P1[b][0] @ P0[b][0].T; o += W[:, i, None] * ((x - P0[b][1]) @ R.T + P1[b][1])
    return o


def hang(g, pose, p, q, body_v, hidden, P, walk, period, extra=(), speed=1.):
    """Drapes in the cutting pose, moves the body into the first moment, then goes through the cycle until it repeats. Returns the cloth at every moment."""
    from cloth import Cloth, params
    import cloth as cl
    t0 = time.time(); x, t = p.x, p.t; W = p.at['W']; bt = np.concatenate([g.f[:, [0, 1, 2]], g.f[:, [0, 2, 3]]]); bt = bt[~hidden[bt].any(1)]
    def body(pz): o = [skin(g, pz, body_v)] + [lbs(rest, pz, w, a) for a, b, w in extra]; return np.concatenate(o)
    rest = fk(g, {}); n = len(body_v); tri = [bt]
    for a, b, w in extra: tri.append(b + n); n += len(a)
    tri = np.concatenate(tri); L = np.median(np.linalg.norm(x[t[:, 0]] - x[t[:, 1]], axis=1)); arm = W[:, [IX[b + s] for s in 'LR' for b in ('uarm', 'uarmT', 'farm', 'farmT', 'hand')]].sum(1); A = np.zeros((len(x), 3)); A[:, 1] = -1
    for s in 'LR':
        for b, c in (('uarm', 'farm'), ('farm', 'hand')): k = W[:, IX[b + s]] + W[:, IX[b + 'T' + s]]; A += k[:, None] * (norm(pose[c + s][1] - pose[b + s][1]) + [0, 1, 0])
    A = norm(A); c = Cloth(x, t, x, density=q['density'], bend=q['bend'], flat=.45); ab = c.e; dd = x[ab[:, 0]] - x[ab[:, 1]]; aa = norm(A[ab[:, 0]] + A[ab[:, 1]]); al = (dd * aa).sum(1); cr = np.sqrt(np.maximum((dd ** 2).sum(1) - al ** 2, 0)); m = arm[ab].mean(1); y = x[ab, 1].mean(1); low = np.clip((.98 - y) / .3, 0, 1); tight = 1 - .20 * np.exp(-((y - q['belt']) / .022) ** 2) * (1 - m) * bool(q['belt']); rest_l = np.sqrt((al * (1 + q.get('long', .105) * m)) ** 2 + (cr * tight * (1 + (q['full'] - 1) * low * (1 - m))) ** 2).astype(np.float32); ei = np.ascontiguousarray(ab, np.int32)
    cl._c.sim_edges(c.h, len(ei), cl.ptr(ei, cl.C.c_int), cl.ptr(np.ascontiguousarray(rest_l)), cl.ptr(np.full(len(ei), 3e-6, np.float32)), cl.ptr(np.full(len(ei), 1e-5, np.float32)))
    cap = np.full(n, 9.); bv = skin(g, pose, body_v)
    if q['belt']: own = np.abs(bv[:, 1] - q['belt']) < .022; trunk = g.W[:, [IX[b] for b in ('pelvis', 'spine1', 'spine2', 'chest')]].sum(1) > .6; cap[:len(bv)][own & trunk] = .006
    c.body(body(pose), tri, cap); neck = pose['neck'][1]; col = (p.names_of == 'collar') if hasattr(p, 'names_of') else np.zeros(len(x), bool); hold = np.zeros(len(x), bool); hold[np.unique(t[p.piece == 4])] = True; hold &= np.abs(x[:, 1] - neck[1]) < (.05 if not q.get('hood') else .03); v = np.flatnonzero(hold); stiff = 2e-4; to = lambda pz: lbs(pose, pz, W[v], x[v])
    wind = (0, 0, .5 + speed if walk else .0); ease, real = params(damping=7., thickness=.004, capStiff=.02, gravity=(0, -3, 0), selfDistance=.0), params(damping=2.2, thickness=.005, capStiff=.004, wind=wind, gravity=(0, -9.81, 0), selfDistance=.006, bodyFriction=.35, turbulence=.0)
    c.pins(v, to(pose), stiff); sub = 14 if QUICK else 26; c.step(ease, 8, sub); r = c.step(real, 16, sub); n0 = 24 if QUICK else 46; print(f'  {len(x)} points {len(t)} triangles, hangs, stretch {r:.4f}, {time.time() - t0:.0f} s', flush=True)
    for i in range(1, n0 + 1): k = i / n0; k = k * k * (3 - 2 * k); pz = between(g, pose, P[0], k); c.pins(v, to(pz), stiff); r = c.step(real, 1, sub, body=body(pz))
    print(f'  in the first moment, stretch {r:.4f}, {time.time() - t0:.0f} s', flush=True); N = len(P); frames = max(1, int(round(period * 60 / N))) if walk else 2; got = np.zeros((N,) + x.shape, np.float32); rounds = 1 if QUICK or not walk else 2; last = None
    if not walk: c.step(real, 20, sub)
    for lap in range(rounds + 1 if walk else 1 + 1):
        for i in range(N):
            for f in range(frames): pz = between(g, P[i], P[(i + 1) % N], (f + 1) / frames); c.pins(v, to(pz), stiff); r = c.step(real, 1, sub, body=body(pz))
            y = c.x
            if lap == rounds or not walk and lap == 1: got[(i + 1) % N] = y
            if i == N - 1: print(f'  lap {lap}: {"" if last is None else f"differs from the lap before by {np.linalg.norm(y - last, axis=1).max() * 100:.1f} cm at most, "}stretch {r:.4f}, {time.time() - t0:.0f} s', flush=True); prev, last = last, y
        if not walk and lap == 0: continue
    # What the last lap does not close by itself is spread over it.
    gap = got[0] - prev if prev is not None else 0; e = (np.arange(N) / N)[:, None, None]
    got[1:] = got[1:] - (gap * e[1:]).astype(np.float32); got[0] = got[0] - gap
    return got


if __name__ == '__main__':
    from PIL import Image
    who = [a for a in sys.argv[1:] if a[0] != '-'][0]; q = WEAR[who]; walk = bo.CAST[who][1]; t0 = time.time(); g, P, period, v = bo.moves(who); pose = fk(g, cut_pose(g, walk)); p, padded = coat(g, pose, q, .020 if QUICK else .0125); print(f'cut {time.time() - t0:.0f} s', np.bincount(p.piece), flush=True)
    hand = g.W[:, [i for b, i in IX.items() if b[:4] == 'hand' or b[:-2] in fg.FINGERS]].sum(1) > .4; bv = pads(g, garments.padded(g, lambda h: .012, True), q.get('shoulder', .012)); boots = [(m[0], m[1], W) for name, mat, m, W in parts.boots(g)]
    got = hang(g, pose, p, q, bv, hand, P, walk, period / 1.25, boots[:0], v)
    np.savez(os.path.join(OUT, f'{who}.npz'), x=got, cut=p.x, t=p.t, piece=p.piece, W=p.at['W'].astype(np.float32), v0=p.at['v0'])
    ground = (np.array([[-4, 0, -4], [4, 0, -4], [4, 0, 4], [-4, 0, 4]], float), np.array([[0, 2, 1], [0, 3, 2]]), (.10, .10, .11), .1); skinv = lambda i: skin(g, P[i], bv); tones = np.array([[.17, .13, .09], [.17, .13, .09], [.15, .115, .08], [.15, .115, .08], [.12, .09, .06], [.18, .14, .1], [.16, .12, .08], [.18, .14, .1], [.16, .12, .08], [.18, .14, .1]])
    bt = np.concatenate([g.f[:, [0, 1, 2]], g.f[:, [0, 2, 3]]]); im = []
    for i, e in ((0, (-2.9, 1.35, -2.1)), (0, (3.4, 1.35, .6)), (0, (.4, 1.5, 3.6)), (len(P) // 4, (-3.5, 1.2, .3)), (len(P) // 2, (-3.5, 1.2, .3)), (3 * len(P) // 4, (0.6, 1.3, -3.6))):
        col = np.zeros((len(p.x), 3)); col[p.t.ravel()] = np.repeat(tones[p.piece], 3, 0); im.append(look.picture([(got[i], p.t, col, .2), (skinv(i), bt[~hand[bt].any(1)], (.03, .03, .035), .2), ground], e, (0, .88, 0), 62, (420, 640), radius=1.3))
    Image.fromarray(np.concatenate([np.concatenate(im[:3], 1), np.concatenate(im[3:], 1)])).save(os.path.join(OUT, f'{who}.png')); print(f'{time.time() - t0:.0f} s')
