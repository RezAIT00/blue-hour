import { expect, it } from 'vitest';
import { unpack } from './packed';
// @ts-expect-error a tool in plain JavaScript
import { packOne, unpacked } from './tools/packing.mjs';

const buffer = (b: Uint8Array): ArrayBuffer => new Uint8Array(b).buffer;

it('what the build has packed comes out the same, and what is not packed is left alone', async () => {
  const even = new Uint8Array(50_000).map((_, i) => i % 7), noise = new Uint8Array(50_000).map((_, i) => (Math.imul(i + 1, 2654435761) >>> 11) ^ (Math.imul(i, i) >>> 3));
  const small = (await packOne(even)) as Uint8Array;
  expect(await packOne(noise)).toBeNull();
  expect(small.length).toBeLessThan(5000);
  expect(new Uint8Array(await unpack(buffer(small)))).toEqual(even);
  expect(new Uint8Array(unpacked(small) as Uint8Array)).toEqual(even);
  expect(new Uint8Array(await unpack(buffer(noise)))).toEqual(noise);
  const cut = small.slice(0, small.length - 200);
  await expect(unpack(buffer(cut))).rejects.toThrow();
});
