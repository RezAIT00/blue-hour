import { expect, test } from 'vitest';
import { newFrame } from './frame';
import { packet, pack, receiver } from './packet';

test('the worklet receives the same precision as the film, even through dense and then empty frames', () => {
  const s = newFrame(), buffer = packet(), read = receiver(newFrame());
  let i = 0;
  // Assign every numeric field, including any added to the contract later.
  for (const [k,v] of Object.entries(s)) if (typeof v === 'number') Object.assign(s, { [k]: ++i * Math.PI });
  s.running = s.stopping = s.flying = true;
  s.surface = 'vaultGlass';
  s.seed = 0xfffaab12;
  s.people = Array.from({ length: 4 }, (_,id) => ({
    id, x: -Math.PI, ahead: 3 - id, gait: -.5, shoe: 2, umbrella: id > 1, glance: Math.E,
  }));
  s.sources = Array.from({length:8}, (_,id) => ({
    id, kind: id % 2 ? 'steam' : 'tailLift', x: id, y: id*.1, ahead: -3, height: 3, size: .57,
  }));
  const full = structuredClone(pack(s,buffer));
  const empty = newFrame();
  expect(read(full)).toEqual(s);
  expect(read(pack(empty,buffer))).toEqual(empty);
  expect(read(full)).toEqual(s);
});
