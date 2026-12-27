// Small tiling maps made in code at start-up. They are the last layer under everybody's own maps.
// Only numbers in here, no three: a worker works them out while the files come (noise-maps.ts). On the page's own thread they took a second.

/** RGBA bytes, `size` by `size`. */
export interface Pixels { size: number; data: Uint8Array<ArrayBuffer> }

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (v: number) => v * v * v * (v * (v * 6 - 15) + 10);

/** Value noise that repeats every `period` cells. */
function value(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = smooth(x - xi), fy = smooth(y - yi);
  const w = (n: number) => ((n % period) + period) % period;
  const a = hash(w(xi), w(yi), seed), b = hash(w(xi + 1), w(yi), seed), c = hash(w(xi), w(yi + 1), seed), d = hash(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u: number, v: number, base: number, octaves: number, seed: number, gain = 0.5): number {
  let sum = 0, amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const f = base << o;
    sum += amp * value(u * f, v * f, f, seed + o * 17);
    total += amp;
    amp *= gain;
  }
  return sum / total;
}
/** Distance to the nearest and second nearest of scattered points, in cells. */
function cells(u: number, v: number, n: number, seed: number): [number, number] {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
  let a = 9, b = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (((xi + i) % n) + n) % n, cy = (((yi + j) % n) + n) % n;
    const dx = xi + i + hash(cx, cy, seed) - x, dy = yi + j + hash(cx, cy, seed + 1) - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return [a, b];
}

function map(size: number, fill: (u: number, v: number, out: number[]) => void): Pixels {
  const data = new Uint8Array(size * size * 4);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    fill((x + 0.5) / size, (y + 0.5) / size, px);
    for (let c = 0; c < 4; c++) data[(y * size + x) * 4 + c] = Math.max(0, Math.min(255, Math.round(px[c]! * 255)));
  }
  return { size, data };
}

/** RG slope (0.5 is flat), B height, A tone. `height` returns 0..1, `strength` is height in widths of the tile. */
function relief(size: number, strength: number, height: (u: number, v: number) => number, tone: (u: number, v: number, h: number) => number): Pixels {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height((x + 0.5) / size, (y + 0.5) / size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)]!;
  let x = 0, y = 0;
  return map(size, (u, v, out) => {
    x = Math.floor(u * size);
    y = Math.floor(v * size);
    const k = strength * size * 0.5;
    // A slope of 1 (45 degrees) is stored as 1.
    out[0] = 0.5 + 0.5 * (at(x + 1, y) - at(x - 1, y)) * k;
    out[1] = 0.5 + 0.5 * (at(x, y + 1) - at(x, y - 1)) * k;
    out[2] = at(x, y);
    out[3] = tone(u, v, at(x, y));
  });
}

/** R soft clouds, G finer clouds, B spots, A streaks along v. */
const clouds = () => map(256, (u, v, out) => {
  const [a] = cells(u, v, 14, 71);
  out[0] = (fbm(u, v, 3, 5, 11) - 0.5) * 1.7 + 0.5;
  out[1] = (fbm(u, v, 9, 5, 29) - 0.5) * 1.7 + 0.5;
  out[2] = Math.max(0, 1 - a * 1.6) * (0.4 + 0.6 * value(u * 14, v * 14, 14, 5));
  out[3] = 0.65 * value(u * 48, v * 4, 4 * 12, 83) + 0.35 * value(u * 96, v * 8, 8 * 12, 89);
});

/** Hollows of many sizes: most cells have none, a few have a deep one. 0 outside .. 1 at the bottom. */
function hollows(u: number, v: number, n: number, seed: number, share: number): number {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
  let deep = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (((xi + i) % n) + n) % n, cy = (((yi + j) % n) + n) % n;
    if (hash(cx, cy, seed + 2) > share) continue;
    const size = hash(cx, cy, seed + 3);
    const radius = 0.12 + 0.6 * size * size, turn = hash(cx, cy, seed + 4) * Math.PI, flat = 0.45 + 0.55 * hash(cx, cy, seed + 5);
    const dx = xi + i + hash(cx, cy, seed) - x, dy = yi + j + hash(cx, cy, seed + 1) - y;
    const a = (dx * Math.cos(turn) + dy * Math.sin(turn)) / radius, b = (dy * Math.cos(turn) - dx * Math.sin(turn)) / (radius * flat);
    const d = a * a + b * b;
    if (d < 1) deep = Math.max(deep, (1 - d) * (1 - d) * (0.35 + 0.65 * size) * radius);
  }
  return deep;
}

/** Weathered fine-grained limestone: a softly dressed face, sand grain, a few solution pits and hairline cracks. */
const stone = () => relief(512, 0.0085, (u, v) => {
  const wu = u + 0.03 * (fbm(u, v, 6, 4, 131) - 0.5), wv = v + 0.03 * (fbm(u, v, 6, 4, 137) - 0.5);
  const at = (q: number) => ((q % 1) + 1) % 1;
  const patch = smooth(Math.max(0, Math.min(1, fbm(u, v, 3, 3, 41) * 3 - 1.1)));
  const pits = hollows(at(wu), at(wv), 17, 3, 0.42) * 0.8 * patch + hollows(at(wu), at(wv), 47, 7, 0.4) * 0.55 * (0.25 + 0.75 * patch);
  const [a, b] = cells(at(wu + 0.05 * (fbm(u, v, 4, 5, 151) - 0.5)), at(wv + 0.05 * (fbm(u, v, 4, 5, 157) - 0.5)), 3, 163);
  const crack = Math.max(0, 1 - (b - a) * 60) * smooth(Math.max(0, Math.min(1, fbm(u, v, 4, 3, 167) * 4 - 2)));
  return Math.max(0, Math.min(1, 0.42 + 0.42 * fbm(u, v, 5, 7, 13, 0.55) + 0.09 * fbm(u, v, 128, 2, 19) - pits - crack * 0.22));
}, (u, v, h) => 0.5 + (fbm(u, v, 8, 6, 53) - 0.5) * 1.1 + (h - 0.6) * 0.6);

/** Broken stones, each with a flat face of its own: how far to the joint (0 there), and the height of the face at this place, about 0. Smooth bumps look like leather. */
function chips(u: number, v: number, n: number, seed: number): [number, number, number] {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
  let a = 9, b = 9, ex = 0, ey = 0, mx = 0, my = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (((xi + i) % n) + n) % n, cy = (((yi + j) % n) + n) % n;
    const dx = xi + i + hash(cx, cy, seed) - x, dy = yi + j + hash(cx, cy, seed + 1) - y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < a) { b = a; a = d; ex = dx; ey = dy; mx = cx; my = cy; } else if (d < b) b = d;
  }
  const lean = (k: number) => hash(mx, my, seed + k) * 2 - 1;
  return [b - a, 0.16 * lean(2) + 0.42 * (ex * lean(3) + ey * lean(4)), hash(mx, my, seed + 5)];
}
/** Worn asphalt: broken stone of 4 to 12 mm in dark binder, a tile is half a metre. The tops are rolled flat, between them the binder has sunk. */
const asphalt = () => relief(512, 0.0052, (u, v) => {
  const wu = u + 0.006 * (fbm(u, v, 24, 2, 91) - 0.5), wv = v + 0.006 * (fbm(u, v, 24, 2, 97) - 0.5), at = (q: number) => ((q % 1) + 1) % 1;
  const [gap, face, there] = chips(at(wu), at(wv), 46, 23), [gap2, face2] = chips(at(wu), at(wv), 97, 37);
  const lost = Math.max(0, fbm(u, v, 9, 3, 59) - 0.6) * 2.4; // stones that have gone
  const big = (there > 0.72 ? 0 : Math.min(1, gap * 4.2)) * (1 - Math.min(1, lost)), small = Math.min(1, gap2 * 3.4);
  const between = 0.16 + small * (0.24 + 0.5 * face2);
  return Math.max(0, Math.min(1, between + (0.66 + face - between) * big + 0.05 * (fbm(u, v, 128, 2, 19) - 0.5)));
}, (u, v) => { const [a] = cells(u, v, 46, 23); return 0.25 + 0.6 * value(Math.floor(u * 46) + 0.5, Math.floor(v * 46) + 0.5, 46, 7) * (a < 0.45 ? 1 : 0.4); });

/** Plain weave, 24 by 24 threads a tile, with a thicker ripstop thread every 12. */
const weave = () => relief(512, 0.008, (u, v) => {
  const n = 24;
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
  const over = (xi + yi) % 2 === 0;
  const warp = Math.sin(Math.PI * (x - xi)), weft = Math.sin(Math.PI * (y - yi));
  const thick = (xi % 12 === 0 && over) || (yi % 12 === 0 && !over) ? 0.35 : 0;
  return Math.min(1, 0.15 + 0.5 * (over ? Math.sqrt(warp) * (0.5 + 0.5 * weft) : Math.sqrt(weft) * (0.5 + 0.5 * warp)) + thick * 0.8);
}, (u, v) => fbm(u, v, 24, 3, 47));

/** Ripples for still and running water. RG slope, B height, A foam cells. */
const ripples = () => relief(256, 0.02, (u, v) => fbm(u, v, 4, 5, 101, 0.45), (u, v) => {
  const [a, b] = cells(u, v, 12, 113), [c, d] = cells(u, v, 31, 127);
  return Math.max(0, Math.min(1, 1 - Math.min((b - a) * 2.2, (d - c) * 3 + 0.25)));
});

export const pictures = { stone, asphalt, weave, clouds, ripples };
export type PictureName = keyof typeof pictures;
export const SIZE: Record<PictureName, number> = { stone: 512, asphalt: 512, weave: 512, clouds: 256, ripples: 256 };
