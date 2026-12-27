// Use all ten owners' shared poses. At 2 s Wren passes the centre of
// the obstacle. At 1 s the world shifts by 73 m. No audio translation.
import { Vector3 } from 'three';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { models } from '../../src/world/machines/motion.ts';
import { hanging } from '../../src/world/objects/hanging.ts';
import { steam, pigeons } from '../../src/fx/models.ts';
import { Listener } from '../../src/audio/listener.ts';
import { newFrame } from '../../src/audio/frame.ts';
import { Hazards } from '../../src/audio/hazards.mjs';
import { render, write, sr } from './render.mjs';

const all = [...models, ...hanging, steam, pigeons];
assert.equal(all.length, 10);
const root = 'out/S1/G1/', fps = 60, speed = 12, seconds = 3;
function pass(ids, shifted = true) {
  const listener = new Listener();
  const hazards = new Map(all.map(m => [m.kind, m]));
  listener.init(hazards);
  const position = new Vector3();
  const specs = ids.map(id => ({
    id, at: 2*speed, kind: all[id].kind, y: 3.6, x: id%2 ? 2 : -2, period: 4.1, phase: .23,
    side: id%2 ? 'right' : 'left', travel: 1.12, size: 1, seed: 725,
  }));
  const ctx = { courier: { speed }, interpolated: { position }, hazards,
    pieces: [{ hazards: specs }], street: { roadHeight: () => .21 },
    courierVisual: { joint: (_, out) => out.copy(position).setY(position.y + 1.57) },
  };
  const frames = [];
  for (let i = 0; i < seconds*fps; i++) {
    const time = (i+.5)/fps, distance = time*speed;
    ctx.interpolated.distance = distance;
    position.set(0, 2.24, -distance + (shifted && time >= 1 ? 73 : 0));
    const s = { ...newFrame(), time, distance, speed, flying: true, altitude: 2.03, seed: 135,
      thrust: .86, spool: .94, wet: .89, rain: .31, wind: .96 };
    listener.read(s.sources, ctx, time, true);
    s.sources = structuredClone(s.sources);
    frames.push(s);
  }
  return { frames, version: 1, fps, events: [] };
}
function dry(take) {
  const h = new Hazards(sr), n = sr / fps;
  h.reset(135);
  const mono = new Float64Array(n * take.frames.length);
  let i = 0, l = 0, r = 0;
  for (const frame of take.frames) {
    h.frame(frame);
    h.tune(1/fps, frame);
    for (let j = 0; j < n; j++) {
      h.sample();
      mono[i++] = (h.left + h.right)/2;
      l += h.left*h.left;
      r += h.right*h.right;
    }
  }
  return { mono, l, r };
}
const samples = seconds*sr;
const bus = () => [0,1].map(() => new Float32Array(samples*(all.length+1)));
const wet = bus(), solo = bus(), report = [], dryPasses = [];
for (let id = 0; id <= all.length; id++) {
  const take = pass(id === all.length ? [0, 1] : [id]);
  const mixed = render(take), isolated = render(take, 'hazards');
  for (let i = 0; i < 2; i++) {
    wet[i].set(mixed[i], id*samples); solo[i].set(isolated[i], id*samples);
  }
  const { mono, l, r } = dry(take);
  const onset = mono.findIndex(x => Math.abs(x) > .001)/sr;
  const warning = 2-onset;
  assert(onset > 0 && warning >= 1.2 && warning <= 2);
  const contact = take.frames.findIndex(f => f.sources.some(p => p.edge <= 0));
  const edge = (contact+.5)/fps-onset;
  assert(edge >= 1.2 && edge <= 2);
  dryPasses.push(mono);
  const pan = 10 * Math.log10(r/l);
  if (id < all.length && id !== 2) assert(id%2 ? pan > 0 : pan < 0);
  let energy = 0;
  for (let i = Math.round(onset*sr); i < Math.round((onset+.18)*sr); i++) energy += mono[i]**2;
  report.push({ kind: all[id]?.kind ?? 'hoist+gondola', warning: +warning.toFixed(4), edge: +edge.toFixed(4),
    rOverLdB: +pan.toFixed(1), mono180dB: +(10*Math.log10(energy/(sr*.18))).toFixed(1) });
}
const noShift = dry(pass([0, 1], false)).mono;
let difference = 0, shift = 0;
for (let i = 0; i < noShift.length; i++) {
  difference = Math.max(difference, Math.abs(dryPasses[10][i]-dryPasses[0][i]-dryPasses[1][i]));
  shift = Math.max(shift, Math.abs(dryPasses[10][i]-noShift[i]));
}
assert(difference < 1e-10 && shift < 1e-9);
console.table(report);
console.log({ difference, shift });
write(root + 'approach.wav', wet);
write(root + 'approach.hazards.wav', solo);
writeFileSync(root + 'approach.json', JSON.stringify({ report, difference, shift }, null, 2));
