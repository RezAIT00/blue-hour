"""Do the feet slide, do they sink in? The soles through one cycle of the built figures, as they are drawn, on the ground they walk over. O4. python slide.py [names]"""
import os, sys
import numpy as np
import make
for who in sys.argv[1:] or ('awning', 'window', 'grey', 'rain', 'cream'):
    d = np.load(os.path.join(make.OUT, f'{who}_fig.npz')); n = len(d['M']); K = 360 if d['speed'] else 24; way = float(d['speed'] * d['period']); u = np.arange(K) / K * n; i = u.astype(int); k = (u - i)[:, None, None, None]; M = d['M'][i] * (1 - k) + d['M'][(i + 1) % n] * k; nb = list(d['bones']); tag = d['tag'] == 'sole'; say = []
    for s in 'LR':
        own = tag & (d['W'][:, [nb.index(b) for b in ('foot' + s, 'toe' + s) if b in nb]].sum(1) > .5); x = np.concatenate([d['x'][own], np.ones((own.sum(), 1))], 1); q = np.einsum('vb,kbij,vj->kvi', d['W'][own], M, x); q[..., 2] -= np.arange(K)[:, None] / K * way
        low = q[..., 1].min(1); floor = np.percentile(low, 15); on = low < max(floor, 0) + .0025; nxt = np.concatenate([q[1:], q[:1] - [0, 0, way]]); v = np.linalg.norm((nxt - q)[..., [0, 2]], axis=2); touch = q[..., 1] < low[:, None] + .003; slip = np.array([np.median(v[a][touch[a]]) for a in range(K)]); say.append(f"{s}: down {on.mean() * 100:.0f} %, slides {slip[on].sum() * 100:.1f} cm a step (fastest {slip[on].max() * K / max(float(d['period']), .1) * 1.25 * 100:.0f} cm/s), sole {low[on].min() * 1000:.0f} to {low[on].max() * 1000:.0f} mm")
    print(who, f"{d['speed'] * 1.25:.2f} m/s, step {way / 2:.2f} m;" if d['speed'] else 'stands;', '; '.join(say))
