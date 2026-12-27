"""Jacket and trousers from an even mesh of their own: cut, sewn along seams, draped with the limbs half bent, straight and far bent. O4.
python tailor.py jacket | trousers      -> out/O4/work/jacket.npz, trousers.npz (30 s each)"""
import json, os, sys, time
import numpy as np
from scipy.spatial.transform import Rotation
import figure as fg, mesh as ms, pattern
from figure import IX, build, fk, skin, norm, model_turns, rx, D
from garments import STORE, load, normals, padded, pieces, region, tailor
EDGE = {'jacket': .0076, 'trousers': .0106}
BEND = {'jacket': 6500., 'trousers': 3600.}          # rad2/J on one hinge
# Work trousers of heavy cotton (O1, 27 Dec 06:52) stand away from her: one nearly straight tube from the middle of the thigh to the hem, a seat that does not follow her.
# `at`: where along the leg (0 hip, 1 knee, 2 ankle), `wide`: radius there, `aft`: how far behind the bone its middle lies, metres. `seat`: how much of the hollows of the seat is bridged.
# `long`, `thigh`: cloth longer than shin and thigh. `wind` while it is draped, `rub` friction on her, `bend` how easily it bends (rad2/J), `hem`: half width of the hem from the side seams, metres.
LEG = dict([('from', 1.25)], knee=-20, bow=.12, at=[.40, .75, 1., 1.3, 1.6, 1.95], wide=[.102, .094, .089, .086, .084, .082], aft=[.020, .018, .012, .010, .006, .0], seat=1., rx=.22, ry=.9, long=1.006, thigh=1.002, wind=1.5, rub=.12, bend=250., hem=.075, dent=.020); LEG.update(json.loads(os.environ.get('LEG', '{}'))); TRY = os.environ.get('TRY', '')


def soft(field, t, times):
    A = ms.adjacency(t, len(field)); n = np.asarray(A.sum(1)).ravel(); f = field.astype(float).copy()
    for _ in range(times): f += (A @ f / n - f) * .6
    return f


def bent(name, k):
    """k = 0: the pose clothes are cut in, -1: limbs straight, 1: far bent."""
    t = dict(model_turns())
    for s in 'LR':
        if name == 'jacket': t['farm' + s] = rx((48 + (-40 if k < 0 else 52) * abs(k)) * D)
        else:
            a = {'thigh': (15, 0, 62), 'calf': (-24, -4, -92)}; o = norm_x(t['thigh' + s])
            t['thigh' + s] = o @ rx((a['thigh'][1 if k < 0 else 2] - 15) * abs(k) * D); t['calf' + s] = rx((-24 + (a['calf'][1 if k < 0 else 2] + 24) * abs(k)) * D)
    return t


def norm_x(m): return m


def cloth_of(name):
    g = build(); body, pose, jk, tr = pieces(g); keep = jk if name == 'jacket' else tr
    fat = padded(g, (lambda h: .024 + .014 * np.clip((1.03 - h) / .06, 0, 1)) if name == 'jacket' else (lambda h: .004), name == 'jacket'); posed = skin(g, pose, fat)
    f, S = region(g, keep); v0 = S @ g.v; v0[:, 1] = S @ g.plan; W = np.asarray(S @ g.W); W /= W.sum(1, keepdims=True); lm = np.clip(W[:, [IX[b + s] for s in 'LR' for b in (('uarm', 'uarmT', 'farm', 'farmT') if name == 'jacket' else ('thigh', 'thighT', 'calf'))]].sum(1), 0, 1)
    if name == 'jacket': ease = (.026 - .006 * np.clip((1.02 - v0[:, 1]) / .1, 0, 1)) * (1 - lm) + .027 * lm
    else: low = np.clip((.55 - v0[:, 1]) / .3, 0, 1); ease = .015 + .003 * lm + .007 * low + .012 * np.clip((.36 - v0[:, 1]) / .12, 0, 1)
    x, _, t = tailor(g, f, S, posed, ease, 3, None); _, _, border = ms.topology(t)
    for r in ms.loops(border):
        if len(r) > 20: c = x[r].mean(0); n = np.linalg.svd(x[r] - c)[2][2]; x[r] -= ((x[r] - c) @ n)[:, None] * n
    if name == 'trousers':
        # Work trousers are cut to a knee that is a little bent: neither stretched nor in flight is there much too much cloth behind it.
        x = posed_as(g, x, W, bent(name, 0), cut_turns()); pose = fk(g, cut_turns()); x = legs(g, x, t, pose, v0)
    x, t, carry = pattern.remesh(x, t, EDGE[name]); p = pattern.Piece(x, t, W=carry(W), v0=carry(v0)); at = lambda b: pose[b][1]; sew(name, p, at); return g, pose, fat, p


def posed_as(g, x, W, a, b):
    """Cloth that lies on her in the turns `a`, carried by the bones to the turns `b`."""
    A, B = fk(g, a), fk(g, b); M = np.zeros((len(x), 3, 3)); T = np.zeros((len(x), 3)); W = W / W.sum(1, keepdims=True)
    for n, i in IX.items():
        if n in A and (W[:, i] > 0).any(): R = B[n][0] @ A[n][0].T; M += W[:, i, None, None] * R; T += W[:, i, None] * (B[n][1] - R @ A[n][1])
    return np.einsum('nij,nj->ni', M, x) + T


def shaft(g, pose, s, o, n=24):
    """How far the boot reaches from the line of the shin just over the ankle, by direction: 0 is behind her, + to her right."""
    import so_boot
    d = o[1][3]; b = np.concatenate([a for a, _ in so_boot.shapes(g, pose)]); b = b[(b[:, 0] < 0) == (s == 'L')]; r = b - pose['calf' + s][1]; h = r @ d; m = np.abs(h / o[1][2] - .86) < .07; r = r[m] - h[m, None] * d; k = ((np.arctan2(r[:, 0], r[:, 2]) / (2 * np.pi) * n) % n).astype(int); far = np.array([np.linalg.norm(r[k == i], axis=1).max() if (k == i).any() else 0. for i in range(n)])
    return np.maximum(far, np.where(far == 0, far[far > 0].mean(), 0))


def cut_turns():
    t = bent('trousers', -1)
    for s in 'LR': t['calf' + s] = rx(LEG['knee'] * D)
    return t


def legs(g, x, t, pose, v0):
    """From the skin with a little ease to the cut of work trousers."""
    from scipy.ndimage import grey_dilation, grey_erosion
    x = x.copy(); edge = np.unique(np.concatenate(ms.loops(ms.topology(t)[2])))
    for s in 'LR':
        q = np.flatnonzero((x[:, 0] < 0) == (s == 'L')); r, o = axis_frame(x[q], lambda b: pose[b][1], s, 'leg'); u = np.where(o[0][1] < o[0][2], o[0][1] / o[0][2], 1 + o[1][1] / o[1][2])
        # How far down a point is comes from the height it has on the pattern: behind the bent knee the skin lies folded and heights change places.
        y = v0[q, 1]; e = np.linspace(y.min(), y.max() + 1e-6, 40); k = np.digitize(y, e) - 1; mid = np.array([[y[k == i].mean(), u[k == i].mean()] for i in range(39) if (k == i).any()]); mid[:, 1] = np.minimum.accumulate(mid[:, 1]); u = np.interp(y, mid[:, 0], mid[:, 1])
        # The hem is cut off straight, whatever the edge of the skin does there: a tooth in it shows against the light.
        a0 = np.arctan2(r[:, 0], r[:, 2]); e = np.isin(q, edge) & (u > 1.6); k = np.argsort(a0[e]); ea, eu = a0[e][k], u[e][k]; ring = np.interp(a0, np.r_[ea - 2 * np.pi, ea, ea + 2 * np.pi], np.r_[eu, eu, eu]); u = np.where(u > 1.5, 1.5 + (u - 1.5) * (np.median(eu) - 1.5) / (ring - 1.5), u); u[e] = np.median(eu)
        # The line of the leg goes round the knee in a bow.
        (L0, d0), (L1, d1) = o[0][2:], o[1][2:]; S = np.linspace(-.3, L0 + L1 + .2, 800); k = np.clip((S - L0 + LEG['bow']) / (2 * LEG['bow']), 0, 1); k = (k * k * (3 - 2 * k))[:, None]; dirs = d0 * (1 - k) + d1 * k; C = np.cumsum(dirs, 0) * (S[1] - S[0]); i0 = np.argmin(np.abs(S)); C += pose['thigh' + s][1] - C[i0]; far_s = np.where(u < 1, u * L0, L0 + (u - 1) * L1); line = np.stack([np.interp(far_s, S, C[:, i]) for i in range(3)], 1); d = norm(np.stack([np.interp(far_s, S, dirs[:, i]) for i in range(3)], 1))
        aft = norm(np.array([0, 0, 1.]) - d * d[:, 2:3]); out = np.cross(d, aft); out *= np.sign(out[:, :1]) * (-1 if s == 'L' else 1)      # out: away from the other leg
        w, c = np.interp(u, LEG['at'], LEG['wide']), np.interp(u, LEG['at'], LEG['aft']); r2 = r - aft * c[:, None]; a, b = (r2 * out).sum(1), (r2 * aft).sum(1); l = np.maximum(np.hypot(a, b), 1e-6); a, b = a / l, b / l
        far = shaft(g, pose, s, o); hem = np.clip((u - 1.55) / .40, 0, 1); hem = hem * hem * (3 - 2 * hem); side = LEG['hem']; back = np.interp(0, [0], [np.max(far[[-2, -1, 0, 1]])]) + .005      # at the hem: behind it lies on the boot, in front the width that is left hangs over the instep
        deep = w * w / side; mid = back - deep; A = a * (w * (1 - hem) + side * hem); B = b * (w * (1 - hem) + deep * hem) + c * (1 - hem) + mid * hem
        th = np.arctan2(a, b); long = np.clip((u - LEG['from']) / (1.95 - LEG['from']), 0, 1) ** 1.4; fold = -LEG['dent'] * long * (np.exp(-((th - (1.05 if s == 'L' else 1.75)) / .30) ** 2) + .7 * np.exp(-((th + (1.9 if s == 'L' else 1.2)) / .32) ** 2)); A += a * fold; B += b * fold
        k = np.clip((u - .30) / .45, 0, 1); k = (k * k * (3 - 2 * k))[:, None]; x[q] += k * (line + out * A[:, None] + aft * B[:, None] - x[q]); drop = np.clip((u - 1.80) / .15, 0, 1); x[q] += d * (drop * (.010 * b + .006 * np.sin(2 * th + (0 if s == 'L' else 2))))[:, None]
    # The seat: cloth goes straight over what is hollow, between and under. Each leg by itself below the crotch.
    n = normals(x, t); cell = .008; X, Y = np.arange(-.24, .2401, cell), np.arange(.55, 1.02, cell); w = 22; e = np.arange(-w, w + 1) * cell; cap = -(e[None] ** 2 / (2 * LEG['rx']) + e[:, None] ** 2 / (2 * LEG['ry'])); lift = np.zeros(len(x))
    for sg in (-1, 1):
        own = x[:, 0] * sg > 0; use = (n[:, 2] > .15) & (own | (x[:, 1] > .80)); Z = np.full((len(Y), len(X)), -.6); i, j = np.round((x[use, 1] - Y[0]) / cell).astype(int), np.round((x[use, 0] - X[0]) / cell).astype(int); ok = (i >= 0) & (i < len(Y)) & (j >= 0) & (j < len(X)); np.maximum.at(Z, (i[ok], j[ok]), x[use][ok, 2]); C = grey_erosion(grey_dilation(Z, structure=cap, mode='nearest'), structure=cap, mode='nearest')
        m = own & (n[:, 2] > -.1) & (x[:, 1] > .56) & (x[:, 1] < 1.0); i, j = np.round((x[m, 1] - Y[0]) / cell).astype(int).clip(0, len(Y) - 1), np.round((x[m, 0] - X[0]) / cell).astype(int).clip(0, len(X) - 1); lift[m] = np.clip(C[i, j] - x[m, 2], 0, .09) * np.clip((n[m, 2] + .1) / .5, 0, 1) * np.clip((x[m, 1] - .60) / .17, 0, 1) ** 2 * (3 - 2 * np.clip((x[m, 1] - .60) / .17, 0, 1))      # and runs out long before the knee
    x[:, 2] += LEG['seat'] * soft(lift, t, 10); return x


def soft_ring(l, e, n=24):
    """Mean radius of the ring each point is on."""
    b = np.clip((e * n).astype(int), 0, n + 5); m = np.bincount(b, l, n + 6) / np.maximum(np.bincount(b, minlength=n + 6), 1); return m[b]


def axis_frame(p, at, s, limb):
    """Along the limb and square to it: the way from the bone line to each point."""
    a, b, c = (at(k + s) for k in (('uarm', 'farm', 'hand') if limb == 'arm' else ('thigh', 'calf', 'foot'))); o = []
    for u, v in ((a, b), (b, c)): d = norm(v - u); r = p - u; h = r @ d; o.append((r - h[:, None] * d, h, np.linalg.norm(v - u), d))
    k = np.clip((o[0][1] - o[0][2]) / .08 + .5, 0, 1)[:, None]; return o[0][0] * (1 - k) + o[1][0] * k, o


def sew(name, p, at):
    """All the seams. After it every triangle knows its piece."""
    lab = lambda: p.label
    if name == 'jacket':
        arm = soft(p.at['W'][:, [IX[b + s] for s in 'LR' for b in ('uarm', 'uarmT', 'farm', 'farmT', 'hand')]].sum(1), p.t, 14); p.cut(arm - .55); sleeve = p.label == 1
        own = p.at['v0']; y = own[:, 1]; tr = np.unique(p.t[~sleeve]); b = np.round(p.x[tr, 1] / .02).astype(int); mid = {k: (p.x[tr][b == k, 2].min() + p.x[tr][b == k, 2].max()) / 2 for k in np.unique(b)}; ky = np.array(sorted(mid)); mz = np.interp(p.x[:, 1], ky * .02, [mid[k] for k in ky]); mz = soft(mz, p.t, 10)
        p.cut(p.x[:, 2] - mz - .012, ~sleeve); back = (p.label % 2 == 1); sleeve = p.label // 2 == 1
        p.cut(p.x[:, 0].copy(), ~sleeve & ~back); left = p.label % 2; back, sleeve = p.label // 2 % 2 == 1, p.label // 4 == 1
        yy = soft(p.at['v0'][:, 1], p.t, 6); p.cut(yy - 1.392, ~sleeve); sleeve = p.label // 8 == 1; right = p.x[p.t].mean(1)[:, 0] > 0
        for s, m in (('L', ~right), ('R', right)):
            r, _ = axis_frame(p.x, at, s, 'arm'); d = norm(at('hand' + s) - at('uarm' + s)); hind = norm(np.cross(norm(at('farm' + s) - at('uarm' + s)), norm(at('hand' + s) - at('farm' + s)))); hind = norm(np.cross(d, hind)); u = np.cross(d, hind); u = u if u @ [(-1 if s == 'L' else 1), 0, 0] > 0 else -u; sl = p.label // (8 if s == 'L' else 16) == 1; mr = p.x[p.t].mean(1)[:, 0]; mk = sl & ((mr < 0) if s == 'L' else (mr > 0)); p.cut(soft((r * u).sum(1), p.t, 4), mk)
    else:
        leg = soft(p.x[:, 0], p.t, 3); p.cut(leg); mz = np.zeros(len(p.x))
        for s in 'LR': r, _ = axis_frame(p.x, at, s, 'leg'); own = (p.x[:, 0] < 0) == (s == 'L'); mz = np.where(own, r[:, 2], mz)
        y = p.at['v0'][:, 1]; up = np.clip((y - .80) / .10, 0, 1); tr = y > .75; mid = p.x[tr, 2]; zc = (mid.min() + mid.max()) / 2; p.cut(soft(mz * (1 - up) + (p.x[:, 2] - zc) * up, p.t, 8) - .004)
    p.piece = crumbs(p.t, p.whole())


def crumbs(t, piece, least=250):
    """What a cut left over goes to the neighbour it has most edges with."""
    while True:
        n = np.bincount(piece); small = np.flatnonzero((n > 0) & (n < least))
        if not len(small): return np.unique(piece, return_inverse=True)[1].ravel()
        e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); f = np.tile(np.arange(len(t)), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, f = e[o], f[o]; same = (e[1:] == e[:-1]).all(1); a, b = piece[f[:-1][same]], piece[f[1:][same]]
        k = small[0]; other = np.concatenate([b[(a == k) & (b != k)], a[(b == k) & (a != k)]]); piece = np.where(piece == k, np.bincount(other).argmax(), piece)


def drape(name):
    from cloth import Cloth, params
    import cloth as cl
    t0 = time.time(); g, pose, fat, p = cloth_of(name); x, t, W, v0 = p.x, p.t, p.at['W'], p.at['v0']; W /= W.sum(1, keepdims=True); jacket = name == 'jacket'; flat_cut = x
    if not jacket: x = posed_as(g, x, W, cut_turns(), bent(name, 0)); pose = fk(g, bent(name, 0))
    bt = np.concatenate([g.f[:, [0, 1, 2]], g.f[:, [0, 2, 3]]]); at = lambda b: pose[b][1]
    print(name, len(x), 'points', len(t), 'triangles', p.piece.max() + 1, 'pieces', np.bincount(p.piece), f'{time.time() - t0:.0f} s', flush=True)
    lm = np.clip(W[:, [IX[b + s] for s in 'LR' for b in (('uarm', 'uarmT', 'farm', 'farmT') if jacket else ('thigh', 'thighT', 'calf'))]].sum(1), 0, 1); _, _, border = ms.topology(t); rings = [r for r in ms.loops(border) if len(r) >= 20]; A = np.zeros((len(x), 3))
    for s in 'LR':
        for b, c in ((('uarm', 'farm'), ('farm', 'hand')) if jacket else (('thigh', 'calf'), ('calf', 'foot'))): k = W[:, IX[b + s]] + (W[:, IX[b + 'T' + s]] if b + 'T' + s in IX else 0); A += k[:, None] * norm(at(c + s) - at(b + s))
    A += (1 - np.clip(np.linalg.norm(A, axis=1), 0, 1))[:, None] * np.array([0, -1, 0]); A = norm(A)
    # More cloth than there is limb, or it could not fold. On the trunk only above the belt, where a jacket blouses.
    shin = np.clip((.56 - v0[:, 1]) / .08, 0, 1); more = (1.085 if jacket else LEG['thigh'] + (LEG['long'] - LEG['thigh']) * shin) * lm + ((1 + .20 * np.exp(-((v0[:, 1] - 1.085) / .045) ** 2)) if jacket else 1.) * (1 - lm); rng = np.random.default_rng(4); start = x + normals(x, t) * (soft(rng.normal(0, .03, len(x)), t, 10) * (1 if jacket else .3))[:, None]
    c = Cloth(start, t, flat_cut, density=.40 if jacket else .33, bend=BEND[name] if jacket else LEG['bend'], flat=.6); ab = c.e; dd = flat_cut[ab[:, 0]] - flat_cut[ab[:, 1]]; aa = norm(A[ab[:, 0]] + A[ab[:, 1]]) if jacket else np.array([[0, -1., 0]]); al = (dd * aa).sum(1); m = (more[ab[:, 0]] + more[ab[:, 1]]) / 2; rest = np.sqrt(np.maximum((dd ** 2).sum(1) - al ** 2, 0) + (al * m) ** 2).astype(np.float32); ei = np.ascontiguousarray(ab, np.int32)
    cl._c.sim_edges(c.h, len(ei), cl.ptr(ei, cl.C.c_int), cl.ptr(np.ascontiguousarray(rest)), cl.ptr(np.full(len(ei), 2e-6, np.float32)), cl.ptr(np.full(len(ei), 8e-6, np.float32)))
    # Belt, shoulder straps and cuffs hold the cloth on her
    cap = np.full(len(fat), 9.); q = g.v; gw = lambda *n: g.W[:, [IX[b + s] for s in 'LR' for b in n]].sum(1); L = {s: (q - g.at['farm' + s]) @ (g.at['hand' + s] - g.at['farm' + s]) / np.sum((g.at['hand' + s] - g.at['farm' + s]) ** 2) for s in 'LR'}; fore = np.where(q[:, 0] < 0, L['L'], L['R']); arm = gw('farm', 'farmT', 'hand') > .5
    if jacket: cap[(np.abs(g.plan - 1.035) < .022) & (np.abs(q[:, 0]) < .25) & (gw('uarm', 'uarmT', 'farm', 'farmT', 'hand') < .2)] = .006; cap[arm & (fore > .74)] = .006; cap[~arm & (np.abs(np.abs(q[:, 0]) - .092) < .022) & (g.plan > 1.05) & ((q[:, 2] < 0) | (g.plan > 1.42))] = .007
    if jacket: o = load('trousers'); k = o['v0'][:, 1] > .72; more_t, ox = o['t'][k[o['t']].all(1)] + len(fat), o['x']; add = lambda pz: ox
    else:
        import so_boot
        def add(pz): return np.concatenate([a for a, _ in so_boot.shapes(g, pz)])
        n, more_t = len(fat), []
        for a, b in so_boot.shapes(g, pose): more_t.append(b + n); n += len(a)
        more_t = np.concatenate(more_t)
    bt2 = np.concatenate([bt, more_t]); whole = lambda turns: (lambda pz: (pz, np.concatenate([skin(g, pz, fat), add(pz)])))(fk(g, turns)); b0 = whole(bent(name, 0))[1]; c.body(b0, bt2, np.concatenate([cap, np.full(len(b0) - len(cap), 9.)]))
    held, to = [], []
    for r in rings:
        m0, y = x[r].mean(0), v0[r, 1].mean(); limb = abs(m0[0]) > .25 if jacket else y < .5
        if limb:        # cuff and leg hem are double and stiff: the whole band is held, the slack gathers above it
            sd = 'L' if m0[0] < 0 else 'R'; d = norm(at(('hand' if jacket else 'foot') + sd) - at(('farm' if jacket else 'calf') + sd)); q = x - m0; h = q @ d; side = q - h[:, None] * d; wide = .042 if jacket else .026; r = np.flatnonzero((h > -wide) & (np.linalg.norm(side, axis=1) < .13) & (lm > .5) & ((x[:, 0] < 0) == (m0[0] < 0)) & (jacket | (side[:, 2] > .55 * np.abs(side[:, 0])))); k = (.84 + .10 * np.clip(-h[r] / wide, 0, 1) if jacket else np.ones(len(r)))[:, None]; held.append(r); to.append(m0 + h[r, None] * d + side[r] * k); continue
        held.append(r); to.append(x[r])
        if jacket and y < 1.40 and abs(m0[0]) < .25: held.pop(); to.pop()        # the hem hangs free
    held, to = np.concatenate(held), np.concatenate(to); c.pins(held, to, 1e-6)
    ease = params(damping=6., selfDistance=.0, thickness=.004, capStiff=.02, gravity=(0, -2, 0)); real = params(damping=3., selfDistance=.0042, thickness=.004, capStiff=.03, wind=(0, 0, 9. if jacket else LEG['wind']), gravity=(0, -9.81, -2.5 if jacket else -.8), bodyFriction=.4 if jacket else LEG['rub'])
    c.step(ease, 8, 30); r = c.step(real, 34, 36); y0 = c.x; print(f'  hangs, stretch {r:.4f}, {time.time() - t0:.0f} s', flush=True)
    M0 = {b: v for b, v in fk(g, bent(name, 0)).items()}
    def lbs(turns):
        P1 = fk(g, turns); M = np.zeros((len(x), 3, 3)); T = np.zeros((len(x), 3))
        for b, i in IX.items():
            if b in P1 and (W[:, i] > 0).any(): R = P1[b][0] @ M0[b][0].T; M += W[:, i, None, None] * R; T += W[:, i, None] * (P1[b][1] - R @ M0[b][1])
        return M, T
    shapes = {}
    for k in (-1, 1):
        c.x = y0; c.bx = np.ascontiguousarray(b0, np.float32); n = 26
        for i in range(1, n + 1): e = i / n; e = k * e * e * (3 - 2 * e); turns = bent(name, e); M, T = lbs(turns); c.pins(held, np.einsum('nij,nj->ni', M[held], to) + T[held], 1e-6); r = c.step(real, 1, 34, body=whole(turns)[1])
        r = c.step(real, 16, 36); y = c.x; M, T = lbs(bent(name, k)); back = np.linalg.solve(M, (y - T)[..., None])[..., 0]; shapes[k] = back; print(f'  {"straight" if k < 0 else "bent"}: stretch {r:.4f}, moves {np.linalg.norm(back - y0, axis=1).max() * 100:.1f} cm, {time.time() - t0:.0f} s', flush=True); np.savez(STORE % f'{name}{TRY}{k}', x=y, t=t)
    # The sheet: every piece flat, at one scale
    up = v0[:, 1].copy() if not jacket else np.where(lm > .5, 0, v0[:, 1]); 
    if jacket:
        for s in 'LR': r_, o = axis_frame(x, at, s, 'arm'); h = np.where(o[0][1] < o[0][2], o[0][1], o[0][2] + o[1][1]); sl = (x[:, 0] < 0) == (s == 'L'); up = np.where(sl & (lm > .5), -h, up)
    uv = np.zeros((len(t), 3, 2)); size = []
    for i in range(p.piece.max() + 1):
        q = p.piece == i; use, inv = np.unique(t[q], return_inverse=True); u, s = flatten_(flat_cut[use], inv.reshape(-1, 3), up[use]); uv[q] = u[inv.reshape(-1, 3)]; size.append(u.max(0)); print(f'  piece {i}: {u.max(0).round(3)} m, area kept {np.percentile(s, [1, 50, 99]).round(2)}', flush=True)
    np.savez(STORE % (name + TRY), x=y0, cut=flat_cut, t=t, W=W, v0=v0, piece=p.piece, uv=uv, size=np.array(size), straight=shapes[-1], bent=shapes[1], body=skin(g, pose)); print(f'{time.time() - t0:.0f} s')


def flatten_(x, t, up): return pattern.flatten(x, t, up)


if __name__ == '__main__': drape(sys.argv[1])
