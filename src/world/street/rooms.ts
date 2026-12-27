/** Lays the finished rooms (art/street/interiors.py, lit once in Blender) behind the windows. Shapes in rooms.bin, what is where in rooms.json. Owner: O3. */
import { BufferAttribute, BufferGeometry } from 'three';
import facts from './rooms.json';
import type { Frame } from './sheet';
import type { RoomName } from './windows';

interface Shape { at: number; vertices: number; triangles: number; coarse: number; middle: number; size: number[]; box: number[][] }
interface Fact { shape: string; dark: boolean; tile: number[]; blind: number[]; nits: number; tint: number[] }
export const ROOMS = facts.rooms as unknown as Readonly<Record<RoomName, Fact>>;
const SHAPES = facts.shapes as unknown as Readonly<Record<string, Shape>>;
/** What 1 is in the picture of all rooms, cd/m2. It holds the root of the light (`root` of the emitter): in plain steps a dark wall would show them. */
export const PEAK: number = facts.peak;
/** How far a room reaches back, metres. Two shops are twice as long as the others. */
export const depthOf = (room: RoomName): number => SHAPES[ROOMS[room].shape]!.size[1]!;

/** A room behind windows u0..u1 of a front: floor y0, ceiling y1, its glass side at `near`, `deep` metres to the back wall. `flip`: the other way round. */
export interface Placed { readonly room: RoomName; readonly frame: Frame; readonly u0: number; readonly u1: number; readonly y0: number; readonly y1: number; readonly near: number; readonly deep: number; readonly flip: boolean; /** Only its big things. */ readonly simple: boolean; /** Which of its `TINTS`. */ readonly tint?: number }
/** A piece of lit blind before window u0..u1. */
export interface Blind { readonly room: RoomName; readonly frame: Frame; readonly u0: number; readonly u1: number; readonly y0: number; readonly y1: number; readonly at: number; readonly share: number;
  /** Four corners in the frame, [u, y, o, strength 0..1], for a lamp under glass in the pavement. */ readonly corners?: ReadonlyArray<readonly [number, number, number, number]> }
/** A soft pool of lamp light on a wall of the tailor's, in shares of that room's picture: from `at` over `way` it falls from 2.9 to 0.95 cd/m2 (measured in rooms-root.png; after a new bake of the tailor's look again). */
const POOL = { room: 'tailor', at: [0.8071, 0.4589], way: [0.0109, 0.0109] } as const;

/** The same room in other colours, so that nobody sees one cafe twice (S5, 04:52): for each paint of `DYED` (art/street/pack_rooms.py) what is left of its red, green and blue. The first of a room is as it was baked. */
type Dye = readonly (readonly [number, number, number])[];
const SAME: Dye = [];
export const TINTS: Partial<Record<RoomName, readonly Dye[]>> = {
  // Walls, end wall, floor, counter, chairs, bench: green tiles over a red floor with walnut; apricot over grey with a blue counter; slate blue over honey and black with an oxblood counter.
  cafe: [SAME, [[0.42, 0.66, 0.56], [0.5, 0.7, 0.58], [0.72, 0.33, 0.2], [1, 0.34, 0.2], [0.3, 0.28, 0.3], [0.35, 0.8, 0.6]], [[0.92, 0.62, 0.4], [0.86, 0.5, 0.3], [0.5, 0.58, 0.66], [0.3, 0.42, 1], [0.55, 0.36, 0.26], [0.35, 0.7, 1]], [[0.13, 0.27, 0.33], [0.5, 0.33, 0.17], [0.85, 0.58, 0.3], [1, 0.12, 0.13], [0.26, 0.24, 0.26], [1, 0.75, 0.4]]],
  flowers: [SAME, [[0.95, 0.72, 0.62], [1, 0.6, 0.46], [0.9, 0.6, 0.42]]],
  lamps: [SAME, [[0.42, 0.55, 0.62], [0.55, 0.64, 0.68], [0.7, 0.8, 0.9], [1, 0.5, 0.3]], [[0.78, 0.44, 0.32], [0.9, 0.7, 0.55], [0.9, 0.8, 0.7], [0.5, 0.7, 1]]],
  books: [SAME, [[0.5, 0.62, 0.5], [0.6, 0.8, 0.6], [0.95, 0.88, 0.76]]],
  gallery: [SAME, [[0.95, 0.62, 0.38]]],
  living: [SAME, [[0.28, 1, 1], [1, 0.72, 0.5], [1, 0.5, 0.4], [1, 1, 1]], [[0.5, 0.95, 1], [0.6, 0.82, 1], [0.6, 0.8, 1], [0.95, 0.95, 1]], [[1, 0.8, 0.45], [1, 0.95, 0.9], [0.9, 0.4, 0.35], [1, 0.92, 0.8]]],
  kitchen: [SAME, [[0.62, 1, 1], [1, 0.85, 0.65], [1, 0.45, 0.35], [1, 0.95, 0.85]], [[0.9, 0.85, 0.7], [0.55, 0.75, 0.9], [0.5, 0.6, 1], [0.9, 0.95, 1]]],
  // The lofts only take the first four. The fifth is the shop at Grand: sage walls and brown bricks under warm lamps (`REST`).
  office: [SAME, [[1, 0.9, 0.72], [0.7, 0.85, 1]], SAME, [[1, 0.9, 0.72], [0.7, 0.85, 1]], [[0.36, 0.38, 0.18], [0.56, 0.35, 0.16]]],
  music: [SAME, [[1, 0.42, 0.28], [0.7, 1, 0.8], [0.5, 0.8, 1]]],
  painter: [SAME, [[0.85, 0.6, 0.45], [0.95, 0.88, 0.78]]],
};

/** What is left of the light on everything that has none of those paints, lamps too: on the ground floor the cold tubes of a loft burn out white beside the warm shops. By room and number of its set. */
const REST: Partial<Record<RoomName, Readonly<Record<number, readonly [number, number, number]>>>> = { office: { 4: [0.7, 0.54, 0.3] } };

/** How many of its triangles are drawn, the largest come first. In a dark shop nobody sees a cup. */
const share = (r: Placed, coarse: boolean): number => { const s = SHAPES[ROOMS[r.room].shape]!; return coarse || r.simple ? s.coarse : ROOMS[r.room].dark ? s.middle : s.triangles; };
const turned = (f: Frame) => -f.uz * f.ox + f.ux * f.oz < 0;
/** All rooms and lit blinds as one mesh. `coarse`: only walls and lamps. In the index come walls and lamps of all rooms first, from `userData.walls` on the furniture, from `userData.big` on the small goods: further off these parts are not drawn. */
export function furnish(data: ArrayBuffer, rooms: readonly Placed[], blinds: readonly Blind[], coarse: boolean): BufferGeometry | null {
  const mine = rooms.filter((r) => ROOMS[r.room]), cloth = blinds.filter((b) => ROOMS[b.room]);
  let n = 4 * cloth.length, m = 6 * cloth.length;
  for (const r of mine) { const s = SHAPES[ROOMS[r.room].shape]!; n += s.vertices; m += 3 * share(r, coarse); }
  if (!m) return null;
  const position = new Float32Array(3 * n), uv = new Float32Array(2 * n), dye = new Uint8Array(4 * n).fill(255), index = new Uint32Array(m);
  const later: Array<() => void> = [], last: Array<() => void> = [];
  let v = 0, k = 0;
  for (const r of mine) {
    const fact = ROOMS[r.room], s = SHAPES[fact.shape]!, [W, D, H] = s.size as [number, number, number], [lo, hi] = s.box as [number[], number[]], f = r.frame, [tx, ty, sx, sy] = fact.tile as [number, number, number, number];
    const p = new Uint16Array(data, s.at, 3 * s.vertices), q = new Uint16Array(data, s.at + 6 * s.vertices, 2 * s.vertices), t = new Uint16Array(data, s.at + 10 * s.vertices, 3 * s.triangles);
    const paints = new Uint8Array(data, s.at + 10 * s.vertices + 6 * s.triangles, s.vertices), sets = TINTS[r.room], set = sets ? (r.tint ?? 0) % sets.length : 0, dyes = sets?.[set] ?? SAME, rest = REST[r.room]?.[set];
    const wide = (r.u1 - r.u0) / W, deep = r.deep / D, high = r.y1 - r.y0, knee = facts.knee, up = (high - knee) / (H - knee);
    for (let i = 0; i < s.vertices; i++) {
      const x = lo[0]! + (p[3 * i]! / 65535) * (hi[0]! - lo[0]!), y = lo[1]! + (p[3 * i + 1]! / 65535) * (hi[1]! - lo[1]!), z = lo[2]! + (p[3 * i + 2]! / 65535) * (hi[2]! - lo[2]!);
      const u = r.flip ? r.u1 - x * wide : r.u0 + x * wide, o = r.near + y * deep, at = 3 * (v + i);
      // Goods and people's things keep their height, only what is above a door is stretched to the storey.
      position[at] = f.x + u * f.ux + o * f.ox; position[at + 1] = r.y0 + (z < knee ? z : knee + (z - knee) * up); position[at + 2] = f.z + u * f.uz + o * f.oz;
      const own = paints[i] ? dyes[paints[i]! - 1] : rest;
      if (own) for (let c = 0; c < 3; c++) dye[4 * (v + i) + c] = Math.round(255 * own[c]!);
      uv[2 * (v + i)] = tx + (q[2 * i]! / 65535) * sx; uv[2 * (v + i) + 1] = ty + (q[2 * i + 1]! / 65535) * sy;
    }
    // Room axes: x along the front, y out, z up. That is a left-handed set in the frame, so faces turn unless frame or room are mirrored.
    const swap = turned(f) === r.flip, count = 3 * share(r, coarse), first = v, faces = (from: number, to: number) => { for (let i = from; i < to; i += 3) { index[k++] = first + t[i]!; index[k++] = first + t[i + (swap ? 2 : 1)]!; index[k++] = first + t[i + (swap ? 1 : 2)]!; } };
    faces(0, Math.min(count, 3 * s.coarse));
    if (count > 3 * s.coarse) later.push(() => faces(3 * s.coarse, Math.min(count, 3 * s.middle)));
    if (count > 3 * s.middle) last.push(() => faces(3 * s.middle, count));
    v += s.vertices;
  }
  for (const b of cloth) {
    const f = b.frame, [tx, ty, sx, sy] = ROOMS[b.room].tile as [number, number, number, number], [a0, b0, a1, b1] = ROOMS[b.room].blind as [number, number, number, number];
    const places = b.corners ?? [[b.u0, b.y0, b.at], [b.u1, b.y0, b.at], [b.u1, b.y1, b.at], [b.u0, b.y1, b.at]];
    for (const [i, [s, t]] of ([[0, 1 - b.share], [1, 1 - b.share], [1, 1], [0, 1]] as const).entries()) {
      const [u, y, o, q] = places[i]! as readonly [number, number, number, number?];
      position.set([f.x + u * f.ux + o * f.ox, y, f.z + u * f.uz + o * f.oz], 3 * v);
      if (q === undefined) uv.set([tx + (a0 + s * (a1 - a0)) * sx, ty + (b0 + t * (b1 - b0)) * sy], 2 * v);
      else { const p = ROOMS[POOL.room].tile as [number, number, number, number]; uv.set([p[0] + (POOL.at[0] + (1 - q) * POOL.way[0]) * p[2], p[1] + (POOL.at[1] + (1 - q) * POOL.way[1]) * p[3]], 2 * v); }
      v++;
    }
    const c = v - 4;
    index.set(turned(f) ? [c, c + 2, c + 1, c, c + 3, c + 2] : [c, c + 1, c + 2, c, c + 2, c + 3], k);
    k += 6;
  }
  const walls = k;
  for (const go of later) go();
  const big = k;
  for (const go of last) go();
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setAttribute('color', new BufferAttribute(dye, 4, true));
  g.setIndex(new BufferAttribute(index, 1));
  g.userData['big'] = big;
  g.userData['walls'] = walls;
  return g;
}
