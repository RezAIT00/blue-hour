"""Puts Wren together and writes public/courier/wren.glb (one skeleton, one mesh for each material) and src/courier/rig.json. O4.
python build.py [--look]"""
import json, os, struct, sys, time
import numpy as np
import figure as fg, garments, look, mesh as ms, paint_metal as pm, parts
from figure import BONES, IX, PARENT, build, fk, model_turns, norm
from scipy.sparse import csr_matrix
ROOT = look.ROOT
CREASE = np.cos(np.radians(38))
COL = {'jacket': (.16, .035, .034), 'trousers': (.045, .047, .052), 'glove': (.20, .12, .06), 'helmet': (.62, .61, .58), 'rubber': (.03, .03, .03), 'visor': (.02, .022, .025), 'aluminium': (.6, .6, .6), 'titanium': (.45, .36, .33), 'steel': (.35, .35, .35), 'copper': (.7, .32, .18),
       'brass': (.7, .5, .2), 'leather': (.09, .05, .03), 'webbing': (.05, .05, .052), 'cardboard': (.4, .27, .155), 'paper': (.7, .65, .55), 'dial': (.8, .78, .7), 'needle': (.7, .05, .03)}


# What a part is made of -> the mesh it is drawn with, and its tint there (linear). One mesh is one draw.
MESH = {'aluminium': ('metal', (1, 1, 1)), 'titanium': ('metal', (1, 1, 1)), 'steel': ('metal', (.40, .39, .375)), 'copper': ('metal', (.74, .36, .22)), 'brass': ('metal', (.60, .43, .20)), 'leather': ('hide', (1, 1, 1)), 'glove': ('hide', (1, 1, 1)), 'cardboard': ('card', (.33, .215, .118)), 'paper': ('card', (.72, .70, .65)), 'dial': ('card', (.79, .76, .66)), 'needle': ('card', (.43, .017, .009))}
# Which strip of the metal sheet (paint_metal.py), metres left out below.
ON = {'turbineCase': ('case', 0.), 'tank': ('tank', 0.), 'pipe': ('pipe', 0.), 'jet': ('jet', 0.), 'turbineHot': ('hot', 0.), 'turbineHotB': ('hot', 0.), 'pipeB': ('pipe', 0.), 'pipeC': ('pipe', 0.)}
# The machine is a mesh of its own (engines.py), so that the workshop can change it.
ENGINE = ('turbineCase', 'turbineHot', 'turbineSteel', 'pipe', 'jet', 'jetIn', 'saddle')


def HIDE():
    from paint import MAPS
    return np.load(os.path.join(MAPS, 'hide_uv.npz'))


def turn_in(x, t, uv, W, move, deep=.024, thick=.0024, shut_at=None, strip=None, touch=None):
    """Cloth has an edge: every border is folded to the inside. Its corners keep the place of the border on the sheet. Cuffs and legs are closed inside by a funnel, so that nobody sees the street through a sleeve.
    `strip`: half the size of a square of the same weave in shade round `shut_at`; the inside runs up in it, darker the higher, darkest where `touch` says that it lies on something."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); eu = np.concatenate([uv[:, [0, 1]], uv[:, [1, 2]], uv[:, [2, 0]]]); key = np.sort(e, 1) @ [len(x), 1]; _, inv, n = np.unique(key, return_inverse=True, return_counts=True); b = n[inv.ravel()] == 1; e, eu = e[b], eu[b]; v = np.unique(e); at = np.full(len(x), -1); at[v] = np.arange(len(v)); A = ms.adjacency(t, len(x)); c = np.asarray(A.sum(1)).ravel(); shut = []
    for l in ms.loops(ms.topology(t)[2]):
        l = np.asarray(l); m = x[l].mean(0)
        if np.linalg.norm(x[l] - m, axis=1).mean() < .12 and m[1] < 1.40: shut.append(at[l])
    def ring(p):
        N = ms_normals(p, t)[v]; m = p[v]; far = p[v]
        q = p.copy()
        for _ in range(5): q = A @ q / c[:, None]
        d = q[v] - m; d -= (d * N).sum(1, keepdims=True) * N; d = norm(d); a, b = m - N * thick + d * .0006, m - N * (thick + .0012) + d * deep; z = b.copy()
        for l in shut: k = b[l].mean(0); z[l] = k + (b[l] - k) * .30 + norm(d[l].mean(0)[None]) * .020
        return np.concatenate([a, b, z])
    X = np.concatenate([x, ring(x)]); M = [np.concatenate([d, ring(x + d) - ring(x)]) for d in move]; k = len(x); a, d = e[:, 0], e[:, 1]; a1, d1 = k + at[a], k + at[d]; a2, d2 = a1 + len(v), d1 + len(v); T = [np.stack(q, 1) for q in ((d, a, a1), (d, a1, d1), (d1, a1, a2), (d1, a2, d2))]; ua, ud = eu[:, 0], eu[:, 1]; U = [np.stack(q, 1) for q in ((ud, ua, ua), (ud, ua, ud), (ud, ua, ua), (ud, ua, ud))]
    if shut_at is not None: U[2:] = [np.broadcast_to(shut_at, q.shape).copy() for q in U[2:]]      # inside no light gets in
    if strip is not None:
        long = np.zeros(len(v)); lies = np.zeros(len(v)) if touch is None else touch(X[k:k + len(v)])
        for l in shut:       # to and fro along the square, a whole number of times: no seam, no new points
            p = x[v][l]; w = np.linalg.norm(np.roll(p, -1, 0) - p, axis=1); far = np.r_[0, np.cumsum(w)]; n_ = max(1, round(far[-1] / (4 * .7 * strip[2]))); long[l] = 1 - 2 * np.abs(2 * ((far[:-1] / far[-1] * n_) % 1) - 1)
        inn = lambda high: np.stack([shut_at[0] + .7 * strip[0] * long, shut_at[1] + .7 * strip[1] * (2 * np.minimum(high + .22 * lies, 1) - 1)], 1); r0, r1, r2 = inn(0.), inn(.5), inn(1.); ia, id_ = at[a], at[d]
        U[2:] = [np.stack(q, 1) for q in ((r0[id_], r0[ia], r1[ia]), (r0[id_], r1[ia], r1[id_]))]
    if shut: i = np.isin(at[a], np.concatenate(shut)); a3, d3 = a2 + len(v), d2 + len(v); T += [np.stack(q, 1)[i] for q in ((d2, a2, a3), (d2, a3, d3))]; U += [np.stack(q, 1)[i] for q in ((r1[id_], r1[ia], r2[ia]), (r1[id_], r2[ia], r2[id_]))] if strip is not None else [np.stack(q, 1)[i] if shut_at is None else np.broadcast_to(shut_at, (i.sum(), 3, 2)).copy() for q in ((ud, ua, ua), (ud, ua, ud))]
    return X, np.concatenate([t] + T), np.concatenate([uv] + U), np.concatenate([W, W[v], W[v], W[v]]), M


ms_normals = look.normals


def between(g, x, W, a, b):
    """Points on the skin of pose a in pose b; returns also the way back."""
    A, B = fk(g, a), fk(g, b); M = np.zeros((len(x), 3, 3)); T = np.zeros((len(x), 3))
    for n, i in IX.items():
        if (W[:, i] > 0).any(): R = B[n][0] @ A[n][0].T; M += W[:, i, None, None] * R; T += W[:, i, None] * (B[n][1] - R @ A[n][1])
    return np.einsum('nij,nj->ni', M, x) + T, lambda y: np.linalg.solve(M, (y - T)[..., None])[..., 0]


LIFT = .010           # so far the hem stands off the thighs


def ride(j, t):
    """The front of the jacket's hem lies on her thighs: there it moves like the trousers under it. On the pelvis alone they came through it when she sat on her heels."""
    from paint import ramp
    from scipy.spatial import cKDTree
    d, i = cKDTree(t['x']).query(j['x'], k=6); near = (t['W'][i] / (d[..., None] + .004)).sum(1); near /= near.sum(1, keepdims=True); arms = j['W'][:, [IX[b + s] for s in 'LR' for b in ('uarm', 'uarmT', 'farm', 'farmT', 'hand')]].sum(1)
    k = (1 - ramp(j['v0'][:, 1], .885, .99)) * (1 - ramp(j['x'][:, 2], -.03, .06)) * (arms < .02); lift = ms_normals(j['x'], j['t']) * (LIFT * np.minimum(k * 1.6, 1))[:, None]
    for key in ('x', 'straight', 'bent'): j[key] = j[key] + lift
    return j['W'] * (1 - k)[:, None] + near * k[:, None]


HIP = (.70, .82)      # over this height of the trousers


def tuck(g, j, t):
    """Trousers belong under the jacket, in every one of their three shapes."""
    from paint import ramp
    from scipy.spatial import cKDTree
    import tailor
    _, _, border = ms.topology(j['t']); rim = np.zeros(len(j['x']), bool); rim[np.unique(border)] = True; out = {}; a0 = tailor.bent('trousers', 0)
    def under(x, k):
        """`x` in the cutting pose, laid beneath the jacket when she is bent by `k`. At the rim only what belongs above it: below, the leg is seen."""
        b = tailor.bent('trousers', k); x, back = between(g, x, t['W'], a0, b); y, _ = between(g, j['x'], j['W'], a0, b); n = ms_normals(y, j['t']); tree = cKDTree(y)
        for _ in range(3): d, i = tree.query(x); h = ((x - y[i]) * n[i]).sum(1); there = (t['v0'][:, 1] > .74) & (d < .07) & (~rim[i] | (t['v0'][:, 1] > j['v0'][i, 1])); x = x - n[i] * (np.where(there, np.maximum(h + .007, 0), 0))[:, None]
        return back(x)
    for k, key in ((0, 'x'), (-1, 'straight'), (1, 'bent')): out[key] = under(t[key], k)
    # The fold of the hip lifts the thigh through the jacket's hem when she kneels: towards the hem it dies away, the bones alone keep the cloth beneath.
    out['bent'] = out['x'] + (out['bent'] - out['x']) * (1 - ramp(t['v0'][:, 1], *HIP))[:, None]
    return out


def film(dressed):
    """Second Skin: one clear film over jacket and trousers, stretched from fold to fold and 5 mm clear of the cloth. It bends and ripples with both: folds of the jacket, folds of the trousers, ripple."""
    X, T, W, M, o = [], [], [], [], 0; n = {k: len(q['bare'][3]) for k, q in dressed.items()}; folds = sum(n.values()) - 4
    for k, q in dressed.items():
        x, t, w, mv = q['bare']; N = ms_normals(x, t); A = ms.adjacency(t, len(x)); c = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]; smooth = lambda a: .4 * a + .6 * (A @ a) / c; y = x + N * .007
        for _ in range(14): y = smooth(y); h = ((y - x) * N).sum(1); y += N * np.maximum(.005 - h, 0)[:, None]
        first = 0 if k == 'jacket' else n['jacket'] - 2; own = [np.zeros_like(x) for _ in range(folds + 2)]
        for i, d in enumerate(mv): own[first + i if i < n[k] - 2 else folds + i - (n[k] - 2)] = d
        X.append(y); T.append(t + o); W.append(w); M.append(own); o += len(x)
    return {'film': shade(np.concatenate(X), np.concatenate(T), np.concatenate(W), move=[np.concatenate(m) for m in zip(*M)], smooth=True)}


def split(move, side, part=None):
    """A blend for each side of her."""
    return [d * (w if part is None else w * part)[:, None] for d in move for w in (side, 1 - side)]


def flutter(name, x, t, v0, held):
    """Loose cloth ripples in the wind of the flight. Two blends, a quarter of a wave apart: together they are a wave that runs down the cloth. Straps, seams of the belt, knees and cuffs hold it."""
    from paint import ramp
    from scipy.spatial import cKDTree
    n = ms_normals(x, t); y, a = v0[:, 1], np.abs(v0[:, 0]); lee = np.clip(.35 + .75 * n[:, 2] - .25 * n[:, 1], 0, 1); free = 1 - np.exp(-(cKDTree(held).query(x)[0] / .030) ** 2)
    if name == 'jacket': trunk = 1 - ramp(a, .20, .25); much = trunk * ((1 - ramp(y, .905, 1.03)) * (.45 + .55 * lee) + .22 * np.exp(-((y - 1.18) / .08) ** 2) * ramp(a, .09, .15)) + (1 - trunk) * .55 * lee * (1 - ramp(a, .425, .47)); tall, long = .0085, .105
    else: much = lee * (.95 * (1 - ramp(y, .36, .47)) + .40 * np.exp(-((y - .68) / .10) ** 2)) * ramp(y, .115, .16); tall, long = .0034, .21        # heavy cotton: short waves drew bright rings round the shin
    way = -.92 * x[:, 1] + .40 * x[:, 2]; at = 2 * np.pi * way / long + 1.5 * np.sin(11 * x[:, 0] + 3) + 1.1 * np.sin(17 * x[:, 0] - 9 * x[:, 1]) + .8 * np.sin(13 * x[:, 2] + 5 * x[:, 0]); h = tall * much * free
    return [n * (h * f(at))[:, None] for f in (np.cos, np.sin)]


EASE = (1, 0.)         # not needed since the legs are cut with folds of their own (27 Dec 07:05)


def ease(t):
    """Both legs were draped alike, so above both boots stood the same round folds (S5, 04:52). One of them hangs calmer between knee and hem."""
    from paint import ramp
    side, much = EASE; y = t['v0'][:, 1]; k = much * ramp(y, .10, .16) * (1 - ramp(y, .40, .50)) * ramp(t['v0'][:, 0] * side, .0, .02)
    for key in ('x', 'straight', 'bent'):
        x = t[key]; calm = ms.smooth(x, t['t'], EASED)
        for h in np.arange(.08, .52, .02):      # as wide as before, only without the folds
            m = (np.abs(y - h) < .02) & (t['v0'][:, 0] * side > 0)
            if m.sum() < 12: continue
            c, d = calm[m].mean(0), x[m].mean(0); wide = np.linalg.norm(x[m] - d, axis=1).mean() / np.linalg.norm(calm[m] - c, axis=1).mean(); n = m & (np.abs(y - h) <= .01); calm[n] = d + (calm[n] - c) * wide
        t[key] = x + (ms.smooth(calm, t['t'], 6) - x) * k[:, None]


EASED = 60


def under(t):
    """Where the four pieces of the trousers meet the cloth lay in a pit, from behind a black dot between the straps (O1, 27 Dec 06:51). There it goes straight across."""
    import mesh as ms
    k = np.exp(-(((t['v0'] - [0, .832, .015]) ** 2).sum(1) / .06 ** 2) ** 1.5)[:, None]; way = (ms.smooth(t['x'], t['t'], 60) - t['x']) * k; print(f'under: {np.linalg.norm(way, axis=1).max() * 1000:.0f} mm')
    for n in ('x', 'straight', 'bent'): t[n] = t[n] + way


def on_boot(g, j, t):
    """How closely points inside a hem lie on the boot: 1 on it, 0 from 12 mm on."""
    from scipy.spatial import cKDTree
    c = parts.Cloth(g, j, t, fg.skin(g, fk(g, {})), fk(g, model_turns())); tree = cKDTree(np.concatenate([c.carry(x, W) for name, _, (x, _f), W in slim(parts.boots(g)) if name.startswith('boot')]))
    return lambda p: 1 - np.clip((tree.query(p)[0] - .003) / .009, 0, 1)


def cloth(g, straps=None):
    """Jacket and trousers with their sheets and blends: jacket straight L R, bent L R; trousers knee straight L R, knee bent L R, hip bent L R. Last in both: the ripple, two quarters."""
    from paint import ramp, MAPS
    j, t = dict(garments.load('jacket')), dict(garments.load('trousers')); j['W'] = ride(j, t); t.update(tuck(g, j, t)); ease(t); under(t); out = {}
    for name, q in (('jacket', j), ('trousers', t)):
        x = q['x']; left = 1 - ramp(q['v0'][:, 0], -.03, .03); S, B = q['straight'] - x, q['bent'] - x
        if name == 'jacket': mv = split([S, B], left)
        else: knee = 1 - ramp(q['v0'][:, 1], .56, .70); mv = split([S, B], left, knee) + split([B], left, 1 - knee)
        if straps is not None: mv = mv + flutter(name, x, q['t'], q['v0'], straps(j, t))
        sheet = np.load(os.path.join(MAPS, f'{name}_uv.npz')); X, T, U, W, M = turn_in(x, q['t'], sheet['tex'].astype(float), q['W'], mv, shut_at=sheet['shut'], strip=sheet['strip'] if 'strip' in sheet.files else None, touch=on_boot(g, j, t)); out[name] = dict(x=X, t=T, uv=U, W=W, move=M, box=sheet['box'], bare=(x, q['t'], q['W'], mv))
    return j, t, out


def shade(x, t, W, uv=None, tint=None, move=(), smooth=False):
    """Smooth where the surface is smooth, sharp where it has an edge. Points are doubled where normal, sheet or tint jump."""
    k = np.round(x / 1e-5).astype(np.int64); _, first, inv = np.unique(np.column_stack([k, W.argmax(1)]) if smooth else k, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); y, T = x[first], inv[t]; keep = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2]); T = T[keep]; W = W[first]; move = [d[first] for d in move]; uv = None if uv is None else uv[keep]; tint = None if tint is None else tint[t[keep]].reshape(-1, 3)
    n = np.cross(y[T[:, 1]] - y[T[:, 0]], y[T[:, 2]] - y[T[:, 0]]); a = np.linalg.norm(n, axis=1); ok = a > 1e-13; T, n, a = T[ok], n[ok], a[ok]; uv = None if uv is None else uv[ok]; tint = None if tint is None else tint.reshape(-1, 3, 3)[ok].reshape(-1, 3); c = T.ravel()
    if smooth: N = ms_normals(y, T)[c]
    else:
        u = n / a[:, None]; face = np.repeat(np.arange(len(T)), 3); o = np.argsort(c, kind='stable'); cs, face = c[o], face[o]; start = np.searchsorted(cs, np.arange(len(y) + 1)); deg = np.diff(start); Ns = np.zeros((len(c), 3))
        for d in np.unique(deg):
            if d == 0: continue
            v = np.flatnonzero(deg == d); idx = start[v][:, None] + np.arange(d); f = face[idx]; U = u[f]; A = n[f]; same = np.einsum('vik,vjk->vij', U, U) > CREASE; Ns[idx] = np.einsum('vij,vjk->vik', same.astype(float), A)
        N = np.empty_like(Ns); N[o] = norm(Ns)
    key = [c, np.round(N * 60).astype(int) if not smooth else np.zeros((len(c), 1), int)]
    if uv is not None: key.append(np.round(uv.reshape(-1, 2) * 16384).astype(int))
    if tint is not None: key.append(np.round(tint * 1000).astype(int))
    _, first, inv = np.unique(np.column_stack(key), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); s = np.zeros((len(first), 3)); np.add.at(s, inv, N); v = c[first]; n0 = norm(s); mesh = dict(x=y[v], t=inv.reshape(-1, 3), W=W[v], n=n0)
    if uv is not None: mesh['uv'] = uv.reshape(-1, 2)[first]
    if tint is not None: mesh['tint'] = tint[first]
    if len(move): mesh['move'] = [(d[v], (ms_normals(y + d, T)[v] - n0)) for d in move]
    return mesh


def slim(boots):
    """The shaft of a boot is never seen under the trousers, but its rim came through the calf when she knelt: narrower the higher."""
    out = []
    for name, mat, (x, f), W in boots:
        if name.startswith('boot'): x = x.copy(); k = np.clip((x[:, 1] - .17) / .06, 0, 1); k = k * k * (3 - 2 * k); top = x[x[:, 1] > .26][:, [0, 2]].mean(0); x[:, [0, 2]] += (top - x[:, [0, 2]]) * (.5 * k)[:, None]
        out.append((name, mat, (x, f), W))
    return out


def collect():
    """Every part: name, material, points, triangles, weights, corners on the sheet, blends. All in the cutting pose."""
    g = build(); pose = fk(g, model_turns()); rest = fk(g, {}); body_ref = fg.skin(g, rest); held = lambda j, t: np.concatenate([p[2][0] for p in parts.harness(parts.Cloth(g, j, t, body_ref, pose))]); j, t, dressed = cloth(g, held); c = parts.Cloth(g, j, t, body_ref, pose); out = []
    def add(name, mat, p, w, space, uv=None, move=()):
        x, f = p; uv = getattr(p, 'uv', None) if uv is None else uv
        if isinstance(w, str): W = np.zeros((len(x), len(BONES))); W[:, IX[w]] = 1
        else: W = w
        if mat == 'helmet': d = (x - parts.HEAD) / [.955, .935, .945]; uv = pm.crown(d)[f]
        if space == 'ref': x = c.carry(x, W)
        out.append((name, mat, x, f, W, uv, move))
    for n, q in dressed.items(): add(n, n, (q['x'], q['t']), q['W'], 'model', q['uv'], q['move'])
    for p in parts.helmet() + slim(parts.boots(g)) + parts.pack(g) + parts.parcel() + parts.throttle(g): add(*p[:4], 'ref')
    for p in parts.gloves(g, pose, j): add(*p[:4], 'model' if len(p) == 5 else 'ref')
    for p in parts.harness(c) + parts.edges(g, c, j, t, pose, {n: q['box'] for n, q in dressed.items()}): add(*p[:4], 'model', p[4] if len(p) > 4 else None)
    collect.film = film(dressed)
    return g, pose, out


def assemble(P):
    by = {}
    for name, mat, x, f, W, uv, move in P:
        mesh, tint = MESH.get(mat, (mat, None))
        if mesh == 'metal': strip, low = ON.get(name.rstrip('-1'), ('bar', 0.)); uv = pm.place(uv if uv is not None else np.zeros((len(f), 3, 2)), strip, 1, -low)
        elif mesh == 'webbing': uv = np.stack([uv[..., 0], uv[..., 1] / .064], -1) if uv is not None else np.zeros((len(f), 3, 2))
        elif mesh == 'hide': uv = HIDE()[name].astype(float); assert len(uv) == len(f), 'paint_hide.py first'
        elif mesh in ('card', 'rubber', 'visor'): uv = None
        by.setdefault(mesh, []).append((x, f, W, uv, None if tint is None else np.broadcast_to(np.asarray(tint, float), (len(x), 3)), move))
    meshes = {}
    for mesh, l in by.items():
        n = np.cumsum([0] + [len(q[0]) for q in l]); k = max(len(q[5]) for q in l); cat = lambda i: None if l[0][i] is None else np.concatenate([q[i] for q in l]); mv = [np.concatenate([q[5][i] if len(q[5]) else np.zeros_like(q[0]) for q in l]) for i in range(k)]
        meshes[mesh] = shade(cat(0), np.concatenate([q[1] + o for q, o in zip(l, n)]), cat(2), cat(3), cat(4), mv, mesh in ('jacket', 'trousers'))
    return meshes


def top4(W):
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w[w < .004] = 0; w /= w.sum(1, keepdims=True); b = np.floor(w * 255).astype(int); b[:, 0] += 255 - b.sum(1); i[b == 0] = 0; return i.astype(np.uint8), b.astype(np.uint8)


def write(path, g, pose, meshes, bones=None):
    """bones: name, parent, way from the parent, turn and place while the mesh was made. Without them her own."""
    bones = bones or [(b, None if PARENT[b] is None else IX[PARENT[b]], g.off[b], pose[b]) for b in BONES]
    buf, views, acc = bytearray(), [], []
    def put(a, kind, target=None, minmax=False, normalized=False):
        a = np.ascontiguousarray(a); buf.extend(b'\0' * (-len(buf) % 4)); v = dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes); buf.extend(a.tobytes());
        if target: v['target'] = target
        views.append(v); d = dict(bufferView=len(views) - 1, componentType={'f': 5126, 'B': 5121, 'H': 5123, 'I': 5125}[a.dtype.char if a.dtype.char != 'L' else 'I'], count=len(a) if kind != 'SCALAR' else a.size, type=kind)
        if minmax: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        if normalized: d['normalized'] = True
        acc.append(d); return len(acc) - 1
    nodes = [dict(name=b[0], translation=[float(v) for v in b[2]], children=[i for i, c in enumerate(bones) if c[1] == k]) for k, b in enumerate(bones)]
    for n in nodes:
        if not n['children']: del n['children']
    ibm = np.zeros((len(bones), 4, 4), np.float32)
    for i, b in enumerate(bones): R, p = b[3]; m = np.eye(4); m[:3, :3] = R.T; m[:3, 3] = -R.T @ p; ibm[i] = m.T
    skin = dict(joints=list(range(len(bones))), skeleton=0, inverseBindMatrices=put(ibm.reshape(-1, 16), 'MAT4')); G, tops = [], []
    for name, m in meshes.items():
        J, w = top4(m['W']); vec = lambda a, k='VEC3', mm=False: put(a.astype(np.float32), k, 34962, mm); at = dict(POSITION=vec(m['x'], 'VEC3', True), NORMAL=vec(m['n']), JOINTS_0=put(J, 'VEC4', 34962), WEIGHTS_0=put(w, 'VEC4', 34962, normalized=True))
        if 'uv' in m: at['TEXCOORD_0'] = vec(m['uv'], 'VEC2')
        if 'tint' in m: at['COLOR_0'] = vec(m['tint'])
        if 'tint2' in m: at['COLOR_1'] = vec(m['tint2'])
        pr = dict(attributes=at, indices=put(m['t'].astype(np.uint32).ravel(), 'SCALAR', 34963)); me = dict(name=name, primitives=[pr])
        if 'move' in m: pr['targets'] = [dict(POSITION=vec(d, 'VEC3', True), NORMAL=vec(n)) for d, n in m['move']]; me['weights'] = [0.] * len(m['move'])
        G.append(me)
        nodes.append(dict(name=name, mesh=len(G) - 1, skin=0)); tops.append(len(nodes) - 1)
    js = json.dumps(dict(asset=dict(version='2.0', generator='bluehour O4'), scene=0, scenes=[dict(nodes=[0] + tops)], nodes=nodes, meshes=G, skins=[skin], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf) + (-len(buf) % 4))]), separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4); buf.extend(b'\0' * (-len(buf) % 4)); os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as fh: fh.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf))); fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js); fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))


def sampled(name, m):
    """Colour of the sheet at every point, for the quick pictures."""
    import cv2
    from paint import MAPS
    f = os.path.join(MAPS, f'{name}_c.png'); c = np.broadcast_to(np.array(COL.get(name, (.5, .5, .5))), (len(m['x']), 3))
    if 'uv' in m and os.path.exists(f): im = cv2.imread(f)[..., ::-1] / 255.; h, w = im.shape[:2]; im = cv2.blur(im, (9, 9)); c = im[(m['uv'][:, 1] * h).astype(int) % h, (m['uv'][:, 0] * w).astype(int) % w] ** 2.2
    return c * m['tint'] if 'uv' in m and 'tint' in m else m.get('tint', c)


if __name__ == '__main__':
    t0 = time.time(); g, pose, P = collect()
    np.savez(os.path.join(look.OUT, 'work/parts.npz'), names=np.array([p[0] for p in P]), **{f'x{i}': p[2] for i, p in enumerate(P)}, **{f'f{i}': p[3] for i, p in enumerate(P)}, **{f'w{i}': p[4].argmax(1) for i, p in enumerate(P)}, **{f'W{i}': np.asarray(p[4], np.float16) for i, p in enumerate(P)})
    meshes = assemble([p for p in P if p[0].rstrip('-1') not in ENGINE]); path = os.path.join(ROOT, 'out/O4/work/wren_full.glb'); write(path, g, pose, meshes); write(path.replace('wren_full', 'film_full'), g, pose, collect.film)
    print({k: len(m['t']) for k, m in meshes.items()}, sum(len(m['t']) for m in meshes.values()), 'triangles', sum(len(m['x']) for m in meshes.values()), 'points', f'{os.path.getsize(path)/1e6:.1f} MB {time.time()-t0:.0f} s')
    json.dump(dict(bones=[dict(name=b, parent=-1 if PARENT[b] is None else IX[PARENT[b]], offset=[round(float(v), 5) for v in g.off[b]]) for b in BONES]), open(os.path.join(ROOT, 'src/courier/rig.json'), 'w'), separators=(',', ':'))
    if '--look' in sys.argv:
        Q = [(m['x'], m['t'], sampled(k, m), .5, m['n']) for k, m in meshes.items()]
        look.sheet(Q, 'work/wren.png', target=(0, .90, 0), mm=62, size=(640, 1000), views=((-2.6, 1.3, -1.9), (-3.2, 1.1, 0), (-1.8, 1.4, 2.5), (.8, 1.4, 2.9)), sun=(-.7, .6, .15))
        look.sheet(Q, 'work/wren_near.png', target=(0, 1.2, 0), mm=62, size=(850, 850), views=((-1.1, 1.45, -1.35), (-1.2, 1.5, 1.4), (1.2, 1.4, -1.2)), sun=(-.5, .6, -.2), radius=.9)
    print(f'{time.time()-t0:.0f} s')
