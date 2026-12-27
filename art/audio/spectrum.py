"""Compare mono stems at a stacked drone gate and the 3 workshop kits."""
import os
for key in ('OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'OMP_NUM_THREADS'):
    os.environ[key] = '1'
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import spectrogram, welch
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import json

p = Path('out/S1/G1')
def mono(stem):
    a,sr = sf.read(p/(stem+'.wav'))
    assert sr == 48000
    return a.mean(axis=1)

fig, axes = plt.subplots(4, 1, figsize=(12,9), layout='constrained', height_ratios=[1,1,1,1.3])
start, end = 11, 17
axes[0].set_title('BLUE HOUR   /   Centre channel at the first stacked drone gate', loc='left')
for ax,stem in zip(axes, ('turbine','hazards','music')):
    a = mono('run.'+stem)[start*48000:end*48000]
    f,t,b = spectrogram(a, 48000, 'hann', 2048, 1792, scaling='spectrum')
    use = (f>0)&(f<5200)
    ax.pcolormesh(t+start, f[use], 10*np.log10(b[use]+1e-13), shading='auto',
        cmap='magma', vmin=-78, vmax=-31, rasterized=True)
    ax.set_yscale('log')
    ax.set_yticks([100,500,1000,3000], labels=['100','500','1k','3k'])
    ax.set_ylim(39,5000)
    ax.set_ylabel(stem.capitalize()+'  /  Hz')
    for w in json.loads((p/'run.levels.json').read_text())['warnings']:
        if w['kind'] == 'drone' and start < w['at'] < end:
            ax.axvline(w['at']-w['advance'], color='#76e8ff', ls='--', lw=.8)
axes[2].set_xlabel('Run time (s)    ·    dashed lines mark first rotor attacks    ·    −78 to −31 dBFS / bin')
report = {}
for i,label in enumerate(['Halloran No. 1', 'Heavy', 'Light']):
    a = mono('kit'+str(i))
    f,b = welch(a, 48000, nperseg=32768)
    edges = np.geomspace(35,12000,45)
    band = np.histogram(f, bins=edges, weights=b)[0]
    axes[3].semilogx(np.sqrt(edges[1:]*edges[:-1]),10*np.log10(band/b.sum()+1e-11),label=label)
    report[label] = {
        'shareBelow150Hz': round(float(b[f<150].sum()/b.sum()),3),
        'shareAbove2kHz': round(float(b[f>2000].sum()/b.sum()),4),
    }
axes[3].set_xlim(35,12000)
axes[3].grid(alpha=.24)
axes[3].set_xlabel('Same 10 s of throttle, different hardware  /  frequency (Hz)')
axes[3].set_ylabel('Relative power (dB)')
axes[3].legend(loc='lower left',ncols=3)
fig.savefig(p/'spectra.png',dpi=105)
(p/'spectra.json').write_text(json.dumps(report,indent=2))
print(report)
