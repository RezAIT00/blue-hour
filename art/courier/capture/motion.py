"""Running from capture (100STYLE, CC BY 4.0, Mason, Starke, Komura) onto Wren: mean stride as joint angles over 48 phases. O4.
python capture/motion.py [take ...]   -> src/courier/gait.json. Phase 0 is the strike of the left foot, 0.5 of the right one."""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
from scipy.ndimage import gaussian_filter1d as gf
from figure import norm
ROOT = os.path.abspath(os.path.join(HERE, '../../..')); AX = {'X': 0, 'Y': 1, 'Z': 2}


def rot(axis, a):
    c, s = np.cos(a), np.sin(a); m = np.zeros((len(a), 3, 3)); i, j = (axis + 1) % 3, (axis + 2) % 3; m[:, axis, axis] = 1; m[:, i, i] = c; m[:, j, j] = c; m[:, i, j] = -s; m[:, j, i] = s; return m


def bvh(path):
    head, body = open(path).read().split('MOTION', 1); names, par, off, chan, stack = [], [], [], [], []
    for ln in head.splitlines():
        t = ln.split()
        if not t: continue
        if t[0] in ('ROOT', 'JOINT', 'End'): names.append(t[1] if t[0] != 'End' else names[stack[-1]] + '_end'); par.append(stack[-1] if stack else -1); off.append(None); chan.append([]); stack.append(len(names) - 1)
        elif t[0] == 'OFFSET': off[stack[-1]] = [float(v) * .01 for v in t[1:4]]
        elif t[0] == 'CHANNELS': chan[stack[-1]] = t[2:]
        elif t[0] == '}': stack.pop()
    l = body.strip().split('\n', 2); dt = float(l[1].split(':')[1]); n = sum(map(len, chan)); d = np.array(l[2].split(), float).reshape(-1, n); F = len(d); P, Q, k = [], [], 0
    for j in range(len(names)):
        m = np.tile(np.eye(3), (F, 1, 1)); p = np.tile(off[j], (F, 1))
        for c in chan[j]:
            v = d[:, k]; k += 1
            if c.endswith('position'): p[:, AX[c[0]]] = v * .01
            else: m = m @ rot(AX[c[0]], np.radians(v))
        a = par[j]
        if a < 0: P.append(p); Q.append(m)
        else: P.append(P[a] + np.einsum('fij,fj->fi', Q[a], p)); Q.append(Q[a] @ m)
    return {n: i for i, n in enumerate(names)}, np.stack(P, 1), np.stack(Q, 1), dt


def limb(d, hinge): d = norm(d); h = norm(hinge - np.sum(hinge * d, -1, keepdims=True) * d); return np.stack([h, -d, np.cross(h, -d)], -1)
T = lambda m: np.swapaxes(m, -1, -2)
def zxy(m): x = np.arcsin(np.clip(m[..., 2, 1], -1, 1)); return np.arctan2(-m[..., 0, 1], m[..., 1, 1]), x, np.arctan2(-m[..., 2, 0], m[..., 2, 2])      # m = Rz(a) Rx(b) Ry(c)


def angles(path):
    """Joint angles of every picture, travel turned to -Z."""
    ix, P, Q, dt = bvh(path); fps = 1 / dt; pel = P[:, ix['Hips']]; v = np.gradient(gf(pel, .15 * fps, axis=0), dt, axis=0); yaw = gf(np.unwrap(np.arctan2(-v[:, 0], -v[:, 2])), .4 * fps); U = rot(1, -yaw); P = np.einsum('fij,fkj->fki', U, P - pel[:, None] * [1, 0, 1]); Q = U[:, None] @ Q
    at = lambda n: P[:, ix[n]]; o = {}; half = np.diag([-1., 1, -1])        # the capture looks to +Z in its own rest pose
    rel = lambda n: Q[:, ix[n]] @ half; pe, c1, ch, hd = rel('Hips'), rel('Chest'), rel('Chest4'), rel('Head')
    o['pelvis'] = zxy(pe); o['spine'] = zxy(T(pe) @ ch); o['head'] = zxy(T(ch) @ hd); o['pelvisY'] = pel[:, 1]; o['pelvisZ'] = pel[:, 2] * 0
    fwd = np.tile([0, 0, -1.], (len(P), 1)); X = np.tile([1., 0, 0], (len(P), 1))
    for s, S in (('L', 'Left'), ('R', 'Right')):
        a, b, c = at(S + 'Shoulder'), at(S + 'Elbow'), at(S + 'Wrist'); d, e = norm(b - a), norm(c - b); h = np.cross(d, e); U_ = limb(d, h); L_ = limb(e, h); o['uarm' + s] = zxy(T(ch) @ U_); o['elbow' + s] = np.arccos(np.clip((d * e).sum(1), -1, 1))
        a, b, c = at(S + 'Hip'), at(S + 'Knee'), at(S + 'Ankle'); d, e = norm(b - a), norm(c - b); side = np.einsum('fij,j->fi', rel(S + 'Hip'), [1., 0, 0]); k = np.cross(e, d); w = np.clip(np.linalg.norm(k, axis=1, keepdims=True) / .35, 0, 1); side = norm(side * (1 - w) + norm(k) * w)
        U_ = limb(d, side); L_ = limb(e, side); o['thigh' + s] = zxy(T(pe) @ U_); o['knee' + s] = np.arccos(np.clip((d * e).sum(1), -1, 1)); o['foot' + s] = zxy(T(L_) @ rel(S + 'Ankle'))
        o['toe' + s] = at(S + 'Toe'); o['ankle' + s] = at(S + 'Ankle')
    return o, np.hypot(v[:, 0], v[:, 2]), fps


def strides(o, speed, fps, least):
    """Pictures of every strike: the toe slows down against the ground."""
    on = {}
    for s in 'LR':
        t = gf(o['toe' + s], .012 * fps, axis=0); back = np.gradient(t[:, 2], 1 / fps); low = t[:, 1] < np.percentile(t[:, 1], 4) + .05; c = low & (np.abs(back - speed) < .45 * speed); d = np.diff(np.r_[0, c.astype(int), 0]); a, b = np.flatnonzero(d == 1), np.flatnonzero(d == -1); on[s] = [(i, j) for i, j in zip(a, b) if j - i > .05 * fps]
    L = [a for a, _ in on['L']]; R = [a for a, _ in on['R']]; out = []
    for a, b in zip(L, L[1:]):
        m = [r for r in R if a < r < b]
        if len(m) == 1 and .4 < (b - a) / fps < .95 and speed[a:b].min() > least: out.append((a, m[0], b))
    st = np.mean([(j - i) for s in 'LR' for i, j in on[s] if speed[i] > least]) / fps; return out, st


if __name__ == '__main__':
    N = 48; keep = []
    for take in sys.argv[1:] or ['Rushed_FR', 'Neutral_FR']:
        o, speed, fps = angles(os.path.join(ROOT, 'out/O4/work', take + '.bvh')); top = np.percentile(speed, 85); st, contact = strides(o, speed, fps, top * .82); T_ = np.mean([(b - a) / fps for a, _, b in st]) if st else 0
        print(take, f'{fps:.0f} fps, speed 85% {top:.2f} m/s, {len(st)} strides of {T_:.3f} s, contact {contact:.3f} s'); cur = {}
        for k, q in o.items():
            if k[:3] in ('toe', 'ank'): continue
            q = np.stack(q, 1) if isinstance(q, tuple) else q[:, None]; q = np.unwrap(q, axis=0) if k not in ('pelvisY', 'pelvisZ') else q
            cy = np.array([[np.interp(np.interp(p, [0, .5, 1], [a, m, b]), np.arange(len(q)), q[:, j]) for j in range(q.shape[1])] for a, m, b in st for p in np.arange(N) / N]).reshape(len(st), N, -1); cur[k] = np.median(cy, 0)
        for k, c in cur.items(): print(f'  {k:8s}', ' '.join(f'{np.degrees(c[:, j].min()):6.0f}..{np.degrees(c[:, j].max()):4.0f} at {c[:, j].argmax() / N:.2f}' if k[:6] != 'pelvis' or k == 'pelvis' else f'{c[:, j].min():.3f}..{c[:, j].max():.3f} at {c[:, j].argmax() / N:.2f}' for j in range(c.shape[1])))
        keep.append((take, cur))
    np.savez(os.path.join(ROOT, 'out/O4/work/gait_raw.npz'), **{f'{t}.{k}': c for t, cur in keep for k, c in cur.items()})
