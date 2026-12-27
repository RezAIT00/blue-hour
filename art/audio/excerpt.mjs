// Twenty seconds of the recorded shift, with its seven synchronous stems.
// Start the printer at frame zero so that all delays, clocks and random
// streams are still at their original positions at the beginning of the cut.
import assert from 'node:assert/strict';
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import { names, render, sr, wav, write } from './render.mjs';

const name = process.argv[2] ?? 'firstlight';
const from = Number(process.argv[3] ?? 74), length = 20;
assert(/^[a-z0-9-]+$/i.test(name) && Number.isInteger(from) && from >= 0);
const base = 'out/S1/G2/' + name, dest = base + '-' + from + '-' + (from + length);
const take = JSON.parse(readFileSync(base + '.json'));
const finish = take.fps * (from + length);
assert(!take.trim && finish <= take.frames.length);
const reference = Buffer.alloc(length * sr * 6), offset = 44 + from * sr * 6;
if (existsSync(base + '.wav')) {
  const fd = openSync(base + '.wav', 'r');
  try {
    assert.equal(readSync(fd, reference, 0, reference.length, offset), reference.length);
  } finally {
    closeSync(fd);
  }
} else {
  // Meter-only runs have no stored PCM. Render the complete flight first
  // in memory, separately from the trimmed print and its stem buses.
  assert.equal(wav(render(take)).copy(reference, 0, offset), reference.length);
}
take.trim = take.fps * from;
take.frames.length = finish;
const stems = (from + length) * sr * 8 * (1 + names.length) < 512 * 1024 ** 2 ? {} : null;
const mix = render(take, 'mix', stems);
const buf = wav(mix);
// The independent WAV adds a 4 ms fade-in and a 21 ms fade-out.
const start = 6 * Math.ceil(.004 * sr), end = reference.length - 6 * (1 + Math.ceil(.021 * sr));
assert(buf.subarray(44 + start, 44 + end).equals(reference.subarray(start, end)));
console.log((end - start) / 6, 'stereo samples identical between the edge fades');
write(dest + '.wav', mix);
for (const key of names) write(dest + '.' + key + '.wav', stems?.[key] ?? render(take, key));
