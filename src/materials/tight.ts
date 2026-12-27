// Light maps for the way over the net: the same blocks of 16 bytes (BC6H, mode 11), taken apart so that gzip finds what repeats.
// A file: 'BHL1', number of pictures, their sides in blocks (all 32 bits), then for all blocks: the 16 steps of 4 bits (8 bytes), then six planes of
// low bytes and six of high bits (4 to a byte) for the ends of the line, each told as the difference from what its neighbours let expect.
// art/light/squeeze.mjs writes them, `loosen` here puts them together again.

export const MAGIC = 0x314c4842;

/** What the neighbours let expect: left and above, minus the one between them, but never outside the two. */
const expect = (v: Int32Array, i: number, x: number, y: number, wide: number): number => {
  if (x === 0) return y === 0 ? 0 : v[i - wide]!;
  if (y === 0) return v[i - 1]!;
  const a = v[i - 1]!, b = v[i - wide]!, c = v[i - wide - 1]!, lo = Math.min(a, b), hi = Math.max(a, b);
  return c >= hi ? lo : c <= lo ? hi : a + b - c;
};
const COUNT = 6;

/** `ends`: six planes for each block: green of the dark end, red and blue against it, and how far the bright end is from the dark one, in the same way. */
export function tighten(sides: ReadonlyArray<readonly [number, number]>, steps: Uint8Array, ends: Int32Array[]): Uint8Array<ArrayBuffer> {
  const many = sides.reduce((n, [w, h]) => n + w * h, 0), head = 8 + sides.length * 8, quarter = (many + 3) >> 2;
  const out = new Uint8Array(head + many * 8 + COUNT * (many + quarter)), view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true); view.setUint32(4, sides.length, true);
  sides.forEach(([w, h], i) => { view.setUint32(8 + i * 8, w, true); view.setUint32(12 + i * 8, h, true); });
  out.set(steps, head);
  for (let k = 0; k < COUNT; k++) {
    const low = head + many * 8 + k * many, high = head + many * (8 + COUNT) + k * quarter;
    let from = 0;
    for (const [w, h] of sides) {
      const v = ends[k]!.subarray(from, from + w * h);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        let d = (v[i]! - expect(v, i, x, y, w)) & 1023;
        d = d < 512 ? d * 2 : (1023 - d) * 2 + 1; // small ones of either sign become small numbers
        out[low + from + i] = d & 255;
        out[high + ((from + i) >> 2)]! |= (d >> 8) << (((from + i) & 3) * 2);
      }
      from += w * h;
    }
  }
  return out;
}

/** Puts the blocks together as the card reads them. Whatever is not packed in this way comes back as it is. */
export function loosen(data: ArrayBuffer): ArrayBuffer {
  if (data.byteLength < 8) return data;
  const view = new DataView(data);
  if (view.getUint32(0, true) !== MAGIC) return data;
  const sides: Array<[number, number]> = [];
  for (let i = 0, n = view.getUint32(4, true); i < n; i++) sides.push([view.getUint32(8 + i * 8, true), view.getUint32(12 + i * 8, true)]);
  const many = sides.reduce((n, [w, h]) => n + w * h, 0), head = 8 + sides.length * 8, quarter = (many + 3) >> 2, bytes = new Uint8Array(data);
  const planes = Array.from({ length: COUNT }, (_, k) => {
    const v = new Int32Array(many), low = head + many * 8 + k * many, high = head + many * (8 + COUNT) + k * quarter;
    let from = 0;
    for (const [w, h] of sides) {
      const part = v.subarray(from, from + w * h);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const j = from + i, d = bytes[low + j]! | (((bytes[high + (j >> 2)]! >> ((j & 3) * 2)) & 3) << 8);
        // Kept with its sign: the differences of two ends go below nothing.
        const s = expect(part, i, x, y, w) + (d & 1 ? -((d + 1) >> 1) : d >> 1);
        part[i] = k === 0 ? s & 1023 : ((s + 512) & 1023) - 512;
      }
      from += w * h;
    }
    return v;
  });
  const out = new Uint32Array(many * 4), steps = new Uint32Array(data.slice(head, head + many * 8));
  const [g, r, b, dg, dr, db] = planes as [Int32Array, Int32Array, Int32Array, Int32Array, Int32Array, Int32Array];
  for (let i = 0; i < many; i++) {
    const g0 = g[i]!, r0 = (g0 + r[i]!) & 1023, b0 = (g0 + b[i]!) & 1023, g1 = (g0 + dg[i]!) & 1023, r1 = (r0 + dg[i]! + dr[i]!) & 1023, b1 = (b0 + dg[i]! + db[i]!) & 1023;
    let s0 = steps[i * 2]!, s1 = steps[i * 2 + 1]!, a = r0, c = g0, e = b0, A = r1, C = g1, E = b1;
    // The highest bit of the first step is not written in a block: where it is set the line runs the other way round.
    if (s0 & 8) { s0 = ~s0 >>> 0; s1 = ~s1 >>> 0; a = r1; c = g1; e = b1; A = r0; C = g0; E = b0; }
    out[i * 4] = 3 | (a << 5) | (c << 15) | (e << 25);
    out[i * 4 + 1] = (e >> 7) | (A << 3) | (C << 13) | (E << 23);
    out[i * 4 + 2] = (E >> 9) | ((s0 & 7) << 1) | (s0 >>> 4 << 4);
    out[i * 4 + 3] = s1;
  }
  return out.buffer;
}
