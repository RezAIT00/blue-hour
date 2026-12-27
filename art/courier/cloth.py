"""Binding of the cloth solver (cloth/solver.cpp, built into out/O4/bin). O4."""
import ctypes as C, os
import numpy as np
from scipy.sparse import csr_matrix
from look import OUT, F, I, ptr
import mesh as ms
THREADS = 6
os.environ.setdefault('GOMP_SPINCOUNT', '20000')
_c = C.CDLL(os.path.join(OUT, 'bin/cloth.dll'), winmode=0); _c.sim_new.restype = C.c_void_p; _c.sim_step.restype = C.c_float
NAMES = ('airDensity', 'lee', 'frontCp', 'skinDrag', 'damping', 'bendDamping', 'edgeDamping', 'thickness', 'bodyFriction', 'selfDistance', 'selfFriction', 'maxSpeed', 'capStiff', 'turbulence', 'pressure')


class Params(C.Structure): _fields_ = [('gravity', C.c_float * 3), ('wind', C.c_float * 3)] + [(n, C.c_float) for n in NAMES]


def params(gravity=(0, -9.81, 0), wind=(0, 0, 0), **k):
    p = Params(); p.gravity[:] = gravity; p.wind[:] = wind
    v = dict(airDensity=1.2, lee=-.3, frontCp=.8, skinDrag=.02, damping=1.5, bendDamping=.03, edgeDamping=.05, thickness=.005, bodyFriction=.4, selfDistance=.005, selfFriction=.3, maxSpeed=8., capStiff=.05, turbulence=.0, pressure=0.); v.update(k)
    for n in NAMES: setattr(p, n, v[n])
    return p


class Cloth:
    def __init__(s, x, tri, rest3, density=.42, stretch=2e-6, squash=6e-6, bend=4e-6, extra=None, flat=.5):
        """rest3: the shape whose lengths the cloth wants. extra: more edges (the other diagonals). flat: 0 keeps the angles of rest3, 1 wants to lie flat."""
        s.n = len(x); s.tri = np.ascontiguousarray(tri, I); a = np.linalg.norm(np.cross(rest3[tri[:, 1]] - rest3[tri[:, 0]], rest3[tri[:, 2]] - rest3[tri[:, 0]]), axis=1) / 2
        m = sum(np.bincount(tri[:, k], a * density / 3, s.n) for k in range(3)); w = np.ascontiguousarray(1 / np.maximum(m, 1e-7), F); x = np.ascontiguousarray(x, F)
        r2 = np.ascontiguousarray(rest3[:, :2] * 0 + np.arange(s.n)[:, None], F); panel = np.zeros(s.n, I); outer = np.ones(s.n, np.uint8); mask = np.full(s.n, 0xffffffff, np.uint32)
        s.h = C.c_void_p(_c.sim_new(s.n, ptr(x), ptr(w), len(tri), ptr(s.tri, C.c_int), ptr(outer, C.c_uint8), ptr(mask, C.c_uint32), ptr(r2), ptr(panel, C.c_int), THREADS))
        e, hinge, s.border = ms.topology(tri)
        if extra is not None: e = np.concatenate([e, extra])
        rest = np.ascontiguousarray(np.linalg.norm(rest3[e[:, 0]] - rest3[e[:, 1]], axis=1), F); e = np.ascontiguousarray(e, I); t, q = np.full(len(e), stretch, F), np.full(len(e), squash, F)
        _c.sim_edges(s.h, len(e), ptr(e, C.c_int), ptr(rest), ptr(t), ptr(q)); s.e, s.rest = e, rest
        p = [rest3[hinge[:, k]] for k in range(4)]; n1, n2 = np.cross(p[0] - p[2], p[1] - p[2]), np.cross(p[1] - p[3], p[0] - p[3]); ang = np.arccos(np.clip((ms.norm(n1) * ms.norm(n2)).sum(1), -1, 1))
        sg = np.sign(np.einsum('ij,ij->i', np.cross(ms.norm(n1), ms.norm(n2)), p[1] - p[0])); test = np.ascontiguousarray(np.stack(p, 1)[:1], F); _c.sim_angle.restype = C.c_float
        k = int(np.argmax(ang)); one = np.ascontiguousarray(np.stack([q_[k] for q_ in p]), F); same = np.sign(_c.sim_angle(ptr(one))) * sg[k]
        hinge = np.ascontiguousarray(hinge, I); _c.sim_bends(s.h, len(hinge), ptr(hinge, C.c_int), ptr(np.ascontiguousarray(ang * sg * same * (1 - flat), F)), ptr(np.full(len(hinge), bend, F)))
        ab = np.concatenate([e, e[:, ::-1]]); A = csr_matrix((np.ones(len(ab)), (ab[:, 0], ab[:, 1])), (s.n, s.n)); A = (A + A @ A).tocsr(); A.sort_indices(); s.skip = (A.indptr.astype(I), A.indices.astype(I)); _c.sim_skip(s.h, ptr(s.skip[0], C.c_int), ptr(s.skip[1], C.c_int))

    def body(s, x, tri, cap=None):
        s.bx = np.ascontiguousarray(x, F); tri = np.ascontiguousarray(tri, I); part = np.ones(len(tri), np.uint32); cap = np.ascontiguousarray(np.full(len(x), 9.) if cap is None else cap, F)
        _c.sim_body(s.h, len(x), len(tri), ptr(tri, C.c_int), ptr(part, C.c_uint32), ptr(cap))

    def offset(s, o): _c.sim_offset(s.h, ptr(np.ascontiguousarray(o, F)))

    def pins(s, v, to, compliance=1e-6):
        v = np.ascontiguousarray(v, I); to = np.ascontiguousarray(to, F); c = np.ascontiguousarray(np.broadcast_to(compliance, len(v)), F); _c.sim_pins(s.h, len(v), ptr(v, C.c_int), ptr(to), ptr(to), ptr(c))

    def step(s, p, frames=1, substeps=40, body=None):
        b1 = s.bx if body is None else np.ascontiguousarray(body, F)
        for k in range(frames): r = _c.sim_step(s.h, C.byref(p), ptr(s.bx), ptr(b1), C.c_float(1 / 60), substeps, 4); s.bx = b1
        return r

    @property
    def x(s): o = np.empty((s.n, 3), F); _c.sim_get(s.h, ptr(o), None); return o.astype(float)
    @x.setter
    def x(s, v): _c.sim_set(s.h, ptr(np.ascontiguousarray(v, F)), None)
