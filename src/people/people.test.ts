// @ts-expect-error node has no types in this project
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BLOCKS } from '../world/street/survey';
import { Glance } from './glance';
import { PLACES, isThere } from './places';

const bytes = readFileSync('public/people/cast.bin'), long = bytes.readUInt32LE(0), cast = JSON.parse(bytes.subarray(4, 4 + long).toString()) as { bones: number; points: number; arrays: Record<string, [number, number]>; people: { who: string; triangles: number; speed: number; period: number; strike: number; umbrella: boolean }[] };

it('nobody stands where she can fly, in a house, or before the first address', () => {
  for (const p of PLACES) {
    const way = (p.yaw === 0 ? 1 : -1) * (p.long ?? 0), from = Math.min(p.at, p.at + way), to = Math.max(p.at, p.at + way);
    // She flies at most 1.2 m beside the middle and is 0.6 m wide; the fronts begin at 7.62, the kerb is at 4.2.
    expect(Math.abs(p.x)).toBeGreaterThan(p.inside ? 8.4 : 5.3);
    expect(Math.abs(p.x)).toBeLessThan(p.inside ? 11.2 : 6.9);
    expect(from).toBeGreaterThan(1);
    expect(to).toBeLessThan(BLOCKS[p.block].length - 1);
    if (p.block === 'canalGrand' && p.x > 0) expect(to < 88 || from > 104).toBe(true);
  }
});
it('two of them never walk through each other', () => {
  for (const a of PLACES) for (const b of PLACES) {
    if (a === b || a.block !== b.block || Math.sign(a.x) !== Math.sign(b.x)) continue;
    const span = (p: typeof a) => { const e = p.at + (p.yaw === 0 ? 1 : -1) * (p.long ?? 0); return [Math.min(p.at, e), Math.max(p.at, e)] as const; }, [a0, a1] = span(a), [b0, b1] = span(b);
    const wide = (w: string) => (w === 'grey' || w === 'cream' ? 0.56 : 0.3);
    if (a1 + 0.6 > b0 && b1 + 0.6 > a0) expect(Math.abs(a.x - b.x)).toBeGreaterThan(wide(a.who) + wide(b.who) - 0.02);
  }
});
it('the same street has the same people, and not every street has all', () => {
  const all = (seed: number) => PLACES.map((p) => isThere(p, seed));
  expect(all(7950)).toEqual(all(7950));
  let there = 0;
  for (let s = 0; s < 400; s++) there += all(s * 7919 + 31).filter(Boolean).length;
  expect(there / 400 / PLACES.length).toBeGreaterThan(0.72);
  expect(there / 400 / PLACES.length).toBeLessThan(0.88);
});
it('a head turns after her late, not further than a neck goes, and back again', () => {
  const g = new Glance();
  let most = 0, fastest = 0, before = 0;
  for (let z = -40; z < 40; z += 11 / 60) { g.follow(5.8, 1.5, z, 1 / 60); most = Math.max(most, Math.abs(g.yaw)); fastest = Math.max(fastest, Math.abs(g.yaw - before) * 60); before = g.yaw; }
  expect(most).toBeGreaterThan(0.8);
  expect(most).toBeLessThanOrEqual(1.36);
  expect(fastest).toBeLessThan(6);
  for (let i = 0; i < 300; i++) g.follow(5.8, 1.5, 40, 1 / 60);
  expect(Math.abs(g.yaw)).toBeLessThan(0.02);
});
it('the file holds five of them inside their share', () => {
  expect(cast.people.map((p) => p.who).sort()).toEqual(['awning', 'cream', 'grey', 'rain', 'window']);
  expect((cast.arrays['index']![1] + cast.arrays['upIndex']![1]) / 3).toBeLessThan(45000);
  expect(cast.points).toBeLessThan(65536);
  expect(cast.bones).toBeLessThan(256);
  for (const p of PLACES) expect(cast.people.some((q) => q.who === p.who)).toBe(true);
  for (const p of cast.people.filter((q) => q.speed > 0)) { expect(p.speed * 1.25).toBeGreaterThan(0.8); expect(p.speed * 1.25).toBeLessThan(1.5); }
});
