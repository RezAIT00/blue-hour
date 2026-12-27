"""Fit rectilinear cameras to surveyed Greene Street. Run from the project root.
Only pixel measurements and metric coordinates go into Git. Requires numpy/scipy.
"""
import json
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
OUT = ROOT / 'out/critic'
W, H = 1920, 1080


def camera(p, centre):
    """Metres (x, height, station north), then yaw, pitch, local Z roll, focal px.
    The last axis is positive ahead, as in ShotSpec, opposite to Three world Z.
    """
    a, b, c = np.radians(p[3:6])
    sa, sb, sc = np.sin([a, b, c])
    ca, cb, cc = np.cos([a, b, c])
    right, up = np.array([ca, 0, -sa]), np.array([-sa*sb, cb, -ca*sb])
    forward = np.array([sa*cb, sb, ca*cb])
    return np.stack([p[6]*(cc*right + sc*up) + W/2*forward,
                     p[6]*(sc*right - cc*up) + centre*forward, forward])


def fit(name, spec):
    centre = spec['height']/2
    directions = np.eye(3)
    observed = []
    # A point on a surveyed line gives one signed perpendicular distance, not
    # two coordinates. A parallel segment gives one angular residual in pixels
    # at the second end, holding the first end fixed.
    for label, axis, xyz, points, sigma in spec['lines']:
        for uv in points:
            observed.append((label, directions[axis], xyz, uv, sigma))
    for label, axis, segments, sigma in spec['parallels']:
        for u, v, x, y in segments:
            observed.append((label, directions[axis], [u, v], [x, y], sigma))

    initial = np.array(spec['initial'], dtype=float)
    prior = np.array(spec['sigma'], dtype=float)
    pixels = np.array([o[3] for o in observed])
    rays = np.array([o[1] for o in observed])
    controls = np.array([len(o[2]) == 3 for o in observed])
    points = np.array([o[2] if len(o[2]) == 3 else [*o[2], 1] for o in observed], dtype=float)
    weights = np.array([o[4] for o in observed])

    def residual(p):
        K = camera(p, centre)
        anchors = points.copy()
        anchors[controls] = (points[controls] - p[:3]) @ K.T
        lines = np.cross(anchors, rays @ K.T)
        return ((lines[:, :2]*pixels).sum(axis=1) + lines[:, 2]) / np.linalg.norm(lines[:, :2], axis=1)

    def objective(p):
        return np.r_[residual(p) / weights, (p-initial)/prior]

    # The camera is outside the building at the opposite corner of Grand.
    # Its facade starts at 143.4 + 15.1. Reserve 12 cm for the lens.
    limit = np.full(len(initial), np.inf)
    if 'maxAt' in spec:
        limit[2] = spec['maxAt']
    result = least_squares(objective, initial, loss='soft_l1', x_scale='jac',
                           bounds=(-np.inf, limit), max_nfev=2000)
    if not result.success:
        raise RuntimeError(result.message)
    p = result.x
    projected = camera(p, centre)
    d = residual(p)
    rms = lambda a: round(float(np.sqrt(np.mean(a*a))), 2)
    shot = dict(name=name, space='block', block='canalGrand', at=round(p[2], 6),
                position=[round(p[0], 6), round(p[1], 6), 0],
                target=np.round([p[0], p[1], 0]+projected[2]*10, 7).tolist(),
                rollDegrees=round(p[5], 7), shiftY=round((centre-spec['top']-H/2)/H, 9),
                focalLengthMm=round(p[6]*36/W, 7), time=1.5, empty=True, night=0, rain=0)
    errors = [dict(feature=o[0], observed=o[3], error=round(float(e), 2),
                   kind='location' if c else 'parallel') for o, e, c in zip(observed, d, controls)]
    print(f'{name}: {np.round(p, 3)}. {sum(controls)} measured edge samples, '
          f'RMS {rms(d[controls])} px. {sum(~controls)} parallels, RMS {rms(d[~controls])} px.')
    for label in dict.fromkeys(o[0] for o in observed):
        print(' ', label, ', '.join(str(e['error']) for e in errors if e['feature'] == label))
    stats = dict(name=name, rmsPx=rms(d[controls]), maxPx=round(float(np.abs(d[controls]).max()), 2),
                 parallelRmsPx=rms(d[~controls]), controls=int(controls.sum()), residuals=errors,
                 vp=np.round(projected[:2, 2]/projected[2, 2], 2).tolist())
    return shot, stats


if __name__ == '__main__':
    specs = json.loads((HERE / 'controls.json').read_text(encoding='utf8'))
    shots, errors = zip(*(fit(k, v) for k, v in specs.items()))
    OUT.mkdir(parents=True, exist_ok=True)
    for fn, data in [(HERE / 'match.json', shots), (OUT / 'fit.json', errors)]:
        fn.write_text(json.dumps(data, indent=2) + '\n', encoding='utf8')

