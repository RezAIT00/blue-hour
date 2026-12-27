"""Fits the collision capsules to the finished mesh, each in the space of one bone -> src/courier/capsules.json. After build.py. O4."""
import json, os, sys, time
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
import figure as fg, look
from figure import BONES, IX
OUTER = {'jacket', 'trousers', 'helmet', 'visor', 'gasket', 'collar', 'scarf', 'bootL', 'bootR', 'soleL', 'soleR', 'gloveL', 'gloveR', 'parcel', 'tank', 'cap', 'grip'} | {f'{n}{s}' for n in ('turbineCase', 'turbineHot', 'turbineSteel', 'pipe', 'jet') for s in (-1, 1)}
# part, bone it moves with, bones whose skin it covers, how many, meshes (all outer ones if empty)
JOBS = [('helmet', 'head', ['head', 'neck'], 3, ['helmet', 'visor', 'gasket']), ('chest', 'chest', ['chest', 'clavL', 'clavR'], 9, ['jacket']), ('chest', 'neck', ['neck'], 2, ['collar', 'scarf']), ('chest', 'spine2', ['spine2'], 5, ['jacket']), ('pelvis', 'pelvis', ['pelvis', 'spine1'], 9, ['jacket', 'trousers']),
        ('pack', 'pack', ['pack'], 6, ['turbineCase-1', 'turbineHot-1', 'turbineSteel-1', 'pipe-1']), ('pack', 'pack', ['pack'], 6, ['turbineCase1', 'turbineHot1', 'turbineSteel1', 'pipe1']), ('pack', 'pack', ['pack'], 2, ['tank', 'cap']), ('parcel', 'parcel', ['parcel'], 6, ['parcel'])]
for q, n in (('L', 'Left'), ('R', 'Right')):
    F = [f'{f}{k}{q}' for f in ('index', 'middle', 'ring', 'pinky') for k in (1, 2, 3)]; T = [f'thumb{k}{q}' for k in (1, 2, 3)]
    JOBS += [('pack', 'nozzle' + q, ['nozzle' + q], 1, []), ('upperArm' + n, 'uarm' + q, ['uarm' + q, 'uarmT' + q], 4, []), ('foreArm' + n, 'farm' + q, ['farm' + q, 'farmT' + q], 4, []), ('hand' + n, 'hand' + q, ['hand' + q, f'thumb1{q}'], 3, ['glove' + q]),
             ('hand' + n, f'thumb2{q}', [f'thumb2{q}', f'thumb3{q}'], 1, ['glove' + q]), ('hand' + n, f'middle1{q}', F[::3], 2, ['glove' + q]), ('hand' + n, f'middle2{q}', F[1::3], 2, ['glove' + q]), ('hand' + n, f'middle3{q}', F[2::3], 1, ['glove' + q]), ('thigh' + n, 'thigh' + q, ['thigh' + q, 'thighT' + q], 5, ['trousers']), ('shin' + n, 'calf' + q, ['calf' + q], 5, ['trousers']), ('foot' + n, 'foot' + q, ['foot' + q], 6, ['boot' + q, 'sole' + q]), ('foot' + n, 'toe' + q, ['toe' + q], 3, ['boot' + q, 'sole' + q])]


def sdf(p, c):
    a, b, r = c[:, :3], c[:, 3:6], c[:, 6]; d = b - a; v = p[:, None] - a; h = np.clip((v * d).sum(2) / np.maximum((d * d).sum(1), 1e-9), 0, 1); return np.linalg.norm(v - h[..., None] * d, axis=2) - r


BALL = np.random.default_rng(1).normal(size=(26, 3)); BALL /= np.linalg.norm(BALL, axis=1)[:, None]
def skin_of(c):
    out = []
    for q in c:
        d = q[3:6] - q[:3]; L = np.linalg.norm(d); u = d / max(L, 1e-9); s = BALL @ u; t = np.random.default_rng(2).uniform(size=len(BALL)); side = BALL - s[:, None] * u; side /= np.maximum(np.linalg.norm(side, axis=1), 1e-6)[:, None]
        out.append(np.where((s > 0)[:, None], q[3:6], q[:3]) + BALL * q[6]); out.append(q[:3] + t[:, None] * d + side * q[6])
    return np.concatenate(out)


def fit(a):
    """Begins with half of them and puts each further one where the mesh is worst off."""
    p, k, whole, seed = a; rng = np.random.default_rng(seed); tree = cKDTree(whole); m = p.mean(0); best = None
    def start(q):
        w = np.linalg.svd(q - q.mean(0), full_matrices=False)[2] if len(q) > 3 else np.eye(3); u = (q - q.mean(0)) @ w[0]; l = np.percentile(u, [15, 85]) * .7; c = q.mean(0) + (m - q.mean(0)) * .25; r = np.median(np.linalg.norm((q - c) - ((q - c) @ w[0])[:, None] * w[0], axis=1)); return [*(c + w[0] * l[0]), *(c + w[0] * l[1]), float(np.clip(r, .008, .15))]
    def res(v, hard=False):
        c = v.reshape(-1, 7).copy(); c[:, 6] = np.abs(c[:, 6]); f = sdf(p, c).min(1); s = skin_of(c); inside = sdf(s, c); n = len(BALL) * 2; inside[np.arange(len(s)), np.arange(len(s)) // n] = 1; d = tree.query(s)[0]; back = np.where(inside.min(1) < 0, 0, np.maximum(d - .008, 0)); return np.concatenate([f * (1 + (np.abs(f) / .006) ** 1.6) if hard else f + np.sign(f) * np.maximum(np.abs(f) - .005, 0) * 5, back * 1.2 * np.sqrt(len(p) / len(s))])
    for go in range(4):
        n = max(1, (k + 1) // 2); c = p[rng.choice(len(p), n, replace=False)]
        for _ in range(12): i = np.linalg.norm(p[:, None] - c, axis=2).argmin(1); c = np.array([p[i == j].mean(0) if (i == j).any() else c[j] for j in range(n)])
        x = np.array([v for j in range(n) for v in start(p[i == j] if (i == j).sum() > 8 else p)])
        while True:
            full = len(x) == 7 * k; o = least_squares(res, x, max_nfev=70 if full else 12); x = o.x
            if full: o = least_squares(res, x, max_nfev=25, args=(True,)); x = o.x if np.percentile(np.abs(res(o.x)), 99) < np.percentile(np.abs(res(x)), 99) else x; break
            c = x.reshape(-1, 7).copy(); c[:, 6] = np.abs(c[:, 6]); f = np.abs(sdf(p, c).min(1)); w = p[np.argsort(-f)[:max(6, len(p) // 40)]]; near = p[np.linalg.norm(p - w[0], axis=1) < .035]; x = np.concatenate([x, start(near)])
        f = np.abs(res(x)); e = np.percentile(f, 99) + f.mean()
        if best is None or e < best[0]: best = (e, x)
    c = best[1].reshape(-1, 7); c[:, 6] = np.abs(c[:, 6]); return c


OUT = os.path.join(look.ROOT, 'src/courier/capsules.json')
def moving(caps, cut, X, W, All, AllW, AllN):
    """Capsules against the skinned mesh in moments of real motion (poses.ts)."""
    f = os.path.join(look.OUT, 'work/poses.json')
    if not os.path.exists(f): return print('no poses.json: run poses.ts first')
    J = json.load(open(f)); assert J['bones'] == list(BONES); from scipy.spatial.transform import Rotation; every = []; R0 = np.array([cut[b][0] for b in BONES]); o0 = np.array([cut[b][1] for b in BONES])
    for P in J['poses']:
        R = Rotation.from_quat(np.array(P['g']).reshape(-1, 4)).as_matrix(); o = np.array(P['p']).reshape(-1, 3); A = R @ R0.transpose(0, 2, 1); t = o - np.einsum('bij,bj->bi', A, o0)
        go = lambda x, w: np.einsum('nij,nj->ni', np.tensordot(w, A, 1), x) + w @ t
        x, a = go(X, W / W.sum(1, keepdims=True)), go(All, AllW / AllW.sum(1, keepdims=True)); c = np.array([[*(R[k['bone']] @ k['a'] + o[k['bone']]), *(R[k['bone']] @ k['b'] + o[k['bone']]), k['r']] for k in caps])
        f = sdf(x, c).min(1); s = skin_of(c); q = sdf(s, c); n = np.arange(len(s)) // (len(BALL) * 2); q[np.arange(len(s)), n] = 1; out = q.min(1) > 0; T = cKDTree(a); b, nn = T.query(s[out], k=5); turn = np.tensordot(AllW / AllW.sum(1, keepdims=True), A, 1); nw = np.einsum('nij,nj->ni', turn, AllN); side = ((s[out][:, None] - a[nn]) * nw[nn]).sum(2); b = np.where((side > 0).mean(1) > .5, b[:, 0], 0); i = b.argmax(); j = f.argmax()  # what lies inside her body stands out nowhere
        every.append((f.max(), b.max())); near = ((c[:, :3] + c[:, 3:6]) / 2 - x[j]); w = caps[int((near ** 2).sum(1).argmin())]['part']
        print(f"{P['name']:8} mesh outside max {f.max()*1000:5.1f} mm (99% {np.percentile(f, 99)*1000:4.1f}, near {w}), capsules outside max {b.max()*1000:5.1f} mm (99% {np.percentile(b, 99)*1000:4.1f}, {caps[n[out][i]]['part']})")
    print('in motion: mesh outside capsules %.1f mm, capsules outside mesh %.1f mm' % tuple(np.array(every).max(0) * 1000))


def cloud():
    """Her outside as points: what can meet something (X), and everything (All), with bone, piece, weights and normals."""
    g = fg.build(); pose = fg.fk(g, fg.model_turns()); d = np.load(os.environ.get('PARTS') or os.path.join(look.OUT, 'work/parts.npz')); names = [str(n) for n in d['names']]; rng = np.random.default_rng(int(os.environ.get('SAMPLE', 0))); X, B, M, NN, WW = [], [], [], [], []
    for i, n in enumerate(names):
        if n not in OUTER: continue
        x, f, w = d[f'x{i}'], d[f'f{i}'], d[f'w{i}']; a = np.linalg.norm(np.cross(x[f[:, 1]] - x[f[:, 0]], x[f[:, 2]] - x[f[:, 0]]), axis=1) / 2; k = max(60, int(a.sum() * float(os.environ.get('DENSE', 26000)))); t = rng.choice(len(f), k, p=a / a.sum()); u = np.sort(rng.uniform(size=(k, 2)), 1); b = np.column_stack([u[:, 0], u[:, 1] - u[:, 0], 1 - u[:, 1]])
        X.append(np.einsum('ij,ijk->ik', b, x[f[t]])); nn = np.cross(x[f[t, 1]] - x[f[t, 0]], x[f[t, 2]] - x[f[t, 0]]); NN.append(nn / np.maximum(np.linalg.norm(nn, axis=1), 1e-12)[:, None]); B.append(w[f[t, 0]]); M.append(np.full(k, names.index(n))); WW.append(np.einsum('ij,ijk->ik', b, d[f'W{i}'][f[t]].astype(np.float32)))
    X, B, M = map(np.concatenate, (X, B, M)); hem = X[(M == names.index('jacket')) & (B == IX['pelvis']), 1].min(); tr = M == names.index('trousers'); keep = ~(tr & (B == IX['pelvis']) & (X[:, 1] > hem + .03)); keep &= ~((M == names.index('trousers')) & (X[:, 1] < 0)); X, B, M = X[keep], B[keep], M[keep]; W = np.concatenate(WW)[keep]
    # What another piece covers can meet nothing: boot under trouser leg, trousers under jacket, scarf in the helmet.
    N = np.concatenate(NN)[keep]; tree = cKDTree(X); hidden = np.zeros(len(X), bool)
    for h in (.010, .018, .027, .037, .048, .06):
        for i, l in enumerate(tree.query_ball_point(X + N * h, .008)): hidden[i] |= any(M[k] != M[i] for k in l)
    hidden |= (M == names.index('scarf')) & (B == IX['head']); All, AllB, AllW, AllN = X, B, W, N; X, B, M, W = X[~hidden], B[~hidden], M[~hidden], W[~hidden]
    return pose, names, X, B, M, W, N[~hidden], All, AllB, AllW, AllN


if __name__ == '__main__':
    t0 = time.time(); rng = np.random.default_rng(0); pose, names, X, B, M, W, _, All, AllB, AllW, AllN = cloud(); todo = []
    if '--measure' in sys.argv: moving(json.load(open(OUT)), pose, X, W, All, AllW, AllN); sys.exit()
    for part, bone, cover, k, only in JOBS:
        m = np.isin(B, [IX[c] for c in cover]) & (np.isin(M, [names.index(o) for o in only]) if only else True); p = X[m]; p = p[rng.choice(len(p), min(len(p), 420), replace=False)]; own = All[np.isin(AllB, [IX[c] for c in cover]) | (cKDTree(p).query(All)[0] < .03)]; todo.append((p, k, own, len(todo)))  # a capsule may only lie in what moves with its bone
    with ProcessPoolExecutor(12) as ex: C = list(ex.map(fit, todo))
    out, allc = [], np.concatenate(C)
    for (part, bone, cover, k, only), c, (p, *_ ) in zip(JOBS, C, todo):
        R, o = pose[bone]; f = np.abs(sdf(p, allc).min(1)); print(f'{part:14}{bone:10}{k}  mean {f.mean()*1000:4.1f} mm  99% {np.percentile(f, 99)*1000:4.1f}  max {f.max()*1000:4.1f}')
        for q in c: out.append(dict(part=part, bone=IX[bone], a=[round(float(v), 4) for v in R.T @ (q[:3] - o)], b=[round(float(v), 4) for v in R.T @ (q[3:6] - o)], r=round(float(q[6]), 4)))
    json.dump(out, open(OUT, 'w'), separators=(',', ':')); moving(out, pose, X, W, All, AllW, AllN)
    f = sdf(X, allc).min(1); s = skin_of(allc); inside = sdf(s, allc); inside[np.arange(len(s)), np.arange(len(s)) // (len(BALL) * 2)] = 1; s = s[inside.min(1) > 0]; b = cKDTree(All).query(s)[0]; w = np.argmax(np.abs(f))
    wb = s[b.argmax()]; print('furthest capsule surface at', wb.round(2), 'over 1 cm: mesh %.1f%%, capsules %.1f%%' % (100 * (np.abs(f) > .01).mean(), 100 * (b > .01).mean())); print(f'{len(out)} capsules; mesh outside them {f.max()*1000:.1f} mm, 99% {np.percentile(np.abs(f), 99)*1000:.1f}, worst at {names[M[w]]} {BONES[B[w]]} {X[w].round(2)}; capsule outside the mesh {b.max()*1000:.1f} mm, 99% {np.percentile(b, 99)*1000:.1f}; {time.time()-t0:.0f} s')
