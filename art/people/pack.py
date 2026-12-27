"""All built figures into one file and one sheet. O4. python pack.py [names…] -> public/people/cast.bin, out/O4/people/atlas_{c,n,orm}.png (then: node pack.mjs); --soles: only what carries"""
import json, os, sys
import cv2, numpy as np
import make
from make import OUT, SIDE, look, simplify
f32 = np.float32; ORDER = ('awning', 'window', 'grey', 'rain', 'cream'); W, H = 3 * SIDE, 2 * SIDE; TO = os.path.join(make.ROOT, 'public', 'people')

CANOPY = {'grey': (0, 0x1b1d21), 'rain': (0, 0x1b1d21), 'cream': (1, 0x1a2824)}; HALF = SIDE // 2


def canopies(sheets):
    """The sixth square: two canopies seen from above, eight wet panels each, below them a patch of steel and one of wood."""
    from make import Noise, rgb, ramp
    ox, oy = 2 * SIDE, SIDE; mm = 1080 / (.97 * HALF); n = Noise(41); yy, xx = np.indices((HALF, HALF), dtype=f32); u, v = (xx + .5) / HALF - .5, (yy + .5) / HALF - .5; r, a = np.hypot(u, v) / .485, np.arctan2(v, u); seam = np.abs((a / (np.pi / 4) + .5) % 1 - .5) * (np.pi / 4) * r * .485 * HALF * mm
    for who, (k, tone) in CANOPY.items():
        fine, run = n.fbm((HALF, HALF), 5 / mm, n=2), n.fbm((HALF, HALF), 60 / mm, n=3); wet = np.clip(.5 + .5 * run + .3 * (r - .5), 0, 1); beads = ramp(n.fbm((HALF, HALF), 9 / mm, n=1) + .25 * run, 1.0, 1.5) * (r < .985); c = np.tile(rgb(tone), (HALF, HALF, 1)).astype(f32) * (1 + .06 * fine)[..., None]
        line = np.exp(-(seam / 3.2) ** 2); hem = np.exp(-((r - .975) * .485 * HALF * mm / 3.) ** 2); top = ramp(-r, -.045, -.035); c *= (1 - .35 * np.clip(line + hem, 0, 1) - .25 * wet)[..., None]; h = 1.6 * line + 1.2 * hem + 1.5 * beads + .15 * fine + .9 * n.fbm((HALF, HALF), 45 / mm, n=2) * np.clip(1 - seam / 90, 0, 1); rough = np.clip(.52 - .20 * wet - .22 * beads + .1 * (line + hem), .16, .8); c *= (1 - .4 * top)[..., None]
        gx, gy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * mm), (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * mm); q = np.stack([-gx, gy, np.ones_like(gx)], -1); q /= np.linalg.norm(q, axis=-1, keepdims=True); at = (slice(oy, oy + HALF), slice(ox + k * HALF, ox + (k + 1) * HALF)); to = lambda e: np.round(np.clip(e, 0, 1)[..., ::-1] * 255).astype(np.uint8)
        sheets['c'][at], sheets['n'][at], sheets['orm'][at] = to(c), to(q * .5 + .5), to(np.stack([1 - .25 * line, rough, 0 * rough], -1))
    for k, (tone, rough, metal) in enumerate(((0x46484c, .42, 1.), (0x3c2417, .38, 0.))):
        at = (slice(oy + HALF, oy + SIDE), slice(ox + k * HALF, ox + (k + 1) * HALF)); g = n.fbm((HALF, HALF), 6 / mm, 90 / mm, n=2); sheets['c'][at] = np.round(np.clip(rgb(tone) * (1 + .12 * g)[..., None], 0, 1)[..., ::-1] * 255).astype(np.uint8); sheets['orm'][at] = np.round(np.array([metal, rough, 1.]) * 255).astype(np.uint8)


def under(d, nb, side):
    """Heel and ball of a sole as its bone carries them: taken in the moment the sole lies flattest. In the first moment of a walk the foot is tilted, and points laid along it there hung under the ground for the rest of the step."""
    on = (d['tag'] == 'sole') & (d['W'][:, [nb.index(b + side) for b in ('foot', 'toe') if b + side in nb]].sum(1) > .5); x = d['x'][on]; w = d['W'][on]; w = w / w.sum(1, keepdims=True); A = d['M'][:, :, :3]
    P = np.einsum('fbij,pj,pb->fpi', A[..., :3], x, w, optimize=True) + np.einsum('fbi,pb->fpi', A[..., 3], w); low = P[..., 1].min(1); flat = int((np.ptp(P[..., 1], axis=1) + 3 * np.abs(low - low.min())).argmin()); q = P[flat]; back, front = q[:, 2].max(), q[:, 2].min(); long = back - front; out = []
    B = A[flat, nb.index('foot' + side)]
    for z in (back - .16 * long, back - .70 * long): near = np.abs(q[:, 2] - z) < .02; out += [*(B[:, :3].T @ (np.array([(q[near, 0].min() + q[near, 0].max()) / 2, q[near, 1].min(), z]) - B[:, 3]))]
    return out


def soles():
    """Only heel and ball of everybody anew, in the file as it is. As a new file: older views of the game hang on the old one."""
    to = os.path.join(TO, 'cast.bin'); raw = open(to, 'rb').read(); n = int(np.frombuffer(raw, np.uint32, 1)[0]); said = json.loads(raw[4:4 + n])
    for p in said['people']: d = np.load(os.path.join(OUT, f"{p['who']}_fig.npz")); nb = list(d['bones']); p['soles'] = [[nb.index('foot' + s), *[round(float(v), 4) for v in under(d, nb, s)]] for s in 'LR']; print(p['who'], p['soles'])
    write(to, said, raw[4 + n:])


def write(to, said, body):
    head = json.dumps(said, separators=(',', ':')).encode(); head += b' ' * (-(len(head) + 4) % 4); os.makedirs(TO, exist_ok=True); open(to + '.new', 'wb').write(np.uint32(len(head)).tobytes() + head + body); os.replace(to + '.new', to); print(4 + len(head) + len(body), 'bytes')


def umbrella(d, who, bones):
    """Place, turn, sheet, bone, all triangles and the few for the mirror."""
    x, t, u, k = d['ux'], d['ut'], d['uu'], d['uk']; n = look.normals(x, t); side = CANOPY[who][0]; ox, oy = 2 * SIDE, SIDE; uv = np.where((k == 0)[:, None], u * HALF + [ox + side * HALF, oy], [0., 0.]); uv = np.where(((k == 1) | (k == 2))[:, None], [ox + HALF * .5, oy + HALF * 1.5], uv); uv = np.where((k == 3)[:, None], [ox + HALF * 1.5, oy + HALF * 1.5], uv)
    c = t[k[t[:, 0]] == 0]; less, said = simplify(x, n, c, 90, .06, .1); stick = t[k[t[:, 0]] == 2]; print(who, 'umbrella', len(t), 'triangles,', said); return x, n, uv / [W, H], np.full(len(x), bones + int(d['ub'])), t, np.concatenate([less, stick[::2]])


def strikes(d):
    """The part of the cycle at which the left heel comes down: the foot is furthest ahead of the hips there."""
    nb = list(d['bones']); M = d['M']; f = d['x'][(d['W'][:, nb.index('footL')] > .8)].mean(0); z = M[:, nb.index('footL'), 2, :3] @ f + M[:, nb.index('footL'), 2, 3]; return int(z.argmin()) / len(M)


def pack(names):
    parts, X, N, U, I, J, K, C, bones, blob = [], [], [], [], [], [], [], [], 0, []; UP = []; sheets = {k: np.full((H, W, 3), v, np.uint8) for k, v in (('c', (40, 40, 40)), ('n', (255, 128, 128)), ('orm', (0, 200, 255)))}; o = 0; canopies(sheets)
    for who in names:
        d = np.load(os.path.join(OUT, f'{who}_fig.npz')); i = ORDER.index(who); cx, cy = i % 3 * SIDE, i // 3 * SIDE
        for k, s in sheets.items(): s[cy:cy + SIDE, cx:cx + SIDE] = cv2.imread(os.path.join(OUT, f'{who}_{k}.png'))
        x, n, t, w = d['x'], d['n'], d['t'], d['W']; uv = (d['uv'] * SIDE + [cx, cy]) / [W, H]; j = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, j, 1); q = q / q.sum(1, keepdims=True); b = np.floor(q * 255 + .5).astype(int); b[:, 0] += 255 - b.sum(1); less, said = simplify(x, n, t, max(len(t) // 9, 300), .05, .2); print(who, said); M = d['M'].astype(f32); nb = list(d['bones'])
        parts.append(dict(who=who, bones=[bones, len(nb)], moments=len(M), frames=sum(len(a) for a in blob), period=float(d['period']), speed=float(d['speed']), neck=[round(float(v), 4) for v in d['neck']], head=[round(float(v), 4) for v in d['head']], soles=[[nb.index('foot' + s_), *[round(float(v), 4) for v in under(d, nb, s_)]] for s_ in 'LR'], neckBone=nb.index('neck') if 'neck' in nb else -1, headBone=nb.index('head'), chestBone=nb.index('chest') if 'chest' in nb else -1, triangles=len(t), strike=strikes(d) if float(d['speed']) else 0, umbrella='ux' in d)); blob.append(M.reshape(-1))
        if 'ux' in d: UP.append(umbrella(d, who, bones))
        X.append(x); N.append(n); U.append(uv); I.append(t + o); C.append(less + o); J.append(j + bones); K.append(b); o += len(x); bones += len(nb)
    X, N, U, I, J, K, C = map(np.concatenate, (X, N, U, I, J, K, C)); AX = np.concatenate([X] + [q[0] for q in UP]); lo = AX.min(0); size = float((AX.max(0) - lo).max()); assert o < 65536 and bones < 256
    arrays = [('position', np.round((X - lo) / size * 65535).astype(np.uint16)), ('normal', np.concatenate([np.round(N * 127), np.zeros((len(N), 1))], 1).astype(np.int8)), ('uv', np.round(U * 65535).astype(np.uint16)), ('skinIndex', J.astype(np.uint8)), ('skinWeight', K.astype(np.uint8)), ('index', I.astype(np.uint16)), ('coarse', C.astype(np.uint16)), ('frames', np.concatenate(blob).astype(f32))]
    if UP:
        o2, i2, c2 = 0, [], []
        for q in UP: i2.append(q[4] + o2); c2.append(q[5] + o2); o2 += len(q[0])
        ux, un, uu, ub = (np.concatenate([q[i] for q in UP]) for i in range(4)); arrays += [('upPosition', np.round((ux - lo) / size * 65535).astype(np.uint16)), ('upNormal', np.concatenate([np.round(un * 127), np.zeros((len(un), 1))], 1).astype(np.int8)), ('upUv', np.round(uu * 65535).astype(np.uint16)), ('upBone', ub.astype(np.uint8)), ('upIndex', np.concatenate(i2).astype(np.uint16)), ('upCoarse', np.concatenate(c2).astype(np.uint16))]; print(f'umbrellas: {o2} points, {sum(map(len, i2))} triangles ({sum(map(len, c2))} in the mirror)')
    at, body, table = 0, b'', {}
    for n, a in arrays: raw = a.tobytes(); table[n] = [at, int(a.size)]; raw += b'\0' * (-len(raw) % 4); body += raw; at += len(raw)
    write(os.path.join(TO, 'cast.bin'), dict(low=[float(v) for v in lo], size=size, bones=bones, points=o, arrays=table, people=parts), body)
    for k, s in sheets.items(): cv2.imwrite(os.path.join(OUT, f'atlas_{k}.png'), s)
    print(f'{o} points, {len(I)} triangles ({len(C)} in the mirror), {bones} bones')

if __name__ == '__main__': soles() if '--soles' in sys.argv else pack([a for a in sys.argv[1:]] or [w for w in ORDER if os.path.exists(os.path.join(OUT, f'{w}_fig.npz'))])
