"""Is there a head under the umbrella? The rim against the brows from the front and against the back of the head from behind, every phase of the step. O4. python rim.py [names]
+ is free: so many cm of the head show above that line. Brows: 5 cm over the joint of the head. Back: the middle of the skull, 6 cm over it. From 3, 12 and 20 m, camera 1.0, 1.7 and 3 m high. (O1, 27 Dec 08:00)"""
import os, sys
import numpy as np
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'out', 'O4', 'people')
for who in sys.argv[1:] or ('cream', 'grey', 'rain'):
    d = np.load(os.path.join(OUT, f'{who}_fig.npz')); M = d['M']; ub = int(d['ub']); hb = list(d['bones']).index('head'); head = d['head']; can = d['ux'][:321]; P = d['x'][d['W'][:, hb] > .9]; q = lambda v, b, m: v @ m[b][:, :3].T + m[b][:, 3]; near = []; print(who, 'top of the canopy over the ground %.2f m, of the head %.2f' % (q(can, ub, M[0])[:, 1].max(), q(P, hb, M[0])[:, 1].max()))
    for side, mark in ((-1, head + [0, .050, -.085]), (1, head + [0, .060, .075])):
        for far, high in ((3, 1.7), (12, 1.7), (12, 3.), (20, 1.)):
            free = []
            for m in M:
                e = q(mark[None], hb, m)[0]; c = np.array([e[0], high, e[2] + side * far]); r = q(can[-40:], ub, m); k = (side * (r[:, 2] - e[2]) > 0); r = r[k]; p = c + (r - c) * ((e[2] - c[2]) / (r[:, 2] - c[2]))[:, None]; f = np.abs(p[:, 0] - e[0]) < .09; free.append((p[f, 1].min() - e[1]) * 100 if f.any() else 99)
            print('   ', 'front' if side < 0 else 'behind', f'{far} m, {high} m high: {min(free):.1f} .. {max(free):.1f} cm')
    for m in M: near.append(np.linalg.norm(q(can, ub, m)[:, None] - q(P, hb, m)[None, ::3], axis=2).min() * 100)
    print('    cloth to head at least %.1f cm' % min(near))
