"""Check sample alignment after mux, including AAC priming and stream timestamps."""
import json
import os
import subprocess
import sys

for key in ('OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'OMP_NUM_THREADS'):
    os.environ[key] = '1'
import numpy as np
import soundfile as sf
from scipy.signal import correlate


def measure(mp4, wav):
    streams = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams',
                                                  '-of', 'json', mp4]))['streams']
    picture = next(t for t in streams if t['codec_type'] == 'video')
    aac = next(t for t in streams if t['codec_name'] == 'aac')
    original, sr = sf.read(wav)
    assert int(aac['sample_rate']) == sr == 48000 and aac['channels'] == original.shape[1] == 2
    assert abs(float(aac['duration']) - len(original)/sr) < .025
    assert abs(float(picture['duration']) - len(original)/sr) < 1/60
    pts = round(sr*(float(aac['start_time']) - float(picture['start_time'])))
    raw = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-threads', '1', '-filter_threads', '1',
                                   '-i', mp4, '-map', '0:a:0', '-vn', '-f', 'f32le', '-'])
    decoded = np.frombuffer(raw, dtype='<f4').reshape(-1, 2)
    assert abs(len(decoded)-len(original)) <= 1024
    # Compare successive half seconds on each side independently. Allow
    # the decoder to return a partial packet's worth of trailing padding.
    guard = sr//20
    end = min(len(decoded), len(original)) - guard
    offsets, similarity = [], []
    for start in range(guard, end-sr//10+1, sr//2):
        stop = min(start + sr//2, end)
        for side in (0, 1):
            x = original[start:stop,side]
            y = decoded[start-guard:stop+guard,side]
            i = int(correlate(y, x, mode='valid', method='fft').argmax())
            match = y[i:i+len(x)]
            similarity.append(float(x @ match)/(np.linalg.norm(x)*np.linalg.norm(match)))
            offsets.append(pts + i - guard)
    edge = decoded[min(len(decoded),len(original))-1]
    return dict(timestampSamples=pts, windows=len(offsets), endDbFS=round(float(20*np.log10(max(1e-12,max(abs(edge))))),2),
                minDelaySamples=min(offsets),
                maxDelaySamples=max(offsets), minCorrelation=round(float(min(similarity)), 5))


if __name__ == '__main__':
    print(json.dumps(measure(*sys.argv[1:]), indent=2))
