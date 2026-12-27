// Controlled water-depth check independent of the distribution of puddles.
// Same thrust, seed, road wetness and wind. Dry visor, rain, downwash in a dip.
import assert from 'node:assert/strict';
import { Listener } from '../../src/audio/listener.ts';
import { newFrame } from '../../src/audio/frame.ts';
import { render, write, sr } from './render.mjs';

const reader = new Listener();
const ctx = {
  air: { downwash: { centre: { x: 3.5, z: -7 }, strength: .83, surface: 'asphalt' } },
  street: { ground(x, z, hit) { assert.equal(x, 3.5); assert.equal(z, -7); hit.waterDepth = .009; return true; } },
};
const water = reader.water(ctx);
assert.equal(water, 1);
const root = 'out/S1/G1b/', fps = 60, n = sr*3;
const stereo = [new Float32Array(n*3), new Float32Array(n*3)], totals = [];
for (let j = 0; j < 3; j++) {
  const frames = Array.from({ length: 3*fps }, (_, i) => ({
    ...newFrame(), time: (i+.5)/fps, speed: 11, thrust: .85, spool: .88, altitude: .42,
    flying: true, seed: 43, wash: .83, wet: 1, water: j === 2 ? water : 0, rain: j === 1 ? .91 : 0,
  }));
  const audio = render({ version: 1, fps, frames, events: [] }, 'street');
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < n; i++) stereo[k][j*n+i] = audio[k][i] * Math.min(1, i/550, (n-i-1)/550);
  }
  const e = audio[0].reduce((sum,x) => sum + x*x, 0)/n;
  totals.push(10*Math.log10(e));
}
console.log({ wet: totals[0], rain: totals[1], pool: totals[2] });
assert(totals[2] > totals[0]+1);
write(root + 'spray.wav', stereo);
