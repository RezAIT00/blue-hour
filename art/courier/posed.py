"""Pictures of her in moments of real motion, on the processor, no queue. O4.
npx esbuild art/courier/poses.ts --bundle --platform=node --format=esm | node --input-type=module - > out/O4/work/poses.json; python posed.py [file.json] [names ...] [--out name]"""
import json, os, sys
import numpy as np
import build, look
from figure import BONES
OUT = look.OUT


def turnm(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def main():
    a = sys.argv[1:]; name = 'posed'
    if '--out' in a: i = a.index('--out'); name = a[i + 1]; del a[i:i + 2]
    f = a.pop(0) if a and a[0].endswith('.json') else os.path.join(OUT, 'work/poses.json'); J = json.load(open(f)); g, pose, P = build.collect(); M = build.assemble(P); rows = []; assert J['bones'] == list(BONES)
    ground = lambda y: (np.array([[-3, y, -3], [3, y, -3], [3, y, 3], [-3, y, 3]], float), np.array([[0, 2, 1], [0, 3, 2]]), (.10, .10, .11), .1)
    for q in J['poses']:
        if a and q['name'] not in a: continue
        G = np.array(q['g']).reshape(-1, 4); p = np.array(q['p']).reshape(-1, 3); R = np.stack([turnm(v) for v in G]); T = [(R[i] @ pose[b][0].T, p[i]) for i, b in enumerate(BONES)]; O = np.stack([pose[b][1] for b in BONES]); Q = []
        for n, m in M.items(): W = m['W']; r = np.einsum('nb,bij->nij', W, np.stack([t[0] for t in T])); s = W @ np.stack([t[1] - t[0] @ o for t, o in zip(T, O)]); x = np.einsum('nij,nj->ni', r, m['x']) + s; nn = np.einsum('nij,nj->ni', r, m['n']); Q.append((x, m['t'], build.sampled(n, m), .4, nn / np.linalg.norm(nn, axis=1, keepdims=True)))
        low = min(v[0][:, 1].min() for v in Q); mid = p[BONES.index('pelvis')]; Q.append(ground(q.get('ground', 0.))); print(f"{q['name']:14s} lowest {low * 100:6.1f} cm, hips {mid[1]:.2f} m")
        rows.append(np.concatenate([look.picture(Q, (e[0], e[1], mid[2] + e[2]), (0, max(mid[1] - .1, .45), mid[2]), 50, (420, 380), radius=1.3) for e in ((-3.0, 1.2, -.9), (2.3, 1.6, 2.2), (0.6, 1.2, -3.2))], 1))
    from PIL import Image
    k = (len(rows) + 1) // 2 if len(rows) > 5 else len(rows); cols = [np.concatenate(rows[i:i + k] + [np.zeros_like(rows[0])] * (k - len(rows[i:i + k]))) for i in range(0, len(rows), k)]; Image.fromarray(np.concatenate(cols, 1)).save(os.path.join(OUT, f'work/{name}.png'))


main()
