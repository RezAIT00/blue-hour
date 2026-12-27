"""Pavement glass of Greene Street as a picture of 2.56 x 2.56 m: eight cast iron panels of 1.28 x 0.64 m that once gave light to the cellars. Left column round lenses, right column square ones.
Every lens leans, is worn and tinted in its own way; some are cracked, some filled with cement, some gone. Everything is made from numbers here, nothing from a photograph.
python art/street/vault.py [--pack | --encode] -> out/O3/tex/vault_{c,n,orm,h}.png, src/world/street/vault.json (where a whole lens sits, for the light from below), public/street/vault_*. Owner: O3."""
import json, os, subprocess, sys
import numpy as np
from PIL import Image
N, SIZE, W, D = 2048, 2.56, 1.28, 0.64; MM = SIZE * 1000 / N
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); out = os.path.join(root, 'out/O3/tex'); os.makedirs(out, exist_ok=True)

def pack():
    """The four pictures for the card, small ones for the start and large ones after it, all eight at once."""
    jobs = [subprocess.Popen(['node', os.path.join(root, 'tools/ktx.mjs'), '--preset', preset, '--rdo', '3', '--size', str(size), '--out', os.path.join(root, f'public/street/vault_{k}{tag}.ktx2'), os.path.join(out, f'vault_{k}.png')], stdout=subprocess.DEVNULL)
            for k, preset, big in [('c', 'color-hero', 2048), ('n', 'normal', 2048), ('orm', 'orm', 1024), ('h', 'orm', 1024)] for tag, size in [('', 512), ('.4k', big)]]
    assert not any([j.wait() for j in jobs])
if '--encode' in sys.argv: pack(); sys.exit()                                   # only that, from the .png of the last run

def noise(beta, lo=1, hi=N, seed=0):
    """Tileable noise with a falling spectrum, 0 mean, spread 1."""
    r = np.random.default_rng(seed); f = np.fft.rfft2(r.standard_normal((N, N))); k = np.hypot(np.fft.fftfreq(N)[:, None] * N, np.fft.rfftfreq(N)[None] * N); k[0, 0] = 1
    f *= k ** (-beta / 2) * (k >= lo) * (k <= hi); f[0, 0] = 0; a = np.fft.irfft2(f, (N, N)); return (a / a.std()).astype(np.float32)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, k: a * (1 - k) + b * k
Y, X = np.meshgrid((np.arange(N) + 0.5) / N * SIZE, (np.arange(N) + 0.5) / N * SIZE, indexing='ij')
grain, pits, blotch, scratch = noise(0.9, 120, 1024, 1), noise(1.8, 30, 300, 2), noise(2.4, 3, 40, 3), noise(1.2, 8, 700, 4)

# Iron: a web with a raised rim round each panel, two ribs across it, studs against slipping between the lenses. Millimetres.
col, row = np.floor(X / W).astype(int), np.floor(Y / D).astype(int); px, py = X - col * W, Y - row * D
edge = np.minimum(np.minimum(px, W - px), np.minimum(py, D - py))
rim = smooth(0.004, 0.007, edge) * (1 - smooth(0.026, 0.031, edge))
mm = 4.0 + 3.2 * rim - 9 * (1 - smooth(0.0015, 0.0035, edge)) + 0.30 * pits + 0.10 * grain
kind = np.zeros((N, N), np.uint8)                                              # 0 iron, 1 glass, 2 cement, 3 a hole full of dirt
tint = np.zeros((N, N, 3), np.float32); crack = np.zeros((N, N), np.float32); inner = np.zeros((N, N), np.float32); sheen = np.zeros((N, N), np.float32); lenses = []
#: How the eight panels have fared: share of lenses filled with cement, gone, cracked, violet with age.
FATE = {(0, 0): (0.02, 0.01, 0.08, 0.12), (1, 0): (0.16, 0.05, 0.16, 0.25), (2, 0): (0.05, 0.02, 0.22, 0.6), (3, 0): (0.30, 0.10, 0.14, 0.1),
        (0, 1): (0.03, 0.02, 0.10, 0.2), (1, 1): (0.12, 0.04, 0.20, 0.55), (2, 1): (0.34, 0.07, 0.10, 0.1), (3, 1): (0.05, 0.03, 0.14, 0.15)}
GLASS = [(0.105, 0.118, 0.112), (0.085, 0.105, 0.092), (0.135, 0.138, 0.128), (0.095, 0.105, 0.118)]; VIOLET = [(0.128, 0.105, 0.142), (0.104, 0.086, 0.116), (0.150, 0.130, 0.160)]
g = np.random.default_rng(1871)
for (r, c), (cement, gone, broken, violet) in FATE.items():
    square = c == 1; nx, ny = (15, 7) if square else (13, 6); sx, sy = (W - 0.075) / nx, (D - 0.075) / ny; half = 0.0285 if square else 0.0355; found = []
    # Cement comes in patches: whoever mends one lens fills its neighbour too.
    seeds = [(g.uniform(0, nx), g.uniform(0, ny)) for _ in range(3)]
    order = sorted(((min(np.hypot(i - a, (j - b) * 1.2) for a, b in seeds) + g.uniform(0, 3.2), i, j) for i in range(nx) for j in range(ny))); filled = {(i, j) for _, i, j in order[:round(cement * nx * ny)]}
    for j in range(ny):
        for i in range(nx):
            shift = 0.25 * sx * (1 if j % 2 else -1) if not square else 0; u, v = 0.0375 + (i + 0.5) * sx + shift * 0.6, 0.0375 + (j + 0.5) * sy
            cx, cy = c * W + u, r * D + v; x0, x1, y0, y1 = [int(q / SIZE * N) for q in (cx - sx * 0.62, cx + sx * 0.62, cy - sy * 0.62, cy + sy * 0.62)]; w = np.s_[max(0, y0):y1 + 1, max(0, x0):x1 + 1]
            dx, dy = X[w] - cx, Y[w] - cy
            if square: q = np.stack([np.abs(dx), np.abs(dy)]) - (half - 0.007); d = np.hypot(*np.maximum(q, 0)) + np.minimum(q.max(0), 0) - 0.007
            else: d = np.hypot(dx, dy) - half
            d = d + 0.0004 * pits[w]; what = 2 if (i, j) in filled else 3 if g.random() < gone else 1
            # The collar it sits in, the seam of putty, what is inside.
            h = mm[w] + 1.5 * smooth(0.0075, 0.0055, d) * smooth(-0.001, 0.0008, d); mm[w] = h; seat = smooth(0.0006, -0.0008, d); seam = smooth(-0.0042, -0.0022, d) * seat
            lean = g.normal(0, 0.020, 2); worn = g.uniform(0.6, 2.6); level = g.normal(4.4, 0.5); inside = smooth(-0.0012, -0.003, d); k = inside > 0.5
            if what == 1:
                dome = level + worn * (1 - (np.clip(d / half + 1, 0, 1)) ** 2.6) + 1000 * (lean[0] * dx + lean[1] * dy) + 0.05 * scratch[w]
                if g.random() < broken:
                    # One long crack and a branch: the pieces have settled each by itself.
                    a = g.uniform(0, np.pi); off = g.uniform(-0.3, 0.3) * half; line = np.cos(a) * dx + np.sin(a) * dy - off + 0.0022 * blotch[w] + 0.0006 * scratch[w]; b = a + g.uniform(0.7, 1.4); branch = np.cos(b) * dx + np.sin(b) * dy + 0.0016 * pits[w]
                    dome = dome + np.where(line > 0, g.uniform(-0.9, 0.3) + 1000 * g.normal(0, 0.03) * dy, 0); near = np.maximum(smooth(0.0014, 0.0003, np.abs(line)), smooth(0.0011, 0.0002, np.abs(branch)) * (line > 0))
                    dome = dome - 1.4 * near; crack[w] = np.maximum(crack[w], near * inside)
                hue = np.array((VIOLET if g.random() < violet else GLASS)[g.integers(0, 3)]) * g.uniform(0.7, 1.35); found.append((round(float(u), 4), round(float(v), 4)))
            elif what == 2: dome = 4.3 + g.normal(0, 0.6) + 0.8 * pits[w] + 0.35 * grain[w]; hue = np.array((0.185, 0.175, 0.158)) * g.uniform(0.7, 1.15)
            else: dome = -2.5 + 1.3 * pits[w]; hue = np.array((0.030, 0.026, 0.021))
            mm[w] = mix(mm[w], dome, seat) - 2.6 * seam; kind[w] = np.where(k, what, kind[w]); tint[w] = np.where(k[..., None], hue, tint[w]); inner[w] = np.maximum(inner[w], np.where(k, np.clip(-d / half, 0, 1), 0)); sheen[w] = np.where(k, g.uniform(0, 1), sheen[w])
            # A stud in the middle of four lenses.
            if i < nx - 1 and j < ny - 1:
                sxx, syy = cx + sx / 2 - shift * 0.6, cy + sy / 2; e = smooth(0.0062, 0.0045, np.hypot(X[w] - sxx, Y[w] - syy)); mm[w] = mm[w] + 2.0 * e * (kind[w] == 0)
    lenses.append(dict(row=r, col=c, half=half, square=square, at=found))
gx = (np.roll(mm, -1, 1) - np.roll(mm, 1, 1)) / (2 * MM); gy = (np.roll(mm, -1, 0) - np.roll(mm, 1, 0)) / (2 * MM); n = np.stack([-gx, -gy, np.ones_like(gx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)
def blur(a, s):
    f = np.fft.rfft2(a); k2 = (np.fft.fftfreq(N)[:, None] ** 2 + np.fft.rfftfreq(N)[None] ** 2); return np.fft.irfft2(f * np.exp(-2 * (np.pi * s) ** 2 * k2), (N, N))
low = blur(mm, 7) - mm; occ = np.clip(1 - np.clip(low, 0, 6) / 6.5 - np.clip(blur(mm, 20) - mm, 0, 6) / 14, 0.12, 1)
# Dirt lies where feet do not reach: along the rim, in the corners between the collars.
dirt = np.clip(0.75 * smooth(0.4, 2.2, low) + 0.65 * (1 - smooth(0.02, 0.075, edge)) * smooth(-0.8, 1.0, blotch) + 0.35 * smooth(0.6, 1.9, blotch), 0, 1)
iron = np.array([0.055, 0.053, 0.053]) * (1 + 0.16 * pits + 0.1 * grain)[..., None]; rust = np.array([0.115, 0.058, 0.030]) * (1 + 0.25 * pits)[..., None]
bare = smooth(1.0, 3.6, mm - blur(mm, 16)); c = mix(iron, rust, (0.55 * smooth(0.3, 1.7, noise(2.2, 10, 200, 9)))[..., None]); c = mix(c, np.array([0.105, 0.102, 0.100]), (0.55 * bare)[..., None])
glass = tint * (0.72 + 0.4 * inner[..., None] ** 0.7) * (1 + 0.10 * blotch + 0.05 * scratch)[..., None]; glass = mix(glass, np.array([0.26, 0.26, 0.25]), (0.5 * crack)[..., None]); c = np.where((kind == 1)[..., None], glass, c)
c = np.where((kind == 2)[..., None], tint * (1 + 0.14 * pits + 0.10 * grain)[..., None], c); c = np.where((kind == 3)[..., None], tint * (1 + 0.2 * pits)[..., None], c)
c = mix(c, np.array([0.046, 0.039, 0.031]), (dirt * np.where(kind == 1, 0.55, 0.8))[..., None])
rough = np.where(kind == 1, 0.16 + 0.22 * sheen + 0.10 * np.abs(scratch) + 0.4 * dirt, np.where(kind == 2, 0.85, 0.62 - 0.2 * bare + 0.3 * dirt)); h = np.clip((mm + 5) / 16, 0, 1)
srgb = lambda q: np.where(q <= 0.0031308, q * 12.92, 1.055 * np.clip(q, 1e-6, None) ** (1 / 2.4) - 0.055)
save = lambda a, name: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, name + '.png'))
save(srgb(c), 'vault_c'); save(n * 0.5 + 0.5, 'vault_n'); save(np.stack([occ, np.clip(rough, 0.08, 1), np.zeros_like(occ)], 2), 'vault_orm'); save(np.repeat(h[..., None], 3, 2), 'vault_h')
json.dump(lenses, open(os.path.join(root, 'src/world/street/vault.json'), 'w', newline='\n'), separators=(',', ':'))
print('lenses', [len(q['at']) for q in lenses], 'heights: iron %.2f, glass %.2f, cement %.2f, hole %.2f' % tuple(float(np.median(h[kind == k])) for k in range(4)))
if '--pack' in sys.argv: pack()
