/** What lies in road and pavement besides stones: gully grates, caps of valves, glass lights over the cellars, steel plates, patches of asphalt, leaves where the water has left them. Owner: O3. */
import type { BlockId, CrossingId } from '../../contracts';
import type { Heap } from './house';
import { RAMPS, type Spot2, crossingAt, lowAt, radiusOf } from './ground';
import { Sheet } from './sheet';
import { type Lot, BLOCKS, CROSSINGS, STREET, profile } from './survey';
import lenses from './vault.json';
import { pick, roll } from './windows';

const { kerb: K, front: F } = STREET, IRON = 0x25272a, RUSTY = 0x54463c;
const LEAF = [0x8f6d20, 0x6f4a1c, 0x553717, 0xa07f2a, 0x463721, 0x7a5a1e] as const;
/** The film's puddle lies here, nothing else does. */
const FREE = { canalGrand: [96, 103], broomeSpring: [0, 0] } as const;

/** Heights in the frame of a block: u is x, o is -d. */
const top = (s: Sheet, x0: number, x1: number, d0: number, d1: number, up: number, y = (x: number) => profile(x)) => s.quad([x0, y(x0) + up, -d0], [x1, y(x1) + up, -d0], [x1, y(x1) + up, -d1], [x0, y(x0) + up, -d1]);

/** A grate over a gully at the kerb: a frame, bars across the stream, black below. */
function grate(s: Sheet, side: number, d: number): void {
  const a = side * (K - 0.02), b = side * (K - 0.47), x0 = Math.min(a, b), x1 = Math.max(a, b), l = 0.86;
  s.paint(0x060607); top(s, x0, x1, d, d + l, 0.003);
  s.paint(IRON, 1.7);
  top(s, x0, x0 + 0.045, d, d + l, 0.014); top(s, x1 - 0.045, x1, d, d + l, 0.014); top(s, x0, x1, d, d + 0.045, 0.014); top(s, x0, x1, d + l - 0.045, d + l, 0.014);
  for (let k = 0; k < 13; k++) top(s, x0 + 0.045, x1 - 0.045, d + 0.075 + k * 0.057, d + 0.103 + k * 0.057, 0.012);
  top(s, (x0 + x1) / 2 - 0.02, (x0 + x1) / 2 + 0.02, d + 0.04, d + l - 0.04, 0.0125);
}
/** The cap of a water or gas valve in its collar. */
function cap(s: Sheet, x: number, d: number, r: number, light: number): void {
  const n = 10, y = profile(x), at = (q: number, i: number, h: number) => { const a = (2 * Math.PI * i) / n; return [x + Math.cos(a) * q, y + h, -d + Math.sin(a) * q] as const; };
  const ring = (r0: number, h0: number, r1: number, h1: number) => { for (let i = 0; i < n; i++) s.quad(at(r0, i, h0), at(r0, i + 1, h0), at(r1, i + 1, h1), at(r1, i, h1)); };
  s.paint(IRON, light);
  ring(0.001, 0.008, r * 0.62, 0.007); ring(r * 0.62, 0.007, r * 0.66, -0.004); ring(r * 0.7, -0.004, r * 0.74, 0.01); ring(r * 0.74, 0.01, r, 0.01); ring(r, 0.01, r + 0.012, -0.004);
  s.box(x - r * 0.3, x + r * 0.3, y, y + 0.013, -d - 0.008, -d + 0.008, false);
}
/** Where two steel plates lie over an open trench. */
const PLATES: Readonly<Record<BlockId, number>> = { canalGrand: 88.2, broomeSpring: 39.5 }, PLATE = { x0: 0.75, x1: 2.55, high: 0.024, long: 1.24 } as const;
/** Their tops and the wedge of cold asphalt round them, for the mesh that has the mirror of the wet road: painted as iron they lay there like boards of pale wood. */
function plates(s: Sheet, d: number): void {
  const { x0, x1, high: h, long } = PLATE, m = d + long, e = d + 2 * long, y = profile(x0) + h, r = (x: number, q: number) => 0.13 + 0.05 * Math.sin(x * 7 + q * 5);
  for (const [a, b, up] of [[d, m - 0.006, 0], [m + 0.006, e, 0.004]] as const) s.quad([x0, y + up, -a], [x1, y - 0.012 + up, -a], [x1, y - 0.012 + up, -b], [x0, y + up, -b]);
  for (let k = 0; k < 8; k++) {
    const a = d + (2 * long * k) / 8, b = d + (2 * long * (k + 1)) / 8;
    s.quad([x0 - r(a, 1), profile(x0 - 0.15), -a], [x0, y - 0.002, -a], [x0, y - 0.002, -b], [x0 - r(b, 1), profile(x0 - 0.15), -b]);
    s.quad([x1, y - 0.014, -a], [x1 + r(a, 2), profile(x1 + 0.15), -a], [x1 + r(b, 2), profile(x1 + 0.15), -b], [x1, y - 0.014, -b]);
  }
  for (let k = 0; k < 6; k++) {
    const a = x0 + ((x1 - x0) * k) / 6, b = x0 + ((x1 - x0) * (k + 1)) / 6;
    s.quad([a, profile(a), -d + r(a, 3)], [b, profile(b), -d + r(b, 3)], [b, y - 0.014, -d], [a, y - 0.014, -d]);
    s.quad([a, y - 0.01, -e], [b, y - 0.01, -e], [b, profile(b), -e - r(b, 4)], [a, profile(a), -e - r(a, 4)]);
  }
}
/** The cut edges of the plates, two holes for the hook in each, a bead of weld. */
function edges(s: Sheet, d: number): void {
  const { x0, x1, high: h, long } = PLATE, y = profile(x0) + h, at = (x: number, up: number) => y + up - 0.0066 * (x - x0);
  for (const [a, up] of [[d, 0], [d + long + 0.006, 0.004]] as const) {
    s.paint(RUSTY, 0.3).quad([x0, y - h, -a], [x1, y - h - 0.012, -a], [x1, y - 0.012 + up, -a], [x0, y + up, -a]);
    s.paint(0x050505); for (const q of [x0 + 0.14, x1 - 0.18]) s.quad([q, at(q, up + 0.001), -a - 0.14], [q + 0.05, at(q + 0.05, up + 0.001), -a - 0.14], [q + 0.05, at(q + 0.05, up + 0.001), -a - 0.19], [q, at(q, up + 0.001), -a - 0.19]);
  }
}
/** One wet leaf on the ground: seven uneven corners round a middle that lies a little higher, a stalk. A square of 5 cm in one colour is seen as what it is from 6 m (S3, 01:21). */
function leaf(s: Sheet, x: number, y: number, d: number, size: number, r: (k: number) => number): void {
  const turn = 6.283 * r(8), c = Math.cos(turn), e = Math.sin(turn), wide = 0.62 + 0.3 * r(9), at = (u: number, v: number, up: number): [number, number, number] => [x + (u * c - v * e) * size, y + up, -d + (u * e + v * c) * size];
  const rim = [[1.25, 0.05], [0.5, 0.95], [0.18, 0.5], [-0.42, 0.86], [-0.95, 0.12], [-0.4, -0.82], [0.2, -0.46], [0.52, -0.9]].map(([u, v], i) => at(u! * (0.86 + 0.28 * r(20 + i)), v! * wide * (0.86 + 0.28 * r(30 + i)), 0.001 + 0.007 * r(40 + i) ** 2)), hub = at(0.05, 0, 0.003 + 0.004 * r(10));
  const tint = LEAF[Math.floor(r(11) * LEAF.length)]!, light = 0.3 + 0.5 * r(12);
  // Two corners of the rim and the hub each: half of the leaf lies darker, folded along its rib.
  for (let i = 0; i < 8; i += 2) { s.paint(tint, light * (i < 4 ? 1 : 0.72)); s.quad(hub, rim[(i + 2) % 8]!, rim[i + 1]!, rim[i]!); }
}
/** The better dice (`roll`): with `pick` every fifth leaf lay 12 cm further than the one before, in the same turn and colour: the row of yellow squares by the kerb.
 * Wet leaves: thick along the kerb before a grate, a line where a puddle ends, a few anywhere. */
function leaves(s: Sheet, id: BlockId, d0: number, d1: number, grates: readonly number[]): void {
  const n = id === 'canalGrand' ? 7 : 8, long = d1 - d0;
  for (let i = 0; i < 420; i++) {
    const r = (k: number) => roll(i + Math.round(d0) * 11, k, 60 + n), kind = r(1), side = r(2) < 0.5 ? -1 : 1;
    let x = side * (K - 0.02 - 0.42 * r(3) ** 2.2), d = d0 + long * r(4);
    if (kind < 0.35) { const g = grates[Math.floor(r(5) * grates.length)]!; d = g - 0.05 - 1.6 * r(4) ** 2; if (d < d0 || d > d1) continue; }
    else if (kind > 0.8) { x = side * (K - 0.05) * r(6); const low = lowAt(id, x, d); if (low < 0.12 || low > 0.4) continue; }
    else if (kind > 0.72) x = side * (K + 0.25 + (F - K - 0.6) * r(6));
    leaf(s, x, profile(x) + 0.005, d, 0.024 + 0.022 * r(7), r);
  }
}
/** Between metre d0 and d1 of a block. */
export function paving(heap: Heap, id: BlockId, d0: number, d1: number): void {
  heap.frame = { x: 0, z: 0, ux: 1, uz: 0, ox: 0, oz: 1 };
  const long = BLOCKS[id].length, n = id === 'canalGrand' ? 1 : 2, [free, until] = FREE[id], inside = (d: number) => d >= d0 && d < d1;
  const grates = [7.4, long * 0.52, long - 8.6];
  if (heap.coarse) return;
  if (inside(PLATES[id])) edges(heap.get('stone'), PLATES[id]);
  const s = heap.get('steel');
  for (const d of grates) if (inside(d)) for (const side of [-1, 1]) grate(s, side, d);
  for (let i = 0; i < 26; i++) {
    const x = (pick(i, 1, 70 + n) - 0.5) * 2 * (i % 3 ? F - 0.7 : K - 0.6), d = 3 + (long - 6) * pick(i, 2, 70 + n);
    if (inside(d) && (d < free || d > until) && Math.abs(Math.abs(x) - K - 0.05) > 0.5) cap(s, x, d, i % 4 ? 0.085 : 0.14, 1.2 + pick(i, 3, 70 + n));
  }
  leaves(heap.get('stone'), id, d0, d1, grates);
}

/** One panel of pavement glass (art/street/vault.py): its size, and in the picture four of them with round lenses below each other, beside them four with square ones. */
const PANEL = { wide: 1.28, deep: 0.64 } as const;
/** Brick houses with glass before them too: the iron ones between Broome and Spring stand on platforms. */
const CELLARS: ReadonlySet<string> = new Set(['56', '55', '84-86']);
const LENSES = lenses as ReadonlyArray<{ readonly row: number; readonly col: number; readonly half: number; readonly at: number[][] }>;
/**
 * Pavement glass before an iron house: cast panels full of small thick lenses that gave light to the cellar. Here and there a plate of ribbed steel has taken the place of one, or cement.
 * Below two or three of them somebody still has a lamp on. `taken`: the leaves over the cellar stairs. The panels of a block are one mesh (index.ts).
 */
export function cellarLights(heap: Heap, lot: Lot, foot: number, taken: ReadonlyArray<readonly [number, number]>, seed: number): void {
  // Before 36 the whole strip along the wall, three deep.
  const strip = lot.id === '36';
  if (heap.coarse || (!strip && lot.material !== 'iron' && lot.material !== 'metal' && !CELLARS.has(lot.id))) return;
  const { wide, deep } = PANEL, s = heap.get('steel'), glass = heap.get('vault'), y = (o: number) => foot - STREET.fall * o + 0.004, n = Math.floor((lot.width - 0.5) / wide), rows = strip ? 3 : 2, first = (lot.width - n * wide) / 2;
  const under = (i: number) => taken.some(([l, r]) => first + i * wide < r + 0.08 && first + (i + 1) * wide > l - 0.08), last = strip ? n : Math.min(n, 4);
  // The lamp hangs where two panels lie free beside each other. Before 36 there are two: one beyond the cellar doors, one in the middle of the picture of the wet pavement.
  const col = strip || roll(seed, 1, 64) < 0.5 ? 0 : 1, spots = Array.from({ length: Math.max(0, last - 1) }, (_, i) => i).filter((i) => !under(i) && !under(i + 1));
  const glow = strip ? spots.reduce((a, i) => (Math.abs(i - 11) < Math.abs(a - 11) ? i : a), 0) : roll(seed, 2, 64) < 0.6 && spots.length ? spots[Math.floor(roll(seed, 3, 64) * spots.length)]! : -9;
  const lamps = strip ? [glow, 5] : [glow];
  let made = 0;
  for (let i = 0; i < n && (strip || made < 8); i++) for (let j = 0; j < rows; j++) {
    const a = first + i * wide, b = a + wide, o = 0.12 + j * deep, e = o + deep, q = roll(seed + i, j, 65), lamp = lamps.find((g) => i >= g && i < g + 2) ?? -9, lit = lamp >= 0 && (j === 1 || j === 0 && i === glow);
    if (under(i) || (!strip && !lit && q < 0.1)) continue;
    made++;
    if (q > 0.86 && !lit && !strip) {
      // Ribbed steel, one in three newer and paler, none in the wet strip before 36: it mirrors the sky as a flat blue square. The ribs of neighbours are not in line.
      const light = roll(seed + i, j, 71) < 0.3 ? 2.1 : 0.85 + 0.45 * roll(seed + i, j, 72), h = (z: number) => y(z) + 0.006, shift = 0.06 * roll(seed + i, j, 73), x0 = a + 0.006, x1 = b - 0.006, o0 = o + 0.006, o1 = e - 0.006;
      s.paint(light > 2 ? 0x34353a : IRON, light); s.quad([x0, h(o1), o1], [x1, h(o1), o1], [x1, h(o0), o0], [x0, h(o0), o0]);
      s.paint(light > 2 ? 0x34353a : IRON, light * 1.25);
      for (let u = x0 + 0.05 + shift; u < x1 - 0.03; u += 0.06) {
        const q0 = o0 + 0.025, q1 = o1 - 0.025, w = 0.014, up = 0.0065;
        s.quad([u - w, h(q1), q1], [u, h(q1) + up, q1], [u, h(q0) + up, q0], [u - w, h(q0), q0]); s.quad([u, h(q1) + up, q1], [u + w, h(q1), q1], [u + w, h(q0), q0], [u, h(q0) + up, q0]);
      }
      for (const [u, z] of [[x0 + 0.03, o0 + 0.03], [x1 - 0.03, o1 - 0.03]] as const) s.box(u - 0.012, u + 0.012, h(z), h(z) + 0.005, z - 0.012, z + 0.012, false);
      continue;
    }
    // Any of four, any of its four ways round. Whole ones where light comes through.
    const row = lit ? ((i + j) % 2 ? 0 : col ? 3 : 2) : Math.floor(roll(seed + i, j, 66) * 4), left = roll(seed + i, j, 67) < 0.5, back = roll(seed + i, j, 68) < 0.5, u0 = (col + (left ? 1 : 0)) / 2, u1 = (col + (left ? 0 : 1)) / 2, v0 = (row + (back ? 1 : 0)) / 4, v1 = (row + (back ? 0 : 1)) / 4;
    glass.picture([a, y(e), e], [b, y(e), e], [b, y(o), o], [a, y(o), o], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]);
    if (!lit) continue;
    const { half, at } = LENSES.find((l) => l.row === row && l.col === col)!, r = half * 0.74;
    for (const [k, [pu, pv]] of at.entries()) {
      const d = roll(seed + i * 3 + j, k, 69), u = a + (left ? wide - pu! : pu!), z = o + (back ? deep - pv! : pv!), h = y(z) + 0.0035, m = 0.41 * r;
      // Strongest over the lamp, dim at the edge of its light, and dirt under a few.
      const far = Math.hypot(u - (first + (lamp + 1) * wide), z - 1.05) / 1.25; if (d < 0.12 + 0.75 * far * far) continue;
// The lamp shows as a soft spot, a little off the middle of the lens on its side; towards the iron it is dark.
      const du = first + (lamp + 1) * wide - u, dz = 1.05 - z, l = Math.hypot(du, dz) + 1e-3, base = 0.9 - 0.95 * far - 0.5 * (d - 0.12), off = 0.3 * r * Math.min(1, l / 0.6);
      const core = [u + (off * du) / l, h, z + (off * dz) / l, Math.max(0.12, base)] as const, rim = (k: number) => { const [x, w] = (col ? [[-r, r], [0, r], [r, r], [r, 0], [r, -r], [0, -r], [-r, -r], [-r, 0]] : [[-m, r], [m, r], [r, m], [r, -m], [m, -r], [-m, -r], [-r, -m], [-r, m]])[k % 8]!; return [u + x!, h, z + w!, Math.max(0, base - 0.55 + (0.2 * (x! * du + w! * dz)) / (l * r))] as const; };
      for (let k = 0; k < 8; k += 2) heap.blinds.push({ room: 'tailor', frame: heap.frame, u0: u, u1: u, y0: h, y1: h, at: z, share: 1, corners: [core, rim(k), rim(k + 1), rim(k + 2)] });
    }
  }
}

/** Where the road was opened and closed with asphalt: [x0, x1, share of the block, metres long]. None long and narrow in the middle of the road: a long lens makes a sheet of cardboard of it (O1, 00:57), and a hole mended there lay before her like a pancake. */
const PATCHES = [[-2.95, -1.7, 0.15, 4.2], [-4.1, 4.1, 0.575, 0.7], [1.6, 3.05, 0.75, 2.4], [-3.45, -2.65, 0.84, 7.2]] as const;
/** One course of setts. */
const COURSE = 0.128;
/** How wet it is there, for the attribute `low`: asphalt lies a finger above the stones and only dips fill, steel mirrors. */
export function soak(id: BlockId, x: number, d: number): number {
  const from = PLATES[id];
  // The tongues at both ends belong to the crossing: its water runs on over them. Drier, they lay there as a pale lip across the street.
  if (Math.min(d, BLOCKS[id].length - d) < 1.1) return 0;
  return x > PLATE.x0 - 0.25 && x < PLATE.x1 + 0.25 && d > from - 0.25 && d < from + 2 * PLATE.long + 0.25 ? 0 : lowAt(id, x, d) - 0.42;
}
export function patches(id: BlockId): Sheet {
  const s = new Sheet(), turn = id === 'canalGrand' ? 1 : -1, long = BLOCKS[id].length;
  s.frame({ x: 0, z: 0, ux: 1, uz: 0, ox: 0, oz: 1 });
  PATCHES.forEach(([p, q, share, l], i) => {
    const x0 = turn > 0 ? p : -q, x1 = turn > 0 ? q : -p, d = share * long, wide = x1 - x0, m = Math.max(3, Math.round(wide / 0.24)), n = Math.max(6, Math.round(l / (COURSE / 2))), kerb = wide > 6;
    // A trench is sawn, a hole is dug, but after some winters both have crumbled: with ruler edges a trench was a plank of light before her (O1, 04:33).
    const sawn = l > 6 || kerb;
    const inset = (k: number, side: number) => {
      const z = (l * k) / n, end = Math.min(z, l - z), fine = 0.1 * (cloud(z * 4.3, side * 5 + i, 69) - 0.5) + 0.05 * (cloud(z * 15, side * 9 + i, 68) - 0.5);
      if (kerb) return 0;
      return sawn ? 0.16 * cloud(z * 0.9 + 7 * side, i * 3.7, 66) + 0.12 * Math.max(0, 1 - end / 0.3) ** 2 + fine : Math.min(0.3 * wide, 0.36 * cloud(z * 1.3 + 7 * side, i * 3.7, 66) + 0.24 * wide * Math.max(0, 1 - end / 0.8) ** 1.6) + fine;
    };
    /** `e`: 0 on the asphalt .. 1 the last crumbs, below the stones there. */
    const point = (j: number, k: number, e: number) => {
      const a = x0 + inset(k, 0), b = x1 - inset(k, 1), out = e * (0.03 + 0.09 * cloud(k * 0.9 + j, j * 1.3 + i * 5, 67)), end = k === 0 ? -1 : k === n ? 1 : 0;
      const x = a + ((b - a) * j) / m + (kerb ? 0 : j === 0 ? -out : j === m ? out : 0), wave = (e2: number) => 0.12 * (cloud(x * 5, i * 3 + e2, 70) - 0.5) + 0.05 * (cloud(x * 13, i * 3 + e2, 71) - 0.5), z = (l * k) / n + wave(-1) * (1 - k / n) + (wave(1) * k) / n + end * out;
      return [x, profile(x) + 0.006 - 0.011 * e, -(d + z)] as const;
    };
    const up = [0, 1, 0] as const, face = (...q: [ReturnType<typeof point>, ReturnType<typeof point>, ReturnType<typeof point>, ReturnType<typeof point>]) => s.quad(...q, [up, up, up, up]);
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < m; j++) face(point(j, k, 0), point(j + 1, k, 0), point(j + 1, k + 1, 0), point(j, k + 1, 0));
      face(point(0, k, 1), point(0, k, 0), point(0, k + 1, 0), point(0, k + 1, 1)); face(point(m, k, 0), point(m, k, 1), point(m, k + 1, 1), point(m, k + 1, 0));
    }
    for (let j = 0; j < m; j++) { face(point(j, 0, 1), point(j + 1, 0, 1), point(j + 1, 0, 0), point(j, 0, 0)); face(point(j, n, 0), point(j + 1, n, 0), point(j + 1, n, 1), point(j, n, 1)); }
  });
  // Where the setts meet the asphalt of a crossing nobody has cut a line: it was rolled over the first courses, in tongues, and has crumbled there (S5, 04:59: one straight edge across the whole street).
  // Laid of small pieces: some are missing, and at every edge they dip under what lies beside them, so that no line is drawn anywhere.
  const half = STREET.kerb - 0.02, size = 0.085, n = 2 * Math.round(half / size), first = -4, last = 15;
  for (const far of [false, true]) {
    const e = far ? 40 : 0;
    /** Where the wheels run (ground.ts and `markings` have the same tracks) it was dragged further in and has broken up: there the stones look through. */
    const wheels = (x: number) => Math.max(Math.exp(-(((Math.abs(x) - 0.8) / 0.34) ** 2)), Math.exp(-(((Math.abs(x) - 2.3) / 0.38) ** 2)));
    const lies = (k: number, r: number): boolean => {
      const x = -half + (2 * half * (k + 0.5)) / n, z = (r + 0.5) * size, crumb = 0.7 * cloud(x * 3.3 + e, z * 4.1 + 9, 77) + 0.3 * cloud(x * 8.3 + e, z * 8.3 + 9, 73);
      if (k < 0 || k >= n || r < first || r > last) return false;
      if (z < 0) return -z < 0.08 + 0.28 * cloud(x * 0.9 + e, 3, 76) + 0.2 * (crumb - 0.5);
      const w = wheels(x), solid = 0.1 + 0.8 * cloud(x * 0.62 + e, 11, 72) ** 2 + 0.3 * cloud(x * 2.3 + e, 3, 73);
      return z < 0.06 || z < solid * (1 - 0.35 * w) + 0.3 * (crumb - 0.5) || (z < 1.3 * w && crumb > 0.47 + 0.2 * z);
    };
    const at = (k: number, r: number) => {
      const whole = lies(k, r) && lies(k - 1, r) && lies(k, r - 1) && lies(k - 1, r - 1), side = k === 0 || k === n;
      const x = -half + (2 * half * k) / n + (side ? 0 : 0.05 * (cloud(k * 0.83 + e, r * 0.83, 74) - 0.5)), z = r * size + 0.05 * (cloud(k * 0.83 + e, r * 0.83 + 50, 75) - 0.5);
      return [x, profile(x) + (whole || (side && r > first) ? 0.006 : -0.005), -(far ? long - z : z)] as const;
    }, up = [0, 1, 0] as const;
    for (let k = 0; k < n; k++) for (let r = first; r <= last; r++) if (lies(k, r)) { const q = [at(k, r), at(k + 1, r), at(k + 1, r + 1), at(k, r + 1)] as const; if (far) s.quad(q[3], q[2], q[1], q[0], [up, up, up, up]); else s.quad(...q, [up, up, up, up]); }
  }
  plates(s, PLATES[id]);
  return s;
}

/** Steady noise without corners, 0..1, one step a metre. */
export const cloud = (x: number, y: number, k: number): number => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p: number, q: number) => pick(i + p + 400, j + q + 400, k);
  return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
};
/** What is painted and set into the asphalt of a crossing: bars to walk on, a line to stop at, the middle of the cross street, seams of tar, covers, gullies. All worn as the wheels run. */
export function markings(id: CrossingId): Sheet {
  const s = new Sheet(), { length: L, pavement: p } = CROSSINGS[id], n = id === 'grand' ? 3 : 7, spot: Spot2 = { height: 0, surface: 'asphalt' }, up = 0.004;
  s.frame({ x: 0, z: 0, ux: 1, uz: 0, ox: 0, oz: 1 });
  const y = (x: number, d: number, more = up) => { crossingAt(id, x, Math.min(L - 1e-3, Math.max(1e-3, d)), spot); return spot.height + more; };
  const hump = (q: number, at: number, w: number) => Math.exp(-(((q - at) / w) ** 2));
  /** How much of the paint is left: wheels take it in four tracks along Greene and in four along the cross street. */
  const left = (x: number, d: number) => {
    const z = Math.abs(d - L / 2), a = Math.abs(x), wheels = a < K ? Math.max(hump(a, 0.8, 0.3), hump(a, 2.3, 0.34)) : Math.max(hump(z, 0.9, 0.35), hump(z, 2.6, 0.4));
    // It does not fade evenly: it flakes off down to the asphalt, and what stays is dirty.
    const q = 1.18 - 0.5 * wheels - 0.5 * cloud(x * 2.3, d * 2.3, 70 + n) - 0.75 * cloud(x * 5.2, d * 5.2, 71 + n), bare = Math.min(1, Math.max(0, (q - 0.2) / 0.22));
    return 0.05 + 0.95 * bare * bare * (3 - 2 * bare) * (0.72 + 0.28 * cloud(x * 1.1, d * 1.1, 77));
  };
  const white = (x: number, d: number, light: number) => { const k = left(x, d); return [0.062 + (0.58 * light - 0.062) * k, 0.063 + (0.57 * light - 0.063) * k, 0.066 + (0.53 * light - 0.066) * k] as const; };
  /** A strip of thick paint, in small pieces, so that it can wear. Its edge is never cut clean. */
  const strip = (x0: number, x1: number, d0: number, d1: number, light: number, fine = 0.085) => {
    const m = Math.max(1, Math.round((x1 - x0) / fine)), k = Math.max(1, Math.round((d1 - d0) / fine)), at = (i: number, j: number) => {
      const x = x0 + ((x1 - x0) * i) / m, d = d0 + ((d1 - d0) * j) / k, off = (q: number) => 0.028 * (cloud(x * 9 + q, d * 9, 72) - 0.5);
      return [x + (i === 0 || i === m ? off(3) : 0), d + (j === 0 || j === k ? off(7) : 0)] as const;
    };
    for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) {
      const c = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as const, [a, b, e, f] = c;
      s.quad([a[0], y(...a), -a[1]], [b[0], y(...b), -b[1]], [e[0], y(...e), -e[1]], [f[0], y(...f), -f[1]], undefined, c.map(([x, d]) => white(x, d, light)));
    }
  };
  const light = (i: number, j: number) => 0.82 + 0.3 * pick(i, j, 73 + n);
  // Bars over Greene Street, in line with the pavements of the cross street, and over the cross street, in line with those of Greene.
  for (const far of [false, true]) for (let i = 0; i < 8; i++) { const x = -K + 0.32 + i * 1.02, a = far ? L - p + 0.12 : 0.22, b = a + p - 0.34; strip(x, x + 0.46, a, b, light(i, far ? 1 : 0)); }
  const wide = L - 2 * p, bars = Math.floor((wide - 0.5) / 1.02);
  for (const e of [-1, 1]) for (let i = 0; i < bars; i++) { const d = p + (wide - (bars - 1) * 1.02 - 0.46) / 2 + i * 1.02, a = e > 0 ? 4.75 : -7.35; strip(a, a + 2.6, d, d + 0.46, light(i, e + 5)); }
  // Traffic of the cross street comes from the left and stops 1.2 m before them. Its two lanes, and a line along the parked cars.
  strip(-8.95, -8.6, p + 0.25, L - p - 0.25, 1, 0.115);
  for (const e of [-1, 1]) for (let x = 9.6; x < 46; x += 9) { const a = e > 0 ? x : -x - 3; strip(a, a + 3, L / 2 - 0.05, L / 2 + 0.05, 0.9, 0.3); }
  for (const e of [-1, 1]) strip(e > 0 ? 9.2 : -34, e > 0 ? 34 : -9.6, L - p - 2.32, L - p - 2.2, 0.8, 0.4);
  // Tar in the seams between two pavers and along cracks.
  const seam = (points: ReadonlyArray<readonly [number, number]>, k: number, wide2: number) => {
    s.paint(0x141416, 0.7);
    for (let i = 1; i < points.length; i++) {
      const [ax, ad] = points[i - 1]!, [bx, bd] = points[i]!, long = Math.hypot(bx - ax, bd - ad), m = Math.max(1, Math.round(long / 0.24)), nx = -(bd - ad) / long, nd = (bx - ax) / long;
      const at = (j: number, e: number) => { const t = j / m, w = 0.09 * (cloud(i * 5 + t * long * 1.6, k, 74) - 0.5) * Math.min(1, 6 * t * (1 - t) + 0.2), h = wide2 * (0.6 + 0.8 * cloud(i * 3 + t * long * 3.1, k + 9, 75)), x = ax + (bx - ax) * t + nx * (w + e * h), d = ad + (bd - ad) * t + nd * (w + e * h); return [x, y(x, d, 0.0055), -d] as const; };
      for (let j = 0; j < m; j++) s.quad(at(j, -1), at(j + 1, -1), at(j + 1, 1), at(j, 1));
    }
  };
  seam([[-46, L / 2 + 0.35], [-20, L / 2 + 0.3], [-3.1, L / 2 + 0.42], [2.2, L / 2 + 0.3], [20, L / 2 + 0.38], [46, L / 2 + 0.3]], 1, 0.02);
  seam([[-3.4, 0.05], [-3.0, p + 1.1], [-1.6, p + 2.7], [-1.35, L / 2 + 0.3]], 2, 0.018); seam([[2.9, L - 0.1], [2.5, L - p - 1.2], [3.3, L - p - 2.6], [5.8, L / 2 + 0.4]], 3, 0.02);
  seam([[0.6, p + 0.4], [1.5, p + 1.5], [1.3, p + 3.2], [2.2, L / 2 + 0.3]], 4, 0.014); seam([[-7.9, p + 0.2], [-6.6, p + 1.9], [-6.9, L / 2 + 0.3]], 5, 0.016); seam([[7.8, L - p - 0.2], [8.9, L - p - 2.1], [8.2, L / 2 + 0.4]], 6, 0.016);
  // Covers: two of the sewer and the steam, some valves.
  const lid = (x: number, d: number, q: number, tone: number) => {
    const m = q > 0.2 ? 24 : 10, at = (t: number, i: number, h: number) => { const a = (2 * Math.PI * i) / m, u = x + Math.cos(a) * t, v = d + Math.sin(a) * t; return [u, y(u, v, h), -v] as const; };
    const ring = (r0: number, h0: number, r1: number, h1: number) => { for (let i = 0; i < m; i++) s.quad(at(r0, i + 1, h0), at(r0, i, h0), at(r1, i, h1), at(r1, i + 1, h1)); };
    s.paint(IRON, tone); ring(q, 0.007, q + 0.05, 0.007); ring(q + 0.05, 0.007, q + 0.06, 0.001); s.paint(0x050506); ring(q - 0.012, 0.004, q, 0.004); s.paint(IRON, tone * 1.1);
    if (q < 0.2) { ring(0.001, 0.007, q - 0.012, 0.007); return; }
    ring(0.001, 0.006, q * 0.3, 0.006); ring(q * 0.34, 0.009, q * 0.4, 0.009); ring(q * 0.4, 0.004, q - 0.012, 0.004);
    for (let i = 0; i < m; i++) for (const t of [0.46, 0.62, 0.78]) { const a = (2 * Math.PI * (i + (t > 0.6 && t < 0.7 ? 0.5 : 0))) / m, u = x + Math.cos(a) * q * t, v = d + Math.sin(a) * q * t, w = 0.026 * (0.6 + t * 0.6); s.quad([u - w, y(u, v, 0.0085), -v + w], [u + w, y(u, v, 0.0085), -v + w], [u + w, y(u, v, 0.0085), -v - w], [u - w, y(u, v, 0.0085), -v - w]); }
  };
  lid(1.65, L / 2 - 1.5, 0.34, 1.5); lid(-5.9, L / 2 + 1.9, 0.38, 1.3); lid(12.5, L / 2 - 1.2, 0.34, 1.4);
  for (const [x, d, q] of [[-2.35, p + 1.3, 0.085], [-2.0, p + 1.62, 0.085], [3.3, L / 2 + 1.1, 0.14], [6.4, p + 0.7, 0.085], [-0.4, L - p - 1.0, 0.085], [-10.4, L / 2 - 1.1, 0.14]] as const) lid(x, d, q, 1.2 + pick(Math.round(x * 10) + 200, n, 76));
  // Gullies where the cross street runs down to its kerbs.
  for (const [x, far] of [[8.4, false], [-10.2, true], [9.6, true]] as const) {
    const d0 = far ? L - p - 0.47 : p + 0.02, d1 = d0 + 0.45, bar = (a: number, b: number, c: number, e: number, h: number) => s.quad([a, y(a, c, h), -c], [b, y(b, c, h), -c], [b, y(b, e, h), -e], [a, y(a, e, h), -e]);
    s.paint(0x050506); bar(x, x + 0.86, d0, d1, 0.004); s.paint(IRON, 1.6); bar(x, x + 0.05, d0, d1, 0.012); bar(x + 0.81, x + 0.86, d0, d1, 0.012); bar(x, x + 0.86, d0, d0 + 0.045, 0.012); bar(x, x + 0.86, d1 - 0.045, d1, 0.012);
    for (let i = 0; i < 13; i++) bar(x + 0.075 + i * 0.057, x + 0.105 + i * 0.057, d0 + 0.045, d1 - 0.045, 0.011);
  }
  // Two strokes and a number of the people who look for pipes before they dig.
  for (const [x, d, turn, c] of [[2.7, p + 1.9, 0.3, 0x2b5a96], [-3.3, L / 2 + 1.2, -0.5, 0xb8512a]] as const) for (const [a, b, long] of [[0, 0, 0.8], [0.62, 0.09, 0.2], [0.62, -0.09, 0.2]] as const) {
    const t = turn + (b > 0 ? 2.6 : b < 0 ? -2.6 : 0), u = x + a * Math.cos(turn), v = d + a * Math.sin(turn), ex = Math.cos(t) * long, ed = Math.sin(t) * long, nx = -Math.sin(t) * 0.014, nd = Math.cos(t) * 0.014;
    s.paint(c, 0.6); s.quad([u - nx, y(u, v), -(v - nd)], [u + ex - nx, y(u + ex, v + ed), -(v + ed - nd)], [u + ex + nx, y(u + ex, v + ed), -(v + ed + nd)], [u + nx, y(u, v), -(v + nd)]);
  }
  // In each ramp a plate of domes that one feels through the shoe, red once, trodden grey in the middle, a dome missing here and there.
  const r = radiusOf(id);
  for (const sx of [-1, 1]) for (const far of [false, true]) for (const [i, mid] of RAMPS.at.entries()) {
    const tone = 0.9 + 0.4 * roll(i + 2 * (far ? 1 : 0), sx + 2, 90 + n), at = (a: number, t: number, h: number) => { const q = r - t, x = K + r - q * Math.cos(a), z = p - r + q * Math.sin(a), d = far ? L - z : z; return [sx * x, y(sx * x, d, h), -d] as const; };
    // Which way round the corners run depends on the side: the face has to look up.
    const lie = (a: ReturnType<typeof at>, b: ReturnType<typeof at>, c: ReturnType<typeof at>, e: ReturnType<typeof at>) => { if ((sx > 0) === far) s.quad(a, b, c, e); else s.quad(b, a, e, c); };
    const cells = 11, rows = 5, wide = RAMPS.half * 0.94, t0 = 0.2, deep = 0.56;
    for (let k = 0; k < 6; k++) { const a0 = mid - wide + (2 * wide * k) / 6, a1 = mid - wide + (2 * wide * (k + 1)) / 6; s.paint(0x7a3b30, tone * (k === 2 || k === 3 ? 0.8 : 1)); lie(at(a0, t0 + deep, 0.004), at(a0, t0, 0.004), at(a1, t0, 0.004), at(a1, t0 + deep, 0.004)); }
    for (let c = 0; c < cells; c++) for (let q = 0; q < rows; q++) {
      if (roll(c + 13 * i + (far ? 40 : 0), q + 7 * (sx + 1), 91 + n) < 0.05) continue;
      const a = mid - wide + (2 * wide * (c + 0.5)) / cells, t = t0 + (deep * (q + 0.5)) / rows, e = 0.0135, w = e / r;
      s.paint(0x8a4a3c, tone * 1.1); lie(at(a - w, t + e, 0.0095), at(a - w, t - e, 0.0095), at(a + w, t - e, 0.0095), at(a + w, t + e, 0.0095));
    }
  }
  // Leaves in the gutters.
  for (let i = 0; i < 90; i++) {
    const g = (k: number) => roll(i, k, 80 + n), x = (g(1) < 0.5 ? -1 : 1) * (7.4 + 9 * g(2)), d = g(3) < 0.5 ? p + 0.08 + 0.33 * g(4) ** 2 : L - p - 0.08 - 0.33 * g(4) ** 2;
    leaf(s, x, y(x, d, 0.006), d, 0.024 + 0.022 * g(5), g);
  }
  return s;
}
