"""Bodies of the passers-by (invented, MakeHuman base mesh CC0) and how they move (100STYLE CC BY 4.0): one walking or standing cycle as bone turns, feet planted. O4.
Axes as in art/courier/figure.py: metres, x right, y up, everybody looks to -Z. python bodies.py  -> numbers: speed, slip of the planted feet, knees. They are only ever looked at dressed (dress.py)"""
import os, sys
os.environ.setdefault('KMP_DUPLICATE_LIB_OK', 'TRUE')
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, '../courier'), os.path.join(HERE, '../courier/capture')]
from scipy.ndimage import gaussian_filter1d as gf
import figure as fg, look
from figure import BONES, D, IX, fk, norm, rx, ry, rz, skin
from motion import bvh, limb, rot
ROOT = look.ROOT; CAP = os.path.join(ROOT, 'out/downloads/O4-style100'); MALE = '../../../people/source/targets/macrodetails/'
T = lambda m: np.swapaxes(m, -1, -2)
# height barefoot, man, muscle, weight, age 0..1
WHO = {'awning': (1.68, 0, .5, .5, .35), 'window': (1.77, 1, .5, .55, .3), 'grey': (1.80, 1, .5, .62, .55), 'rain': (1.72, 1, .5, .45, .1), 'cream': (1.66, 0, .5, .48, .2)}


def body(who):
    h, man, muscle, weight, age = WHO[who]; base = fg.recipe
    def recipe():
        fg.AGE_OLD, fg.MUSCLE, fg.WEIGHT = age, muscle, weight
        if not man: r = base(); r['torso/torso-vshape-incr'] = .1; return r
        r = {MALE + 'caucasian-male-young': 1 - age, MALE + 'caucasian-male-old': age}; w = max(0, 2 * weight - 1)
        r[MALE + 'universal-male-young-averagemuscle-maxweight'] = w; return r
    fg.recipe, fg.HEIGHT = recipe, h; fg.build.cache_clear()
    try: g = fg.build()
    finally: fg.recipe, fg.HEIGHT = base, 1.72
    g.who = who; return g


def take(name, walk):
    """The capture turned to -Z, about a point that glides along at even speed."""
    ix, P, Q, dt = bvh(os.path.join(CAP, name + '.bvh')); fps = 1 / dt; half = np.diag([-1., 1, -1]); hips = ix['Hips']; pel = P[:, hips]; f = -(Q[:, hips] @ half)[:, :, 2]
    glide = gf(pel, (.45 if walk else 1.2) * fps, axis=0); v = np.gradient(glide, dt, axis=0); yaw = gf(np.unwrap(np.arctan2(-v[:, 0], -v[:, 2])), .4 * fps) if walk else np.full(len(P), np.arctan2(-np.median(f[:, 0]), -np.median(f[:, 2])))
    U = rot(1, -yaw); base = glide * [1, 0, 1] if walk else np.median(pel, 0) * [1, 0, 1]; P = np.einsum('fij,fkj->fki', U, P - (base[:, None] if walk else base)); Q = U[:, None] @ Q; at = lambda n: P[:, ix[n]]; rel = lambda n: Q[:, ix[n]] @ half
    pe, ch, hd = rel('Hips'), rel('Chest4'), rel('Head'); o = dict(pelvis=pe, chest=T(pe) @ ch, head=T(ch) @ hd, hip=at('Hips')); leg = np.linalg.norm(at('LeftKnee') - at('LeftHip'), axis=1).mean() + np.linalg.norm(at('LeftAnkle') - at('LeftKnee'), axis=1).mean()
    for s, S in (('L', 'Left'), ('R', 'Right')):
        a, b, c = at(S + 'Shoulder'), at(S + 'Elbow'), at(S + 'Wrist'); d, e = norm(b - a), norm(c - b); o['uarm' + s] = T(ch) @ limb(d, np.cross(d, e)); o['elbow' + s] = np.arccos(np.clip((d * e).sum(1), -1, 1))
        o['ankle' + s] = at(S + 'Ankle'); o['foot' + s] = rel(S + 'Ankle'); a, b, c = at(S + 'Hip'), at(S + 'Knee'), at(S + 'Ankle'); o['knee' + s] = norm(b - (a + c) / 2 + 1e-6 * f[:1] * 0) * .0 + norm(np.cross(np.cross(norm(c - a), -(rel(S + 'Ankle'))[:, :, 2]), norm(c - a)))
    return o, np.linalg.norm(v[:, [0, 2]], axis=1), fps, leg


def strikes(o, speed, fps):
    z = -gf(o['ankleL'][:, 2], .02 * fps); top = np.flatnonzero((z[1:-1] > z[:-2]) & (z[1:-1] >= z[2:]) & (z[1:-1] > .15)) + 1; out = []; mid = np.median(speed[speed > .5])
    for a, b in zip(top, top[1:]):
        if .8 < (b - a) / fps < 1.5 and abs(speed[a:b].mean() - mid) < .16 and speed[a:b].std() < .10: out.append((a, b))
    return out


def ortho(m): u, _, vt = np.linalg.svd(m); s = np.linalg.det(u @ vt); u[..., -1] *= s[..., None]; return u @ vt


def cycle(name, walk, n):
    """n moments of one cycle. Walking: the mean of all good strides. Standing: the calmest few seconds, joined to a loop."""
    o, speed, fps, leg = take(name, walk); out = {}
    if walk:
        st = strikes(o, speed, fps); period = np.mean([b - a for a, b in st]) / fps; v = np.mean([speed[a:b].mean() for a, b in st])
        for k, q in o.items(): m = np.stack([np.stack([q[np.minimum(np.round(a + (b - a) * i / n).astype(int), len(q) - 1)] for i in range(n)]) for a, b in st]).mean(0); out[k] = ortho(m) if m.ndim == 3 else m
        print(f'{name}: {len(st)} strides, {period:.2f} s, {v:.2f} m/s, leg {leg:.2f}')
    else:
        period = 6.; L, X = int(period * fps), int(1.2 * fps); mv = np.linalg.norm(np.gradient(gf(o['hip'], .1 * fps, axis=0), axis=0), axis=1) * fps; c = np.r_[0, np.cumsum(mv)]; a = np.arange(X, len(mv) - L - 1); s = int(a[np.argmin(c[a + L] - c[a - X])]); v = 0.
        for k, q in o.items():
            i = np.arange(L); w = np.clip((i - (L - X)) / X, 0, 1); w = (w * w * (3 - 2 * w)).reshape((-1,) + (1,) * (q.ndim - 1)); m = q[s + i] * (1 - w) + q[s + i - L] * w; m = m[(np.arange(n) * L / n).astype(int)]; out[k] = ortho(m) if m.ndim == 3 else m
        print(f'{name}: {period:.1f} s from {s / fps:.1f} s, sway {np.ptp(out["hip"], axis=0).round(3)}')
    for k in ('pelvis', 'chest', 'head'): m = ortho(out[k].mean(0)); out[k] = out[k] @ m.T
    return out, period, v, leg


def reach(a, c, l1, l2, pole):
    """Two bones from a to c: place of the middle joint. pole: where knee or elbow points."""
    d = c - a; L = min(np.linalg.norm(d), (l1 + l2) * .9985); u = norm(d); x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = np.sqrt(max(l1 * l1 - x * x, 0)); p = pole - (pole @ u) * u; return a + u * x + norm(p) * h, a + u * L


def poses(g, name, walk, n, shape):
    """List of bone places (figure.fk) for one cycle. shape(g, turns, u, lift, feet): posture of this person, and what arms and head do."""
    o, period, v, leg = cycle(name, walk, n); l1, l2 = (np.linalg.norm(g.off[k]) for k in ('calfL', 'footL')); k = (l1 + l2) / leg; rest = g.at['footL'][1]; low = {s: np.percentile(o['ankle' + s][:, 1], 25) for s in 'LR'}; todo = []
    for i in range(n):
        t = {'pelvis': o['pelvis'][i], 'neck': np.eye(3), 'head': o['head'][i]}; a = axis_angle(o['chest'][i])
        for b in ('spine1', 'spine2', 'chest'): t[b] = from_axis(a / 3)
        for s in 'LR': t['uarm' + s] = o['uarm' + s][i]; t['farm' + s] = rx(o['elbow' + s][i]); t['hand' + s] = rx(6 * D)
        lift = np.array([o['hip'][i][0] * k, (o['hip'][i][1] - o['hip'][:, 1].mean()) * k, o['hip'][i][2] * k]); feet = {s: [np.array([o['ankle' + s][i][0] * k, (o['ankle' + s][i][1] - low[s]) * k + rest, o['ankle' + s][i][2] * k]), o['foot' + s][i], o['knee' + s][i]] for s in 'LR'}; todo.append((t, lift, feet))
    if walk: hold(g, [f for _, _, f in todo], v * k * period / n)
    # Hips as high as the legs allow: the standing leg is all but straight.
    def spare(dy):
        r = 9.
        for i, (t, lift, feet) in enumerate(todo):
            q = dict(t); l, f = shape(g, q, i / n, lift + [0, dy, 0], dict(feet)); P = fk(g, q, l); r = min(r, *((l1 + l2) * .996 - np.linalg.norm(f[s][0] - P['thigh' + s][1]) for s in 'LR'))
        return r
    lo, hi = -.12, .03
    for _ in range(12): m = (lo + hi) / 2; lo, hi = (m, hi) if spare(m) > 0 else (lo, m)
    out = []; soles = under(g)
    for i, (t, lift, feet) in enumerate(todo): l, f = shape(g, t, i / n, lift + [0, lo, 0], feet); out.append(above(g, t, l, f, soles) if walk else plant(g, t, l, f))
    far = [np.linalg.norm(f[s][0] - fk(g, dict(t), l + [0, lo, 0])['thigh' + s][1]) for t, l, f in todo for s in 'LR']; print(f'  hips {lo * 100:+.1f} cm, longest leg in moment {int(np.argmax(far)) // 2} {"LR"[int(np.argmax(far)) % 2]}'); return out, period, v * k


def under(g):
    """The points of both soles, each on foot and toes, as those bones carry them."""
    import parts; rest = fk(g, {}); o = {}
    for name, mat, (x, t), W in parts.boots(g):
        if name[:4] == 'sole': s = name[-1]; o[s] = [(b, (x - rest[b][1]) @ rest[b][0], W[:, IX[b]] / W.sum(1)) for b in ('foot' + s, 'toe' + s)]
    return o


def above(g, t, lift, feet, soles):
    """Pushes off with the tip of the boot on the ground and not in it."""
    for _ in range(3):
        P = plant(g, t, lift, feet); deep = {s: min(0., sum((q @ P[b][0].T + P[b][1]) * w[:, None] for b, q, w in e)[:, 1].min()) for s, e in soles.items()}
        if min(deep.values()) > -.0008: break
        for s, d in deep.items(): feet[s][0] = feet[s][0] - [0, d, 0]
    return P


def hold(g, feet, way):
    """A planted foot does not slide and stands flat. Heel and ball each stay where they touch, for as long as they touch; what the mean stride is off by is spread over the steps between."""
    n = len(feet); nx = (np.arange(n) + 1) % n
    for s in 'LR':
        h = g.at['foot' + s][1] - .005; toe = g.off['toe' + s]; A = np.array([f[s][0] for f in feet]); R = np.array([f[s][1] for f in feet]); run = np.arange(n + 1)[:, None] * [0, 0, -way]
        # How the foot stands in the middle of its step is flat.
        z = A[:, 2]; speed = (np.roll(z, -1) - np.roll(z, 1)) / 2; mid = np.argsort(np.abs(speed - way) + 4 * np.abs(A[:, 1] - np.median(np.sort(A[:, 1])[:n // 3])))[:max(4, n // 6)]; M = ortho(R[mid].mean(0)); yaw = np.arctan2(M[0, 2], M[2, 2]); fix = M.T @ ry(yaw); R = R @ fix
        pts = {'heel': np.array([0, -h, .05]), 'ball': np.array([toe[0], -h, toe[2]])}; W = {k: A + np.einsum('fij,j->fi', R, p) for k, p in pts.items()}; lowest = np.minimum(W['heel'][:, 1], W['ball'][:, 1]); base = np.median(lowest[mid]); on = {}
        for k, w in W.items(): v = np.linalg.norm((w[nx] - w) * [1, 0, 1] + [0, 0, -way], axis=1) / way; on[k] = (v < .45) & (np.minimum(w[:, 1], w[nx, 1]) < base + .022)
        rows, rhs = [], []
        def eq(c, b, k): r = np.zeros(n); [r.__setitem__(a, r[a] + q) for a, q in c]; rows.append(r * k); rhs.append(np.asarray(b) * k)
        for a in range(n):
            eq([(a, -1), (nx[a], 1)], [0, 0], .12); eq([(a, 1)], [0, 0], .02)
            for k, w in W.items():
                if on[k][a]: eq([(a, -1), (nx[a], 1)], -((w[nx[a]] - w[a]) + [0, 0, -way])[[0, 2]], 3.)
        c = np.linalg.lstsq(np.array(rows), np.array(rhs), rcond=None)[0]; touch = on['heel'] | on['ball'] | np.roll(on['heel'], 1) | np.roll(on['ball'], 1); rows, rhs = [], []
        for a in range(n): eq([(a, -1), (nx[a], 1)], [0], .5); eq([(a, 1)], [0. if not touch[a] else .0 - lowest[a]], 3. if touch[a] else .02)
        y = np.linalg.lstsq(np.array(rows), np.array(rhs), rcond=None)[0][:, 0]; clear = np.zeros(n)
        for a in range(n):      # the foot that swings clears the ground by as much as a real one, tired as they are
            if touch[a]: continue
            b, e = a, a
            while not touch[(b - 1) % n] and a - b < n: b -= 1
            while not touch[(e + 1) % n] and e - a < n: e += 1
            clear[a] = .017 * np.sin(np.pi * (a - b + .5) / (e - b + 1)) ** .7
        y = np.maximum(y, clear - lowest); slip = [np.linalg.norm((w[nx[a]] - w[a] + [0, 0, -way])[[0, 2]] + c[nx[a]] - c[a]) for k, w in W.items() for a in range(n) if on[k][a]]
        for a in range(n): feet[a][s][0] = A[a] + [c[a, 0], y[a], c[a, 1]]; feet[a][s][1] = R[a]
        print(f'  {s}: heel down {on["heel"].sum() / n:.2f}, ball down {on["ball"].sum() / n:.2f} of the cycle, moved {np.abs(c).max() * 100:.1f} cm, still slides {max(slip) * 1000:.1f} mm in a moment, {sum(slip) * 100 / 2:.2f} cm in a step, foot flat by {np.degrees(np.arccos(np.clip((np.trace(fix) - 1) / 2, -1, 1))):.0f} deg')


def plant(g, t, lift, feet):
    P = fk(g, t, lift); l1, l2 = (np.linalg.norm(g.off[k]) for k in ('calfL', 'footL'))
    for s, (ankle, foot, pole) in feet.items():
        Rp = P['pelvis'][0]; a = P['thigh' + s][1]; b, c = reach(a, ankle, l1, l2, pole); d, e = norm(b - a), norm(c - b); side = norm(np.cross(pole, -norm(c - a))); k = np.cross(e, d); side = side if np.linalg.norm(k) < .02 else norm(k); side = side if side[0] > 0 else -side
        R1 = fg.frame(d, side); R2 = fg.frame(e, side); t['thigh' + s] = Rp.T @ R1; t['calf' + s] = R1.T @ R2; t['foot' + s] = R2.T @ foot; t['toe' + s] = rx(np.clip(np.arcsin(np.clip(-(foot @ [0, 0, -1])[1], -1, 1)), 0, .8))        # the toes stay on the ground while the heel rises
    return fk(g, t, lift)


def arm(g, t, s, hand, pole, turn, lift):
    """Hand to a place in the world, elbow towards pole, the hand turned like `turn`."""
    P = fk(g, t, lift); a = P['uarm' + s][1]; l1, l2 = np.linalg.norm(g.off['farm' + s]), np.linalg.norm(g.off['hand' + s]); b, c = reach(a, hand, l1, l2, np.asarray(pole, float)); d, e = norm(b - a), norm(c - b); h = norm(np.cross(d, e)); R1, R2 = fg.frame(d, h), fg.frame(e, h); t['uarm' + s] = P['clav' + s][0].T @ R1; t['farm' + s] = R1.T @ R2; t['hand' + s] = R2.T @ turn if turn is not None else rx(8 * D)


def axis_angle(m): from scipy.spatial.transform import Rotation; return Rotation.from_matrix(m).as_rotvec()
def from_axis(a): from scipy.spatial.transform import Rotation; return Rotation.from_rotvec(a).as_matrix()


def fist(t, s, k=1., thumb=.6):
    for f in ('index', 'middle', 'ring', 'pinky'):
        for j, a in ((1, 62), (2, 78), (3, 42)): t[f'{f}{j}{s}'] = rx(a * k * D)
    x = -1 if s == 'L' else 1; t[f'thumb1{s}'] = ry(x * 25 * D) @ rx(18 * thumb * D); t[f'thumb2{s}'] = rx(35 * thumb * D); t[f'thumb3{s}'] = rx(35 * thumb * D)


# ---------- what each of them does ----------
def pockets(g, t, lift, wide=.178, high=.895, front=-.082, out=.95, sides='LR'):
    P = fk(g, t, lift); R, p = P['pelvis']; k = g.v[:, 1].max() / 1.72
    for s, x in ((s, -1 if s == 'L' else 1) for s in sides): arm(g, t, s, p + R @ (np.array([x * wide, (high - .955) * k, front])), (x * out, -.1, .75), R @ rz(-x * 36 * D) @ rx(10 * D), lift); fist(t, s, .35)


def stand(g, x, z, r): return np.array([x, g.at['footL'][1], z]), ry(r * D), np.array([np.sin(-r * D), 0, -np.cos(r * D)])


def awning(g, t, u, lift, feet):
    """Waits: weight on the right leg, the left one a little out, hands in the pockets, shoulders up against the cold."""
    a = np.sin(2 * np.pi * u); lift = lift + [.050, 0, 0]; t['pelvis'] = rz(3.5 * D) @ ry(-6 * D) @ rx(2 * D) @ t['pelvis']; t['spine1'] = rz(-2.6 * D) @ t['spine1']; t['spine2'] = rz(-2.4 * D) @ ry(4 * D) @ rx(-1 * D); t['chest'] = rx((-2.5 + .8 * a) * D) @ ry(4 * D)
    t['clavL'], t['clavR'] = rz(-5 * D), rz(5 * D); t['neck'] = rx(-5 * D); t['head'] = rx((-6 + 1.2 * np.sin(2 * np.pi * u + 1)) * D) @ ry((9 + 3 * np.sin(2 * np.pi * u + 2)) * D); pockets(g, t, lift, out=.5); return lift, {'L': stand(g, -.115, -.105, 24), 'R': stand(g, .090, .045, -13)}


def window(g, t, u, lift, feet):
    """Bends a little towards what lies in the window, bag on the left shoulder, hands in the pockets."""
    a = np.sin(2 * np.pi * u); lift = lift + [-.045, 0, .01]; t['pelvis'] = rz(-3 * D) @ ry(5 * D) @ t['pelvis']; t['spine1'] = rz(2.2 * D) @ rx(-2 * D); t['spine2'] = rz(2.0 * D) @ rx(-2.5 * D); t['chest'] = rx((-3 + .8 * a) * D) @ ry(-3 * D)
    t['neck'] = rx(-7 * D); t['head'] = rx((-8 + 1.5 * a) * D) @ ry((-8 + 6 * np.sin(2 * np.pi * u + .7)) * D); pockets(g, t, lift, .200, .92, -.055, .5); return lift, {'L': stand(g, -.095, .03, 10), 'R': stand(g, .125, -.08, -22)}


def fade(m, k): return from_axis(axis_angle(m) * k)


def lean(t, back, neck, head):
    for b in ('spine1', 'spine2', 'chest'): t[b] = rx(back / 3 * D) @ t[b]
    t['neck'], t['head'] = rx(neck * D), rx(head * D) @ t['head']


def grey(g, t, u, lift, feet):
    """Walks under a black umbrella in the right hand, the left one in the pocket (a hand that swings comes through the front of the coat), head down."""
    lean(t, -5, -6, -4); held(g, t, lift, 'R', (.165, -.070, -.235)); pockets(g, t, lift, .205, .92, -.060, .42, 'L'); return lift, feet


def rain(g, t, u, lift, feet):
    """Walks fast under an umbrella, the other hand in the pocket, looks at the ground before the feet."""
    lean(t, -6, -8, -5); t['clavL'], t['clavR'] = rz(-4 * D), rz(4 * D); pockets(g, t, lift, .200, .93, -.065, .42, 'L'); held(g, t, lift, 'R', (.150, -.080, -.230)); return lift, feet


def cream(g, t, u, lift, feet): lean(t, -3, -6, -3); held(g, t, lift, 'L', (-.160, -.065, -.225)); pockets(g, t, lift, .195, .92, -.065, .42, 'R'); return lift, feet


def held(g, t, lift, s, at):
    P = fk(g, t, lift); R, p = P['chest']; x = -1 if s == 'L' else 1; lean = fade(R, .35); arm(g, t, s, p + R @ np.array(at) + [0, .0, 0], (x * .25, -.9, .35), lean @ rx(88 * D) @ ry(x * 60 * D), lift); fist(t, s, 1.05, 1.1)


CAST = {'awning': ('HandsInPockets_ID', 0, 48, awning), 'window': ('HandsInPockets_ID', 0, 48, window), 'grey': ('Depressed_FW', 1, 36, grey), 'rain': ('HandsInPockets_FW', 1, 36, rain), 'cream': ('Neutral_FW', 1, 36, cream)}


def moves(who): g = body(who); name, walk, n, shape = CAST[who]; return (g,) + poses(g, name, walk, n, shape)


if __name__ == '__main__':
    for who in sys.argv[1:] or CAST:
        g, P, period, v = moves(who); n = len(P); S = np.array([skin(g, p)[[np.argmin(g.v[:, 1] + (np.sign(g.v[:, 0]) != sx) * 9 + np.abs(g.v[:, 2] - z) * .5) for sx in (-1, 1) for z in (.045, -.13)]] for p in P]); dt = period / n; S = np.concatenate([S, S[:1]]); 
        bend = [np.degrees(np.arccos(np.clip(np.trace(p['calf' + s][0].T @ p['thigh' + s][0]) / 2 - .5, -1, 1))) for p in P for s in 'LR']
        print(who, f'{v:.2f} m/s, {period:.2f} s, sole {S[..., 1].min() * 100:.1f} cm, knee {min(bend):.0f}..{max(bend):.0f} deg, head {np.mean([p["head"][1][1] for p in P]):.2f} m')
