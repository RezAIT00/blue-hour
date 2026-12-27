// Light maps for cards that cannot read BC6H (phones, tablets). Opens only the one kind of block that art/light/bc6h.py writes: mode 11.
const STEP = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
const wide = (q: number): number => (q === 0 ? 0 : q === 1023 ? 65535 : q * 64 + 32);

/** Half floats, four for each texel, first row first. */
export function openBlocks(data: Uint8Array, width: number, height: number): Uint16Array<ArrayBuffer> {
  const out = new Uint16Array(width * height * 4), across = Math.ceil(width / 4), down = Math.ceil(height / 4);
  const ends = new Int32Array(6);
  for (let by = 0, at = 0; by < down; by++) for (let bx = 0; bx < across; bx++, at += 16) {
    const bits = (from: number, count: number): number => {
      let v = 0;
      for (let i = 0, p = from >> 3; i < 3; i++, p++) v |= (p < 16 ? data[at + p]! : 0) << (8 * i);
      return (v >>> (from & 7)) & ((1 << count) - 1);
    };
    for (let k = 0; k < 6; k++) ends[k] = wide(bits(5 + 10 * k, 10));
    for (let t = 0; t < 16; t++) {
      const x = bx * 4 + (t & 3), y = by * 4 + (t >> 2);
      if (x >= width || y >= height) continue;
      const s = STEP[t ? bits(68 + 4 * (t - 1), 4) : bits(65, 3)]!, o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = (((ends[c]! * (64 - s) + ends[c + 3]! * s + 32) >> 6) * 31) >> 6;
      out[o + 3] = 0x3c00;
    }
  }
  return out;
}
