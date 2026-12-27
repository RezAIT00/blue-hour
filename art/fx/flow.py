"""Read a quarter-speed 16:9 splash1 or drift clip at 720p analysis scale and estimate radial movement of local glints."""
import cv2
import numpy as np
import sys
from pathlib import Path

cv2.setNumThreads(1)
film = cv2.VideoCapture(sys.argv[1])
if not film.isOpened():
    raise SystemExit('Expected path to a local splash1 or drift MP4')
if Path(sys.argv[1]).stem.startswith('drift-'):
    region = np.s_[496:690, 315:921]
    cx, cy, rx, ry = 612., 579., 264., 70.
else:
    region = np.s_[294:595, 138:1071]
    cx, cy, rx, ry = 576., 427., 410., 130.
y, x = np.mgrid[region]
x, y = (x - cx) / rx, (y - cy) / ry
rho = np.hypot(x, y)
annulus = (rho > .34) & (rho < .92)
times, motion, coverage, steps, last, n = [], [], [], [], None, 0
while True:
    ok, frame = film.read()
    if not ok:
        break
    if frame.shape[:2] == (1080, 1920):
        frame = cv2.resize(frame, (1280, 720), interpolation=cv2.INTER_AREA)
    assert frame.shape[:2] == (720, 1280)
    grey = cv2.cvtColor(frame[region], cv2.COLOR_BGR2GRAY)
    grain = grey.astype('float32') - cv2.GaussianBlur(grey, (0, 0), 3.5)
    detail = np.clip(grain * 4 + 127, 0, 255).astype('uint8')
    mask = annulus & (grain > 12.)
    coverage.append(mask.sum() / annulus.sum())
    if last is not None:
        flow = cv2.calcOpticalFlowFarneback(last, detail, None, .5, 3, 17, 3, 5, 1.2, 0)
        ux, uy = flow[:, :, 0], flow[:, :, 1] * (rx / ry)
        radial = ((ux * x + uy * y) / np.maximum(.1, rho))[mask]
        motion.append(np.median(radial))
        times.append((radial > 0).mean())
        steps.append(cv2.absdiff(detail, last)[annulus].mean())
    last = detail
    n += 1
film.release()
if n < 2:
    raise SystemExit('No motion frames')
print(sys.argv[1], n, 'decoded frames')
for name, values in [('outward fraction', times), ('outward px/frame', motion), ('bright grain fraction',coverage), ('frame difference',steps)]:
    print(name, 'p10 p50 p90', np.percentile(values, [10, 50, 90]).round(3))
