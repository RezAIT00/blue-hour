/**
 * What time has added to a front: rain that carries rust and soot down from every ledge, splashes along the foot, downpipes between the houses, air conditioners,
 * house numbers, bells, awnings, vents. All of it goes into the meshes of house.ts, no draw more. Owner: O3.
 */
import type { Heap } from './house';
import type { Sheet } from './sheet';
import { FOOT, type Lot, type Opening, floorOf, openings } from './survey';
import { cloud } from './paving';
import { pick, roll } from './windows';

type Three = readonly [number, number, number];
/** What stays of a paint under a run of water: iron rust, soot, lime. */
const RUST: Three = [0.62, 0.36, 0.2], SOOT: Three = [0.42, 0.41, 0.42], LIME: Three = [1.25, 1.22, 1.16];

/** Dirt that needs no faces of its own: splashes at the foot, soot below every ledge, each storey a little different. */
export function grimeOf(lot: Lot, seed: number): (u: number, y: number, o: number) => number {
  const ledges = lot.storeys.map((_, i) => floorOf(lot, i + 1)), old = 0.75 + 0.5 * pick(seed, 3, 81);
  return (u, y, o) => {
    let k = 1 - 0.38 * old * Math.exp(-Math.max(0, y - FOOT) / 0.45);
    for (const h of ledges) if (y < h && y > h - 1.6 && o < 0.1) k *= 1 - 0.3 * old * Math.exp(-(h - y) / 0.5);
    // Broad clouds, so that no two metres of one wall are the same.
    return k * (0.95 + 0.07 * Math.sin(u * 0.83 + seed) * Math.sin(y * 0.61 + seed * 1.7));
  };
}
/** The paint of the survey, a little warmer or colder, faded or fresh: no two neighbours have painted from one tin. */
export function paintOf(lot: Lot, color: number, seed: number): number {
  const a = 0.8 + 0.27 * pick(seed, 5, 82), w = 0.13 * (pick(seed, 6, 82) - 0.5), k = [a * (1 + w), a, a * (1 - w)], c = [16, 8, 0].map((s, i) => Math.min(255, Math.round(((color >> s) & 255) * k[i]!)));
  return lot.material === 'brick' ? color : (c[0]! << 16) | (c[1]! << 8) | c[2]!;
}

/** Runs below the sills of one storey: water leaves a sill at its ends and where it has a crack. */
export function runs(s: Sheet, lot: Lot, seed: number, storey: number, edges: ReadonlyArray<readonly [number, number]>, sill: number, foot: number, out: (bay: number) => number): void {
  const by = lot.material === 'iron' || lot.material === 'metal' ? RUST : SOOT, room = sill - 0.14 - foot;
  if (room < 0.15) return;
  edges.forEach(([a, b], i) => {
    const o = out(i) + 0.003;
    for (let k = 0; k < 4; k++) {
      const q = roll(seed + storey * 41, i * 5 + k, 83);
      if (q > (k < 2 ? 0.62 : 0.3)) continue;
      const u = k === 0 ? a + 0.05 : k === 1 ? b - 0.05 : a + 0.15 + (b - a - 0.3) * roll(seed + storey, i * 5 + k, 84);
      s.stain(u, sill - 0.141, 0.05 + 0.13 * roll(seed, i * 5 + k + storey, 85), Math.min(room, 0.25 + 1.0 * roll(seed + storey, i + k * 7, 86)), o + k * 0.0004, k === 3 ? LIME : by);
    }
  });
}
/** Runs out of a ledge at height `y` along the whole front, and below fixings of the fire escape. */
export function ledgeRuns(s: Sheet, w: number, y: number, o: number, seed: number, by: 'rust' | 'soot', room = 0.9): void {
  if (room < 0.12) return;
  for (let u = 0.3, k = 0; u < w - 0.2; k++) {
    u += 0.25 + 1.5 * roll(seed, k, 87);
    if (u < w - 0.15) s.stain(u, y, 0.06 + 0.22 * roll(seed, k, 88), Math.min(room, 0.2 + 0.7 * roll(seed, k, 89)), o + 0.002 + (k % 3) * 0.0004, by === 'rust' ? RUST : SOOT);
  }
}

/** Courses of the brick (art/street/bricks.py) and the length of one stone, metres. */
const COURSE = 1.6256 / 24, STONE = 0.2032;
/**
 * A brick house that was painted once and never again, one storey of it: soot has run down from the belt over the broad piers, and the paint has come off stone by stone, in some places
 * whole square metres of it, in most none: where the wall stays wet under a belt, and at its ends. `under`: the brick below the paint. `sill`, `head`: of the windows.
 */
export function wornPaint(s: Sheet, lot: Lot, seed: number, storey: number, edges: ReadonlyArray<readonly [number, number]>, y0: number, y1: number, sill: number, head: number, paint: number, under: number): void {
  const w = lot.width, cuts: ReadonlyArray<readonly [number, number]> = [[0.25, edges[0]![0] - 0.2], ...edges.slice(1).map(([a], i) => [edges[i]![1] + 0.2, a - 0.2] as const), [edges[edges.length - 1]![1] + 0.2, w - 0.25]];
  s.paint(paint);
  cuts.forEach(([a, b], i) => {
    const q = (k: number) => roll(seed + storey * 53 + i * 7, k, 141);
    if (b - a > 0.4) for (let k = 0, n = Math.floor(3.6 * q(1)); k < n; k++) s.stain(a + (b - a) * (0.08 + 0.84 * q(2 + k)), y1 - 0.13, 0.1 + 0.4 * q(6 + k) ** 2, (y1 - y0) * (0.2 + 0.65 * q(10 + k)), 0.0025 + k * 0.0004, SOOT);
  });
  const bare = (u: number, y: number): boolean => {
    const wide = cloud(u * 0.42 + (seed % 97), y * 0.5 + storey * 3.1, 143);
    if (wide < 0.45) return false;
    return 0.62 * wide + 0.26 * cloud(u * 1.7, y * 2.3 + 31, 144) + 0.2 * cloud(u * 5.3, y * 11 + 7, 145) + 0.09 * Math.exp((y - y1) / 0.7) + 0.12 * Math.exp(-Math.min(u, w - u) / 0.7) > 0.765;
  };
  for (let c = Math.ceil((y0 + 0.16) / COURSE); (c + 1) * COURSE < y1 - 0.14; c++) {
    const y = (c + 0.5) * COURSE, shift = ((c % 24) % 2) * STONE / 2, beside = y > sill - 0.3 && y < head + 0.42;
    let from = -1;
    for (let k = 0; ; k++) {
      const u0 = k * STONE - shift, u1 = u0 + STONE, end = u1 > w - 0.12, on = !end && u0 > 0.02 && !(beside && edges.some(([a, b]) => u1 > a - 0.2 && u0 < b + 0.2)) && bare((u0 + u1) / 2, y);
      if (on && from < 0) from = u0;
      if (!on && from >= 0) { s.paint(under, 0.78 + 0.4 * roll(seed + c * 3, k, 142)).face(from + 0.004, u0 - 0.004, y - COURSE / 2 + 0.004, y + COURSE / 2 - 0.002, 0.0045); from = -1; }
      if (end) break;
    }
  }
}

/** A pipe from the gutter to the pavement where two houses meet, with collars, clamps and a shoe. */
export function downpipe(heap: Heap, lot: Lot, u: number, seed: number): void {
  const s = heap.get('castIron').paint(lot.material === 'brick' ? 0x3b3431 : lot.trim, 0.8), top = lot.height + FOOT - 0.8, r = 0.05, o = 0.1;
  if (heap.coarse) { s.face(u - r, u + r, FOOT, top, o + r); return; }
  s.lathe(u, o, [[r, FOOT + 0.12], [r, top]], 5);
  s.box(u - 0.16, u + 0.16, top, top + 0.26, 0, 0.26);
  for (let y = FOOT + 0.12, k = 0; y < top; y += 2.6 + 0.3 * pick(seed, k++, 91)) { s.lathe(u, o, [[r + 0.014, y], [r + 0.014, y + 0.09], [r, y + 0.1]], 5); s.box(u - 0.09, u + 0.09, y + 1.2, y + 1.23, 0, o + r + 0.008); }
  s.quad([u - r, FOOT, 0.32], [u + r, FOOT, 0.32], [u + r, FOOT + 0.12, o + r], [u - r, FOOT + 0.12, o + r]);
}

/** An air conditioner in the lower half of a window, on two brackets, with the drip it has left on the wall. */
function cooler(heap: Heap, o: Opening, u: number, back: number, wall: Sheet, seed: number): void {
  const y0 = o.y - o.height / 2 + 0.03, h = 0.42, w = 0.31, front = back + 0.62, s = heap.get('steel').paint([0x8d8b82, 0x9d978a, 0x74777a][Math.floor(pick(seed, o.bay, 92) * 3)]!);
  s.box(u - w, u + w, y0, y0 + h, back, front);
  if (heap.coarse) return;
  // Fins at the front and at the side, the plywood that closes the window beside it.
  for (let k = 0; k < 9; k++) { const y = y0 + 0.05 + k * 0.037; s.quad([u - w + 0.04, y, front + 0.012], [u + w - 0.04, y, front + 0.012], [u + w - 0.04, y + 0.022, front + 0.001], [u - w + 0.04, y + 0.022, front + 0.001]); }
  s.paint(0x3a3b3c); for (const q of [u - w + 0.08, u + w - 0.1]) { s.box(q, q + 0.02, y0 - 0.03, y0, back + 0.1, front - 0.05); s.quad([q, y0 - 0.4, back + 0.42], [q + 0.02, y0 - 0.4, back + 0.42], [q + 0.02, y0 - 0.03, front - 0.08], [q, y0 - 0.03, front - 0.08]); }
  heap.get('stone').paint(0x6e6555).face(o.at - o.lot.at - o.width / 2, o.at - o.lot.at + o.width / 2, y0 - 0.03, y0 + h, back + 0.03);
  wall.stain(u + 0.05, y0 - 0.2, 0.2, 0.9, back + 0.425, RUST);
}
/** On which windows: some upstairs where nobody opens and no fire escape stands. */
export function coolers(heap: Heap, lot: Lot, seed: number, wall: Sheet, deep: number, free: (o: Opening) => boolean): void {
  for (const o of openings(lot)) if (o.storey && pick(seed + o.storey * 7, o.bay, 93) < 0.09 && free(o)) cooler(heap, o, o.at - lot.at + (o.width - 0.7) * 0.4 * (pick(seed, o.bay + o.storey, 94) - 0.5), -deep, wall, seed);
}

/** Strokes of the ten numerals on a grid of 2 by 4, drawn by us. */
/** Strokes of a sign painter on a field 2 wide and 4 high: bows as [middle x, y, half width, half height, from, to] in degrees, or straight lines through points. */
const bow = (x: number, y: number, w: number, h: number, from: number, to: number): Array<readonly [number, number]> => { const n = Math.max(3, Math.round(Math.abs(to - from) / 30)); return Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [x + w * Math.cos(a), y + h * Math.sin(a)] as const; }); };
const NUMERALS: ReadonlyArray<ReadonlyArray<ReadonlyArray<readonly [number, number]>>> = [
  [bow(1, 2, 0.92, 2, 0, 360)], [[[0.35, 3.25], [1.1, 4], [1.1, 0]], [[0.45, 0], [1.75, 0]]], [[...bow(0.95, 2.95, 0.85, 1.05, 165, -35), [0.05, 0], [1.95, 0]]], [bow(0.9, 3.02, 0.8, 0.98, 150, -90), bow(0.9, 1.04, 0.98, 1.04, 90, -150)],
  [[[1.45, 0], [1.45, 4], [0, 1.25], [2, 1.25]]], [[[1.75, 4], [0.4, 4], [0.25, 2.2], ...bow(0.92, 1.3, 1, 1.3, 120, -150)]], [bow(1, 1.25, 0.95, 1.25, 0, 360), [[1.6, 4], [0.75, 3.1], [0.2, 2.1], [0.05, 1.25]]], [[[0.05, 3.55], [0.05, 4], [1.95, 4], [1.1, 1.9], [0.75, 0]]],
  [bow(1, 3.03, 0.76, 0.97, 0, 360), bow(1, 1.05, 0.96, 1.05, 0, 360)], [bow(1, 2.75, 0.95, 1.25, 0, 360), [[0.4, 0], [1.25, 0.9], [1.8, 1.9], [1.95, 2.75]]],
];
/** Capitals of the same brush: [width, strokes]. Only what the words on the shops need. */
const CAPITALS: Readonly<Record<string, readonly [number, ReadonlyArray<ReadonlyArray<readonly [number, number]>>]>> = {
  A: [2.5, [[[0, 0], [1.25, 4], [2.5, 0]], [[0.45, 1.35], [2.05, 1.35]]]], B: [1.9, [[[0.1, 0], [0.1, 4]], [[0.1, 4], ...bow(0.95, 3.05, 0.75, 0.95, 90, -90), [0.1, 2.1]], [[0.95, 2.1], ...bow(1, 1.05, 0.9, 1.05, 90, -90), [0.1, 0]]]],
  C: [2.6, [bow(1.6, 2, 1.55, 2, 48, 312)]], E: [1.7, [[[0.1, 0], [0.1, 4]], [[0.1, 4], [1.7, 4]], [[0.1, 2.1], [1.4, 2.1]], [[0.1, 0], [1.7, 0]]]], F: [1.6, [[[0.1, 0], [0.1, 4]], [[0.1, 4], [1.65, 4]], [[0.1, 2.1], [1.35, 2.1]]]],
  G: [2.8, [[...bow(1.6, 2, 1.55, 2, 48, 325), [2.75, 1.75], [1.8, 1.75]]]], H: [2.3, [[[0.1, 0], [0.1, 4]], [[2.2, 0], [2.2, 4]], [[0.1, 2.05], [2.2, 2.05]]]], I: [0.2, [[[0.1, 0], [0.1, 4]]]], K: [2.1, [[[0.1, 0], [0.1, 4]], [[1.95, 4], [0.1, 1.6]], [[0.8, 2.45], [2.1, 0]]]],
  L: [1.6, [[[0.1, 4], [0.1, 0]], [[0.1, 0], [1.6, 0]]]], M: [2.8, [[[0.1, 0], [0.2, 4]], [[0.2, 4], [1.4, 0.7]], [[1.4, 0.7], [2.6, 4]], [[2.6, 4], [2.7, 0]]]], N: [2.3, [[[0.1, 0], [0.1, 4]], [[0.1, 4], [2.2, 0]], [[2.2, 0], [2.2, 4]]]], O: [3, [bow(1.5, 2, 1.45, 2, 0, 360)]],
  P: [1.8, [[[0.1, 0], [0.1, 4]], [[0.1, 4], ...bow(0.9, 2.95, 0.9, 1.05, 90, -90), [0.1, 1.9]]]], R: [2, [[[0.1, 0], [0.1, 4]], [[0.1, 4], ...bow(0.9, 2.98, 0.85, 1.02, 90, -90), [0.1, 1.96]], [[0.95, 1.96], [2, 0]]]], S: [1.8, [[...bow(0.9, 3, 0.8, 1, 30, 270), ...bow(0.9, 1.02, 0.88, 1.02, 90, -150)]]],
  T: [2.2, [[[0, 4], [2.2, 4]], [[1.1, 4], [1.1, 0]]]], Y: [2.3, [[[0, 4], [1.15, 1.9], [2.3, 4]], [[1.15, 1.9], [1.15, 0]]]],
};
/** Figures or capitals, `high` metres tall, their middle at u, in the paint of the sheet. */
function letters(heap: Heap, s: Sheet, text: string, u: number, y: number, o: number, high: number, bold: number, gap: number): void {
  // On the right side of the street a front is a mirror image: its words are written from the other end.
  const f = heap.frame, back = -f.uz * f.ox + f.ux * f.oz < 0, m = (q: number) => (back ? 2 * u - q : q), k = high / 4, t = high * bold;
  const of = (c: string) => (c === ' ' ? [1.4, []] as const : /\d/.test(c) ? [2, NUMERALS[+c]!] as const : c === '-' ? [2, [[[0.4, 2], [1.6, 2]]]] as const : CAPITALS[c]!);
  let x = u - ([...text].reduce((n, c) => n + of(c)[0] + gap, -gap) * k) / 2;
  for (const c of text) {
    const [wide, lines] = of(c);
    for (const line of lines) for (let i = 1; i < line.length; i++) {
      // Thin across, thick down, as a flat brush does it.
      const [x0, y0] = line[i - 1]!, [x1, y1] = line[i]!, [ax, ay, bx, by] = [x + x0 * k, y + y0 * k, x + x1 * k, y + y1 * k], l = Math.hypot(bx - ax, by - ay);
      if (l < 1e-5) continue;
      const w = t * (0.55 + 0.75 * (Math.abs(by - ay) / l) ** 2), dx = (bx - ax) / l, dy = (by - ay) / l, over = w * 0.25;
      const [cx, cy, ex, ey] = [ax - dx * over, ay - dy * over, bx + dx * over, by + dy * over], p = [m(cx + dy * w), cy - dx * w, o] as const, q = [m(ex + dy * w), ey - dx * w, o] as const, d = [m(ex - dy * w), ey + dx * w, o] as const, e = [m(cx - dy * w), cy + dx * w, o] as const;
      if (back) s.quad(e, d, q, p); else s.quad(p, q, d, e);
    }
    x += (wide + gap) * k;
  }
}
/** The number of the house in brass, `high` metres tall, its middle at u. */
export function number(heap: Heap, text: string, u: number, y: number, o: number, high: number): void {
  if (!heap.coarse) letters(heap, heap.get('steel').paint(0xb08a48, 1.6), text, u, y, o + 0.012, high, 0.07, 0.95);
}
/** What is sold behind the window, over it: one plain word, no name. */
const TRADE: Readonly<Record<string, readonly string[]>> = { ceramics: ['CERAMICS', 'POTTERY'], books: ['BOOKS', 'BOOKS'], tailor: ['TAILOR', 'CLOTHIER'], gallery: ['GALLERY', 'PRINTS'], lamps: ['LAMPS', 'LIGHTING'], cafe: ['COFFEE', 'COFFEE'], flowers: ['FLORIST', 'FLORIST'], press: ['PRINTER', 'PRESS'], office: ['ARCHITECT', 'ARCHITECT'] };
export function sign(heap: Heap, room: string, a: number, b: number, y: number, o: number, high: number, c: number, seed: number): void {
  const words = TRADE[room.replace('_dim', '')];
  if (heap.coarse || !words) return;
  const pale = ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255) > 380, q = pick(seed, 1, 101), text = words[q < 0.5 ? 0 : 1]!;
  const gilt = pick(seed, 2, 101) < (pale ? 0.3 : 0.6), s = heap.get('steel').paint(gilt ? 0xb08a48 : pale ? 0x17181a : 0xd9d2c0, gilt ? 1.6 : 1);
  letters(heap, s, text, (a + b) / 2, y, o, Math.min(high, ((b - a) * 4) / (text.length * 3.6)), gilt ? 0.055 : 0.065, 1.5);
}

/** Cloth over a shop, let down: a slope in stripes, a hem with waves, arms. Or rolled up in its box. */
export function awning(heap: Heap, a: number, b: number, y: number, o: number, open: boolean, seed: number): void {
  const frame = heap.get('steel').paint(0x2b2c2d), cloth = [[0x24382f, 0xa39c8b], [0x432320, 0xa0967f], [0x202b39, 0x9f998d], [0x303030, 0x303030]][Math.floor(pick(seed, 1, 95) * 4)] as [number, number];
  if (!open) { frame.box(a, b, y - 0.09, y + 0.09, o, o + 0.2); heap.get('stone').paint(cloth[0], 0.8).box(a + 0.04, b - 0.04, y - 0.15, y - 0.09, o + 0.1, o + 0.17); return; }
  const n = heap.coarse ? 1 : Math.max(4, Math.round((b - a) / 0.22)), far = o + 1.15, low = y - 0.72, s = heap.get('stone');
  for (let k = 0; k < n; k++) {
    const u0 = a + ((b - a) * k) / n, u1 = a + ((b - a) * (k + 1)) / n, sag = (u: number) => -0.035 * Math.sin((Math.PI * 4 * (u - a)) / (b - a)) ** 2;
    s.paint(cloth[k % 2]!, 0.75);
    const m = (y + low) / 2 - 0.05, z = (o + far) / 2;
    s.quad([u0, m + sag(u0), z], [u1, m + sag(u1), z], [u1, y, o], [u0, y, o]); s.quad([u0, low, far], [u1, low, far], [u1, m + sag(u1), z], [u0, m + sag(u0), z]);
    s.quad([u1, low - 0.004, far], [u0, low - 0.004, far], [u0, y - 0.004, o], [u1, y - 0.004, o]);
    const w = (u0 + u1) / 2; s.quad([u0, low - 0.17, far + 0.01], [w, low - 0.22, far + 0.015], [w, low, far], [u0, low, far]); s.quad([w, low - 0.22, far + 0.015], [u1, low - 0.17, far + 0.01], [u1, low, far], [w, low, far]);
  }
  frame.box(a, b, y - 0.02, y + 0.06, o, o + 0.08); frame.box(a, b, low - 0.015, low + 0.015, far - 0.03, far);
  if (!heap.coarse) for (const u of [a + 0.05, b - 0.08]) { frame.quad([u, low - 0.02, far - 0.02], [u + 0.03, low - 0.02, far - 0.02], [u + 0.03, y - 0.95, o + 0.02], [u, y - 0.95, o + 0.02]); frame.quad([u + 0.03, y - 0.92, o + 0.02], [u, y - 0.92, o + 0.02], [u, low + 0.01, far - 0.02], [u + 0.03, low + 0.01, far - 0.02]); }
}

/** Leaves of cast iron round the neck of a column at u, o: two rows, each bends outwards and curls over at its tip. `r` radius of the neck, from y0 to y1. */
export function leafage(s: Sheet, u: number, o: number, r: number, y0: number, y1: number): void {
  const h = y1 - y0;
  for (const [row, n, foot, tip, reach] of [[0, 5, 0, 0.56, 1.42], [1, 4, 0.18, 0.96, 1.72]] as const) for (let i = 0; i < n; i++) {
    const a = Math.PI * ((i + 0.5) / n - 0.5) * 1.08, c = Math.cos(a), d = Math.sin(a), half = (r * 1.55) / n + 0.012;
    // Along the leaf: how far out, how high, how wide.
    const line = [[1.0, foot, 0.8], [1.06, foot + (tip - foot) * 0.55, 1.05], [(1.06 + reach) / 2 + 0.06, tip - 0.02, 0.85], [reach, tip - 0.1, 0.3]] as const;
    const at = (k: number, side: number) => { const [q, y, w] = line[k]!, f = r * q + row * 0.004; return [u + d * f + c * half * w * side, y0 + h * y, o + c * f - d * half * w * side] as const; };
    for (let k = 1; k < line.length; k++) s.quad(at(k - 1, -1), at(k - 1, 1), at(k, 1), at(k, -1));
  }
}

/** Small teeth under a cornice, plain plates between its brackets. */
export function teeth(s: Sheet, a: number, b: number, y: number, o: number, corner = 0.11): void {
  const n = Math.max(1, Math.round((b - a) / 0.26));
  for (let k = 0; k < n; k++) { const u = a + ((b - a) * (k + 0.22)) / n; const v = u + corner, l = y - 0.13, f = o + 0.1; s.face(u, v, l, y, f); s.quad([v, l, f], [v, l, o], [v, y, o], [v, y, f]); s.quad([u, l, o], [u, l, f], [u, y, f], [u, y, o]); s.quad([u, l, o], [v, l, o], [v, l, f], [u, l, f]); } // their tops touch the ledge
}
/** A raised frame on a flat piece of iron. */
export function plate(s: Sheet, u0: number, u1: number, y0: number, y1: number, o: number, t = 0.035, up = 0.03): void {
  if (u1 - u0 < 0.16 || y1 - y0 < 0.16) return;
  // One ring after the other from the outer edge inwards: [how far in, how far out]. Mitred, with a slope down to the panel.
  const line = [[0, 0], [0.006, up], [t, up], [t + 0.016, 0]] as const;
  for (let i = 1; i < line.length; i++) {
    const [p, h] = line[i - 1]!, [q, k] = line[i]!, a = o + h, b = o + k;
    s.quad([u0 + p, y0 + p, a], [u1 - p, y0 + p, a], [u1 - q, y0 + q, b], [u0 + q, y0 + q, b]); s.quad([u1 - p, y0 + p, a], [u1 - p, y1 - p, a], [u1 - q, y1 - q, b], [u1 - q, y0 + q, b]);
    s.quad([u1 - p, y1 - p, a], [u0 + p, y1 - p, a], [u0 + q, y1 - q, b], [u1 - q, y1 - q, b]); s.quad([u0 + p, y1 - p, a], [u0 + p, y0 + p, a], [u0 + q, y0 + q, b], [u0 + q, y1 - q, b]);
  }
}
/** A steel box with a lid at the foot of a wall: meters, a hose, the letters. A vent with slats. */
export function boxes(heap: Heap, lot: Lot, u: number, seed: number): void {
  if (heap.coarse) return;
  const s = heap.get('steel'), y = FOOT + 0.75 + 0.3 * pick(seed, 2, 96), kind = pick(seed, 3, 96);
  if (kind < 0.55) { s.paint(0x6a6d6c).box(u - 0.13, u + 0.13, y, y + 0.4, 0, 0.13); s.paint(0x3a3d3e).box(u - 0.1, u + 0.1, y + 0.2, y + 0.34, 0.13, 0.135); s.paint(0x55585a); for (const q of [-0.06, 0.05]) s.box(u + q, u + q + 0.024, FOOT, y, 0.03, 0.055); s.box(u - 0.01, u + 0.014, y + 0.4, floorOf(lot, 1) - 0.4, 0.02, 0.045); }
  else { s.paint(0x77756c).box(u - 0.17, u + 0.17, y + 1.1, y + 1.44, 0, 0.03); for (let k = 0; k < 7; k++) s.quad([u - 0.14, y + 1.13 + k * 0.042, 0.055], [u + 0.14, y + 1.13 + k * 0.042, 0.055], [u + 0.14, y + 1.165 + k * 0.042, 0.032], [u - 0.14, y + 1.165 + k * 0.042, 0.032]); }
}

/** A round body standing at u, o, seen from all sides: [radius, y] from below. */
function round(s: Sheet, u: number, o: number, line: ReadonlyArray<readonly [number, number]>, sides: number): void {
  for (let k = 1; k < line.length; k++) {
    const [r0, y0] = line[k - 1]!, [r1, y1] = line[k]!;
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides, b = (2 * Math.PI * (i + 1)) / sides;
      s.quad([u + Math.sin(a) * r0, y0, o + Math.cos(a) * r0], [u + Math.sin(b) * r0, y0, o + Math.cos(b) * r0], [u + Math.sin(b) * r1, y1, o + Math.cos(b) * r1], [u + Math.sin(a) * r1, y1, o + Math.cos(a) * r1]);
    }
  }
}
/** A leg or a brace of angle iron between two places, `t` thick. */
function strut(s: Sheet, a: Three, b: Three, t: number): void {
  s.quad([a[0] - t, a[1], a[2] + t], [a[0] + t, a[1], a[2] + t], [b[0] + t, b[1], b[2] + t], [b[0] - t, b[1], b[2] + t]);
  s.quad([a[0] + t, a[1], a[2] - t], [a[0] - t, a[1], a[2] - t], [b[0] - t, b[1], b[2] - t], [b[0] + t, b[1], b[2] - t]);
  s.quad([a[0] + t, a[1], a[2] + t], [a[0] + t, a[1], a[2] - t], [b[0] + t, b[1], b[2] - t], [b[0] + t, b[1], b[2] + t]);
  s.quad([a[0] - t, a[1], a[2] - t], [a[0] - t, a[1], a[2] + t], [b[0] - t, b[1], b[2] + t], [b[0] - t, b[1], b[2] - t]);
}
/** What stands on the roofs against the sky: a cedar tank on legs, chimneys at the party walls, the house over the stairs, a rail, pipes. */
export function roof(heap: Heap, lot: Lot, seed: number): void {
  const y = lot.height + FOOT - 0.35, w = lot.width, brick = heap.get('brick'), steel = heap.get('steel'), stone = heap.get('stone'), few = heap.coarse, tank = pick(seed, 1, 97) < 0.42 && w > 7 && lot.crown !== 'mansard';
  if (tank) {
    const u = w * (0.3 + 0.4 * pick(seed, 2, 97)), o = -2.3, r = 1.45, foot = y + 3.1 + 1.4 * pick(seed, 3, 97), high = 3.3;
    steel.paint(0x35322f);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { strut(steel, [u + a * 1.15, y, o + b * 1.15], [u + a * 1.0, foot, o + b * 1.0], 0.07); if (!few) strut(steel, [u + a * 1.13, y + 0.4, o + b * 1.13], [u - b * 1.0, foot - 0.1, o + a * 1.0], 0.025); }
    steel.box(u - 1.5, u + 1.5, foot - 0.12, foot + 0.02, o - 1.5, o + 1.5);
    // Staves of cedar gone grey, hoops closer together below, where the water presses.
    stone.paint(0x6b5a48); round(stone, u, o, [[r, foot + 0.02], [r * 0.96, foot + high]], few ? 8 : 18);
    stone.paint(0x4a443d); round(stone, u, o, [[r * 1.08, foot + high - 0.04], [0.05, foot + high + 1.05]], few ? 8 : 18);
    if (!few) { steel.paint(0x2b2826); for (let k = 0; k < 9; k++) { const h = foot + 0.16 + high * 0.92 * (k / 8) ** 1.25; round(steel, u, o, [[r * 1.012 - 0.02 * (k / 8), h], [r * 1.012 - 0.02 * (k / 8), h + 0.035]], 18); } steel.box(u + r - 0.1, u + r + 0.02, y, foot + 0.3, o - 0.05, o + 0.05); for (let h = y + 0.3; h < foot + high; h += 0.32) steel.box(u - 0.19, u + 0.19, h, h + 0.025, o + r + 0.06, o + r + 0.085, false); for (const q of [-0.2, 0.18]) steel.box(u + q, u + q + 0.03, y, foot + high + 0.2, o + r + 0.055, o + r + 0.09, false); }
  }
  for (const [k, side] of [[4, 0.55], [5, w - 0.55]] as const) {
    if (pick(seed, k, 97) > 0.6) continue;
    const h = 1.3 + 1.2 * pick(seed, k, 98), o = -1.2 - 2.4 * pick(seed, k, 99), half = 0.42;
    brick.paint(0x6b4a40).box(side - half, side + half, y - 0.4, y + h + 0.35, o - 0.8, o); stone.paint(0x8a8274).box(side - half - 0.06, side + half + 0.06, y + h + 0.35, y + h + 0.47, o - 0.86, o + 0.06);
    if (!few) for (const q of [-0.2, 0.2]) { stone.paint(0x8c4f3a); round(stone, side + q, o - 0.4, [[0.11, y + h + 0.47], [0.09, y + h + 0.95], [0.12, y + h + 1.0]], 8); }
  }
  if (!tank && w > 6.5 && pick(seed, 6, 97) < 0.6) {
    // The house over the stairs, with its lamp off, and a skylight beside it.
    const u = w * (0.25 + 0.5 * pick(seed, 7, 97)), o = -1.9; brick.paint(0x5c4a42);
    brick.quad([u - 1.1, y, o], [u + 1.1, y, o], [u + 1.1, y + 2.5, o], [u - 1.1, y + 2.5, o]); brick.quad([u + 1.1, y, o], [u + 1.1, y, o - 3], [u + 1.1, y + 1.2, o - 3], [u + 1.1, y + 2.5, o]); brick.quad([u - 1.1, y, o - 3], [u - 1.1, y, o], [u - 1.1, y + 2.5, o], [u - 1.1, y + 1.2, o - 3]);
    steel.paint(0x2f3133).quad([u - 1.2, y + 2.55, o + 0.1], [u + 1.2, y + 2.55, o + 0.1], [u + 1.2, y + 1.2, o - 3.05], [u - 1.2, y + 1.2, o - 3.05]);
  }
  if (few) return;
  steel.paint(0x3a3835);
  if (pick(seed, 8, 97) < 0.5) { const o = -0.55, a = 0.4, b = w - 0.4, n = Math.round((b - a) / 1.5); for (const h of [0.55, 1.0]) steel.box(a, b, y + 0.35 + h, y + 0.385 + h, o, o + 0.035); for (let i = 0; i <= n; i++) steel.box(a + ((b - a) * i) / n, a + ((b - a) * i) / n + 0.04, y, y + 1.38, o, o + 0.04, false); }
  for (let k = 0; k < 3; k++) { const u = 0.8 + (w - 1.6) * pick(seed, 20 + k, 97), h = 0.8 + 1.3 * pick(seed, 24 + k, 97); round(steel, u, -0.9 - k * 0.5, [[0.05, y], [0.05, y + h], [0.1, y + h + 0.02], [0.02, y + h + 0.14]], 6); }
}
