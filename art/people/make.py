"""One passer-by whole: clothes from dress.py, head, cap, hair, scarf, hands, legs, boots; the paint of its square on the sheet; the few bones that carry it through its cycle. O4.
python make.py <who> [--look]     -> out/O4/people/<who>_fig.npz, <who>_{c,n,orm}.png, <who>_look.png"""
import os, subprocess, sys, time
import bodies as bo, dress
import cv2, numpy as np
from bodies import D, ROOT, norm, rx, ry, rz
from dress import OUT, lbs, tube
import figure as fg, look, mesh as ms, paint as pt, parts, pattern, solid as so
from figure import IX, fk, skin
from paint import Garment, Noise, along, ramp, rgb
from scipy.spatial import cKDTree
f32 = np.float32; SIDE = 1024


# ---------- few bones for much cloth ----------
def carried(got, K, seed=3, rounds=7):
    """Which K affine frames, four to a point, move the cloth like the solver did. Returns weights (points, K) and frames (moments, K, 3, 4) that act on the first moment."""
    N, V, _ = got.shape; x0 = got[0].astype(float); rng = np.random.default_rng(seed); mv = (got - got[:1])[:: max(1, N // 12)].transpose(1, 0, 2).reshape(V, -1); f = np.concatenate([x0, mv * .55 / np.sqrt(mv.shape[1] / 3) * 3], 1); c = f[rng.choice(V, K, replace=False)]
    for _ in range(30): i = cKDTree(c).query(f)[1]; c = np.array([f[i == k].mean(0) if (i == k).any() else f[rng.integers(V)] for k in range(K)])
    def spread(d, m=4): j = np.argsort(d, 1)[:, :m]; e = np.take_along_axis(d, j, 1); w = np.exp(-((e / (e[:, :1] + .035)) ** 2) * 1.4); W = np.zeros((V, K)); np.put_along_axis(W, j, w / w.sum(1, keepdims=True), 1); return W
    W = spread(np.linalg.norm(x0[:, None] - np.array([x0[i == k].mean(0) if (i == k).any() else c[k, :3] for k in range(K)]), axis=2)); X1 = np.concatenate([x0, np.ones((V, 1))], 1); Y = got.astype(float).transpose(1, 0, 2).reshape(V, -1)
    for r in range(rounds):
        cen = (W.T @ x0) / np.maximum(W.sum(0), 1e-9)[:, None]; L = np.concatenate([x0[:, None] - cen[None], np.ones((V, K, 1))], 2); A = (W[..., None] * L).reshape(V, -1); lam = np.tile([3e-4, 3e-4, 3e-4, 1e-6], K) * V / K; Y0 = Y - np.tile(x0, N); M = np.linalg.solve(A.T @ A + np.diag(lam), A.T @ Y0)        # way from rest, small turns cost a little
        P = np.einsum('vkc,kcq->vkq', L, M.reshape(K, 4, -1)); err = np.linalg.norm((W[..., None] * P).sum(1) - Y0, axis=1) / np.sqrt(N)
        if r == rounds - 1: break
        # Better weights: among the nearest eight, not negative, one in all.
        for s in range(0, V, 4000):
            q = slice(s, s + 4000); near = np.argsort(np.linalg.norm(x0[q][:, None] - cen, axis=2), 1)[:, :8]; p = np.take_along_axis(P[q], near[..., None], 1); G = p @ p.transpose(0, 2, 1); b = np.einsum('vkq,vq->vk', p, Y0[q]); w = np.take_along_axis(W[q], near, 1); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9); tr = np.maximum(np.trace(G, axis1=1, axis2=2), 1e-12)[:, None]; w0 = w.copy()
            for _ in range(60): w = w - (np.einsum('vkj,vj->vk', G, w) - b + tr * .002 * (w - w0)) / tr; w = np.maximum(w, 0); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
            j = np.argsort(-w, 1)[:, 4:]; np.put_along_axis(w, j, 0, 1); w /= w.sum(1, keepdims=True); W[q] = 0; Z = np.zeros((len(w), K)); np.put_along_axis(Z, near, w, 1); W[q] = Z
        # Neighbours share: no single point jumps to another frame
    T = np.zeros((N, K, 3, 4)); M = M.reshape(K, 4, N, 3)
    for k in range(K): R = M[k, :3].transpose(1, 2, 0) + np.eye(3); T[:, k, :, :3] = R; T[:, k, :, 3] = M[k, 3] - np.einsum('nij,j->ni', M[k, :3].transpose(1, 2, 0), cen[k])
    print(f'  {K} frames carry the cloth: off by {np.sqrt((err ** 2).mean()) * 1000:.1f} mm in the mean, {np.percentile(err, 99) * 1000:.1f} at 99%'); return W, T


# ---------- things that are not cloth ----------
def region(g, w, more=None):
    f = g.f[w[g.f].min(1) > .5]; t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); used, inv = np.unique(t, return_inverse=True); return used, inv.reshape(-1, 3)


def plugs(x, t):
    """Dark balls behind the open eyes."""
    o = []
    for l in ms.loops(ms.topology(t)[2]):
        c, r = x[l].mean(0), np.linalg.norm(x[l] - x[l].mean(0), axis=1).mean()
        if .006 < r < .022: o.append((c, r))
    return o


def head(g, P0):
    """Head and neck of the base mesh, as she stands in the first moment."""
    w = g.W[:, IX['head']] + g.W[:, IX['neck']]; u, t = region(g, w); x = skin(g, P0)[u]; W = g.W[u]; R, p = P0['head']; out = [('face', x, t, W)]
    # The bag of the socket lies behind the lids and fell on pale skin of the sheet: two bright almonds under the brows. It is a piece of its own, on dark ground.
    k = g.v[:, 1].max() / 1.72; q = (x - p) @ R; near = np.flatnonzero((np.abs(np.abs(q[:, 0]) - .031 * k) < .0145 * k) & (np.abs(q[:, 1] - .034 * k) < .0115 * k) & (q[:, 2] < -.045 * k)); e = q[near]
    side, up, fore = (e[None, :, c] - e[:, None, c] for c in range(3)); lid = (np.abs(side) < .005 * k) & (fore < -.003 * k); bag = np.zeros(len(x), bool)
    bag[near] = (lid & (up > 0) & (up < .011 * k)).any(1) & (lid & (up < 0) & (up > -.011 * k)).any(1); inside = bag[t].all(1)   # a lid in front above and below: neither the brow nor the side of the nose has both
    if inside.any(): used, tt = np.unique(t[inside], return_inverse=True); out = [('face', *(lambda u, n: (x[u], n.reshape(-1, 3), W[u]))(*np.unique(t[~inside], return_inverse=True))), ('eye', x[used], tt.reshape(-1, 3), W[used])]
    return out


def muffler(g, P0):
    """Once round, tucked into the coat."""
    x, t, W, uv = scarf(g, P0, 6, .84, False); n = P0['neck'][1]; x = x.copy(); x[:, 1] -= .030; return x, t, W, uv


def slim_legs(P0, hem, x, much=.58):
    """Legs thinner where the coat covers them: the knee that swings forward came through the cloth as a black patch. Told along the leg, from the hip; the hem lies `hem` over the ground when one stands."""
    x = x.copy(); J = {s: [P0[b + s][1] for b in ('thigh', 'calf', 'foot')] for s in 'LR'}
    def near(p, a, b): u = b - a; h = np.clip((p - a) @ u / (u @ u), 0, 1); c = a + h[:, None] * u; return np.linalg.norm(p - c, axis=1), c, h * np.linalg.norm(u)
    best = np.full(len(x), 9.); mid = x.copy(); far = np.zeros(len(x))
    for a, b, c in J.values():
        for (p, q, before) in ((a, b, 0.), (b, c, np.linalg.norm(b - a))): d, m, h = near(x, p, q); k = d < best; best[k], mid[k], far[k] = d[k], m[k], (h + before)[k]
    whole_ = max(np.linalg.norm(b - a) + np.linalg.norm(c - b) for a, b, c in J.values()); k = np.clip((whole_ + .08 - hem - .01 - far) / .10, 0, 1); k = k * k * (3 - 2 * k); return mid + (x - mid) * (1 - (1 - much) * k)[:, None]


def on_head(g, P0, value, lo, hi, step=.0085, smooth=3):
    x, q = so.surface(value, lo, hi, step); x = ms.smooth(x, q, smooth, .5); t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); W = np.zeros((len(x), len(fg.BONES))); W[:, IX['head']] = 1; R, p = P0['head']; return x @ R.T + p, t, W


def ell(p, c, r): return (np.linalg.norm((p - c) / r, axis=1) - 1) * min(r)


def cap(g, P0, low=.026, tilt=-.24, long=.0):
    """Knitted cap, turned up once."""
    k = g.v[:, 1].max() / 1.72; c = np.array([0, .064, -.006]) * k; r = np.array([.0945, .108 + long, .107]) * k; edge = lambda p: (low * k + tilt * p[:, 2]) - p[:, 1]
    shape = lambda p: parts.smin(ell(p, c, r), ell(p, c + [0, .030 + long * .6, .030], r * [.80, .74, .80]), .03)
    def v(p): d = shape(p); top = np.maximum(d, edge(p)); fold = np.maximum(d - .0065, np.maximum(edge(p) - .002, -(edge(p) + .058))); return np.maximum(parts.smin(top, fold, .004), -(shape(p) + .010) * 1.0)
    return on_head(g, P0, v, (-.13, -.02, -.15), (.13, .30 + long, .17), .0062, 2)


def hood(g, P0):
    """Hood of a raincoat, sewn into the collar: close over the crown, a hand's breadth in front of the brow, down past the cheeks to the throat. A net from the rim (row 0) over the head to the
    neckline, thrown from the middle of the head onto the shape; the seam runs over the crown. Place on the sheet: once round, and from the rim to the neckline; the lining lies below."""
    k = g.v[:, 1].max() / 1.72; R, o = P0['head']; low = R.T @ (P0['neck'][1] + [0, .012, -.012] - o); deep = R.T @ (P0['neck'][1] + [0, -.045, -.006] - o); c = np.array([0, .045, 0]) * k
    def shape(p): d = parts.smin(ell(p, np.array([0, .072, .006]) * k, np.array([.106, .128, .128]) * k), ell(p, np.array([0, .062, -.046]) * k, np.array([.094, .118, .102]) * k), .04); return parts.smin(d, tube(p[None], [np.array([0, -.005, .006]), low, deep], [.092, .086, .096])[0], .045)
    n, m = 96, 64; f, u = np.meshgrid(np.linspace(0, 2 * np.pi, n + 1), np.linspace(0, 1, m)); f, u = f.ravel(), u.ravel()[:, None]; S, C = np.sin(f), np.cos(f); pw = lambda v: np.sign(v) * np.abs(v) ** (2 / 2.4)
    A = norm(np.stack([.070 * pw(S), -.005 + .088 * pw(C), np.full(len(f), -.128)], 1)); B = norm(R.T @ (P0['neck'][1] + [0, -.035, -.006] - o) - c + np.stack([S, 0 * S, C], 1) * .096 @ R); M = norm(np.stack([S, .75 * C, .05 + .70 * C], 1)); e = norm((1 - u) ** 2 * A + 2 * u * (1 - u) * 1.25 * M + u ** 2 * B)
    lo, hi = np.full(len(e), .02), np.full(len(e), .30)
    for _ in range(26): r = (lo + hi) / 2; out = shape(c + e * r[:, None]) > 0; hi = np.where(out, r, hi); lo = np.where(out, lo, r)
    x = c + e * lo[:, None]; u = u[:, 0]; y = x[:, 1]; soft = np.clip(u * 7, 0, 1); lo += soft * (.0042 * np.sin(4 * f + 26 * y / .3 + 1.7 * np.sin(2 * f + 1)) * np.exp(-((y + .055) / .05) ** 2) + .0030 * np.sin(11 * u + 2.2 * np.sin(2 * f + .6)) * (.35 + .65 * np.abs(S)) + .0022 * np.sin(23 * u + 3 * np.cos(f - .8))) + .0024 * np.exp(-(np.minimum(f, 2 * np.pi - f) / .05) ** 2) + .0028 * np.exp(-((u - .045) / .032) ** 4)
    lo = lo.reshape(m, n + 1); lo[:, -1] = lo[:, 0]; x = c + e * lo.reshape(-1, 1); deep_ = 22; inner = x[:(n + 1) * deep_] - e[:(n + 1) * deep_] * .0058; i = np.arange(m - 1)[:, None] * (n + 1) + np.arange(n)[None]; i = i.ravel(); t = np.concatenate([np.stack([i, i + 1, i + n + 2], 1), np.stack([i, i + n + 2, i + n + 1], 1)]); j = i[i < (n + 1) * (deep_ - 1)]; off = len(x); ti = np.concatenate([np.stack([j, j + n + 2, j + 1], 1), np.stack([j, j + n + 1, j + n + 2], 1)]) + off; q = np.arange(n); rim = np.concatenate([np.stack([q, q + off + 1, q + 1], 1), np.stack([q, q + off, q + off + 1], 1)])
    uv = np.stack([f / (2 * np.pi), u * .74], 1); uv = np.concatenate([uv, np.stack([f[:len(inner)] / (2 * np.pi), .77 + .23 * u[:len(inner)] / u[len(inner) - 1]], 1)]); x = np.concatenate([x, inner]); t = np.concatenate([t, ti, rim]); a, b, d = x[t[0]]; t = t if np.cross(b - a, d - a) @ (a - c) > 0 else t[:, ::-1]
    _, first, inv = np.unique(np.round(x / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); corner = uv[t]; t = inv.ravel()[t]; x = x[first]; h = np.clip(x[:, 1] / .10 + 1.05, 0, 1); h = h * h * (3 - 2 * h); W = np.zeros((len(x), len(fg.BONES))); W[:, IX['head']] = h; W[:, IX['neck']] = W[:, IX['chest']] = (1 - h) * .5; return x @ R.T + o, t, W, corner


def hair(g, P0, long=.12):
    k = g.v[:, 1].max() / 1.72; c = np.array([0, .058, .002]) * k; r = np.array([.090, .100, .100]) * k
    def v(p):
        d = parts.smin(ell(p, c, r), tube(p[None], [np.array([0, .04, .040]), np.array([0, .04 - long, .050])], [.078, .066])[0], .03); face = -(p[:, 2] + .030 + .15 * (p[:, 1] - .02)); return np.maximum(d, face)
    return on_head(g, P0, v, (-.13, -.02 - long, -.06), (.13, .24, .17), .0075, 3)


def scarf(g, P0, seed=2, wide=1., hang=True):
    """Wound twice, soft and uneven, one end hanging."""
    r = np.random.default_rng(seed); n = P0['head'][1] + P0['head'][0] @ [0, -.056, -.010]; s = np.linspace(0, 2 * 2 * np.pi, 84); lap = s / (2 * np.pi); up2 = np.clip((lap - .7) / .6, 0, 1); up2 = up2 * up2 * (3 - 2 * up2); rad = (.108 - .016 * up2) * wide + .004 * np.sin(3 * s + 1); y = -.030 + .046 * up2 + .007 * np.sin(s + .6) - .012 * np.cos(s) * (1 - up2) + .010 * np.cos(s) * up2; line = np.stack([np.sin(s) * rad, y, -np.cos(s) * rad * (1.12 + .10 * up2) + .006], 1); a = np.linspace(0, 2 * np.pi, 15)[:-1]; ph = r.uniform(0, 6, 6); sec = np.stack([np.stack([(.021 + .003 * np.sin(2 * u + ph[0])) * np.cos(a) * (1 + .20 * np.sin(5 * a + ph[1] + .7 * u) * .6), (.036 + .005 * np.sin(1.3 * u + ph[2])) * np.sin(a) * (1 + .16 * np.sin(4 * a + ph[3] - .5 * u) * .6)], 1) for u in s]); up = norm(np.stack([0 * s, 0 * s + 1, 0 * s], 1)); o = [so.sweep(line, sec, up)]
    if hang: l = so.curve([[.034, -.010, -.128], [.044, -.055, -.150], [.050, -.13, -.158], [.054, -.22, -.160], [.056, -.31, -.158]], 22); q = np.stack([np.stack([(.050 + .006 * np.sin(7 * u)) * np.cos(a), (.010 + .003 * np.sin(5 * u + 1)) * np.sin(a) + .008 * np.sin(2.2 * np.pi * np.cos(a) + 3 * u)], 1) for u in np.linspace(0, 1, 22)]); o.append(so.sweep(l, q, np.tile([0, .1, -1.], (22, 1))))
    p = so.join(*o); x = p[0] + n; W = np.zeros((len(x), len(fg.BONES))); k = np.clip((x[:, 1] - n[1] + .06) / .10, 0, .6); W[:, IX['neck']] = k; W[:, IX['chest']] = 1 - k; return x, p[1], W, p.uv


def closed_umbrella(P0, g, side):
    """Rolled up, wet, its handle over the forearm."""
    a, b = P0['farm' + side][1], P0['hand' + side][1]; at = a + (b - a) * .60; out = -1 if side == 'L' else 1; d = norm((b - a) * [1, 0, 1]); n = 48; s = np.linspace(0, 1, 30)[:, None]
    th = np.arange(n) / n * 2 * np.pi; ys = np.linspace(-.17, -.74, 26); rr = np.interp(ys, [-.74, -.70, -.45, -.22, -.17], [.007, .012, .024, .030, .012]); rings = [np.stack([(r * (1 + .30 * np.abs(np.sin(4 * (th + 1.2 * y * 4))) - .15)) * np.cos(th), 0 * th + y, (r * (1 + .30 * np.abs(np.sin(4 * (th + 1.2 * y * 4))) - .15)) * np.sin(th)], 1) for y, r in zip(ys, rr)]
    roll = so.Part(np.concatenate(rings), so.grid(n, len(ys), True)[:, ::-1]); shaft = so.tube([(0, -.80, 0), (0, -.40, 0), (0, -.10, 0)], .0042, 8, 6); R = .042; hook = so.tube([(0, -.12, 0), (0, -.04, 0), (0, 0, 0), (R * .3, R * .72, 0), (R, R, 0), (R * 1.7, R * .72, 0), (2 * R, 0, 0), (2 * R, -.03, 0)], .0095, 9, 26); side_ = np.array([out, 0, 0.]); X = norm(np.cross(d, [0, 1, 0]))*(1); M = np.stack([X, [0, 1, 0], np.cross(X, [0, 1, 0])], 1); q = []
    for name, p in (('roll', roll), ('shaft', shaft), ('grip', hook)): x = (p[0] - [R, R - .012 + .0, 0]) @ M.T + at + [0, .045, 0]; W = np.zeros((len(x), len(fg.BONES))); W[:, IX['farm' + side]] = 1; q.append((name, x, p[1], W))
    return q


def short_hair(g, P0, nape=-.045):
    """Cut short: close to the skull, down to the nape, free ears and brow."""
    k = g.v[:, 1].max() / 1.72; c = np.array([0, .060, -.002]) * k; r = np.array([.0905, .099, .108]) * k
    def v(p):
        d = parts.smin(ell(p, c, r), ell(p, c + [0, -.075, .048], r * [.62, .52, .42]), .035) - .003 * np.sin(p[:, 0] * 160 + 3 * np.sin(p[:, 2] * 70)) * np.clip((p[:, 1] - .10) * 12, 0, 1); brow = -(p[:, 2] + .070 - .75 * np.clip(.085 * k - p[:, 1], 0, .2)); ear = .030 - np.linalg.norm((p - np.array([0, .018, .008]) * k)[:, 1:], axis=1); ear = np.where(np.abs(p[:, 0]) > .06, ear, -1.); return np.maximum(np.maximum(d, brow), np.maximum(ear, nape - p[:, 1]))
    return on_head(g, P0, v, (-.13, -.08, -.14), (.13, .19, .15), .0075, 2)


def trousers(g, P0, hem, loose=1., seed=4, slim=.84, from_=.04):
    """Two legs that fall on the boot and break there. Under the coat they are narrow, so that they never come through it."""
    rest, o = fk(g, {}), []; r_ = np.random.default_rng(seed); n = 22; th = np.arange(n) / n * 2 * np.pi
    for s in 'LR':
        a, b, c = (rest[j + s][1] for j in ('thigh', 'calf', 'foot')); ys = np.linspace(min(hem + .17, a[1] - .06), .048, 34); rings = []; ph = r_.uniform(0, 6, 5)
        for y in ys:
            q = a + (b - a) * (a[1] - y) / (a[1] - b[1]) if y > b[1] else b + (c - b) * (b[1] - y) / (b[1] - c[1]) if y > c[1] else c + [0, y - c[1], 0]; wide = np.interp(y, [.05, .14, .30, .48, .62, .85], [.088, .078, .074, .078, .084, .092]) * loose * np.interp(y, [hem - from_, hem + .12 - from_], [1, slim]); low = np.exp(-((y - .13) / .075) ** 2); knee = np.exp(-((y - b[1]) / .07) ** 2)
            f = wide + low * (.0065 * np.sin(y * 118 + 1.6 * np.cos(th - 1 + ph[0])) + .004 * np.sin(y * 71 + 2 * np.cos(th + ph[1]))) + knee * .0045 * np.sin(y * 95 + 1.8 * np.cos(th + ph[2])) * (np.cos(th) > -.2) + .0025 * np.sin(3 * th + y * 14 + ph[3]); rings.append(np.stack([q[0] + f * np.sin(th) * .94, np.full(n, y) - .010 * (y < .06) * np.cos(th), q[2] - .004 + f * np.cos(th) * 1.05 - .016 * np.exp(-((y - .05) / .06) ** 2)], 1))
        x = np.concatenate(rings); t = so.grid(n, len(ys), True)[:, ::-1]; W = np.zeros((len(x), len(fg.BONES))); k = np.clip((b[1] + .07 - x[:, 1]) / .14, 0, 1); k = k * k * (3 - 2 * k); f = np.clip((.13 - x[:, 1]) / .12, 0, 1) * .45; W[:, IX['thigh' + s]] = 1 - k; W[:, IX['calf' + s]] = k * (1 - f); W[:, IX['foot' + s]] = k * f; v = np.einsum('ij,ij->i', np.cross(x[t[:, 1]] - x[t[:, 0]], x[t[:, 2]] - x[t[:, 0]]), x[t].mean(1) - np.array([a[0], 0, a[2]])).sum(); t = t if v > 0 else t[:, ::-1]; o.append((lbs(rest, P0, W, x), t, W))
    return o


def satchel(x0, tri):
    """A bag on the back, its strap over the left shoulder and across. It lies on the coat and goes with it: every point has its place in the cloth."""
    c, n = x0, look.normals(x0, tri)
    def on(p, way): m = np.flatnonzero((n @ way > .25)); d = np.linalg.norm((c[m] - p) * np.where(np.abs(way) > .6, .15, 1.), axis=1); k = m[np.argsort(d)[:6]]; return c[k].mean(0), k[0]
    mid, _ = on(np.array([.045, .93, .2]), np.array([0, 0, 1.])); b = so.box((.165, .120, .042), .030, 5); v = b[0].copy(); u = np.clip(v[:, 1] / .24 + .5, 0, 1); v[:, 2] *= 1.25 - .55 * u; v[:, 1] -= .010 * np.cos(v[:, 0] * 9) * (u > .8); v[:, 2] += .004 * np.sin(v[:, 0] * 30 + v[:, 1] * 38); tilt = rz(-.07) @ rx(.10); v = v @ tilt.T + mid + [0, 0, .034]; o = [('bag', v, b[1], cKDTree(c).query(v)[1])]
    path = [np.array([-.085 + .13 * (1 - s), .99 + .47 * s, .3]) for s in np.linspace(0, 1, 9)]; pts = [on(q, np.array([0, 0, 1.]))[0] + [0, 0, .006] for q in path]; top = on(np.array([-.105, 1.6, .02]), np.array([0, 1., 0]))[0] + [0, .007, 0]; pts += [top] + [on(np.array([-.085 + .10 * s, 1.44 - .40 * s, -.4]), np.array([0, 0, -1.]))[0] - [0, 0, .006] for s in np.linspace(0, 1, 7)]
    line = so.curve(np.array(pts), 30); a = np.linspace(0, 2 * np.pi, 7)[:-1]; up = norm(np.array([n[cKDTree(c).query(q)[1]] for q in line])); e = so.sweep(line, np.tile(np.stack([.019 * np.cos(a), .0028 * np.sin(a)], 1), (len(line), 1, 1)), up); o.append(('strap', e[0], e[1], cKDTree(c).query(e[0])[1])); return o
TILT = .0       # upright: brows free from the front, the back of the head from behind, in every phase (O1, 27 Dec 08:00; rim.py). Leaning forward it hid the head, and a coat walked by itself.
TALL = {'cream': .87, 'grey': .88, 'rain': .89}     # from the fist to the top, metres



def open_umbrella(P0, side, R_=.54, high=.77):
    """Eight ribs, wet cloth pulled tight between them, a shaft and a bent handle in the fist. Points in the first moment, the canopy's place on its own sheet (0..1), which part."""
    x = -1 if side == 'L' else 1; R, p = P0['hand' + side]; grip = p + R @ np.array([0, -.072, -.022]); d = norm(np.array([-x * .13, 1, TILT])); e1 = norm(np.cross(d, [0, 0, 1.])); e2 = np.cross(d, e1); M = np.stack([e1, d, e2], 1); n = 40; rows = 8; th = np.arange(n) / n * 2 * np.pi; o = []; X, U = [np.array([[0, high, 0]])], [np.array([[.5, .5]])]
    for j in range(1, rows + 1): s = j / rows; sag = np.abs(np.sin(4 * th)) ** 1.0; r = R_ * np.sin(s * 1.12) / np.sin(1.12) * (1 - .085 * s ** 2 * sag); y = high - .215 * (1 - np.cos(s * 1.12)) / (1 - np.cos(1.12)) + .020 * s ** 1.5 * sag * (1 - .5 * s); X.append(np.stack([r * np.cos(th), y * np.ones(n) if np.ndim(y) == 0 else y, r * np.sin(th)], 1)); U.append(np.stack([.5 + .485 * s * np.cos(th), .5 + .485 * s * np.sin(th)], 1))
    v = np.concatenate(X); uv = np.concatenate(U); t = [[0, 1 + (i + 1) % n, 1 + i] for i in range(n)]
    for j in range(rows - 1): a, b = 1 + j * n, 1 + (j + 1) * n; t += [q for i in range(n) for q in ([a + i, a + (i + 1) % n, b + i], [a + (i + 1) % n, b + (i + 1) % n, b + i])]
    t = np.array(t); nn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); t = np.where((nn[:, 1] < 0)[:, None], t[:, ::-1], t); o.append(('canopy', v, t, uv))
    for i in range(8):
        a = i * np.pi / 4; dirs = np.array([np.cos(a), 0, np.sin(a)]); s = np.linspace(.04, 1, 7); rib = [dirs * R_ * np.sin(q * 1.12) / np.sin(1.12) + [0, high - .215 * (1 - np.cos(q * 1.12)) / (1 - np.cos(1.12)) - .006, 0] for q in s]; o.append(('rib', *so.tube(rib, .0022, 4, 7)[:2], None)); mid = dirs * R_ * .5 + [0, high - .075, 0]; o.append(('rib', *so.tube([mid, dirs * .012 + [0, high - .26, 0]], .0020, 4, 2)[:2], None))
    H = .021; o.append(('shaft', *so.tube([(0, high + .055, 0), (0, high * .5, 0), (0, -.03, 0)], .0048, 7, 5)[:2], None)); o.append(('handle', *so.tube([(0, .055, 0), (0, -.02, 0), (0, -.085, 0), (H * .4, -.085 - H * .9, 0), (H, -.085 - H * 1.15, 0), (H * 1.7, -.085 - H * .8, 0), (2 * H, -.080, 0)], .0100, 8, 18)[:2], None))
    return [(name, a @ M.T + grip, t, uv) for name, a, t, uv in o]


def folds(cloth, x0, pose, seed=3):
    """Sleeves are no tubes: two folds in the crook of the elbow with a valley between them, one from the armpit over the shoulder, small ones where the cuff stands on the hand."""
    cut, t, piece = cloth['cut'], cloth['t'], cloth['piece']; r = np.random.default_rng(seed); up = np.zeros(len(x0))
    for s, ids in (('L', (6, 7)), ('R', (8, 9))):
        i = np.unique(t[np.isin(piece, ids)]); a, b, c = (pose[k + s][1] for k in ('uarm', 'farm', 'hand')); u, w = norm(b - a), norm(c - b); p = cut[i]; low = (p - b) @ norm(u + w) > 0; d = np.where(low, (p - b) @ w, (p - b) @ u); axis = b + np.where(low[:, None], w, u) * d[:, None]; e = norm(p - axis); mid = norm(w - u); co, si = e @ mid, e @ norm(np.cross(u, mid)); j = r.normal(size=8)
        ridge = lambda at, wide: np.exp(-((d - at) / wide) ** 2); inner = .22 + .78 * np.clip(.25 + .75 * co, 0, 1) ** 1.2
        h = .0085 * inner * (ridge(-.034 - .022 * si + .004 * j[0], .014) + .9 * ridge(.030 + .026 * si + .004 * j[1], .015) - .85 * ridge(-.002 + .004 * si, .013)) + .0035 * (1 - inner) * ridge(-.070 + .03 * si * np.sign(j[2]), .016)
        q = (p - a) @ u; l = np.linalg.norm(c - b); h += .0070 * np.clip(.35 + .65 * np.abs(si), 0, 1) * (np.exp(-((q - .085 - .045 * co + .006 * j[3]) / .016) ** 2) - .7 * np.exp(-((q - .118 - .045 * co) / .016) ** 2)) + .0040 * (ridge(l - .052 - .012 * si, .009) - .8 * ridge(l - .072 - .012 * si, .009) + .7 * ridge(l - .094 + .014 * co, .011)); up[i] = h
    return x0 + look.normals(x0, t) * up[:, None]


# ---------- the square on the sheet ----------
def wool(g, base, dark, dye):
    """Heavy woollen cloth, brushed: no shine, a little hair, darker where rain has gone in."""
    s = g.sh; mm, n = s.mm, s.n; sh = s.shape; fine, mid = n.fbm(sh, 4.5 / mm, n=2), n.fbm(sh, 28 / mm, 20 / mm, n=3); s.C[:] = base; s.C *= (1 + .055 * fine + .018 * mid)[..., None]; s.R[:] = .92 + .03 * fine; s.H += .07 * fine
    if dye == 'herring':
        yy, xx = np.indices(sh, dtype=f32); w = 13 / mm; u = xx / w; leg = np.abs((u % 2) - 1); k = .5 - .5 * np.cos(2 * np.pi * (yy + leg * w * 1.0) * mm / 5.2); s.C *= (.90 + .20 * k)[..., None]; s.H += .10 * k
    if dye == 'twill': yy, xx = np.indices(sh, dtype=f32); k = .5 - .5 * np.cos(2 * np.pi * (xx + yy) * mm / 1.414 / 3.6); s.C *= (.92 + .16 * k)[..., None]; s.H += .07 * k
    if dye == 'coated': s.R[:] = .60 + .06 * fine + .05 * mid; s.H *= .5
    if dye == 'quilt': pass


def coat_sheet(who, cloth, boxes, look_):
    import paint
    t, piece, cut = cloth['t'], cloth['piece'], cloth['cut']; names = {0: 'frontL', 1: 'frontR', 2: 'backL', 3: 'backR', 4: 'collar', 6: 'sleeveInL', 7: 'sleeveOutL', 8: 'sleeveInR', 9: 'sleeveOutR'}; ids = [i for i in np.unique(piece)]; new = np.zeros(len(t), int); uv = np.zeros((len(t), 3, 2)); size = []
    W = cloth['W']; pose = cloth['pose']
    for a, i in enumerate(ids):
        q = piece == i; new[q] = a; use, inv = np.unique(t[q], return_inverse=True); up = cut[use, 1].copy()
        if names[i].startswith('sleeve'): s = names[i][-1]; d = norm(pose['hand' + s][1] - pose['uarm' + s][1]); up = -(cut[use] @ d)
        u, st = pattern.flatten(cut[use], inv.reshape(-1, 3), up); uv[q] = u[inv.reshape(-1, 3)]; size.append(u.max(0))
    j = dict(t=t, piece=new, uv=uv, size=np.array(size), cut=cut, v0=cut, x=cloth['x'][0].astype(float)); paint.load = lambda n: j; g = Garment(who, SIDE, SIDE, 560, boxes, 11); g.x = j['x']; nm = [names[i] for i in ids]; ix = {n: k for k, n in enumerate(nm)}
    rank = lambda n: 0 if n.startswith('sleeveIn') else 1 if n.startswith('sleeveOut') else 2 if n.startswith('front') else 3 if n.startswith('back') else 5
    def rule(a, b, x):
        if b is None: return 4 if a.startswith('sleeve') else 3
        if {a, b} == {'frontL', 'frontR'}: return 1 if a == 'frontL' else 0
        if a[:4] == b[:4] == 'back': return 1 if a[-1] == 'L' else 0
        return 1 if rank(a) > rank(b) else 0
    g.borders(rule, nm); g.pocket = {s: np.asarray(p) for s, p in cloth['pocket'].items()}; look_(g, ix); return g


def button(s, at, r=9.5, tone=(.10, .075, .055)):
    m = int(20 / s.mm); cx, cy = int(at[0]), int(at[1]); q = (slice(max(cy - m, 0), cy + m), slice(max(cx - m, 0), cx + m)); yy, xx = np.indices(s.H[q].shape, dtype=f32); d = np.hypot(xx - (cx - q[1].start), yy - (cy - q[0].start)) * s.mm; on = ramp(-d, -r - .6, -r + .6); s.H[q] += on * 2.2; s.tint(tone, on, q); s.R[q] += (.38 - s.R[q]) * on; s.A[q] *= 1 - .55 * np.exp(-((d - r - 1.5) / 2.2) ** 2)


def wet_shoulders(g, much=.40, low=.0):
    """Rain has gone into what faces up, and into the hem."""
    s = g.sh; N = look.normals(g.j['x'], g.t); up = g.field(np.clip(N[:, 1], 0, 1)); k = ramp(up + .16 * s.n.fbm(s.shape, 40 / s.mm, n=4), .34, .80); s.C *= (1 - much * k)[..., None]; s.R -= (.16 if much < .3 else .22) * k; low_ = 1 - ramp(g.field(g.j['cut'][:, 1]), .52, .62); e = np.exp(-g.dh / 38.) * (g.ch == 3) * low_ * np.clip(.65 + .5 * s.n.fbm(s.shape, 14 / s.mm, 40 / s.mm, n=3), 0, 1.2); s.C *= (1 - .38 * np.clip(e, 0, 1))[..., None]


def belted(g, ix, high, base):
    """Belt of the same cloth, stitched four times along."""
    s = g.sh; y = (g.field(g.j['cut'][:, 1]) - high) * 1000; trunk = np.isin(g.inside.astype(int) - 1, [ix[k] for k in ('frontL', 'frontR', 'backL', 'backR') if k in ix]); on = ramp(-np.abs(y), -21.5, -20) * trunk; s.H += 2.4 * on; s.C *= (1 - .10 * on)[..., None]; line = np.exp(-((np.abs(np.abs(y) - 13) / .9) ** 2)) + np.exp(-((np.abs(np.abs(y) - 5) / .9) ** 2)); s.H -= .5 * line * on; under = np.exp(-np.clip(np.abs(y) - 21, 0, None) / 7) * (1 - on); s.A *= 1 - .55 * under * (np.abs(y) < 60) * trunk


def camel(g, ix):
    base = rgb(0x6b5641); wool(g, base, None, 'plain'); s = g.sh; pt.seams(g, base * .72, base * 1.12, None, .5); x = g.j['x']; f = g.field(pt.concave(x, g.t)); s.A *= 1 - .35 * f; s.C *= (1 - .22 * f)[..., None]
    belted(g, ix, 1.045, base)
    for k in 'LR': p = g.spot(ix['front' + k], g.pocket[k], 'x'); s.panel(p, np.array([[-14, 82], [14, 82], [14, -82], [-14, -82]])[::-1], 2.2, None, (3.,), base * .72, .3, base * 1.1, 7.)
    for y in (1.30, 1.17, .92, .79): button(s, g.spot(ix['frontL'], (-.030, y, -.14), 'cut'))
    wet_shoulders(g)


def plain(tone, dye, belt=0, buttons=(), light=1.12, wet=.4):
    def paint_(g, ix):
        base = rgb(tone); wool(g, base, None, dye); s = g.sh; pt.seams(g, base * .72, base * light, None, .5); x = g.j['x']; f = g.field(pt.concave(x, g.t)); s.A *= 1 - .35 * f; s.C *= (1 - .22 * f)[..., None]
        if belt: belted(g, ix, belt, base)
        for k in g.pocket: p = g.spot(ix['front' + k], g.pocket[k], 'x'); s.panel(p, np.array([[-14, 82], [14, 82], [14, -82], [-14, -82]])[::-1], 2.2, None, (3.,), base * .72, .3, base * light, 7.)
        for y in buttons: button(s, g.spot(ix['frontL'], (-.030, y, -.14), 'cut'))
        wet_shoulders(g, wet)
    return paint_


WEARS = {'awning': {'cap', 'hair', 'scarf', 'tights', 'closed'}, 'window': {'short', 'muffler', 'bag'}, 'grey': {'short', 'muffler', 'open'}, 'rain': {'short', 'muffler', 'open'}, 'cream': {'cap', 'hair', 'muffler', 'tights', 'open'}}
LOOKS = {'awning': camel, 'window': plain(0x2b2f36, 'plain', 0, (1.36, 1.22, 1.08, .94)), 'grey': plain(0x36363a, 'herring', 0, (1.36, 1.20, 1.04)), 'rain': plain(0x262d31, 'coated', 0, (1.40, 1.24, 1.08, .92), 1.05, .25), 'cream': plain(0x3a3832, 'twill', 1.035, (1.30, 1.17, .92, .79))}


def raster(px, shape):
    """Which triangle lies under a pixel, and where in it."""
    idx = np.full(shape, -1, np.int32); q = np.round(px * 16).astype(np.int32)
    for i in range(len(q)): cv2.fillConvexPoly(idx, q[i], i, cv2.LINE_8, 4)
    yy, xx = np.nonzero(idx >= 0); k = idx[yy, xx]; a, b, c = (px[k, i] for i in range(3)); p = np.stack([xx, yy], 1).astype(float); v0, v1, v2 = b - a, c - a, p - a; d = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]; d = np.where(np.abs(d) < 1e-9, 1e-9, d); u = (v2[:, 0] * v1[:, 1] - v1[:, 0] * v2[:, 1]) / d; w = (v0[:, 0] * v2[:, 1] - v2[:, 0] * v0[:, 1]) / d; w = np.clip(np.stack([1 - u - w, u, w], 1), 0, 1); return yy, xx, k, w / w.sum(1, keepdims=True)


def simplify(x, n, t, target, error=.006, nw=.4):
    a, b = (os.path.join(OUT, f'less{os.getpid()}.{k}') for k in ('in', 'out')); open(a, 'wb').write(x.astype(f32).tobytes() + n.astype(f32).tobytes() + t.astype(np.uint32).tobytes()); r = subprocess.run(['node', os.path.join(bo.HERE, 'less.mjs'), a, b, str(len(x)), str(t.size), str(target), str(error), str(nw)], capture_output=True, text=True); assert r.returncode == 0, r.stderr; o = np.fromfile(b, np.uint32).reshape(-1, 3).astype(int); os.remove(a); os.remove(b); return o, r.stdout.strip()


def shut_in(X, N, pts, nrm, seed=0):
    """Share of the open sky round every point: 1 free, 0 in a fold, under an arm, behind a collar."""
    r = np.random.default_rng(seed); d = r.normal(size=(20, 3)); d = norm(d); tree = cKDTree(pts); free = np.zeros(len(X)); tot = np.zeros(len(X))
    for v in d:
        s = np.sign(N @ v); s[s == 0] = 1; w = np.abs(N @ v); dirs = v * s[:, None]; hit = np.zeros(len(X), bool)
        for h in (.022, .05, .10, .19): p = X + dirs * h + N * .004; e, k = tree.query(p, distance_upper_bound=h * .55); ok = np.isfinite(e); k = np.minimum(k, len(pts) - 1); hit |= ok & (((p - pts[k]) * nrm[k]).sum(1) < 0)
        free += w * ~hit; tot += w
    return free / tot


def weld(t, uv): k = np.column_stack([t.ravel(), np.round(uv.reshape(-1, 2) * 32768).astype(np.int64)]); _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); return t.ravel()[first], inv.reshape(-1, 3), uv.reshape(-1, 2)[first]


BUDGET = {'coat': 3900, 'face': 480, 'eye': 40, 'cap': 600, 'hood': 980, 'hair': 380, 'scarf': 640, 'hands': 130, 'legs': 200, 'boot': 420, 'sole': 130, 'roll': 340, 'shaft': 30, 'grip': 120, 'tie': 90, 'trouser': 420, 'bag': 220, 'strap': 60}


def few(W, legs=False):
    """Fingers go with the hand, spine and shoulders with the chest, twist bones with their limb."""
    o = np.zeros_like(W)
    for b, i in IX.items():
        s = b[-1]; to = 'hand' + s if b[:-2] in fg.FINGERS or b[:4] == 'hand' else 'farm' + s if b[:4] == 'farm' else 'thigh' + s if legs and b[:5] == 'thigh' else 'calf' + s if b[:4] == 'calf' or b[:5] == 'thigh' else b if b[:4] == 'foot' or b[:3] == 'toe' or b in ('head', 'neck') else 'chest'; o[:, IX[to]] += W[:, i]
    return o


def around(x, c, axis_x=1.):
    """Round a standing thing: angle 0..1 (0.5 looks to -Z), height."""
    return np.arctan2(x[:, 0] - c[0], x[:, 2] - c[2]) / (2 * np.pi) + .5, x[:, 1]


def wrapped(u, t): c = u[t].copy(); m = c.max(1) - c.min(1) > .5; c[m] = np.where(c[m] < .5, c[m] + 1, c[m]); return c


def whole(who, showing=False):
    t0 = time.time(); g, P, period, v = bo.moves(who); walk = bo.CAST[who][1]; d = np.load(os.path.join(OUT, f'{who}.npz')); got = d['x']; cloth = {k: d[k] for k in d.files}; cloth['pose'] = fk(g, dress.cut_pose(g, walk)); P0, rest = P[0], fk(g, {}); x0 = got[0].astype(float); front = np.unique(cloth['t'][cloth['piece'] < 2]); cloth['pocket'] = {s: x0[front[np.linalg.norm(x0[front] - (P0['hand' + s][1] + P0['hand' + s][0] @ [0, -.03, 0]), axis=1).argmin()]] for s in 'LR'}; q = dress.WEAR[who]; body0 = skin(g, P0)
    cw, T = carried(got, 22 if walk else 12); got = got.copy(); got[0] = folds(cloth, x0, cloth['pose'], len(who)); thing = []        # name, points in the first moment, triangles, weights on body bones, place on the sheet: box, corners (0..1 of the box)
    for name, x, t, W in head(g, P0): thing.append((name, x, t, W, 'skin'))
    face = thing[0][1]; k_ = g.v[:, 1].max() / 1.72; EYES[:] = [(.02 + .96 / 1.12 * float(around((P0['head'][1] + P0['head'][0] @ (np.array([x_ * .031, EYE, -.088]) * k_))[None], face.mean(0))[0][0]), 1 - (.03 + .94 * float((P0['head'][1] + P0['head'][0] @ (np.array([x_ * .031, EYE, -.088]) * k_))[1] - face[:, 1].min()) / np.ptp(face[:, 1])), np.ptp(face[:, 1]) / .94) for x_ in (-1, 1)]
    has, suv = WEARS[who], None
    if 'cap' in has: x, t, W = cap(g, P0); thing.append(('cap', x, t, W, 'knit'))
    if 'hood' in has: x, t, W, huv = hood(g, P0); thing.append(('hood', x, t, W, 'hood'))
    if 'hair' in has or 'short' in has: x, t, W = hair(g, P0) if 'hair' in has else short_hair(g, P0); thing.append(('hair', x, t, W, 'hair'))
    if 'scarf' in has or 'muffler' in has: x, t, W, suv = scarf(g, P0) if 'scarf' in has else muffler(g, P0); thing.append(('scarf', x, t, W, 'scarf'))
    if 'bag' in has: thing += [(*e, 'bag') for e in satchel(x0, cloth['t'])]
    for s in 'LR':
        w = g.W[:, [i for b, i in IX.items() if b in ('hand' + s, 'farmT' + s) or b[-1] == s and b[:-2] in fg.FINGERS]].sum(1); w = w * (np.linalg.norm(body0 - P0['hand' + s][1], axis=1) < (.060 if s in q['pocket'] else 1)); u, t = region(g, w); thing.append(('hands', body0[u], t, g.W[u], 'glove'))
    ties = []
    if q['belt']:
        mid = np.unique(cloth['t'][cloth['piece'] < 2]); y0 = cloth['cut'][mid]; c = x0[mid[np.linalg.norm(y0 - [-.055, q['belt'], -.2], axis=1).argmin()]]; near = int(np.linalg.norm(x0 - c, axis=1).argmin()); a = np.linspace(0, 2 * np.pi, 9)[:-1]; flat = lambda w, h: np.stack([w * np.cos(a), h * np.sin(a)], 1); strap = lambda pts, w: so.sweep(so.curve(np.array(pts) + c, 12), np.tile(flat(w, .0035), (12, 1, 1)), np.tile([0, .05, -1.], (12, 1)))
        for pts, w in (([[0, 0, -.004], [-.012, -.05, -.016], [-.026, -.14, -.020], [-.030, -.23, -.024]], .021), ([[.004, 0, -.006], [.020, -.04, -.022], [.034, -.11, -.028], [.050, -.17, -.030]], .021), ([[.022, .020, -.004], [.006, .008, -.018], [-.008, -.010, -.018], [-.018, -.026, -.006]], .024)): e = strap(pts, w); ties.append(e); thing.append(('tie', e[0], e[1], near, 'cloth'))
    if 'tights' in has: leg = g.W[:, [IX[b + s] for b in ('calf', 'foot') for s in 'LR']].sum(1) * (g.v[:, 1] > .16); u, t = region(g, leg); thing.append(('legs', body0[u], t, g.W[u], 'tights'))
    else: thing += [('trouser', *e, 'trouser') for e in trousers(g, P0, q['hem'], **({'slim': .76, 'from_': .09} if who == 'rain' else {}))]
    if walk: thing = [(e[0], slim_legs(P0, q['hem'], e[1]), *e[2:]) if e[0] in ('legs', 'trouser') else e for e in thing]
    for name, mat, (x, t), W in parts.boots(g):
        if name.startswith('laces'): continue
        if 'tights' not in has: used, t = np.unique(t[x[t][..., 1].min(1) < .17], return_inverse=True); x, W, t = x[used], W[used], t.reshape(-1, 3)   # the shaft stood through the narrow trouser leg; nobody sees it in there
        thing.append((name[:-1], lbs(rest, P0, W, x), t, W, 'boot'))
    if 'closed' in has:
        for name, x, t, W in closed_umbrella(P0, g, 'R'): thing.append((name, x, t, W, 'roll' if name == 'roll' else 'grip'))
    box = {k: v for k, v in {'cloth': (.10, .26), 'skin': (.30, .22), 'glove': (.10, .10), 'knit': (.50, .20), 'hood': (.56, .30), 'hair': (.36, .22), 'scarf': (.30, .30), 'tights': (.10, .10), 'boot': (.22, .20), 'roll': (.12, .12), 'grip': (.05, .05), 'trouser': (.44, .30), 'bag': (.30, .16)}.items() if k in {e[4] for e in thing} | {'hair'}}; names = list(box); s = coat_sheet(who, cloth, list(box.values()), LOOKS[who]); sh = s.sh; rects = dict(zip(names, s.box)); print(f'  sheet {time.time() - t0:.0f} s', flush=True)
    for k, (x0, y0, x1, y1) in rects.items(): small_paint(sh, k, [int(round(a)) for a in (x0, y0, x1, y1)], who)
    # Everything together, in the first moment
    XX, TT, UV, WW, CC, NN, o, Kb, tag = [], [], [], [], [], [], 0, len(fg.BONES), []; allx, alln = [got[0].astype(float)], [look.normals(got[0].astype(float), cloth['t'])]
    for name, x, t, W, k in thing: allx.append(x); alln.append(look.normals(x, t))
    ax, an = np.concatenate(allx), np.concatenate(alln); hi = []
    for name, x, t, W, uvc in [('coat', got[0].astype(float), cloth['t'], None, s.px)] + [(n, x, t, W, None) for n, x, t, W, _ in thing]:
        kind = None if name == 'coat' else thing[len(hi) - 1][4]
        if uvc is None:
            x0, y0, x1, y1 = rects[kind]; c = x.mean(0); lo, hi_ = x[:, 1].min(), x[:, 1].max()
            if kind in ('scarf', 'cloth', 'hood'): own = suv if kind == 'scarf' else huv if kind == 'hood' else ties.pop(0).uv; u, v_ = (own[..., i] / own[..., i].max() for i in (0, 1)); uvc = np.stack([x0 + (x1 - x0) * (.04 + .92 * u), y0 + (y1 - y0) * (.03 + .94 * v_)], -1)
            else: a, h = around(x, c); a = wrapped(a, t) / 1.12; uvc = np.stack([x0 + (x1 - x0) * (.02 + .96 * np.clip(a, 0, 1)), y1 - (y1 - y0) * (.03 + .94 * ((h - lo) / max(hi_ - lo, 1e-6))[t])], -1)
        if name == 'eye': x0, y0, x1, y1 = rects['boot']; uvc = np.full(uvc.shape, 0.) + [(x0 + x1) / 2, (y0 + y1) / 2] + (uvc - uvc.mean((0, 1))) * .02
        if uvc is not s.px and kind not in ('scarf', 'cloth', 'hood'):        # what lies outside is laid down last and wins
            m = x[t].mean(1) - x.mean(0); o_ = np.argsort(np.hypot(m[:, 0], m[:, 2])); t, uvc = t[o_], uvc[o_]
        n = look.normals(x, t); vi, ti, uv = weld(t, uvc); hx, hn = x[vi], n[vi]; ao = shut_in(hx, hn, ax, an); whole_ = ti; see = ao[ti].max(1) > (.03 if name == 'coat' else 0 if name in ('roll', 'shaft', 'grip') else -1 if name == 'hood' else .06); ti = ti[see]; hi.append(1); less, said = simplify(hx, hn, ti, BUDGET[name], .010 if name == 'coat' else .003 if name == 'hood' else .004); print(f'  {name}: {said}, open {ao.mean():.2f}'); used, inv = np.unique(less, return_inverse=True); lt = inv.reshape(-1, 3); lx = hx[used]; _, w1, w2 = np.unique(np.round(lx / 1e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); ln = look.normals(lx[w1], w2.ravel()[lt])[w2.ravel()]
        bake(sh, uv, whole_, hx, hn, ao, uv[used], lt, lx, ln, name not in ('eye',)); XX.append(lx); NN.append(ln); UV.append(uv[used]); TT.append(lt + o); o += len(lx); W = W if np.ndim(W) < 2 else few(W, name == 'trouser'); full = np.zeros((len(used), Kb + cw.shape[1]))
        if name == 'coat': full[:, Kb:] = cw[vi[used]]
        elif np.ndim(W) == 0: full[:, Kb:] = cw[W]
        elif np.ndim(W) == 1: full[:, Kb:] = cw[W[vi[used]]]
        else: full[:, :Kb] = W[vi[used]] / W[vi[used]].sum(1, keepdims=True)
        WW.append(full); tag += [name] * len(lx)
    X, N, U, Tt, W = map(np.concatenate, (XX, NN, UV, TT, WW)); use = np.flatnonzero(W.max(0) > .004); W = W[:, use]; M = np.zeros((len(P), len(use), 3, 4)); bn = []
    for k, b in enumerate(use):
        if b >= Kb: M[:, k] = T[:, b - Kb]; bn.append(f'cloth{b - Kb}'); continue
        name = fg.BONES[b]; bn.append(name)
        for i in range(len(P)): R = P[i][name][0] @ P0[name][0].T; M[i, k, :, :3] = R; M[i, k, :, 3] = P[i][name][1] - R @ P0[name][1]
    more = {}
    if 'open' in has:
        side = 'L' if who == 'cream' else 'R'; parts_ = open_umbrella(P0, side, high=TALL[who]); hand = 'hand' + side; b = IX[hand]; k = int(np.flatnonzero(use == b)[0]); ux, ut, uu, uk, o = [], [], [], [], 0
        for name, x, t, uv in parts_: ux.append(x); ut.append(np.asarray(t) + o); uu.append(uv if uv is not None else np.zeros((len(x), 2))); uk.append(np.full(len(x), {'canopy': 0, 'rib': 1, 'shaft': 2, 'handle': 3}[name])); o += len(x)
        more = dict(ux=np.concatenate(ux), ut=np.concatenate(ut), uu=np.concatenate(uu), uk=np.concatenate(uk), ub=k); print(f"  umbrella {len(more['ut'])} triangles")
    save(sh, who); np.savez(os.path.join(OUT, f'{who}_fig.npz'), x=X, n=N, uv=U / SIDE, t=Tt, W=W, M=M, bones=np.array(bn), period=period, speed=v, neck=P0['neck'][1], head=P0['head'][1], tag=np.array(tag), **more); print(f'{who}: {len(Tt)} triangles, {len(X)} points, {len(use)} bones, {time.time() - t0:.0f} s')


EYE, EYES = .030, []       # height over the joint of the head; place on the sheet of the skin, metres in its height


def small_paint(s, kind, r, who):
    """Skin, wool cap, hair, scarf, tights, boots, rolled umbrella: each in its box."""
    x0, y0, x1, y1 = r; m = 5; at = (slice(max(y0 - m, 0), y1 + m), slice(max(x0 - m, 0), x1 + m)); shp = s.H[at].shape; yy, xx = np.indices(shp, dtype=f32); u, v = (xx - m) / (x1 - x0), (yy - m) / (y1 - y0); n = Noise(len(kind) * 7 + 1); mm = s.mm; fine = n.fbm(shp, 5 / mm, n=2); H, A, M = np.zeros(shp, f32), np.ones(shp, f32), np.zeros(shp, f32); c = TONES[who][kind]; C = np.tile(rgb(c), shp + (1,)).astype(f32); R = np.full(shp, .8, f32)
    if kind == 'cloth': C *= (1 + .055 * fine)[..., None]; R[:] = .92; e = np.abs(np.abs(u - .5) - .36); H = .06 * fine - .5 * np.exp(-(e * (x1 - x0) * mm / .9) ** 2)
    if kind == 'skin':
        # Seen by lamplight under an umbrella: the sockets lie in the dark, brows and mouth can be told. A plain face read as an egg (S5, 27 Dec 04:57).
        C *= (1 + .05 * fine)[..., None]; R[:] = .62; spot = lambda a, b, wide, tall: np.exp(-((u - a) * .59 / wide) ** 2 - ((v - b) * EYES[0][2] / tall) ** 2); mid = np.mean([e[0] for e in EYES]); low = np.mean([e[1] for e in EYES]); m_ = 1 / EYES[0][2]
        for a, b, _ in EYES: C *= (1 - .62 * spot(a, b, .017, .011))[..., None]; k = .75 * spot(a + (a - mid) * .1, b - .019 * m_, .017, .0042); C += (rgb(TONES[who]['hair']) - C) * k[..., None]
        for side in (-1, 1): C *= (1 - .30 * spot(mid + side * .014 / .59, low + .040 * m_, .009, .008) - .22 * spot(mid + side * .047 / .59, low + .040 * m_, .016, .026))[..., None]
        k = .6 * spot(mid, low + .066 * m_, .019, .0055); C += (rgb(0x4a2a26) - C) * k[..., None]; C *= (1 - .25 * spot(mid, low + .080 * m_, .016, .006))[..., None]
    if kind == 'knit': rib = np.abs(np.sin(u * 1.12 * np.pi * 46)) ** .7; st = .75 + .25 * np.sin(v * (y1 - y0) * mm / 5.0 * 2 * np.pi + np.abs((u * 1.12 * 46) % 1 - .5) * 6); H = 1.6 * rib * st; C *= (.50 + .65 * rib * st + .08 * fine)[..., None]; A = .55 + .45 * rib; R[:] = .95
    if kind == 'hood': cr = n.fbm(shp, 60 / mm, 34 / mm, n=4); H = .9 * cr + .15 * fine; C *= (1 + .05 * fine + .07 * cr)[..., None]; R[:] = .60 - .05 * cr; seam = np.minimum(u, 1 - u); st = np.exp(-((seam - .012) / .003) ** 2) + np.exp(-((v - .062) / .006) ** 2); H -= .8 * st; C *= (1 - .22 * st)[..., None]; C *= np.where(v > .755, .62, 1.)[..., None]; dr = ramp(n.fbm(shp, 3.0 / mm, n=1), 1.05, 1.5); H += .7 * dr; R -= .30 * dr; C *= (1 - .12 * dr)[..., None]
    if kind == 'hair': st = n.fbm(shp, 1.6 / mm, 60 / mm, n=3); lock = n.fbm(shp, 9 / mm, 120 / mm, n=2); H = .5 * st + 1.2 * lock; C *= np.clip(.85 + .30 * st + .30 * lock, .3, 1.8)[..., None]; R[:] = .48 + .06 * st; A = np.clip(.8 + .25 * lock, .4, 1)
    if kind == 'scarf': g1 = np.abs(np.sin(u * np.pi * 24)); H = 1.0 * g1 + .4 * fine; C *= (.66 + .42 * g1 + .12 * fine)[..., None]; R[:] = .95; b = ramp(np.abs(((v * 7) % 1) - .5), .30, .34); C *= (1 - .35 * b)[..., None]
    if kind == 'trouser': tw = .5 - .5 * np.cos(2 * np.pi * (xx + yy) * mm / 2.4); H = .10 * tw + .2 * n.fbm(shp, 30 / mm, 12 / mm, n=3); C *= (.86 + .20 * tw + .08 * fine)[..., None]; R[:] = .92; w = ramp(v + .05 * n.fbm(shp, 20 / mm, n=3), .72, .98); C *= (1 - .40 * w)[..., None]; R -= .14 * w
    if kind == 'bag': C *= (1 + .12 * fine + .06 * n.fbm(shp, 40 / mm, n=3))[..., None]; R[:] = .8; H = .3 * fine
    if kind == 'glove': C *= (1 + .12 * fine)[..., None]; R[:] = .6; H = .15 * fine
    if kind == 'tights': C *= (1 + .08 * fine)[..., None]; R[:] = .8
    if kind == 'boot': cr = n.fbm(shp, 14 / mm, 7 / mm, n=3); H = .4 * cr; C *= (1 + .15 * cr)[..., None]; R[:] = .82 + .05 * cr; w = ramp(v, .80, .86); C *= (1 - .45 * w)[..., None]; dr = ramp(n.fbm(shp, 3.2 / mm, n=1), 1.15, 1.6) * (1 - w); H += .9 * dr; R -= .45 * dr; C *= (1 - .15 * dr)[..., None]
    if kind == 'roll': C *= (1 + .10 * fine)[..., None]; R[:] = .34
    if kind == 'grip': C *= (1 + .2 * n.fbm(shp, 3 / mm, 30 / mm, n=2))[..., None]; R[:] = .40
    s.H[at], s.C[at], s.R[at], s.A[at], s.M[at] = H, C, R, A, M


TONES = {'awning': dict(cloth=0x7a6650, skin=0x66503f, glove=0x2b211c, knit=0x3c4042, hair=0x2a1e18, scarf=0x5c3a35, tights=0x1c1c20, boot=0x2a1f19, roll=0x1b2027, grip=0x3f2a1c),
         'window': dict(skin=0x614a3b, glove=0x614a3b, hair=0x231a15, scarf=0x4c5257, trouser=0x3a4048, boot=0x2c2420, bag=0x5a5140),
         'grey': dict(skin=0x6c5546, glove=0x1d1b1a, hair=0x55504a, scarf=0x2a2f38, trouser=0x2a2b2f, boot=0x1c1816),
         'rain': dict(skin=0x5b453a, glove=0x201b18, hair=0x1d1613, scarf=0x39403a, trouser=0x2c2a27, boot=0x17130f),
         'cream': dict(cloth=0x35332d, knit=0x4a3836, skin=0x745a4b, glove=0x33241d, hair=0x4a3122, scarf=0x3a2a2b, tights=0x201f22, boot=0x1b130e)}


def bake(sh, huv, ht, hx, hn, ao, luv, lt, lx, ln, big):
    """What the few triangles have lost, written into the sheet: the turn of the surface, and how open it lies."""
    if not hasattr(sh, 'bend'): sh.bend = np.zeros(sh.shape + (2,), f32); sh.open = np.ones(sh.shape, f32)
    y, x, k, w = raster(huv[ht], sh.shape); nh = np.zeros(sh.shape + (3,), f32); nh[y, x] = norm((hn[ht[k]] * w[..., None]).sum(1)) if big else 0; op = np.ones(sh.shape, f32); op[y, x] = (ao[ht[k]] * w).sum(1) if big else .8; have = np.zeros(sh.shape, bool); have[y, x] = True
    y, x, k, w = raster(luv[lt], sh.shape); m = have[y, x]; y, x, k, w = y[m], x[m], k[m], w[m]; a, b, c = (luv[lt[:, i]] for i in range(3)); p, q, r = (lx[lt[:, i]] for i in range(3)); d1, d2, e1, e2 = b - a, c - a, q - p, r - p; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-9, 1e-9, det)[:, None]; T = norm((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det); B = norm((e2 * d1[:, :1] - e1 * d2[:, :1]) / det); n = norm((ln[lt[k]] * w[..., None]).sum(1)); t = T[k]; t = norm(t - (t * n).sum(1, keepdims=True) * n); b_ = np.cross(n, t); b_ *= np.sign((b_ * B[k]).sum(1, keepdims=True)); N = nh[y, x]; z = np.maximum((N * n).sum(1), .25); sh.bend[y, x] = big * np.stack([(N * t).sum(1) / z, -(N * b_).sum(1) / z], 1).clip(-1.6, 1.6); sh.open[y, x] = op[y, x]


def save(s, who):
    H = cv2.GaussianBlur(s.H, (0, 0), .5); gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * s.mm); gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * s.mm); n = np.stack([-gx + s.bend[..., 0], gy + s.bend[..., 1], np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); a = np.clip(s.A * (.25 + .75 * s.open), .08, 1); c = np.clip(s.C * (.72 + .28 * s.open)[..., None], .01, .95); orm = np.stack([a, np.clip(s.R, .2, 1), np.clip(s.M, 0, 1)], -1)
    for k, v in (('c', c), ('n', n * .5 + .5), ('orm', orm)): cv2.imwrite(os.path.join(OUT, f'{who}_{k}.png'), np.round(v[..., ::-1] * 255).astype(np.uint8))


VIEWS = ((0, (-2.6, 1.45, -2.4), .86, 62), (0, (3.2, 1.45, 1.6), .86, 62), (0, (-1.0, 1.6, 3.6), .86, 62), (0, (-1.0, 1.6, -1.5), 1.35, 62), (0, (-.7, 1.5, -1.8), .95, 62))
THREE = ((0, (0, 1.7, -3.1), 1.25, 85), (12, (.8, 1.7, -3.0), 1.25, 85), (24, (-3.1, 1.7, 0), 1.25, 85), (6, (3.0, 1.7, -.6), 1.25, 85), (0, (0, 1.7, 3.1), 1.25, 85), (18, (.7, 2.4, 3.0), 1.25, 85))       # O1, 27 Dec 08:00: from the front, the side and behind at 3 m


def show(who, views=VIEWS, name='look'):
    from PIL import Image
    d = np.load(os.path.join(OUT, f'{who}_fig.npz')); c, n = (cv2.imread(os.path.join(OUT, f'{who}_{k}.png'))[..., ::-1] / 255. for k in ('c', 'n')); im = []; X1 = np.concatenate([d['x'], np.ones((len(d['x']), 1))], 1)
    # Cut every triangle in four twice, so that the sheet shows between the points
    ground = (np.array([[-4, .0, -4], [4, .0, -4], [4, .0, 4], [-4, .0, 4]], float), np.array([[0, 2, 1], [0, 3, 2]]), (.10, .10, .11), .1)
    for i, e, tg, mm in views:
        M = np.einsum('vb,bij->vij', d['W'], d['M'][i]); x = np.einsum('vij,vj->vi', M, X1); nn = norm(np.einsum('vij,vj->vi', M[..., :3], d['n'])); t, uv = d['t'], d['uv']
        for _ in range(3):
            E = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.ravel().reshape(3, -1).T + len(x); mid = lambda a: np.concatenate([a, (a[u[:, 0]] + a[u[:, 1]]) / 2]); x, nn, uv = mid(x), norm(mid(nn)), mid(uv); t = np.concatenate([np.stack([t[:, 0], inv[:, 0], inv[:, 2]], 1), np.stack([inv[:, 0], t[:, 1], inv[:, 1]], 1), np.stack([inv[:, 2], inv[:, 1], t[:, 2]], 1), inv])
        px = np.clip((uv * SIDE).astype(int), 0, SIDE - 1); col = c[px[:, 1], px[:, 0]] ** 2.2; ts = n[px[:, 1], px[:, 0]] * 2 - 1; a, b, q = t.T; d1, d2, e1, e2 = uv[b] - uv[a], uv[q] - uv[a], x[b] - x[a], x[q] - x[a]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]; Tg, Bg = np.zeros_like(x), np.zeros_like(x); tt, bb = norm((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det), norm((e2 * d1[:, :1] - e1 * d2[:, :1]) / det)
        for k in range(3): np.add.at(Tg, t[:, k], tt); np.add.at(Bg, t[:, k], bb)
        Tg = norm(Tg - (Tg * nn).sum(1, keepdims=True) * nn); Bt = np.cross(nn, Tg); Bt *= np.sign((Bt * Bg).sum(1, keepdims=True)); shade = norm(Tg * ts[:, :1] - Bt * ts[:, 1:2] + nn * ts[:, 2:]); brolly = [] if 'ux' not in d else [(np.einsum('ij,vj->vi', d['M'][i][int(d['ub'])], np.concatenate([d['ux'], np.ones((len(d['ux']), 1))], 1)), d['ut'][:, ::-1] if e[1] < 1.5 else d['ut'], (.03, .03, .035) if who == 'grey' else (.5, .47, .4), .3)]; im.append(look.picture([(x, t, col, .25, shade), ground] + brolly, e, (0, tg, 0), mm if tg < 1 or views is not VIEWS else 95, (560, 860), radius=1.3))
    Image.fromarray(np.concatenate(im, 1)).save(os.path.join(OUT, f'{who}_{name}.png'))


if __name__ == '__main__':
    who = [a for a in sys.argv[1:] if a[0] != '-'][0]
    if '--show' not in sys.argv: whole(who)
    show(who, *((THREE, 'three') if '--three' in sys.argv else ()))
