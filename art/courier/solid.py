"""Solids for the machine, the helmet and the boots. Every maker returns (points, triangles). Metres, axes of the game. O4."""
import numpy as np
from mesh import norm


class Part(tuple):
    """(points, triangles) and, where the maker knows it, the place of every corner on its sheet: u turns round the thing (whole numbers fit), v metres along it."""
    uv = None
    def __new__(c, x, f, uv=None): o = super().__new__(c, (x, f)); o.uv = uv; return o


uv_of = lambda p: getattr(p, 'uv', None)


def grid(nu, nv, close_u=False, close_v=False):
    """Triangles of a grid of points [v][u]."""
    a = np.arange(nu * nv).reshape(nv, nu); u1 = np.roll(a, -1, 1) if close_u else a[:, 1:]; u0 = a if close_u else a[:, :-1]
    if close_v: p, q, r, s = u0, u1, np.roll(u1, -1, 0), np.roll(u0, -1, 0)
    else: p, q, r, s = u0[:-1], u1[:-1], u1[1:], u0[1:]
    p, q, r, s = (k.ravel() for k in (p, q, r, s)); return np.concatenate([np.stack([p, q, r], 1), np.stack([p, r, s], 1)])


def grid_uv(U, V):
    """Corners for `grid`: U and V have one entry more than the grid has lines when it closes."""
    c = np.stack(np.meshgrid(U, V), -1).astype(float); p, q, r, s = (k.reshape(-1, 2) for k in (c[:-1, :-1], c[:-1, 1:], c[1:, 1:], c[1:, :-1])); return np.concatenate([np.stack([p, q, r], 1), np.stack([p, r, s], 1)])


def join(*parts):
    xs, ts, us, n = [], [], [], 0
    for q in parts: x, t = q; xs.append(x); ts.append(t + n); us.append(uv_of(q)); n += len(x)
    return Part(np.concatenate(xs), np.concatenate(ts), None if any(u is None for u in us) else np.concatenate(us))


def move(part, R=None, t=(0, 0, 0)): x, f = part; return Part((x if R is None else x @ np.asarray(R).T) + np.asarray(t, float), f, uv_of(part))


def mirror(part): x, f = part; u = uv_of(part); return Part(x * [-1, 1, 1], f[:, ::-1], None if u is None else u[:, ::-1])


def soften(profile, r=.0015, n=2):
    """Rounds the corners of an open or closed 2D line, so that edges catch light."""
    p = np.asarray(profile, float); out = [p[0]]
    for a, b, c in zip(p[:-2], p[1:-1], p[2:]):
        u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        if lu < 1e-9 or lv < 1e-9: continue
        k = min(r, lu * .45, lv * .45); s, e = b + u / lu * k, b + v / lv * k
        if abs(np.cross(u / lu, v / lv)) < .05: out.append(b); continue
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * b + t * t * e)
    out.append(p[-1]); return np.array(out)


def lathe(profile, n=40, r=.0015, seg=2):
    """Turned about y. profile: (radius, y) from bottom to top along the outside."""
    p = soften(profile, r, seg) if r else np.asarray(profile, float); a = np.arange(n) / n * 2 * np.pi
    x = np.stack([p[:, :1] * np.cos(a), np.repeat(p[:, 1:], n, 1), -p[:, :1] * np.sin(a)], -1); return Part(x.reshape(-1, 3), grid(n, len(p), True), grid_uv(np.linspace(0, 1, n + 1), np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]))


def frames(p, up=None, close=False):
    """Tangent, side and normal along a line, turned as little as possible."""
    p = np.asarray(p, float); t = norm((np.roll(p, -1, 0) - np.roll(p, 1, 0)) if close else np.gradient(p, axis=0))
    if up is not None: n = norm(np.asarray(up) - np.sum(np.asarray(up) * t, 1, keepdims=True) * t); return t, np.cross(t, n), n
    n = np.zeros_like(p); k = np.argmin(np.abs(t[0])); e = np.eye(3)[k]; n[0] = norm(e - e @ t[0] * t[0])
    for i in range(1, len(p)): v = n[i - 1] - n[i - 1] @ t[i] * t[i]; n[i] = norm(v)
    return t, np.cross(t, n), n


def curve(points, n=24, close=False):
    """Smooth line through points (Catmull-Rom), evenly spaced."""
    q = np.asarray(points, float)
    q = np.concatenate([q[-1:], q, q[:2]]) if close else np.concatenate([2 * q[:1] - q[1:2], q, 2 * q[-1:] - q[-2:-1]]); out = []
    for a, b, c, d in zip(q, q[1:], q[2:], q[3:]):
        t = np.linspace(0, 1, 16, endpoint=False)[:, None]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    p = np.concatenate(out + ([q[-2:-1]] if not close else [q[1:2]])); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    u = np.linspace(0, s[-1], n + 1)[:-1] if close else np.linspace(0, s[-1], n); return np.stack([np.interp(u, s, p[:, k]) for k in range(3)], 1)


def sweep(line, section, up=None, close=False, cap=True):
    """section: closed 2D outline (side, normal), counter-clockwise seen along the line, or one for every point of the line."""
    t, b, n = frames(line, up, close); s = np.asarray(section, float); s = np.broadcast_to(s, (len(line),) + s.shape[-2:])
    x = np.asarray(line)[:, None] + b[:, None] * s[..., :1] + n[:, None] * s[..., 1:]; m = s.shape[1]; f = grid(m, len(line), True, close)[:, ::-1]; L = np.asarray(line, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.concatenate([L, L[:1]]) if close else L, axis=0), axis=1))]; q = np.concatenate([s[0], s[0][:1]]); q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; uv = grid_uv(q / q[-1], L)[:, ::-1]
    if cap and not close:
        k = np.arange(1, m - 1); o = (len(line) - 1) * m; f = np.concatenate([f, np.stack([0 * k, k, k + 1], 1), np.stack([0 * k + o, o + k + 1, o + k], 1)]); uv = np.concatenate([uv, np.zeros((len(k), 3, 2)), np.full((len(k), 3, 2), [0, L[-1]])])
    return Part(x.reshape(-1, 3), f, uv)


def ring(r, n=12, ry=None): a = np.arange(n) / n * 2 * np.pi; return np.stack([r * np.cos(a), (r if ry is None else ry) * np.sin(a)], 1)


def band(w, h, r=None, n=2):
    """Flat strap section with round edges."""
    r = min(h * .49, w * .49) if r is None else r; out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n + 1)): out.append((cx + r * np.cos(a), cy + r * np.sin(a)))
    return np.array(out)


def tube(points, r, n=12, m=None, close=False, up=None):
    line = curve(points, m or max(8, len(points) * 8), close); return sweep(line, ring(r, n), up, close)


def box(size, r=.003, n=2):
    """Box with round edges, middle at the origin."""
    h = np.asarray(size, float) / 2; xs, ts, us, o = [], [], [], 0; r = min(r, h.min() * .98)
    g = lambda k: np.r_[-h[k], -h[k] + r * np.linspace(0, 1, n + 1)[1:], h[k] - r * np.linspace(1, 0, n + 1)[:-1], h[k]]
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3; U, V = np.meshgrid(g(b), g(c))
        for s in (-1, 1):
            p = np.zeros(U.shape + (3,)); p[..., a] = s * h[a]; p[..., b], p[..., c] = U, V; p = p.reshape(-1, 3); q = np.clip(p, -(h - r), h - r); x = q + r * norm(p - q); f = grid(U.shape[1], U.shape[0])
            u = p[f][..., [b, c]] / [.25, 1]; xs.append(x); ts.append((f if s > 0 else f[:, ::-1]) + o); us.append(u if s > 0 else u[:, ::-1]); o += len(x)
    return Part(np.concatenate(xs), np.concatenate(ts), np.concatenate(us))


def aim(d, up=(0, 1, 0)):
    """Rotation that lays y along d."""
    y = norm(np.asarray(d, float)); x = np.cross(np.asarray(up, float), y); x = norm(x) if np.linalg.norm(x) > 1e-4 else np.array([1., 0, 0]); return np.stack([x, y, np.cross(x, y)], 1)


def bolt(p, d, r=.004, h=.003):
    """Hexagon head with a washer."""
    return move(join(lathe([(0, 0), (r * 1.7, 0), (r * 1.7, h * .3), (0, h * .3)], 16, .0002, 1), lathe([(r, h * .3), (r, h), (r * .85, h * 1.12), (0, h * 1.15)], 6, 0)), aim(d), p)


def surface(value, lo, hi, step):
    """Skin of `value(points) < 0` in a box, as smooth quads cut in two (surface nets)."""
    ax = [np.arange(a, b + step, step) for a, b in zip(lo, hi)]; X = np.stack(np.meshgrid(*ax, indexing='ij'), -1); v = value(X.reshape(-1, 3)).reshape(X.shape[:3]); inside = v < 0
    n = np.array(v.shape); acc = np.zeros(tuple(n - 1) + (3,)); cnt = np.zeros(tuple(n - 1)); quads = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3; s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[a], s1[a] = slice(0, -1), slice(1, None); A, B = v[tuple(s0)], v[tuple(s1)]; cross = (A < 0) != (B < 0)
        i = np.argwhere(cross); ta = A[cross] / (A[cross] - B[cross]); p = i.astype(float); p[:, a] += ta
        ok = np.all((i[:, [b, c]] > 0) & (i[:, [b, c]] < n[[b, c]] - 1), 1); cells = []
        for db, dc in ((0, 0), (1, 0), (1, 1), (0, 1)):
            j = i.copy(); j[:, b] -= db; j[:, c] -= dc; k = np.all((j >= 0) & (j < n - 1), 1); np.add.at(acc, tuple(j[k].T), p[k]); np.add.at(cnt, tuple(j[k].T), 1); cells.append(j)
        q = np.stack([np.ravel_multi_index(np.clip(j, 0, n - 2).T, n - 1) for j in cells], 1)[ok]; flip = inside[tuple(i[ok].T)]; q[~flip] = q[~flip][:, ::-1]; quads.append(q)
    q = np.concatenate(quads); used, inv = np.unique(q, return_inverse=True); q = inv.reshape(-1, 4); x = (acc.reshape(-1, 3)[used] / np.maximum(cnt.ravel()[used], 1)[:, None]) * step + np.asarray(lo); return x, q
