"""Mean stride of the capture (motion.py) -> src/courier/gait.json, widened from a jog to a sprint. Angles in the sense of src/courier/rig.ts: outward and forward positive on both sides. O4."""
import json, os
import numpy as np
from scipy.ndimage import gaussian_filter1d as gf
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..')); d = np.load(os.path.join(ROOT, 'out/O4/work/gait_raw.npz')); T = 'Rushed_FR.'; g = lambda k: d[T + k]; o = {}
s = lambda x, a=.8: gf(x, a, mode='wrap'); wide = lambda x, mid, k, to=None: (mid if to is None else to) + (x - mid) * k; R = np.radians
for k, n in (('pelvis', 'P'), ('spine', 'S'), ('head', 'H')):
    z, x, y = g(k).T; o[n + 'R'], o[n + 'P'], o[n + 'W'] = s(z - z.mean()), s(x - x.mean()), s(y - y.mean())
o['PY'] = s(g('pelvisY')[:, 0] - g('pelvisY').mean(), 1.2)
for q, sg in (('L', -1), ('R', 1)):
    z, x, y = g('uarm' + q).T; o['AA' + q] = s(wide(sg * z, np.mean(sg * z), .8, R(17))); o['AF' + q] = s(wide(x, R(-14), 1.55, R(-10))); o['AT' + q] = s(wide(-sg * y, np.mean(-sg * y), .7, R(-14))); e = g('elbow' + q)[:, 0]; o['EL' + q] = s(wide(e, R(70), .55, R(86)))
    z, x, y = g('thigh' + q).T; o['TA' + q] = s(wide(sg * z, np.mean(sg * z), .5, R(3))); o['TF' + q] = s(wide(x, R(20), 1.62, R(24))); o['TT' + q] = s(wide(-sg * y, np.mean(-sg * y), .5, R(4))); k = g('knee' + q)[:, 0]; o['KN' + q] = s(wide(k, R(18), 1.48)); o['FP' + q] = s(g('foot' + q)[:, 1])
# both halves of the stride a little closer to each other than in one tired take
for a in ('AA', 'AF', 'AT', 'EL', 'TA', 'TF', 'TT', 'KN', 'FP'): l, r = o[a + 'L'].copy(), np.roll(o[a + 'R'], -24); m = (l + r) / 2; o[a + 'L'], o[a + 'R'] = m * .7 + l * .3, np.roll(m * .7 + r * .3, 24)
json.dump({k: [round(float(v), 4) for v in x] for k, x in o.items()}, open(os.path.join(ROOT, 'src/courier/gait.json'), 'w'), separators=(',', ':'))
print({k: (round(float(np.degrees(v.min()))), round(float(np.degrees(v.max())))) for k, v in o.items()})
