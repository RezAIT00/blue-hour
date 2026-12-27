"""Sheets for the machine, the helmet and the straps. O4.   python paint_metal.py   -> out/O4/work/maps/{metal,helmet,webbing}_{c,n,orm}.png
The metal sheet is cut into strips. Across: once round the thing. Up: along it, from its lower end. `place` puts the corners of a part on its strip."""
import sys, time
import cv2, numpy as np
from paint import Sheet, ramp, rgb, along, f32
W, H = 1024, 2048
# rows from, to; metres that fit between them
STRIP = {'case': (0, 560, .400), 'tank': (560, 1080, .460), 'pipe': (1080, 1400, .185), 'jet': (1400, 1680, .310), 'hot': (1680, 1860, .160), 'bar': (1860, 2048, .180)}
EDGE = 7


def place(uv, strip, turns=1, start=0.):
    """uv of a solid (turns, metres) -> sheet, v down."""
    a, b, l = STRIP[strip]; v = uv[..., 1] / l + start
    if strip == 'bar': v = np.abs((v + 1) % 2 - 1)        # there and back again
    return np.stack([uv[..., 0] * turns, (b - EDGE - np.clip(v, 0, 1) * (b - a - 2 * EDGE)) / H], -1)


TEMPER = ((0, (.56, .54, .51)), (.26, (.60, .55, .45)), (.40, (.68, .52, .29)), (.50, (.56, .36, .25)), (.58, (.42, .25, .34)), (.68, (.21, .25, .48)), (.78, (.26, .40, .58)), (.88, (.44, .50, .52)), (1., (.33, .31, .30)))


def temper(q): k = [a for a, _ in TEMPER]; c = np.array([b for _, b in TEMPER]); c = c * .52 + np.array([.44, .42, .40]) * .48; return np.stack([np.interp(q, k, c[:, i]) for i in range(3)], -1).astype(f32)


CREAM = 0xd2c9b4      # the enamel of tank and intakes: the pale thing on her back that is found before any front


def rows(name): a, b, _ = STRIP[name]; at = (slice(a, b), slice(0, W)); v = ((b - EDGE - np.arange(a, b)) / (b - a - 2 * EDGE)).clip(0, 1).astype(f32)[:, None]; return at, np.repeat(v, W, 1), (b - a, W)


def round_noise(s, shape, cx, cy, n=4):
    """Noise that closes round the thing."""
    h, w = shape; a = s.n.fbm((h, w + w // 4), cx, cy, n); k = np.linspace(0, 1, w // 4, dtype=f32)[None]; o = a[:, :w].copy(); o[:, :w // 4] = a[:, :w // 4] * np.sqrt(k) + a[:, w:] * np.sqrt(1 - k); return o


def scratches(s, at, n, length, k, seed, dark=False, steep=.5):
    shape = s.H[at].shape; r = np.random.default_rng(seed); m = np.zeros(shape, np.uint8)
    for _ in range(n):
        x, y = r.random(2) * [shape[1], shape[0]]; a = r.normal(0, steep); l = length * r.exponential(1); cv2.line(m, (int(x * 16), int(y * 16)), (int((x + l * np.cos(a)) * 16), int((y + l * np.sin(a)) * 16)), int(90 + 165 * r.random()), 1, cv2.LINE_AA, 4)
    v = m.astype(f32) / 255 * k; s.H[at] -= .10 * v; s.R[at] += .10 * v; s.C[at] *= (1 + (-.35 if dark else .30) * v)[..., None]


def drips(s, shape, n, seed, wide=5):
    """Oil that has run down (rows go down) and dried, 0..1."""
    r = np.random.default_rng(seed); o = np.zeros(shape, f32); yy = np.arange(shape[0], dtype=f32)[:, None]; xx = np.arange(shape[1], dtype=f32)[None]
    for _ in range(n):
        x, y, l, w = r.random() * shape[1], r.random() * shape[0] * .8, shape[0] * r.uniform(.08, .5), wide * r.uniform(.5, 1.8); d = np.abs((xx - x - 2 * np.sin(yy / 23 + x) + shape[1] / 2) % shape[1] - shape[1] / 2); o = np.maximum(o, np.exp(-(d / w) ** 2) * ramp(yy, y - 4, y + 3) * (1 - ramp(yy, y + l * .5, y + l)) * r.uniform(.4, 1))
    return o


def write(m, text, at, size, thick=2, spacing=1.):
    """Our own stencil: strokes of a plotter, with the bridges of a stencil cut out."""
    cv2.putText(m, text, at, cv2.FONT_HERSHEY_DUPLEX, size, 255, thick, cv2.LINE_AA)


def metal():
    s = Sheet(W, H, 2200, 21); s.mm = .42; s.M[:] = 1
    grime = np.array([.13, .105, .085], f32)
    def turned(at, shape, colour, rough, lines=.10):
        l = s.n.value(shape, W * 3., 1.6) * .6 + s.n.value(shape, W * 1.4, 4.) * .5; patch = round_noise(s, shape, 150, 90); fine = round_noise(s, shape, 14, 9, 3); s.C[at] = np.asarray(colour, f32) * (1 + lines * l + .07 * patch + .03 * fine)[..., None]; s.R[at] = rough + .07 * l + .07 * patch + .05 * fine; s.H[at] = .05 * l; return patch, fine
    # Case: cast and turned aluminium, never polished, handled every day
    at, v, sh = rows('case'); p, f = turned(at, sh, (.50, .495, .485), .54); d = drips(s, sh, 16, 3); film = np.clip(ramp(.42 * p + .30 * f + .55 * np.exp(-((v - .14) / .08) ** 2) + .35 * np.exp(-((v - .47) / .05) ** 2), -.1, 1.7), 0, 1); s.tint(grime, film * .60, at); s.tint(grime * 1.3, d * .55, at); s.R[at] += .16 * film + .10 * d; s.M[at] -= .45 * film * .8; scratches(s, at, 150, 26, .8, 1); scratches(s, at, 14, 80, 1., 2)
    for y in (.17, .30, .335, .475, .62): s.C[at] *= (1 - .55 * np.exp(-((v - y) / .006) ** 2))[..., None]
    # Outside the same enamel as the tank, down to the metal where hands, clamps and stones have been; the lip of the intake is bare
    n = round_noise(s, sh, 34, 26, 5); chip = np.clip(ramp(n * .55 + sum(.62 * np.exp(-((v - y) / .010) ** 2) for y in (.02, .30, .335, .475)) + .1 * f, .74, .82) + ramp(v, .555, .565), 0, 1); coat = 1 - chip; s.C[at] += (rgb(CREAM) * (1 + .08 * p + .05 * f)[..., None] - s.C[at]) * coat[..., None]; s.M[at] = chip; s.R[at] += (.36 + .07 * p + .05 * f - s.R[at]) * coat; s.H[at] += .22 * coat
    edge = np.clip(cv2.GaussianBlur(chip, (0, 0), 2.5) - chip, 0, 1); s.tint((.20, .18, .15), edge * 1.2, at); s.tint(grime, d * .45 * coat, at)
    # The plate with its number, held by four rivets
    m = np.zeros(sh, np.uint8); cv2.rectangle(m, (690, 236), (850, 306), 255, -1, cv2.LINE_AA); pl = m.astype(f32) / 255; s.H[at] += .5 * pl; s.tint((.20, .19, .17), pl, at); s.R[at] += (.40 - s.R[at]) * pl; m[:] = 0; write(m, 'HALLORAN WORKS', (700, 256), .42, 1); write(m, 'TWIN 2   No. 0417', (700, 276), .40, 1); write(m, 'KEROSENE  1.1 kN', (700, 296), .40, 1); tx = m.astype(f32) / 255; s.tint((.62, .60, .55), tx, at); s.H[at] += .15 * tx
    for x, y in ((696, 242), (844, 242), (696, 300), (844, 300)): yy, xx = np.indices(sh); r = np.exp(-(((xx - x) ** 2 + (yy - y) ** 2) / 7.) ** 2).astype(f32); s.H[at] += .5 * r; s.tint((.6, .58, .52), r, at)
    # Tank: spun aluminium under a coat of old cream enamel, bare where the bands and hands have rubbed
    at, v, sh = rows('tank'); p, f = turned(at, sh, (.50, .50, .495), .42); n = round_noise(s, sh, 40, 34, 5); chip = ramp(n * .55 + .85 * np.exp(-((v - .985) / .05) ** 2) + .7 * np.exp(-((v - .03) / .05) ** 2) + sum(.55 * np.exp(-((v - y) / .018) ** 2) for y in (.245, .565, .33, .65)) + .1 * f, .92, 1.0); coat = 1 - chip; paint = rgb(CREAM) * (1 + .10 * p + .05 * f)[..., None]; s.C[at] += (paint - s.C[at]) * coat[..., None]; s.M[at] = chip; s.R[at] += (.34 + .08 * p + .05 * f - s.R[at]) * coat; s.H[at] += .22 * coat; edge = np.clip(cv2.GaussianBlur(chip, (0, 0), 2.5) - chip, 0, 1); s.tint((.20, .18, .15), edge * 1.2, at)
    m = np.zeros(sh, np.uint8); write(m, 'KEROSENE', (150, 250), 1.55, 4); write(m, '4.2 L', (238, 300), 1.05, 3)
    for x in range(150, 480, 9): pass
    t = m.astype(f32) / 255; t[:, 262:266] = 0; t[222:226, 150:470] *= .0; t *= np.clip(1.1 - ramp(n + .5 * f, .3, .9), 0, 1) * coat; s.tint(rgb(0x4a1d18), t * .9, at); d = drips(s, sh, 10, 8, 4); s.tint(grime, d * .5 + .22 * ramp(p, .3, 1.2), at); s.R[at] += .18 * d; scratches(s, at, 120, 18, .9, 4)
    # Everything the flame heats: colours run with the distance to it, wavering, and jump at the welds. Only the lowest third of the machine: from fourteen metres the tubes have to read as steel
    at, v, sh = rows('hot'); p, f = turned(at, sh, (.96, .95, .93), .50, .06); q = np.clip(.40 - .62 * v + .07 * p + .02 * f + .08 * np.exp(-((v - .28) / .06) ** 2), 0, 1); s.C[at] *= temper(q); s.R[at] += .06 * p; scratches(s, at, 70, 20, .7, 5)
    at, v, sh = rows('pipe'); p, f = turned(at, sh, (1, 1, 1), .42, .05); weld = sum(np.exp(-((v - y + .012 * p) / .075) ** 2) for y in (.14, .50, .92)); q = np.clip(.30 + .30 * (1 - v) ** 1.5 + .16 * weld * (1.2 - v) + .09 * p + .03 * f, 0, 1); s.C[at] *= temper(q); s.R[at] += .10 * np.clip(q - .8, 0, 1); d = drips(s, sh, 7, 12); s.tint(grime, d * .5, at); s.R[at] += .2 * d; scratches(s, at, 60, 22, .7, 6)
    at, v, sh = rows('jet'); p, f = turned(at, sh, (1, 1, 1), .38, .06); out = 1 - v / .42; q = np.clip(np.where(v < .42, .52 + .50 * out, .52 + .30 * np.exp(-(v - .42) / .10)) + .10 * p + .04 * f, 0, 1); s.C[at] *= temper(q); soot = np.clip(np.exp(-v / .07) * (1.1 + .5 * p + .3 * f), 0, 1); s.tint((.055, .05, .048), soot * .92, at); s.R[at] += .42 * soot; s.M[at] -= .8 * soot; scratches(s, at, 60, 16, .6, 7)
    # Bars, bands, bolts: takes its colour from the corners
    at, v, sh = rows('bar'); p, f = turned(at, sh, (.86, .86, .86), .42, .09); film = ramp(.5 * p + .4 * f, -.2, 1.6); s.C[at] *= (1 - .45 * film)[..., None]; s.R[at] += .20 * film; s.M[at] -= .25 * film; scratches(s, at, 120, 20, .8, 9); s.save('metal', lean=.55)


R_MAX = .80 * np.pi


def crown(d):
    """Directions from the middle of the head -> sheet: the crown in the middle, her back towards the lower edge."""
    d = d / np.linalg.norm(d, axis=-1, keepdims=True); th = np.arccos(np.clip(d[..., 1], -1, 1)); a = np.arctan2(d[..., 0], d[..., 2]); r = th / R_MAX * .5; return np.stack([.5 + r * np.sin(a), .5 + r * np.cos(a)], -1)


def helmet():
    n = 1024; s = Sheet(n, n, 1500, 33); s.mm = .68; yy, xx = np.indices((n, n), dtype=f32); x, y = (xx + .5) / n - .5, (yy + .5) / n - .5; r = np.hypot(x, y); th = r / .5 * R_MAX; side = np.sin(th) * x / np.maximum(r, 1e-6); big, mid, small = s.n.fbm(s.shape, 160, n=3), s.n.fbm(s.shape, 40, n=5), s.n.fbm(s.shape, 6, n=3)
    s.C[:] = rgb(0xdcd8ce); s.C *= (1 + .05 * big + .04 * mid + .02 * small)[..., None]; s.R[:] = .34 + .05 * mid + .04 * small
    # A narrow stripe over the crown, a thin line on each side of it: the top has to stay white
    d = np.abs(side) * 143; stripe = 1 - ramp(d, 6.6, 7.2); line = ramp(d, 10.4, 10.9) * (1 - ramp(d, 12.6, 13.1)); wob = 1 - ramp(mid + .4 * small, .9, 1.25); s.tint(rgb(0x8a2c20), stripe * wob, None); s.tint(rgb(0x8a2c20), line * wob, None); s.H += .05 * (stripe + line)
    # Road grime from the rim upwards, scuffs behind and on top, chips down to the grey ground coat
    rim = ramp(th, 1.75, 2.35); s.tint((.16, .13, .11), np.clip(rim * (.36 + .13 * mid + .08 * small) + .05 * ramp(big + .4 * mid, -.2, 1.8), 0, .8)); s.R += .22 * rim
    chip = ramp(mid * .5 + small * .22 + .16 * rim + .05 * np.exp(-((th - .55) / .3) ** 2) * (y > 0), .99, 1.05); s.tint((.23, .235, .24), chip); s.H -= .22 * chip; s.R += .20 * chip; scratches(s, s.all, 260, 22, .9, 31, True, 3.); scratches(s, (slice(560, 800), slice(380, 700)), 160, 40, 1., 32, True, .35); s.save('helmet', lean=.8)


def webbing():
    """Round the strap: outer face u 0 .. 0.46, inner 0.5 .. 0.96. Along it 64 mm, then again."""
    w, h = 256, 512; s = Sheet(w, h, 8000, 41); s.mm = .125; yy, xx = np.indices((h, w), dtype=f32); v = yy / h * 64.; u = xx / w; face = (u % .5) / .46; mm = face * 44.; rib = np.abs(np.sin(np.pi * (v / 2. + .5 * (np.floor(mm / 5.5) % 2)))) ** .7; yarn = np.abs(np.sin(np.pi * mm / 1.1)); s.H[:] = .34 * rib + .12 * yarn; tile = lambda a: (a + np.roll(a, h // 2, 0)) * .6; n = tile(s.n.fbm((h, w), 40, n=4)); s.C[:] = rgb(0x3b3833) * (.62 + .42 * rib + .12 * yarn + .14 * n)[..., None]; s.R[:] = .78; s.A[:] = .6 + .4 * rib; e = np.minimum(mm, 44 - mm); s.tint(rgb(0x7d766a), np.exp(-(e / 1.1) ** 2) * np.clip(.6 + .5 * n, 0, 1) * .55)
    for off in (4.2,): s.stitch(np.abs(e), v, off, rgb(0x9d8e70), None, 64 / 14, .55)
    s.save('webbing')


if __name__ == '__main__': t0 = time.time(); [f() for f in (metal, helmet, webbing) if len(sys.argv) < 2 or f.__name__ in sys.argv]; print(f'{time.time() - t0:.0f} s')
