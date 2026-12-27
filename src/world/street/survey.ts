/**
 * The survey of Greene Street as pure data. Sources, method and doubts: art/street/SURVEY.md.
 * Metres. `at` runs north from the start of the block, the south-east corner of the block (the house corner, not the kerb). Heights are above the pavement
 * at the front. Every lot says how sure it is: m = measured (city data, 1905 insurance map, 1973 report), p = read from photographs, g = guess.
 */
import type { BlockId, CrossingId, Side } from '../../contracts';

/** Street and road. The street is 50 feet between the fronts (1905 map), the road 8.43 m (Canal to Grand) and 8.23 m (Broome to Spring) between the kerbs. */
export const STREET = {
  front: 7.62,                 // x of the building line, both sides
  kerb: 4.2,                   // x of the road edge of the kerb stone, both sides, the same at every joint
  kerbWidth: 0.15, kerbHeight: 0.15,
  crown: 0.09,                 // the middle of the road lies this much above the gutter
  fall: 0.02,                  // pavement falls to the kerb, metres per metre
  cornerRadius: 3.2,
} as const;

/** Height above the middle of the road, at x metres from it. The same profile everywhere in a block and at every joint. */
export const profile = (x: number): number => {
  const a = Math.abs(x);
  if (a < STREET.kerb) return -STREET.crown * (a / STREET.kerb) ** 2;
  return STREET.kerbHeight - STREET.crown + STREET.fall * Math.min(a - STREET.kerb, STREET.front - STREET.kerb);
};
/** The foot of the fronts above the middle of the road. */
export const FOOT = STREET.kerbHeight - STREET.crown + STREET.fall * (STREET.front - STREET.kerb);

export type Material = 'iron' | 'brick' | 'stone' | 'metal';
export type Head = 'flat' | 'round' | 'arch' | 'segment'; // window head: straight, straight with rounded corners, half round, shallow curve
export type Sure = 'm' | 'p' | 'g';
export interface Lot {
  readonly id: string;                      // house number
  readonly side: Side;
  readonly at: number; readonly width: number;
  readonly height: number;                  // top of the main cornice or parapet at the front
  readonly storeys: ReadonlyArray<number>;  // floor to floor, from the pavement. The rest up to `height` is frieze and cornice
  readonly bays: number;
  readonly pier: number;                    // width of the solid end pier on each side
  readonly column: number;                  // width of what stands between two windows
  readonly groups: ReadonlyArray<number>;   // windows stand in groups, from south to north
  readonly gap: number;                     // width of the solid pier between two groups
  readonly material: Material;
  readonly color: number;                   // the paint or the brick, dry, sRGB
  readonly trim: number;                    // lintels, cornice, ground floor
  readonly head: Head;
  readonly crown: 'flat' | 'gable' | 'bow' | 'mansard' | 'none';       // what stands on the cornice
  readonly project: readonly [number, number];                         // bays from..to that stand forward, [0, 0] = none
  readonly stoop: number;                   // height of the iron platform with steps before the door, 0 = door on the pavement
  readonly escape: readonly [number, number] | null;                   // bays from..to that the fire escape covers
  readonly depth: number;                   // of the house
  /** Measured windows, metres from the south edge of the house, where the rhythm is not even. */
  readonly spans: ReadonlyArray<readonly [number, number]> | null;
  /** Measured sill and head of each storey, metres above the middle of the road. */
  readonly levels: ReadonlyArray<readonly [number, number]> | null;
  readonly sure: { readonly width: Sure; readonly height: Sure; readonly bays: Sure; readonly look: Sure };
}

interface Row {
  id: string; w: number; h: number; s: number[]; b: number; mat?: Material; c: number; t?: number; head?: Head; crown?: Lot['crown']; proj?: [number, number];
  stoop?: number; esc?: [number, number]; pier?: number; col?: number; groups?: number[]; gap?: number; depth?: number; sure?: string; spans?: [number, number][]; levels?: [number, number][];
}
const row = (side: Side, start: number, rows: Row[]): Lot[] => {
  let at = start;
  return rows.map((r) => {
    const lot: Lot = {
      id: r.id, side, at: Math.round(at * 100) / 100, width: r.w, height: r.h, storeys: r.s, bays: r.b, pier: r.pier ?? 0.5, column: r.col ?? 0.42, groups: r.groups ?? [r.b], gap: r.gap ?? 0.8, material: r.mat ?? 'iron',
      color: r.c, trim: r.t ?? r.c, head: r.head ?? 'round', crown: r.crown ?? 'flat', project: r.proj ?? [0, 0], stoop: r.stoop ?? 0, escape: r.esc ?? null, depth: r.depth ?? 27, spans: r.spans ?? null, levels: r.levels ?? null,
      sure: { width: (r.sure?.[0] ?? 'm') as Sure, height: (r.sure?.[1] ?? 'm') as Sure, bays: (r.sure?.[2] ?? 'm') as Sure, look: (r.sure?.[3] ?? 'p') as Sure },
    };
    at += r.w;
    return lot;
  });
};

const CREAM = 0xd9d0b8, WHITE = 0xd8d6cf, BRICK = 0x76564a, BLUE = 0x7d8c9c, BLACK = 0x23252a, STONE = 0xa8977c, BUFF = 0xa19274, BROWN = 0x5d4a3c;

export interface Block { readonly length: number; readonly rise: number; readonly lots: ReadonlyArray<Lot>; readonly skew: { readonly start: number; readonly end: number } }
export const BLOCKS: Readonly<Record<BlockId, Block>> = {
  /** Canal to Grand: tax blocks 229 (west, odd) and 230 (east, even). */
  canalGrand: {
    length: 143.4, rise: 0.65,
    skew: { start: 0.18, end: 0 },          // Canal Street runs 10 degrees off: the west corner lies further north
    lots: [
      ...row('right', 0, [
        { id: '2-6', w: 31.0, h: 26.2, s: [5.2, 4.2, 4.0, 3.9, 3.8, 3.6], b: 9, mat: 'brick', c: BRICK, t: 0x4a4640, head: 'flat', pier: 0.9, col: 1.1, esc: [5, 7], depth: 14, sure: 'mmmp' },
        { id: '8', w: 6.7, h: 26.2, s: [5.2, 4.2, 4.0, 3.9, 3.8, 3.6], b: 3, c: 0xc9c2b4, head: 'round', stoop: 0.6, esc: [0, 2], sure: 'mmmg' },
        { id: '10-14', w: 17.6, h: 24.3, s: [5.3, 4.5, 4.3, 4.1, 3.9], b: 8, c: WHITE, stoop: 0.6, esc: [3, 5], sure: 'mmmp' },
        { id: '16', w: 6.55, h: 26.0, s: [5.4, 4.3, 4.0, 3.9, 3.7, 3.5], b: 3, c: WHITE, head: 'flat', stoop: 0.6, esc: [0, 2], sure: 'mmmp' },
        { id: '18', w: 6.55, h: 26.0, s: [5.4, 4.3, 4.0, 3.9, 3.7, 3.5], b: 3, c: 0x9a9a98, head: 'flat', stoop: 0.6, esc: [0, 2], sure: 'mmmp' },
        { id: '20-26', w: 22.8, h: 26.2, s: [5.7, 4.5, 4.1, 3.9, 3.75, 3.2], b: 10, groups: [5, 5], gap: 1.0, c: 0xd6c69c, head: 'flat', col: 0.36, stoop: 0.6, sure: 'mmmp' },
        { id: '28-30', w: 15.0, h: 23.2, s: [5.6, 4.8, 4.3, 4.1, 3.9], b: 6, c: BLUE, crown: 'mansard', proj: [2, 4], stoop: 0.9, sure: 'mmmp' },
        { id: '32', w: 7.45, h: 23.8, s: [5.6, 4.75, 4.3, 4.1, 3.7], b: 3, c: CREAM, crown: 'bow', stoop: 0.75, sure: 'mmmp' },
        { id: '34', w: 7.45, h: 23.8, s: [5.3, 4.5, 4.3, 4.1, 3.9], b: 4, c: CREAM, crown: 'gable', stoop: 0.35, sure: 'mmmp' },
        { id: '36', w: 22.3, h: 23.5, s: [5.0, 4.3, 4.1, 4.0, 3.8], b: 7, groups: [2, 3, 2], gap: 2.6, mat: 'brick', c: 0x8b604e, t: 0xa8946f, head: 'flat', pier: 0.9, col: 1.0, esc: [2, 5], depth: 6.8, sure: 'mpmp',
          // Read from the 2025 photograph through the camera of the match shot `iron`, 5 to 10 cm.
          spans: [[1.64, 2.68], [3.14, 4.4], [7.2, 8.63], [10.69, 12.22], [14.2, 15.68], [18.6, 19.76], [20.41, 21.66]], levels: [[0.95, 4.35], [5.95, 8.84], [10.57, 13.21], [14.6, 16.89], [18.35, 20.45]] },
      ]),
      ...row('left', 2.1, [
        { id: '1-13', w: 53.9, h: 26.5, s: [5.6, 3.9, 3.9, 3.9, 3.9, 3.7], b: 24, mat: 'metal', c: 0xc8c8c4, head: 'flat', col: 0.5, depth: 18, sure: 'mggg' },
        { id: '15-17', w: 11.95, h: 26.0, s: [5.4, 4.4, 4.1, 3.9, 3.7, 3.3], b: 6, groups: [3, 3], c: 0xe0dccb, head: 'flat', stoop: 0.6, sure: 'mmgp' },
        { id: '19-21', w: 13.95, h: 24.4, s: [5.5, 4.6, 4.3, 4.1, 3.9], b: 6, c: 0xd8d2bf, head: 'round', stoop: 0.8, esc: [1, 4], sure: 'mmmp' },
        { id: '23-25', w: 12.0, h: 24.2, s: [5.4, 4.5, 4.3, 4.1, 3.9], b: 6, c: 0xd9c08a, crown: 'gable', stoop: 0.95, esc: [2, 5], sure: 'mmmp' },
        { id: '27', w: 6.5, h: 17.0, s: [4.7, 3.9, 3.7, 3.4], b: 3, c: 0x8f8f8c, head: 'flat', stoop: 0.9, esc: [0, 2], sure: 'mmpp' },
        { id: '29', w: 5.75, h: 21.4, s: [5.6, 4.5, 3.8, 3.8, 3.0], b: 3, c: 0xdcd8c8, stoop: 0.5, sure: 'mppp' },
        { id: '31', w: 7.75, h: 23.3, s: [5.3, 4.4, 4.2, 4.0, 3.8], b: 3, c: 0x24453d, t: 0x5a2a22, head: 'flat', stoop: 0.5, esc: [0, 2], sure: 'mmmp' },
        // City roof 25.6 m; the rim of the cornice stands at 27.8 to 28.4 m in the 2014 photograph (camera of the match shot `north`).
        { id: '33', w: 29.5, h: 27.9, s: [5.9, 5.0, 4.7, 4.5, 4.3], b: 12, c: WHITE, pier: 0.95, col: 0.5, depth: 18, sure: 'mpmp' },
      ]),
    ],
  },
  /** Broome to Spring: tax blocks 486 (west, odd) and 485 (east, even). */
  broomeSpring: {
    length: 145.8, rise: 1.59, skew: { start: 0, end: 0 },
    lots: [
      ...row('right', 0, [
        // Its shapes are those of 55 across the street. Its brick was painted buff long ago and has gone grey, its stone is brown (S5, 27 Dec 08:05: both looked built from one wall).
        { id: '56', w: 30.9, h: 24.4, s: [5.2, 4.5, 4.3, 4.1, 3.9], b: 10, mat: 'brick', c: BUFF, t: BROWN, head: 'segment', pier: 0.9, col: 1.5, esc: [5, 7], depth: 23, sure: 'mmmp' },
        { id: '58-60', w: 15.3, h: 23.2, s: [5.3, 4.5, 4.2, 4.0, 3.8], b: 6, c: CREAM, stoop: 0.4, esc: [2, 4], sure: 'mpmp' },
        { id: '62-64', w: 14.95, h: 22.9, s: [5.2, 4.4, 4.2, 4.0, 3.8], b: 6, groups: [1, 4, 1], gap: 0.9, c: CREAM, crown: 'bow', stoop: 0.4, esc: [1, 3], sure: 'mmmp' },
        { id: '66-68', w: 15.6, h: 23.2, s: [5.3, 4.5, 4.2, 4.0, 3.8], b: 7, groups: [3, 4], gap: 0.7, c: BLACK, stoop: 0.8, esc: [3, 6], sure: 'mmmp' },
        { id: '70', w: 7.85, h: 15.4, s: [4.6, 3.6, 3.4, 3.1], b: 3, mat: 'brick', c: 0x835b4b, t: 0x7a6242, head: 'segment', col: 1.0, esc: [0, 2], sure: 'mmmp' },
        { id: '72-76', w: 22.7, h: 22.9, s: [5.3, 4.4, 4.2, 4.0, 3.7], b: 10, groups: [1, 8, 1], gap: 0.9, c: 0xdccfa6, crown: 'gable', proj: [4, 6], stoop: 0.3, esc: [1, 4], sure: 'mmmp' },
        { id: '78', w: 7.6, h: 23.2, s: [4.6, 3.8, 3.7, 3.6, 3.4, 3.1], b: 4, mat: 'stone', c: 0x8d8578, t: BRICK, head: 'flat', esc: [1, 3], sure: 'mmmp' },
        { id: '80-82', w: 15.25, h: 23.3, s: [5.4, 4.5, 4.2, 4.0, 3.8], b: 6, c: 0xccd0d4, stoop: 0.2, esc: [2, 5], sure: 'mpmp' },
        { id: '84-86', w: 15.65, h: 25.8, s: [5.0, 4.1, 4.0, 3.9, 3.7, 3.4], b: 6, mat: 'brick', c: 0x7c584a, t: STONE, head: 'segment', col: 1.0, esc: [2, 4], sure: 'mmmp' },
      ]),
      ...row('left', 0, [
        { id: '55', w: 31.2, h: 23.5, s: [5.2, 4.4, 4.2, 4.0, 3.8], b: 10, mat: 'brick', c: BRICK, t: STONE, head: 'segment', pier: 0.9, col: 1.5, depth: 15, sure: 'mmmp' },
        { id: '57-63', w: 30.2, h: 25.9, s: [5.4, 4.3, 4.1, 3.9, 3.7, 3.3], b: 12, groups: [3, 6, 3], gap: 1.2, mat: 'brick', c: 0x80594b, t: 0xa58e66, head: 'flat', col: 0.9, stoop: 0.5, esc: [5, 7], sure: 'mmgp' },
        { id: '65', w: 7.75, h: 22.7, s: [5.3, 4.4, 4.2, 4.0, 3.7], b: 3, c: CREAM, stoop: 0.5, esc: [0, 2], sure: 'mmmp' },
        { id: '67', w: 7.85, h: 22.8, s: [5.3, 4.4, 4.2, 4.0, 3.7], b: 3, c: CREAM, stoop: 0.5, esc: [1, 3], sure: 'mmmp' },
        { id: '69-71', w: 11.4, h: 23.6, s: [5.4, 4.5, 4.3, 4.1, 3.9], b: 5, c: CREAM, stoop: 0.5, esc: [1, 3], sure: 'mmmp' },
        { id: '73', w: 11.4, h: 23.6, s: [5.4, 4.5, 4.3, 4.1, 3.9], b: 5, c: 0xd2c194, stoop: 0.5, esc: [1, 3], sure: 'mmpp' },
        { id: '75', w: 7.75, h: 23.5, s: [5.4, 4.5, 4.3, 4.1, 3.9], b: 3, c: CREAM, stoop: 0.5, esc: [0, 2], sure: 'mpmp' },
        { id: '77', w: 7.35, h: 23.3, s: [5.4, 4.5, 4.3, 4.1, 3.8], b: 3, c: 0x8b939c, stoop: 0.5, esc: [0, 2], sure: 'mmmp' },
        { id: '79', w: 7.9, h: 16.4, s: [4.6, 3.9, 3.7, 3.4], b: 3, mat: 'brick', c: 0x7f5443, t: 0x55504a, head: 'flat', col: 1.1, esc: [0, 2], sure: 'mmmg' },
        { id: '81', w: 7.65, h: 24.2, s: [5.5, 4.6, 4.3, 4.1, 3.9], b: 3, c: 0x6c7580, stoop: 0.5, esc: [0, 2], sure: 'mmmp' },
        { id: '83-85', w: 15.35, h: 15.5, s: [4.9, 4.7, 4.3], b: 5, mat: 'brick', c: 0x5a4a44, t: 0x8a5c4b, head: 'flat', crown: 'none', col: 0.6, depth: 27, sure: 'mmgp' },
      ]),
    ],
  },
};

/** Cross streets, building line to building line, with the edge of their road. Greene is x, the cross street runs along x. */
export interface Crossing { readonly length: number; readonly rise: number; readonly pavement: number }
export const CROSSINGS: Readonly<Record<CrossingId, Crossing>> = {
  grand: { length: 15.1, rise: 0, pavement: 2.35 },     // 49 ft 6 in, road 10.4 m
  spring: { length: 15.2, rise: 0, pavement: 3.05 },    // 50 ft, road 9.1 m
};

/** An opening in a front, from the same numbers for grey houses, hatches, the kit and the bake. `at` and `y` are the middle, y above the middle of the road. */
export interface Opening { readonly lot: Lot; readonly storey: number; readonly bay: number; readonly at: number; readonly y: number; readonly width: number; readonly height: number }
export const floorOf = (lot: Lot, storey: number): number => lot.storeys.slice(0, storey).reduce((a, b) => a + b, FOOT);
/** Where one stands on the fire escape before a storey: a hand below the sills where they were measured (36, on the photograph), else a little above its floor. */
export const landingOf = (lot: Lot, storey: number): number => (lot.levels?.[storey] ? lot.levels[storey]![0] - 0.1 : floorOf(lot, storey) + 0.12);
/** Width of one window opening. */
const lightOf = (lot: Lot): number => (lot.width - 2 * lot.pier - (lot.groups.length - 1) * lot.gap - (lot.bays - lot.groups.length) * lot.column) / lot.bays;
/** South and north edge of every window, metres from the south edge of the house. */
export const bayEdges = (lot: Lot): ReadonlyArray<readonly [number, number]> => {
  if (lot.spans) return lot.spans;
  const w = lightOf(lot), out: [number, number][] = [];
  let x = lot.pier;
  for (const n of lot.groups) {
    for (let i = 0; i < n; i++, x += w + lot.column) out.push([x, x + w]);
    x += lot.gap - lot.column;
  }
  return out;
};
export const bayMiddles = (lot: Lot): number[] => bayEdges(lot).map(([a, b]) => (a + b) / 2);
export const openings = (lot: Lot): Opening[] => {
  const edges = bayEdges(lot), out: Opening[] = [], iron = lot.material === 'iron' || lot.material === 'metal';
  lot.storeys.forEach((tall, storey) => {
    const floor = floorOf(lot, storey), [sill, head] = lot.levels?.[storey] ?? [floor + (storey ? (iron ? 0.62 : 0.8) : Math.max(0.55, lot.stoop + 0.4)), floor + tall - (storey ? (iron ? 0.72 : 0.95) : 0.95)];
    edges.forEach(([a, b], bay) => out.push({ lot, storey, bay, width: b - a, height: head - sill, at: lot.at + (a + b) / 2, y: (sill + head) / 2 }));
  });
  return out;
};
