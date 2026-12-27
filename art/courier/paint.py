"""Paints her clothes in the flat pattern: seams, stitches, zip, pockets, wax creases, wear. Heights in millimetres, colours as a painter mixes them (sRGB). O4.
python paint.py jacket | trousers [--quick]     -> out/O4/work/maps/<name>_{c,n,orm}.png and <name>_uv.npz"""
import os, sys, time
import cv2, numpy as np
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
import pattern
from garments import load
from look import OUT
MAPS = os.path.join(OUT, 'work/maps')
rgb = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
f32 = np.float32


def ramp(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Noise:
    def __init__(s, seed): s.r = np.random.default_rng(seed)

    def value(s, shape, cx, cy=None, straight=False):
        """Smooth noise, about -1..1, cells of cx by cy pixels."""
        cy = cy or cx; h, w = shape; k = (max(int(np.ceil(h / cy)), 1) + 3, max(int(np.ceil(w / cx)), 1) + 3); m = s.r.normal(0, 1, k).astype(f32); W, H = int(round(k[1] * cx)), int(round(k[0] * cy)); x, y = (int(v * (.5 + s.r.random())) for v in (cx, cy))
        return cv2.resize(m, (W, H), interpolation=cv2.INTER_LINEAR if straight else cv2.INTER_CUBIC)[y:y + h, x:x + w] * .75

    def fbm(s, shape, cx, cy=None, n=4, fall=.5): cy = cy or cx; o, a, t = 0, 1., 0; return sum(s.value(shape, max(cx / 2 ** k, 1.01), max(cy / 2 ** k, 1.01)) * fall ** k for k in range(n)) / float(np.sqrt(sum(fall ** (2 * k) for k in range(n))))

    def line(s, n=4096): v = s.r.normal(0, 1, n).astype(f32); return v


def along(table, s, cell):
    """Noise along a line of length s."""
    x = s / cell; i = np.floor(x).astype(np.int32); t = x - i; t = t * t * (3 - 2 * t); n = len(table); return table[i % n] * (1 - t) + table[(i + 1) % n] * t


def nearest(shape, seg, s0):
    """Distance in pixels to the nearest of the segments (x0, y0, x1, y1), length along the line there, and which one it is."""
    mask, idx = np.full(shape, 255, np.uint8), np.zeros(shape, np.int32); q = np.round(seg * 16).astype(int)
    for i, (a, b, c, d) in enumerate(q.tolist()): cv2.line(mask, (a, b), (c, d), 0, 1, cv2.LINE_8, 4); cv2.line(idx, (a, b), (c, d), i, 1, cv2.LINE_8, 4)
    _, lab = cv2.distanceTransformWithLabels(mask, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); z = mask == 0; lut = np.zeros(lab.max() + 1, np.int32); lut[lab[z]] = idx[z]; k = lut[lab]
    a, d = seg[:, :2].astype(f32), (seg[:, 2:] - seg[:, :2]).astype(f32); l2 = np.maximum((d ** 2).sum(1), 1e-9); yy, xx = np.indices(shape, dtype=f32); px, py = xx - a[k, 0], yy - a[k, 1]; dx, dy = d[k, 0], d[k, 1]; t = np.clip((px * dx + py * dy) / l2[k], 0, 1)
    return np.hypot(px - t * dx, py - t * dy), (s0[k] + t * np.sqrt(l2)[k].astype(f32)).astype(f32), k


class Sheet:
    def __init__(s, w, h, ppm, seed):
        s.w, s.h, s.ppm, s.mm = w, h, ppm, 1000. / ppm; s.shape = (h, w); s.H = np.zeros(s.shape, f32); s.C = np.zeros(s.shape + (3,), f32); s.R = np.full(s.shape, .7, f32); s.M = np.zeros(s.shape, f32); s.A = np.ones(s.shape, f32); s.n = Noise(seed); s.all = (slice(None), slice(None))

    def tint(s, colour, k, at=None): at = at or s.all; k = np.clip(k, 0, 1)[..., None]; s.C[at] += (np.asarray(colour, f32) - s.C[at]) * k

    def stitch(s, d, l, off, thread, at=None, period=3.6, wide=.42, k=1.):
        """One row, `off` mm from the line. d, l in mm."""
        at = at or s.all; x = (l / period) % 1; run = ramp(x, .06, .20) * (1 - ramp(x, .72, .88)); across = np.exp(-((d - off - .18 * (x - .5)) / wide) ** 2); hole = np.exp(-(((x + .5) % 1 - .43) / .10) ** 2) * np.exp(-((d - off) / .45) ** 2); on = run * across * k
        s.H[at] += .42 * on - .30 * hole * k - .22 * np.exp(-((d - off) / 1.3) ** 2) * k; s.tint(thread, on * 1.15, at); s.tint(s.C[at] * .35, hole * .8 * k, at); s.R[at] += (.62 - s.R[at]) * np.clip(on, 0, 1) * .7; s.A[at] *= 1 - .18 * np.exp(-((d - off) / 1.2) ** 2) * k * (1 - run * across)

    def panel(s, centre, poly, high, tone=None, rows=(2., 7.5), thread=None, wear=.6, worn=None, shade=5., closed_top=True):
        """Something sewn on. poly: outline in mm, y up, about `centre` (pixels)."""
        p = np.asarray(poly, float); p = np.stack([centre[0] + p[:, 0] / s.mm, centre[1] - p[:, 1] / s.mm], 1); m = int(24 / s.mm); x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - m, 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + m, [s.w, s.h]); at = (slice(y0, y1), slice(x0, x1)); shape = (y1 - y0, x1 - x0); q = p - [x0, y0]; e = np.concatenate([q, np.roll(q, -1, 0)], 1); L = np.linalg.norm(e[:, 2:] - e[:, :2], axis=1); d, l, _ = nearest(shape, e, np.r_[0, np.cumsum(L)[:-1]].astype(f32)); ins = np.zeros(shape, np.uint8); cv2.fillPoly(ins, [np.round(q * 16).astype(np.int32)], 1, cv2.LINE_8, 4); ins = ins > 0; d, l = d * s.mm, l * s.mm; sd = np.where(ins, d, -d)
        on = ramp(sd, -.25, .55); n = along(s.n.line(), l, 11.)
        if tone is not None: base = s.C[at].mean(-1, keepdims=True) / max(float(s.C[at].mean()), 1e-3); s.C[at] += (np.asarray(tone, f32) * np.clip(base, .6, 1.5) - s.C[at]) * on[..., None]
        s.H[at] += high * on * (1 - .10 * np.exp(-np.maximum(sd, 0) / 2.)); s.H[at] += .30 * n * np.exp(-np.abs(sd - 3) / 7.) * on; out = np.where(sd < 0, np.exp(sd / shade), 0); s.A[at] *= 1 - .55 * out; s.C[at] *= (1 - .30 * out)[..., None]
        if thread is not None:
            for r in rows: s.stitch(np.where(ins, d, 99), l, r, thread, at)
        if worn is not None: k = np.exp(-((sd - .7) / 1.0) ** 2) * wear * np.clip(.55 + .6 * along(s.n.line(), l, 16.), 0, 1); s.tint(worn, k, at); s.R[at] += .10 * k
        return at, sd, l

    def snap(s, centre, r=6.2, metal=(.44, .37, .27)):
        m = int(12 / s.mm); cx, cy = int(centre[0]), int(centre[1]); at = (slice(max(cy - m, 0), cy + m), slice(max(cx - m, 0), cx + m)); yy, xx = np.indices(s.H[at].shape, dtype=f32); d = np.hypot(xx - (cx - at[1].start), yy - (cy - at[0].start)) * s.mm; on = ramp(-d, -r - .2, -r + .3); s.H[at] += on * (1.0 + .5 * np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1))) - .45 * np.exp(-((d - r * .72) / .5) ** 2); s.tint(metal, on, at); s.M[at] = np.maximum(s.M[at], on); s.R[at] += (.42 - s.R[at]) * on; s.A[at] *= 1 - .5 * np.exp(-((d - r - .8) / 1.2) ** 2)

    def save(s, name, size=1, lean=1.):
        os.makedirs(MAPS, exist_ok=True); H = cv2.GaussianBlur(s.H, (0, 0), .55); gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * s.mm) * lean; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * s.mm) * lean; n = np.stack([-gx, gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
        # Hollows are darker than what stands up.
        cav = np.clip((cv2.GaussianBlur(H, (0, 0), 2.2 / s.mm) - H) * .30, -.10, .40); a = np.clip(s.A * (1 - np.maximum(cav, 0)), .12, 1); c = np.clip(s.C * (1 - .55 * cav)[..., None], .012, .95); orm = np.stack([a, np.clip(s.R, .2, 1), np.clip(s.M, 0, 1)], -1)
        for k, v in (('c', c), ('n', n * .5 + .5), ('orm', orm)): cv2.imwrite(os.path.join(MAPS, f'{name}_{k}.png'), np.round(v[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 2])


def rounded(w, h, r, point=0., n=5, top=0.):
    """Pocket outline in mm: square above, round below, `point` lower in the middle."""
    o = [(-w / 2 + top, h / 2), ]
    for cx, a0 in ((-1, 180), (1, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n)): o.append((cx * (w / 2 - r) + r * np.cos(a), -h / 2 + r + r * np.sin(a)))
        if cx < 0 and point: o.append((0, -h / 2 - point))
    o.append((w / 2 - top, h / 2)); return np.array(o)[::-1]


def oval(w, h, p=2.6, n=72): a = np.arange(n) / n * 2 * np.pi; c, s = np.cos(a), np.sin(a); return np.stack([np.sign(c) * np.abs(c) ** (2 / p) * w / 2, np.sign(s) * np.abs(s) ** (2 / p) * h / 2], 1)


class Garment:
    """The draped garment, its pieces laid out on a sheet, and what every pixel needs to know about them."""
    def __init__(s, name, width, height, ppm, extra, seed):
        j = s.j = load(name); s.t, s.piece, s.uv = j['t'], j['piece'], j['uv']; s.count = len(j['size']); s.cut, s.v0 = j['cut'], j['v0']; gap = .012; sizes = [tuple(v) for v in j['size']] + [e[:2] for e in extra]; at, used = pattern.pack(sizes, width / ppm, gap)
        while used > height / ppm: ppm *= .995; at, used = pattern.pack(sizes, width / ppm, gap)        # as large as it fits
        print(f'{ppm:.0f} px/m,', end=' '); print(f'{name}: {used:.3f} of {height / ppm:.3f} m high', flush=True)
        s.at = np.array(at); s.sh = Sheet(width, height, ppm, seed); s.px = np.empty_like(s.uv); a = s.at[s.piece][:, None] + s.uv; s.px[..., 0] = a[..., 0] * ppm; s.px[..., 1] = height - a[..., 1] * ppm; s.tex = s.px / [width, height]; s.box = [(at[s.count + i][0] * ppm, height - (at[s.count + i][1] + e[1]) * ppm, (at[s.count + i][0] + e[0]) * ppm, height - at[s.count + i][1] * ppm) for i, e in enumerate(extra)]
        s.middle = np.array([s.cut[s.t[s.piece == i]].mean((0, 1)) for i in range(s.count)])

    def borders(s, rule, names):
        """rule(name of the piece, name of its neighbour or None) -> class of the seam there."""
        t = s.t; F = np.tile(np.arange(len(t)), 3); K = np.repeat(np.arange(3), len(t)); a, b = t[F, K], t[F, (K + 1) % 3]; key = np.minimum(a, b) * (t.max() + 1) + np.maximum(a, b); o = np.argsort(key, kind='stable'); k2 = key[o]; same = np.flatnonzero(k2[1:] == k2[:-1]); other = np.full(len(F), -1); other[o[same]] = s.piece[F[o[same + 1]]]; other[o[same + 1]] = s.piece[F[o[same]]]; edge = np.flatnonzero(other != s.piece[F]); seg, s0, cls, own = [], [], [], []; start = 0.
        for i in range(s.count):
            e = edge[s.piece[F[edge]] == i]; nxt = {}
            for x in e: nxt.setdefault(a[x], []).append(x)
            while any(nxt.values()):
                x = next(v[0] for v in nxt.values() if v)
                while True:
                    l = nxt.get(a[x]);
                    if not l or x not in l: break
                    l.remove(x); p, q = s.px[F[x], K[x]], s.px[F[x], (K[x] + 1) % 3]; seg.append((*p, *q)); own.append(i); s0.append(start); cls.append(rule(names[i], None if other[x] < 0 else names[other[x]], s.cut[a[x]])); start += np.linalg.norm(q - p); m = nxt.get(b[x])
                    if not m: break
                    x = m[0]
        d, l, k = nearest(s.sh.shape, np.array(seg), np.array(s0, f32)); mm = s.sh.mm; s.d, s.l, s.cls = d * mm, l * mm, np.array(cls)[k]; ins = np.zeros(s.sh.shape, np.uint8)
        for i in range(0, len(t)): cv2.fillConvexPoly(ins, np.round(s.px[i] * 16).astype(np.int32), int(s.piece[i]) + 1, cv2.LINE_8, 4)
        s.inside = ins; seg, s0, cls, own = np.array(seg), np.array(s0, f32), np.array(cls), np.array(own); s.dh, s.lh, s.ch = np.full(s.sh.shape, 999., f32), np.zeros(s.sh.shape, f32), np.zeros(s.sh.shape, np.int8)
        # Hems and cuffs run on to the seam beside them: a distance of their own, piece by piece.
        for i in range(s.count):
            e = (own == i) & ((cls == 3) | (cls == 4))
            if not e.any(): continue
            p = s.px[s.piece == i].reshape(-1, 2); m = 10; x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - m, 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + m, [s.sh.w, s.sh.h]); at = (slice(y0, y1), slice(x0, x1)); d, l, k = nearest((y1 - y0, x1 - x0), seg[e] - [x0, y0, x0, y0], s0[e]); mine = ins[at] == i + 1; edge = cv2.dilate(mine.astype(np.uint8), np.ones((13, 13))) > 0; mine = mine | (edge & (ins[at] == 0)); s.dh[at][mine] = d[mine] * mm; s.lh[at][mine] = l[mine] * mm; s.ch[at][mine] = cls[e][k][mine]
        return s

    def field(s, v, step=8):
        """Something known at the points of the garment, for every pixel."""
        h, w = s.sh.shape; p = s.px.reshape(-1, 2); val = np.asarray(v, float)[s.t.ravel()] if len(v) == len(s.cut) else np.asarray(v, float).reshape((-1,) + np.shape(v)[2:]); _, i = np.unique(np.round(p / 2), axis=0, return_index=True); g = np.stack(np.meshgrid(np.arange(step / 2, w, step), np.arange(step / 2, h, step)), -1); f = LinearNDInterpolator(p[i], val[i])(g); bad = np.isnan(f) if f.ndim == 2 else np.isnan(f[..., 0])
        if bad.any(): f[bad] = NearestNDInterpolator(p[i], val[i])(g[bad])
        return cv2.resize(f.astype(f32), (w, h), interpolation=cv2.INTER_LINEAR)

    def spot(s, piece, point, of='v0'):
        """Pixel of a place on her, looked for in one piece."""
        q = np.flatnonzero(s.piece == piece); v = getattr(s, of)[s.t[q]]; k = np.argmin(((v - point) ** 2).sum(-1)); return s.px[q].reshape(-1, 2)[k]

    def middle_of(s, piece, point, of='v0'):
        """The same height, but half way between the seams on both sides."""
        p = s.spot(piece, point, of); r = s.px[s.piece == piece].reshape(-1, 2); r = r[np.abs(r[:, 1] - p[1]) < 14 / s.sh.mm]; return np.array([(r[:, 0].min() + r[:, 0].max()) / 2, p[1]])


def concave(x, t, times=(4, 14, 40)):
    """0 on a ridge, 1 deep in a fold."""
    import mesh as ms; from look import normals
    A = ms.adjacency(t, len(x)); n = np.asarray(A.sum(1)).ravel()[:, None]; N = normals(x, t); y, o, k = x.copy(), np.zeros(len(x)), 0
    for m in times:
        while k < m: y += (A @ y / n - y) * .6; k += 1
        o += np.clip(((y - x) * N).sum(1) / (.0011 * np.sqrt(m)), -1, 2)
    return np.clip(o / len(times), 0, 1)


def seams(g, thread, worn, tape=None, pucker=1., rope_=1.):
    """Classes: 0 lies under, 1 lies over (felled, two rows), 2 zip, 3 hem, 4 cuff, 5 under the collar."""
    s, d, l, c = g.sh, g.d, g.l, g.cls; n = s.n; over, under, zipped = (c == k for k in (1, 0, 2)); dh, lh = g.dh, g.lh; hem, cuff = g.ch == 3, g.ch == 4; a, b = along(n.line(), l, 9.), along(n.line(), l, 26.)
    s.H += np.where(over, .85 * ramp(d, -.1, .8) * (1 - ramp(d, 9.0, 10.4)), 0); s.H -= np.where(under, .55 * np.exp(-d / .9), 0); s.A *= 1 - np.where(under, .50 * np.exp(-d / 1.5), 0) - np.where(over, .20 * np.exp(-((d - 10.6) / 1.2) ** 2), 0); s.C *= (1 - np.where(under, .35 * np.exp(-d / 1.8), 0))[..., None]
    # The thread is shorter than the cloth: it puckers across the seam.
    pull = np.where(over | under, np.exp(-d / 15.), 0); s.H += pull * (.42 * a + .30 * b) * pucker; s.H += np.where(hem | cuff, np.exp(-np.abs(dh - 14) / 14.), 0) * (.42 * along(n.line(), lh, 9.) + .30 * along(n.line(), lh, 26.)) * pucker; s.tint(worn, np.where(over | under, pull * np.clip(a - .5, 0, 1) * .35, 0))
    for r in (1.9, 7.9): s.stitch(np.where(over, d, 99), l, r, thread)
    k = np.where(over, np.exp(-((d - .5) / .9) ** 2), 0) * np.clip(.35 + .45 * b, 0, 1); s.tint(worn, k * .7); rope = np.where(over | under, np.exp(-((d - 6) / 7.) ** 2), 0); lay = np.clip(.75 * b + .45 * np.sin((l + .5 * d) * 2 * np.pi / 17. + 5. * b) * np.clip(.5 + .6 * a, 0, 1), -1, 1); s.C *= (1 - rope * (.13 + .15 * np.clip(-lay, 0, 1)) * rope_)[..., None]; s.tint(worn, rope * np.clip(lay, 0, 1) * .20 * rope_); s.H += rope * lay * .22 * rope_
    if tape is not None:
        on = zipped * (1 - ramp(d, 9.6, 10.2)); s.tint(tape, on); s.H += np.where(zipped, 1.0 * ramp(d, 9.7, 10.8) * (1 - ramp(d, 14, 34)), 0) + on * .10 * np.sin(l * 2 * np.pi / 1.4); s.A *= 1 - .45 * zipped * np.exp(-np.abs(d - 9.4) / 1.4) * (d < 10); x = (l / 2.9) % 1; tooth = zipped * ramp(x, .10, .24) * (1 - ramp(x, .60, .74)) * (1 - ramp(d, 2.6, 3.1)); gapk = zipped * (1 - ramp(d, 2.9, 3.4)); s.H += tooth * 1.0; s.tint((.05, .045, .04), gapk * (1 - tooth)); s.tint((.50, .43, .32), tooth); s.M += tooth; s.R += (.40 - s.R) * tooth; s.stitch(np.where(zipped, d, 99), l, 12.4, thread); s.tint(worn, zipped * np.exp(-((d - 10.6) / .9) ** 2) * np.clip(.5 + .5 * b, 0, 1) * .8)
    b = along(n.line(), lh, 26.)
    for m, w in ((hem, 21.), (cuff, 38.)): s.H += np.where(m, .7 * (1 - ramp(dh, w, w + 1.6)), 0); s.A *= 1 - np.where(m, .22 * np.exp(-((dh - w - 2) / 1.6) ** 2), 0); s.stitch(np.where(m, dh, 99), lh, w - 2., thread); s.tint(worn, np.where(m, np.exp(-dh / 1.8), 0) * np.clip(.65 + .5 * b, 0, 1))


def wax(g, base, worn, crease, cx=26., fine=1., rough=.74, pale=1., slub=1.):
    """Waxed cotton: one dark satin tone. Where it bends it breaks into short straight creases, sharp on top, and there the wax has gone and the thread shows paler."""
    s = g.sh; n, mm, shape = s.n, s.mm, s.shape; big, mid, small = n.fbm(shape, 190 / mm, n=3), n.fbm(shape, 45 / mm, 34 / mm, n=4), n.fbm(shape, 6 / mm, n=3); s.C[:] = base; s.C *= (1 + .022 * big + .022 * mid + .06 * small)[..., None]
    # No clouds: what is free of folds and seams is one tone, with the slubs of the thread in it. Large soft patches read as bruises under a blue sky.
    n.fbm(shape, 80 / mm, 60 / mm, n=5, fall=.62); own = Noise(91); s.C *= (1 + .055 * slub * (own.value(shape, 26 / mm, 1.7 / mm) + own.value(shape, 1.7 / mm, 34 / mm)))[..., None]
    yy, xx = np.indices(shape, dtype=f32); wx, wy = n.fbm(shape, 24 / mm, n=3) * 5 / mm, n.fbm(shape, 24 / mm, n=3) * 5 / mm; ridge = np.zeros(shape, f32); H = np.zeros(shape, f32); c = np.clip(crease, 0, 1)
    for size, ax, w, k in ((cx * 1.5, 2.6, .055, 1.), (cx * .8, 2.0, .07, .85), (cx * .42, 1.5, .10, .6)):
        f = n.value(shape, size * ax / mm, size / mm, True); f = cv2.remap(f, xx + wx, yy + wy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT); here = ramp(n.value(shape, size * 1.9 / mm, size * 1.3 / mm) + 1.5 * c, .55, 1.35); ridge = np.maximum(ridge, np.exp(-(f / w) ** 2) * here * k); H -= np.minimum(np.abs(f), .9) * size * .060 * k * here
    s.H += H * fine; s.tint(worn, ridge * (.13 + .38 * c) * pale); s.tint(worn, pale * np.clip(c - .25, 0, 1) * np.clip(.35 + .35 * mid + .3 * small, 0, 1) * .16); s.R[:] = rough + .012 * mid + .035 * small + .06 * ridge; s.H += .03 * small
    return ridge


def creases(g, much, worn, count, seed, tall=1.):
    """What waxed cotton does and leather does not: straight folds in families, one flank steep, the other long, a crest that has gone dry. much: how likely, by pixel."""
    s = g.sh; mm, (h, w) = s.mm, s.shape; r = np.random.default_rng(seed); ang = s.n.value((h // 8, w // 8), 150 / mm / 8, 190 / mm / 8) * .9; H = np.zeros(s.shape, f32); dry = np.zeros(s.shape, f32); done = 0
    while done < count:
        x, y = r.random(2) * [w, h]
        if r.random() > much[int(y), int(x)]: continue
        done += 1; L = np.clip(r.lognormal(4.0, .42), 26, 150) / mm; a = ang[int(y) // 8 % ang.shape[0], int(x) // 8 % ang.shape[1]] + r.normal(0, .38) + (np.pi / 2 if r.random() < .16 else 0); wa, wb = L * r.uniform(.05, .10), L * r.uniform(.20, .42); wa, wb = (wa, wb) if r.random() < .5 else (wb, wa); A = tall * L * mm * r.uniform(.020, .045); R = int(L * .5 + 2.5 * max(wa, wb)) + 2
        x0, x1, y0, y1 = max(int(x) - R, 0), min(int(x) + R, w), max(int(y) - R, 0), min(int(y) + R, h); yy, xx = np.mgrid[y0:y1, x0:x1].astype(f32); u, v = xx - x, yy - y; t = (u * np.cos(a) + v * np.sin(a)) / (L * .5); d = -u * np.sin(a) + v * np.cos(a) + r.normal(0, .035) * L * t * t
        o = 2.6 / mm; e = np.sqrt(d * d + o * o) - o; end = np.clip(1 - t * t, 0, 1) ** 1.6; H[y0:y1, x0:x1] += A * end * np.where(d < 0, np.exp(-e / wa), np.exp(-e / wb)); k = r.uniform(.3, 1.); dry[y0:y1, x0:x1] = np.maximum(dry[y0:y1, x0:x1], k * end * np.exp(-np.abs(d) * mm / 8.))
    n = s.n.fbm(s.shape, 9 / mm, n=3); s.H += H; s.tint(worn, dry * np.clip(.13 + .16 * n, 0, .4)); s.R += .03 * dry


def gloss(g, ridge, pull, dull, bright, seed=17, deep=.16, crest=None, much=0.):
    """Shine belongs to what stands up and rubs: crests of folds, both sides of a seam, cloth under tension. Narrow and long, the hollows stay dull. ridge, pull: folds of the shape and tension, by pixel."""
    s = g.sh; mm, n = s.mm, Noise(seed); top, low = np.zeros(s.shape, f32), np.zeros(s.shape, f32); q = 4; small = cv2.resize(s.H, (s.w // q, s.h // q), interpolation=cv2.INTER_AREA)
    for wide, tall, much in ((3.5, .24, .8), (8., .55, .75), (18., 1.2, .55)):
        if wide / mm < 8: d = s.H - cv2.GaussianBlur(s.H, (0, 0), wide / mm)
        else: d = cv2.resize(small - cv2.GaussianBlur(small, (0, 0), wide / mm / q), (s.w, s.h), interpolation=cv2.INTER_LINEAR)
        top += much * ramp(d / tall, .02, 1.7); low = np.maximum(low, ramp(-d / tall, .1, 1.6))
    rub = np.clip(.72 + .30 * n.fbm(s.shape, 7 / mm, n=3), .2, 1.1); k = np.clip((np.minimum(top, 1) + ridge * .55 + pull * .22) * rub, 0, 1) * (1 - .8 * low); soft = 1 - np.clip(s.M, 0, 1)
    s.R += (bright - s.R) * k * soft; s.R += (dull - s.R) * low * .8 * soft; s.C *= (1 - deep * low * soft)[..., None]
    if crest is not None: s.tint(crest, np.clip(top, 0, 1) * much * rub * soft)
    return k


def tension(g):
    """How much longer the cloth hangs than it was cut, across or along: 0 slack, 1 pulled tight."""
    j = g.j; t, x, uv = g.t, j['x'], g.uv; l = lambda p, a, b: np.linalg.norm(p[:, a] - p[:, b], axis=1); r = np.max([l(x[t], a, b) / np.maximum(l(uv, a, b), 1e-6) for a, b in ((0, 1), (1, 2), (2, 0))], 0); v = np.zeros(len(x)); c = np.zeros(len(x))
    for k in range(3): v += np.bincount(t[:, k], r, len(x)); c += np.bincount(t[:, k], minlength=len(x))
    import tailor; v = tailor.soft(v / np.maximum(c, 1), t, 6); lo, hi = np.percentile(v, [70, 98]); return np.clip((v - lo) / (hi - lo), 0, 1)


def soaked(g, bias, seed, dark=.40, rough=.50, cell=120., tall=1.4):
    """Rain that has gone into the cloth where it lands: dark, with an edge, runs below it. bias: 1 is the edge, above it is wet; the noise only moves the edge about."""
    s = g.sh; mm, n = s.mm, Noise(seed); unit = lambda v: (v - v.mean()) / v.std(); v = unit(n.fbm(s.shape, cell / mm, cell * tall / mm, n=4, fall=.42)); run = unit(n.fbm(s.shape, 16 / mm, 190 / mm, n=2)); e = bias + .20 * v + .085 * run; k = ramp(e, .98, 1.05); half = ramp(e, .55, 1.0) * (1 - k); s.C *= (1 - dark * k - .13 * half)[..., None]; soft = 1 - np.clip(s.M, 0, 1); s.R += (rough + .04 * run - s.R) * np.clip(k * .8 + .2 * half, 0, 1) * soft; return k


def drops(g, k, colour, sizes=((9, .4), (22, .22))):
    """Splashes and specks. k: how many, by pixel."""
    s = g.sh
    for cell, r in sizes: v = s.n.value(s.shape, cell / 3 / s.mm); s.tint(colour, ramp(v * .5 + k * .9, .95, 1.12) * .7)


def soft_unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# Canvas, trims, worn, thread. The second one is dyed, not cut anew: same folds, same wear, only its colours are packed.
DYE = {'jacket': (0xa2382a, 0x3a2a22, 0xb25a47, 0xb08a68), 'ochre': (0xa9772f, 0x33261f, 0xbd9150, 0x5c4326)}
YOKE = 0xaca08c      # undyed canvas over the shoulders, where the sky falls: the line of light she is found by


def ochre(q): jacket(q, 'ochre')


def jacket(q, dye='jacket'):
    red, brown, worn, thread = map(rgb, DYE[dye]); ppm = 2000 // q; g = Garment('jacket', 4096 // q, 2048 // q, ppm, [(.52, .090), (.20, .06)], 5); m = g.middle; names = []
    for i in range(g.count): x, y, z = m[i]; side = 'L' if x < 0 else 'R'; arm = abs(x) > .2; names.append(('sleeveOut' if abs(x) > .28 else 'sleeveIn') + side if arm else ('yokeBack' if abs(x) < .04 and y > 1.4 else 'back') if abs(x) < .04 else ('yoke' if y > 1.4 else 'front') + side)
    ix = {n: i for i, n in enumerate(names)}; rank = lambda n: 0 if n.startswith('sleeveIn') else 1 if n.startswith('sleeveOut') else 2 if n.startswith('front') else 3 if n == 'back' else 4 if n in ('yokeL', 'yokeR') else 5
    def rule(a, b, x):
        if b is None: return 4 if a.startswith('sleeve') else 5 if x[1] > 1.3 else 3
        if {a[:-1], b[:-1]} <= {'front', 'yoke'} and a[-1] != b[-1]: return 2
        return 1 if rank(a) > rank(b) else 0
    g.borders(rule, names); j, s = g.j, g.sh; x, st, be, W = j['x'], j['straight'], j['bent'], j['W']; own = g.v0; moves = np.linalg.norm(be - st, axis=1); y = own[:, 1]; armw = np.clip((np.abs(own[:, 0]) - .19) / .06, 0, 1); fold = concave(x, g.t)
    crease = np.clip(moves / .030, 0, 1) * .85 + .45 * np.exp(-((y - 1.075) / .045) ** 2) * (1 - armw) + .35 * np.exp(-(((np.abs(own[:, 0]) - .19) / .035) ** 2 + ((y - 1.33) / .06) ** 2)) + .16; c = g.field(crease); f = g.field(fold); pos = g.field(own)
    wax(g, red, worn, c, pale=.6, slub=.55); creases(g, np.clip(.25 + c, 0, 1), worn, 760, 8, 1.25); s.A *= 1 - .55 * f; s.C *= (1 - .25 * f)[..., None]; s.tint(worn, np.clip(g.field(np.clip(-concave_signed(x, g.t), 0, 1)) - .35, 0, 1) * .38 * np.clip(.7 + .3 * s.n.fbm(s.shape, 14 / s.mm, n=3), 0, 1))
    tone = np.zeros(s.shape, f32)
    for n in ('yokeL', 'yokeR', 'yokeBack'): tone = np.maximum(tone, g.inside == ix[n] + 1)
    tone = np.maximum(tone, (g.ch == 4) * (1 - ramp(g.dh, 41.5, 42.5))); tone = cv2.dilate(tone, np.ones((9, 9))) * ((g.inside == 0) | (tone > 0)); lum = np.clip(s.C.mean(-1, keepdims=True) / red.mean(), .5, 1.6); pale = np.maximum.reduce([g.inside == ix[n] + 1 for n in ('yokeL', 'yokeR', 'yokeBack')]); pale = (cv2.dilate(pale.astype(f32), np.ones((9, 9))) > 0)[..., None]; s.C += (np.where(pale, rgb(YOKE) * (.55 + .45 * lum), brown * lum) - s.C) * tone[..., None]
    seams(g, thread, worn, rgb(0x1d1a19), 1.9); at = lambda n, px, py, pz: g.spot(ix[n], (px, py, pz))
    # Elbow patches of the same canvas, a shade deeper (dark ones looked like fur from behind), chest pocket on her left, two bellows pockets below the belt
    for k in 'LR':
        sx = -1 if k == 'L' else 1; e = j['cut'][np.argmin(np.abs(W[:, 0]) * 0 + np.linalg.norm(j['cut'] - elbow(j, k), axis=1))]; p = g.middle_of(ix['sleeveOut' + k], e, 'cut'); s.panel(p, oval(92, 176), .75, red * .74, (2.2, 7.6), thread, .9, worn)
        p = at('front' + k, sx * .118, .986, -.11); s.panel(p, rounded(126, 112, 14), 1.0, None, (2., 7.6), thread, .7, worn); s.panel((p[0], p[1] - 42 / s.mm), rounded(134, 44, 9, 9), 1.5, None, (2.4, 8.), thread, 1., worn, 7.); s.snap((p[0], p[1] - 28 / s.mm))
    p = at('frontL', -.118, 1.255, -.14); s.panel(p, rounded(108, 122, 12), 1.0, None, (2., 7.6), thread, .7, worn); s.panel((p[0], p[1] - 48 / s.mm), rounded(116, 44, 8, 9), 1.5, None, (2.4, 8.), thread, 1., worn, 7.); s.snap((p[0], p[1] - 33 / s.mm))
    # Soot under the machine, grease where she reaches, splashes from the road
    back = (g.inside == ix['back'] + 1); soot = back * np.exp(-((pos[..., 1] - .97) / .13) ** 2) * (.40 + .16 * Noise(23).fbm(s.shape, 9 / s.mm, 40 / s.mm, n=4)); s.C *= (1 - .42 * np.clip(soot, 0, .9))[..., None]; s.tint((.10, .085, .07), np.clip(soot, 0, 1) * .25)
    s.C *= (1 - .28 * np.exp(-g.dh / 30.) * (g.ch == 4) * np.clip(.6 + s.n.fbm(s.shape, 22 / s.mm), 0, 1.4))[..., None]; drops(g, np.clip((1.02 - pos[..., 1]) / .16, 0, 1) * .38, (.30, .25, .22))
    gloss(g, ramp(g.field(np.clip(-concave_signed(x, g.t), 0, 1)), .30, .95), g.field(tension(g)), .84, .52, 17, .26, worn, .10); s.R += .10 * np.clip(soot, 0, 1)
    from look import normals
    up = g.field(np.clip(normals(j['cut'], g.t)[:, 1], 0, 1)); out_ = np.clip((np.abs(pos[..., 0]) - .19) / .06, 0, 1); soaked(g, np.maximum.reduce([1.08 * ramp(up, .20, .75) * ramp(pos[..., 1], 1.24, 1.36) * (1 - out_), 1.25 * np.exp(-g.dh / 60.) * (g.ch == 3), 1.15 * np.exp(-g.dh / 45.) * (g.ch == 4)]), 61, .17, .54)
    # Whatever is worn there is worn in its own colour: red spots on brown cuffs looked like dirt (O1, 27 Dec 04:55).
    s.C += (np.where(pale, rgb(YOKE), brown) / np.where(pale, rgb(YOKE), brown).mean(-1, keepdims=True) * s.C.mean(-1, keepdims=True) - s.C) * (tone[..., None] * (1 - np.clip(s.M, 0, 1))[..., None] * .9)
    collar(g, 0, rgb(0x33241d), thread); x0, y0, x1, y1 = (int(v) for v in g.box[1]); s.C[y0 - 6:y1 + 6, x0 - 6:x1 + 6] = brown; shut(g, red * .12); s.save(dye); dye == 'jacket' and out(g, 'jacket')


def twill(g, worn):
    """Heavy work twill: diagonal ribs of 2.6 mm one still sees at 1 m, no two threads alike."""
    s = g.sh; mm, n = s.mm, Noise(71); yy, xx = np.indices(s.shape, dtype=f32); wob = n.fbm(s.shape, 30 / mm, n=3) * .5 / mm; u = ((xx + yy + wob) * mm / 1.414 / 2.6) % 1; rib = .5 - .5 * np.cos(2 * np.pi * u); thick = np.clip(.75 + .35 * n.value(s.shape, 1.5 / mm, 22 / mm) + .25 * n.value(s.shape, 30 / mm, 1.5 / mm), .1, 1.4); g.twill = np.clip(rib * thick, 0, 1)
    s.H += .16 * g.twill; s.C *= (.86 + .26 * g.twill)[..., None]; s.tint(worn, ramp(n.value(s.shape, 1.6 / mm, 40 / mm), .9, 1.5) * .12)


def concave_signed(x, t, m=8):
    import mesh as ms; from look import normals
    A = ms.adjacency(t, len(x)); n = np.asarray(A.sum(1)).ravel()[:, None]; y = x.copy()
    for _ in range(m): y += (A @ y / n - y) * .6
    return ((y - x) * normals(x, t)).sum(1) / .0022


def elbow(j, side):
    """Back of the elbow in the cutting pose."""
    from figure import build, fk, model_turns, norm
    p = fk(build(), model_turns()); a, b, c = (p[k + side][1] for k in ('uarm', 'farm', 'hand')); return b + norm(norm(b - a) - norm(c - b)) * .06 + np.array([.02 * (-1 if side == 'L' else 1), 0, 0])


def collar(g, i, tone, thread):
    """Corduroy: ribs of 3.2 mm. Goes round the section, so both sides are on it."""
    s = g.sh; x0, y0, x1, y1 = (int(v) for v in g.box[i]); at = (slice(max(y0 - 8, 0), y1 + 8), slice(max(x0 - 8, 0), x1 + 8)); yy, xx = np.indices(s.H[at].shape, dtype=f32); u = (xx * s.mm) / 3.2; rib = np.abs(np.sin(u * np.pi)) ** .6; n = s.n.fbm(s.H[at].shape, 20 / s.mm, n=4); s.H[at] = 1.1 * rib + .1 * n; s.C[at] = tone * (.55 + .75 * rib + .22 * n)[..., None]; s.R[at] = .85; s.A[at] = .5 + .5 * rib; s.M[at] = 0


def trousers(q):
    base, dark, worn, thread = rgb(0x403f3d), rgb(0x2c2b2a), rgb(0x4e4c48), rgb(0x8d7f65); ppm = 1330 // q; g = Garment('trousers', 2048 // q, 2048 // q, ppm, [(.44, .20)], 6); m = g.middle; names = [('front' if z < np.median(m[:, 2]) else 'back') + ('L' if x < 0 else 'R') for x, _, z in m]; print(names, flush=True); ix = {n: i for i, n in enumerate(names)}
    def rule(a, b, x):
        if b is None: return 3
        # Round the crotch the pieces curl over themselves on the sheet: a seam drawn there came out as a black scar on the inside of the thigh. Nothing is drawn (6).
        if a[:-1] == b[:-1]: return 6 if x[1] < (.93 if a.startswith('front') else .855) else 1 if a[-1] == 'L' else 0
        if x[1] > .795 and abs(x[0]) < .045: return 6
        return 1 if a.startswith('back') else 0
    g.borders(rule, names); j, s = g.j, g.sh; x, st, be = j['x'], j['straight'], j['bent']; own = g.v0; moves = np.linalg.norm(be - st, axis=1); y = own[:, 1]; fold = concave(x, g.t); crease = np.clip(moves / .05, 0, 1) * .55 + .35 * np.exp(-((y - .80) / .06) ** 2) + .30 * np.exp(-((y - .20) / .09) ** 2) + .20 * np.exp(-((y - .485) / .055) ** 2) + .10; c, f, pos = g.field(crease), g.field(fold), g.field(own)
    # One even dark cloth (O1, 27 Dec 05:24): from 6 m every pale crease and dark hollow ran together into patches as large as a hand. Folds are for the light to show; wear only at seams, knee edge and pockets.
    wax(g, base, worn, c, 24., .8, .84, .10, 1.1); creases(g, np.clip(.06 + 1.3 * c, 0, 1), base, 260, 12, .45); twill(g, worn); # Where all four pieces meet nothing gets darker than the cloth beside it, or the seam of the seat ends in a black dot (O1, 27 Dec 06:51).
    many = np.zeros((len(x), 4), bool); many[g.t.ravel(), np.repeat(g.piece, 3)] = True; meet = own[many.sum(1) >= 3].mean(0); print('pieces meet at', meet.round(3), flush=True); calm = np.maximum(np.exp(-(((pos - meet) ** 2).sum(-1) / .055 ** 2) ** 2), np.exp(-(pos[..., 0] / .04) ** 4) * (1 - ramp(pos[..., 1], .840, .875)) * ramp(pos[..., 1], .75, .79)); f = f * (1 - calm)
    s.A *= 1 - .25 * f; s.C *= (1 - .05 * f)[..., None]; before = s.C.copy(), s.A.copy(); seams(g, thread, worn); s.C += (before[0] - s.C) * (.92 * calm)[..., None]; s.A += (1 - s.A) * .95 * calm
    # The yoke: a felled seam across the back, lower in the middle than at the sides.
    back = ~np.isin(g.inside, [ix['frontL'] + 1, ix['frontR'] + 1]) & (g.inside > 0); up = np.where(back & (np.abs(pos[..., 1] - .87) < .06), (pos[..., 1] - .866 - .08 * np.abs(pos[..., 0])) * 1000, 99.); al = np.abs(pos[..., 0]) * 1000
    s.H += .95 * ramp(up, -.1, .9) * (1 - ramp(up, 10., 11.4)); low = np.where(up < 0, np.exp(up / 3.5), 0); s.A *= 1 - .45 * low; s.C *= (1 - .34 * low)[..., None]; s.tint(worn, np.exp(-((up - 1.) / 1.3) ** 2) * .55)
    for v in (2.1, 8.): s.stitch(up, al, v, thread)
    # The side seam is cloth in four layers: a dark band beside it, pale on its edge.
    side = (g.cls <= 1); s.C *= (1 - side * (.13 * np.exp(-((g.d - 12) / 5.) ** 2) + .04 * np.exp(-g.d / 20.)))[..., None]; s.tint(worn, side * np.exp(-((g.d - 9.6) / 1.1) ** 2) * (g.cls == 1) * .30)
    front = np.isin(g.inside, [ix['frontL'] + 1, ix['frontR'] + 1])
    for k in 'LR':
        sx = -1 if k == 'L' else 1; e = np.array([sx * .095, .475, -.06]); p = g.middle_of(ix['front' + k], e); s.panel(p, rounded(172, 262, 16), .8, dark * 1.12, (2.4, 8.4), thread, .8, worn)
        # A breath paler where she kneels
        yy, xx = np.indices(s.shape, dtype=f32); r = np.exp(-(((xx - p[0]) * s.mm / 58) ** 2 + ((yy - p[1]) * s.mm / 80) ** 2)); s.tint(worn, r * .05)
        p = g.spot(ix['back' + k], (sx * .098, .797, .12)); s.panel(p, rounded(120, 122, 7, 13), 1.7, base * .93, (2.4, 8.4), thread, 1.1, worn, 7.)
        p = g.spot(ix['back' + k], (sx * .150, .585, .05)); s.panel(p, rounded(64, 170, 6), .8, None, (2.2, 7.6), thread, .7, worn)
    n, high = Noise(37), g.twill
    gloss(g, ramp(g.field(np.clip(-concave_signed(x, g.t), 0, 1)), .30, .95), g.field(tension(g)), .90, .80, 17, .05)
    soaked(g, 1.5 * ramp(.56 - pos[..., 1], -.02, .20), 67, .07, .74)
    # The road: dark and wet above the boots, mud in drops up the calves
    line = .262 + .020 * s.n.fbm(s.shape, 60 / s.mm, n=3) + .012 * s.n.fbm(s.shape, 7 / s.mm, 30 / s.mm, n=3) - .025 * front; mire = ramp(line - pos[..., 1], -.016, .026); damp = np.clip((.40 - pos[..., 1]) / .20, 0, 1); s.C *= (1 - .28 * mire)[..., None] * (1 - .16 * damp)[..., None]; s.R += (.52 - s.R) * mire * .8; s.tint((.36, .34, .32), np.exp(-((line - pos[..., 1]) / .0035) ** 2) * .10)
    # Grit the wheels and her own boots throw up: thick low on the shins, thinning upwards, dried pale, more of it behind
    mud = (.36, .31, .26); h = np.clip((.50 - pos[..., 1]) / .30, 0, 1); veil = h * h * np.clip(.55 + .8 * n.fbm(s.shape, 9 / s.mm, 26 / s.mm, n=4), 0, 1.3) * (.75 + .45 * ~front); s.tint(mud, veil * .15 * (1 - .6 * mire) * (1.15 - .45 * high)); s.R += .06 * veil * (1 - mire)
    drops(g, np.clip((.60 - pos[..., 1]) / .36, 0, 1) * (.26 + .20 * ~front), mud, ((6, .4), (13, .22)))
    x0, y0, x1, y1 = (int(v) for v in g.box[0]); at = (slice(max(y0 - 8, 0), y1 + 8), slice(max(x0 - 8, 0), min(x1 + 8, s.w))); yy, xx = np.indices(s.H[at].shape, dtype=f32); u, v = xx * s.mm / 3.4, yy * s.mm / 3.0; knit = np.abs(np.sin(u * np.pi)) * (.7 + .3 * np.sin((v + np.abs((u % 1) - .5) * 1.2) * 2 * np.pi)); s.H[at] = knit * .9; s.C[at] = rgb(0x2b2c30) * (.5 + .8 * knit)[..., None]; s.A[at] = .45 + .55 * knit; s.R[at] = .9; s.M[at] = 0; shut(g, base * .3); turned(g); s.save('trousers'); out(g, 'trousers')


def shut(g, tone):
    """A free place on the sheet where no light gets in: the inner side of hems and cuffs lies there (build.py, turn_in)."""
    s = g.sh; q = 8; free = (cv2.resize((g.inside > 0).astype(np.uint8), (s.w // q, s.h // q), interpolation=cv2.INTER_AREA) == 0) & (cv2.dilate((g.inside > 0).astype(np.uint8), np.ones((25, 25)))[::q, ::q][:s.h // q, :s.w // q] == 0); free = free.astype(np.uint8)
    for b in g.box: x0, y0, x1, y1 = (int(v) // q for v in b); free[max(y0 - 4, 0):y1 + 5, max(x0 - 4, 0):x1 + 5] = 0
    d = cv2.distanceTransform(cv2.copyMakeBorder(free, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0), cv2.DIST_C, 3)[1:-1, 1:-1]; y, x = np.unravel_index(np.minimum(d, 8).argmax(), d.shape); r = int(min(d[y, x], 8)) * q - 4; assert r > 20, r
    at = (slice(max(y * q - r, 0), y * q + r), slice(max(x * q - r, 0), x * q + r)); s.C[at] = tone; s.A[at] = 0; s.H[at] = 0; s.R[at] = .95; s.M[at] = 0; g.shut = np.array([x * q / s.w, y * q / s.h]); g.shut_half = r


def turned(g):
    """The inside of a hem is the same cloth in shade, no black hole (S5 and O1, 27 Dec 08:45): the same twill, darker upwards. The tone is taken from the picture, not from the cloth:
    that is nearly black itself, what looks grey on the leg is wet shine and sky, and neither gets in here. With the cloth's own colour it had 0 to 4 % of the leg beside it."""
    s = g.sh; cx, cy = int(g.shut[0] * s.w), int(g.shut[1] * s.h); r = min(g.shut_half, cx, cy, s.w - cx, s.h - cy); at = (slice(cy - r, cy + r), slice(cx - r, cx + r)); up = np.clip((np.arange(2 * r) - r) / (.7 * r) * .5 + .5, 0, 1)[:, None]; rib = g.twill[at]
    s.C[at] = np.array([.267, .260, .247]) * ((.88 + .24 * rib) * (1 - .40 * up))[..., None]; s.A[at] = .85 - .80 * up + .15 * up * up; s.H[at] = .16 * rib; s.R[at] = .92; g.strip = np.array([r / s.w, r / s.h, r * s.mm / 1000])


def out(g, name): s = g.sh; np.savez(os.path.join(MAPS, f'{name}_uv.npz'), **({'strip': g.strip} if hasattr(g, 'strip') else {}), shut=g.shut, tex=g.tex.astype(f32), box=np.array(g.box) / [s.w, s.h, s.w, s.h])


if __name__ == '__main__':
    t0 = time.time(); {'jacket': jacket, 'ochre': ochre, 'trousers': trousers}[sys.argv[1]](4 if '--quick' in sys.argv else 1); print(f'{time.time() - t0:.0f} s')
