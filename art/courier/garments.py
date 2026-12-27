"""Jacket and trousers: cut from her own body with ease, sewn as one piece each, then draped by the cloth solver in the cutting pose. O4.
python garments.py            drapes both side by side, keeps out/O4/work/jacket.npz and trousers.npz (20 s)"""
import os, sys, time
import numpy as np
import figure as fg, mesh as ms
from figure import IX, build, fk, skin, model_turns, norm
from look import OUT, normals, sheet
STORE = os.path.join(OUT, 'work/%s.npz')


BEND = {'jacket': 1200., 'trousers': 2200.}        # rad2/J on one hinge: waxed canvas of 340 g, work twill of 280 g


def region(g, keep):
    """Quads of the body whose points all satisfy `keep`, subdivided twice. Returns quads, sparse matrix from body points."""
    f = g.f[keep[g.f].all(1)]
    # single teeth along the edge: drop quads that hang on by one edge only
    for _ in range(3):
        e, fe, n = ms.quad_edges(f); f = f[(n[fe] == 2).sum(1) >= 2]
    f, used = ms.compact(f, len(g.v))
    from scipy.sparse import csr_matrix
    S = csr_matrix((np.ones(len(used)), (np.arange(len(used)), used)), (len(used), len(g.v)))
    for _ in range(2): f, s = ms.subdivide(f, S.shape[0]); S = s @ S
    return f, S


def level(x, ring, axis_a, axis_d, at):
    """Moves an edge ring onto one plane across the limb."""
    x[ring] -= ((x[ring] - axis_a) @ axis_d - at)[:, None] * axis_d


def pieces(g):
    v, W, y = g.v, g.W, g.plan; pose = fk(g, model_turns()); body = skin(g, pose)
    w = lambda *n: W[:, [IX[k] for k in n]].sum(1)
    hand = sum(w(*[b for b in IX if b.endswith(s) and (b.startswith('hand') or b[:-2] in fg.FINGERS)]) for s in 'LR')
    along = lambda s, a, b: (v - g.at[a + s]) @ (g.at[b + s] - g.at[a + s]) / np.sum((g.at[b + s] - g.at[a + s]) ** 2)
    arm = sum(w(f'uarm{s}', f'uarmT{s}', f'farm{s}', f'farmT{s}', f'hand{s}') for s in 'LR') > .5
    fore = np.where(v[:, 0] < 0, along('L', 'farm', 'hand'), along('R', 'farm', 'hand'))
    shin = np.where(v[:, 0] < 0, along('L', 'calf', 'foot'), along('R', 'calf', 'foot'))
    jacket = ((y > .875) & (y < 1.505) & (np.hypot(v[:, 0], v[:, 2]) < .30) | arm) & (hand < .5) & ~(arm & (fore > .97)) & ~((np.abs(v[:, 0]) < .1) & (y > 1.485 - (v[:, 2] < -.02) * .02))
    trousers = (y < .985) & (shin < .93) & ~arm & (hand < .01)
    return body, pose, jacket, trousers


def tailor(g, f, S, body, ease, soft, stretch):
    """The shape the cloth is cut to: body plus ease, hollows bridged; then longer along the limbs than she is, so that it has something to fold."""
    x = S @ body; W = np.asarray(S @ g.W); t = ms.tris(f); x = ms.smooth(x, f, 4)
    for k in range(4):
        x = x + normals(x, t) * (ease / 4)[:, None]; x = ms.smooth(x, f, soft)
    return x, W, t


def padded(g, more, hangs=False):
    """The trunk as thick clothes leave it: every slice across it convex and round, no small forms. `more(y)`: metres of padding at a height of the plan. In the pose of the file."""
    v, y = g.v, g.plan; tm = g.W[:, [IX[k] for k in ('pelvis', 'spine1', 'spine2', 'chest', 'clavL', 'clavR', 'neck')]].sum(1); arms = 1 - g.W[:, [IX[k] for k in ('root', 'pelvis', 'spine1', 'spine2', 'chest', 'clavL', 'clavR', 'neck', 'head', 'thighL', 'thighR', 'thighTL', 'thighTR', 'calfL', 'calfR')]].sum(1)
    trunk = (arms < .25) & (y > .80) & (y < 1.50); ys = np.arange(.80, 1.501, .01); th = np.arange(96) / 96 * 2 * np.pi; ray = np.stack([np.sin(th), np.cos(th)], 1); R = np.zeros((len(ys), 96)); Z = np.zeros(len(ys))
    from scipy.spatial import ConvexHull
    from scipy.ndimage import gaussian_filter
    for i, h in enumerate(ys):
        p = v[trunk & (np.abs(y - h) < .014)][:, [0, 2]]; z = (p[:, 1].min() + p[:, 1].max()) / 2; Z[i] = z; e = ConvexHull(p - [0, z]).equations; d = ray @ e[:, :2].T; R[i] = np.where(d > 1e-6, -e[:, 2] / np.maximum(d, 1e-6), 9).min(1)
    from scipy.ndimage import gaussian_filter1d
    Z = gaussian_filter1d(Z, 4, mode='nearest'); R = gaussian_filter1d(gaussian_filter1d(R, 3.5, axis=1, mode='wrap'), 2.5, axis=0, mode='nearest') + np.array([more(h) for h in ys])[:, None]
    if hangs:   # a jacket falls from chest and shoulder blades to the belt, it does not follow what is under it
        k = lambda h: int(round((h - .80) / .01))
        for i in range(k(1.30), k(1.075), -1): R[i] = np.maximum(R[i], R[i + 1] * .997)
        for i in range(k(1.27), k(1.44)): R[i] = np.maximum(R[i], R[i - 1] - .005)
        R = gaussian_filter1d(R, 1.6, axis=0, mode='nearest')
    fi = np.clip((y - .80) / .01, 0, len(ys) - 1.001); i = fi.astype(int); f = fi - i; z = Z[i] * (1 - f) + Z[i + 1] * f; a = np.arctan2(v[:, 0], v[:, 2] - z) / (2 * np.pi) * 96 % 96; j = a.astype(int) % 96; k = a - np.floor(a); j2 = (j + 1) % 96
    r = (R[i, j] * (1 - k) + R[i, j2] * k) * (1 - f) + (R[i + 1, j] * (1 - k) + R[i + 1, j2] * k) * f; q = np.stack([np.sin(a / 96 * 2 * np.pi) * r, v[:, 1], z + np.cos(a / 96 * 2 * np.pi) * r], 1)
    w = np.clip(tm * 2.2 - .7 - arms, 0, 1) * np.clip((y - .81) / .05, 0, 1) * np.clip((1.45 - y) / .10, 0, 1); w = w * w * (3 - 2 * w); return ms.smooth(v + (q - v) * w[:, None], g.f, 14, .6, hold=1 - np.clip(tm * 1.5 - .3, 0, 1) * np.clip((1.46 - y) / .05, 0, 1) * np.clip((y - .84) / .05, 0, 1))


def drape(only, verbose=True):
    g = build(); body, pose, jk, tr = pieces(g); skin_ = body; bt = np.concatenate([g.f[:, [0, 1, 2]], g.f[:, [0, 2, 3]]]); out = {}
    from cloth import Cloth, params
    bn = normals(body, bt); at = lambda b: pose[b][1]
    t0 = time.time()
    for name, keep in (('trousers', tr), ('jacket', jk)):
        if name != only: continue
        fat = padded(g, (lambda h: .024 + .014 * np.clip((1.03 - h) / .06, 0, 1)) if name == 'jacket' else (lambda h: .004)); body = skin(g, pose, fat)
        f, S = region(g, keep); v0 = S @ g.v; v0[:, 1] = S @ g.plan; W = np.asarray(S @ g.W); W /= W.sum(1, keepdims=True)
        limb = {s: W[:, [IX[f'{b}{s}'] for b in (('uarm', 'uarmT', 'farm', 'farmT') if name == 'jacket' else ('thigh', 'thighT', 'calf'))]].sum(1) for s in 'LR'}
        lm = np.clip(limb['L'] + limb['R'], 0, 1)
        if name == 'jacket': ease = (.026 - .006 * np.clip((1.02 - v0[:, 1]) / .1, 0, 1)) * (1 - lm) + .027 * lm
        else:
            low = np.clip((.55 - v0[:, 1]) / .3, 0, 1); ease = .017 + .010 * lm + .002 * low + .012 * np.clip((.36 - v0[:, 1]) / .12, 0, 1)
        x, W2, t = tailor(g, f, S, body, ease, 3, None)
        _, _, border = ms.topology(t); rings = ms.loops(border); ring_at = [(r, x[r].mean(0)) for r in rings]
        # cuffs and hems onto planes, evenly
        for r, c in ring_at:
            if len(r) < 20: continue
            n = np.linalg.svd(x[r] - c)[2][2]; x[r] -= ((x[r] - c) @ n)[:, None] * n
        # rest lengths: a little more cloth along the limbs than there is limb
        d = np.zeros((len(x), 3)); rest = x.copy()
        e, _, _ = ms.topology(t)
        axis = lambda b, c: norm(at(c) - at(b))
        A = np.zeros((len(x), 3))
        for s in 'LR':
            for b, c in ((('uarm', 'farm'), ('farm', 'hand')) if name == 'jacket' else (('thigh', 'calf'), ('calf', 'foot'))):
                k = W[:, IX[b + s]] + (W[:, IX[b + 'T' + s]] if b + 'T' + s in IX else 0); A += k[:, None] * axis(b + s, c + s)
        A += (1 - np.clip(np.linalg.norm(A, axis=1), 0, 1))[:, None] * np.array([0, -1, 0]); A = norm(A)
        more = (1.20 if name == 'jacket' else 1.045) * lm + (1.10 if name == 'jacket' else 1.0) * (1 - lm)
        q = f; diag = np.concatenate([q[:, [0, 2]], q[:, [1, 3]]])
        rng = np.random.default_rng(4); start = x + normals(x, t) * ms.smooth(rng.normal(0, .02, (len(x), 1)), f, 12)
        c = Cloth(start, t, x, density=.40 if name == 'jacket' else .33, bend=BEND[name], extra=diag, flat=.45)
        ab = c.e; dd = x[ab[:, 0]] - x[ab[:, 1]]; aa = norm(A[ab[:, 0]] + A[ab[:, 1]]); al = (dd * aa).sum(1); m = (more[ab[:, 0]] + more[ab[:, 1]]) / 2
        rest = np.sqrt(np.maximum((dd ** 2).sum(1) - al ** 2, 0) + (al * m) ** 2).astype(np.float32)
        import cloth as cl; ei = np.ascontiguousarray(ab, np.int32)
        cl._c.sim_edges(c.h, len(ei), cl.ptr(ei, cl.C.c_int), cl.ptr(np.ascontiguousarray(rest)), cl.ptr(np.full(len(ei), 2e-6, np.float32)), cl.ptr(np.full(len(ei), 8e-6, np.float32)))
        # The belt of the harness holds the jacket at the waist, shoulder straps press it down
        cap = np.full(len(body), 9.)
        if name == 'jacket':
            y = g.plan; belt = (np.abs(y - 1.035) < .022) & (np.abs(g.v[:, 0]) < .25) & (g.W[:, [IX[b + s] for s in 'LR' for b in ('uarm', 'uarmT', 'farm', 'farmT', 'handL'[:4])]].sum(1) < .2); cap[belt] = .006
            pass
        L = {s_: (g.v - g.at['farm' + s_]) @ (g.at['hand' + s_] - g.at['farm' + s_]) / np.sum((g.at['hand' + s_] - g.at['farm' + s_]) ** 2) for s_ in 'LR'}; fore = np.where(g.v[:, 0] < 0, L['L'], L['R']); arm = g.W[:, [IX[b + s_] for s_ in 'LR' for b in ('farm', 'farmT', 'hand')]].sum(1) > .5
        if name == 'jacket':
            cap[arm & (fore > .66)] = .005; q = g.v; strap = ~arm & (np.abs(np.abs(q[:, 0]) - .092) < .022) & (g.plan > 1.05) & ((q[:, 2] < 0) | (g.plan > 1.42)); cap[strap] = .007
        bx, bt2 = body, bt
        if name == 'trousers':
            import parts, so_boot
            for x_, t_ in so_boot.shapes(g, pose): bt2 = np.concatenate([bt2, t_ + len(bx)]); bx = np.concatenate([bx, x_]); cap = np.concatenate([cap, np.full(len(x_), 9.)])
        else:
            o = load('trousers'); k = o['v0'][:, 1] > .72; ts = o['t'][k[o['t']].all(1)]; bt2 = np.concatenate([bt2, ts + len(bx)]); bx = np.concatenate([bx, o['x']]); cap = np.concatenate([cap, np.full(len(o['x']), 9.)])
        c.body(bx, bt2, cap)
        held, to = [], []
        for r, m0 in ring_at:
            if len(r) < 20: continue
            y = v0[r, 1].mean()
            if name == 'jacket':
                if y > 1.40: held.append(r); to.append(x[r])                                 # collar
                elif abs(m0[0]) > .25:                                                      # cuffs: closed tight round the wrist
                    ce = x[r].mean(0); held.append(r); to.append(ce + (x[r] - ce) * .80)
            elif y > .9: held.append(r); to.append(x[r])
            else: held.append(r); to.append(x[r].mean(0) + (x[r] - x[r].mean(0)) * 1.0)
        c.pins(np.concatenate(held), np.concatenate(to), 1e-6)
        soft = params(damping=6., selfDistance=.0, thickness=.004, capStiff=.02, gravity=(0, -2, 0)); real = params(damping=3., selfDistance=.0045, thickness=.004, capStiff=.03, wind=(0, .0, 9.), gravity=(0, -9.81, -2.5))
        c.step(soft, 8, 30); r = c.step(real, 32, 36); y = c.x
        if verbose: print(f'{name}: {len(x)} points, {len(t)} triangles, stretch {r:.4f}, edge {np.median(np.linalg.norm(y[ab[:,0]]-y[ab[:,1]],axis=1))*1000:.1f} mm, {time.time()-t0:.0f} s', [(len(r), m0.round(2)) for r, m0 in ring_at])
        np.savez(STORE % name, x=y, cut=x, f=f, W=W, v0=v0, t=t, body=skin_)


def load(name): return dict(np.load(STORE % name))


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] in ('jacket', 'trousers'): drape(sys.argv[1]); sys.exit()
    import subprocess
    for n in ('trousers', 'jacket'): subprocess.run([sys.executable, __file__, n], check=True)
    g = build(); bt = np.concatenate([g.f[:, [0, 1, 2]], g.f[:, [0, 2, 3]]]); j, t = load('jacket'), load('trousers')
    P = [(j['x'], j['t'], (.22, .035, .03), .35), (t['x'], t['t'], (.07, .072, .078), .2)]
    print(sheet(P, 'work/garments.png', target=(0, .85, 0), mm=62, size=(640, 1000), views=((-2.6, 1.3, -1.9), (-3, 1.2, 0), (-1.8, 1.4, 2.5), (.8, 1.4, 2.9)), sun=(-.7, .6, .15)))
