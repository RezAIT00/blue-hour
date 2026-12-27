/** The plain houses: every front in its true measures with windows set back, cornices, stoops and fire escapes, still without its ornament. Owner: O3. */
import type { BlockId } from '../../contracts';
import { BLOCKS, FOOT, type Lot, STREET, bayEdges, floorOf, landingOf, openings } from './survey';
import { hang, hungOn } from './hang';
import { isHatch } from './layout';
import { type Blind, type Placed, depthOf } from './rooms';
import { type Frame, Sheet } from './sheet';
import { cellarLights, paving } from './paving';
import { boss, capital, ear, fluted, flutes, hood, hoodOf, kitOf, knob, quoins } from './kit';
import { awning, boxes, coolers, downpipe, grimeOf, leafage, ledgeRuns, number, paintOf, plate, roof, runs, sign, teeth, wornPaint } from './trim';
import { LIT_28, type RoomName, type Use, awningOf, blindOf, curtainsOf, dressOf, isDark, pick, roomOf, seedOf, tintOf, useAt, usesOf, roll } from './windows';

export type Stuff = 'castIron' | 'brick' | 'stone' | 'steel' | 'glass' | 'pane' | 'vault';
export class Heap {
  readonly sheets = new Map<Stuff, Sheet>();
  /** Rooms and lit blinds behind the windows, laid out by rooms.ts. */
  readonly rooms: Placed[] = [];
  readonly blinds: Blind[] = [];
  /** `coarse`: for the mirror. The same outlines and colours without things thinner than a hand. */
  constructor(public frame: Frame, readonly coarse = false) {}
  get(stuff: Stuff): Sheet {
    let s = this.sheets.get(stuff);
    if (!s) { this.sheets.set(stuff, s = new Sheet()); if (this.coarse && stuff !== 'glass' && stuff !== 'pane') s.calm = 0.2; }
    return s.frame(this.frame);
  }
}
const IRON = 0x25272a, DARK = 0x4b443e;
const wallOf = (lot: Lot): Stuff => (lot.material === 'brick' ? 'brick' : lot.material === 'stone' ? 'stone' : 'castIron');
/** Outlines, [out, up]. */
const BELT = [[0, -0.42], [0.05, -0.4], [0.07, -0.18], [0.2, -0.1], [0.3, -0.06], [0.32, 0.02], [0, 0.07]] as const;
const TOP = [[0, -0.75], [0.12, -0.7], [0.2, -0.42], [0.55, -0.3], [0.62, -0.12], [0.72, 0], [0, 0.1]] as const;
/** What each point of it keeps of its paint: behind the teeth and under the ledge no light gets (S5, 06:41). */
const TOP_SHADE = [0.7, 0.72, 0.3, 0.8, 1, 1, 1] as const;

type Three = readonly [number, number, number];
/** Paint of a shop front and of a street door. */
const SHOPFRONT = [0x1c1e20, 0x22362d, 0x4b2520, 0x1e2b3b, 0x5b4029, 0xc9c1b0, 0x34373a, 0x6b6a62] as const, DOOR = [0x141517, 0x3a1b18, 0x17261f, 0x16202c, 0x2a221b] as const, BRASS = 0x8a6a35;
/** `behind`: metres from the start of this front that belong to the rooms of the front round the corner, `clear`: how far these are lit, by storey. `simple`: seen from far away only. */
interface Rooms { readonly behind: number; readonly simple: boolean; readonly clear?: readonly number[] }

/** Steel shutter from `y0` to `y1`: slats, rails, the box it rolls into, a bar with two locks. */
function gate(heap: Heap, a: number, b: number, y0: number, y1: number, o: number, tone: number): void {
  const s = heap.get('steel').paint([0x6d7274, 0x5b5f60, 0x7b776d, 0x4c5a56][Math.floor(tone * 4)]!), top = y1 - 0.34;
  if (heap.coarse) { s.face(a, b, y0, y1, o); return; }
  const n = Math.max(1, Math.round((top - y0) / 0.095)), h = (top - y0) / n;
  for (let i = 0; i < n; i++) { const y = y0 + i * h; s.quad([a, y, o + 0.022], [b, y, o + 0.022], [b, y + h * 0.72, o + 0.012], [a, y + h * 0.72, o + 0.012]); s.quad([a, y + h * 0.72, o + 0.012], [b, y + h * 0.72, o + 0.012], [b, y + h, o + 0.022], [a, y + h, o + 0.022]); }
  s.paint(0x3b3e40).box(a, b, top, y1, o - 0.1, o + 0.2); s.box(a, a + 0.05, y0, top, o, o + 0.06, false); s.box(b - 0.05, b, y0, top, o, o + 0.06, false); s.box(a + 0.05, b - 0.05, y0, y0 + 0.07, o, o + 0.05, false);
  for (const u of [a + 0.25, b - 0.33]) s.paint(0x9a8a5a).box(u, u + 0.075, y0 + 0.02, y0 + 0.13, o + 0.05, o + 0.085);
}
/** The black way to the stairs: a niche, steps where no platform stands before it, a double door with panels, dark glass above it. */
function doorway(heap: Heap, a: number, b: number, y0: number, floor: number, head: number, o: number, tone: number, name: string): void {
  const w = heap.get('castIron').paint(0x1d1d1e), steps = Math.max(0, Math.round((floor - y0) / 0.18)), deep = 0.55 + steps * 0.27, back = o - deep, leaf = Math.min(floor + 2.45, head - 0.35), m = (a + b) / 2, half = Math.min(0.92, (b - a) / 2 - 0.05);
  w.quad([a, y0, o], [a, y0, back], [a, head, back], [a, head, o]); w.quad([b, y0, back], [b, y0, o], [b, head, o], [b, head, back]); w.quad([a, head, back], [b, head, back], [b, head, o], [a, head, o]);
  const stone = heap.get('stone').paint(0x57544f);
  for (let i = 0; i < Math.max(1, steps); i++) { const h = steps ? y0 + ((floor - y0) * (i + 1)) / steps : floor, front = o - 0.04 - i * 0.27; stone.face(a, b, i ? h - (floor - y0) / steps : y0 - 0.02, h, front); stone.quad([a, h, front], [b, h, front], [b, h, i < steps - 1 ? front - 0.27 : back], [a, h, i < steps - 1 ? front - 0.27 : back]); }
  heap.get('glass').paint(0xffffff).face(m - half, m + half, leaf + 0.09, head - 0.06, back + 0.02);
  const d = heap.get('castIron').paint(DOOR[Math.floor(tone * DOOR.length)]!, 1.1);
  d.face(a, b, floor, head, back);
  if (heap.coarse) return;
  d.box(m - half - 0.09, m - half, floor, head, back, back + 0.07, false); d.box(m + half, m + half + 0.09, floor, head, back, back + 0.07, false); d.box(m - half, m + half, leaf, leaf + 0.09, back, back + 0.08);
  for (const [u0, u1] of [[m - half + 0.01, m - 0.006], [m + 0.006, m + half - 0.01]] as const) {
    d.box(u0, u1, floor + 0.02, leaf - 0.01, back, back + 0.045, false);
    const e = 0.1;
    // Panels: raised frames, the lower one short, the upper one long.
    for (const [p, q] of [[floor + 0.2, floor + 0.82], [floor + 0.98, leaf - 0.14]] as const) { d.box(u0 + e, u1 - e, p, p + 0.035, back, back + 0.066, false); d.box(u0 + e, u1 - e, q - 0.035, q, back, back + 0.066); d.box(u0 + e, u0 + e + 0.035, p, q, back, back + 0.066, false); d.box(u1 - e - 0.035, u1 - e, p, q, back, back + 0.066, false); }
  }
  const brass = heap.get('steel').paint(BRASS, 1.3);
  for (const u of [m - 0.07, m + 0.04]) brass.box(u, u + 0.03, floor + 0.92, floor + 1.18, back + 0.045, back + 0.085);
  brass.box(m - half + 0.06, m + half - 0.06, floor + 0.03, floor + 0.16, back + 0.045, back + 0.05, false); brass.box(m - 0.13, m - 0.02, floor + 1.3, floor + 1.34, back + 0.045, back + 0.055);
  number(heap, name, m, Math.min(leaf + 0.24, head - 0.34), back + 0.026, 0.22);
  // Bells beside the door.
  brass.box(a - 0.001, a + 0.012, floor + 1.2, floor + 1.62, o - 0.32, o - 0.2);
}
/** Cloth at both sides of a window, lit by its room: a blind so narrow that its weave closes up to folds. */
function curtains(heap: Heap, room: RoomName, [left, right]: readonly [number, number], a: number, b: number, y0: number, y1: number, at: number): void {
  if (left) heap.blinds.push({ room, frame: heap.frame, u0: a - 0.03, u1: a + left, y0, y1, at, share: 1 }, { room, frame: heap.frame, u0: b - right, u1: b + 0.03, y0, y1, at, share: 1 });
}
/** Blind, curtain and what stands on the sill of window `i`, close behind its glass (`at`). No two of a row alike. */
function dress(heap: Heap, lot: Lot, seed: number, storey: number, i: number, use: Use, room: RoomName, a: number, b: number, low: number, head: number, at: number): void {
  const own = isHatch(lot, storey, i), share = own ? 0 : blindOf(seed, storey, i, use), y = head - share * (head - low), d = dressOf(seed, storey, i, use), s = heap.get('stone');
  if (storey && !own && d.shut) {
    const n = heap.coarse ? 1 : Math.max(5, Math.round((b - a) / 0.11));
    for (let k = 0; k < n; k++) { const u0 = a + ((b - a) * k) / n, u1 = a + ((b - a) * (k + 1)) / n, o0 = at - (k % 2 ? 0 : 0.05), o1 = at - (k % 2 ? 0.05 : 0); s.paint(d.cloth, heap.coarse ? 0.6 : k % 2 ? 0.75 : 0.5).quad([u0, low, o0], [u1, low, o1], [u1, head, o1], [u0, head, o0]); }
    return;
  }
  if (!share) curtains(heap, room, curtainsOf(seed, storey, i, use), a, b, low, head, at - 0.02);
  else if (storey && d.cloth) { s.paint(d.cloth, 0.7).face(a, b, y, head, at); s.paint(d.cloth, 0.35).face(a, b, y - 0.035, y, at + 0.004); }
  else heap.blinds.push({ room, frame: heap.frame, u0: a, u1: b, y0: y, y1: head, at, share });
  if (!storey || own || heap.coarse || share > 0.7 || !d.sill || storey > 3) return;
  const q = (k: number) => roll(seed + i * 5, storey, 130 + k), u = a + (b - a) * (0.25 + 0.5 * q(0)), o = at - 0.13, y0 = low + 0.02;
  if (d.sill === 'plant') {
    s.paint([0x6a4130, 0x7a766a, 0x2e3a40][Math.floor(q(1) * 3)]!, 0.8).lathe(u, o, [[0.06, y0], [0.085, y0 + 0.13]], 6);
    for (let k = 0; k < 13; k++) { const t = (q(2 + k) - 0.5) * 2.6, l = 0.2 + 0.3 * q(20 + k), c = Math.cos(t), e = Math.sin(t), z = o + 0.05 * (q(40 + k) - 0.5), g = y0 + 0.12, w = 0.026 + 0.02 * q(60 + k); s.paint([0x32452a, 0x3d5532, 0x28382a][k % 3]!).quad([u, g, z], [u + e * l * 0.55 + c * w, g + c * l * 0.55 - e * w, z], [u + e * l, g + c * l, z], [u + e * l * 0.55 - c * w, g + c * l * 0.55 + e * w, z]); }
  } else if (d.sill === 'lamp') {
    s.paint(0x3a3530).lathe(u, o - 0.25, [[0.07, y0], [0.02, y0 + 0.03], [0.02, y0 + 0.3]], 6);
    heap.blinds.push({ room: 'lamps', frame: heap.frame, u0: u - 0.11, u1: u + 0.11, y0: y0 + 0.28, y1: y0 + 0.46, at: o - 0.25, share: 0.25 });
  } else for (let k = 0, n = 2 + Math.floor(q(1) * 4); k < n; k++) { const h = 0.13 + 0.17 * q(2 + k), w = 0.022 + 0.016 * q(9 + k), x = u + (k - n / 2) * 0.1; s.paint([0x25382c, 0x5a3a1c, 0x3a4a55, 0x6a6458][Math.floor(q(16 + k) * 4)]!, 0.8).lathe(x, o, [[w, y0], [w, y0 + h * 0.62], [w * 0.4, y0 + h * 0.76], [w * 0.4, y0 + h]], 6); }
}
/** Blinds nobody has drawn up: linen, grey, cream, slate, tobacco. */
const BLINDS = [0xb8b09c, 0x77736a, 0xd2cbb9, 0x5d5a52, 0x8a765c, 0xa7a294] as const;
/**
 * A window with nobody behind it. Its two sashes never hang quite in line: each throws back another piece of sky or of the houses opposite, and no row of them is one blue sheet.
 * Blinds and curtains of people who are out, no two equally far down. `own`: one that opens for the courier stays bare.
 */
function idle(heap: Heap, seed: number, storey: number, i: number, use: Use, a: number, b: number, low: number, middle: number, head: number, at: number, own: boolean, edge = 0.075, glazed = false): void {
  const r = (k: number) => roll(seed + i * 3, storey, 140 + k), s = heap.get('stone'), room = storey * 13 + use.first, share = own ? 0 : blindOf(seed, storey, i, use);
  const drawn = !own && !share && storey > 0 && roll(seed, room, 147) < 0.5, cloth = drawn || share > 0, blind = BLINDS[Math.floor(roll(seed, room, 146) * BLINDS.length)]!, gap = !own && storey > 0 && r(9) < 0.14 ? (head - low) * (0.1 + 0.16 * r(10)) : 0;
  if (heap.coarse) {
    heap.get('glass').paint(0xffffff).face(a, b, low, head, at);
    if (share) s.paint(blind, 0.66 + 0.28 * r(6)).face(a + edge, b - edge, head - share * (head - low), head - edge, at + 0.004);
    if (gap) s.paint(0x060607).face(a + edge, b - edge, low, low + gap, at + 0.006);
    return;
  }
  // Near by the cloth hangs behind clear glass that mirrors the street, and behind it is night. Without cloth one dark pane does it.
  const g = heap.get(cloth ? 'pane' : 'glass').paint(0xffffff);
  if (!cloth || !glazed) for (const [k, y0, y1] of [[0, low, middle], [2, middle, head]] as const) { const u = (r(k) - 0.5) * 0.07, v = (r(k + 1) - 0.5) * 0.05, l = Math.hypot(u, v, 1), n: Corner = [u / l, v / l, 1 / l]; g.quad([a, y0, at], [b, y0, at], [b, y1, at], [a, y1, at], [n, n, n, n]); }
  // Somebody has left it open by a hand or two: no glass there.
  if (gap) s.paint(0x060607).face(a, b, low, low + gap, at + 0.004);
  if (!cloth) return;
  s.paint(0x08080a).face(a - 0.03, b + 0.03, low - 0.03, head + 0.03, at - 0.055);
  if (share) {
    const y = head - share * (head - low), tone = 1.15 + 0.45 * r(6);
    s.paint(blind, tone).face(a, b, y + 0.03, head, at - 0.03); s.paint(blind, tone * 0.6).face(a, b, y, y + 0.03, at - 0.026);
    return;
  }
  const colour = [0xb3ab98, 0x7d705b, 0x65727a][Math.floor(roll(seed, room, 148) * 3)]!;
  for (const [u, w] of [[a, 0.14 + 0.3 * r(7)], [b, -0.14 - 0.3 * r(8)]] as const) {
    // Folds: every second face turns away from the light and is darker.
    const n = Math.max(2, Math.round(Math.abs(w) / 0.055));
    for (let k = 0; k < n; k++) { const p = u + (w * k) / n, q = u + (w * (k + 1)) / n; s.paint(colour, (k % 2 ? 0.62 : 1.05) + 0.15 * r(20 + k)).face(Math.min(p, q), Math.max(p, q), low, head, at - 0.03); }
  }
}
/** What stands over a street door: the first number of the house, over its last door the last. */
function numberOf(lot: Lot, uses: readonly Use[], bay: number): string {
  const all = lot.id.replace(' flank', '').split(/[- ]/).filter((q) => /^\d+$/.test(q)), doors = uses.filter((u) => u.what === 'door').map((u) => u.first);
  return (doors.length > 1 && doors[doors.length - 1] === bay ? all[all.length - 1] : all[0]) ?? '';
}
/** Which window of a shop is its door: the one behind a platform, without platforms the second. -1: the way in is somewhere else. */
export function entryOf(lot: Lot, use: Use): number {
  const edges = bayEdges(lot);
  if (!lot.stoop) return use.last > use.first ? use.first + 1 : use.first;
  let best = -1, far = Infinity;
  for (const p of platformsOf(lot)) for (let i = use.first; i <= use.last; i++) { const d = Math.abs((edges[i]![0] + edges[i]![1]) / 2 - (p.from + p.to) / 2); if (d < (p.to - p.from) / 2 && d < far) { far = d; best = i; } }
  return best;
}
/** One front. `lot.at` is not used: the frame stands at the south edge of the house. */
/** `corner`: 1 where the house turns round the corner at its start or end, there the mouldings meet in a mitre. */
export function front(heap: Heap, lot: Lot, seed: number, plain = false, rooms: Rooms = { behind: 0, simple: false }, corner: readonly [number, number] = [0, 0]): void {
  const iron = lot.material === 'iron' || lot.material === 'metal', masonry = heap.get(wallOf(lot)), edging = heap.get(iron ? 'castIron' : lot.material === 'brick' ? 'stone' : wallOf(lot));
  const edges = bayEdges(lot), w = lot.width, deep = iron ? 0.42 : 0.3, top = lot.height + FOOT;
  const [from, to] = lot.project, out = to > from ? 0.34 : 0;
  /** How far the wall stands forward at this bay. */
  const ahead = (bay: number) => (bay >= from && bay < to ? out : 0);
  const list = openings(lot), upper = paintOf(lot, lot.color, seed), border = paintOf(lot, lot.trim, seed + (lot.trim === lot.color ? 0 : 1)), rich = !plain && !heap.coarse;
  const kit = kitOf(lot.id);
  // Shops paint their own storey, and more often than the landlord paints the rest.
  const shopfront = !plain && lot.material === 'iron' && pick(seed, 9, 82) < 0.5 ? paintOf(lot, lot.color, seed + 7) : upper;
  // Brick houses stand on a storey of iron and wood, painted dark: 36 in green (photograph), others by chance.
  const foot = lot.material !== 'brick' || plain ? null : lot.id.startsWith('36') ? 0x24362f : lot.id.startsWith('56') ? 0x54322a : lot.id.startsWith('55') ? 0x4d5f5a : pick(seed, 10, 82) < 0.7 ? [0x25272b, 0x2a3a33, 0x3b2723, 0x2a3240][Math.floor(pick(seed, 11, 82) * 4)]! : null, painted = heap.get('castIron');
  masonry.grime = edging.grime = grimeOf(lot, seed);
  if (foot !== null) painted.grime = masonry.grime;
  lot.storeys.forEach((tall, storey) => {
    const base = storey ? null : foot, wall = base === null ? masonry : painted, trimmed = base === null ? edging : painted, color = base ?? (storey ? upper : shopfront), trim = base ?? border, metal = iron || base !== null;
    const y0 = floorOf(lot, storey) - (storey ? 0 : FOOT + 0.12), y1 = floorOf(lot, storey) + tall, row = list.filter((o) => o.storey === storey);
    const sill = row[0]!.y - row[0]!.height / 2, head = row[0]!.y + row[0]!.height / 2, deepest = lot.depth - deep - 0.6;
    // Which windows look into which room: a shop is one room, further up two or three windows share one.
    const uses = usesOf(lot, storey, seed), floor = floorOf(lot, storey) + (storey ? 0.1 : lot.stoop + 0.02), usable = (i: number) => edges[i]![1] >= rooms.behind + 0.6;
    for (const use of uses) {
      const room = roomOf(use.what), first = Array.from({ length: use.last - use.first + 1 }, (_, i) => use.first + i).find(usable);
      if (!room || first === undefined || (rooms.simple && storey)) continue;
      // At a corner the room ends behind the glass of the side wall too, or its bench and pictures stand out of the window there.
      const last = use.last === row.length - 1, u0 = first ? edges[first]![0] - 0.18 : Math.max(0.15, rooms.behind + 0.1, corner[0] && !rooms.behind ? Math.min(edges[0]![0] - 0.1, deep + 0.15) : 0), u1 = last ? w - (corner[1] ? Math.min(w - edges[use.last]![1] - 0.1, deep + 0.15) : 0.15) : edges[use.last]![1] + 0.18;
      heap.rooms.push({ room, frame: heap.frame, u0, u1, y0: floor, y1: Math.max(floor + 3.05, y1 - 0.4), near: ahead(first) - deep - 0.12, deep: Math.min(storey ? 4.6 : Math.max(7, depthOf(room)), deepest), flip: pick(seed, storey * 7 + first, 61) < 0.5, simple: rooms.simple || storey > 1, tint: tintOf(lot, storey, room, seed) });
    }
    row.forEach((o, i) => {
      const [a, b] = edges[i]!, left = i ? edges[i - 1]![1] : 0, right = i < row.length - 1 ? edges[i + 1]![0] : w;
      // The wall belongs to a bay up to the middle of the piers beside it.
      const l = i ? (left + a) / 2 : 0, r = i < row.length - 1 ? (b + right) / 2 : w, f = ahead(i), back = f - deep;
      const use = useAt(uses, i), what = usable(i) ? use.what : 'dark', shop = storey === 0 && what !== 'door' && what !== 'gate', enter = shop && !!roomOf(what) && !plain && entryOf(lot, use) === i, step = storey === 0 && !!lot.stoop && platformsOf(lot).some((q) => (a + b) / 2 > q.from && (a + b) / 2 < q.to);
      // Doors and shutters reach the ground.
      const low = what === 'door' || what === 'gate' ? FOOT + (step ? lot.stoop : 0) : enter ? floor : sill, under = f - (iron ? 0.06 : 0);
      const pier = iron ? f - 0.14 : f;
      wall.paint(color);
      if (low === sill) wall.face(l, r, y0, sill, under);
      else {
        wall.face(l, a, y0, sill, under); wall.face(b, r, y0, sill, under); wall.face(a, b, y0, low, under);
        // The step below the door, and the cheeks down to it: the wall under the windows stands further out than the piers.
        heap.get('stone').paint(0x4b4844).box(a - 0.02, b + 0.02, low - 0.05, low, back - 0.14, under + 0.03, false); wall.paint(color);
        wall.quad([a, low, under], [a, low, pier], [a, sill, pier], [a, sill, under]); wall.quad([b, low, pier], [b, low, under], [b, sill, under], [b, sill, pier]);
      }
      // The piers stand back behind the wall above and below them: a ledge over the one, a soffit under the other, or one looks through.
      if (iron) for (const [u0, u1] of [[l, a], [b, r]] as const) { wall.quad([u0, sill, under], [u1, sill, under], [u1, sill, pier], [u0, sill, pier]); wall.quad([u0, head, pier], [u1, head, pier], [u1, head, f], [u0, head, f]); }
      wall.face(l, r, head, y1, f);
      wall.face(l, a, sill, head, pier);
      wall.face(b, r, sill, head, pier);
      // The hole in the wall, darker towards the glass. From afar one sees nothing but these cheeks, one before the other: they make the rows of windows.
      const [edge, depth] = heap.coarse ? [0.68, 0.55] : [0.96, 0.52];
      wall.shaded([a, low, pier], [a, low, back], [a, head, back], [a, head, pier], [edge, depth, depth, edge]);
      wall.shaded([b, low, back], [b, low, pier], [b, head, pier], [b, head, back], [depth, edge, edge, depth]);
      wall.shaded([a, head, back], [b, head, back], [b, head, f], [a, head, f], [0.5, 0.5, 0.86, 0.86]);
      // Window heads: rounded corners, a half circle or a shallow curve. What lies above the curve is filled; a keystone sits on iron ones.
      if (storey && lot.head !== 'flat' && !plain) {
        const c = (a + b) / 2, half = (b - a) / 2, rise = lot.head === 'round' ? Math.min(half, 0.3) : lot.head === 'arch' ? half : half * 0.3, wide = lot.head === 'round' ? rise : half, n = heap.coarse ? 4 : 10;
        const curve = (x: number) => head - rise * (1 - Math.sqrt(Math.max(0, 1 - (Math.max(0, Math.abs(x - c) - half + wide) / wide) ** 2)));
        for (let k = 0; k < n; k++) {
          // Close together at the ends, where the curve is steep.
          const x0 = c - half * Math.cos((Math.PI * k) / n), x1 = c - half * Math.cos((Math.PI * (k + 1)) / n);
          wall.quad([x0, curve(x0), pier], [x1, curve(x1), pier], [x1, head, pier], [x0, head, pier]);
          if (!heap.coarse) wall.quad([x0, curve(x0), back], [x1, curve(x1), back], [x1, curve(x1), pier], [x0, curve(x0), pier]);
        }
        if (iron && !heap.coarse) wall.box(c - 0.07, c + 0.07, head - 0.1, head + 0.16, pier - 0.02, f + 0.07);
      }
      if (low === sill) trimmed.paint(trim)[rich && storey < 2 ? 'block' : 'box'](a - (iron ? 0 : 0.12), b + (iron ? 0 : 0.12), sill - 0.14, sill, back, f + 0.07); else trimmed.paint(trim);
      if (!metal) {
        // The same curve as the hole above.
        const c = (a + b) / 2, half = (b - a) / 2, bent = storey > 0 && lot.head === 'segment' ? (x: number) => head - half * 0.3 * (1 - Math.sqrt(Math.max(0, 1 - (Math.abs(x - c) / half) ** 2))) : null;
        if (rich && storey && storey < 4) { hood(trimmed, hoodOf(lot.id, storey), a, b, head, f, bent); for (const u of [a - 0.04, b - 0.06]) trimmed.box(u, u + 0.1, sill - 0.27, sill - 0.14, f, f + 0.05); }
        else trimmed.box(a - 0.14, b + 0.14, head, head + 0.3, f - 0.02, f + 0.06);
      }
      if (what === 'door') doorway(heap, a, b, low, floor, head, pier, pick(seed, i, 41), numberOf(lot, uses, i));
      else if (what === 'gate') gate(heap, a, b, low, head, back + 0.05, pick(seed, i, 42));
      else {
        // Frame and sashes. A window that can open for the courier has its bar where the opening ends.
        const own = isHatch(lot, storey, i), room = roomOf(what), paint = storey ? (iron ? trim : 0x3a352f) : SHOPFRONT[Math.floor(pick(seed, use.first, 43) * SHOPFRONT.length)]!;
        const wood = heap.get('castIron').paint(paint, storey ? 0.8 : 1), t = 0.075, middle = storey || own ? (sill + head) / 2 : enter ? Math.min(floor + 2.35, head - 0.4) : head - 0.95;
        if (!heap.coarse) {
          if (rich && storey < 2) {
            // Seen aslant from the pavement a frame has a thickness: down to the glass, with a small step on its inner side.
            const f = back + 0.05, e = 0.016, foot = low + t * 1.3;
            for (const [u, v, k] of [[a, a + t, 1], [b, b - t, -1]] as const) {
              const [p, q] = u < v ? [u, v] : [v, u], x = v + k * e;
              wood.face(p, q, low, head, f); wood.face(Math.min(v, x), Math.max(v, x), foot, head - t, back + 0.03);
              for (const [w, o0, o1] of [[v, back + 0.03, f], [x, back + 0.01, back + 0.03]] as const) if (k > 0) wood.quad([w, foot, o1], [w, foot, o0], [w, head - t, o0], [w, head - t, o1]); else wood.quad([w, foot, o0], [w, foot, o1], [w, head - t, o1], [w, head - t, o0]);
            }
            wood.box(a + t, b - t, low, foot, back, f); wood.box(a + t, b - t, head - t, head, back, f);
          } else {
            wood.face(a, a + t, low, head, back + 0.05); wood.face(b - t, b, low, head, back + 0.05);
            wood.face(a, b, low, low + t * 1.3, back + 0.05); wood.face(a, b, head - t, head, back + 0.05);
          }
          wood.box(a, b, middle - 0.035, middle + 0.035, back, back + 0.07);
          if (enter) {
            // The leaf: 1 m at most, glass beside it, a high rail below, a long brass bar to pull.
            const m = (a + b) / 2, half = Math.min(0.5, (b - a) / 2 - t), e = 0.1, z = back + 0.035;
            for (const u of [m - half - 0.05, m + half]) if (half === 0.5) wood.box(u, u + 0.05, low, middle, back, back + 0.07, false);
            for (const [p, q, g, h] of [[m - half, m - half + e, floor, middle], [m + half - e, m + half, floor, middle], [m - half + e, m + half - e, floor, floor + 0.27], [m - half + e, m + half - e, middle - 0.13, middle]] as const) wood.box(p, q, g, h, back + 0.012, z, false);
            heap.get('steel').paint(BRASS, 1.5).box(m + half - 0.075, m + half - 0.045, floor + 0.8, floor + 1.35, z + 0.03, z + 0.055);
          } else if (!storey && !plain) {
            // Panels below the glass.
            const q = heap.get('castIron').paint(paint), p0 = y0 + 0.14, p1 = sill - 0.2, n = Math.max(1, Math.round((b - a) / 1.1)), z = under;
            if (p1 - p0 > 0.12) { q.face(a, b, p0 - 0.06, p1 + 0.06, z + 0.012); for (let k = 0; k < n; k++) { const u0 = a + ((b - a) * k) / n + 0.07, u1 = a + ((b - a) * (k + 1)) / n - 0.07; q.box(u0, u1, p0, p0 + 0.03, z, z + 0.04, false); q.box(u0, u1, p1 - 0.03, p1, z, z + 0.04); q.box(u0, u0 + 0.03, p0, p1, z, z + 0.04, false); q.box(u1 - 0.03, u1, p0, p1, z, z + 0.04, false); } }
          }
        } else wood.face(a, b, middle - 0.035, middle + 0.035, back + 0.07);
        const share = own ? 0 : blindOf(seed, storey, i, use), y = head - share * (head - sill);
        if (!usable(i) && (a + b) / 2 < (rooms.clear?.[storey] ?? 0)) {
          // The room round the corner, seen from its side.
          if (!heap.coarse) heap.get('pane').paint(0xffffff).face(a, b, low, head, back + 0.01);
        } else if (!room) {
          idle(heap, seed, storey, i, use, a, b, low, middle, head, back + 0.01, own);
        } else if (rooms.simple && storey) {
          // Too far away for a room: the blind is down and shines, or half down before a dark one.
          heap.get('glass').paint(0xffffff).face(a, b, low, head, back + 0.01);
          heap.blinds.push({ room, frame: heap.frame, u0: a, u1: b, y0: share ? y : sill, y1: head, at: back + 0.02, share: share || 1 });
        } else {
          if (!heap.coarse) heap.get('pane').paint(0xffffff).face(a, b, low, head, back + 0.01);
          dress(heap, lot, seed, storey, i, use, room, a, b, sill, head, back - 0.05);
        }
      }
      // Where the front steps forward it has a cheek.
      if (i && ahead(i - 1) !== f) {
        const lo = Math.min(ahead(i - 1), f), hi = Math.max(ahead(i - 1), f);
        wall.paint(color);
        if (f > ahead(i - 1)) wall.quad([l, y0, lo], [l, y0, hi], [l, y1, hi], [l, y1, lo]);
        else wall.quad([l, y0, hi], [l, y0, lo], [l, y1, lo], [l, y1, hi]);
      }
      // Columns before the piers of an iron front.
      if (iron && !plain && i < row.length - 1) {
        const c = (b + right) / 2, half = Math.min((right - b) / 2, 0.24), g = Math.max(f, ahead(i + 1)), foot = sill - 0.1;
        const shaft = kit.two?.[0] ?? color, second = kit.two?.[1] ?? color;
        wall.paint(shaft);
        if (heap.coarse) { const l = c - half * 0.7, r = c + half * 0.7, o0 = f - 0.2, o1 = g + 0.06; wall.face(l, r, foot, head, o1); wall.paint(shaft, 0.7); wall.quad([r, foot, o1], [r, foot, o0], [r, head, o0], [r, head, o1]); wall.quad([l, foot, o0], [l, foot, o1], [l, head, o1], [l, head, o0]); }
        else if (right - b < 0.75) {
          // Plinth, foot, a ring at a third of the shaft, a capital that opens, a slab.
          const r = half * 0.72, o = g - 0.12, y = foot + 0.16, top = head - 0.05, ring = y + (top - y) * 0.34, neck = top - 0.38;
          wall.paint(second)[rich && storey < 2 ? 'block' : 'box'](c - half, c + half, foot, y, g - 0.4, g + 0.09); wall.paint(shaft);
          // From the third storey on, 9 m above the road, nobody sees the fine rings.
          if (storey > 1 || !rich) wall.lathe(c, o, [[r * 1.4, y], [r * 1.04, y + 0.12], [r * 0.88, top - 0.36], [r * 1.08, top - 0.32], [r * 1.5, top - 0.07]], 6);
          else {
            if (kit.shaft === 'square') { wall.box(c - r * 1.2, c + r * 1.2, y, y + 0.1, o - r, o + r * 1.2); wall.box(c - r, c + r, y + 0.1, neck, o - r, o + r, false); plate(wall, c - r * 0.82, c + r * 0.82, y + 0.2, ring, o + r, 0.022, 0.014); plate(wall, c - r * 0.82, c + r * 0.82, ring + 0.08, neck - 0.08, o + r, 0.022, 0.014); }
            else if (kit.shaft === 'fluted') { wall.lathe(c, o, [[r * 1.4, y], [r * 1.4, y + 0.06], [r * 1.12, y + 0.1], [r * 1.2, y + 0.15], [r, y + 0.2]], 8); fluted(wall, c, o, r, y + 0.2, neck); }
            else wall.lathe(c, o, [[r * 1.4, y], [r * 1.4, y + 0.07], [r * 1.06, y + 0.13], [r * 1.02, ring - 0.04], [r * 1.2, ring], [r, ring + 0.04], [r * 0.88, neck]], 8);
            wall.paint(second); capital(wall, kit.cap, c, o, r * (kit.shaft === 'square' ? 1 : 0.88), neck, top - 0.07);
            if (kit.cap === 'leaves') leafage(wall, c, o, r * 0.92, neck + 0.05, top - 0.05);
          }
          wall[rich && storey < 2 ? 'block' : 'box'](c - half * 1.08, c + half * 1.08, top - 0.07, top, g - 0.4, g + 0.13);
          // Over each column a rose or a diamond, between two shops too.
          if (rich && storey < 3 && (storey || !uses.some((q) => q.first <= i && q.last > i))) { const p = head + 0.13, q = y1 - 0.5; boss(wall, kit.boss, c, (p + q) / 2, Math.min(f, ahead(i + 1)), Math.min(0.14, (right - b) * 0.42, (q - p) * 0.45)); }
        } else { wall.paint(color).box(b + 0.1, right - 0.1, sill, head, f - 0.2, f + 0.05); if (rich && storey < 3) plate(wall, b + 0.2, right - 0.2, sill + 0.14, head - 0.14, f + 0.05, 0.04, 0.025); }
      }
    });
    if (rich) {
      wall.paint(color);
      if (storey) runs(wall, lot, seed, storey, edges, sill, y0, (i) => ahead(i) - (iron ? 0.06 : 0));
      if (!out && storey < lot.storeys.length - 1) { const ledge = y1 - (iron || !storey ? 0.42 : 0.12); ledgeRuns(wall, w, ledge, 0.003, seed + storey * 3, iron ? 'rust' : 'soot', ledge - head - 0.04); }
      if (storey && lot.id.startsWith('56')) wornPaint(wall, lot, seed, storey, edges, y0, y1, sill, head, color, 0x76503f);
      if (base !== null) {
        // Panels of iron on the broad piers between the windows.
        const cuts = [0, ...edges.flatMap(([p, q]) => [p, q]), w];
        wall.paint(color);
        for (let i = 0; i < cuts.length; i += 2) {
          const p = cuts[i]! + (i ? 0.12 : 0.2), q = cuts[i + 1]! - (i + 2 < cuts.length ? 0.12 : 0.2), n = Math.max(1, Math.round((q - p) / 1.3));
          if (q - p < 0.35) continue;
          for (let k = 0; k < n; k++) { const u0 = p + ((q - p) * k) / n + 0.04, u1 = p + ((q - p) * (k + 1)) / n - 0.04; plate(wall, u0, u1, FOOT + 0.3, sill - 0.12, 0.004, 0.05, 0.028); plate(wall, u0, u1, sill + 0.04, head - 0.05, 0.004, 0.05, 0.028); }
        }
      }
      if (metal) { if (storey) edges.forEach(([a, b], i) => { plate(wall, a, b, head + 0.13, y1 - 0.5, ahead(i)); }); else for (const q of uses) plate(wall, edges[q.first]![0], edges[q.last]![1], head + 0.13, y1 - 0.5, ahead(q.first)); /* one board over a whole shop */ if (!out && storey < lot.storeys.length - 1) teeth(trimmed.paint(trim), 0.05, w - 0.05, y1 - 0.17, 0.07, 0.09); }
      if (!storey) {
        uses.forEach((use) => {
          const q = pick(seed, use.first, 44), a = edges[use.first]![0], b = edges[use.last]![1];
          if (!roomOf(use.what) || a < rooms.behind) return;
          const cloth = rooms.behind ? null : awningOf(lot, use, seed);
          if (!cloth) {
            const space = y1 - 0.5 - (head + 0.13);
            if (metal && space > 0.2 && q < 0.93) sign(heap, roomOf(use.what)!, a, b, head + 0.13 + space * 0.5 - Math.min(0.14, space * 0.31), ahead(use.first) + 0.034, Math.min(0.28, space * 0.62), color, seed + use.first);
            return;
          }
          awning(heap, a - 0.12, b + 0.12, head + 0.14, 0.07, cloth === 'open', seed + use.first);
        });
      }
    }
    if (iron && !plain) {
      wall.paint(color);
      for (const [a, b] of [[0.06, lot.pier - 0.06], [w - lot.pier + 0.06, w - 0.06]] as const) { wall[rich && storey < 2 ? 'block' : 'box'](a, b, y0, y1 - 0.3, -0.2, 0.06);
        if (rich && b - a > 0.2) {
          const p = y0 + (storey ? 0.14 : 0.6), q = y1 - (kit.ear ? 0.84 : 0.5);
          if (kit.ends === 'quoins') quoins(wall, a + 0.01, b - 0.01, p, q, 0.06);
          else if (kit.ends === 'flutes') flutes(wall, a + 0.04, b - 0.04, p, q, 0.06);
          else { plate(wall, a + 0.05, b - 0.05, p, p + 0.95, 0.06, 0.03, 0.025); plate(wall, a + 0.05, b - 0.05, p + 1.1, q, 0.06, 0.03, 0.025); boss(wall, kit.boss, (a + b) / 2, (p + 1.1 + q) / 2, 0.06, Math.min(0.1, (b - a) * 0.3)); }
        }
        if (kit.ear && storey < lot.storeys.length - 1) { ear(wall, a, b, y1, 0.05, heap.coarse); }
      }
    }
    if (storey < lot.storeys.length - 1) {
      trimmed.paint(trim);
      const p = lot.project[0] ? edges[from]![0] - lot.column / 2 : 0, q = lot.project[0] ? edges[to - 1]![1] + lot.column / 2 : w;
      for (const [a, b, o] of lot.project[0] ? [[0, p, 0], [p, q, out], [q, w, 0]] : [[0, w, 0]]) {
        if (lot.material === 'brick' || lot.material === 'stone') { const m = [a === 0 ? corner[0] : 0, b === w ? corner[1] : 0] as const; if (storey === 0) trimmed.run(a!, b!, y1, BELT, o, m); else trimmed.box(a! - 0.06 * m[0], b! + 0.06 * m[1], y1 - 0.12, y1 + 0.12, o! - 0.05, o! + 0.06); }
        else trimmed.run(a!, b!, y1, lot.material === 'metal' ? [[0, -0.3], [0.12, -0.26], [0.14, 0], [0, 0.04]] : BELT, o, [a === 0 ? corner[0] : 0, b === w ? corner[1] : 0]);
      }
    }
  });
  // The brick steps forward in piers beside each group of windows, and the belts of stone go round them.
  if (lot.material === 'brick' && rich && lot.groups.length > 1 && !lot.project[0]) {
    const strips = stripsOf(lot, edges), y0 = floorOf(lot, 1) + 0.13, y1 = floorOf(lot, lot.storeys.length);
    for (const [a, b] of strips) {
      if (b - a < 0.3) continue;
      heap.get('brick').paint(upper).box(a, b, y0, y1, 0, 0.1); edging.paint(border);
      for (let n = 2; n < lot.storeys.length; n++) edging.box(a - (a ? 0.03 : 0), b + (b < w ? 0.03 : 0), floorOf(lot, n) - 0.125, floorOf(lot, n) + 0.125, 0.04, 0.15);
    }
  }
  // Frieze, brackets, main cornice.
  const wall = masonry, trimmed = edging, trim = border;
  const eaves = floorOf(lot, lot.storeys.length);
  // Under the ledge and between the brackets it is darker, which the coarse light of the street does not know (S5, 06:41).
  { const o = out ? 0.1 : 0, dark = lot.crown === 'none' ? 1 : 0.5, y = top - 0.74, from = Math.max(eaves, y - 0.45);
    wall.paint(upper).face(0, w, eaves, from, o); wall.shaded([0, from, o], [w, from, o], [w, y, o], [0, y, o], [1, 1, dark, dark]); wall.paint(upper, dark).face(0, w, y, top, o); }
  if (lot.crown === 'none') trimmed.paint(trim).box(0, w, top - 0.25, top, -0.4, 0.06);
  else {
    trimmed.paint(trim).run(0, w, top, TOP, 0, corner, TOP_SHADE);
    if (!plain) for (const u of [0.2, ...edges.slice(1).map((e, i) => (e[0] + edges[i]![1]) / 2), w - 0.2]) {
      // Brackets: an S from the wall to the ledge.
      const h = top - 0.3 - eaves - 0.05;
      if (heap.coarse) trimmed.box(u - 0.11, u + 0.11, eaves + 0.05 + h * 0.4, top - 0.3, 0, 0.42); else trimmed.run(u - 0.11, u + 0.11, eaves + 0.05, [[0, 0], [0.09, h * 0.03], [0.13, h * 0.16], [0.11, h * 0.34], [0.17, h * 0.52], [0.32, h * 0.68], [0.45, h * 0.78], [0.48, h * 0.9], [0.44, h]]);
    }
  }
  if (rich) {
    if (lot.crown !== 'none') {
      teeth(trimmed.paint(trim), 0.05, w - 0.05, top - 0.41, 0.2, 0.12);
      const us = [0.2, ...edges.slice(1).map((e, i) => (e[0] + edges[i]![1]) / 2), w - 0.2];
      for (let i = 1; i < us.length; i++) plate(wall.paint(upper), us[i - 1]! + 0.2, us[i]! - 0.2, eaves + 0.1, top - 0.85, out ? 0.1 : 0);
      ledgeRuns(wall, w, top - 0.76, (out ? 0.1 : 0) + 0.004, seed + 29, iron ? 'rust' : 'soot', top - 0.8 - eaves);
    }
    if (!rooms.behind) {
      downpipe(heap, lot, w - 0.03, seed);
      const under = (o: { at: number }) => !!lot.escape && o.at - lot.at > edges[lot.escape[0]]![0] - 0.8 && o.at - lot.at < edges[lot.escape[1] - 1]![1] + 0.8;
      coolers(heap, lot, seed, wall.paint(upper), deep, (o) => o.storey > 1 && useAt(usesOf(lot, o.storey, seed), o.bay).what === 'dark' && !under(o));
      boxes(heap, lot, lot.material === 'brick' ? edges[0]![1] + 0.4 : 0.27, seed);
    }
  } else if (!plain && !rooms.behind) downpipe(heap, lot, w - 0.03, seed);
  if (iron && !plain && lot.crown !== 'none') for (const u of [0.3, w - 0.3]) knob(trimmed.paint(trim), kit.knob, u, top + 0.02, 0.3, heap.coarse);
  crown(trimmed, { ...lot, trim }, top);
  wall.grime = trimmed.grime = painted.grime = null;
}

function crown(s: Sheet, lot: Lot, top: number): void {
  const w = lot.width, m = w / 2;
  if (lot.crown === 'gable' || lot.crown === 'bow') {
    const half = Math.min(w * 0.3, 2.6), rise = lot.crown === 'gable' ? half * 0.52 : half * 0.6, n = lot.crown === 'gable' ? 2 : 10;
    const at = (i: number): [number, number] => [m - half + (2 * half * i) / n, lot.crown === 'gable' ? (i === 1 ? rise : 0) : Math.sin((Math.PI * i) / n) * rise];
    s.paint(lot.trim).box(m - half, m + half, top, top + 0.35, -0.5, 0.35);
    for (let i = 0; i < n; i++) {
      const [a, ya] = at(i), [b, yb] = at(i + 1), y = top + 0.35;
      // The field lies deep under its hood: darkest where the hood stands out over it.
      const shade = (z: number): number => 0.95 - 0.5 * Math.min(1, z / (rise * 0.75));
      s.shaded([a, y, 0.25], [b, y, 0.25], [b, y + yb, 0.25], [a, y + ya, 0.25], [0.62 + 0.3 * (ya / rise), 0.62 + 0.3 * (yb / rise), shade(yb), shade(ya)]);
      s.quad([a, y + ya, 0.62], [b, y + yb, 0.62], [b, y + yb + 0.16, 0.66], [a, y + ya + 0.16, 0.66]);
      s.quad([a, y + ya + 0.16, 0.66], [b, y + yb + 0.16, 0.66], [b, y + yb + 0.16, -0.5], [a, y + ya + 0.16, -0.5]);
      s.quad([b, y, -0.5], [a, y, -0.5], [a, y + ya + 0.16, -0.5], [b, y + yb + 0.16, -0.5]);
      s.shaded([b, y + yb, 0.62], [a, y + ya, 0.62], [a, y + ya, 0.25], [b, y + yb, 0.25], [0.7, 0.7, 0.35, 0.35]);
    }
  }
  if (lot.crown === 'mansard') {
    // The roof storey of 28-30: 4.5 m, one big dormer in the middle and one at each side.
    const high = 4.5, lean = 1.5;
    s.paint(0x59616a);
    s.quad([0, top, -0.35], [w, top, -0.35], [w, top + high, -lean], [0, top + high, -lean]);
    s.quad([w, top, -0.35], [w, top, -3], [w, top + high, -3], [w, top + high, -lean]);
    s.quad([0, top, -3], [0, top, -0.35], [0, top + high, -lean], [0, top + high, -3]);
    s.quad([0, top + high, -lean], [w, top + high, -lean], [w, top + high, -3], [0, top + high, -3]);
    s.paint(lot.trim).run(0, w, top + high, [[0, -0.2], [0.2, -0.1], [0.22, 0.06], [0, 0.12]], -lean);
    for (const [u, half, y] of [[m, 1.9, 4.2], [m - 5.3, 0.85, 2.7], [m + 5.3, 0.85, 2.7]] as const) {
      s.box(u - half, u - half * 0.62, top + 0.1, top + y, -2, 0.05);
      s.box(u + half * 0.62, u + half, top + 0.1, top + y, -2, 0.05);
      s.box(u - half * 0.62, u + half * 0.62, top + y - 0.7, top + y, -2, 0.02);
      s.box(u - half * 0.62, u + half * 0.62, top + 0.1, top + 0.6, -2, 0.02);
      s.quad([u - half * 1.12, top + y, 0.2], [u + half * 1.12, top + y, 0.2], [u, top + y + half * 0.6, 0.2], [u, top + y + half * 0.6, 0.2]);
      s.quad([u + half * 1.12, top + y, 0.2], [u + half * 1.12, top + y, -2], [u, top + y + half * 0.6, -2], [u, top + y + half * 0.6, 0.2]);
      s.quad([u - half * 1.12, top + y, -2], [u - half * 1.12, top + y, 0.2], [u, top + y + half * 0.6, 0.2], [u, top + y + half * 0.6, -2]);
      s.paint(0x1c222a).face(u - half * 0.62, u + half * 0.62, top + 0.6, top + y - 0.7, -0.25);
      s.paint(lot.trim);
    }
  }
}

/** Party walls, back and roof behind a front. */
export function body(heap: Heap, lot: Lot, walls: { south: boolean; north: boolean }): void {
  const s = heap.get('brick').paint(DARK), w = lot.width, d = lot.depth, roof = lot.height + FOOT - 0.35;
  if (walls.south) s.quad([0, 0, -d], [0, 0, 0], [0, roof, 0], [0, roof, -d]);
  if (walls.north) s.quad([w, 0, 0], [w, 0, -d], [w, roof, -d], [w, roof, 0]);
  s.quad([w, 0, -d], [0, 0, -d], [0, roof, -d], [w, roof, -d]);
  s.paint(0x30302f).quad([0, roof, 0], [w, roof, 0], [w, roof, -d], [0, roof, -d]);
}

export interface Platform { readonly from: number; readonly to: number; readonly out: number; readonly high: number; readonly steps: number; readonly end: 1 | -1 }
export const TREAD = 0.29;
/** Iron platforms before the doors, as in the photographs of 32 and 34: about half as long as the house, steps at one end, metres from the south edge. */
export const platformsOf = (lot: Lot): Platform[] => {
  if (!lot.stoop) return [];
  const n = Math.max(1, Math.round(lot.width / 8.5)), part = lot.width / n, steps = Math.max(1, Math.round(lot.stoop / 0.18) - 1);
  return Array.from({ length: n }, (_, i) => {
    const end = pick(Math.round(lot.at * 10), i, 31) < 0.5 ? 1 : -1, run = steps * TREAD, long = Math.min(part - run - 0.9, 2.6 + 1.6 * pick(Math.round(lot.at * 10), i, 32)), start = i * part + (end > 0 ? 0.45 : part - 0.45 - long);
    return { from: start, to: start + long, out: 1.2 + 0.15 * pick(Math.round(lot.at * 10), i, 33), high: lot.stoop, steps, end };
  });
};
function stoop(heap: Heap, lot: Lot): void {
  const s = heap.get('steel').paint(IRON);
  for (const p of platformsOf(lot)) {
    const y = FOOT + p.high, rise = p.high / (p.steps + 1), side = p.end > 0 ? p.to : p.from, bar = (u0: number, y0: number, u1: number, y1: number, o: number) => {
      // Square tube of 4 cm between two places of one railing.
      const t = 0.02, [a, ya, b, yb] = u0 < u1 ? [u0, y0, u1, y1] : [u1, y1, u0, y0];
      if (b - a < 0.01) { s.box(a - t, a + t, Math.min(ya, yb), Math.max(ya, yb), o - t, o + t, false); return; }
      s.quad([a, ya - t, o + t], [b, yb - t, o + t], [b, yb + t, o + t], [a, ya + t, o + t]);
      s.quad([b, yb - t, o - t], [a, ya - t, o - t], [a, ya + t, o - t], [b, yb + t, o - t]);
      s.quad([a, ya + t, o + t], [b, yb + t, o + t], [b, yb + t, o - t], [a, ya + t, o - t]);
      s.quad([a, ya - t, o - t], [b, yb - t, o - t], [b, yb - t, o + t], [a, ya - t, o + t]);
    };
    s.box(p.from, p.to, 0, y - 0.03, 0, p.out - 0.03, false);
    s.box(p.from, p.to, y - 0.03, y, 0, p.out);
    if (heap.coarse) continue;
    for (let i = 1; i <= p.steps; i++) { const h = y - rise * i, a = side + p.end * TREAD * (i - 1), b = side + p.end * (TREAD * i + 0.02); s.box(Math.min(a, b), Math.max(a, b), 0, h - 0.03, 0.08, p.out - 0.03, false); s.box(Math.min(a, b), Math.max(a, b), h - 0.03, h, 0.05, p.out); }
    // Rails: along the road side, down with the steps.
    const o = p.out - 0.05, far = p.end > 0 ? p.from + 0.04 : p.to - 0.04, near = side - p.end * 0.04, foot = side + p.end * (TREAD * p.steps - 0.05), low = y - rise * p.steps;
    for (const h of [0.5, 0.95]) { bar(far, y + h, near, y + h, o); bar(near, y + h, foot, low + h, o); }
    for (const [u, base] of [[far, y], [near, y], [foot, low]] as const) bar(u, base, u, base + 0.95, o);
    s.box(far - 0.02, far + 0.02, y + 0.93, y + 0.97, 0.05, o); s.box(far - 0.02, far + 0.02, y + 0.48, y + 0.52, 0.05, o);
  }
}

/** Two iron leaves in the pavement over the cellar stairs, before a house without a platform. */
function cellar(heap: Heap, lot: Lot, seed: number): void {
  if (lot.stoop) return;
  const taken: Array<readonly [number, number]> = [];
  const s = heap.get('steel').paint(IRON, 1.6), n = Math.max(1, Math.round(lot.width / 16)), y = (o: number) => FOOT - STREET.fall * o + 0.004;
  // Lies on the pavement and falls with it: a plate from u0 to u1, o0 to o1, `up` metres higher.
  const plate = (u0: number, u1: number, o0: number, o1: number, up: number) => {
    s.quad([u0, y(o1) + up, o1], [u1, y(o1) + up, o1], [u1, y(o0) + up, o0], [u0, y(o0) + up, o0]);
    s.quad([u0, y(o1) - 0.02, o1], [u1, y(o1) - 0.02, o1], [u1, y(o1) + up, o1], [u0, y(o1) + up, o1]);
    s.quad([u0, y(o0) - 0.02, o0], [u0, y(o1) - 0.02, o1], [u0, y(o1) + up, o1], [u0, y(o0) + up, o0]);
    s.quad([u1, y(o1) - 0.02, o1], [u1, y(o0) - 0.02, o0], [u1, y(o0) + up, o0], [u1, y(o1) + up, o1]);
  };
  for (let i = 0; i < n; i++) {
    const m = (lot.width * (i + 0.25 + 0.5 * pick(Math.round(lot.at * 10), i, 51))) / n, w = 0.78, a = 0.12, b = 1.62;
    taken.push([m - w, m + w]);
    plate(m - w - 0.07, m + w + 0.07, a - 0.07, b + 0.07, 0.006);
    for (const [u0, u1] of [[m - w, m - 0.006], [m + 0.006, m + w]] as const) {
      plate(u0, u1, a, b, 0.016);
      if (heap.coarse) continue;
      // Tread plate: small raised lozenges, every second one across the other, worn bright on top and rounded to the sides. Finer where the picture of the wet pavement looks at it. Then hinges.
      const step = lot.id === '36' ? 0.044 : 0.066, l = 0.5 * step, t = 0.17 * step, turn = Math.SQRT1_2, dome = 0.24, slope = Math.sqrt(1 - dome * dome);
      for (let k = 0; a + 0.04 + (k + 1) * step < b - 0.04; k++) for (let q = 0; u0 + 0.035 + (q + 1) * step < u1 - 0.035; q++) {
        const u = u0 + 0.035 + (q + 0.5) * step, o = a + 0.04 + (k + 0.5) * step, e = (k + q) % 2 ? 1 : -1, worn = roll(Math.round(lot.at * 10) + k, q, 52);
        const at = (p: number, r: number): Corner => { const v = o + turn * (p * e + r); return [u + turn * (p - r * e), y(v) + 0.0178, v]; }, tip: Corner = [0, 1, 0], side = (r: number): Corner => [-r * e * turn * dome, slope, r * turn * dome];
        s.paint(IRON, 1.7 + 1.1 * worn * worn);
        s.quad(at(l, 0), at(0, -t), at(-l, 0), at(0, t), [tip, side(-1), tip, side(1)]);
      }
      s.paint(IRON, 1.6);
      const edge = u0 < m - 0.1 ? u0 : u1;
      for (const o of [a + 0.2, b - 0.35]) plate(edge - 0.03, edge + 0.03, o, o + 0.15, 0.028);
    }
  }
  cellarLights(heap, lot, FOOT, taken, seed);
}
/** Iron covers in the road, a little lower than the stones round them: places by hand, [x, share of the block, radius]. */
const COVERS = [[-1.35, 0.07, 0.38], [1.1, 0.19, 0.31], [-0.4, 0.31, 0.38], [2.2, 0.44, 0.22], [-2.1, 0.55, 0.38], [0.9, 0.66, 0.38], [-0.9, 0.79, 0.31], [1.7, 0.91, 0.38]] as const;
function covers(heap: Heap, long: number, part: number): void {
  heap.frame = { x: 0, z: 0, ux: 1, uz: 0, ox: 0, oz: 1 };
  const s = heap.get('steel').paint(IRON, 1.5), sides = heap.coarse ? 10 : 22;
  for (const [x, share, r] of COVERS) {
    if (part >= 0 && Math.min(PARTS - 1, Math.floor(share * PARTS)) !== part) continue;
    const ring = (r0: number, y0: number, r1: number, y1: number) => {
      for (let i = 0; i < sides; i++) {
        const a = (2 * Math.PI * i) / sides, b = (2 * Math.PI * (i + 1)) / sides, at = (q: number, t: number, h: number): Three => { const u = x + Math.cos(t) * q; return [u, -STREET.crown * (u / STREET.kerb) ** 2 + h, -share * long + Math.sin(t) * q]; };
        s.quad(at(r0, a, y0), at(r0, b, y0), at(r1, b, y1), at(r1, a, y1));
      }
    };
    // Lid, its rim, the gap, the frame that lies in the stones.
    ring(0.001, 0.007, r - 0.05, 0.006); ring(r - 0.05, 0.006, r - 0.045, 0.011); ring(r - 0.045, 0.011, r - 0.01, 0.011); ring(r - 0.01, 0.011, r - 0.004, -0.01); ring(r + 0.004, -0.01, r + 0.008, 0.012); ring(r + 0.008, 0.012, r + 0.06, 0.012); ring(r + 0.06, 0.012, r + 0.075, -0.005);
    if (heap.coarse) continue;
    for (let q = 1; q < 6; q++) for (let k = 0, n = q * 6; k < n; k++) { const t = (2 * Math.PI * k) / n, c = (q / 6) * (r - 0.06), u = x + Math.cos(t) * c, o = -share * long + Math.sin(t) * c, y = -STREET.crown * (u / STREET.kerb) ** 2; s.box(u - 0.011, u + 0.011, y, y + 0.012, o - 0.011, o + 0.011, false); }
  }
}

/** Where the brick of a house with groups of windows steps forward, 10 cm, beside each group. */
function stripsOf(lot: Lot, edges: ReadonlyArray<readonly [number, number]>): Array<readonly [number, number]> {
  const strips: Array<readonly [number, number]> = [];
  for (let g = 0, i = 0; g < lot.groups.length; i += lot.groups[g++]!) { const a = edges[i]![0], b = edges[i + lot.groups[g]! - 1]![1]; strips.push(g ? [a - 0.74, a - 0.24] : [0, a - 0.18], g < lot.groups.length - 1 ? [b + 0.24, b + 0.74] : [b + 0.18, lot.width - 0.14]); } // the downpipe keeps its place
  return strips;
}
/** What a hundred years of rain through an iron floor leave on brick and stone: a broken dark stripe on the belt behind it and on the wall below, between the lintels (S5, 04:59). */
function dirtBelow(heap: Heap, lot: Lot, edges: ReadonlyArray<readonly [number, number]>, f: number, a: number, b: number): void {
  if (lot.material !== 'brick' && lot.material !== 'stone') return;
  const seed = seedOf(lot), line = floorOf(lot, f), strips = lot.material === 'brick' && lot.groups.length > 1 && !lot.project[0] ? stripsOf(lot, edges) : [], by = [0.2, 0.18, 0.17] as const;
  const wall = heap.get(wallOf(lot)), belt = heap.get(lot.material === 'brick' ? 'stone' : wallOf(lot));
  /** Pieces of the wall, those on the piers further out. */
  const over = (u0: number, u1: number, draw: (u0: number, u1: number, out: boolean) => void) => {
    let u = u0;
    for (const [p, q] of strips) { if (q <= u || p >= u1) continue; if (p > u) draw(u, p, false); draw(Math.max(u, p), Math.min(u1, q), true); u = Math.min(u1, q); }
    if (u < u1) draw(u, u1, false);
  };
  belt.paint(paintOf(lot, lot.trim, seed + (lot.trim === lot.color ? 0 : 1)));
  over(a, b, (p, q, out) => { belt.grimy(p, q, line + 0.1, 0.22, out ? 0.153 : 0.063, by, (i) => 0.55 + 0.4 * roll(seed + f * 7 + Math.round(p * 9), i, 93)); });
  if (f < 2 && lot.material === 'brick') return; // the ground floor of a brick house is iron in another paint
  wall.paint(paintOf(lot, lot.color, seed));
  // Not over windows and their lintels.
  let u = a - 0.1; const end = b + 0.1, gaps = edges.map(([p, q]) => [p - 0.3, q + 0.3] as const);
  for (const [p, q] of [...gaps, [end, end] as const]) {
    const stop = Math.min(end, p);
    if (stop > u) over(u, stop, (c, d, out) => { wall.grimy(c, d, line - 0.12, 1.25, out ? 0.104 : 0.004, by, (i) => 0.3 + 0.7 * roll(seed + f * 5 + Math.round(c * 9), i, 94)); });
    u = Math.max(u, q); if (u >= end) break;
  }
}
/** Fire escape: a balcony at every floor from the second on, bars, and a stair between them. */
function escape(heap: Heap, lot: Lot): void {
  if (!lot.escape) return;
  const paint = lot.id === '36' ? 0x86503f : IRON, s = heap.get('steel').paint(paint), edges = bayEdges(lot), a = edges[lot.escape[0]]![0] - 0.15, b = edges[lot.escape[1] - 1]![1] + 0.15, o = 1.05;
  for (let f = 1; f < lot.storeys.length; f++) {
    const y = landingOf(lot, f), next = f < lot.storeys.length - 1 ? landingOf(lot, f + 1) : y;
    if (heap.coarse) {
      for (const q of [0.12, 0.42, 0.72, o - 0.05]) s.box(a, b, y - 0.05, y, q, q + 0.05, false);
      for (const h of [0.45, 0.92]) s.face(a, b, y + h - 0.03, y + h + 0.02, o);
      for (let u = a, i = 0; i <= 8; i++) s.face(u + ((b - a - 0.03) * i) / 8, u + ((b - a - 0.03) * i) / 8 + 0.03, y, y + 0.92, o);
    } else {
    // Floor of flat bars, a hand's breadth apart, in a frame of angle iron: from below one sees the sky through it, at a flat angle too.
    s.box(a, b, y - 0.06, y, o - 0.05, o); s.box(a, b, y - 0.06, y, 0.06, 0.1);
    for (const u of [a, (a + b) / 2, b - 0.05]) s.box(u, u + 0.05, y - 0.07, y - 0.01, 0.1, o - 0.05);
    // Below they are dark, no two of them alike: soot, rust and shade.
    for (let k = 0; k < 9; k++) {
      const q = 0.17 + k * 0.095, dark = 0.34 + 0.34 * roll(f * 9 + Math.round(a * 7), k, 95);
      s.paint(paint, 0.72); s.quad([a, y - 0.022, q + 0.011], [b, y - 0.022, q + 0.011], [b, y, q + 0.011], [a, y, q + 0.011]); s.quad([b, y - 0.022, q - 0.011], [a, y - 0.022, q - 0.011], [a, y, q - 0.011], [b, y, q - 0.011]);
      s.paint(paint, dark).quad([a, y - 0.022, q - 0.011], [b, y - 0.022, q - 0.011], [b, y - 0.022, q + 0.011], [a, y - 0.022, q + 0.011]); s.paint(paint).quad([a, y, q + 0.011], [b, y, q + 0.011], [b, y, q - 0.011], [a, y, q - 0.011]);
    }
    // What carries it: every metre and a quarter an iron on the wall, an arm under the bars and a strut between them.
    s.paint(paint, 0.55);
    for (let n = Math.max(2, Math.round((b - a) / 1.25)), i = 0; i <= n; i++) {
      const u = a + 0.03 + ((b - a - 0.096) * i) / n, v = u + 0.036;
      s.box(u, v, y - 0.66, y - 0.06, 0, 0.035); s.box(u, v, y - 0.115, y - 0.06, 0.035, o - 0.06);
      for (const [q, r] of [[v, 1], [u, -1]] as const) { const p = [[q, y - 0.62, 0.035], [q, y - 0.115, 0.8], [q, y - 0.115, 0.86], [q, y - 0.66, 0.035]] as const; if (r > 0) s.quad(p[3], p[0], p[1], p[2]); else s.quad(p[2], p[1], p[0], p[3]); }
      s.quad([u, y - 0.66, 0.035], [v, y - 0.66, 0.035], [v, y - 0.115, 0.86], [u, y - 0.115, 0.86]);
    }
    dirtBelow(heap, lot, edges, f, a, b); s.paint(paint);
    for (const h of [0.45, 0.92]) { s.box(a, b, y + h - 0.02, y + h + 0.02, o - 0.04, o); s.box(a, a + 0.04, y + h - 0.02, y + h + 0.02, 0.05, o); s.box(b - 0.04, b, y + h - 0.02, y + h + 0.02, 0.05, o); }
    // At 36 the railing is crossed in every panel, as on the photograph.
    if (lot.id === '36') for (let n = Math.round((b - a) / 0.78), i = 0; i < n; i++) {
      const u0 = a + ((b - a) * i) / n, u1 = a + ((b - a) * (i + 1)) / n, z = o - 0.02, t = 0.013;
      s.box(u0, u0 + 0.025, y, y + 0.92, o - 0.035, o - 0.01, false);
      for (const [v0, v1] of [[y + 0.06, y + 0.88], [y + 0.88, y + 0.06]] as const) { s.quad([u0, v0 - t, z], [u1, v1 - t, z], [u1, v1 + t, z], [u0, v0 + t, z]); s.quad([u1, v1 - t, z - 0.012], [u0, v0 - t, z - 0.012], [u0, v0 + t, z - 0.012], [u1, v1 + t, z - 0.012]); }
    }
    else for (let u = a, n = Math.round((b - a) / 0.16), i = 0; i <= n; i++) s.box(u + ((b - a - 0.016) * i) / n, u + ((b - a - 0.016) * i) / n + 0.016, y, y + 0.92, o - 0.03, o - 0.014, false);
    }
    // Rust below the brackets, not on the ground floor of a brick house: that is iron in another paint.
    if (!heap.coarse) for (const u of [a + 0.125, b - 0.175]) { if (lot.id !== '72-76' && (f > 1 || lot.material !== 'brick')) heap.get(wallOf(lot)).paint(paintOf(lot, lot.color, seedOf(lot))).stain(u, y - 0.5, 0.17, 1.1, 0.006, [0.5, 0.3, 0.2]); s.paint(paint); }
    if (heap.coarse) for (const u of [a + 0.1, b - 0.2]) s.quad([u, y - 0.55, 0.02], [u + 0.05, y - 0.55, 0.02], [u + 0.05, y - 0.05, o - 0.1], [u, y - 0.05, o - 0.1]);
    if (f < lot.storeys.length - 1) for (const q of [0.5, 0.95]) {
      const flip = lot.id !== '36' && f % 2 === 0, // on the photograph of 36 all flights climb to the north
         u0 = flip ? b - 0.7 : a + 0.7, u1 = flip ? b - 2.6 : a + 2.6;
      const [p, r] = u0 < u1 ? [[u0, y], [u1, next]] as const : [[u1, next], [u0, y]] as const;
      s.quad([p[0], p[1] - 0.09, q], [r[0], r[1] - 0.09, q], [r[0], r[1] + 0.09, q], [p[0], p[1] + 0.09, q]);
      s.quad([r[0], r[1] - 0.09, q - 0.02], [p[0], p[1] - 0.09, q - 0.02], [p[0], p[1] + 0.09, q - 0.02], [r[0], r[1] + 0.09, q - 0.02]);
      if (q === 0.5 && !heap.coarse) for (let i = 1; i < 18; i++) { const t = i / 18, u = u0 + (u1 - u0) * t, h = y + (next - y) * t; s.box(Math.min(u, u + 0.2), Math.max(u, u + 0.2), h - 0.012, h + 0.012, 0.5, 0.95); }
    }
  }
}

const side = (at: 'right' | 'left', z: number): Frame => (at === 'right' ? { x: STREET.front, z, ux: 0, uz: -1, ox: -1, oz: 0 } : { x: -STREET.front, z, ux: 0, uz: -1, ox: 1, oz: 0 });
/** A front that nobody has surveyed: the houses along the cross streets. Widths and heights are guesses. */
const guess = (id: string, width: number, height: number, bays: number, material: Lot['material'], color: number, trim: number, storeys: number[]): Lot => ({
  id, side: 'right', at: 0, width, height, storeys, bays, pier: 0.6, column: material === 'iron' ? 0.42 : 0.95, groups: [bays], gap: 0.8, material, color, trim, head: 'flat', crown: 'flat', project: [0, 0], stoop: 0, escape: null, depth: 12, spans: null, levels: null,
  sure: { width: 'g', height: 'g', bays: 'g', look: 'g' },
});
const FAR: ReadonlyArray<readonly [number, number, number, Lot['material'], number, number, number[]]> = [
  [15.2, 23.4, 7, 'iron', 0xcfc6b0, 0xcfc6b0, [5.3, 4.4, 4.2, 4.0, 3.9]], [7.6, 18.2, 3, 'brick', 0x7e3f31, 0xa08a68, [4.6, 3.9, 3.7, 3.5]], [15.0, 24.6, 6, 'brick', 0x8c4a38, 0xa8947a, [5.0, 4.2, 4.0, 3.8, 3.7, 3.0]], [7.6, 21.6, 3, 'iron', 0x8d97a0, 0x8d97a0, [5.0, 4.2, 4.0, 3.8, 3.6]], [15.4, 22.6, 6, 'stone', 0x9b9284, 0x9b9284, [5.0, 4.2, 4.0, 3.9, 3.8]],
];

/** `modelled`: house numbers whose front is a model of its own. */
/** What the model of 28-30 leaves to us: the rooms behind its glass, and what closes its roof. */
function rooms28(heap: Heap, lot: Lot): void {
  const put = (room: RoomName, u0: number, u1: number, y0: number, y1: number, near: number, deep: number, flip: boolean, simple: boolean) => { heap.rooms.push({ room, frame: heap.frame, u0, u1, y0, y1, near, deep, flip, simple }); };
  put('ceramics', 0.3, 7.45, 1.03, 5.48, -0.78, 6.6, false, false);
  put('tailor', 7.55, 14.7, 1.03, 5.48, -0.78, 6.6, true, false);
  put('living', 0.3, 7.45, floorOf(lot, 1) + 0.1, floorOf(lot, 2) - 0.25, -0.72, 4.6, false, false);
  const edge = bayEdges(lot)[2]![0] - 0.2;
  put('painter', edge, 14.7, floorOf(lot, 2) + 0.1, floorOf(lot, 3) - 0.25, -0.72, 4.6, true, true);
  const edges = bayEdges(lot), east = edges[4]![0] - 0.2;
  put('kitchen', 0.3, edges[1]![1] + 0.2, floorOf(lot, 3) + 0.1, floorOf(lot, 4) - 0.25, -0.72, 4.6, false, true);
  put('music', east, 14.7, floorOf(lot, 4) + 0.1, floorOf(lot, 5) - 0.25, -0.72, 4.6, false, true);
  for (const o of openings(lot)) {
    const [a, b] = edges[o.bay]!, use: Use | null = o.storey === 1 && b < 7.6 ? { first: 0, last: 2, what: 'living' } : o.storey === 2 && a > edge ? { first: 2, last: edges.length - 1, what: 'painter' } : o.storey === 3 && o.bay < 2 ? { first: 0, last: 1, what: 'kitchen' } : o.storey === 4 && a > east ? { first: 4, last: edges.length - 1, what: 'music' } : null;
    if (use && LIT_28.includes(`${o.storey} ${o.bay}`)) dress(heap, lot, seedOf(lot), o.storey, o.bay, use, use.what as RoomName, a - 0.1, b + 0.1, o.y - o.height / 2 - 0.1, o.y + o.height / 2 + 0.1, -0.74);
  }
  // Under the slopes of the three gables on its roof the model is open: from the crossing one saw the sky through them.
  const y = floorOf(lot, 5) + 0.58, slate = heap.get('stone').paint(0x59616a, 0.8);
  for (const [c, half, tall] of [[7.5, 1.95, 4.0], [2.4, 0.95, 3.3], [12.6, 0.95, 3.3]] as const) { slate.box(c - half + 0.01, c + half - 0.01, y + tall - 0.1, y + tall + 0.64, -4, -0.05, false); slate.box(c - half - 0.22, c + half + 0.22, y + tall + 0.54, y + tall + 0.64, -4, -0.06); }
  // The others: blinds at every height, curtains, a sash left open. Bare where one opens for the courier.
  for (const o of openings(lot)) if (o.storey && !LIT_28.includes(`${o.storey} ${o.bay}`)) {
    const u = o.at - lot.at, e = o.width / 2 + 0.25, seed = seedOf(lot);
    idle(heap, seed, o.storey, o.bay, { ...useAt(usesOf(lot, o.storey, seed), o.bay), what: 'dark' }, u - e, u + e, o.y - o.height / 2 - 0.3, o.y, o.y + o.height / 2 + 0.3, -0.72, isHatch(lot, o.storey, o.bay), 0.075, true);
  }
}
/** The same for 72-76: rooms, dark panes and blinds as `windows.ts` has them, close behind the glass of the model (art/street/front72.py), and the numbers over its two doors. */
function rooms72(heap: Heap, lot: Lot, seed: number): void {
  const edges = bayEdges(lot), list = openings(lot), w = lot.width;
  lot.storeys.forEach((tall, storey) => {
    const pane = storey ? -0.545 : -0.745, y0 = floorOf(lot, storey), y1 = y0 + tall, floor = y0 + (storey ? 0.1 : lot.stoop + 0.02), row = list.filter((o) => o.storey === storey);
    for (const use of usesOf(lot, storey, seed)) {
      const room = roomOf(use.what);
      if (room) heap.rooms.push({ room, frame: heap.frame, u0: use.first ? edges[use.first]![0] - 0.18 : 0.15, u1: use.last === row.length - 1 ? w - 0.15 : edges[use.last]![1] + 0.18, y0: floor, y1: Math.max(floor + 3.05, y1 - 0.4), near: pane - 0.07, deep: storey ? 4.6 : Math.max(7, depthOf(room)), flip: pick(seed, storey * 7 + use.first, 61) < 0.5, simple: storey > 1, tint: tintOf(lot, storey, room, seed) });
      for (let i = use.first; i <= use.last; i++) {
        const [a, b] = edges[i]!, o = row[i]!, sill = storey ? o.y - o.height / 2 - 0.1 : floor, head = o.y + o.height / 2 + (storey ? 0.1 : 0.35);
        if (use.what === 'door') { if (!storey) number(heap, numberOf(lot, usesOf(lot, 0, seed), i), (a + b) / 2, floor + 3.0, -1.31, 0.24); continue; }
        const share = isHatch(lot, storey, i) ? 0 : blindOf(seed, storey, i, use), y = head - share * (head - sill);
        if (!room) {
          idle(heap, seed, storey, i, use, a - 0.04, b + 0.04, sill, (sill + head) / 2, head, pane, isHatch(lot, storey, i), 0.04, true);
        } else dress(heap, lot, seed, storey, i, use, room, a, b, sill, head, pane - 0.02);
      }
    }
  });
}
/** A block is drawn in this many stretches, each fine or coarse by itself. */
export const PARTS = 4;
/** All houses of a block, or only those of one stretch. Those round the corner belong to it as well: the south side of the block to its start, the north side to its end. */
export function houses(id: BlockId, modelled: ReadonlySet<string> = new Set(), coarse = false, part = -1): Heap {
  const block = BLOCKS[id], heap = new Heap(side('right', 0), coarse);
  for (const at of ['right', 'left'] as const) {
    const row = block.lots.filter((l) => l.side === at);
    row.forEach((lot, i) => {
      if (part >= 0 && Math.min(PARTS - 1, Math.floor(((lot.at + lot.width / 2) / block.length) * PARTS)) !== part) return;
      heap.frame = side(at, -lot.at);
      const before = row[i - 1], after = row[i + 1];
      // A front that comes as a model brings its own platform and roof. Walls behind it stay here.
      const model = modelled.has(lot.id);
      if (!model) front(heap, lot, seedOf(lot), false, undefined, [before ? 0 : 1, after ? 0 : 1]);
      if (model && lot.id === '72-76') rooms72(heap, lot, seedOf(lot));
      if (!model || lot.id === '72-76') {
        stoop(heap, lot);
        cellar(heap, lot, seedOf(lot));
        escape(heap, lot);
        roof(heap, lot, seedOf(lot));
      }
      if (modelled.has(lot.id) && lot.id === '28-30') rooms28(heap, lot);
      if (lot.id !== '28-30') for (const h of hungOn(id, lot, seedOf(lot))) hang(heap, h);
      body(heap, lot, { south: !!before && (before.height < lot.height + 0.1 || before.depth < lot.depth), north: !!after && (after.height < lot.height + 0.1 || after.depth < lot.depth) });
      for (const end of ['south', 'north'] as const) {
        if (end === 'south' ? before : after) continue;
        // The corner house shows its long side to the cross street, then come the neighbours.
        const s = at === 'right' ? 1 : -1, z = end === 'south' ? -lot.at : -(lot.at + lot.width), oz = end === 'south' ? 1 : -1;
        const flank: Lot = { ...lot, id: `${lot.id} flank`, width: lot.depth, bays: Math.max(2, Math.round((lot.depth - 1.4) / (lot.material === 'iron' ? 2.3 : 2.6))), groups: [Math.max(2, Math.round((lot.depth - 1.4) / (lot.material === 'iron' ? 2.3 : 2.6)))], project: [0, 0], crown: lot.crown === 'none' ? 'none' : 'flat', escape: null, spans: null };
        heap.frame = { x: s * STREET.front, z, ux: s, uz: 0, ox: 0, oz };
        // Its first windows belong to the rooms of the front on the avenue, 3 m of store behind the shop with them. Through those beside a lit room one sees into it.
        const clear = lot.storeys.map((_, storey) => { const uses = usesOf(lot, storey, seedOf(lot)), room = roomOf((end === 'south' ? uses[0] : uses[uses.length - 1])!.what); return room ? (storey ? 4.6 : Math.max(7, depthOf(room))) : 0; });
        front(heap, flank, i * 29 + 5 + oz + Math.round(block.length), lot.material === 'metal', { behind: Math.min(10.2, lot.depth - 0.7), simple: false, clear }, [1, 0]);
        for (let x = STREET.front + lot.depth, k = (i + (end === 'south' ? 1 : 3)) % FAR.length; x < 66; k = (k + 1) % FAR.length) {
          const [w, h, b, m, c, t, st] = FAR[k]!, far = guess(`${lot.id} ${end} ${k}`, w, h, b, m, c, t, st);
          heap.frame = { x: s * x, z, ux: s, uz: 0, ox: 0, oz };
          front(heap, far, k * 13 + i + 2 + oz + Math.round(x), true, { behind: 0, simple: true });
          body(heap, far, { south: true, north: true });
          x += w;
        }
      }
    });
  }
  covers(heap, block.length, part);
  paving(heap, id, part < 0 ? 0 : (block.length * part) / PARTS, part < 0 ? block.length : (block.length * (part + 1)) / PARTS);
  return heap;
}

/** Behind a window far away: a lamp left on, dimmer the further it is. */
const GLOW: readonly RoomName[] = ['works', 'living', 'store', 'works', 'store', 'store'];
type Corner = readonly [number, number, number];
/**
 * How the street goes on beyond the last piece, at the origin, looking to +Z: two rows of houses, a road between them, and one big pale building across
 * its end with a strip of sky beside it. Nobody ever gets there. `seed` tells the two ends apart. Seen this flat a street is piers, cornices and
 * whatever hangs out over the pavement, one behind the other: its windows lie deep in the wall and hardly show.
 */
export function farEnd(seed: number): Heap {
  const heap = new Heap({ x: 0, z: 0, ux: 1, uz: 0, ox: 0, oz: 1 }, true), front: Frame = heap.frame, wall = heap.get('stone'), iron = heap.get('castIron'), glass = heap.get('glass').paint(0xffffff);
  wall.calm = iron.calm = 0.5;
  const TINTS = [0xb4ac9a, 0x7c5145, 0x9a9488, 0x86604f, 0xb9b3a6, 0x8a9096, 0x6d5148, 0xa89d88] as const;
  /** The air makes everything paler the further off it is. */
  const air = (c: number, o: number): number => { const k = o > -400 ? -o / 1000 : Math.min(0.86, 0.4 + (-o - 400) / 1300); return [16, 8, 0].reduce((sum, b, i) => sum | (Math.round(((c >> b) & 255) * (1 - k) + [0xb2, 0xba, 0xc6][i]! * k) << b), 0); };
  const shine = (frame: Frame, u0: number, u1: number, y0: number, y1: number, at: number, q: number, o: number) => { heap.blinds.push({ room: GLOW[Math.min(GLOW.length - 1, Math.floor(q * 3 - o / 130))]!, frame, u0, u1, y0, y1, at, share: 0.4 + 0.6 * ((q * 7.3) % 1) }); };
  // The road goes on until the air has swallowed it, crossing after crossing.
  // Wet, it mirrors the sky: blue like the road before it, not the warm grey of the walls.
  wall.calm = 0; for (let i = 0; i < 9; i++) { const a = i * -116, b = a - 116; wall.paint(air(0x1a2334, (a + b) / 2), 0.62).quad([-9, -0.07, b], [-9, -0.07, a], [9, -0.07, a], [9, -0.07, b]); } wall.calm = 0.5;
  /** Here streets cross, 14 m wide. */
  const cross = [-88, -186, -292, -402, -520, -652, -800, -1040];
  for (const s of [-1, 1]) for (let o = 0, i = 0, c = 0; o > -1030; i++) {
    const left = (o - cross[c]!) / 2.54;
    if (left < 2.5) { o = cross[c]! - 14; c++; if (c >= cross.length) break; continue; }
    // Seen this flat and through so much air only piers, cornices and lit windows are left.
    const thin = o < -400;
    const dice = (k: number) => roll(seed + i, s + 3, k), want = 3 * (1 + Math.floor(dice(41) * 2.3)), bays = left - want < 2.5 ? Math.floor(left) : want, long = bays * 2.54, h = 13.5 + 15 * ((dice(42) * 0.5 + (i % 2) * 0.5) % 1), tint = air(TINTS[Math.floor(dice(43) * TINTS.length)]!, o), trim = dice(44) < 0.7 ? tint : air(0x6b665f, o);
    // The line of the fronts steps in and out by a hand's breadth or two. `out(m)`: m metres before the piers.
    const line = 7.62 + 0.3 * dice(45), out = (m: number) => s * (line - m), slab = (sheet: typeof wall, from: number, to: number, y0: number, y1: number, z0: number, z1: number, under = true) => sheet.box(Math.min(out(from), out(to)), Math.max(out(from), out(to)), y0, y1, z0, z1, under);
    const floor = 3.5 + 0.8 * dice(46), base = 4.3 + 0.9 * dice(47), floors = Math.max(2, Math.floor((h - 1.3 - base) / floor)), top = base + floors * floor + 1.2;
    slab(wall.paint(tint), -30, -0.24, -1, top, o - long, o, false);
    const rows = Array.from({ length: floors + 1 }, (_, f) => { const y = f ? base + (f - 1) * floor + 0.75 : 0.6; return [y, f ? y + floor * 0.62 : base - 0.6] as const; });
    for (let k = 0; k <= bays; k++) {
      const z = o - (long * k) / bays, half = k % 3 ? 0.3 : 0.42, near = Math.min(z + half, o);
      slab(wall.paint(tint), -0.24, 0, 0, top, Math.max(z - half, o - long), near, false);
      // One looks at the cheeks of the piers only, one before the other. Beside a window they are dark, beside the wall between two storeys light: that is how rows of windows read from here.
      wall.paint(air(0x343a44, o), 0.9); for (const [y0, y1] of rows) wall.face(Math.min(out(-0.24), out(0)), Math.max(out(-0.24), out(0)), y0, y1, near + 0.006);
    }
    // A ledge under every row of windows, the cornice, and the one over the shops.
    for (let f = 1; f <= floors; f++) slab(wall.paint(tint, 1.06), -0.24, 0.1, rows[f]![0] - 0.16, rows[f]![0], o - long, o);
    const high = 0.5 + 0.7 * dice(48), wide = 0.4 + 0.35 * dice(49);
    slab(iron.paint(trim), -0.24, wide, top - high * 0.45, top + 0.12, o - long, o); slab(iron, -0.24, wide * 0.5, top - high, top - high * 0.45, o - long, o);
    slab(iron, -0.24, 0.3, base - 0.45, base, o - long, o);
    for (let f = 0; f <= floors; f++) for (let k = 0; k < bays; k++) {
      const q = roll(seed + i * 7 + f, k, s + 45), z0 = o - (long * (k + 0.16)) / bays, z1 = o - (long * (k + 0.84)) / bays, [y0, y1] = rows[f]!, at = out(-0.22);
      if (q < (f ? 0.08 : 0.3)) shine({ x: at, z: 0, ux: 0, uz: -1, ox: -s, oz: 0 }, -z0, -z1, y0, y1, 0, roll(seed + i * 5 + f, k, s + 71), o);
      else if (thin) continue; else if (s < 0) glass.quad([at, y0, z0], [at, y0, z1], [at, y1, z1], [at, y1, z0]); else glass.quad([at, y0, z1], [at, y0, z0], [at, y1, z0], [at, y1, z1]);
    }
    // What hangs out over the pavement: a fire escape, an awning, a board. Few, and none that shouts.
    const middle = o - long * (0.35 + 0.3 * dice(50));
    if (dice(51) < (thin ? 0.12 : 0.24)) for (let f = 1; f <= floors; f += thin ? 2 : 1) {
      const y = base + (f - 1) * floor + 0.55; slab(iron.paint(air(0x33363b, o)), -0.1, 1.05, y - 0.1, y, middle - 2.1, middle + 2.1); slab(iron, 1.0, 1.05, y + 0.45, y + 0.5, middle - 2.1, middle + 2.1); slab(iron, -0.1, 1.05, y + 0.92, y + 0.98, middle - 2.1, middle + 2.1);
      if (thin) continue;
      for (const u of [0.08, 0.4, 0.72, 1.0]) slab(iron, u, u + 0.05, y, y + 0.92, middle + 2.05, middle + 2.1, false);
    }
    if (dice(52) < 0.3) {
      // An awning slopes: its end, the cloth, the hem.
      const cloth = iron.paint(air([0x2e2422, 0x232b28, 0x272b31, 0x35332f][Math.floor(dice(53) * 4)]!, o), 0.7), z0 = middle - 1.9, z1 = middle + 1.9, fold = (...[a, b, c, d]: [Corner, Corner, Corner, Corner]) => { if (s > 0) cloth.quad(a, b, c, d); else cloth.quad(b, a, d, c); };
      fold([out(1.2), 2.6, z1], [out(-0.2), 2.6, z1], [out(-0.2), 3.55, z1], [out(1.2), 2.82, z1]); fold([out(1.2), 2.82, z1], [out(-0.2), 3.55, z1], [out(-0.2), 3.55, z0], [out(1.2), 2.82, z0]); fold([out(1.2), 2.6, z0], [out(1.2), 2.6, z1], [out(1.2), 2.82, z1], [out(1.2), 2.82, z0]);
    }
    if (dice(54) < 0.45) slab(iron.paint(air([0x4a453b, 0x343a43, 0x7a2a22, 0xc4bdad, 0x1c1d20][Math.floor(dice(55) * 5)]!, o)), 0.25, 0.92, 3.6 + 0.4 * dice(56), 4.4 + 0.4 * dice(56), o - 1.1, o - 1.0);
    if (dice(57) < 0.3) slab(iron.paint(air([0x8c2a22, 0xcac4b5, 0x1c1d20, 0x27476c][Math.floor(dice(58) * 4)]!, o)), 0.25, 0.88, 5.6, 7.4 + 0.8 * dice(59), middle + 0.02, middle + 0.08);
    o -= long;
  }
  /** The first cars of the rows, through a long lens as large as a thumbnail: a body with round flanks and a round tail, wheels, lamps at its corners, a plate, a cabin that draws in to its roof. */
  const fine = (x: number, o: number, tint: number, tall: number, lit: boolean) => {
    const c = air(tint, o), d = air(0x14171b, o), belt = tall * 0.6, half = [[0.7, 0.24], [0.86, 0.36], [0.885, 0.56], [0.84, belt - 0.05], [0.7, belt]] as const;
    // Sections from the near end to the far one: how far ahead, how wide, how much its lower edge rises and its upper one falls.
    const cuts = [[0, 0.8, 0.14, 0.1], [0.07, 0.93, 0.05, 0.03], [0.3, 1, 0, 0], [3.9, 1, 0, 0.02], [4.3, 0.84, 0.1, 0.14]] as const;
    const at = (k: number, i: number, s: number): Corner => { const [z, wide, up, down] = cuts[k]!, [u, y] = half[i]!, t = (y - 0.24) / (belt - 0.24); return [x + s * u * wide, y + up * (1 - t) - down * t, o - z]; };
    for (const s of [-1, 1]) for (let k = 1; k < cuts.length; k++) for (let i = 1; i < half.length; i++) { iron.paint(c, i === 1 ? 0.6 : i === 2 ? 0.85 : i === 4 ? 1.25 : 1.05); const a = at(k - 1, i - 1, s), b = at(k, i - 1, s), e = at(k, i, s), f = at(k - 1, i, s); if (s > 0) iron.quad(a, b, e, f); else iron.quad(b, a, f, e); }
    for (let i = 1; i < half.length; i++) iron.paint(c, i === 1 ? 0.5 : i === 2 ? 0.8 : 1).quad(at(0, i - 1, -1), at(0, i - 1, 1), at(0, i, 1), at(0, i, -1));
    iron.paint(c, 1.3).quad(at(0, 4, -1), at(0, 4, 1), at(2, 4, 1), at(2, 4, -1)); iron.quad(at(2, 4, -1), at(2, 4, 1), at(4, 4, 1), at(4, 4, -1));
    // Dark under it, wheels, the bumper, a plate.
    iron.paint(d, 0.4).box(x - 0.62, x + 0.62, 0.02, 0.3, o - 4.1, o - 0.3, false); for (const s of [-1, 1]) for (const z of [0.55, 3.15]) iron.paint(d, 0.6).box(x + s * 0.74 - 0.11, x + s * 0.74 + 0.11, -0.07, 0.42, o - z - 0.6, o - z, false);
    iron.paint(d, 1.3).face(x - 0.66, x + 0.66, 0.37, 0.44, o + 0.012); iron.paint(air(0x9a988c, o), 0.7).face(x - 0.17, x + 0.17, 0.5, 0.6, o + 0.014);
    if (!lit) for (const s of [-1, 1]) { iron.paint(air(0x6a1410, o)).face(x + s * 0.55 - 0.13, x + s * 0.55 + 0.13, belt - 0.27, belt - 0.13, o + 0.014); iron.paint(air(0x8a7a6a, o)).face(x + s * 0.4 - 0.04, x + s * 0.4 + 0.04, belt - 0.27, belt - 0.13, o + 0.014); }
    // Cabin: glass all round between posts, a roof that is higher in the middle.
    const rim = tall - 0.09, z0 = o - 0.62, z1 = o - 1.32, z2 = o - 2.75, z3 = o - 3.55, u0 = 0.77, u1 = 0.62;
    glass.quad([x - u0 + 0.07, belt, z0], [x + u0 - 0.07, belt, z0], [x + u1 - 0.05, rim, z1], [x - u1 + 0.05, rim, z1]);
    for (const s of [-1, 1]) {
      const a: Corner = [x + s * u0, belt, z0], b: Corner = [x + s * u0, belt, z3], e: Corner = [x + s * u1, rim, z2], f: Corner = [x + s * u1, rim, z1]; if (s > 0) glass.quad(a, b, e, f); else glass.quad(b, a, f, e);
      iron.paint(c, 1.1); const p: Corner[] = [[x + s * u0, belt, z0 + 0.01], [x + s * (u0 - 0.07), belt, z0 + 0.012], [x + s * (u1 - 0.05), rim, z1 + 0.012], [x + s * u1, rim, z1 + 0.01]]; if (s < 0) iron.quad(p[0]!, p[1]!, p[2]!, p[3]!); else iron.quad(p[1]!, p[0]!, p[3]!, p[2]!);
      const r0: Corner = [x + s * u1, rim, z1], r1: Corner = [x + s * u1, rim, z2], m1: Corner = [x + s * 0.4, tall, z2 + 0.12], m0: Corner = [x + s * 0.4, tall, z1 - 0.12]; if (s > 0) iron.quad(r0, r1, m1, m0); else iron.quad(r1, r0, m0, m1);
    }
    iron.paint(c, 1.2).quad([x - 0.4, tall, z1 - 0.12], [x + 0.4, tall, z1 - 0.12], [x + 0.4, tall, z2 + 0.12], [x - 0.4, tall, z2 + 0.12]); iron.quad([x - u1, rim, z1], [x + u1, rim, z1], [x + 0.4, tall, z1 - 0.12], [x - 0.4, tall, z1 - 0.12]);
  };
  /** Seen from behind or before, 4.3 m long, its near end at `o`: under it dark, a screen that leans back, a roof. */
  const car = (x: number, o: number, tint: number, tall = 1.42, lit = false) => {
    if (o > -240) return fine(x, o, tint, tall, lit);
    const c = air(tint, o), belt = tall * 0.61, d = air(0x1d2126, o);
    iron.paint(d).box(x - 0.8, x + 0.8, -0.05, 0.32, o - 4.1, o - 0.12, false); iron.paint(c).box(x - 0.88, x + 0.88, 0.3, belt, o - 4.3, o, false);
    glass.quad([x - 0.76, belt, o - 0.5], [x + 0.76, belt, o - 0.5], [x + 0.62, tall - 0.05, o - 1.25], [x - 0.62, tall - 0.05, o - 1.25]);
    iron.paint(d); for (const s of [-1, 1]) { const a: Corner = [x + s * 0.8, belt, o - 0.5], b: Corner = [x + s * 0.8, belt, o - 3.7], e: Corner = [x + s * 0.64, tall - 0.05, o - 3.1], f: Corner = [x + s * 0.64, tall - 0.05, o - 1.25]; if (s > 0) iron.quad(a, b, e, f); else iron.quad(b, a, f, e); }
    iron.paint(c); iron.box(x - 0.67, x + 0.67, tall - 0.06, tall, o - 3.2, o - 1.2, false); for (const s of [-1, 1]) iron.quad([x + s * 0.72 - 0.05, belt, o - 0.47], [x + s * 0.72 + 0.05, belt, o - 0.47], [x + s * 0.62 + 0.05, tall, o - 1.22], [x + s * 0.62 - 0.05, tall, o - 1.22]);
  };
  const COATS = [0x3b4046, 0x6f7376, 0x23272c, 0x59352f, 0x8b8d8b, 0x2f3b48] as const;
  // Parked along both kerbs, with gaps, a lorry between them. Their paint keeps its own colour, the mean of the walls would make crates of them.
  iron.calm = 0.15;
  for (const s of [-1, 1]) for (let i = 0, o = -6; o > -640; i++) {
    const q = roll(seed + i, s + 5, 81), free = cross.some((c) => o - 4.6 < c + 5 && o > c - 19);
    if (!free && q < 0.74) {
      const x = s * (3.45 + 0.12 * roll(seed + i, s, 82));
      if (i % 14 === (s > 0 ? 12 : 9)) {
        // The box of a lorry from behind: a frame, a roller door in it, lamps below.
        iron.paint(air([0x6a6e70, 0x47525e, 0x75706a][i % 3]!, o), 0.85).box(x - 1.0, x + 1.0, 0.8, 2.85, o - 5.6, o); iron.paint(air(0x33383d, o)); for (const [u0, u1, y0, y1] of [[-1.0, -0.88, 0.8, 2.85], [0.88, 1.0, 0.8, 2.85], [-0.88, 0.88, 2.7, 2.85]] as const) iron.face(x + u0, x + u1, y0, y1, o + 0.02); iron.paint(air(0x202327, o)).box(x - 0.95, x + 0.95, 0.1, 0.8, o - 7.2, o - 0.2, false);
        for (let k = 0; k < 6; k++) iron.paint(air(k % 2 ? 0x4a4e52 : 0x3b3f43, o)).face(x - 0.86, x + 0.86, 0.95 + 0.29 * k, 1.24 + 0.29 * k, o + 0.012);
        for (const e of [-0.84, 0.84]) iron.paint(air(0x5a1814, o)).face(x + e - 0.1, x + e + 0.1, 0.58, 0.74, o - 0.18); o -= 2.4;
      }
      else { car(x, o, COATS[Math.floor(q * 8.1) % COATS.length]!, q < 0.2 ? 1.72 : 1.42); if (o <= -240 && o > -300) for (const e of [-0.7, 0.7]) iron.paint(air(0x4a1512, o)).face(x + e - 0.13, x + e + 0.13, 0.62, 0.76, o + 0.012); }
    }
    o -= 5.3 + 1.6 * roll(seed + i, s + 9, 83);
  }
  // Four on their way to us, lamps lit.
  for (const [x, o, d] of [[1.1, -236, 0], [-1.0, -384, 1], [1.2, -545, 2], [-0.9, -730, 3]] as const) { car(x, o, COATS[d]!, 1.42, true); for (const e of [-0.62, 0.62]) heap.blinds.push({ room: 'lamps', frame: front, u0: x + e - 0.1, u1: x + e + 0.1, y0: 0.58, y1: 0.74, at: o + 0.02, share: 0.1 }); }
  iron.calm = 0.5;
  // At every crossing a post on the kerb, its arm over the road, and the signal on it: a red or a green point.
  cross.slice(0, 7).forEach((c, i) => {
    const s = i % 2 ? -1 : 1, z = c + 0.6, x = s * 4.7, e = s * 1.5, green = (i + (seed ? 1 : 0)) % 3 === 2, post = air(0x33373b, c);
    iron.paint(post).box(x - 0.08, x + 0.08, 0, 6.1, z - 0.16, z, false); iron.box(Math.min(x, e), Math.max(x, e), 5.72, 5.82, z - 0.1, z);
    for (const [u, y] of [[e, 5.1], [x - s * 0.24, 3.0]] as const) {
      iron.paint(air(0x4d4327, c)).box(u - 0.17, u + 0.17, y - 0.5, y + 0.5, z - 0.05, z + 0.18);
      const at = y + (green ? -0.31 : 0.31), r = 0.105, p = (k: number): Corner => [u + r * Math.cos((k * Math.PI) / 4 + 0.39), at + r * Math.sin((k * Math.PI) / 4 + 0.39), z + 0.2];
      wall.calm = 0; wall.paint(green ? 0x20ff9a : 0xff2414, 7); for (const [k0, k1, k2, k3] of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]] as const) wall.quad(p(k0), p(k1), p(k2), p(k3)); wall.calm = 0.5;
    }
  });
  // Two or three bare trees, a trunk and a few thin branches.
  for (const [x, o, h] of [[5.5, -128, 6.4], [-5.6, -224, 5.8], [5.6, -330, 6.8], [-5.4, -450, 6.2]] as const) {
    iron.paint(air(0x3a352f, o)).box(x - 0.07, x + 0.07, 0, h * 0.45, o - 0.1, o, false);
    for (let k = 0; k < 11; k++) { const a = (roll(seed + k, Math.round(-o), 84) - 0.5) * 2.1, y = h * (0.3 + 0.045 * k), l = h * (0.52 - 0.03 * k), u = x + Math.sin(a) * l, v = y + Math.cos(a) * l, m: Corner = [x + Math.sin(a * 0.7) * l * 0.5, y + Math.cos(a * 0.7) * l * 0.5, o]; iron.quad([x - 0.035, y, o], [x + 0.035, y, o], [m[0] + 0.025, m[1], o], [m[0] - 0.025, m[1], o]); iron.quad([m[0] - 0.025, m[1], o], [m[0] + 0.025, m[1], o], [u + 0.008, v, o], [u - 0.008, v, o]); }
  }
  /** A big building that looks down the street: piers from below to above, a dark window between two and two, few of them lit. */
  const big = (x0: number, x1: number, y0: number, h: number, o: number, tint: number, step = 3.1, storey = 3.6) => {
    const n = Math.max(2, Math.round((x1 - x0) / step)), w = (x1 - x0) / n, m = Math.floor((h - 1.6 - y0) / storey), pier = 0.16 * w;
    // Between the piers the wall lies back and is darker.
    wall.paint(air(tint, o), 0.72).box(x0, x1, y0 - 1, h, o - 26, o, false); wall.paint(air(tint, o));
    for (let k = 0; k <= n; k++) { const c = x0 + w * k; wall.box(Math.max(x0, c - pier), Math.min(x1, c + pier), y0 - 1, h, o, o + 0.45, false); }
    wall.box(x0 - 0.5, x1 + 0.5, h - 0.9, h, o, o + 1.1); if (h - y0 > 30) { wall.box(x0 - 0.2, x1 + 0.2, y0 + 10.4, y0 + 11.2, o, o + 0.8); wall.box(x0 - 0.2, x1 + 0.2, h - 9.4, h - 8.8, o, o + 0.8); }
    for (let f = 0; f < m; f++) for (let k = 0; k < n; k++) {
      const u0 = x0 + w * k + 1.25 * pier, u1 = x0 + w * (k + 1) - 1.25 * pier, y = y0 + (f + 0.3) * storey, high = 0.61 * storey, q = roll(seed + f * 3 + Math.round(h), k, 47), c = (u0 + u1) / 2;
      // Always two beside each other.
      for (const [a, b] of [[u0, c - 0.09], [c + 0.09, u1]] as const) if (q < (f || y0 ? 0.08 : 0.4)) shine(front, a, b, y, y + high, o + 0.05, (q * 137) % 1, -40); else {
        glass.face(a, b, y, y + high, o + 0.05);
        // A blind here and there, no two equally far down.
        const d = roll(seed + f * 5 + (a === u0 ? 1 : 2), k, 48);
        if (d < 0.34) wall.paint(air([0xb8b0a0, 0x8f8a80, 0xa79a84][Math.floor(d * 50) % 3]!, o), 0.9).face(a + 0.05, b - 0.05, y + high * (0.82 - 2.1 * d), y + high - 0.05, o + 0.09);
      }
    }
  };
  /** A water tank on its legs. */
  const tank = (x: number, y: number, o: number, r: number) => {
    for (const k of [-1, 1]) iron.paint(0x3a3c40).box(x + k * r * 0.7 - 0.12, x + k * r * 0.7 + 0.12, y, y + 2.4, o - 0.2, o); iron.box(x - r, x + r, y + 2.3, y + 2.5, o - r, o);
    wall.paint(air(0x6b5a4a, o)).lathe(x, o, [[r, y + 2.5], [r, y + 2.5 + r * 2.1], [r * 1.08, y + 2.5 + r * 2.1], [0.05, y + 2.5 + r * 2.9]], 10);
  };
  /**
   * The tower behind it all, turned against the street: one face towards us, one in shade, set back as it goes up. Its storeys are half as high as real ones, so that it
   * seems to stand twice as far away. Behind so much air a window is hardly darker than its wall, and each throws back another piece of sky.
   */
  const tower = (x: number, o: number, angle: number, tint: number, tiers: ReadonlyArray<readonly [wide: number, deep: number, y0: number, y1: number]>, flat = false) => {
    const c = Math.cos(angle), q = Math.sin(angle), storey = 2.05, pale = air(air(tint, o), o);
    for (const [wide, deep, y0, y1] of tiers) for (const side of [0, angle < 0 ? 1 : -1]) {
      const nx = side ? side * c : q, nz = side ? -side * q : c, half = (side ? wide : deep) / 2, w = (side ? deep : wide) / 2, shade = side ? 0.5 : 1, f: Frame = { x: x + nx * half, z: o + nz * half, ux: nz, uz: -nx, ox: nx, oz: nz };
      wall.frame(f); const corner = 0.13 * w + 0.3, n = Math.max(2, Math.round((2 * w - 2 * corner) / 1.25)), bay = (2 * w - 2 * corner) / n, floors = Math.floor((y1 - y0 - 0.9) / storey), key = 90 + side + Math.round(y0);
      if (!side) wall.paint(pale, 0.8).box(-w, w, y0 - 1, y1, -deep, -0.32, false); else wall.paint(pale, 0.4).face(-w, w, y0 - 1, y1, -0.3);
      wall.paint(pale, shade); for (const e of [-1, 1]) wall.box(e < 0 ? -w : w - corner, e < 0 ? -w + corner : w, y0 - 1, y1, -0.3, 0, false);
      for (let k = 1; k < n; k++) { const u = -w + corner + k * bay; wall.box(u - 0.2, u + 0.2, y0 - 1, y1 + (k % 2 ? 0.55 : 0), -0.3, 0.05, false); }
      wall.paint(pale, shade * 1.1).box(-w - 0.12, w + 0.12, y1 - 0.62, y1 + 0.12, -0.5, 0.16); wall.paint(pale, shade * 0.9).box(-w - 0.05, w + 0.05, y1 - 1.0, y1 - 0.8, -0.3, 0.1);
      for (let i = 0; i < floors; i++) for (let k = 0; k < n; k++) {
        const u0 = -w + corner + k * bay + 0.26, u1 = u0 + bay - 0.52, y = y0 + 0.4 + i * storey, d = (j: number) => roll(seed + i * 7 + key, k, j), late = roll(seed + i, key, 57) < 0.12;
        if (d(58) < (late ? 0.4 : 0.05)) { shine(f, u0, u1, y, y + 1.25, -0.1, d(59), -240); continue; }
        wall.paint([0x39414e, 0x47515f, 0x566171, 0x687585, 0x414a58][Math.floor(d(60) * 5)]!, 0.55 + 0.4 * shade).face(u0, u1, y, y + 1.25, -0.16);
        if (d(61) < 0.38) wall.paint(pale, shade * (0.55 + 0.3 * d(62))).face(u0, u1, y + 1.25 * (1 - 0.2 - 1.7 * d(61)), y + 1.25, -0.08);
      }
    }
    if (flat) { wall.frame(front); iron.frame(front); return; }
    // A roof of old copper on the last step.
    const [wide, deep, , y1] = tiers[tiers.length - 1]!, h = wide * 0.75, at = (u: number, v: number, y: number): Corner => [x + u * c + v * q, y, o - u * q + v * c];
    wall.frame(front); iron.frame(front);
    const roof = [at(-wide / 2, deep / 2, y1), at(wide / 2, deep / 2, y1), at(wide / 2, -deep / 2, y1), at(-wide / 2, -deep / 2, y1)] as const, tip = (i: number) => at([-0.12, 0.12, 0.12, -0.12][i]!, [0.12, 0.12, -0.12, -0.12][i]!, y1 + h);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; wall.paint(air(0x5f8274, o), i === 0 ? 0.9 : 0.5).quad(roof[i]!, roof[j]!, tip(j), tip(i)); }
    iron.paint(0x50565e).box(x - 0.06, x + 0.06, y1 + h - 0.1, y1 + h + 2.4, o - 0.06, o + 0.06, false);
  };
  // `m`: the other end is the other way round and lower. Within 7.6 m the baked light of the street lies on it, beyond 12 m none: a pale thing between would show the edge.
  // A tall house far behind closes most of the gap, and beside it the street runs on into the light: a narrow way between edges that draw together (S5, 01:36; O1, 01:59).
  // It must not be wider than the street: beyond x 7.6 m the light grid ends, and a wider one was black on one half.
  const m = seed ? 1 : -1, across = (a: number, b: number, h: number, o: number, tint: number, step?: number, storey?: number) => { big(m > 0 ? a : -b, m > 0 ? b : -a, 0, h, o, tint, step, storey); }, k = seed ? 1 : 0.8;
  tower(m * -1.15, -1075, m * -0.36, 0xcfc4b0, [[10.6, 7, 0, 36 * k], [8.6, 5.8, 36 * k, 55 * k], [6.2, 4.6, 55 * k, 68 * k], [3.7, 2.9, 68 * k, 75 * k]]);
  // Before it a lower house of brick, not in line with it: the tower's one edge ends behind its roof with a tank and the head of a lift (S5, 04:59).
  tower(m * 3.9, -1010, m * 0.16, 0xa87e68, [[6.6, 5, 0, 39 * k], [3.0, 3.2, 39 * k, 42.6 * k]], true); tank(m * 6.1, 39 * k, -1009, 0.75);
  across(12.6, 27, 62 * k, -585, 0x7f5b4e, 2.6, 3.7); tank(m * 15.5, 62 * k, -590, 2.1); across(13, 30, 40, -300, 0x8d959b); across(-30, -13, 44 * k, -430, 0x836c60);
  // Far behind the tower's other edge a broad low house, so that it does not stand alone in the gap (S5, 06:45). As far off as this it keeps out of the baked light, which would show its edge.
  across(-42.5, -13.2, 97 * k, -2320, 0xb4b9c0, 2.9, 3.4);
  if (seed) { big(-60, -22, 0, 118, -780, 0xbfc4ca); big(24, 52, 0, 80, -900, 0xb4b9c0); } else { big(24, 52, 0, 96, -840, 0xbfc4ca); }
  // Where the road meets the sky: nothing but a low pale edge.
  wall.paint(air(0x8d949e, -1000)).box(-60, 60, -1, 1.9, -1062, -1050, false);
  return heap;
}
