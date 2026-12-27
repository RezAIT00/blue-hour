import assert from 'node:assert/strict';
import { render, write, sr } from './render.mjs';
import { newFrame } from '../../src/audio/frame.ts';

const root = 'out/S1/G1b/', fps = 60, events = [];
const frames = Array.from({ length: 11*fps }, (_, i) => ({
  ...newFrame(), time: (i+.5)/fps * .72, speed: 12, thrust: .52, spool: .73, altitude: 3, flying: true, seed: 177,
}));
const from = { x: 0, y: 3, z: 0 }, to = { x: -7.62, y: 3, z: 0 };
events.push({ time: .36, type: 'parcelThrown', data: { delivery: 3, from, to, seconds: .508 } });
events.push({ time: .868, type: 'delivered', data: { delivery: 3, position: to, streak: 1 } });
events.push({ time: 1.73, type: 'deliveryMissed', data: { delivery: 4, position: { x: 7.62 } } });
for (let i = 0; i < 30; i++) events.push({
  time: 2.52 + i * .156, type: 'tokenTaken', data: { token: i, streak: i+1, position: from },
});
const take = { version: 1, fps, frames, events };
const only = render({ ...take, events: events.slice(0,2) }, 'pickups');
const missed = render({ ...take, events: [events[2]] }, 'pickups');
const max = (x,t,d) => x.subarray(Math.round(t*sr),Math.round((t+d)*sr)).reduce((v,y)=>Math.max(v,Math.abs(y)),0);
const arrival = .868/.72;
const first = only[0], other = only[1];
assert(max(first,.9,.18) > max(other,.9,.18)*1.4);
assert(max(first,arrival,.06) > .12);
assert(max(first,arrival+1.2/.72,.11) > .022);
assert(max(first,arrival+1.58/.72,.09) > .012);
assert(max(first,arrival+2.2/.72,1) < .0002);
assert(max(missed[1],1.73/.72,.04) > .04);
assert(max(missed[1],1.73/.72+.16,2) === 0);
write(root+'arrival.wav', only.map(x=>x.subarray(0,5*sr)));
for (const stem of ['mix', 'pickups', 'music']) {
  const audio = render(take, stem);
  write(root + 'drop.' + stem + '.wav', audio);
  if (stem !== 'pickups') continue;
  const onset = audio[0].findIndex((x, i) => i > sr*1.198 && Math.abs(x) > .054)/sr;
  assert(Math.abs(onset - (.36 + .508)/.72) <= 1/fps);
  const peaks = [];
  for (const {time} of events.slice(3)) {
    const at = Math.round(time * sr/.72);
    peaks.push(Math.max(...audio[0].subarray(at, at+2400)));
  }
  console.log({ onset, expected: (.36+.508)/.72, tokens: peaks.length, faintest: Math.min(...peaks) });
  assert(Math.min(...peaks) > .006);
}
