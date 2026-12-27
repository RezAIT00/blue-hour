/**
 * What every window and door is: a bright shop, a shop with one lamp left on far back, a closed one, a gate rolled down, a black doorway; upstairs a loft,
 * a blind half down, nobody at home. Bright and dim differ by about ten times (D21). The rooms themselves: rooms.json, art/street/interiors.py. Owner: O3.
 */
import type { BlockId } from '../../contracts';
import { BLOCKS, type Lot, type Opening, bayEdges, openings } from './survey';

export type Shop = 'ceramics' | 'books' | 'tailor' | 'gallery' | 'lamps' | 'cafe' | 'flowers' | 'press';
export type Loft = 'painter' | 'living' | 'office' | 'works' | 'store' | 'kitchen' | 'music';
export type RoomName = Shop | Loft | 'ceramics_dim' | 'books_dim' | 'tailor_dim' | 'press_dim';
/** `dark`: glass with nobody behind. `gate`: a steel shutter. `door`: the black doorway to the stairs. Else the room that lies behind these windows. */
export type What = RoomName | 'dark' | 'gate' | 'door';
/** Windows `first`..`last` of one storey belong together. */
export interface Use { readonly first: number; readonly last: number; readonly what: What }
/** Steady choice from whole numbers, the same in every run. */
export const pick = (a: number, b: number, c: number): number => {
  const n = Math.imul(a * 374761393 + b * 668265263 + c * 2147483647, 1274126177);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
};

/** Chosen so that delivery windows lie less than 15 m apart (art/street/salt.mjs). */
const SALT = 125;
/** The same, better shaken: neighbours have nothing in common. (`pick` stays as it is, other people's things stand where it put the platforms.) */
export const roll = (a: number, b: number, c: number): number => {
  let n = Math.imul(a + SALT, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d); n = Math.imul(n ^ (n >>> 15), 0x297a2d39);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

const isDim = (w: What) => w.endsWith('_dim') || w === 'store';
/** Not brighter than a tenth of a lit window. */
export const isDark = (w: What): boolean => w === 'dark' || w === 'gate' || w === 'door' || isDim(w);
export const roomOf = (w: What): RoomName | null => (w === 'dark' || w === 'gate' || w === 'door' ? null : w);

/**
 * Ground floors, from south to north: number of windows and what they are. Bright beside black; no lit shop has one of its own kind within 40 m on either side
 * of the street, over the crossings too (street.test.ts counts). The two long ones, gallery and press, never stand at a corner: there one looks in from the side.
 */
export const GROUND: Partial<Record<string, ReadonlyArray<readonly [number, What]>>> = {
  // Canal to Grand, right.
  '2-6': [[3, 'cafe'], [1, 'door'], [2, 'gate'], [3, 'ceramics_dim']], '8': [[2, 'press'], [1, 'door']], '10-14': [[3, 'tailor_dim'], [1, 'door'], [2, 'lamps'], [2, 'gate']],
  '16': [[1, 'door'], [2, 'dark']], '18': [[2, 'ceramics_dim'], [1, 'door']], '20-26': [[3, 'cafe'], [1, 'door'], [1, 'dark'], [3, 'press_dim'], [1, 'door'], [1, 'gate']],
  '28-30': [[3, 'gate'], [3, 'tailor']], '32': [[2, 'ceramics_dim'], [1, 'door']], '34': [[1, 'door'], [3, 'cafe']], '36': [[2, 'flowers'], [1, 'door'], [2, 'store'], [2, 'dark']],
  // Canal to Grand, left.
  '1-13': [[3, 'lamps'], [3, 'dark'], [1, 'door'], [3, 'gallery'], [4, 'dark'], [3, 'store'], [1, 'door'], [3, 'books'], [3, 'dark']],
  '15-17': [[2, 'gate'], [1, 'door'], [3, 'gallery']], '19-21': [[3, 'flowers'], [1, 'door'], [2, 'store']], '23-25': [[1, 'door'], [2, 'gate'], [3, 'books']],
  '27': [[2, 'tailor_dim'], [1, 'door']], '29': [[1, 'door'], [2, 'lamps']], '31': [[2, 'gallery'], [1, 'door']],
  '33': [[3, 'ceramics_dim'], [1, 'door'], [3, 'press'], [1, 'door'], [2, 'gate'], [2, 'books']],
  // Broome to Spring, right. Both corners at the crossing are lit: she comes in low between them.
  '56': [[3, 'office'], [1, 'gate'], [1, 'door'], [2, 'dark'], [2, 'press'], [1, 'door']], '58-60': [[2, 'books'], [1, 'door'], [2, 'dark'], [1, 'door']],
  '62-64': [[1, 'door'], [3, 'gate'], [2, 'lamps']], '66-68': [[3, 'ceramics'], [1, 'door'], [3, 'store']], '70': [[1, 'door'], [1, 'dark'], [1, 'door']],
  '72-76': [[1, 'door'], [3, 'flowers'], [3, 'cafe'], [1, 'door'], [2, 'dark']], '78': [[4, 'ceramics_dim']],
  '80-82': [[2, 'press_dim'], [1, 'door'], [2, 'gate'], [1, 'door']], '84-86': [[3, 'gate'], [3, 'books']],
  // Round the corner one looks through the same shop, then others.
  '56 flank': [[2, 'office'], [1, 'gate'], [1, 'door'], [3, 'tailor'], [1, 'dark']], '55 flank': [[2, 'ceramics'], [1, 'gate'], [2, 'lamps']],
  // Broome to Spring, left.
  '55': [[2, 'ceramics'], [1, 'door'], [2, 'dark'], [3, 'flowers'], [2, 'gate']], '57-63': [[3, 'gallery'], [1, 'door'], [3, 'dark'], [3, 'cafe'], [1, 'door'], [1, 'gate']],
  '65': [[1, 'door'], [2, 'tailor']], '67': [[2, 'press_dim'], [1, 'door']], '69-71': [[1, 'door'], [3, 'gallery'], [1, 'door']], '73': [[3, 'books_dim'], [1, 'door'], [1, 'gate']],
  '75': [[2, 'lamps'], [1, 'door']], '77': [[2, 'tailor_dim'], [1, 'door']], '79': [[2, 'gate'], [1, 'door']], '81': [[2, 'store'], [1, 'door']],
  '83-85': [[2, 'tailor_dim'], [2, 'flowers'], [1, 'door']],
};
const SHOPS: readonly Shop[] = ['ceramics', 'books', 'tailor', 'lamps', 'cafe', 'flowers'], DIM: readonly What[] = ['ceramics_dim', 'books_dim', 'tailor_dim'];
const LOFTS: ReadonlyArray<readonly [number, Loft]> = [[0.24, 'living'], [0.46, 'painter'], [0.64, 'office'], [0.77, 'works'], [1, 'store']];
/** A number of its own for each house. */
export const seedOf = (lot: Lot): number => Math.round(lot.at * 10) * 2 + (lot.side === 'right' ? 1 : 0) + lot.bays * 1009;
/** Which of its colours (`TINTS` in rooms.ts) a room has: along the street a shop never meets its own kind in the same ones. */
const DYES: Partial<Record<string, Partial<Record<What, number>>>> = {
  '2-6': { cafe: 1 }, '20-26': { cafe: 3 }, '34': { cafe: 2 }, '57-63': { cafe: 1 }, '72-76': { cafe: 2, flowers: 1 }, '36': { flowers: 1 }, '56': { office: 4 }, '56 flank': { office: 4 }, '10-14': { lamps: 1 }, '29': { lamps: 2 }, '55 flank': { lamps: 1 }, '75': { lamps: 2 },
  '23-25': { books: 1 }, '58-60': { books: 1 }, '15-17': { gallery: 1 }, '69-71': { gallery: 1 },
};
export const tintOf = (lot: Lot, storey: number, what: What, seed = seedOf(lot)): number => (storey ? Math.floor(pick(seed, storey * 5, 67) * 4) : DYES[lot.id]?.[what] ?? 0);
/** Has a lit shop an awning, let down over the pavement or rolled up? The houses and the list of ledges both ask here. Models bring their own front, without. */
export const awningOf = (lot: Lot, use: Use, seed = seedOf(lot)): 'open' | 'rolled' | null => {
  const q = pick(seed, use.first, 44);
  return !roomOf(use.what) || isDark(use.what) || q > (lot.side === 'left' ? 0.75 : 0.4) ? null : lot.side === 'left' && q < 0.45 ? 'open' : 'rolled';
};

function ground(lot: Lot, seed: number): Use[] {
  const given = GROUND[lot.id], out: Use[] = [];
  if (given) { let i = 0; for (const [n, what] of given) { out.push({ first: i, last: i + n - 1, what }); i += n; } return out; }
  const edges = bayEdges(lot);
  for (let i = 0, turn = Math.floor(roll(seed, 1, 5) * 3), k = 0; i < edges.length; turn++, k++) {
    // Shop, doorway, something dark, and again.
    if (turn % 3 === 1 || edges.length - i === 1) { out.push({ first: i, last: i, what: 'door' }); i++; continue; }
    let n = 1;
    while (i + n < edges.length - (edges.length > 3 ? 0 : 1) && edges[i + n]![1] - edges[i]![0] < 6.9) n++;
    const q = roll(seed, i, 99), what = turn % 3 === 0 ? (q < 0.72 ? SHOPS[Math.floor(roll(seed, i, 61) * SHOPS.length)]! : DIM[Math.floor(q * 97) % 3]!) : q < 0.4 ? 'dark' : q < 0.65 ? 'gate' : DIM[Math.floor(q * 97) % 3]!;
    out.push({ first: i, last: i + n - 1, what });
    i += n;
  }
  return out;
}
const BRIGHT: readonly Loft[] = ['living', 'painter', 'office', 'works', 'kitchen', 'music'];
let lofts: Map<string, Loft> | null = null;
/** Lit lofts of one kind lie as far from each other as they can: one after the other along the block takes the kind whose nearest is furthest. */
function loftOf(lot: Lot, storey: number, bay: number, seed: number, first: Loft): Loft {
  // A store is dark, and which windows are dark others count on.
  if (first === 'store' || seed !== seedOf(lot)) return first;
  if (!lofts) {
    lofts = new Map();
    for (const block of Object.values(BLOCKS)) {
      const taken: Array<readonly [number, number, number, Loft]> = [];
      for (const l of [...block.lots].sort((a, b) => a.at - b.at)) for (let f = 1; f < l.storeys.length; f++) {
        const edges = bayEdges(l), s = seedOf(l);
        for (const u of upstairs(l, f, s, true)) {
          if (u.what === 'dark' || u.what === 'store') continue;
          const at = l.at + (edges[u.first]![0] + edges[u.last]![1]) / 2, side = l.side === 'right' ? 1 : 0;
          const room = (k: Loft) => Math.min(90, ...taken.filter((t) => t[3] === k).map((t) => Math.hypot(at - t[0], (f - t[1]) * 6, (side - t[2]) * 14))) + 3 * roll(s, f * 11 + u.first, 120 + BRIGHT.indexOf(k));
          const what = BRIGHT.reduce((a, b) => (room(b) > room(a) ? b : a));
          taken.push([at, f, side, what]); lofts.set(`${l.id} ${f} ${u.first}`, what);
        }
      }
    }
  }
  return lofts.get(`${lot.id} ${storey} ${bay}`) ?? first;
}
/** The first floors of 36 stay dark: there is the address of the film (O5, 23:32), and its lantern is the one bright thing. */
function upstairs(lot: Lot, storey: number, seed: number, plain = false): Use[] {
  const edges = bayEdges(lot), out: Use[] = [];
  for (let i = 0; i < edges.length;) {
    let n = 1;
    while (i + n < edges.length && edges[i + n]![1] - edges[i]![0] < 5.4) n++;
    if (edges.length - i - n === 1 && edges[edges.length - 1]![1] - edges[i]![0] < 7.2) n++;
    const lit = !(lot.id === '36' && storey < 3) && roll(seed, storey * 31 + i, 7) < (storey < 3 ? 0.17 : 0.27), q = roll(seed, storey * 17 + i, 8);
    out.push({ first: i, last: i + n - 1, what: lit ? (plain ? (x: Loft) => x : (x: Loft) => loftOf(lot, storey, i, seed, x))(LOFTS.find(([to]) => q < to)![1]) : 'dark' });
    i += n;
  }
  return out;
}
/** Everything one storey of a front is used for. `seed`: of the front, a house at a corner has two. */
export const usesOf = (lot: Lot, storey: number, seed = seedOf(lot)): Use[] => (storey ? upstairs(lot, storey, seed) : ground(lot, seed));
export const useAt = (uses: readonly Use[], bay: number): Use => uses.find((u) => bay >= u.first && bay <= u.last)!;
/** How far a blind has come down, 0 none .. 1. One room has blinds of one kind, but hardly two at the same height. */
export function blindOf(seed: number, storey: number, bay: number, use: Use): number {
  if (!storey) return 0;
  const room = roll(seed, storey * 13 + use.first, 23);
  if (room > (use.what === 'dark' ? 0.68 : 0.55)) return 0;
  const q = roll(seed, storey * 29 + bay, 24);
  return q < 0.22 ? 0 : q < 0.5 ? 0.24 : q < 0.72 ? 0.46 : q < 0.9 ? 0.62 : 0.97;
}

/** Thick cloth: from outside it is dark before a lit room. Linen, slate, tobacco, sand, brown. */
const CLOTHS = [0x5b5142, 0x2c373b, 0x5e4430, 0x77705f, 0x3a2f2b] as const;
/** What people have done with one lit window upstairs: the paint of its blind or curtain if light does not come through (else 0), one drawn shut between lit ones, what stands on the sill. */
export function dressOf(seed: number, storey: number, bay: number, use: Use): { readonly cloth: number; readonly shut: boolean; readonly sill: 'plant' | 'lamp' | 'bottles' | null } {
  const room = storey * 13 + use.first, n = use.last - use.first + 1, q = roll(seed, storey * 37 + bay, 33);
  const cloth = CLOTHS[Math.floor(roll(seed, room, 34) * CLOTHS.length)]!, shut = n > 1 && use.what !== 'works' && roll(seed, room, 31) < 0.55 && bay === use.first + Math.floor(roll(seed, room, 32) * n);
  return { cloth: shut || roll(seed, room, 30) < 0.55 ? cloth : 0, shut, sill: q < 0.22 ? 'plant' : q < 0.34 ? 'lamp' : q < 0.44 ? 'bottles' : null };
}

/** Curtains drawn aside in an upper window without a blind: how wide they hang at its left and at its right, metres. One room has them or has none. */
export function curtainsOf(seed: number, storey: number, bay: number, use: Use): readonly [number, number] {
  if (!storey || !roomOf(use.what) || use.what === 'works' || roll(seed, storey * 17 + use.first, 26) > 0.6) return [0, 0];
  const wide = (k: number) => 0.14 + 0.3 * roll(seed, storey * 31 + bay, k) ** 1.5;
  return [wide(27), wide(28)];
}

/** Windows in which somebody can open for the courier: nobody behind them, and nothing bright for 3 m beside them (O5's rule of 23:13) or 1.2 m above and below. */
export function darkOnes(lots: ReadonlyArray<Lot>): Opening[] {
  const all = lots.flatMap((lot) => {
    const uses = lot.storeys.map((_, s) => usesOf(lot, s));
    return openings(lot).map((o) => {
      if (lot.id === '28-30') { const lit = o.storey ? LIT_28.includes(`${o.storey} ${o.bay}`) : true; return { o, dark: !lit, free: !lit }; }
      const what = useAt(uses[o.storey]!, o.bay).what;
      return { o, dark: isDark(what), free: what === 'dark' };
    });
  }), bright = all.filter((q) => !q.dark), gap = (a: number, wa: number, b: number, wb: number) => Math.max(0, Math.abs(a - b) - (wa + wb) / 2);
  return all.filter(({ o, free }) => free && bright.every(({ o: b }) => b.lot.side !== o.lot.side || Math.hypot(gap(o.at, o.width, b.at, b.width), 2.5 * gap(o.y, o.height, b.y, b.height)) > 2.8)).map(({ o }) => o);
}
/** 28-30 is a model with baked light (art/street/front28.py): storey and window where a lamp burnt in that bake. */
export const LIT_28: readonly string[] = ['1 0', '1 1', '1 2', '2 2', '2 3', '2 4', '2 5', '3 0', '3 1', '4 4', '4 5'];
