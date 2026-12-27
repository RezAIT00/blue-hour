// The first stacked pair from the previous minute, both on the centre
// line. Use the real tracking data to measure rotor rate and stereo bias.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hazards } from '../../src/audio/hazards.mjs';
import { sr, write } from './render.mjs';

const log = JSON.parse(readFileSync(process.argv[2] ?? 'out/S1/G1/take.json'));
const h = new Hazards(sr);
h.reset(log.frames[0].seed);
const n = sr/log.fps, ids = new Set(), meter = new Map(), runs = [];
let begin = -1;
for (let i=0;i<log.frames.length;i++) {
  const s = log.frames[i], drones = s.sources.filter(v=>v.kind==='drone');
  if (drones.length>1 && Math.abs(drones[0].ahead-drones[1].ahead) < .68) {
    for (const drone of drones) ids.add(drone.id);
    begin = i;
    break;
  }
}
assert(begin>0 && ids.size===2);
const L = new Float32Array(4*sr), R = new Float32Array(4*sr);
const gondolas = new Map();
for (let i=0;i<log.frames.length;i++) {
  const s = log.frames[i];
  h.frame(s);
  for (let k=0;k<n;k+=128) {
    const block = Math.min(n-k,128);
    h.tune(block/sr,s);
    for (let v of h.pool) {
      if (v.id<0) continue;
      if (v.kind==='gondola') {
        if (!gondolas.has(v.id)) gondolas.set(v.id, []);
        const times = gondolas.get(v.id);
        if (times.length < v.turn) times.push(Math.round(1000*(s.time+k/sr)));
      }
      if (ids.has(v.id) && !meter.has(v.id)) meter.set(v.id, { height: v.height, hz: v.step*sr/(2*Math.PI), pan: v.pan });
    }
    for (let j=0;j<block;j++) {
      h.sample();
      const p = (i-begin)*n+k+j;
      if (p>=0 && p<L.length) { L[p] = h.left; R[p] = h.right; }
    }
  }
}
for (const times of gondolas.values()) runs.push(times.slice(1).map((t,i)=>t-times[i]));
const [low,high] = [...meter.values()].sort((a,b)=>a.height-b.height);
console.log({low,high, runs: runs.slice(0,3)});
assert(low.pan < -.17 && high.pan > .17 && high.hz > 1.32*low.hz);
assert.equal(new Set(runs.map(v=>v.slice(0,4).join())).size,runs.length);
write('out/S1/G1b/stack.wav',[L,R]);
