"""Compare the same bench run at each revision with a field recording.
No playback, no shipped audio. Use before.wav and after.wav from bench.mjs.
"""
import os
for key in ('OPENBLAS_NUM_THREADS', 'OMP_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ[key] = '1'
import sys
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt

base = Path('out/S1/G0')
sources = [('Bell 206 / CC0', 'out/downloads/S1-425480/425480.mp3', 108)]
sources += [(name, base / (name + '.wav'), 0) for name in (sys.argv[1:] or ['before', 'after'])]
fig, axes = plt.subplots(len(sources), 2, figsize=(13, 3.1 * len(sources)), squeeze=False, width_ratios=(2, 1))
def db(x):
    return 10 * np.log10(1e-16 + np.maximum(0, x))

bands = [24, 90, 220, 480, 900, 1800, 3600, 7200, 14400]
print('Hz', bands, ' | median local tone prominence / left-right correlation / level swing (50 ms, P95-P05)')
for row, (name, path, start) in enumerate(sources):
    with sf.SoundFile(path) as file:
        sr = file.samplerate
        file.seek(start * sr)
        x = file.read(sr * 10)
    x /= np.sqrt(np.mean(x ** 2))
    mono = x.mean(axis=1)
    f, t, p = signal.spectrogram(mono, sr, window='hann', nperseg=2048, noverlap=1808, scaling='spectrum')
    ax, level = axes[row]
    bins = np.geomspace(65, 14500, 320)
    img = db(p[np.round(bins * 2048 / sr).astype(int)])
    ax.imshow(img, origin='lower', extent=(0, 10, 0, len(bins)), aspect='auto', vmin=-64, vmax=-10, cmap='inferno')
    ticks = np.array([80, 160, 320, 640, 1250, 2500, 5000, 10000])
    ax.set_yticks(np.interp(ticks, bins, np.arange(len(bins))), ticks)
    ax.set_title(name + '   /   matched RMS, 2048 Hann, 5 ms hop')
    ax.set_ylabel('Hz')
    for a, b, label in [(24, 480, 'body'), (480, 1800, 'shaft'), (1800, 7200, 'air')]:
        level.plot(t, db(p[(f >= a) & (f < b)].sum(axis=0)), label=label, lw=.85)
    level.legend(loc='lower right', fontsize=8)
    level.set_xlim(0, 10)
    level.set_ylim(-50, 12)
    level.set_ylabel('relative dB')
    level.grid(alpha=.26)
    level.set_title('Energy against time')
    for left, right in ([(0, 2), (8, 10)] if start else [(.6, 1.6), (2.7, 4.7)]):
        y = x[int(sr*left):int(sr*right)]
        hz, spectrum = signal.welch(y, sr, nperseg=8192, axis=0)
        z = spectrum.sum(axis=1)
        power = np.array([z[(hz >= a) & (hz < b)].sum() for a, b in zip(bands, bands[1:])])
        bw = p[(f >= 500) & (f < 1800)][:, (t >= left) & (t < right)]
        ratio = np.median(db(bw.max(axis=0) / np.median(bw, axis=0)))
        rms = db((y[:len(y)//2400*2400].reshape(-1, 4800)**2).mean(axis=1))
        print('%16s %.1f..%.1f' % (name, left, right), np.round(db(power / z.sum()), 1),
              ' | %.1f dB / %.2f / %.1f dB' % (ratio, np.corrcoef(y.T)[0, 1], np.ptp(np.percentile(rms, [5, 95]))))
for ax in axes[-1]: ax.set_xlabel('seconds')
fig.tight_layout()
fig.savefig(base / (sources[-1][0] + '-compare.png'), dpi=114)
