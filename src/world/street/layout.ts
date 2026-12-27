/** What the game plans with: real windows for deliveries and real places where a hazard can hang. Pure numbers, no file, no picture. Owner: O3. */
import type { AnchorSpot, BlockId, CrossingId, HatchSpot, HazardKind, LedgeSpot, LightSpot, PieceLayout, Side, StreetLayout } from '../../contracts';
import { BLOCKS, CROSSINGS, FOOT, type Lot, STREET, bayEdges, bayMiddles, floorOf, landingOf, openings } from './survey';
import { awningOf, darkOnes, isDark, usesOf } from './windows';

const X = (side: Side) => (side === 'right' ? STREET.front : -STREET.front);
/** From and to of the fire escape, metres of the block. */
const coverOf = (lot: Lot): readonly [number, number] => (lot.escape ? [lot.at + bayEdges(lot)[lot.escape[0]]![0], lot.at + bayEdges(lot)[lot.escape[1] - 1]![1]] : [Infinity, -Infinity]);
const clear = (lot: Lot, bay: number) => !lot.escape || bay < lot.escape[0] || bay >= lot.escape[1];

interface Hatch extends HatchSpot { readonly key: string }
/** Windows other parts count on: the address of the film and of the first lesson (O5, 23:32). */
const FIXED: readonly string[] = ['right 36 1 5'];
const keyOf = (lot: Lot, storey: number, bay: number) => `${lot.side} ${lot.id} ${storey} ${bay}`;
/**
 * The lower sash of a real window, or the upper half of a window on the ground floor. Only where it is dark, so that the lantern of the address is the one
 * bright thing there, and never behind a fire escape. At least one in 15 m of each side.
 */
function hatches(lots: ReadonlyArray<Lot>): Hatch[] {
  const out: Hatch[] = [], can = darkOnes(lots).filter((o) => o.storey < 3 && clear(o.lot, o.bay) && o.width >= (o.storey ? 0.7 : 0.9)).map((o) => ({ o, y: o.y + (o.storey ? -o.height / 4 : o.height / 4) })).filter((q) => q.y > 2.8 && q.y < 11);
  for (const side of ['right', 'left'] as const) {
    const mine = can.filter((q) => q.o.lot.side === side).sort((a, b) => a.o.at - b.o.at), kept = mine.filter((q) => FIXED.includes(keyOf(q.o.lot, q.o.storey, q.o.bay)));
    // From south to north: about 4.6 m on, now on this floor, now on that, else the next there is.
    for (let last = -2, k = 0; ; k++) {
      const on = mine.filter((q) => q.o.at > last + 2.6 && !kept.some((f) => f !== q && Math.abs(f.o.at - q.o.at) < 2.6)), wish = (q: (typeof mine)[number]) => Math.abs(q.o.at - last - 4.6) + (q.o.storey === [1, 2, 0][k % 3] ? 0 : 1.6);
      let best = on.filter((q) => q.o.at < last + 9).sort((a, b) => wish(a) - wish(b))[0] ?? on[0];
      if (!best) break;
      const passed = kept.find((f) => f.o.at > last + 0.1 && f.o.at < best!.o.at);
      if (passed) best = passed;
      const { o, y } = best;
      last = o.at;
      out.push({ key: keyOf(o.lot, o.storey, o.bay), name: `${o.lot.id} floor ${o.storey + 1} window ${o.bay + 1}`, at: o.at, x: X(side), y, side, width: Math.min(o.width, 1.9), height: o.height / 2 });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
const HATCHES = { canalGrand: hatches(BLOCKS.canalGrand.lots), broomeSpring: hatches(BLOCKS.broomeSpring.lots) } as const, KEYS = new Set([...HATCHES.canalGrand, ...HATCHES.broomeSpring].map((h) => h.key));
/** Is this window one of those that open for the courier? Then its bar stands where the opening ends and no blind hangs in it. */
export const isHatch = (lot: Lot, storey: number, bay: number): boolean => KEYS.has(keyOf(lot, storey, bay));

export const hatchesOf = (id: BlockId): readonly HatchSpot[] => HATCHES[id];
const ANCHORS = new Map<BlockId, readonly AnchorSpot[]>();
export const anchorsOf = (id: BlockId): readonly AnchorSpot[] => { let a = ANCHORS.get(id); if (!a) ANCHORS.set(id, (a = anchors(id))); return a; };
function anchors(id: BlockId): AnchorSpot[] {
  const { length, lots } = BLOCKS[id], out: AnchorSpot[] = [];
  for (const side of ['right', 'left'] as const) {
    const row = lots.filter((l) => l.side === side), x = X(side), lotAt = (at: number) => row.find((l) => at >= l.at && at < l.at + l.width);
    const put = (lot: Lot, name: string, at: number, y: number, kinds: HazardKind[], px = x) => out.push({ name: `${lot.id} ${name}`, at: Math.round(at * 100) / 100, x: px, y: Math.round(y * 100) / 100, side, for: kinds });
    const near = (list: number[], at: number) => list.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a));
    // Beams, brackets and awnings on the right side, where the camera never hangs. On the left only few, for lorries.
    const every = side === 'right' ? 7 : 14;
    for (let wish = 9; wish < length - 8; wish += every) {
      const lot = lotAt(wish);
      if (!lot) continue;
      const bays = bayMiddles(lot).map((u) => lot.at + u), window = near(bays, wish), foot = floorOf(lot, 0);
      // Between two windows, and a beam or a pole never through a fire escape (S3): then rather a house further on.
      const piers = [lot.at + 0.3, ...bays.slice(1).map((b, i) => (b + bays[i]!) / 2), lot.at + lot.width - 0.3], pier = near(piers, wish), covered = (at: number) => at > coverOf(lot)[0] - 0.7 && at < coverOf(lot)[1] + 0.7;
      const free = row.flatMap((l) => bayMiddles(l).map((u) => ({ lot: l, at: l.at + u }))).filter((q) => q.at < coverOf(q.lot)[0] - 0.7 || q.at > coverOf(q.lot)[1] + 0.7).reduce((a, b) => (Math.abs(b.at - wish) < Math.abs(a.at - wish) ? b : a));
      if (side === 'right') {
        // The beam comes out under the head of a window high up; low houses carry it on the roof.
        const top = free.lot.storeys.length - 1, beam = Math.min(floorOf(free.lot, Math.min(3, top)) + 2.6, 18.6);
        put(free.lot, 'hoist beam', free.at, Math.max(beam, Math.min(free.lot.height + FOOT + 1.2, 16.6)), ['hoist']);
        put(lot, 'roof edge', wish, lot.height + FOOT + 0.7, ['gondola']);
        for (const [name, kind, up] of [['pier, scaffold', 'scaffoldPole', 0.4], ['pier, bracket', 'hangingSign', 1.5]] as const) {
          const open = piers.filter((q) => !covered(q)), at = open.length ? near(open, wish) : pier;
          put(lot, name, at, floorOf(lot, 1) + up, [kind]);
        }
        put(lot, 'shop head', window, foot + lot.storeys[0]! - 0.95, ['awning']);
      }
      put(lot, 'kerb', wish, 0, ['tailLift'], side === 'right' ? 3.05 : -3.05);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
/** A street lamp of S2: `offset` is where its light hangs, seen from its foot. */
export interface Lamp { readonly block: BlockId | CrossingId; readonly x: number; readonly y: number; readonly at: number; readonly yaw: number; readonly lamp?: { readonly offset: ReadonlyArray<number> } }
/** Street lamps and bright shops: what is lit in the standing street. */
function lights(id: BlockId, lamps: ReadonlyArray<Lamp>): LightSpot[] {
  const out: LightSpot[] = lamps.filter((p) => p.block === id && p.lamp).map((p, i) => {
    const [u, y, o] = p.lamp!.offset as readonly [number, number, number], c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    return { name: `lamp ${i + 1}`, kind: 'lamp', at: p.at - (-u * s + o * c), x: p.x + u * c + o * s, y: p.y + y, side: p.x > 0 ? 'right' : 'left', width: 0 };
  });
  for (const lot of BLOCKS[id].lots) {
    const edges = bayEdges(lot), shop = (a: number, b: number, what: string) => { out.push({ name: `${lot.id} ${what}`, kind: 'shop', at: lot.at + (a + b) / 2, x: X(lot.side), y: FOOT + lot.stoop + 1.8, side: lot.side, width: b - a }); };
    if (lot.id === '28-30') { shop(0.3, lot.width - 0.3, 'shops'); continue; }
    for (const u of usesOf(lot, 0)) if (!isDark(u.what)) shop(edges[u.first]![0], edges[u.last]![1], u.what);
  }
  return out.sort((a, b) => a.at - b.at);
}
/** Edges that water drips from: every landing of a fire escape, the hem of every awning, every cornice. The same numbers the fronts are built with (house.ts). */
function ledges(id: BlockId): LedgeSpot[] {
  const out: LedgeSpot[] = [], cm = (v: number) => Math.round(v * 100) / 100;
  for (const lot of BLOCKS[id].lots) {
    const edges = bayEdges(lot), add = (kind: LedgeSpot['kind'], a: number, b: number, y: number, far: number) => { out.push({ kind, side: lot.side, at: cm(lot.at + (a + b) / 2), width: cm(b - a), x: X(lot.side), y: cm(y), out: far }); };
    if (lot.escape) for (let f = 1; f < lot.storeys.length; f++) add('landing', edges[lot.escape[0]]![0] - 0.15, edges[lot.escape[1] - 1]![1] + 0.15, landingOf(lot, f) - 0.06, 1.05);
    if (lot.id !== '28-30' && lot.id !== '72-76') for (const use of usesOf(lot, 0)) {
      const cloth = awningOf(lot, use), hole = openings(lot).find((o) => o.storey === 0)!, y = hole.y + hole.height / 2 + 0.14;
      if (cloth) add('awning', edges[use.first]![0] - 0.12, edges[use.last]![1] + 0.12, cloth === 'open' ? y - 0.92 : y - 0.15, cloth === 'open' ? 1.22 : 0.27);
    }
    if (lot.crown !== 'none') add('cornice', 0, lot.width, lot.height + FOOT - 0.12, 0.72);
  }
  return out.sort((a, b) => a.at - b.at);
}
const ends = { kerb: { left: -STREET.kerb, right: STREET.kerb }, fronts: { left: -STREET.front, right: STREET.front } } as const;
/** Level until O1 decides (D4). */
const block = (id: BlockId, lamps: ReadonlyArray<Lamp>): PieceLayout => ({ length: BLOCKS[id].length, rise: 0, ...ends, hatches: HATCHES[id].map(({ key: _, ...h }) => h), anchors: anchors(id), lights: lights(id, lamps), ledges: ledges(id) });
/** The light hangs on a wire between the corner houses, over the near and the far edge and over the middle. */
const crossing = (id: CrossingId): PieceLayout => {
  const { length, pavement } = CROSSINGS[id];
  return { length, rise: 0, ...ends, hatches: [], anchors: [pavement + 0.8, length / 2, length - pavement - 0.8].map((at, i) => ({ name: `${id} wire ${i + 1}`, at, x: STREET.front, y: 8.2, side: 'right' as const, for: ['trafficLight' as const] })) };
};
export const layoutOf = (lamps: ReadonlyArray<Lamp> = []): StreetLayout => ({
  blocks: { canalGrand: block('canalGrand', lamps), broomeSpring: block('broomeSpring', lamps) },
  crossings: { grand: crossing('grand'), spring: crossing('spring') },
});
