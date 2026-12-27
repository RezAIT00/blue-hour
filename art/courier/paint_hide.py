"""Leather of boots, gloves and back pad on one sheet. Painted in space: every pixel knows its place on her, seams are curves there, so no border of the sheet shows. O4.
python paint_hide.py      -> out/O4/work/maps/hide_{c,n,orm}.png, hide_uv.npz (corners of each part, in the order of parts.py)"""
import os, time
import cv2, numpy as np
import figure as fg, parts
from figure import build, fk, model_turns, norm
from look import normals
from paint import MAPS, Sheet, along, f32, ramp, rgb
SIZE, PPM, GAP = 1024, 1500, 10


def fan(x, n, W, side, back, across):
    """Where a point of the glove goes on the sheet: fingers spread, their flanks laid out beside them."""
    o = np.zeros_like(x)
    for i, f in enumerate(('index', 'middle', 'ring', 'pinky')): o += across * (W[:, [fg.IX[f'{f}{k}{side}'] for k in (1, 2, 3)]].sum(1) * (1.5 - i) * .012)[:, None]
    nb = n @ back; flat = n - nb[:, None] * back; return x + o + flat * (.0065 * (1 - np.abs(nb)) ** 1.2)[:, None]


def chart(x, t, n, ways, place=None):
    """Each triangle goes to the direction it looks into most. ways: (direction, up). Returns corners in metres and the chart of each triangle."""
    d = norm(np.array([w[0] for w in ways], float)); fn = norm(np.cross(x[t[:, 1]] - x[t[:, 0]], x[t[:, 2]] - x[t[:, 0]])); vn = n[t].mean(1); k = ((fn + vn) @ d.T).argmax(1); uv = np.zeros((len(t), 3, 2))
    for i, (_, up) in enumerate(ways): u = norm(np.cross(up, d[i])[None])[0]; v = np.cross(d[i], u); q = k == i; y = x if place is None else place; uv[q] = np.stack([y[t[q]] @ u, y[t[q]] @ v], -1)
    return uv, k


def raster(px, val, shape):
    """Values at the corners of triangles -> pixels, one pixel over the edge."""
    out = np.full(shape + (val.shape[-1],), np.nan, f32)
    for p, v in zip(px, val):
        x0, y0 = np.floor(p.min(0)).astype(int) - 1; x1, y1 = np.ceil(p.max(0)).astype(int) + 2; x0, y0 = max(x0, 0), max(y0, 0); X, Y = np.meshgrid(np.arange(x0, min(x1, shape[1])) + .5, np.arange(y0, min(y1, shape[0])) + .5)
        a, b, c = p; D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(D) < 1e-6: continue
        u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / D; w = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / D; s = 1 - u - w; e = -.12 if abs(D) > 8 else -.6; m = (u >= e) & (w >= e) & (s >= e)
        if m.any(): out[y0:y0 + X.shape[0], x0:x0 + X.shape[1]][m] = (u[m, None] * v[0] + w[m, None] * v[1] + s[m, None] * v[2]).astype(f32)
    return out


def spread(P, ok, times=9):
    """The colours run on past the border, so that no gap shows from far."""
    for _ in range(times):
        k = cv2.dilate(ok.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0; new = k & ~ok
        if not new.any(): break
        w = cv2.blur(ok.astype(f32), (3, 3)); Q = np.where(ok[..., None], P, 0); Q = np.stack([cv2.blur(Q[..., i], (3, 3)) for i in range(P.shape[-1])], -1) / np.maximum(w, 1e-6)[..., None]; P[new] = Q[new]; ok = k
    return P, ok


def line_field(z, y, pts):
    """Signed distance (mm, positive to the left of the way) and length along an open line in the (z, y) plane, metres in."""
    p = np.asarray(pts, float); best, sd, l = np.full(z.shape, 1e9), np.zeros(z.shape), np.zeros(z.shape); s = 0.
    for i, (a, b) in enumerate(zip(p[:-1], p[1:])):
        d = b - a; L = np.linalg.norm(d); d = d / L; q0, q1 = z - a[0], y - a[1]; t = q0 * d[0] + q1 * d[1]; tc = np.clip(t, -1e9 if i == 0 else 0, 1e9 if i == len(p) - 2 else L); r = np.hypot(q0 - tc * d[0], q1 - tc * d[1]); k = r < best; side = np.sign(d[0] * q1 - d[1] * q0); sd = np.where(k, r * side, sd); l = np.where(k, s + tc, l); best = np.where(k, r, best); s += L
    return (sd * 1000).astype(f32), (l * 1000).astype(f32)


def arc(p0, p1, p2, n=14): t = np.linspace(0, 1, n)[:, None]; p0, p1, p2 = (np.array(p, float) for p in (p0, p1, p2)); return (1 - t) ** 2 * p0 + 2 * t * (1 - t) * p1 + t ** 2 * p2


def over(s, at, sd, l, thread, high=1.1, rows=(2.4, 5.4), worn=None, on=1.):
    """A piece of leather lies on another: sd > 0 is the upper one."""
    k = ramp(sd, -.35, .55) * on; s.H[at] += high * k * np.exp(-np.maximum(sd, 0) / 60.); low = np.where(sd < 0, np.exp(sd / 2.2), 0) * on; s.A[at] *= 1 - .55 * low; s.C[at] *= (1 - .45 * low)[..., None]
    for r in rows: s.stitch(np.where(np.asarray(on) > .5, sd, 99), l, r, thread, at, 3.4, .5)
    if worn is not None: s.tint(worn, np.exp(-((sd - .8) / 1.0) ** 2) * on * np.clip(.35 + .5 * along(s.n.line(), l, 11.), 0, 1), at)


def sole(s, x, t, a0, z0, under, side):
    """The sole: below it the tread, round it lugs, step and welt with its seam. Two places on the sheet (x0, y0, x1, y1). Returns the corners."""
    n, rings, m = parts.REF['sole']; u = np.zeros((len(t), 3, 2)); f = s.n.fbm; black, worn, dust = rgb(0x1f1d1b), rgb(0x3b3733), rgb(0x5d5448)
    # Tread. Along the picture from heel to toe
    X0, Y0, X1, Y1 = under; q = x[t[m:]][..., [2, 0]]; lo, hi = x[:n, 2].min(), x[:n, 2].max(); k = min((X1 - X0 - 4) / (hi - lo), (Y1 - Y0 - 4) / np.ptp(x[:n, 0])); u[m:] = np.stack([X0 + 2 + (hi - q[..., 0]) * k, (Y0 + Y1) / 2 + (q[..., 1] - x[:n, 0].mean()) * k], -1)
    at = (slice(Y0, Y1), slice(X0, X1)); sh = s.H[at].shape; yy, xx = np.indices(sh, dtype=f32); z = (hi - (xx - 1.5) / k - z0) * 1000.; a = (yy + .5 - (Y1 - Y0) / 2) / k * 1000.; w = np.interp(z, np.sort(x[:n // 2 + 1, 2] - z0) * 1000., (np.abs(x[:n // 2 + 1, 0] - x[:n, 0].mean()) * 1000.)[np.argsort(x[:n // 2 + 1, 2])]); edge = w - np.abs(a); big, small = f(sh, 40, n=4), f(sh, 5, n=3)
    fore, heel = z < -48, z > 2; v = (z + np.where(fore, .55, .0) * np.abs(a)) / np.where(fore, 17., 15.) % 1; lug = ramp(v, .0, .09) * (1 - ramp(v, .66, .75)); split = ramp(np.abs(a), 1.6, 3.0); rim = 1 - ramp(edge, 7., 8.4); cut = ramp((z / 17. + .3) % 1, .0, .10) * (1 - ramp((z / 17. + .3) % 1, .76, .86)); block = np.where(fore | heel, np.maximum(lug * split * ramp(edge, 9., 10.4), rim * cut), .30 + .10 * ramp(np.abs(np.sin(z * np.pi / 6.)), .8, .95) + .45 * rim); block = np.where(fore & (z < -168), np.maximum(block, 1 - ramp(edge, 11, 13)), block)
    s.H[at] = 2.6 * block + .10 * small; rub = block * np.clip(.55 + .45 * big + .25 * np.exp(-((z + 118) / 26.) ** 2), 0, 1); s.C[at] = black * (1 + .15 * small)[..., None]; s.tint(worn, rub * .8, at); s.tint(dust, np.clip((1 - block) * (.30 + .35 * big), 0, .6), at); s.R[at] = .50 + .10 * small - .20 * (1 - block); s.A[at] = 1 - .55 * (1 - block); s.M[at] = 0
    # Round it: from the edge below to the top of the welt; both sides from heel to toe on the same strip
    X0, Y0, X1, Y1 = side; i, j = t[:m] % n, t[:m] // n; way = np.r_[0, np.cumsum(np.linalg.norm(np.diff(x[:n // 2 + 1], axis=0), axis=1))]; up = np.r_[0, np.cumsum([np.linalg.norm(x[(q + 1) * n + n // 4] - x[q * n + n // 4]) for q in range(rings - 1)])]; top = up[-2] + .006; u[:m] = np.stack([X0 + 3 + way[np.minimum(i, n - i)] / way[-1] * (X1 - X0 - 6), Y1 - 3 - np.minimum(up[j], top) / top * (Y1 - Y0 - 6)], -1)
    at = (slice(Y0, Y1), slice(X0, X1)); sh = s.H[at].shape; yy, xx = np.indices(sh, dtype=f32); l = (xx - 2.5) / (X1 - X0 - 6) * way[-1] * 1000.; h = (Y1 - Y0 - 3.5 - yy) / (Y1 - Y0 - 6) * top * 1000.; up = up * 1000.; big, small = f(sh, 40, n=4), f(sh, 5, n=3)
    v = (l / 17. + .3) % 1; lug = ramp(v, 0, .08) * (1 - ramp(v, .78, .86)); low = 1 - ramp(h, up[3] * .52, up[3] * .60); gap = (1 - lug) * low; line = np.exp(-((h - up[3] * .78) / .7) ** 2); s.C[at] = black * (1 + .14 * small)[..., None]; s.R[at] = .50 + .08 * small; s.H[at] = -2.2 * gap - .8 * line + .08 * small; s.A[at] = 1 - .55 * gap - .3 * line; s.M[at] = 0; s.tint(worn, np.clip(.5 * big + .3, 0, 1) * low * lug * .7, at); s.tint(dust, np.clip(.35 + .4 * big, 0, .7) * np.exp(-h / 6.), at)
    welt = ramp(h, up[3] + .2, up[3] + .9); s.C[at] += (rgb(0x5b4330) * (1 + .12 * big + .06 * small)[..., None] - s.C[at]) * welt[..., None]; s.C[at] *= (1 - .6 * np.exp(-((h - up[3]) / .9) ** 2))[..., None]; s.A[at] *= 1 - .5 * np.exp(-((h - up[3]) / 1.4) ** 2); s.H[at] += .8 * welt; s.stitch(np.abs(h - up[5] - .4), l, 0., rgb(0xb09a72), at, 5.2, .62); s.tint(rgb(0x231a14), .5 * np.exp(-((h - top * 1000. + 1.) / 1.6) ** 2), at)
    return u


def main():
    t0 = time.time(); g = build(); pose = fk(g, model_turns()); from garments import load
    B = {q[0]: q for q in parts.boots(g)}; parts.gloves(g, pose, load('jacket')); (bx, bt) = B['bootR'][2]; gx, gt, gw = parts.REF['gloveR']; laces = B['lacesR'][2][0].reshape(6, -1, 3); at0 = fk(g, {})['footR'][1]; bn, gn = normals(bx, bt), normals(gx, gt)
    J = {b: g.at[b] for b in fg.BONES if b in g.at}; wrist, knuckle = J['handR'], np.mean([J[f + '1R'] for f in ('index', 'middle', 'ring', 'pinky')], 0); along_h = norm((knuckle - wrist)[None])[0]; across = J['index1R'] - J['pinky1R']; across = norm((across - across @ along_h * along_h)[None])[0]; back = np.cross(along_h, across)
    if (gx[(np.linalg.norm(gx - J['thumb3R'], axis=1) < .03)] - wrist).mean(0) @ back > 0: back = -back       # the thumb stands a little towards the palm
    ways = {'boot': [((.88, .08, .46), (0, 1, 0)), ((-.88, .08, .46), (0, 1, 0)), ((0, .70, -.71), (0, .71, .70))], 'glove': [(back, -along_h), (-back, -along_h)]}; uvs, ks = {}, {}
    uvs['boot'], ks['boot'] = chart(bx, bt, bn, ways['boot']); uvs['glove'], ks['glove'] = chart(gx, gt, gn, ways['glove'], fan(gx, gn, gw, 'R', back, across))
    # Lay them out: boots in one row, gloves and a plain patch for the pad below
    s = Sheet(SIZE, SIZE, PPM, 51); X, Y, row = GAP, GAP, 0; px = {n: np.zeros_like(u) for n, u in uvs.items()}
    for n, i in (('boot', 0), ('boot', 1), ('boot', 2), ('glove', 0), ('glove', 1)):
        if (n, i) == ('glove', 0): X, Y, row = GAP, Y + row + GAP, 0
        q = ks[n] == i; u = uvs[n][q]; lo, hi = u.reshape(-1, 2).min(0), u.reshape(-1, 2).max(0); w, h = (hi - lo) * PPM; px[n][q] = np.stack([X + (u[..., 0] - lo[0]) * PPM, Y + (hi[1] - u[..., 1]) * PPM], -1); print(n, i, f'{w:.0f} x {h:.0f} at {X:.0f},{Y:.0f}'); X += w + GAP; row = max(row, h)
    patch = (int(X), int(Y), SIZE - GAP, min(SIZE - GAP, int(Y + row))); assert X < SIZE - 60 and Y + row < SIZE, (X, Y + row)
    P = np.full((SIZE, SIZE, 8), np.nan, f32)
    for k, (n, x, m, t) in enumerate((('boot', bx, bn, bt), ('glove', gx, gn, gt))): r = raster(px[n].reshape(-1, 3, 2), np.concatenate([x[t], m[t], np.full(t.shape + (1,), k), np.zeros(t.shape + (1,))], -1), (SIZE, SIZE)); q = ~np.isnan(r[..., 0]); P[q] = r[q]
    ok = ~np.isnan(P[..., 0]); P, ok = spread(np.nan_to_num(P), ok); boot, glove = ok & (P[..., 6] < .5), ok & (P[..., 6] >= .5); shape = s.shape; f = s.n.fbm; big, mid, small, fine = f(shape, 120, n=3), f(shape, 34, n=4), f(shape, 9, n=3), f(shape, 3.2, n=2); A = s.all
    # ---------- boots: oiled brown leather, bare at toe and heel, dark with water above the welt ----------
    brown, bare, thread, dark = rgb(0x4b3325), rgb(0x8d6c50), rgb(0xa38a63), rgb(0x2a1d16); a, y, z = P[..., 0] - at0[0], P[..., 1], P[..., 2] - at0[2]; S = fg.SOLE; on = boot.astype(f32); C = brown * (1 + .10 * big + .09 * mid + .05 * small)[..., None]; s.C[:] = C; s.R[:] = .52 + .05 * mid + .04 * small; s.H += .05 * small + .05 * fine
    cap_d = (-(z + .118) - 5. * a * a) * 1000.; cap_l = np.arctan2(a, np.maximum(y - .015, 1e-3)) * 46.; over(s, A, np.where(boot, cap_d, -99), cap_l, thread, 1.0, (2.2, 5.0), bare, on)
    # Quarters over the vamp: from the lowest eyelet down to the welt; counter round the heel; facing beside the laces; collar
    q_d, q_l = line_field(z, y, arc((-.112, .112), (-.070, .085), (-.062, .020))); q_d = -q_d if np.nanmean(q_d[boot & (z > 0) & (y < .12)]) < 0 else q_d; q_on = on * (y < .135) * (np.abs(a) > .012); over(s, A, np.where(boot, q_d, -99), q_l, thread, 1.0, (2.2, 5.2, 8.2), bare, q_on)
    c_d = (.078 - np.hypot(z - .072, (y - .028) * .92)) * 1000.; over(s, A, np.where(boot & (z > -.02), c_d, -99), np.arctan2(y - .028, z - .072) * 78., thread, 1.1, (2.2, 5.0), bare, on * (z > -.02))
    stay = (.010 - np.abs(a)) * 1000. * 1.; st_on = on * (z > .03) * (y > .098); over(s, A, np.where(st_on > 0, stay, -99), y * 1000., thread, .9, (1.8,), bare, st_on)
    rim = (y - .262 - .012 * z / .06) * 1000.; s.stitch(np.where(boot, np.abs(rim), 99), np.arctan2(a, z - .0) * 58., 0., thread, None, 3.4, .5); s.H += on * .9 * ramp(rim, 1, 8); s.C *= (1 - .18 * on * ramp(rim, 0, 3))[..., None]
    front = on * (z < -.005) * (y > .085) * ramp(-z - .02 + .25 * (y - .1), -.004, .004); face = (np.abs(a) - .0165) * 1000.; tongue = front * (1 - ramp(face, -.3, .5)); s.H -= 1.4 * tongue; s.A *= 1 - .45 * tongue; s.C *= (1 - .45 * tongue)[..., None]; s.stitch(np.where(front > .5, face, 99), y * 1000., 2.0, thread, None, 3.4, .45); fd = (.036 - np.abs(a)) * 1000.; s.stitch(np.where((front > .5) & (y > .11), fd, 99), y * 1000., 1.5, thread, None, 3.4, .45)
    for k in range(6):
        for e in (laces[k][:6].mean(0), laces[k][-6:].mean(0)): r = np.linalg.norm(P[..., :3] - e - np.array([np.sign(e[0] - at0[0]) * .0005, -.001, 0]), axis=-1) * 1000.; ring = on * np.exp(-((r - 3.6) / 1.1) ** 2); hole = on * (1 - ramp(r, 1.8, 2.6)); s.H += .6 * ring; s.tint((.50, .40, .24), ring); s.M = np.maximum(s.M, ring * .95); s.R += (.36 - s.R) * ring; s.tint((.02, .02, .02), hole)
    # Where the toes bend it creases across, deepest in the middle
    bend = on * np.exp(-((z + .092) / .018) ** 2) * ramp(y, .028, .05) * (y < .11); wave = np.zeros(shape, f32)
    for zc, w, k in ((-.103, 1.5, .7), (-.094, 1.9, 1.), (-.084, 1.4, .6), (-.076, 1.1, .4)): r = ((z - zc) + .003 * mid + .05 * a * np.sign(zc + .09)) * 1000.; wave += k * np.exp(-(r / w) ** 2)
    s.H -= 1.0 * wave * bend; s.A *= 1 - .35 * wave * bend; s.tint(bare, bend * np.clip(1 - wave, 0, 1) * np.clip(.18 + .3 * small, 0, .5)); s.C *= (1 - .25 * wave * bend)[..., None]
    ankle = on * np.exp(-((z + .012) / .03) ** 2) * np.exp(-((y - .135) / .03) ** 2); r = (np.sin((y * 1000. + 2.2 * mid + 60 * z) * 2 * np.pi / 13.)); s.H += .5 * ankle * r; s.A *= 1 - .18 * ankle * (r < 0)
    toe = on * np.exp(-((z + .185) / .022) ** 2); scuff = np.clip(ramp(f(shape, 14, 5, n=4) * .6 + .9 * toe + .55 * on * np.exp(-((z - .062) / .014) ** 2) * (y < .07), .75, 1.25), 0, 1); s.tint(bare, scuff * .62 * on); s.R += .16 * scuff * on; wet = on * ramp(.062 + .012 * mid - y, 0, .022); s.C *= (1 - .42 * wet)[..., None]; s.R += (.30 - s.R) * wet * .7; s.tint((.23, .20, .17), on * np.exp(-((y - .072 - .012 * mid) / .003) ** 2) * .22)
    # ---------- gloves: tan work gloves, dark where they grip ----------
    tan, tw = rgb(0x6a5038), rgb(0x9a7a58); on = glove.astype(f32); p = P[..., :3]; q = p - wrist; h, w, nb = q @ along_h, q @ across, P[..., 3:6] @ back; C = tan * (1 + .09 * big + .11 * mid + .06 * small)[..., None]; s.C += (C - s.C) * on[..., None]; s.R += (.66 + .05 * mid + .05 * small - s.R) * on; hm = h * 1000.; length = float((knuckle - wrist) @ along_h)
    side = nb * 9.; fingers = on * ramp(h, length * .55, length * .8); over(s, A, np.where(glove, side, -99), hm, rgb(0xb79d72), .35, (1.6,), tw, on * (np.abs(nb) < .8))
    # Three lines of thread down the back, a sewn-on palm, a strap at the wrist
    roots = [(J[f + '1R'] - wrist) @ across for f in ('index', 'middle', 'ring', 'pinky')]
    for u, v in zip(roots[:-1], roots[1:]):
        m = (u + v) / 2; d = (w - m * (.45 + .55 * h / length)) * 1000.; o = glove & (nb > .3) & (h > length * .22) & (h < length * .92); s.H += np.where(o, .7 * np.exp(-(d / 1.6) ** 2), 0); s.stitch(np.where(o, np.abs(d), 99), hm, 0., rgb(0xb79d72), None, 3.2, .5)
    c0 = (np.mean(roots) * .7, length * .55); pr = np.sqrt(((w - c0[0]) / .036) ** 2 + ((h - c0[1]) / .042) ** 2 + 1e-9); pd = (1 - (((np.abs(w - c0[0]) / .036) ** 3 + (np.abs(h - c0[1]) / .042) ** 3) ** (1 / 3))) * 36.; o = glove & (nb < -.15); s.C *= (1 - .38 * np.where(o, ramp(pd, -.3, .5), 0))[..., None]; over(s, A, np.where(o, pd, -99), np.arctan2(h - c0[1], w - c0[0]) * 38., rgb(0x8d7550), .9, (2.2,), None, o.astype(f32))
    grip = np.where(glove & (nb < .1), ramp(f(shape, 40, n=3) * .5 + ramp(h, .02, .08), .5, 1.6), 0); s.C *= (1 - .40 * grip)[..., None]; s.R -= .14 * grip
    strap = glove & (h > .004) & (h < .026); d = (.011 - np.abs(h - .015)) * 1000.; s.C += (rgb(0x2b2521) * (1 + .1 * small)[..., None] - s.C) * np.where(glove, ramp(d, -.3, .4), 0)[..., None]; s.H += np.where(glove, 1.0 * ramp(d, -.3, .6), 0); s.stitch(np.where(strap, d, 99), w * 1000., 2., rgb(0x8d7550), None, 3.2, .45)
    for b, wd in [(f'{n}{k}R', .0085) for n in ('index', 'middle', 'ring', 'pinky') for k in (1, 2, 3)] + [('thumb2R', .010), ('thumb3R', .009)]:
        child = J.get(b[:-2] + str(int(b[-2]) + 1) + 'R'); dr = norm(((child if child is not None else J[b] + (J[b] - J[b[:-2] + str(int(b[-2]) - 1) + 'R'])) - J[b])[None])[0]; e = (p - J[b]); u = e @ dr * 1000.; near = glove * np.exp(-(np.linalg.norm(e, axis=-1) / (.0165 if b[-2] != '1' else .019)) ** 4); r = sum(k * np.exp(-((u - c + .8 * mid) / .75) ** 2) for c, k in ((-3.6, .6), (-.4, 1.), (3.0, .7))); s.H -= .55 * near * r; s.C *= (1 - .30 * near * r)[..., None]; s.A *= 1 - .3 * near * r; s.tint(tw, near * np.clip(1 - r, 0, 1) * np.clip(nb, 0, 1) * .35)
    s.H += on * (.05 * fine + .10 * small); s.C *= (1 - .25 * on * ramp(f(shape, 60, n=4), .5, 1.6))[..., None]
    # ---------- the pad between her back and the frame ----------
    under, side = (patch[0], patch[3] - 156, patch[2], patch[3]), (GAP, patch[3] + 14, SIZE - GAP, SIZE - 8); patch = (*patch[:3], under[1] - 8); print('pad', patch, 'tread', under, 'welt', side); x0, y0, x1, y1 = patch; at = (slice(y0, y1), slice(x0, x1)); s.C[at] = rgb(0x33251d) * (1 + .10 * mid[at] + .08 * small[at])[..., None]; s.R[at] = .58 + .06 * mid[at]
    sx, st = B['soleR'][2]; su = sole(s, sx, st, at0[0], at0[2], under, side) / SIZE
    s.save('hide'); out = {'soleR': su, 'soleL': su[:, ::-1]}; J0 = px['boot'] / SIZE; out['bootR'] = J0; out['bootL'] = J0[:, ::-1]; out['gloveR'] = px['glove'] / SIZE
    lx, lt, lw = parts.REF['gloveL']; ln = normals(lx, lt); m = lambda v: v * [-1, 1, 1]; u, k = chart(m(lx), lt[:, ::-1], m(ln), ways['glove'], fan(m(lx), m(ln), lw, 'L', back, across)); q = np.zeros_like(u)
    for i in (0, 1): r = ks['glove'] == i; lo, hi = uvs['glove'][r].reshape(-1, 2).min(0), uvs['glove'][r].reshape(-1, 2).max(0); o = px['glove'][r].reshape(-1, 2).min(0); q[k == i] = np.stack([o[0] + (u[k == i][..., 0] - lo[0]) * PPM, o[1] + (hi[1] - u[k == i][..., 1]) * PPM], -1)
    out['gloveL'] = np.clip(q[:, ::-1] / SIZE, 0, 1); pad = {q[0]: q for q in parts.pack(g)}['pad'][2]; w = pad[0][pad[1]][..., :2]; lo, hi = w.reshape(-1, 2).min(0), w.reshape(-1, 2).max(0); k = (w - lo) / (hi - lo); out['pad'] = np.stack([(x0 + 3 + k[..., 0] * (x1 - x0 - 6)) / SIZE, (y1 - 3 - k[..., 1] * (y1 - y0 - 6)) / SIZE], -1)
    np.savez(os.path.join(MAPS, 'hide_uv.npz'), **{k: v.astype(f32) for k, v in out.items()}); print(f'{time.time() - t0:.0f} s')


if __name__ == '__main__': main()
