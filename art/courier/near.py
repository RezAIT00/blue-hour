"""Cuts her out of film frames for judging: python near.py <frames dir> <out png> first last step [cx cy w h] [columns]"""
import sys
from PIL import Image
d, o, a, b, s = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:6]); cx, cy, w, h = map(int, sys.argv[6:10]) if len(sys.argv) > 9 else (480, 300, 300, 400); c = int(sys.argv[10]) if len(sys.argv) > 10 else 8
n = list(range(a, b, s)); W, H = int(w * .95), int(h * .95); S = Image.new('RGB', (c * (W + 4), -(-len(n) // c) * (H + 4)))
for k, i in enumerate(n): S.paste(Image.open(f'{d}/{i:05d}.jpg').crop((cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)).resize((W, H), 3), (k % c * (W + 4), k // c * (H + 4)))
S.save(o); print(S.size)
