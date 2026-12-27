"""Quick pictures on the processor, no queue. O4. Rasteriser: cloth/look.cpp, built into out/O4/bin."""
import ctypes as C, os
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '../..')); OUT = os.path.join(ROOT, 'out/O4')
F, I = np.float32, np.int32
_look = C.CDLL(os.path.join(OUT, 'bin/look.dll'), winmode=0)
ptr = lambda a, t=C.c_float: a.ctypes.data_as(C.POINTER(t))


def normals(x, tri):
    n = np.cross(x[tri[:, 1]] - x[tri[:, 0]], x[tri[:, 2]] - x[tri[:, 0]]); o = np.zeros((len(x), 3))
    for k in range(3):
        for a in range(3): o[:, a] += np.bincount(tri[:, k], n[:, a], len(x))
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-12)


def look_at(eye, target, up=(0, 1, 0)):
    eye, target = np.asarray(eye, float), np.asarray(target, float); f = target - eye; f /= np.linalg.norm(f); r = np.cross(f, up); r /= np.linalg.norm(r); u = np.cross(r, f)
    m = np.eye(4); m[0, :3], m[1, :3], m[2, :3] = r, u, -f; m[:3, 3] = -m[:3, :3] @ eye; return m


def perspective(mm, aspect, near=.05, far=50):
    f = mm / 18.; p = np.zeros((4, 4)); p[0, 0], p[1, 1] = f, f * aspect; p[2, 2], p[2, 3], p[3, 2] = far / (near - far), near * far / (near - far), -1; return p


def ortho(r, near, far):
    p = np.eye(4); p[0, 0] = p[1, 1] = 1 / r; p[2, 2], p[2, 3] = -1 / (far - near), -near / (far - near); return p


def picture(parts, eye, target, mm=50, size=(700, 900), sun=(-.55, .7, -.45), ss=2, radius=1.2):
    """parts: (x, tri, colour, gloss[, normals])"""
    w, h = size[0] * ss, size[1] * ss; xs, ns, cs, gs, ts, n = [], [], [], [], [], 0
    for q in parts:
        x, tri, c, g = q[:4]; x = np.asarray(x, F); tri = np.asarray(tri, I)
        xs.append(x); ns.append(np.asarray(q[4] if len(q) > 4 and q[4] is not None else normals(x, tri), F)); ts.append(tri + n); cs.append(np.broadcast_to(np.asarray(c, F), (len(x), 3))); gs.append(np.broadcast_to(np.asarray(g, F), len(x))); n += len(x)
    x, nn, c, g, t = (np.ascontiguousarray(np.concatenate(v)) for v in (xs, ns, cs, gs, ts))
    view = np.ascontiguousarray(perspective(mm, w / h) @ look_at(eye, target), F); sun = np.asarray(sun, float) / np.linalg.norm(sun)
    sv = np.ascontiguousarray(ortho(radius, .1, 8) @ look_at(np.asarray(target) + sun * 4, target), F); out = np.empty((h, w, 3), F); e, s = np.ascontiguousarray(eye, F), np.ascontiguousarray(sun, F)
    _look.look(w, h, ptr(view), ptr(e), n, ptr(x), ptr(nn), ptr(np.ascontiguousarray(c, F)), ptr(np.ascontiguousarray(g, F)), len(t), ptr(np.ascontiguousarray(t), C.c_int), ptr(s), ptr(sv), 2048, ptr(out), 6)
    out = out.reshape(size[1], ss, size[0], ss, 3).mean((1, 3)); out = out / (1 + out * .35)
    return (np.where(out < .0031308, out * 12.92, 1.055 * np.maximum(out, 1e-9) ** (1 / 2.4) - .055).clip(0, 1) * 255 + .5).astype(np.uint8)


def sheet(parts, path, views=((-2.6, 1.3, -1.6), (-3, 1.2, 0), (-1.8, 1.4, 2.5), (.8, 1.4, 2.9)), target=(0, .92, 0), mm=42, size=(560, 800), **k):
    from PIL import Image
    im = np.concatenate([picture(parts, e, target, mm, size, **k) for e in views], 1); path = os.path.join(OUT, path); os.makedirs(os.path.dirname(path), exist_ok=True); Image.fromarray(im).save(path); return path
