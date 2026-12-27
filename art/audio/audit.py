"""Read the film team's pinned work only. Reprint stems and meter the decoded audio."""
from pathlib import Path
import json
import os
import subprocess
import sys

for key in ('OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'OMP_NUM_THREADS'):
    os.environ[key] = '1'
import numpy as np
import soundfile as sf
from sync import measure as alignment

name = sys.argv[1] if len(sys.argv) > 1 else 'g1-final'
trial = name in ('trial', 'rehearsal')
root = Path('out/S1/G1b')
film = Path('out/critic/film') / name
take = root / (name + '.json') if trial else film / 'take.json'
printer = Path('art/audio/render.mjs') if trial else film / 'art/audio/render.mjs'
wav = root / (name + '.wav')
data = json.loads(take.read_text())
fps, frames, events = data['fps'], data['frames'], data['events']
assert fps == 60 and len(frames) in (1200,1260) and not data['trim']
seconds = len(frames)//fps
assert frames[0]['seed'] == 1 and frames[-1]['flying']
subprocess.run(['node', printer, take, wav, '--stems'], check=True, stdout=subprocess.DEVNULL)
subprocess.run([sys.executable, 'art/audio/measure.py', wav, take], check=True, stdout=subprocess.DEVNULL)
levels = json.loads(wav.with_suffix('.levels.json').read_text())
print(levels['mix'])
assert levels['samples'] == seconds * 48000 and -20 < levels['mix']['LUFS'] < -16

def track(stem):
    x, sr = sf.read(wav.with_suffix('.' + stem + '.wav'))
    assert sr == 48000
    return x

def rms(x, start, end):
    return round(float(10*np.log10(1e-18 + np.mean(x[round(start*48000):round(end*48000)]**2))), 2)

def event(what):
    e = next(e for e in events if e['type'] == what)
    return float(np.interp(e['time'], [s['time'] for s in frames], (np.arange(len(frames))+.5)/fps))

a, b = event('parcelThrown'), event('delivered')
music, pickup, steps = track('music'), track('pickups'), track('steps')
assert rms(music,0,1.34) < -130 and rms(music,1.35,2) > -55
assert rms(steps,0,.04) < -130 and rms(track('street'),0,.04) > -65
assert rms(track('turbine'),0,.1) < -130
assert .49 < b-a < 1 and rms(pickup,b,b+.04) > -24
assert rms(pickup,b+1.2,b+1.29) > -50
skim = [x for x in frames if 6.15 <= x['time'] < 6.61]
wet = sum(x['water']>.3 and x['wash']>.3 and x['altitude']<.6 for x in skim)
shop = sum(bool(x['shopL'] or x['shopR']) for x in frames)
report = {
    'throw': a, 'tray': b, 'impactDb': rms(pickup,b,b+.04),
    'switchDb': rms(pickup,b+1.2,b+1.29), 'wetFramesAtSkim': wet, 'shopFrames': shop,
    'landingsMs': [x['deltaMs'] for x in levels['onsets'] if x['type']=='landed'],
    'heldFrames': sum(x.get('curbMic',0)>.5 for x in frames),
    'seconds': seconds, 'arrivals': [round(e['time'],4) for e in events if e['type']=='delivered'],
    'musicSecond': int(np.flatnonzero(np.abs(music[:,0]) > .0001)[0])/48000,
}
print(report)
if seconds > 20:
    # The second throw can end just after 20 s. Keep both cuts, each
    # with a proper terminal fade and its own seven additive tracks.
    short = root / (name+'-20s.wav')
    log = short.with_suffix('.json')
    log.write_text(json.dumps({**data,'frames':frames[:1200],'events':[e for e in events if e['time'] < 20]}))
    subprocess.run(['node',printer,log,short,'--stems'], check=True,stdout=subprocess.DEVNULL)
    subprocess.run([sys.executable,'art/audio/measure.py',short,log],check=True,stdout=subprocess.DEVNULL)
    short_levels = json.loads(short.with_suffix('.levels.json').read_text())
    assert short_levels['samples']==960000
    assert short.read_bytes()[44:-6*1050] == wav.read_bytes()[44:44+6*(960000-1050)]
    report['shortMix'] = short_levels['mix']
    print('20 s cut',report['shortMix'])
if not trial:
    assert wav.read_bytes() == (film/'mix.wav').read_bytes()
    spec = json.loads((film/'film.json').read_text())
    report['revision'] = spec['revision']
    cut = spec['insert']
    held = [i for i,s in enumerate(frames) if s.get('curbMic',0) > .5]
    assert wet and shop and held == list(range(cut['first'],cut['back']))
    for cut in ([wav, short] if seconds > 20 else [wav]):
        check = report if cut == wav else report['shortMix']
        mp4 = film / (cut.stem + '.mp4')
        sync = check['sync'] = alignment(mp4, cut)
        print(mp4.name,'decoded against the WAV',sync)
        assert sync['minCorrelation'] > .95
        assert max(abs(sync[k]) for k in ('minDelaySamples','maxDelaySamples')) <= 48
        ff = subprocess.run(['ffmpeg','-nostdin','-hide_banner','-threads','1','-filter_threads','1','-i',mp4,
            '-map','0:a:0','-vn','-af','loudnorm=I=-18:TP=-1:LRA=11:print_format=json','-f','null','-'],
            check=True,capture_output=True,text=True)
        meter = json.loads(ff.stderr[ff.stderr.rindex('{'):ff.stderr.rindex('}')+1])
        check['aac'] = dict(LUFS=float(meter['input_i']),dBTP=float(meter['input_tp']))
        print(report['revision'],check['aac'])
        assert check['aac']['dBTP'] <= -1.5
wav.with_suffix('.audit.json').write_text(json.dumps(report,indent=2))
