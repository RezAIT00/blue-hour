import { DataTexture, LinearFilter, RepeatWrapping } from 'three';

/** Four independent, smoothly interpolated, tileable signals. Shared by
 * entrained air and spray. The table belongs to the material, never a run. */
export function flowTexture() {
  const side = 128;
  const bytes = new Uint8Array(side * side * 4);
  const blend = (a: number, b: number, k: number) => a + (b - a) * k * k * (3 - 2 * k);
  let word = 229541;
  const table = new Float32Array(side * side);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < table.length; i++) {
      word ^= word << 13;
      word ^= word >>> 17;
      word ^= word << 5;
      table[i] = (word >>> 0) / 4294967296;
    }
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      let value = 0;
      for (let n = 8, weight = 0.49; n <= side; n *= 2, weight *= 0.54) {
        const u = x * n / side, v = y * n / side, i = Math.floor(u), j = Math.floor(v);
        const a = (i + 1) % n, b = (j + 1) % n;
        const top = blend(table[i + j * side]!, table[a + j * side]!, u - i);
        const bottom = blend(table[i + b * side]!, table[a + b * side]!, u - i);
        value += blend(top, bottom, v - j) * weight;
      }
      bytes[(y * side + x) * 4 + c] = Math.round(255 * Math.max(0, Math.min(1, value)));
    }
  }
  const tex = new DataTexture(bytes, side, side);
  tex.name = 'fx.shear';
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
