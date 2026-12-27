import { expect, test } from 'vitest';
import { loosen, tighten } from './tight';
import { unpacked } from './unpack';

/** A block as the card reads it, bit by bit from the format, not from the code it tests. */
function block(ends: readonly number[], steps: readonly number[]): number[] {
  let bits = 3n; let at = 5n;
  for (const q of ends) { bits |= BigInt(q) << at; at += 10n; }
  steps.forEach((s, i) => { bits |= BigInt(s) << at; at += i ? 4n : 3n; });
  return Array.from({ length: 16 }, (_, i) => Number((bits >> BigInt(8 * i)) & 255n));
}
const wrap = (v: number) => ((v + 512) & 1023) - 512;

test('light files taken apart come back block for block, also where the line runs the other way', async () => {
  const sides = [[8, 4], [4, 2]] as const, many = 40;
  let seed = 7; const chance = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const steps = new Uint8Array(many * 8), planes = Array.from({ length: 6 }, () => new Int32Array(many)), wanted: number[] = [];
  for (let i = 0; i < many; i++) {
    const wild = i % 3 === 0, e = Array.from({ length: 6 }, () => (wild ? chance(1024) : 400 + chance(40))), s = Array.from({ length: 16 }, () => chance(16));
    const [r0, g0, b0, r1, g1, b1] = e as [number, number, number, number, number, number], dg = g1 - g0;
    [g0, wrap(r0 - g0), wrap(b0 - g0), wrap(dg), wrap(r1 - r0 - dg), wrap(b1 - b0 - dg)].forEach((v, k) => { planes[k]![i] = v; });
    for (let k = 0; k < 8; k++) steps[i * 8 + k] = s[2 * k]! | (s[2 * k + 1]! << 4);
    wanted.push(...(s[0]! < 8 ? block(e, s) : block([r1, g1, b1, r0, g0, b0], s.map((v) => 15 - v))));
  }
  const file = tighten(sides, steps, planes);
  expect(Array.from(new Uint8Array(loosen(file.buffer)))).toEqual(wanted);
  const packed = await new Response(new Blob([file]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  expect(Array.from(new Uint8Array(await unpacked(packed)))).toEqual(wanted);
});
test('what is not packed in this way comes back as it is', async () => {
  const plain = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]).buffer;
  expect(await unpacked(plain)).toBe(plain);
});
