// A controlled ten-second bench test for spectral comparisons. The same
// controls and random seeds each time. The final film take comes from play.
import { mkdirSync, writeFileSync } from 'node:fs';
import { newFrame } from '../../src/audio/frame.ts';
import { render, write } from './render.mjs';

const base = process.argv[2] ?? 'out/S1/G0/bench';
mkdirSync('out/S1/G0', { recursive: true });
const frame = { ...newFrame(), seed: 135, speed: 9, altitude: 5, flying: true, wet: 1 };
const take = { version: 1, fps: 60, events: [], frames: [] };
let previous = false;
for (let i = 0; i < 1200; i++) {
  const t = i / 120, pressed = (t >= 1.62 && t < 4.78) || (t >= 5.37 && t < 5.89) || (t >= 6.37 && t < 8.38);
  if (previous !== pressed) {
    take.events.push({ time: t, type: pressed ? 'burnStarted' : 'burnEnded', data: {} });
    previous = pressed;
  }
  frame.spool += ((pressed ? 1 : .35) - frame.spool) * (1 - Math.exp(-3 / 120));
  frame.thrust += ((pressed ? 1 : 0) - frame.thrust) * (1 - Math.exp(-(pressed ? 11 : 8) / 120));
  if (i % 2) take.frames.push({ ...frame, time: t });
}
writeFileSync(base + '.json', JSON.stringify(take));
write(base + '.wav', render(take, 'turbine'));
