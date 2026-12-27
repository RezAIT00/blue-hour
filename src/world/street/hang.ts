/**
 * What hangs out over the pavement: painted boards on brackets, long flags of cloth. In the photographs of the street they are what one sees between the fronts, edge on, one behind the other.
 * Pictures of what is sold, drawn by us, no word and no name. All of it goes into the sheets of house.ts, no draw more. Owner: O3.
 */
import type { Heap } from './house';
import type { BlockId } from '../../contracts';
import { anchorsOf, hatchesOf } from './layout';
import { BLOCKS, type Lot, bayEdges, floorOf } from './survey';
import { isDark, pick, roomOf, usesOf } from './windows';

type Spot = readonly [number, number];
type Four = readonly [Spot, Spot, Spot, Spot];
/** A board or a flag on a pier at u: its upper edge at `top`, its picture, and how it is painted. */
export interface Hung { readonly u: number; readonly top: number; readonly wide: number; readonly high: number; readonly kind: 'board' | 'disc' | 'cloth'; readonly picture: string; readonly paint: readonly [number, number]; readonly bend: number }

/** On a field from 0 to 1, corners against the clock. */
const PICTURES: Readonly<Record<string, readonly Four[]>> = {
  cafe: [[[0.28, 0.32], [0.6, 0.32], [0.68, 0.66], [0.2, 0.66]], [[0.14, 0.2], [0.74, 0.2], [0.74, 0.26], [0.14, 0.26]], [[0.66, 0.57], [0.86, 0.57], [0.86, 0.63], [0.67, 0.63]], [[0.8, 0.41], [0.86, 0.41], [0.86, 0.57], [0.8, 0.57]], [[0.62, 0.37], [0.86, 0.37], [0.86, 0.43], [0.64, 0.43]]],
  books: [[[0.12, 0.32], [0.48, 0.24], [0.48, 0.68], [0.12, 0.76]], [[0.52, 0.24], [0.88, 0.32], [0.88, 0.76], [0.52, 0.68]]],
  lamps: [[[0.2, 0.5], [0.8, 0.5], [0.64, 0.84], [0.36, 0.84]], [[0.46, 0.24], [0.54, 0.24], [0.54, 0.5], [0.46, 0.5]], [[0.3, 0.16], [0.7, 0.16], [0.7, 0.24], [0.3, 0.24]]],
  ceramics: [[[0.36, 0.16], [0.64, 0.16], [0.77, 0.46], [0.23, 0.46]], [[0.23, 0.46], [0.77, 0.46], [0.58, 0.7], [0.42, 0.7]], [[0.42, 0.7], [0.58, 0.7], [0.58, 0.77], [0.42, 0.77]], [[0.33, 0.77], [0.67, 0.77], [0.67, 0.84], [0.33, 0.84]]],
  tailor: [[[0.26, 0.17], [0.74, 0.17], [0.74, 0.26], [0.26, 0.26]], [[0.35, 0.3], [0.65, 0.3], [0.65, 0.7], [0.35, 0.7]], [[0.26, 0.74], [0.74, 0.74], [0.74, 0.83], [0.26, 0.83]]],
  flowers: [[[0.47, 0.12], [0.53, 0.12], [0.53, 0.56], [0.47, 0.56]], [[0.53, 0.22], [0.72, 0.28], [0.78, 0.42], [0.58, 0.36]], [[0.5, 0.62], [0.62, 0.76], [0.5, 0.92], [0.38, 0.76]], [[0.54, 0.58], [0.7, 0.5], [0.86, 0.62], [0.68, 0.72]], [[0.46, 0.58], [0.32, 0.72], [0.14, 0.62], [0.3, 0.5]]],
  gallery: [[[0.18, 0.2], [0.82, 0.2], [0.82, 0.29], [0.18, 0.29]], [[0.18, 0.71], [0.82, 0.71], [0.82, 0.8], [0.18, 0.8]], [[0.18, 0.29], [0.27, 0.29], [0.27, 0.71], [0.18, 0.71]], [[0.73, 0.29], [0.82, 0.29], [0.82, 0.71], [0.73, 0.71]], [[0.38, 0.4], [0.62, 0.4], [0.5, 0.6], [0.5, 0.6]]],
  press: [[[0.22, 0.64], [0.78, 0.64], [0.78, 0.8], [0.22, 0.8]], [[0.22, 0.46], [0.78, 0.46], [0.78, 0.53], [0.22, 0.53]], [[0.22, 0.32], [0.78, 0.32], [0.78, 0.39], [0.22, 0.39]], [[0.22, 0.18], [0.56, 0.18], [0.56, 0.25], [0.22, 0.25]]],
  // A set square and a ruler.
  office: [[[0.18, 0.28], [0.82, 0.28], [0.53, 0.4], [0.3, 0.4]], [[0.82, 0.28], [0.18, 0.92], [0.3, 0.63], [0.53, 0.4]], [[0.18, 0.92], [0.18, 0.28], [0.3, 0.4], [0.3, 0.63]], [[0.18, 0.1], [0.82, 0.1], [0.82, 0.19], [0.18, 0.19]]],
  // A plain band across a flag.
  band: [[[0, 0.1], [1, 0.1], [1, 0.2], [0, 0.2]]], halves: [[[0, 0], [1, 0], [1, 0.42], [0, 0.42]]],
};
/** Ground and picture: as sign painters mix them, and as the street wears them. No pair that belongs to a country. */
const BOARDS: ReadonlyArray<readonly [number, number]> = [[0x17181a, 0xd9d2c0], [0xd9d4c6, 0x1b1c1e], [0x7a231d, 0xe0d8c6], [0x1e3a2f, 0xc9a45a], [0x1c2f4c, 0xd9d2c0], [0xc08a2c, 0x1a1a1c]];
const FLAGS: ReadonlyArray<readonly [number, number]> = [[0x8c2c24, 0xc09a4c], [0xd6d1c3, 0x20262c], [0x18191b, 0xd6d1c3], [0x24466e, 0xc9b27a], [0xc4932f, 0x2a2420]];

/** Which boards and flags a house has. None before a fire escape, before a window that opens for the courier, or where the game hangs a hazard. */
export function hungOn(id: BlockId, lot: Lot, seed: number): Hung[] {
  const edges = bayEdges(lot), out: Hung[] = [], w = lot.width, first = floorOf(lot, 1);
  const piers = [0.2, ...edges.slice(1).map(([a], i) => (a + edges[i]![1]) / 2)]; // the last one belongs to the neighbour
  const free = (u: number, y0: number, y1: number): boolean => {
    const at = lot.at + u;
    if (at < 1.2 || at > BLOCKS[id].length - 1.2) return false;
    if (lot.escape && u > edges[lot.escape[0]]![0] - 0.5 && u < edges[lot.escape[1] - 1]![1] + 0.5) return false;
    // She comes from the south: nothing for 3.4 m before a window at that height.
    if (hatchesOf(id).some((h) => h.side === lot.side && at > h.at - h.width / 2 - 3.4 && at < h.at + h.width / 2 + 0.4 && y1 > h.y - h.height / 2 - 0.8 && y0 < h.y + h.height / 2 + 0.8)) return false;
    return !anchorsOf(id).some((a) => a.side === lot.side && !a.for.includes('tailLift') && Math.abs(a.at - at) < (a.for.includes('awning') ? 1.9 : 1.1) && a.y > y0 - 1.2 && a.y < y1 + 1.6);
  };
  const near = (u: number, y0: number, y1: number): number | undefined => piers.filter((p) => free(p, y0, y1)).sort((a, b) => Math.abs(a - u) - Math.abs(b - u))[0];
  for (const use of usesOf(lot, 0, seed)) {
    const room = roomOf(use.what)?.replace('_dim', ''), q = (k: number) => pick(seed + use.first * 7, k, 111);
    if (!room || !PICTURES[room] || q(1) > 0.82) continue;
    const wide = 0.6 + 0.12 * q(2), disc = q(3) < 0.25, high = disc ? wide : wide * (1 + 0.35 * q(4)), top = first - 0.66, u = near(edges[use.first]![0] - 0.2, top - high, top);
    if (u === undefined || Math.abs(u - edges[use.first]![0]) > 3.2 || out.some((h) => Math.abs(h.u - u) < 1.5)) continue;
    out.push({ u, top, wide, high, kind: disc ? 'disc' : 'board', picture: room, paint: BOARDS[Math.floor(q(5) * BOARDS.length)]!, bend: 0 });
  }
  if (lot.storeys.length > 2 && pick(seed, 9, 111) < (usesOf(lot, 0, seed).some((u) => !isDark(u.what)) ? 0.62 : 0.3)) {
    const high = 1.7 + 0.7 * pick(seed, 10, 111), top = first + 0.5 + high, u = near(w * (0.2 + 0.6 * pick(seed, 11, 111)), top - high, top);
    if (u !== undefined) out.push({ u, top, wide: 0.62, high, kind: 'cloth', picture: pick(seed, 22, 111) < 0.55 ? 'band' : 'halves', paint: FLAGS[Math.floor(pick(seed, 13, 111) * FLAGS.length)]!, bend: 0.03 + 0.05 * pick(seed, 14, 111) });
  }
  return out;
}

/** Its iron, its board and both its pictures. The coarse one is the same without the thin iron, so that nothing jumps where they change places. */
export function hang(heap: Heap, h: Hung): void {
  const { u, top, wide, high } = h, iron = heap.get('steel').paint(0x1f2022), s = heap.get('stone'), o0 = h.kind === 'cloth' ? 0.26 : 0.3, o1 = o0 + wide, low = top - high, t = h.kind === 'cloth' ? 0.004 : 0.03;
  /** On the side that looks to `d`, from the field of the picture. */
  const four = (d: number, off: number, p: Four): void => { const at = ([x, y]: Spot) => { const o = d > 0 ? o1 - x * wide : o0 + x * wide; return [u + d * off + (h.bend ? h.bend * Math.sin(Math.PI * 1.7 * y + 0.6) * (1 - y) : 0), low + y * high, o] as const; }; s.quad(at(p[0]), at(p[1]), at(p[2]), at(p[3])); };
  const [ground, mark] = h.paint, picture = PICTURES[h.picture]!;
  iron.box(u - 0.014, u + 0.014, top + 0.05, top + 0.08, 0, o1 + 0.06);
  if (h.kind === 'disc') {
    const n = heap.coarse ? 10 : 20, rim = (i: number, r: number): Spot => { const a = (2 * Math.PI * i) / n; return [0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)]; };
    for (const d of [-1, 1]) {
      for (let i = 0; i < n; i += 2) { s.paint(ground); four(d, t, [[0.5, 0.5], rim(i, 0.5), rim(i + 1, 0.5), rim(i + 2, 0.5)]); }
      s.paint(mark); if (!heap.coarse) for (let i = 0; i < n; i++) four(d, t + 0.003, [rim(i, 0.44), rim(i, 0.47), rim(i + 1, 0.47), rim(i + 1, 0.44)]);
      for (const p of picture) four(d, t + 0.004, p.map(([x, y]): Spot => [0.5 + (x - 0.5) * 0.72, 0.5 + (y - 0.5) * 0.72]) as unknown as Four);
    }
    s.paint(mark, 0.8);
    for (let i = 0; i < n; i++) { const [a, b] = [rim(i, 0.5), rim(i + 1, 0.5)], p = (q: Spot, x: number) => [u + x, low + q[1] * high, o0 + q[0] * wide] as const; s.quad(p(a, t), p(a, -t), p(b, -t), p(b, t)); }
  } else if (h.kind === 'board') {
    s.paint(ground).box(u - t, u + t, low, top, o0, o1);
    s.paint(mark);
    const e = 0.035, f = 0.055, k = wide / high;
    for (const d of [-1, 1]) {
      if (!heap.coarse) for (const p of [[[e, e * k], [1 - e, e * k], [1 - e, f * k], [e, f * k]], [[e, 1 - f * k], [1 - e, 1 - f * k], [1 - e, 1 - e * k], [e, 1 - e * k]], [[e, f * k], [f, f * k], [f, 1 - f * k], [e, 1 - f * k]], [[1 - f, f * k], [1 - e, f * k], [1 - e, 1 - f * k], [1 - f, 1 - f * k]]] as const) four(d, t + 0.003, p);
      for (const p of picture) four(d, t + 0.004, p.map(([x, y]): Spot => [0.5 + (x - 0.5) * 0.84, 0.5 + (y - 0.5) * 0.84 * k]) as unknown as Four);
    }
  } else {
    const n = heap.coarse ? 2 : 7;
    for (const d of [-1, 1]) {
      // Rain has made the cloth darker towards its hem.
      for (let i = 0; i < n; i++) { s.paint(ground, 0.72 + (0.28 * (i + 0.5)) / n); four(d, t, [[0, i / n], [1, i / n], [1, (i + 1) / n], [0, (i + 1) / n]]); }
      s.paint(mark, 0.8);
      for (const [a, b, c, e] of picture) for (let i = 0; i < 3; i++) { const y0 = a[1] + ((e[1] - a[1]) * i) / 3, y1 = a[1] + ((e[1] - a[1]) * (i + 1)) / 3; four(d, t + 0.006, [[a[0], y0], [b[0], y0], [c[0], y1], [e[0], y1]]); }
    }
    iron.box(u - 0.012, u + 0.012, low - 0.03, low - 0.005, 0, o1 + 0.03);
  }
  if (heap.coarse) return;
  // The plate on the wall, a brace from above, two eyes the board hangs by, a ball at the tip.
  iron.box(u - 0.05, u + 0.05, top - 0.06, top + 0.5, 0, 0.025); iron.box(u - 0.026, u + 0.026, top + 0.04, top + 0.092, o1 + 0.06, o1 + 0.11);
  const brace = (y0: number, z0: number, y1: number, z1: number) => { const r = 0.009; for (const d of [-1, 1]) { const p = (y: number, z: number, v: number) => [u + d * r, y + v, z] as const; if (d > 0) iron.quad(p(y1, z1, -r), p(y0, z0, -r), p(y0, z0, r), p(y1, z1, r)); else iron.quad(p(y0, z0, -r), p(y1, z1, -r), p(y1, z1, r), p(y0, z0, r)); } iron.quad([u - r, y0 + r, z0], [u + r, y0 + r, z0], [u + r, y1 + r, z1], [u - r, y1 + r, z1]); };
  brace(top + 0.46, 0.02, top + 0.08, o0 + wide * 0.8);
  if (h.kind !== 'cloth') for (const z of [o0 + wide * 0.22, o0 + wide * 0.78]) iron.box(u - 0.006, u + 0.006, h.kind === 'disc' ? top - high * 0.09 : top, top + 0.05, z - 0.006, z + 0.006, false);
}
