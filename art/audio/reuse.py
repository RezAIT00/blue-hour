"""Check both cuts after an edit that intentionally carries the prior Foley mix."""
import json
from pathlib import Path
import subprocess
import sys

from sync import measure

film = Path('out/critic/film')
proofs = Path('out/S1/G1b')
before, after = sys.argv[1:3]
accepted = json.loads((proofs/(before+'.audit.json')).read_text())


def packets(mp4):
    # Compare the audio payload alone. No video decode or encoder.
    return subprocess.check_output(['ffmpeg','-nostdin','-v','error','-threads','1','-i',mp4,
                                    '-map','0:a:0','-vn','-c:a','copy','-f','adts','-'])


def read(name, path):
    return json.loads((film/name/path).read_text())


original = read(before,'film.json')
new = read(after,'film.json')
for key in ('rate','count','hash','seed','replay','insert','trim'):
    assert original[key] == new[key], key
a, b = read(before,'take.json'), read(after,'take.json')
assert a['events'] == b['events']
assert [i for i,s in enumerate(b['frames']) if s['curbMic'] > .5] == list(range(new['insert']['first'],new['insert']['back']))
assert [s['time'] for s in a['frames']] == [s['time'] for s in b['frames']]
report = dict(revision=new['revision'],mixRevision=original['revision'],events=len(a['events']))
for suffix in ('','-20s'):
    name = suffix or '-21s'
    path = film/after/(after+suffix+'.mp4')
    old = film/before/(before+suffix+'.mp4')
    data = packets(path)
    assert data == packets(old)
    sync = measure(path, proofs/(before+suffix+'.wav'))
    assert sync['minDelaySamples'] == sync['maxDelaySamples'] == 0
    assert sync['minCorrelation'] > .95
    check = accepted['shortMix'] if suffix else accepted
    report[name] = dict(bytes=len(data),samePackets=True,sync=sync,aac=check['aac'])
print(json.dumps(report,indent=2))
(proofs/(after+'.audit.json')).write_text(json.dumps(report,indent=2))
