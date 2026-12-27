"""The boots as something the trousers can fall over: leather and sole in the cutting pose. O4."""
import numpy as np
import figure as fg, parts
from figure import IX, fk


def shapes(g, pose):
    rest = fk(g, {})
    for name, mat, (x, t), W in parts.boots(g):
        if not name.startswith('boot'): continue
        o = np.zeros_like(x)
        for b, i in IX.items():
            w = W[:, i]
            if (w > 0).any(): R, p = pose[b]; o += w[:, None] * ((x - rest[b][1]) @ R.T + p)
        yield o, t
