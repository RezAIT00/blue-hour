"""Helmet, boots, gloves, the turbine pack and the harness. Every part: name, material, points, triangles, and the bone (or weights) that carries it. O4.
All rigid things are built in the reference pose of the bone they hang on (figure.py) and then moved into the cutting pose."""
import numpy as np
import figure as fg, mesh as ms, solid as so
from figure import IX, build, fk, model_turns, norm, rx, ry, rz, D
from solid import join, move, mirror, lathe, tube, sweep, band, box, bolt, aim, curve, ring, grid
from look import normals

# ---------- helmet ----------
HEAD = np.array([0, 1.640, -.034])            # middle of the shell in the reference pose


def shell_radius(d):
    """Distance of the shell from the middle in direction d. Ours: a round crown, a jaw that comes forward and is cut square below, a low spine over the top that ends in a short tail."""
    x, y, z = d.T; a = np.where(z < 0, .168, .158); b = np.where(y > 0, .148, .150); r = (np.abs(x / .131) ** 2.25 + np.abs(y / b) ** 2.25 + np.abs(z / a) ** 2.25) ** (-1 / 2.25)
    jaw = np.exp(-(((y + .52) / .26) ** 2 + (x / .40) ** 2)) * np.clip(-z, 0, 1); r += .027 * jaw
    spine = np.exp(-(x / .16) ** 4) * np.clip((y + .15 + np.clip(z, 0, 1) * .5) / .35, 0, 1); r += .0045 * spine * np.clip((z + .75) / .2, 0, 1)
    tail = np.exp(-(((y - .16) / .22) ** 2 + (x / .36) ** 2)) * np.clip(z, 0, 1) ** 2; r += .008 * tail
    brow = np.exp(-(((y - .40) / .055) ** 2)) * np.clip(-z - .3, 0, 1) * 1.4 * np.exp(-(x / .62) ** 4); r += .008 * brow
    return r


def visor_edge(s):
    """Outline of the opening: directions for s in 0..2 pi. 200 degrees wide, a hand high."""
    c, t = np.cos(s), np.sin(s); e = 2 / 2.8; u, w = np.sign(c) * np.abs(c) ** e, np.sign(t) * np.abs(t) ** e; az = u * 1.62; el = .055 + w * .345 - .07 * np.abs(u) ** 2.2 * (w < 0) * w - .10 * np.abs(u) ** 2
    return np.stack([np.sin(az) * np.cos(el), np.sin(el), -np.cos(az) * np.cos(el)], 1)


def neck_edge(s):
    """Lower rim, seen from the same angles as the opening above it."""
    c, t = np.cos(s), np.sin(s); x, z = .098 * c, .118 * t + .012; y = -.118 - .022 * np.clip(-z / .12, 0, 1) + .012 * np.clip(z / .12, 0, 1); d = np.stack([x, y, z], 1); return norm(d)


def helmet():
    n, m = 96, 46; s = np.arange(n) / n * 2 * np.pi
    # Shell: from the edge of the opening round the head to the rim at the neck. Going out from the opening upwards one comes over the crown to the nape.
    A = visor_edge(s); B = neck_edge(s) ; rows = []
    pole = norm(np.array([0, .08, -1.])); low = norm(np.array([0, -1., .06]))
    def log_polar(d):         # stereographic from the point between, then Moebius with the two holes at 0 and infinity
        e2 = norm(np.cross(np.cross(pole, low), pole)); e1 = np.cross(e2, pole); w = (d @ e1 + 1j * (d @ e2)) / (1 + d @ pole); l = (low @ e1 + 1j * (low @ e2)) / (1 + low @ pole); return np.log(w / (1 - np.conj(l) / abs(l) ** 2 * w * 1)), (e1, e2, l)
    la, (e1, e2, l) = log_polar(A); lb, _ = log_polar(B); k = np.conj(l) / abs(l) ** 2
    # radius of both edges as functions of the same angle
    th = np.linspace(-np.pi, np.pi, n, endpoint=False)
    def at(lg): o = np.argsort(lg.imag); a, r = lg.imag[o], lg.real[o]; return np.interp(th, np.r_[a[-1] - 2 * np.pi, a, a[0] + 2 * np.pi], np.r_[r[-1], r, r[0]])
    ra, rb = at(la), at(lb); t = np.linspace(0, 1, m)[:, None]; g = np.exp(ra + (rb - ra) * t + 1j * th); w = g / (1 + k * g); q = np.abs(w) ** 2
    d = ((2 * w.real / (1 + q))[..., None] * e1 + (2 * w.imag / (1 + q))[..., None] * e2 + ((1 - q) / (1 + q))[..., None] * pole).reshape(-1, 3); d = norm(d)
    x = d * shell_radius(d)[:, None]; f = grid(n, m, True)
    if np.einsum('ij,ij->i', x[f[:, 0]], np.cross(x[f[:, 1]], x[f[:, 2]])).sum() < 0: f = f[:, ::-1]
    edge, rim = x[:n], x[-n:]; out = [('helmet', 'helmet', (x, f))]
    inner = np.concatenate([edge, edge * .955, rim[::-1] * 0 + rim * .93, rim]);
    lip = lambda e, k, flip: (np.concatenate([e, e * k]), grid(n, 2, True)[:, ::-1] if flip else grid(n, 2, True))
    out.append(('lining', 'rubber', join(lip(edge, .93, True), lip(rim, .86, False), lip(rim * .86, .4, False))))
    out.append(('gasket', 'rubber', sweep(so.curve(edge[::6] * 1.001, 96, True), ring(.0042, 8), None, True)))
    out.append(('trim', 'rubber', sweep(so.curve(rim[::6], 96, True), ring(.0050, 8), None, True)))
    # Visor: one smooth curved pane that overlaps the opening
    c = norm(A.mean(0)); rad = np.linspace(0, 1, 18)[1:, None, None]; dv = norm(c + (A - c)[None] * rad * 1.035).reshape(-1, 3); smooth_r = lambda d: (np.abs(d[:, 0] / .134) ** 2.2 + np.abs(d[:, 1] / .168) ** 2.2 + np.abs(d[:, 2] / .1735) ** 2.2) ** (-1 / 2.2)
    ed = norm(c + (A - c) * 1.035); lift = 0
    xv = np.concatenate([(c * smooth_r(c[None]))[None], dv * smooth_r(dv)[:, None]]); fv = np.concatenate([np.stack([np.zeros(n, int), 1 + (np.arange(n) + 1) % n, 1 + np.arange(n)], 1), grid(n, 17, True)[:, ::-1] + 1])
    if np.einsum('ij,ij->i', xv[fv[:, 0]], np.cross(xv[fv[:, 1]], xv[fv[:, 2]])).sum() < 0: fv = fv[:, ::-1]
    e0 = xv[-n:]; xv2, fv2 = np.concatenate([xv, e0 * .982]), np.concatenate([fv, grid(n, 2, True) + len(xv) - n]); out.append(('visor', 'visor', (xv2, fv2)))
    for sx in (-1, 1):       # the hinges, turned from bar
        dd = norm(np.array([sx * 1., .02, .02])); p = dd * (shell_radius(dd[None])[0] - .001); out.append((f'hinge{sx}', 'aluminium', move(lathe([(0, 0), (.0175, 0), (.0175, .004), (.0150, .0062), (.0060, .0062), (.0060, .0040), (0, .0040)], 28, .0008), aim(dd), p)))
    # Vent in the jaw: a slot with a wire mesh behind it
    dd = norm(np.array([0, -.50, -.92])); p = dd * (shell_radius(dd[None])[0] - .0015); R = aim(dd); out.append(('vent', 'rubber', move(box((.056, .004, .013), .0019), R, p)))
    out.append(('ventBars', 'aluminium', join(*[move(box((.0022, .0052, .013), .0008), R, p + R @ np.array([k * .0085, 0, 0])) for k in range(-3, 4)])))
    return [(a, b, move((p[0] * [.955, .935, .945], p[1]), None, HEAD), 'head') for a, b, p in out]  # O1: a head, not a ball


# ---------- boots ----------
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def capsule(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip((p - a) @ d / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)


def boots(g):
    """Right boot in the reference pose, left one mirrored. Leather to above the ankle, a welted sole with a heel."""
    out = []; a = g.at['footR'] * 0; at = fk(g, {})['footR'][1]; toe = fk(g, {})['toeR'][1]; X = at[0]; S = fg.SOLE; heel, tip = at[2] + .062, at[2] - .196
    def upper(p):
        q = p - [X, 0, 0]; lift = np.clip((at[2] - .13 - p[:, 2]) / .07, 0, 1) ** 2 * .010
        ankle = capsule(q, (0, .13, at[2] + .004), (0, .30, at[2] + .012), .050, .062); back = capsule(q, (.0, S + .034, at[2] + .026), (0, .12, at[2] + .012), .036, .044)
        mid = capsule(q, (.002, S + .043, at[2] - .03), (.002, S + .026, at[2] - .115), .041, .036); front = capsule(q * [1, 1.30, 1], (.000, (S + .022) * 1.30, at[2] - .112), (-.006, (S + .021) * 1.30, at[2] - .154), .045, .038)
        d = smin(smin(back, ankle, .03), smin(mid, front, .03), .045); top = p[:, 1] - .292 - .012 * (p[:, 2] - at[2]) / .06; d = np.maximum(d, top); return np.maximum(d, S * .75 + lift * .5 - p[:, 1])
    x, q = so.surface(upper, (X - .075, S * .3, tip - .02), (X + .075, .31, heel + .03), .0055); x = ms.smooth(x, q, 2, .4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); up = (x, f)
    # Outline of the sole
    l = np.linspace(0, 1, 40); z = heel + .004 + (tip - .002 - heel - .004) * (1 - np.cos(l * np.pi)) / 2; u = (heel - z) / (heel - tip)
    w = np.interp(u, [0, .08, .22, .42, .62, .75, .88, .96, 1], [.0, .026, .035, .033, .044, .048, .041, .026, .0]); c = np.interp(u, [0, .4, .7, 1], [0, .002, -.001, -.008]); w = np.maximum(w, .001)
    line = np.concatenate([np.stack([X + c + w, z], 1), np.stack([X + c - w, z], 1)[::-1][1:-1]]); n = len(line); mid = np.array([X, (heel + tip) / 2]); xs = []
    def height(z, y0): k = np.clip((at[2] - .135 - z) / .07, 0, 1); return y0 + k ** 2 * .012
    for y, k in ((0.0, .955), (.0015, .975), (.004, .985), (S * .62, .985), (S * .66, 1.03), (S * .95, 1.035), (S * 1.02, 1.0), (S * 1.02, .5)):
        p = mid + (line - mid) * [k, 1 + (k - 1) * .4]; xs.append(np.stack([p[:, 0], height(p[:, 1], y), p[:, 1]], 1))
    arch = lambda x: x
    xs = np.array(xs); zz = xs[:3, :, 2]; heelcut = np.clip(1 - np.abs((zz - (at[2] - .035)) / .032) ** 4, 0, 1) * .010; xs[:3, :, 1] += heelcut
    x = xs.reshape(-1, 3); f = grid(n, len(xs), True); bottom = np.concatenate([x[:n], [[mid[0], .001, mid[1]]]]); fan = np.stack([np.arange(n), (np.arange(n) + 1) % n, np.full(n, n)], 1)
    if np.einsum('ij,ij->i', x[f[:, 0]] - [X, .015, mid[1]], np.cross(x[f[:, 1]] - [X, .015, mid[1]], x[f[:, 2]] - [X, .015, mid[1]])).sum() < 0: f = f[:, ::-1]
    m = n // 2; strips = np.array([[i, (n - i) % n, (n - i - 1) % n] for i in range(0, m)] + [[i, (n - i - 1) % n, i + 1] for i in range(0, m)]); no = np.cross(x[strips[:, 1]] - x[strips[:, 0]], x[strips[:, 2]] - x[strips[:, 0]])[:, 1]; strips[no > 0] = strips[no > 0][:, ::-1]
    sole = (x, np.concatenate([f, strips])); REF['sole'] = (n, len(xs), len(f))
    def turned(p): W = np.zeros((len(p[0]), len(fg.BONES))); y, z = p[0][:, 1], p[0][:, 2]; t = np.clip((toe[2] + .018 - z) / .036, 0, 1) * np.clip((.13 - y) / .04, 0, 1); c = np.clip((y - .135) / .10, 0, 1); c = c * c * (3 - 2 * c); W[:, IX['toeR']] = t; W[:, IX['calfR']] = (1 - t) * c; W[:, IX['footR']] = (1 - t) * (1 - c); return W
    lace = []
    for k in range(6):       # laces over the instep
        t = k / 5; z0 = at[2] - .105 + .062 * t; y0 = S + .078 + .058 * t ** 1.2 + (t > .7) * .03 * (t - .7) / .3
        pts = np.array([[X - .024, y0 - .012, z0 + .004], [X - .012, y0 + .002, z0 - .003], [X + .012, y0 + .002, z0 - .003], [X + .024, y0 - .012, z0 + .004]]);
        for _ in range(8): v = upper(pts); e = 1e-4; gr = np.stack([upper(pts + np.eye(3)[a] * e) - v for a in range(3)], 1) / e; pts = pts - gr * (v - .0015)[:, None]
        lace.append(tube(pts, .0022, 6, 10))
    for nme, mat, p in (('boot', 'leather', up), ('sole', 'leather', sole), ('laces', 'webbing', join(*lace))):
        W = turned(p); out.append((nme + 'R', mat, p, W)); L = W.copy()
        for b in ('toe', 'foot', 'calf'): L[:, IX[b + 'L']] = W[:, IX[b + 'R']]; L[:, IX[b + 'R']] = 0
        out.append((nme + 'L', mat, mirror(p), L))
    return out


# ---------- the pack ----------
TX, TZ = .128, .262          # axis of each turbine
def turbine(wheel=True):
    """One small jet engine, axis upright, intake above. Radii and lengths of a real one with about 1,100 N."""
    a = lathe([(.0600, 1.262), (.0655, 1.266), (.0655, 1.300), (.0635, 1.303), (.0635, 1.312), (.0655, 1.315), (.0655, 1.372), (.0690, 1.374), (.0690, 1.384), (.0640, 1.387), (.0640, 1.412), (.0665, 1.430), (.0735, 1.446), (.0760, 1.456), (.0740, 1.464), (.0690, 1.464), (.0615, 1.452), (.0560, 1.434), (.0530, 1.405), (.0530, 1.375), (0, 1.375)], 48, .0012)
    spinner = lathe([(.0215, 1.376), (.0215, 1.392), (.0190, 1.408), (.0120, 1.420), (.0045, 1.4255), (0, 1.426)], 24, .001)
    blades = join(*[move(move(box((.0012, .020, .031), .0005, 1), ry(0) @ rz(.55)), ry(k / 11 * 2 * np.pi), ry(k / 11 * 2 * np.pi) @ np.array([0, 1.388, .0365])) for k in range(11)])
    guard = join(*[move(sweep(so.curve([(.071 * np.cos(t), 1.458, .071 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 13)[:-1]], 36, True), ring(.0016, 6), None, True), None, (0, 0, 0))], *[tube([(np.cos(t) * .071, 1.458, np.sin(t) * .071), (np.cos(t) * .045, 1.471, np.sin(t) * .045), (0, 1.476, 0)], .0011, 5, 8) for t in np.linspace(0, 2 * np.pi, 9)[:-1]], sweep(so.curve([(.040 * np.cos(t), 1.4725, .040 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 13)[:-1]], 30, True), ring(.0011, 5), None, True))
    hot = lathe([(.0480, 1.128), (.0560, 1.150), (.0600, 1.160), (.0600, 1.236), (.0640, 1.239), (.0640, 1.248), (.0600, 1.251), (.0600, 1.263)], 48, .0012)
    clamps = join(*[lathe([(.0600, y - .005), (.0618, y - .005), (.0618, y + .005), (.0600, y + .005)], 40, .0004, 1) for y in (1.176, 1.216)], *[move(box((.010, .012, .008), .0015), ry(1.9), ry(1.9) @ np.array([0, y, .0640])) for y in (1.176, 1.216)])
    bolts = join(*[bolt((np.cos(t) * .0665, 1.384, np.sin(t) * .0665), (0, 1, 0), .0022, .0022) for t in np.linspace(0, 2 * np.pi, 13)[:-1]], *[bolt((np.cos(t) * .0622, 1.248, np.sin(t) * .0622), (0, 1, 0), .0020, .0020) for t in np.linspace(0, 2 * np.pi, 13)[:-1]])
    return [('turbineCase', 'aluminium', join(a, spinner) if wheel else a), ('turbineHot', 'titanium', hot), ('turbineSteel', 'steel', join(blades, guard, clamps, bolts) if wheel else join(guard, clamps, bolts))]


def pack(g):
    out = []
    for name, mat, p in turbine():
        for s in (-1, 1):
            q = move(p, None, (TX, 0, TZ))
            if s < 0:
                q = mirror(q)
                if q.uv is not None: q.uv = q.uv * [-1, 1] + [1, 0]      # the plate stays readable on both
            out.append((f'{name}{s}', mat, q, 'pack'))
    N = np.array(fg.CARRIED['nozzleR'])
    # Tail pipe: out of the hot end, outwards past the hip, to the ball joint of the nozzle
    line = curve([(TX, 1.140, TZ), (TX + .004, 1.110, TZ + .001), (TX + .034, 1.078, TZ + .010), (N[0] - .010, 1.060, N[2] - .002), tuple(N + [0, .001, 0])], 26); rad = np.interp(np.linspace(0, 1, 26), [0, .3, 1], [.0490, .0430, .0400]); t, b, n = so.frames(line)
    a = np.arange(28) / 28 * 2 * np.pi; x = line[:, None] + rad[:, None, None] * (b[:, None] * np.cos(a)[None, :, None] + n[:, None] * np.sin(a)[None, :, None]); far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; pipe = so.Part(x.reshape(-1, 3), grid(28, 26, True)[:, ::-1], so.grid_uv(np.linspace(0, 1, 29), far[::-1])[:, ::-1])
    ribs = []
    for k in (3, 12, 23): r = sweep(line[k] + rad[k] * (b[k] * np.cos(a)[:, None] + n[k] * np.sin(a)[:, None]), ring(.0016, 6), None, True); r.uv = np.stack([r.uv[..., 1] / r.uv[..., 1].max(), np.full(r.uv.shape[:2], far[-1] - far[k])], -1); ribs.append(r)      # a weld has the colour of the pipe beside it
    ribs = join(*ribs)
    # The nozzle itself turns about N: a collar and a cone, exit 0.135 m below
    cone = lathe([(.0405, -.018), (.0440, -.012), (.0440, .012), (.0405, .018)], 36, .001); jet = lathe([(.0300, -.100), (.0350, -.132), (.0365, -.132), (.0425, -.050), (.0430, -.016), (.0400, -.010)], 40, .0008); inside = lathe([(.0200, -.04), (.0350, -.131)], 40, 0); inside = (inside[0], inside[1][:, ::-1])
    ball = lathe([(0, -.036)] + [(.0385 * np.cos(t), .0385 * np.sin(t)) for t in np.linspace(-1.1, 1.1, 9)] + [(0, .036)], 32, 0)
    act = join(tube([(-.052, .010, .012), (-.047, -.030, .010), (-.041, -.066, .008)], .0035, 8, 8), move(lathe([(.0065, 0), (.0065, .030), (.003, .034), (.003, .05)], 12, .0006), None, (-.053, .004, .012)))
    for s in (-1, 1):
        m = (lambda p: p) if s > 0 else mirror; B = 'nozzle' + ('R' if s > 0 else 'L')
        out += [(f'pipe{s}', 'titanium', m(join(pipe, ribs, move(ball, None, N))), 'pack'), (f'jet{s}', 'titanium', m(move(jet, None, N)), B), (f'jetIn{s}', 'steel', m(move(join(inside, cone, act), None, N)), B)]
    # Tank between them: a spun aluminium bottle in two steel bands on the frame
    tank = lathe([(0, 1.112), (.030, 1.114), (.048, 1.128), (.0530, 1.148), (.0530, 1.420), (.048, 1.440), (.030, 1.453), (.016, 1.456), (.016, 1.470), (0, 1.470)], 44, .003, 3); cap = lathe([(.0205, 1.466), (.0215, 1.468), (.0215, 1.484), (.0190, 1.488), (.008, 1.488), (0, 1.488)], 18, .001)
    out += [('tank', 'aluminium', move(tank, None, (0, 0, .254)), 'pack'), ('cap', 'brass', move(cap, None, (0, 0, .254)), 'pack')]
    bands = join(*[move(lathe([(.0530, y - .009), (.0545, y - .009), (.0545, y + .009), (.0530, y + .009)], 40, .0004, 1), None, (0, 0, .254)) for y in (1.185, 1.335)], *[move(lathe([(.0528, y - .003), (.0536, y - .003), (.0536, y + .003), (.0528, y + .003)], 40, .0003, 1), None, (0, 0, .254)) for y in (1.15, 1.418)])
    # Frame: bent steel tube on her back, cross bars, arms that end at the hip belt
    r = .0085; hoop = tube([(-.105, 1.030, .150), (-.108, 1.12, .158), (-.108, 1.28, .160), (-.105, 1.42, .152), (-.080, 1.468, .146), (0, 1.476, .146), (.080, 1.468, .146), (.105, 1.42, .152), (.108, 1.28, .160), (.108, 1.12, .158), (.105, 1.030, .150)], r, 12, 70)
    low = tube([(-.105, 1.034, .150), (0, 1.030, .158), (.105, 1.034, .150)], r, 12, 14); bars = [tube([(-.108, y, .159), (0, y, .163), (.108, y, .159)], .007, 10, 10) for y in (1.185, 1.335)]
    hold = [move(box((.022, .016, .050), .003), None, (s * .070, y, .182)) for s in (-1, 1) for y in (1.185, 1.335)]; saddle = [move(lathe([(.0657, y - .010), (.0685, y - .010), (.0685, y + .010), (.0657, y + .010)], 44, .0006, 1), None, (s * TX, 0, TZ)) for s in (-1, 1) for y in (1.284, 1.345)]
    arms = [tube([(s * .105, 1.040, .150), (s * .150, 1.034, .128), (s * .176, 1.032, .085), (s * .182, 1.032, .045)], .0080, 12, 16) for s in (-1, 1)]
    out += [('bands', 'steel', join(bands, *bars, *hold), 'pack'), ('saddle', 'steel', join(*saddle), 'pack'), ('frame', 'steel', join(hoop, low, *arms), 'pack')]
    pad = join(move(box((.200, .150, .030), .012, 3), None, (0, 1.375, .138)), move(box((.190, .120, .030), .012, 3), None, (0, 1.225, .140)), move(box((.250, .078, .030), .012, 3), rx(.10), (0, 1.070, .134))); out.append(('pad', 'leather', pad, 'pack'))
    # Heat shields between jets and legs, held by three bolts
    # Fuel: copper from the foot of the tank to both engines, and a rubber hose with crimped ends
    cu = []
    for s in (-1, 1): cu += [tube([(s * .010, 1.116, .262), (s * .014, 1.092, .272), (s * .040, 1.082, .300), (s * .066, 1.110, .322), (s * .072, 1.180, .330), (s * .084, 1.262, .322), (s * .092, 1.290, .312)], .0032, 8, 40), tube([(s * .030, 1.452, .285), (s * .046, 1.466, .312), (s * .072, 1.440, .330), (s * .088, 1.380, .318), (s * .094, 1.352, .312)], .0026, 8, 30)]
    nuts = [move(lathe([(.0062, 0), (.0062, .009), (.0040, .013), (0, .013)], 6, .0004, 1), aim(d), p) for s in (-1, 1) for p, d in (((s * .093, 1.292, .311), (-s * .35, -.2, .9)), ((s * .095, 1.350, .311), (-s * .35, .2, .9)), ((s * .010, 1.113, .262), (s * .2, -1, .3)), ((s * .030, 1.449, .284), (s * .2, 1, .4)))]
    out += [('fuel', 'copper', join(*cu), 'pack'), ('nuts', 'brass', join(*nuts), 'pack')]
    ecu = join(move(box((.070, .040, .026), .004), None, (0, 1.270, .322)), move(box((.052, .004, .018), .001), None, (0, 1.292, .322))); hose = [tube([(s * .036, 1.262, .324), (s * .052, 1.240, .334), (s * .070, 1.236, .330), (s * .088, 1.246, .318)], .0036, 8, 20) for s in (-1, 1)]; out.append(('ecu', 'rubber', join(ecu, *hose), 'pack'))
    # The gauge: brass housing on the back of the tank, dial behind glass, one needle
    G = np.array(fg.CARRIED['needle']); face = rx(np.pi / 2)
    out += [('gauge', 'brass', move(lathe([(0, -.034), (.024, -.034), (.0265, -.030), (.0265, .001), (.0285, .002), (.0285, .008), (.0250, .008), (.0240, .002), (.0240, .0005)], 40, .0008), face, G), 'pack'), ('dial', 'dial', move(lathe([(.0242, -.001), (.0242, .0006), (0, .0006)], 40, 0), face, G), 'pack'),
            ('needle', 'needle', move(join(move(box((.0016, .0010, .0200), .0004, 1), None, (0, .0032, -.0065)), lathe([(.0030, .001), (.0030, .0045), (0, .0048)], 16, .0004)), face, G), 'needle')]
    return out


def parcel():
    """What she is paid for: a box in brown paper, string round it, in a cradle of webbing."""
    c = np.array(fg.CARRIED['parcel']) + [-.062, -.105, .012]; R = ry(.05); w = (.082, .150, .205)
    st = [move(sweep(np.array([(x, y, z) for x, y, z in p]), ring(.0013, 6), None, True), R, c) for p in (loop_box((w[0], w[1], 0), 'z'), loop_box((w[0], 0, w[2]), 'y'))]
    web = [move(sweep(loop_box((w[0] + .004, w[1] + .004, 0), 'z') + [0, 0, z], band(.022, .0022), None, True), R, c) for z in (-.062, .062)]
    top = [move(tube([(.0, w[1] / 2, z), (.018, w[1] / 2 + .028, z * .7), (.055, w[1] / 2 + .036, z * .35)], .0028, 8, 12), R, c) for z in (-.062, .062)]
    return [('parcel', 'cardboard', move(box(w, .004, 2), R, c), 'parcel'), ('string', 'paper', join(*st), 'parcel'), ('cradle', 'webbing', join(*web, *top), 'parcel')]


def loop_box(w, axis):
    h = np.array(w) / 2 + .0012; r = .005; k = {'z': (0, 1), 'y': (0, 2)}[axis]; o = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, 5)):
            p = np.zeros(3); p[k[0]] = sx * (h[k[0]] - r) + r * np.cos(a); p[k[1]] = sy * (h[k[1]] - r) + r * np.sin(a); o.append(p)
    o = np.array(o); e = [];
    for a, b in zip(o, np.roll(o, -1, 0)): m = max(1, int(np.linalg.norm(b - a) / .02)); e += [a + (b - a) * t for t in np.arange(m) / m]
    return np.array(e)


# ---------- what she touches the world with, and what holds the machine ----------
class Cloth:
    """Outer surface of the dressed body in the cutting pose, to lay straps on."""
    def __init__(s, g, jacket, trousers, body_ref, pose):
        from scipy.spatial import cKDTree
        s.x = np.concatenate([jacket['x'], trousers['x']]); s.W = np.concatenate([jacket['W'], trousers['W']]); s.n = np.concatenate([normals(jacket['x'], jacket['t']), normals(trousers['x'], trousers['t'])]); s.k = len(jacket['x'])
        s.jacket, s.all = cKDTree(jacket['x']), cKDTree(s.x); s.legs = cKDTree(trousers['x']); arms = g.W[:, [i for b, i in IX.items() if b[:4] in ('uarm', 'farm', 'hand') or b[:-2] in fg.FINGERS]].sum(1) > .02; s.trunk = np.flatnonzero(~arms); s.ref, s.whole = cKDTree(body_ref[s.trunk]), cKDTree(body_ref); s.g, s.pose = g, pose; s.rest = fk(g, {})

    def carry(s, p, W):
        o = np.zeros_like(p)
        for b, i in IX.items():
            w = W[:, i]
            if (w > 0).any(): R, t = s.pose[b]; o += w[:, None] * ((p - s.rest[b][1]) @ R.T + t)
        return o

    def model(s, p, arm=False): p = np.asarray(p, float); return s.carry(p, s.g.W[s.whole.query(p)[1] if arm else s.trunk[s.ref.query(p)[1]]])         # points of the reference pose into the cutting pose

    def lay(s, p, gap, on='all', times=6):
        """Lays a line on the cloth, `gap` above it, pulled straight between the bumps."""
        p = np.asarray(p, float).copy(); tree, off = {'all': (s.all, 0), 'jacket': (s.jacket, 0), 'legs': (s.legs, s.k)}[on]
        for i in range(times):
            d, j = tree.query(p, 12); j = j + off; w = 1 / (d + .004); w /= w.sum(1, keepdims=True); n = norm((s.n[j] * w[..., None]).sum(1)); h = ((p[:, None] - s.x[j]) * n[:, None]).sum(2); top = h.min(1); want = gap - top
            p += n * (want if i % 2 or i == times - 1 else np.maximum(want, want * .5))[:, None]
            if i < times - 1: q = p.copy(); q[1:-1] = p[1:-1] * .5 + (p[:-2] + p[2:]) * .25; p = q
        return p, n

    def weights(s, p, on='all'):
        tree, off = {'all': (s.all, 0), 'jacket': (s.jacket, 0), 'legs': (s.legs, s.k)}[on]; d, j = tree.query(p, 6); w = 1 / (d + .003); w /= w.sum(1, keepdims=True); return (s.W[j + off] * w[..., None]).sum(1)


def buckle(p, n, t, w, l, r=.0026):
    """Steel frame with a middle bar; the strap runs through it."""
    y = norm(n); z = norm(t - (t @ y) * y); R = np.stack([np.cross(y, z), y, z], 1); c = [(-w / 2, 0, -l / 2), (w / 2, 0, -l / 2), (w / 2, 0, l / 2), (-w / 2, 0, l / 2)]
    e = []
    for a, b in zip(c, c[1:] + c[:1]): e += [np.array(a) + (np.array(b) - a) * k for k in (.12, .5, .88)]
    return move(join(sweep(so.curve(e, 40, True), ring(r, 8), None, True), tube([(-w / 2, .0005, 0), (0, .001, 0), (w / 2, .0005, 0)], r * .9, 8, 8)), R, p + y * .002)


def harness(c):
    """Load path: engines, frame, two arms at the hips, belt and seat loops. In the air she sits in the loops; on the ground the belt carries, the shoulder straps only keep the pack upright."""
    out = []; W = lambda p, on='all': c.weights(p, on)
    def strap(name, pts, w, h, on='all', m=60, close=False, gap=.0028):
        l, n = c.lay(curve(c.model(pts), m, close), gap, on, 8)
        if close: l = np.array(l); q = (np.roll(l, 1, 0) + l * 2 + np.roll(l, -1, 0)) / 4; l = q
        q = n.copy()
        for _ in range(3): q[1:-1] = norm(q[:-2] + q[1:-1] * 2 + q[2:])
        x, f = sweep(l, band(w, h), q, close); k = len(x) // len(l); return l, q, (x, f), np.repeat(W(l, on), k, 0)
    metal = []; y = 1.052
    a = np.linspace(0, 2 * np.pi, 25)[:-1]; belt = np.stack([.175 * np.sin(a), np.full(24, y) - .012 * -np.cos(a) * 0, -.155 * np.cos(a)], 1); l, n, p, w = strap('belt', belt, .046, .0042, 'jacket', 110, True, .0034); out.append(('belt', 'webbing', p, w)); front = int(np.argmin(l[:, 2] + np.abs(l[:, 0]) * .5)); t = l[(front + 1) % 110] - l[front - 1]
    metal.append((buckle(l[front], n[front], t, .058, .044, .0032), W(l[front:front + 1])))
    for s in (-1, 1):
        l, n, p, w = strap('shoulder', [(s * .078, 1.478, .140), (s * .084, 1.512, .075), (s * .088, 1.505, .0), (s * .092, 1.455, -.075), (s * .097, 1.36, -.125), (s * .103, 1.25, -.14), (s * .112, 1.15, -.135), (s * .122, y, -.120)], .042, .0050, 'jacket', 64); out.append((f'shoulder{s}', 'webbing', p, w))
        k = 44; metal.append((buckle(l[k], n[k], l[k + 1] - l[k - 1], .052, .034), W(l[k:k + 1]))); k = 60; metal.append((buckle(l[k], n[k], l[k] - l[k - 2], .050, .026), W(l[k:k + 1])))
        # Seat loop: over the jacket down the back, round its hem, under the thigh, round the hem again and up to the belt in front.
        way = [('jacket', [(s * .125, y - .005, .110), (s * .134, .975, .130), (s * .130, .905, .126), (s * .122, .868, .116)], 22), ('legs', [(s * .104, .842, .088), (s * .075, .832, .045), (s * .058, .834, -.005), (s * .062, .846, -.055)], 18), ('jacket', [(s * .084, .868, -.098), (s * .096, .945, -.108), (s * .112, y - .004, -.112)], 18)]
        l, n = (np.concatenate(v) for v in zip(*[c.lay(curve(c.model(q), m, False), .0036, on, 8) for on, q, m in way])); wt = np.concatenate([W(l[i:i + m], on) for (on, _, m), i in zip(way, (0, 22, 40))])
        for _ in range(3): l[17:46] = (l[16:45] + l[17:46] * 2 + l[18:47]) / 4; n[1:-1] = norm(n[:-2] + n[1:-1] * 2 + n[2:]); wt[17:46] = (wt[16:45] + wt[17:46] * 2 + wt[18:47]) / 4
        p = sweep(l, band(.038, .0044), n, False); w = np.repeat(wt, len(p[0]) // len(l), 0); out.append((f'seat{s}', 'webbing', p, w)); k = 49; metal.append((buckle(l[k], n[k], l[k + 1] - l[k - 1], .048, .030), W(l[k:k + 1])))
        # plate where the arm of the frame meets the belt
        q = c.model([(s * .180, 1.050, .040)]); q, n = c.lay(q, .0085, 'jacket', 1); R = np.stack([norm(np.cross([0, 1, 0], n[0])), [0, 1, 0], n[0]], 1); pl = join(move(box((.052, .060, .0035), .0016), R, q[0]), *[move(bolt((u, v, .0018), (0, 0, 1), .0042, .003), R, q[0]) for u in (-.016, .016) for v in (-.020, .020)]); metal.append((pl, W(q, 'jacket')))
    l, n, p, w = strap('chest', [(-.100, 1.335, -.128), (-.05, 1.332, -.14), (0, 1.330, -.142), (.05, 1.332, -.14), (.100, 1.335, -.128)], .025, .0036, 'jacket', 24, False, .0075); out.append(('chest', 'webbing', p, w)); metal.append((buckle(l[12], n[12], l[13] - l[11], .034, .040), W(l[12:13])))
    out.append(('buckles', 'steel', join(*[m for m, _ in metal]), np.concatenate([np.repeat(w, len(m[0]), 0) for m, w in metal])))
    # Throttle: cable from the pack along her right sleeve into the hand
    A, B, C = (c.pose[k][1] for k in ('uarmR', 'farmR', 'handR')); arm = np.flatnonzero(c.W[:c.k][:, [IX[k] for k in ('uarmR', 'uarmTR', 'farmR', 'farmTR')]].sum(1) > .7); way = []
    for a, b, u in [(A, B, k) for k in (.30, .50, .70, .90)] + [(B, C, k) for k in (.12, .32, .52, .72, .86)]:
        d = norm(b - a); o = np.array([.80, .10, .62]); o = norm(o - o @ d * d); r = c.x[arm] - (a + (b - a) * u); q = arm[np.abs(r @ d) < .014]; way.append(c.x[q[np.argmax((c.x[q] - a) @ o)]])       # behind and outside, where nothing rubs
    l, n = c.lay(curve(np.concatenate([c.model([(.10, 1.215, .150), (.15, 1.27, .118)]), way]), 80), .0050, 'jacket', 6); x, f = q = sweep(l, ring(.0036, 8)); w = W(l, 'jacket'); w[:3] = 0; w[:3, IX['pack']] = 1; out.append(('cable', 'rubber', q, np.repeat(w, 8, 0)))
    return out


def throttle(g):
    """Grip in her right hand with one trigger: the one button of the game."""
    h = fk(g, {})['handR'][1]; R = rz(.12) @ rx(-.10); p = h + [-.030, -.088, -.012]
    grip = move(lathe([(0, -.056), (.0125, -.056), (.0150, -.050), (.0140, -.020), (.0150, .010), (.0135, .042), (.0165, .046), (.0165, .058), (.0120, .064), (0, .064)], 24, .002), rx(np.pi / 2), None or (0, 0, 0))
    trig = tube([(.004, -.010, -.050), (.004, -.026, -.046), (.004, -.031, -.026), (.004, -.024, -.012)], .0036, 8, 14); lead = tube([(0, .004, .054), (.004, .026, .070), (.022, .060, .060), (.040, .096, .046)], .0036, 8, 20)
    return [('grip', 'rubber', move(join(grip, lead), R, p), 'handR'), ('trigger', 'steel', move(trig, R, p), 'index2R')]


REF = {}          # gloves before the hand is posed: that is how their sheet is painted (paint_hide.py)
def gloves(g, pose, jacket):
    """Work gloves over her own hands, with a stiff cuff over the sleeve."""
    out = []; rest = fk(g, {})
    from garments import region
    for s in 'LR':
        W = g.W; hand = W[:, [i for b, i in IX.items() if b.endswith(s) and (b.startswith('hand') or b[:-2] in fg.FINGERS)]].sum(1); a, e = g.at['farm' + s], g.at['hand' + s]; fore = (g.v - a) @ (e - a) / np.sum((e - a) ** 2); own = (g.v[:, 0] < 0) == (s == 'L'); f = g.f[(own & (hand + W[:, IX['farmT' + s]] > .5) & (fore > .86))[g.f].all(1)]; f, used = ms.compact(f, len(g.v)); v = g.v[used]; w = W[used]
        f, S = ms.subdivide(f, len(v)); x = S @ v; w = np.asarray(S @ w); w /= w.sum(1, keepdims=True); t = ms.tris(f); x = ms.smooth(x, f, 2, .4); n = normals(x, t); x = x + n * .0032; REF[f'glove{s}'] = (x.copy(), t, w)
        y = fg.skin(g, pose, x, w); u = (x - a) @ (e - a) / np.sum((e - a) ** 2); inside = np.clip((1.02 - u) / .05, 0, 1)
        from scipy.spatial import cKDTree
        rim = np.zeros(len(jacket['x']), bool); rim[np.unique(ms.topology(jacket['t'])[2])] = True
        for k in ('x', 'straight', 'bent'):         # under the cuff in every shape the sleeve takes
            j = jacket[k]; nj = normals(j, jacket['t']); tree = cKDTree(j)
            for _ in range(2): d, i = tree.query(y); h = ((y - j[i]) * nj[i]).sum(1); y = y - nj[i] * (np.where((d < .05) & ~rim[i], np.maximum(h + .0045, 0), 0) * inside)[:, None]
        out.append((f'glove{s}', 'glove', (ms.smooth(y, f, 2, .3), t), w, True))
    return out


def edges(g, c, jacket, trousers, pose, box):
    """A standing collar of corduroy, a knitted tube between collar and helmet. The hems are folded in build.py."""
    out = []; x = jacket['x']; _, _, border = ms.topology(jacket['t'])
    def on(b, u, v): return np.stack([b[0] + (b[2] - b[0]) * u, b[1] + (b[3] - b[1]) * v], -1)
    for r in ms.loops(border):
        if len(r) < 20 or x[r].mean(0)[1] < 1.40: continue
        l = so.curve(x[r][::8], 96, True); o = norm((l - l.mean(0)) * [1, 0, 1]); w = c.weights(l, 'jacket'); prof = ((-.016, .003), (-.002, .0075), (.016, .010), (.032, .0095), (.043, .0075), (.0475, .0045), (.044, .0015), (.032, .001), (.016, .001), (-.002, -.001), (-.014, -.0025)); k = len(prof)
        a = [so.curve((l + o * d + np.array([0, h, 0]))[::4], 96, True) for h, d in prof]; q = np.stack(a, 1).reshape(-1, 3); f = grid(k, 96, True, True); uv = so.grid_uv(np.arange(k + 1) / k, np.arange(97) / 96); uv = on(box['jacket'][0], uv[..., 1], uv[..., 0]); v = np.einsum('ij,ij->i', q[f[:, 0]] - l.mean(0), np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])).sum()
        if v < 0: f, uv = f[:, ::-1], uv[:, ::-1]
        out.append(('collar', 'jacket', (q, f), np.repeat(w, k, 0), uv))
    y = g.plan; f = g.f[((y > 1.435) & (y < 1.60) & (np.abs(g.v[:, 0]) < .085) & (np.hypot(g.v[:, 0], g.v[:, 2] + .01) < .10))[g.f].all(1)]; f, used = ms.compact(f, len(g.v)); v = ms.smooth(g.v[used], f, 10); w = g.W[used]; t = ms.tris(f); v = v + normals(v, t) * .006
    a = np.arctan2(v[:, 0], v[:, 2] + .01)[t]; a = np.where(a - a.min(1, keepdims=True) > np.pi, a - 2 * np.pi, a); h = v[:, 1][t]; uv = on(box['trousers'][0], np.clip((a + np.pi) / (2 * np.pi), 0, 1), np.clip((h.max() - h) / .20, 0, 1)); out.append(('scarf', 'trousers', (fg.skin(g, pose, v, w), t), w, uv))
    return out
