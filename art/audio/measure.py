"""Measure delivery WAVs, including additive stems and actual landing onsets."""
import os
for key in ('OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'OMP_NUM_THREADS'):
    os.environ[key] = '1'
from pathlib import Path
import json
import subprocess
import sys
import numpy as np
from scipy import signal
import soundfile as sf

name = Path(sys.argv[1] if len(sys.argv) > 1 else 'out/S1/G1/run.wav')
take = json.loads(Path(sys.argv[2] if len(sys.argv) > 2 else 'out/S1/G1/take.json').read_text())
sr = 48000
def db(x):
    return round(float(20 * np.log10(max(x, 1e-12))), 2)

def load(path):
    x, rate = sf.read(path)
    assert rate == sr and x.shape == (round(len(take['frames']) * sr / take['fps']), 2) and np.isfinite(x).all()
    return x

def meter(path):
    p = subprocess.run(['ffmpeg', '-nostdin', '-hide_banner', '-threads', '1', '-filter_threads', '1',
        '-i', str(path), '-af', 'loudnorm=I=-18:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'],
        check=True, capture_output=True, text=True)
    m = json.loads(p.stderr[p.stderr.rindex('{'):p.stderr.rindex('}') + 1])
    return { 'LUFS': float(m['input_i']), 'dBTP': float(m['input_tp']), 'LU': float(m['input_lra']) }

def rms(x):
    return np.sqrt(np.mean(x ** 2))

mix = load(name)
report = { 'samples': len(mix), 'rate': sr, 'mix': meter(name) }
assert report['mix']['dBTP'] <= -1
total = np.zeros_like(mix)
channels = {}
for stem in ['turbine', 'space', 'street', 'steps', 'music', 'hazards', 'pickups']:
    path = name.with_name(name.stem + '.' + stem + '.wav')
    channels[stem] = x = load(path)
    total += x
    report[stem] = meter(path)
    assert report[stem]['dBTP'] <= -1
report['maxReconstructionError'] = float(np.max(np.abs(total - mix)))
assert report['maxReconstructionError'] < 5e-7
report['peak8x'] = max(db(np.max(np.abs(signal.resample_poly(c, 8, 1, window=('kaiser', 11)))) ) for c in mix.T)
assert report['peak8x'] <= -1

# In this real-time check fixture every frame is centred between the ticks
# that bracket it. Film cuts have their own preroll and event remapping.
onsets = []
for event in take['events']:
    if event['type'] not in ('landed', 'footContact'):
        continue
    times = [f['time'] for f in take['frames']]
    i = round(sr * np.interp(event['time'], times, (np.arange(len(times)) + .5)/take['fps']))
    window = channels['steps'][i:i + int(sr*.02)]
    where = np.flatnonzero(np.max(np.abs(window), axis=1) > .01)
    assert len(where)
    onsets.append({ 'type': event['type'], 'at': round(i/sr, 4), 'deltaMs': round(float(where[0]*1000/sr), 3),
                    'overRestDb': db(rms(window) / rms(mix[i:i+len(window)]-window)) })
report['onsets'] = onsets
def mask(predicate):
    return np.repeat(np.array([predicate(f) for f in take['frames']]), sr//take['fps'])
def ratio(test):
    ok = mask(test)
    if not ok.any():
        return None
    return db(rms(channels['space'][ok]) / rms(channels['turbine'][ok]))
report['spaceVsTurbineDb'] = {
    'betweenFronts': ratio(lambda f: f['open'] < .05 and f['altitude'] > 1),
    'crossing': ratio(lambda f: f['open'] > .95 and f['altitude'] > 1),
}
high = signal.sosfilt(signal.butter(3, 2600, fs=sr, btype='highpass', output='sos'), channels['street'], axis=0)
def high_level(test):
    samples = high[mask(test)]
    return db(rms(samples)) if len(samples) else None
report['streetAbove2600HzDb'] = {
    'skim': high_level(lambda f: f['wash'] > .6),
    'high': high_level(lambda f: f['altitude'] > 4 and not f['open']),
}
# Frequency partition, mono compatibility and peak separation at actual passes.
for stem in ['turbine','music','hazards','pickups']:
    x = channels[stem]
    if not np.any(x):
        continue
    mono = np.mean(x, axis=1)
    f, p = signal.welch(mono, fs=sr, nperseg=8192)
    report[stem]['monoLossDb'] = db(rms(mono)/rms(x))
    report[stem]['pct150to500Hz'] = round(float(100 * p[(150 <= f)&(f<500)].sum()/p.sum()), 3)
# Measure the first audible sample of each isolated moving source with
# both neighbours still present. These lead times include paired attacks.
warnings = subprocess.run(['node', 'art/audio/warnings.mjs'], input=json.dumps(take),
    text=True, check=True, capture_output=True)
report['warnings'] = json.loads(warnings.stdout)
print(json.dumps({**report, 'onsets': len(onsets), 'warnings': len(report['warnings'])}, indent=2))
name.with_suffix('.levels.json').write_text(json.dumps(report, indent=2, allow_nan=False))
