// The same shaft and fuel trace on each kit isolates timbre and inertia.
// The score takes its own pass over the identical trajectory for each sky.
import { readFileSync } from 'node:fs';
import { render, write } from './render.mjs';

const root = 'out/S1/G1/';
const data = JSON.parse(readFileSync(root + 'take.json'));
data.frames.length = 600;
data.events = data.events.filter(e => e.time < 10);
for (const turbine of [0, 1, 2]) {
  const frames = data.frames.map(f => ({ ...f, turbine }));
  write(root + 'kit' + turbine + '.wav', render({ ...data, frames }, 'turbine'));
}
for (const night of [0, 1, 2]) {
  const frames = data.frames.map(f => ({ ...f, night }));
  write(root + 'sky' + night + '.wav', render({ ...data, frames }, 'music'));
}
// Two measures of the post-unlock title, enter flight, cut the thrust,
// leave a single held note on the next beat. One uninterrupted clock.
const frames = data.frames.map(f => ({
  ...f, flying: f.time >= 3 && f.time < 6, stopping: f.time >= 6,
}));
const events = [{ time: 6, type: 'hit', data: { forgiven: false, speed: 8, normal: { x: 0 }, surface: 'timber' } }];
write(root + 'title-flight-hit.wav', render({ ...data, frames, events }, 'music'));
