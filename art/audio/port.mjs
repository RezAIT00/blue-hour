// CPU-only check using the ten-minute state log. Caller costs exclude
// deserialisation on the other thread. This is a microbenchmark, not the
// browser's audio-module time. The browser test is in live.mjs.
import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { packet, pack, receiver } from '../../src/audio/packet.ts';
import { newFrame } from '../../src/audio/frame.ts';

const name = process.argv[2] ?? 'gate';
assert(/^[a-z0-9-]+$/i.test(name));
const { frames } = JSON.parse(readFileSync('out/S1/G2/' + name + '.json'));
const wire = packet(), unpack = receiver(newFrame());
for (const frame of frames) {
  frame.valve ??= -1;
  frame.nozzleHeat ??= -1;
  for (const v of frame.sources) delete v.edge;  // film-only geometry
  frame.people.length = Math.min(4,frame.people.length);
  assert.deepEqual(unpack(pack(frame,wire)),frame);
}
const { port1, port2 } = new MessageChannel();
function measure(binary) {
  const times = [];
  for (const f of frames) {
    const t = performance.now();
    port1.postMessage(binary ? pack(f,wire) : f);
    times.push(1000 * (performance.now() - t));
    const { message } = receiveMessageOnPort(port2);
    if (binary) unpack(message);
  }
  times.sort((a,b)=>a-b);
  return [.5,.95,.99].map(p=>Number(times[Math.floor(p * times.length)].toFixed(2)));
}
console.log(frames.length,'exact round trips, bytes per packet',wire.byteLength);
for(const binary of [false,true,true,false]) console.log(binary ? 'packed' : 'object','µs p50/95/99',measure(binary));
port1.close(); port2.close();
