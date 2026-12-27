"""Brick wall as a tile of 1.6256 m: 24 courses of 67.7 mm, bricks 203 x 57 mm, every sixth course headers, joints of 8 to 11 mm set back 3 to 6 mm.
The colour is a tone around 1, the wall itself gives the paint or the brick red. Everything is made from numbers here, nothing from a photograph.
python art/street/bricks.py [--pack] -> out/O3/tex/bricks_{c,n,orm}.png, then public/street. Owner: O3."""
import os, subprocess, sys
import numpy as np
from PIL import Image
N, SIZE, ROWS, LONG = 1024, 1.6256, 24, 0.2032
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); out = os.path.join(root, 'out/O3/tex'); os.makedirs(out, exist_ok=True)
def noise(beta, lo=1, hi=N, seed=0):
    r = np.random.default_rng(seed); f = np.fft.rfft2(r.standard_normal((N, N))); k = np.hypot(np.fft.fftfreq(N)[:, None] * N, np.fft.rfftfreq(N)[None] * N); k[0, 0] = 1
    f *= k ** (-beta / 2) * (k >= lo) * (k <= hi); f[0, 0] = 0; a = np.fft.irfft2(f, (N, N)); return (a / a.std()).astype(np.float32)
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
Y, X = np.meshgrid((np.arange(N) + 0.5) / N * SIZE, (np.arange(N) + 0.5) / N * SIZE, indexing='ij')
x, y = X + noise(2.4, 8, 200, 1) * 0.0011, (Y + noise(2.4, 8, 200, 2) * 0.0009 + noise(3, 1, 6, 3) * 0.0015) % SIZE
high = SIZE / ROWS; row = np.clip((y // high).astype(int), 0, ROWS - 1); head = row % 6 == 5; long = np.where(head, LONG / 2, LONG)
xs = (x + np.where(head, LONG / 4, (row % 2) * LONG / 2)) % SIZE; c = (xs // long).astype(int); ident = row * 16 + c
g = np.random.default_rng(1859); n = ROWS * 16; pick = lambda a, b: g.uniform(a, b, n)[ident]
px, py = xs - (c + 0.5) * long, y - (row + 0.5) * high; hx, hy, rad = long / 2 - pick(0.0038, 0.0056), high / 2 - pick(0.0038, 0.0056), pick(0.002, 0.006)
qx, qy = np.abs(px) - (hx - rad), np.abs(py) - (hy - rad); d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad
inside = smooth(0.0, 0.0035, -d); fine, pits, wide = noise(1.0, 60, 512, 5), noise(1.9, 12, 160, 6), noise(2.4, 1, 8, 7)
mm = inside * (4.6 + pick(-0.9, 0.9) + 0.5 * pits + 0.22 * fine - 1.2 * smooth(1.6, 2.4, noise(1.8, 20, 200, 9))) + (1 - inside) * (0.6 + 0.35 * noise(1.4, 20, 400, 10))
s = SIZE * 1000 / N; gx = (np.roll(mm, -1, 1) - np.roll(mm, 1, 1)) / (2 * s); gy = (np.roll(mm, -1, 0) - np.roll(mm, 1, 0)) / (2 * s)
nor = np.stack([-gx, -gy, np.ones_like(gx)], 2); nor /= np.linalg.norm(nor, axis=2, keepdims=True)
tone = np.clip(g.normal(0.86, 0.11, n), 0.52, 1.1)[ident]; warm = g.normal(0, 0.045, n)[ident]; col = (tone * (1 + 0.06 * pits + 0.05 * fine))[..., None] * np.stack([1 + warm, np.ones_like(warm), 1 - warm], 2)
joint = 0.62 * (1 + 0.12 * noise(1.2, 30, 500, 12)) - 0.1 * smooth(0, 1.5, wide); col = joint[..., None] * (1 - inside[..., None]) + col * inside[..., None]
occ = np.clip(0.55 + 0.45 * inside + 0.04 * pits, 0, 1); rough = np.clip(0.84 + 0.05 * fine + 0.06 * (1 - inside), 0, 1)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - 0.055)
save = lambda a, name: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, name + '.png'))
save(srgb(col), 'bricks_c'); save(nor * 0.5 + 0.5, 'bricks_n'); save(np.stack([occ, rough, np.zeros_like(occ)], 2), 'bricks_orm'); print('relief %.1f..%.1f mm' % (mm.min(), mm.max()), 'tone %.2f' % col.mean())
if '--pack' in sys.argv:
    # The start brings half the side, the full one (.4k) follows by itself.
    for k, preset, size, rdo, tag in [('c', 'color-hero', 512, 3, ''), ('n', 'normal', 512, 2, ''), ('orm', 'orm', 256, 3, ''), ('c', 'color-hero', 1024, 3, '.4k'), ('n', 'normal', 1024, 2, '.4k'), ('orm', 'orm', 512, 3, '.4k')]:
        f = os.path.join(root, f'public/street/bricks_{k}{tag}.ktx2'); subprocess.run(['node', os.path.join(root, 'tools/ktx.mjs'), '--preset', preset, '--rdo', str(rdo), '--size', str(size), '--out', f, os.path.join(out, f'bricks_{k}.png')], check=True, stdout=subprocess.DEVNULL); print(os.path.basename(f), os.path.getsize(f) // 1000, 'kB')
