"""Belgian block of Greene Street as a tile of 2.56 m: 20 rows across the road, stones 19 to 34 cm long, worn round, no two alike.
Everything is made from numbers here, nothing from a photograph. python art/street/setts.py -> out/O3/tex/setts_{c,n,orm,h}.png, then packs to public/street. Owner: O3."""
import os, subprocess, sys
import numpy as np
from PIL import Image
N, SIZE, ROWS = 2048, 2.56, 20; rng = np.random.default_rng(1872)
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); out = os.path.join(root, 'out/O3/tex'); os.makedirs(out, exist_ok=True)

def noise(beta, lo=1, hi=N, seed=0):
    """Tileable noise with a falling spectrum, 0 mean, spread 1."""
    r = np.random.default_rng(seed); f = np.fft.rfft2(r.standard_normal((N, N))); k = np.hypot(np.fft.fftfreq(N)[:, None] * N, np.fft.rfftfreq(N)[None] * N); k[0, 0] = 1
    f *= k ** (-beta / 2) * (k >= lo) * (k <= hi); f[0, 0] = 0; a = np.fft.irfft2(f, (N, N)); return (a / a.std()).astype(np.float32)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
Y, X = np.meshgrid((np.arange(N) + 0.5) / N * SIZE, (np.arange(N) + 0.5) / N * SIZE, indexing='ij')
wx, wy = noise(3.2, 2, 40, 1) * 0.006, noise(3.2, 2, 40, 2) * 0.006          # the laying was never straight
fx, fy = noise(2.2, 24, 260, 3) * 0.0022, noise(2.2, 24, 260, 4) * 0.0022      # broken edges
x, y = X + wx + fx, (Y + wy + fy) % SIZE
edges = np.cumsum(np.r_[0, (lambda w: w / w.sum() * SIZE)(rng.uniform(0.108, 0.146, ROWS))]); row = np.clip(np.searchsorted(edges, y.ravel(), side='right').reshape(N, N) - 1, 0, ROWS - 1)
dist = np.zeros((N, N), np.float32); top = np.zeros((N, N), np.float32); ident = np.zeros((N, N), np.int32); u = np.zeros((N, N), np.float32); v = np.zeros((N, N), np.float32); count = 0
info = []
for r in range(ROWS):
    lens = [];
    while sum(lens) < SIZE - 0.2: lens.append(rng.uniform(0.19, 0.34) if rng.random() > 0.12 else rng.uniform(0.12, 0.18))
    lens = np.array(lens) / sum(lens) * SIZE; cuts = np.cumsum(np.r_[0, lens]); shift = rng.uniform(0, SIZE); m = row == r; xs = (x[m] + shift) % SIZE; c = np.clip(np.searchsorted(cuts, xs, side='right') - 1, 0, len(lens) - 1)
    h = edges[r + 1] - edges[r]; gap = rng.uniform(0.004, 0.010, len(lens))[c]; hx, hy = lens[c] / 2 - gap, h / 2 - rng.uniform(0.004, 0.009, len(lens))[c]
    px, py = xs - (cuts[c] + lens[c] / 2), y[m] - (edges[r] + h / 2); skew = rng.uniform(-0.05, 0.05, len(lens))[c]; py = py + px * skew; rad = rng.uniform(0.014, 0.034, len(lens))[c]
    qx, qy = np.abs(px) - (hx - rad), np.abs(py) - (hy - rad); d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad
    dist[m] = d; ident[m] = count + c; u[m] = px / hx; v[m] = py / hy; count += len(lens)
g = np.random.default_rng(7); level, tx, ty, dome = g.normal(0, 1, count), g.normal(0, 1, count), g.normal(0, 1, count), g.uniform(0.5, 1.4, count)
inside = smooth(0.0, 0.021, -dist)                                             # worn shoulder of 2 cm
grain, pits, wide = noise(1.3, 60, 1024, 5), noise(1.9, 12, 160, 6), noise(2.6, 1, 6, 8)
# millimetres above the mortar bed
mm = inside * (15 + 2.2 * level[ident] + 1.5 * tx[ident] * u + 1.3 * ty[ident] * v - dome[ident] * 2.2 * (np.clip(np.abs(u), 0, 1) ** 2.4 + np.clip(np.abs(v), 0, 1) ** 2.4) + pits * 0.55 + grain * 0.16 - 0.9 * smooth(0.9, 2.2, noise(2.0, 30, 200, 9))) + (1 - inside) * (2.0 + 1.0 * noise(1.6, 20, 500, 10)) + wide * 1.1
px_mm = SIZE * 1000 / N; gx = (np.roll(mm, -1, 1) - np.roll(mm, 1, 1)) / (2 * px_mm); gy = (np.roll(mm, -1, 0) - np.roll(mm, 1, 0)) / (2 * px_mm)
n = np.stack([-gx, -gy, np.ones_like(gx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True)                # row 0 is v = 0: v grows with the rows, and green leans towards growing v
def blur(a, s):
    f = np.fft.rfft2(a); k2 = (np.fft.fftfreq(N)[:, None] ** 2 + np.fft.rfftfreq(N)[None] ** 2); return np.fft.irfft2(f * np.exp(-2 * (np.pi * s) ** 2 * k2), (N, N))
occ = np.clip(1 - np.clip(blur(mm, 9) - mm, 0, 12) / 11 - np.clip(blur(mm, 26) - mm, 0, 12) / 26, 0.18, 1)
base = np.array([[0.215, 0.212, 0.208], [0.165, 0.168, 0.176], [0.245, 0.222, 0.196], [0.19, 0.176, 0.168], [0.14, 0.142, 0.15], [0.235, 0.236, 0.236]]); pick = g.choice(6, count, p=[0.3, 0.24, 0.12, 0.12, 0.12, 0.1]); tone = g.uniform(0.82, 1.18, count)
speck = noise(0.6, 200, 1024, 11); col = base[pick][ident] * (tone[ident] * (1 + 0.10 * pits + 0.13 * speck * (np.abs(speck) > 0.7) + 0.05 * grain))[..., None]
col *= (0.80 + 0.2 * smooth(0.004, 0.03, -dist))[..., None]                      # dirt keeps to the edge
joint = np.array([0.062, 0.057, 0.050]) * (1 + 0.25 * noise(1.2, 40, 900, 12))[..., None]; col = joint * (1 - inside[..., None]) + col * inside[..., None]
rough = np.clip(0.62 - 0.14 * smooth(8, 17, mm) + 0.08 * grain + 0.05 * pits + 0.25 * (1 - inside), 0.2, 1)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - 0.055)
save = lambda a, name: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, name + '.png'))
save(srgb(col), 'setts_c'); save(n * 0.5 + 0.5, 'setts_n'); save(np.stack([occ, rough, np.zeros_like(occ)], 2), 'setts_orm')
hh = np.clip((mm + 2) / 22, 0, 1); save(np.repeat(hh[..., None], 3, 2), 'setts_h'); print('stones', count, 'height %.2f..%.2f, median %.2f' % (*np.percentile(hh, [1, 99]), np.median(hh)))
if '--pack' in sys.argv:
    for k, preset, big, rdo in [('c', 'color-hero', 2048, 3), ('n', 'normal', 2048, 2), ('orm', 'orm', 1024, 3), ('h', 'orm', 1024, 3)]:
        for tag, size in [('', 512 if k != 'n' else 1024), ('.4k', big)]:
            f = os.path.join(root, f'public/street/setts_{k}{tag}.ktx2'); subprocess.run(['node', os.path.join(root, 'tools/ktx.mjs'), '--preset', preset, '--rdo', str(rdo), '--size', str(size), '--out', f, os.path.join(out, f'setts_{k}.png')], check=True, stdout=subprocess.DEVNULL); print(os.path.basename(f), os.path.getsize(f) // 1000, 'kB')
