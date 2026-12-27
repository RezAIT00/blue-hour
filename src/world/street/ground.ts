/** Road, kerbs and pavements: heights as numbers for the game and as faces for the eye, from the same functions. Owner: O3. */
import type { BlockId, CrossingId, Surface } from '../../contracts';
import { pick } from './windows';
import { BLOCKS, CROSSINGS, STREET, profile } from './survey';
import { type Frame, Sheet } from './sheet';

const { kerb: K, front: F, kerbWidth: W, crown: CROWN } = STREET;
export const FAR_X = 66;
/** Radius of the rounded kerb. The whole curve lies in the crossing. */
export const radiusOf = (id: CrossingId): number => Math.min(STREET.cornerRadius, CROSSINGS[id].pavement - 0.05);

export interface Spot2 { height: number; surface: Surface }

/** Two ramps at each corner, one for each street: the middle on the curve of the kerb (angle), half as wide, the slant beside it, and how far back it runs. */
export const RAMPS = { at: [0.43, 1.14], half: 0.2, flare: 0.21, back: 1.5, left: 0.012 } as const;
/** How far the pavement of a corner has been taken down for them. `a` = |x|, `z` from the nearer end of the piece. */
export function rampAt(id: CrossingId, a: number, z: number): number {
  const r = radiusOf(id), u = K + r - a, v = z - (CROSSINGS[id].pavement - r), q = Math.hypot(u, v), t = r - q;
  if (t < -0.05 || t > RAMPS.back || q < 1e-6) return 0;
  const angle = Math.atan2(v, u);
  let most = 0;
  for (let i = 0; i < 2; i++) most = Math.max(most, Math.min(1, 1 + (RAMPS.half - Math.abs(angle - RAMPS.at[i]!)) / RAMPS.flare));
  most = Math.max(0, most); most *= most * (3 - 2 * most);
  return most * (STREET.kerbHeight - RAMPS.left) * (1 - Math.max(0, t - W) / (RAMPS.back - W));
}

/** Height in a crossing, metres above the middle of the road. `d` counts from the start of the piece. */
export function crossingAt(id: CrossingId, x: number, d: number, out: Spot2): boolean {
  const { length, pavement: p } = CROSSINGS[id], a = Math.abs(x), z = Math.min(d, length - d), r = radiusOf(id);
  if (z < 0 || a > FAR_X) return false;
  const inCorner = a < K + r && z > p - r && (a - K - r) ** 2 + (z - p + r) ** 2 > r * r;
  if (a > K && z < p && !inCorner) {
    out.height = STREET.kerbHeight - CROWN + STREET.fall * Math.min(a - K, F - K) * (1 - z / p) - rampAt(id, a, z);
    out.surface = 'pavement';
    return true;
  }
  const along = Math.min(1, a / K) ** 2, across = z < p ? 1 : Math.min(1, (length / 2 - z) / (length / 2 - p)) ** 2;
  out.height = -CROWN * along * across;
  out.surface = 'asphalt';
  return true;
}
export function blockAt(x: number, out: Spot2): boolean {
  const a = Math.abs(x);
  if (a > F) return false;
  out.height = profile(x);
  out.surface = a > K ? 'pavement' : 'block';
  return true;
}

interface Dip { readonly at: number; readonly x: number; readonly long: number; readonly wide: number; readonly deep: number; readonly turn: number; /** Less of the uneven edge. */ readonly calm?: number; /** Where stones stand higher in it, below 0 where the water reaches further: [x, metre, radius, how much]. */ readonly rises?: ReadonlyArray<readonly [number, number, number, number]> }
/** Where water stands: long puddles in the gutters, shallow ones in the sunken wheel tracks, a few on the pavement. Steady for each block. */
const dipsOf = (id: BlockId): Dip[] => {
  const n = id === 'canalGrand' ? 1 : 2, r = (i: number, k: number) => pick(i, k, 40 + n), out: Dip[] = [];
  for (let i = 0; i < 26; i++) {
    const s = r(i, 1) < 0.5 ? -1 : 1, kind = r(i, 2), at = 3 + ((i + 0.15 + 0.7 * r(i, 3)) / 26) * (BLOCKS[id].length - 6);
    if (kind < 0.42) out.push({ at, x: s * (K - 0.18 - 0.25 * r(i, 4)), long: 1.2 + 3.2 * r(i, 5), wide: 0.28 + 0.4 * r(i, 6), deep: 0.75 + 0.25 * r(i, 7), turn: 0 });
    else if (kind < 0.82) out.push({ at, x: s * (1.0 + 0.45 * r(i, 4)), long: 0.6 + 1.5 * r(i, 5), wide: 0.3 + 0.4 * r(i, 6), deep: 0.6 + 0.4 * r(i, 7), turn: 0.5 * (r(i, 8) - 0.5) });
    else out.push({ at, x: s * (K + 0.8 + 1.4 * r(i, 4)), long: 0.4 + 0.8 * r(i, 5), wide: 0.25 + 0.3 * r(i, 6), deep: 0.5 + 0.3 * r(i, 7), turn: r(i, 8) - 0.5 });
  }
  return out;
};
/** Before the lit shops of 28-30 the stones have sunk: one broad sheet, 3 by 4 m, 2 cm deep, over which she skims in the first run (O5, 23:32). */
const BROAD: Dip = { at: 99.5, x: 0, long: 2.6, wide: 2.1, deep: 0.9, turn: 0.12, calm: 0.45, rises: [[0.75, 101.35, 0.62, 0.55], [-0.85, 100.95, 0.5, 0.42], [-0.1, 101.9, 0.45, 0.4], [1.5, 100.5, 0.5, 0.35], [-1.55, 99.9, 0.45, 0.3], [1.35, 98.0, 0.4, 0.3], [1.0, 102.2, 0.44, -0.8], [-1.2, 102.0, 0.4, -0.75]] };
const DIPS: Record<BlockId, Dip[]> = { canalGrand: [...dipsOf('canalGrand'), BROAD], broomeSpring: dipsOf('broomeSpring') };
/** 0 a normal place .. 1 the bottom of a dip. The edge wanders, so no puddle is an ellipse. */
export function lowAt(id: BlockId, x: number, d: number): number {
  let low = 0;
  const list = DIPS[id];
  for (let i = 0; i < list.length; i++) {
    const p = list[i]!;
    if (Math.abs(d - p.at) > p.long + 0.6) continue;
    const c = Math.cos(p.turn), s = Math.sin(p.turn), u = d - p.at, w = x - p.x, a = (u * c + w * s) / p.long, b = (w * c - u * s) / p.wide;
    const q = a * a + b * b + (p.calm ?? 1) * (0.28 * Math.sin(u * 3.1 + i * 1.7 + 2 * w) + 0.16 * Math.sin(u * 7.3 - 5 * w + i)), flat = p.deep * (1 - Math.max(0, q));
    let k = flat;
    if (p.rises) for (let n = 0; n < p.rises.length; n++) { const r = p.rises[n]!, rx = x - r[0], rd = d - r[1]; k -= r[3] * Math.exp(-(rx * rx + rd * rd) / (r[2] * r[2])); }
    if (k > low) low = k;
  }
  return low;
}
/** Depth of standing water, metres. It begins where the material lets the water close over the stones. */
export const waterAt = (low: number): number => Math.max(0, low - 0.35) * 0.038;

/**
 * Place of a point of the ground in the light map of its block (v from the first row, like glTF): four strips of a quarter of the block, one above the other in a square of 2048,
 * about 57 texels a metre along the street and 31 across. art/street/proof.py uses the same numbers.
 */
export const GROUND_MAP = { size: 2048, strips: 4, half: F + 0.6 } as const;
export function groundMap(x: number, d: number, middle: number, length: number, out: [number, number]): void {
  // Asphalt that lies a hand beyond an end takes the light of that end. Outside the picture stood black: a line from kerb to kerb (O2, 27 Dec 08:08).
  const { size, strips, half } = GROUND_MAP, long = length / strips, s = Math.max(0, Math.min(strips - 1, Math.floor(middle / long)));
  out[0] = (4 + ((Math.max(0, Math.min(length, d)) - s * long) / long) * (size - 8)) / size;
  out[1] = 1 - (s * (size / strips) + 2 + ((x + half) / (2 * half)) * (size / strips - 4)) / size;
}

/** Steady choice between 0 and 1. */
const hash = (n: number, k: number): number => { const v = Math.imul(n * 374761393 + k * 668265263, 1274126177); return ((v ^ (v >>> 15)) >>> 0) / 4294967296; };
export type Floor = 'road' | 'kerb' | 'pavement';
const flat = (mirror: boolean): Frame => ({ x: 0, z: 0, ux: mirror ? -1 : 1, uz: 0, ox: 0, oz: 1 });
/** `y` of the frame is up, `u` is x, `o` is z towards the viewer: -d. */
const lay = (s: Sheet, x0: number, x1: number, d0: number, d1: number, h: (x: number, d: number) => number) =>
  s.quad([x0, h(x0, d0), -d0], [x1, h(x1, d0), -d0], [x1, h(x1, d1), -d1], [x0, h(x0, d1), -d1]);

/** The stone along the road: a face to the gutter, a worn edge, the top. `n` points from the road into the pavement. */
function kerbstone(s: Sheet, line: ReadonlyArray<readonly [number, number]>, top: (x: number, d: number) => number, low: (x: number, d: number) => number): void {
  const e = 0.018;
  const normal = (i: number): [number, number] => {
    const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, x = b[0] - a[0], d = b[1] - a[1], l = Math.hypot(x, d);
    return [d / l, -x / l];
  };
  for (let i = 1; i < line.length; i++) {
    const [ax, ad] = line[i - 1]!, [bx, bd] = line[i]!, m = normal(i - 1), n = normal(i);
    const at = (x: number, d: number, k: [number, number], out: number, y: number): [number, number, number] => [x + k[0] * out, y, -(d + k[1] * out)];
    const ta = top(ax + 1e-3, ad), tb = top(bx + 1e-3, bd), la = low(ax, ad) - 0.03, lb = low(bx, bd) - 0.03;
    s.quad(at(bx, bd, n, 0, lb), at(ax, ad, m, 0, la), at(ax, ad, m, 0, ta - e), at(bx, bd, n, 0, tb - e));
    s.quad(at(bx, bd, n, 0, tb - e), at(ax, ad, m, 0, ta - e), at(ax, ad, m, e, ta), at(bx, bd, n, e, tb));
    s.quad(at(bx, bd, n, e, tb), at(ax, ad, m, e, ta), at(ax, ad, m, W, ta + 0.003), at(bx, bd, n, W, tb + 0.003));
  }
}

export function blockFloor(length: number): Map<Floor, Sheet> {
  const road = new Sheet(), kerb = new Sheet(), pavement = new Sheet(), step = length / (GROUND_MAP.strips * 6); // no face runs over two strips of the light map
  for (const mirror of [false, true]) {
    road.frame(flat(mirror)); kerb.frame(flat(mirror)); pavement.frame(flat(mirror));
    for (let d = 0; d < length - 1e-3; d += step) {
      const e = Math.min(length, d + step);
      // Fine enough for the outline of a puddle.
      for (let k = 0, m = 16; k < m; k++) {
        const a = d + ((e - d) * k) / m, b = d + ((e - d) * (k + 1)) / m;
        for (let i = 0; i < 12; i++) lay(road, (K * i) / 12, (K * (i + 1)) / 12, a, b, (x) => profile(Math.min(x, K - 1e-6)));
      }
      for (let k = 0, m = 12; k < m; k++) {
        const a = d + ((e - d) * k) / m, b = d + ((e - d) * (k + 1)) / m, xs = [K + W, 4.8, 5.3, 5.8, 6.3, 6.9, F, F + 0.6];
        for (let i = 1; i < xs.length; i++) lay(pavement, xs[i - 1]!, xs[i]!, a, b, (x) => profile(Math.min(x, F)));
      }
      // The bed behind and below the stones: what one sees in a joint.
      kerbstone(kerb, [[K + 0.05, d], [K + 0.05, e]], () => profile(K) - 0.05, () => -CROWN);
    }
    // Granite, 1.1 to 2.3 m long, none quite in line with the next: joints of a finger, a few millimetres forward, up or askew.
    const strip = length / GROUND_MAP.strips;
    for (let q = 0, n = 0; q < GROUND_MAP.strips; q++) for (let d = q * strip; d < (q + 1) * strip - 1e-3; n++) {
      const c = (k: number) => hash(n * 2 + (mirror ? 1 : 0), k), end = (q + 1) * strip;
      let e = Math.min(end, d + 1.1 + 1.2 * c(1));
      if (end - e < 0.7) e = end;
      const g = 0.004 + 0.005 * c(2), a = d + g, b = e - g, up = (c(3) - 0.5) * 0.009, lean = (c(4) - 0.5) * 0.006, out = c(5) * 0.007, turn = (c(6) - 0.5) * 0.007;
      const top = (_: number, at: number) => profile(K) + up + (lean * (at - a)) / (b - a), x0 = K + out, x1 = K + out + turn;
      kerbstone(kerb, [[x0, a], [x1, b]], top, () => -CROWN);
      kerb.quad([x0 + 0.003, -CROWN, -a], [K + W, -CROWN, -a], [K + W, top(0, a) - 0.004, -a], [x0 + 0.003, top(0, a) - 0.016, -a]);
      kerb.quad([K + W, -CROWN, -b], [x1 + 0.003, -CROWN, -b], [x1 + 0.003, top(0, b) - 0.016, -b], [K + W, top(0, b) - 0.004, -b]);
      d = e;
    }
  }
  return new Map([['road', road], ['kerb', kerb], ['pavement', pavement]]);
}

export function crossingFloor(id: CrossingId): Map<Floor, Sheet> {
  const { length: L, pavement: p } = CROSSINGS[id], r = radiusOf(id), road = new Sheet(), kerb = new Sheet(), pavement = new Sheet();
  const h = (x: number, d: number) => { const a = Math.min(1, Math.abs(x) / K) ** 2, z = Math.min(d, L - d), b = z < p ? 1 : ((L / 2 - z) / (L / 2 - p)) ** 2; return -CROWN * a * b; };
  const pave = (x: number, d: number) => STREET.kerbHeight - CROWN + STREET.fall * Math.min(Math.max(0, x - K), F - K) * (1 - Math.min(d, L - d) / p) - rampAt(id, x, Math.min(d, L - d));
  for (const mirror of [false, true]) {
    for (const s of [road, kerb, pavement]) s.frame(flat(mirror));
    const xs = [0, 0.7, 1.4, 2.1, 2.8, 3.5, K, K + r, 10, 16, 24, 34, 48, FAR_X];
    for (let i = 1; i < xs.length; i++) {
      for (let k = 0; k < 10; k++) lay(road, xs[i - 1]!, xs[i]!, p + ((L - 2 * p) * k) / 10, p + ((L - 2 * p) * (k + 1)) / 10, h);
      if (xs[i]! <= K) { lay(road, xs[i - 1]!, xs[i]!, 0, p, h); lay(road, xs[i - 1]!, xs[i]!, L - p, L, h); }
    }
  }
  // The four corners. `far` turns one round: the far side of the cross street.
  const n = 28, rows = [0.005, W, 0.35, 0.6, 0.85, 1.1, RAMPS.back, r - 0.01], arc = Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI / 2) * (i / n); return [K + r - r * Math.cos(a), p - r + r * Math.sin(a)] as const; });
  for (const mirror of [false, true]) for (const far of [false, true]) {
    const f: Frame = { x: 0, z: far ? -L : 0, ux: mirror ? -1 : 1, uz: 0, ox: 0, oz: far ? -1 : 1 };
    for (const s of [road, kerb, pavement]) s.frame(f);
    for (let i = 1; i <= n; i++) {
      const [ax, ad] = arc[i - 1]!, [bx, bd] = arc[i]!;
      road.quad([ax, -CROWN, -ad], [bx, -CROWN, -bd], [bx, -CROWN, -p], [ax, -CROWN, -p]);
      // Round the middle of the curve, fine enough for the ramps.
      const a0 = ((Math.PI / 2) * (i - 1)) / n, a1 = ((Math.PI / 2) * i) / n, at = (a: number, t: number) => { const x = K + r - (r - t) * Math.cos(a), z = p - r + (r - t) * Math.sin(a); return [x, pave(x, z), -z] as const; };
      // Round to the light as well: flat faces stood there at night like splinters of glass, each with another shop window in it.
      const up = (a: number, t: number) => { const [x, , z] = at(a, Math.max(0.03, t)), e = 0.03, nx = (pave(x - e, -z) - pave(x + e, -z)) / (2 * e), nz = (pave(x, -z + e) - pave(x, -z - e)) / (2 * e), l = Math.hypot(nx, 1, nz); return [nx / l, 1 / l, nz / l] as const; };
      for (let k = 1; k < rows.length; k++) { const p0 = rows[k - 1]!, p1 = rows[k]!; pavement.quad(at(a0, p0), at(a0, p1), at(a1, p1), at(a1, p0), [up(a0, p0), up(a0, p1), up(a1, p1), up(a1, p0)]); }
    }
    kerbstone(kerb, [[K, 0], ...arc, [10, p], [24, p], [44, p], [FAR_X, p]], (x, d) => pave(x, Math.min(d, p)) + 0.004, () => -CROWN);
    lay(pavement, K + 0.005, K + r, 0, p - r, pave);
    for (const [a, b] of [[K + r, F], [F, 16], [16, 34], [34, FAR_X]] as const) lay(pavement, a, b, -0.6, p - 0.02, (x, d) => pave(x, Math.max(0, d)));
  }
  return new Map([['road', road], ['kerb', kerb], ['pavement', pavement]]);
}
