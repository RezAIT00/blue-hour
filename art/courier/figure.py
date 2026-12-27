"""Wren's body under the clothes: the CC0 base mesh of MakeHuman (MPFB2) with her own proportions, her joints and her skeleton. O4.
Axes everywhere in this folder are those of the game: metres, x to her right, y up, she looks to -Z. Her left is -x.

Reference pose: she stands, arms and legs hang straight down, palms to the thighs, feet flat and parallel. In it every bone has identity rotation,
so the world rotation of a bone IS its change from the reference. Flexion of hip and elbow is +x, of the knee -x, leaning forward is -x."""
import functools, gzip, json, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'source')
HEIGHT = 1.72           # barefoot. With boots she stands 1.75, with helmet 1.79
SOLE = .028             # under her heels and toes
BODY = 13380            # vertices of the skin in the base mesh
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')

PARENT = {'root': None, 'pelvis': 'root', 'spine1': 'pelvis', 'spine2': 'spine1', 'chest': 'spine2', 'neck': 'chest', 'head': 'neck', 'pack': 'chest', 'nozzleL': 'pack', 'nozzleR': 'pack',
          'needle': 'pack', 'parcel': 'pelvis'}
for s in 'LR':
    PARENT.update({f'clav{s}': 'chest', f'uarm{s}': f'clav{s}', f'uarmT{s}': f'uarm{s}', f'farm{s}': f'uarm{s}', f'farmT{s}': f'farm{s}', f'hand{s}': f'farm{s}',
                   f'thigh{s}': 'pelvis', f'thighT{s}': f'thigh{s}', f'calf{s}': f'thigh{s}', f'foot{s}': f'calf{s}', f'toe{s}': f'foot{s}'})
    for f in FINGERS:
        PARENT.update({f'{f}1{s}': f'hand{s}', f'{f}2{s}': f'{f}1{s}', f'{f}3{s}': f'{f}2{s}'})
BONES = list(PARENT)
IX = {b: i for i, b in enumerate(BONES)}

# Names of the weights that come with the base mesh -> ours
SOURCE = {'Root': 'pelvis', 'pelvis': 'pelvis', 'spine_01': 'spine1', 'spine_02': 'spine2', 'spine_03': 'chest', 'neck_01': 'neck', 'head': 'head'}
for s, t in (('l', 'L'), ('r', 'R')):
    SOURCE.update({f'clavicle_{s}': f'clav{t}', f'upperarm_{s}': f'uarm{t}', f'lowerarm_{s}': f'farm{t}', f'hand_{s}': f'hand{t}', f'thigh_{s}': f'thigh{t}', f'calf_{s}': f'calf{t}',
                   f'foot_{s}': f'foot{t}', f'ball_{s}': f'toe{t}'})
    for f in FINGERS:
        for k in '123':
            SOURCE[f'{f}_0{k}_{s}'] = f'{f}{k}{t}'

# ---------- proportions: a strong woman of about 33 who carries things for a living ----------
AGE_OLD, MUSCLE, WEIGHT = 0.13, 0.66, 0.40


def tri3(x):
    return max(0, 1 - 2 * x), 1 - abs(2 * x - 1), max(0, 2 * x - 1)


def recipe():
    r = {}
    m = dict(zip(('minmuscle', 'averagemuscle', 'maxmuscle'), tri3(MUSCLE)))
    w = dict(zip(('minweight', 'averageweight', 'maxweight'), tri3(WEIGHT)))
    for a, wa in (('young', 1 - AGE_OLD), ('old', AGE_OLD)):
        r[f'macrodetails/caucasian-female-{a}'] = wa
        for mm, wm in m.items():
            for ww, wt in w.items():
                k = wa * wm * wt
                if k > 1e-3:
                    r[f'macrodetails/universal-female-{a}-{mm}-{ww}'] = k
                    r[f'breast/female-{a}-{mm}-{ww}-mincup-averagefirmness'] = k * 0.8
    r.update({'torso/torso-vshape-incr': 0.30, 'stomach/stomach-tone-incr': 0.3, 'pelvis/pelvis-tone-incr': 0.3, 'arms/measure-upperarm-length-incr': 0.45,
              'arms/measure-lowerarm-length-incr': 0.30, 'legs/lowerlegs-height-incr': 0.25, 'legs/upperlegs-height-incr': 0.20,
              'legs/l-upperleg-muscle-incr': 0.25, 'legs/r-upperleg-muscle-incr': 0.25, 'legs/l-lowerleg-muscle-incr': 0.2, 'legs/r-lowerleg-muscle-incr': 0.2})
    return r


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


CUBES = {'pelvis': 'pelvis', 'spine1': 'spine-4', 'spine2': 'spine-3', 'chest': 'spine-2', 'neck': 'neck', 'head': 'head', 'clavL': 'l-clavicle', 'uarmL': 'l-shoulder', 'farmL': 'l-elbow',
         'handL': 'l-hand', 'thighL': 'l-upper-leg', 'calfL': 'l-knee', 'footL': 'l-ankle', 'toeL': 'l-foot-1', 'tipL': 'l-foot-2'}
for i, f in enumerate(FINGERS):
    for k in '1234':
        CUBES[f'{f}{k}L'] = f'l-finger-{i + 1}-{k}'


class Figure:
    """v, f (quads), W (n, bones), at: joints in the pose of the file, R0: world rotation of each bone there, off: offsets in the reference pose."""


def limb(d, forward=np.array([0, 0, -1.0])):
    """Rotation that takes the hanging reference to a limb along d which bends forward."""
    d = norm(d); h = norm(np.cross(d, forward))
    return np.stack([h, -d, np.cross(h, -d)], 1)


@functools.lru_cache(1)
def build():
    v, faces, group = [], [], None
    with open(os.path.join(SRC, 'base.obj')) as fh:
        for line in fh:
            if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
            elif line.startswith('g '): group = line.split()[1]
            elif line.startswith('f ') and group == 'body': faces.append([int(q.split('/')[0]) - 1 for q in line.split()[1:]])
    v = np.array(v)
    for path, w in recipe().items():
        idx, off = [], []
        with gzip.open(os.path.join(SRC, f'targets/{path}.target.gz'), 'rt') as fh:
            for line in fh:
                a = line.split()
                if a and a[0][0] != '#': idx.append(int(a[0])); off.append([float(x) for x in a[1:4]])
        if idx: v[np.array(idx)] += np.array(off) * w
    groups = json.load(open(os.path.join(SRC, 'basemesh_vertex_groups.json')))
    joint = lambda n: np.concatenate([v[a:b + 1] for a, b in groups['joint-' + n]]).mean(0)
    at = {k: joint(c) for k, c in CUBES.items()}
    v = v[:BODY]
    lo, hi = v[:, 1].min(), v[:, 1].max(); k = HEIGHT / (hi - lo)
    turn = np.array([-1, 1, -1.0]) * k                       # half a turn about y: she looks to -Z
    v = (v - [0, lo, 0]) * turn
    at = {n: (p - [0, lo, 0]) * turn for n, p in at.items()}
    for n in list(at):
        if n.endswith('L'): at[n[:-1] + 'R'] = at[n] * [-1, 1, 1]
        else: at[n][0] = 0
    g = Figure(); g.v, g.f = v, np.array(faces); g.plan = v[:, 1].copy() * 1.735 / HEIGHT      # height on the body itself, in which seams and hems are written down
    v[:, 1] += SOLE
    for n in at: at[n] = at[n] + [0, SOLE, 0]
    z0 = at['thighL'][2]                                     # hips over the origin
    v[:, 2] -= z0
    for n in at: at[n] = at[n] - [0, 0, z0]
    # MakeHuman puts its markers at the surface of the back: the joints of a spine are the middles of the vertebrae.
    at['pelvis'] = np.array([0, at['thighL'][1] + 0.025, 0.0])
    at['root'] = np.zeros(3)
    for s in 'LR':
        at[f'uarmT{s}'] = at[f'uarm{s}']; at[f'farmT{s}'] = at[f'farm{s}'] * .4 + at[f'hand{s}'] * .6; at[f'thighT{s}'] = at[f'thigh{s}']
    g.tips = {n: at.pop(n) for n in list(at) if n.startswith('tip') or n[-2] == '4'}
    R0 = {b: np.eye(3) for b in BONES}
    for s in 'LR':
        a = {n: at[n + s] for n in ('uarm', 'farm', 'hand', 'middle1', 'thigh', 'calf', 'foot', 'toe')}
        U = limb(a['farm'] - a['uarm']); L = limb(a['hand'] - a['farm']); L = frame(a['hand'] - a['farm'], U[:, 0]); H = frame(a['middle1'] - a['hand'], U[:, 0])
        T = limb(a['calf'] - a['thigh']); C = frame(a['foot'] - a['calf'], T[:, 0])
        toe = a['toe'] - a['foot']; F = ry(np.arctan2(-toe[0], -toe[2]))
        for b, M in (('uarm', U), ('uarmT', U), ('farm', L), ('farmT', L), ('hand', H), ('thigh', T), ('thighT', T), ('calf', C), ('foot', F), ('toe', F)): R0[b + s] = M
        for f in FINGERS:
            for k in '123': R0[f'{f}{k}{s}'] = H
    # Things she carries, placed in the reference pose of the trunk (trunk bones have no turn in the file, so the same numbers hold)
    g.at, g.R0 = at, R0
    for b, p in CARRIED.items(): at[b] = np.array(p, float)
    g.off = {b: (R0[p].T @ (at[b] - at[p]) if p else at[b]) for b, p in PARENT.items()}
    W = np.zeros((BODY, len(BONES)))
    for b, pairs in json.load(open(os.path.join(SRC, 'weights.game_engine.json')))['weights'].items():
        if len(pairs):
            p = np.array(pairs); i = p[:, 0].astype(int); ok = i < BODY; W[i[ok], IX[SOURCE[b]]] += p[ok, 1]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    for s in 'LR':
        for bone, end, twist, share in (('uarm', 'farm', 'uarmT', lambda t: 1 - smooth(t, .05, .75)), ('farm', 'hand', 'farmT', lambda t: smooth(t, .12, .75)), ('thigh', 'calf', 'thighT', lambda t: 1 - smooth(t, .05, .75))):
            a, d = at[bone + s], at[end + s] - at[bone + s]; t = share((v - a) @ d / (d @ d)); full = W[:, IX[bone + s]].copy()
            W[:, IX[twist + s]] = full * t; W[:, IX[bone + s]] = full * (1 - t)
    g.W = W
    return g


def frame(d, hinge):
    d = norm(d); h = norm(hinge - (hinge @ d) * d)
    return np.stack([h, -d, np.cross(h, -d)], 1)


# Places of carried things, metres, standing straight. hard.py builds round the same numbers.
CARRIED = {'pack': (0, 1.26, .14), 'nozzleL': (-.205, 1.045, .285), 'nozzleR': (.205, 1.045, .285), 'needle': (0, 1.405, .338), 'parcel': (-.185, 1.03, .03)}


def fk(g, turns, lift=None):
    """turns: {bone: 3x3 against its parent, from the reference}. Returns {bone: (R, p)} in the world, pelvis at its height unless `lift` says otherwise."""
    out = {}
    for b, p in PARENT.items():
        r = turns.get(b, np.eye(3))
        if p is None: out[b] = (r, np.zeros(3)); continue
        Rp, tp = out[p]
        out[b] = (Rp @ r, tp + Rp @ g.off[b] + (lift if b == 'pelvis' and lift is not None else 0))
    return out


def skin(g, pose, v=None, W=None):
    """Body of the file (or any points with weights on it) into a pose given by fk."""
    v = g.v if v is None else v; W = g.W if W is None else W
    o = np.zeros_like(v)
    for b, i in IX.items():
        w = W[:, i]; k = w > 0
        if k.any():
            R, p = pose[b]; o[k] += w[k, None] * ((v[k] - g.at[b]) @ (R @ g.R0[b].T).T + p)
    return o


D = np.pi / 180


def model_turns():
    """The pose the clothes are cut in: half way between hanging in the harness and running, so that no joint bends far from it."""
    t = {'spine1': rx(-3 * D), 'spine2': rx(-3 * D), 'chest': rx(-2 * D), 'neck': rx(2 * D), 'head': rx(4 * D)}
    for s, x in (('L', -1), ('R', 1)):
        t[f'uarm{s}'] = rz(x * 30 * D) @ rx(8 * D); t[f'farm{s}'] = rx(48 * D) ; t[f'hand{s}'] = rx(4 * D)
        t[f'uarmT{s}'] = np.eye(3)
        t[f'thigh{s}'] = rz(x * 6 * D) @ rx(15 * D); t[f'calf{s}'] = rx(-24 * D); t[f'foot{s}'] = rx(7 * D)
    return t


if __name__ == '__main__':
    g = build()
    for b in BONES:
        if not b.endswith('R'): print(f'{b:9s}', g.at[b].round(3), 'off', g.off[b].round(3))
    print('arm', np.linalg.norm(g.off['farmL']), np.linalg.norm(g.off['handL']), 'leg', np.linalg.norm(g.off['calfL']), np.linalg.norm(g.off['footL']), 'v', len(g.v), 'f', len(g.f))
