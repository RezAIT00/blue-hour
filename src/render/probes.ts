// The baked light of the whole street, for everything that has no light map: a field that knows every window, doorway and landing (25 cm along, 30 cm up,
// slices that stand close together at the fronts), and round pictures of the street. Written by art/light/loop.py and looppack.py. The street is a ring of
// two blocks and two crossings, always in the same order, so one bake covers all of it.
import { RepeatWrapping, type Texture, Vector4 } from 'three';
import type { Burning } from './burning';
import { morning } from './sky';
import type { AssetLoader } from '../contracts';
import { lightPicture, unpacked } from '../materials/baked';
import { type N, t } from '../materials/tsl';

const { vec2, vec3, vec4, float, Fn, texture, uniform, renderGroup, floor, mix, smoothstep, select, If } = t;

export interface LoopInfo {
  /** Metres of the ring. */
  long: number;
  /** Points along it and upwards, metres between two of them upwards, height of the lowest. */
  along: number; up: number; step: number; low: number;
  /** Distance of the slices from the middle of the street, the same on both sides. */
  slices: number[];
  rounds: ReadonlyArray<readonly [number, number, number]>;
  /** Side of one, small versions, how many beside each other, how many rows of them with the lamps; as many with the sky follow below. */
  round: { size: number; levels: number; across: number; down: number };
  /** Both rows of houses seen straight on: right and left with the lamps, then both with the sky in half the height. `high`: metres. */
  fronts: { width: number; height: number; levels: number; high: number };
}
const luma = (c: N): N => c.dot(vec3(0.2126, 0.7152, 0.0722));
/** So far before a surface its light is looked up: the points next to a wall lie in it. */
const OFF = 0.19;
/** Along the street the points stand 25 cm apart: only so far out does a wall that looks up or down the street ask none that lies in it (blue bands on the corner houses at Grand Street). */
const OUT = [OFF, OFF, 0.34] as const;

/** What the field says about one point. */
export interface Found { onto(normal: N): N; sky: N }

export class Probes {
  /** World z where the ring begins, height of the road. */
  readonly place: N = uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);
  get long(): number { return this.info.long; }
  private constructor(private readonly info: LoopInfo, private readonly maps: Record<'sky' | 'lamps', Texture>, private readonly round: Texture, private readonly fronts: Texture, private readonly shade: N, private readonly skyWeight: N, private readonly burning: Burning, private readonly front: number, private readonly roofs: number) {}

  /** `shade`: weight of the light the sky throws on things. `skyWeight`: of the sky itself, as one sees it in a mirror. */
  static async load(assets: AssetLoader, folder: string, info: LoopInfo, shade: N, skyWeight: N, burning: Burning, front: number, roofs: number): Promise<Probes> {
    const high = info.up * info.slices.length * 4;
    const get = async (f: string) => unpacked(await assets.buffer(`${folder}/${f}.bin`, 'first'));
    const one = async (layer: 'sky' | 'lamps') => {
      const half = layer === 'sky' ? 2 : 1;
      // Above how much light there is, below where it comes from: one picture, because a shader may hold only sixteen.
      const field = lightPicture(await get(`field.${layer}`), info.along / half, high / half, 1);
      field.wrapS = RepeatWrapping;
      return field;
    };
    const { size, levels, across, down } = info.round;
    const [sky, lamps, circles, houses] = await Promise.all([one('sky'), one('lamps'), get('rounds'), get('fronts')]);
    const round = lightPicture(circles, size * across, size * down * 2, levels);
    const fronts = lightPicture(houses, info.fronts.width, info.fronts.height, info.fronts.levels);
    fronts.wrapS = RepeatWrapping;
    fronts.anisotropy = 4;
    return new Probes(info, { sky, lamps }, round, fronts, shade, skyWeight, burning, front, roofs);
  }

  /** Metres on the ring. */
  along(p: N): N { return this.place.x.sub(p.z); }
  /** Where a point lies in the pictures of the field: x, the rows of the two nearest slices, share of the second. */
  private spot(p: N, edge: number): N {
    const { slices, up, step, low, long } = this.info, away = p.x.abs().toVar(), S = slices.length;
    // Slices are not evenly spaced: every gap the point has passed counts one.
    const passed = away.div(2 * slices[0]!).min(0.5).toVar();
    for (let i = 0; i + 1 < S; i += 4) {
      const n = Math.min(4, S - 1 - i), from = [0, 1, 2, 3].map((k) => slices[Math.min(S - 1, i + k)]!), wide = [0, 1, 2, 3].map((k) => (k < n ? 1 / (slices[i + k + 1]! - slices[i + k]!) : 0));
      passed.addAssign(vec4(away).sub(vec4(...(from as [number, number, number, number]))).mul(vec4(...(wide as [number, number, number, number]))).clamp(0, 1).dot(vec4(1)));
    }
    const slice = select(p.x.lessThan(0), passed.negate(), passed).add(S - 0.5).clamp(0, 2 * S - 1.001).toVar(), first = floor(slice).toVar();
    const row = p.y.sub(this.place.y).sub(low).div(step).add(0.5).clamp(edge, up - edge).toVar(), high = up * S * 4;
    return vec4(this.place.x.sub(p.z).div(long), first.mul(up).add(row).div(high), first.add(1).mul(up).add(row).div(high), slice.sub(first)).toVar();
  }
  private between(map: Texture, at: N, below = 0): N { return mix(texture(map, at.xy.add(vec2(0, below))).level(0), texture(map, at.xz.add(vec2(0, below))).level(0), at.w).rgb; }

  /** Asks the field once, before a surface that looks along `normal`. `stands`: it is a thing in the street, not part of a house. Call it inside a `Fn`. `onto` may then be asked for as many directions as one likes. */
  find(position: N, normal: N, stands = false): Found {
    // The field ends at the fronts. A side wall at a crossing stands beyond that, and all of it got the light of one line at the corner, with the shop behind it shining
    // through. It gets what the open pavement at the corner has, and of the lamps less and less the further it goes into the side street.
    const beside = smoothstep(7.8, 8.6, position.x.abs()).mul(t['step'](142.5, this.along(position).sub(normal.z.mul(OUT[2])).mod(this.info.long / 2)));
    const p = position.add(normal.mul(vec3(OUT[0], OUT[1], beside.mul(0.5).add(OUT[2])))).toVar();
    p.x.assign(mix(p.x, p.x.sign().mul(6.8), beside));
    const fine = this.spot(p, 0.5), soft = this.spot(p, 1);
    const sky = this.between(this.maps.sky, soft).toVar(), skyWay = this.between(this.maps.sky, soft, 0.5).mul(2).sub(1).toVar();
    // The field ends just behind the fronts and at the roofs. What stands behind them up there, tanks and far towers, sees no lamp of this street.
    // At a crossing nothing stands before it: there the side walls of the corner houses look down on the lamps. A block and its crossing are half the ring.
    const within = smoothstep(141, 142.5, this.along(p).mod(this.info.long / 2)).oneMinus();
    const hidden = smoothstep(8.6, 9.6, p.x.abs()).mul(smoothstep(13, 18, p.y.sub(this.place.y))).mul(within).oneMinus().div(position.x.abs().sub(8.6).max(0).mul(0.28).mul(beside).pow(2).add(1));
    const lamps = this.between(this.maps.lamps, fine).mul(this.burning.light(this.along(p), p.x.greaterThan(0))).mul(hidden).toVar(), lampWay = this.between(this.maps.lamps, fine, 0.5).mul(2).sub(1).toVar();
    if (!stands) return { sky, onto: (n) => sky.mul(this.shade).mul(morning(p.y.sub(this.place.y), n)).mul(skyWay.dot(n).add(1).max(0.05)).add(lamps.mul(lampWay.dot(n).add(1).max(0.05))) };
    // Two numbers a point say nothing about a face that looks away from the light: a letter box was a black hole there. On a wet street it still gets
    // what road and pavement throw up and what comes back from the houses over there. Only for what stands in the street, no house does.
    const low = smoothstep(7.5, 6.8, p.x.abs()).mul(smoothstep(4.5, 2.5, p.y.sub(this.place.y))).toVar(), least = low.mul(0.33).add(0.05).toVar();
    return { sky, onto: (n) => {
      const up = n.y.max(0).oneMinus().mul(low).mul(0.2).toVar();
      return sky.mul(this.shade).mul(morning(p.y.sub(this.place.y), n)).mul(skyWay.dot(n).add(1).max(least).add(up)).add(lamps.mul(lampWay.dot(n).add(1).max(least).add(up)));
    } };
  }
  readonly irradiance = Fn(([position, normal]: [N, N]) => this.find(position, normal, true).onto(normal));
  /** What a thin cloud of drops at this place sends towards the eye. `view`: from the place to the eye. Call it inside a `Fn`. */
  scatter(position: N, view: N): N {
    const at = this.spot(position, 0.5).toVar(), soft = this.spot(position, 1).toVar(), from = vec3(view).normalize().negate().toVar();
    const one = (layer: 'sky' | 'lamps', where: N): N => this.between(this.maps[layer], where).mul(this.between(this.maps[layer], where, 0.5).mul(2).sub(1).dot(from).mul(1.7).add(1).max(0.12));
    return one('sky', soft).mul(this.shade).add(one('lamps', at).mul(this.burning.light(this.along(position), position.x.greaterThan(0)))).mul(0.1);
  }
  /** How open it is here: 1 in the street, near 0 in a doorway. Told by how much of the sky's light comes in, against what the middle of the street has at this height. */
  readonly open = Fn(([position, normal]: [N, N]) => {
    const p = position.add(normal.mul(OFF)).toVar(), here = luma(this.between(this.maps.sky, this.spot(p, 1)));
    const high = p.y.sub(this.place.y).max(0).toVar();
    return here.div(high.mul(high).mul(OPEN[1]).add(OPEN[0])).clamp(0, 1);
  });

  /** One round picture of one layer, seen from its own middle. */
  private seen(layer: 'sky' | 'lamps', index: N, d: N, level: N): N {
    const { size, across, down } = this.info.round, a = d.div(d.x.abs().add(d.y.abs()).add(d.z.abs())).toVar();
    const fold = vec2(a.z.abs().oneMinus().mul(select(a.x.lessThan(0), float(-1), float(1))), a.x.abs().oneMinus().mul(select(a.z.lessThan(0), float(-1), float(1))));
    const edge = level.ceil().exp2().mul(0.5 / size).toVar();
    const uv = select(a.y.lessThan(0), fold, a.xz).mul(0.5).add(0.5).clamp(edge, edge.oneMinus()).toVar();
    return texture(this.round, vec2(index.mod(across), floor(index.div(across)).add(layer === 'sky' ? down : 0)).add(uv).div(vec2(across, down * 2))).level(level).rgb;
  }
  /** 1 where a ray leaves the street over the roofs and sees the sky. */
  readonly free = (position: N, d: N): N => {
    const far = select(d.x.greaterThan(0), float(this.front), float(-this.front)).sub(position.x).div(select(d.x.greaterThan(0), d.x.max(0.02), d.x.min(-0.02))).max(0);
    return smoothstep(this.roofs - 4, this.roofs + 4, position.y.sub(this.place.y).add(d.y.mul(far)));
  };
  /** The houses where the ray really meets them, and in w how sure that is. `bent`: world metres one of our pixels covers there, beside the roughness. */
  private houses(position: N, d: N, rough: N, bent: (far: N) => N): N {
    const { info, place, front } = this, { width, height, levels, high } = info.fronts, metre = width / info.long;
    const side = d.x.greaterThan(0).toVar(), far = select(side, float(front), float(-front)).sub(position.x).div(select(side, d.x.max(1e-3), d.x.min(-1e-3))).max(0).toVar();
    const up = position.y.sub(place.y).add(d.y.mul(far)).toVar(), along = place.x.sub(position.z).sub(d.z.mul(far)).toVar();
    const level = bent(far).mul(0.7).add(rough.mul(rough).mul(far).mul(1.1)).mul(metre).max(1).log2().toVar(), all = vec4(0).toVar();
    If(far.lessThan(60).and(up.greaterThan(0)).and(up.lessThan(high)).and(level.lessThan(levels - 0.5)), () => {
      const lamp = high * metre, rim = level.exp2().mul(0.5).toVar(), x = along.div(info.long);
      const at = (row: N, tall: number, from: N): N => texture(this.fronts, vec2(x, row.clamp(rim, rim.negate().add(tall)).add(from).div(height))).level(level.min(levels - 1)).rgb.toVar();
      const lamps = at(up.mul(metre), lamp, select(side, float(0), float(lamp))), sky = at(up.mul(metre / 2), lamp / 2, select(side, float(lamp * 2), float(lamp * 2.5)));
      // Where there is no house it is empty: the sky over the roofs, the streets that cross.
      // A black plinth is no hole, though: inside a block there is a house up to the first floor at least. (It let a pale band with steps through.)
      const block = along.mod(info.long / 2).toVar(), house = smoothstep(143.4, 143, block).mul(smoothstep(8, 6, up));
      const sure = smoothstep(1e-6, 3e-6, luma(lamps.add(sky))).max(house).mul(smoothstep(levels - 0.5, levels - 1.5, level)).mul(smoothstep(60, 40, far)).mul(smoothstep(0, 0.15, up))
        // The picture is flat. What stands on the front itself, a soffit or a sill, would find its own window in it as a hard bright strip.
        .mul(smoothstep(0.7, 1.5, select(side, float(front).sub(position.x), position.x.add(front))));
      all.assign(vec4(sky.mul(this.skyWeight).add(lamps.mul(this.burning.light(along, side))), sure));
    });
    return all;
  }
  /** What a mirror sees: the houses straight on, and the round pictures for the rest (the ends of the street, the ground, rough things), at least as dull as `dull`. In a fragment shader. */
  private seenBy(dull: number): N {
    return Fn(([position, direction, rough]: [N, N, N]) => {
      // A bent mirror shows much in little room.
      const d = vec3(direction).toVar(), turn = d.dFdx().abs().add(d.dFdy().abs()).toVar(), move = position.dFdx().abs().add(position.dFdy().abs()).toVar();
      const seen = this.houses(position, d, rough, (far) => { const w = turn.mul(far).add(move); return w.x.max(w.y).max(w.z); }).toVar();
      // Mostly the houses are all there is to see: then the round pictures are not asked.
      If(seen.w.lessThan(0.999), () => {
        const rest = this.rounded(position, d, dull ? rough.max(dull) : rough);
        seen.assign(vec4(mix(dull && this.sky ? mix(rest, this.sky(d), this.free(position, d)) : rest, seen.rgb, seen.w), 1));
      });
      return seen.rgb;
    });
  }
  /** The sky itself by its formula, given by Field. */
  sky: ((d: N) => N) | null = null;
  readonly radiance = this.seenBy(0);
  /** For wet ground without a true mirror: a round picture stands eight metres beside where one is, and a sharp window out of it lay where no window can be (O1). */
  readonly wetGround = this.seenBy(0.55);
  /** The same without looking at the pixels beside it, for a vertex or compute shader. */
  readonly radianceAt = Fn(([position, direction, rough]: [N, N, N]) => {
    const d = vec3(direction).toVar(), seen = this.houses(position, d, rough, () => float(0)).toVar();
    return mix(this.rounded(position, d, rough), seen.rgb, seen.w);
  });
  /** Only the round pictures. The road takes these: it has a true mirror, and no place left for one more picture. */
  readonly rounded = Fn(([position, direction, rough]: [N, N, N]) => {
    const { info, place, front } = this, count = info.rounds.length, spacing = info.long / count;
    const p = vec3(position.x, position.y.sub(place.y), place.x.sub(position.z)).toVar(), d = vec3(direction.x, direction.y, direction.z.negate()).toVar(); // z ahead
    // Where the ray meets a front, the ground or the end of the street.
    const near = (v: N) => select(v.greaterThan(0), v.max(1e-4), v.min(-1e-4));
    const tx = select(d.x.greaterThan(0), float(front), float(-front)).sub(p.x).div(near(d.x)).max(0);
    const ty = select(d.y.lessThan(0), p.y.max(0).div(near(d.y).negate()), float(1e4));
    const far = tx.min(ty).min(70).toVar(), hit = p.add(d.mul(far)).toVar();
    const open = smoothstep(this.roofs - 2, this.roofs + 4, hit.y).max(smoothstep(50, 70, far)).toVar();
    const i = p.z.div(spacing).sub(0.5).toVar(), first = floor(i).toVar();
    const level = rough.clamp(0, 1).pow(0.8).mul(info.round.levels - 1).toVar();
    const one = (k: N): N => {
      const middle = vec3(0, info.rounds[0]![2], k.add(0.5).mul(spacing)), to = mix(hit.sub(middle).normalize(), d, open).normalize().toVar();
      const index = k.sub(floor(k.div(count)).mul(count)).toVar(), way = vec3(to.x, to.y, to.z.negate()).toVar();
      return this.seen('sky', index, way, level).mul(this.skyWeight).add(this.seen('lamps', index, way, level).mul(this.burning.light(k.add(0.5).mul(spacing), hit.x.greaterThan(0))));
    };
    return mix(one(first), one(first.add(1)), smoothstep(0, 1, i.sub(first)));
  });
}
/** Luminance of the sky layer in front of a flat house: at the road, and what is added with the square of the height. Read off the bake of 26 December. */
const OPEN = [1.5e-4, 0.0065e-4] as const;
