// Measure each source in situ. Keep the real neighbours present throughout,
// even if another drone is at exactly the same road distance.
import { readFileSync } from 'node:fs';
import { Hazards } from '../../src/audio/hazards.mjs';

const { frames, events, fps } = JSON.parse(readFileSync(0,'utf8'));
const sr = 48000, bus = new Hazards(sr), seen = new Map(), onset = new Map();
bus.reset(frames[0].seed);
const done = [];
const warn = events.filter(e => e.type === 'hazardAhead');
let event = 0;
for (let j = 0; j < frames.length; j++) {
  const s = frames[j], t = (j+.5)/fps;
  bus.frame(s);
  while (event < warn.length && warn[event].time <= s.time) bus.event(warn[event++], s);
  for (const p of s.sources ?? []) {
    const last = seen.get(p.id);
    const z = p.edge ?? p.ahead, prev = last?.edge ?? last?.ahead;
    if (prev > 0 && z <= 0 && onset.has(p.id)) {
      const at = t + z / ((prev - z)*fps);
      done.push({ kind: p.kind, id: p.id, to: p.edge == null ? 'centre' : 'edge',
        at: +at.toFixed(4), advance: +(at - onset.get(p.id)).toFixed(4) });
    }
    seen.set(p.id, p);
  }
  const n = Math.round((j+1)*sr/fps)-Math.round(j*sr/fps);
  for (let i = 0; i < n; i+=128) {
    const count = Math.min(128, n-i);
    bus.tune(count/sr,s);
    for (const voice of bus.pool) {
      if (voice.id < 0) continue;
      let measuring = !onset.has(voice.id);
      for (let k = 0; k < count; k++) {
        const x = voice.sound();
        if (measuring && Math.abs(x) > .001) {
          onset.set(voice.id, t+(i+k)/sr);
          measuring = false;
        }
      }
    }
  }
}
process.stdout.write(JSON.stringify(done));
