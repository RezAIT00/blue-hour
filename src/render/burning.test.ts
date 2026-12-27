import { expect, test } from 'vitest';
import type { StreetLayout } from '../contracts';
import { Burning } from './burning';
import { ROW, Table } from './table';

const shop = (at: number, side: 'left' | 'right') => ({ name: `s${at}`, kind: 'shop' as const, at, x: side === 'right' ? 9 : -9, y: 2, side, width: 6 });
const lamp = (at: number, side: 'left' | 'right') => ({ name: `l${at}`, kind: 'lamp' as const, at, x: side === 'right' ? 4 : -4, y: 6.7, side, width: 0 });
const block = { length: 140, lights: [...[10, 30, 50, 70, 90, 110, 130].flatMap((a) => [shop(a, 'left'), shop(a + 4, 'right')]), ...[20, 50, 80, 110, 135].map((a, i) => lamp(a, i % 2 ? 'right' : 'left'))] };
const layout = { blocks: { canalGrand: block, broomeSpring: block }, crossings: { grand: { length: 20 }, spring: { length: 20 } } } as unknown as StreetLayout;

test('lamps go out one after another, every second shop is dark at first light', () => {
  const table = new Table(), kept = new Map<string, number[]>(), burning = new Burning(table);
  table.set = (row, i, ...v) => { kept.set(`${row} ${i}`, v); };
  burning.lay(layout, new Map([['canalGrand', 0], ['grand', 140], ['broomeSpring', 160], ['spring', 300]]), 320);
  const share = (k: number) => { const all = [...kept].filter(([n]) => Number(n.split(' ')[0]) >= ROW.burns); return all.filter(([, v]) => v[k]! > 0.5).length / all.length; };
  burning.update(0.7);
  expect(kept.size).toBe(240);
  expect([share(0), share(1), share(2)]).toEqual([1, 1, 1]);
  const lamps: number[] = [];
  for (const night of [1.2, 1.4, 1.6, 1.8, 2]) { burning.update(night); lamps.push(share(2)); }
  expect([...lamps].sort((a, b) => b - a)).toEqual(lamps); // never one that comes on again
  expect(new Set(lamps).size).toBeGreaterThan(2);
  expect(lamps.at(-1)).toBeLessThan(0.45);
  expect(share(1)).toBeGreaterThan(0.3);
  expect(share(1)).toBeLessThan(0.7);
  for (const [, v] of kept) for (const x of v) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(1); }
  burning.update(0);
  expect(share(1)).toBe(1);
});
