// Road and pavement in the rain. Water darkens stone, fills its pores first, then its hollows, and only then lies flat as a mirror.
import { MeshStandardNodeMaterial, type NodeMaterial, Vector2, Vector3, Vector4 } from 'three/webgpu';
import type { MaterialId, MaterialRequest } from '../contracts';
import { links } from './links';
import { type Knobs, linearOf, mapSlope, mirrorShare, noise, place, remap, sample, world } from './shared';
import { type N, t } from './tsl';

const { vec2, vec3, vec4, float, mix, texture, Fn, If, uv, positionWorld, normalWorldGeometry, cameraPosition, cameraViewMatrix, TBNViewMatrix, cameraWorldMatrix } = t;
const fract = t['fract'], floor = t['floor'], sin = t['sin'];

interface Kind { color: [number, number, number]; /** Leaning of the relief. */ relief: number; tile: number; /** Roughness, dry and wet. */ dry: number; wet: number; /** How much of it lies under water after the rain, 0..1. */ water: number; slab: number }
const kinds: Partial<Record<MaterialId, Kind>> = {
  asphalt: { color: [0.092, 0.092, 0.094], relief: 1, tile: 0.55, dry: 0.86, wet: 0.32, water: 0.46, slab: 0 },
  block: { color: [0.15, 0.145, 0.14], relief: 0.8, tile: 0.8, dry: 0.8, wet: 0.25, water: 0.38, slab: 0 },
  pavement: { color: [0.27, 0.262, 0.25], relief: 0.45, tile: 0.7, dry: 0.85, wet: 0.34, water: 0.34, slab: 1.5 },
  kerb: { color: [0.3, 0.295, 0.285], relief: 0.5, tile: 0.6, dry: 0.8, wet: 0.36, water: 0.12, slab: 0 },
  vaultGlass: { color: [0.05, 0.055, 0.06], relief: 0.3, tile: 0.5, dry: 0.5, wet: 0.24, water: 0.3, slab: 0 },
};

/** Small waves on standing water: a breath of wind, and rings where drops fall. Slope along world x and z. */
function ripples(p: N): N {
  const time = world.time;
  const a = texture(noise.ripples(), p.xz.div(0.9).add(vec2(time.mul(0.021), time.mul(0.037)))).xy.sub(0.5);
  const b = texture(noise.ripples(), p.xz.div(0.37).add(vec2(time.mul(-0.043), time.mul(0.029)))).xy.sub(0.5);
  const wind = a.add(b.mul(0.7)).mul(0.012);
  // Rings: one drop in each cell, starting again at its own moment.
  const rings = Fn(() => {
    const sum = vec2(0).toVar();
    If(world.rain.greaterThan(0.01), () => {
      for (const [size, seed] of [[0.23, 1.7], [0.31, 9.2]] as const) {
        const c = p.xz.div(size).add(seed).toVar(), id = floor(c).toVar();
        const h = fract(sin(vec3(id.dot(vec2(127.1, 311.7)), id.dot(vec2(269.5, 183.3)), id.dot(vec2(419.2, 371.9)))).mul(43758.5453)).toVar();
        const beat = time.mul(1.4).add(h.z.mul(7)).toVar(), age = fract(beat).toVar(), drop = t['step'](fract(sin(floor(beat).add(h.x.mul(91))).mul(4375.5)), world.rain);
        const d = fract(c).sub(0.3).sub(h.xy.mul(0.4)).toVar(), r = d.length().toVar();
        const wave = sin(r.sub(age.mul(0.5)).mul(62)).mul(remap(r.sub(age.mul(0.5)).abs(), 0.09, 0)).mul(age.oneMinus().pow(1.4));
        sum.addAssign(d.div(r.max(1e-3)).mul(wave).mul(drop).mul(0.2));
      }
    });
    return sum;
  })();
  return wind.add(rings);
}

/** Metres from one course of setts to the next. */
const COURSE = 0.128;
/** How much of the broken stone in asphalt one sees through shallow water. */
export const AGGREGATE: N = t['uniform'](0.8);
/** Water where there is no mirrored picture (Low): how much gusts lean it, how much of the blue is left, how much of its colour goes, how patchy it is. */
export const POOL: N = t['uniform'](new Vector4(0.35, 0.6, 0.35, 1.6));
/** Asphalt is no pane. x: how much the coarse patches count, y: how much lower water stands on it than the hollows say, z: how much its grain glints, w: how much of the shower's smoothness it keeps. */
export const WORN: N = t['uniform'](new Vector4(1, 0.07, 1, 0.45));
/** What wet asphalt sends back of the light round about. x: so much less where it is coarse, y: how much at all. */
export const COARSE: N = t['uniform'](new Vector3(0.6, 0.65, 0));
/** How much of the light of her jets the rough stone under her sends to the eye, whichever way one looks. */
export const FIRE: N = t['uniform'](0.035);
/** The middle of both crossings and the length of the ring, metres along it (baked.ts): their wheel tracks run across the street too. */
export const MIDDLES: N = t['uniform'](new Vector3(-1e4, -1e4, 1e5));
/** What breaks the edge of the water on a pavement. x: single grains, y: the hand-wide unevenness of split stone. */
export const PORES: N = t['uniform'](new Vector2(0.45, 2));
/** So much more than the normal map says a stone leans: 0.7 degrees to the side there. With 1.8 and the shoulders in it the whole road shone in one even blue. */
const CROOKED = 1;

export function ground(request: MaterialRequest, knobs: Knobs): NodeMaterial {
  const kind = kinds[request.id]!, material = new MeshStandardNodeMaterial();
  material.userData['ground'] = material.userData['ownMirror'] = true;
  // On the face of a kerb the picture of the stone stands upright.
  const upright = request.id === 'kerb' ? normalWorldGeometry.y.abs().lessThan(0.6) : null, spot = place(false);
  const p: N = upright ? { xz: t['select'](upright, vec2(spot.z, spot.y), spot.xz).toVar() } : spot;
  // A course of stones is a hand high. So many pixels high does it look here; under eight, every joint between two courses drew a level line, a comb over the whole
  // road. There a pixel takes its mean over a whole course: the lines go, what lies side by side (single stones, the gaps between two) stays. Only where a stone looks
  // ten times flatter than it is (a long lens, a lens close to the ground); from higher up the courses are what one wants to see.
  const px = p.xz.dFdx(), py = p.xz.dFdy(), long = px.length().max(py.length()).toVar(), course = float(COURSE).div(long.max(1e-4)).toVar(), lying = remap(long.div(px.length().min(py.length()).max(1e-6)), 8, 13).toVar();
  const s = sample(request.maps, knobs, request.maps?.height ? (at) => {
    const a = at.dFdx().toVar(), b = at.dFdy().toVar(), more = mix(float(1), course.mul(JOINTS.z).max(1), remap(course, JOINTS.w, JOINTS.w.mul(0.55)).mul(lying)).toVar(), steep = b.dot(b).greaterThan(a.dot(a));
    return [t['select'](steep, a, a.mul(more)), t['select'](steep, b.mul(more), b)];
  } : undefined);
  const tone = knobs.has('color') ? vec3(...linearOf(knobs.fixed('color', 0)).map((c) => c * 0.62) as [number, number, number]) : vec3(...kind.color);

  // On a ramp of 1 in 12 no water stands, and its concrete is broomed for the shoe: with the film on it the ramps at the corners were crumpled mirrors in every shower.
  const steep: N = request.id === 'pavement' || request.id === 'kerb' ? remap(normalWorldGeometry.y, 0.999, 0.9965).toVar() : null;

  // Asphalt wears in patches of half a metre to three: here the binder has gone and the broken stone stands up, rough and first to dry, there wheels have polished it. All
  // of one kind, a crossing was a single mirror, and the strongest lamp lay in it as a broad even patch (S5, 06:45). x: coarse, y: polished, z: how one stone glints against the next.
  // Asphalt that mends a road of setts is old and grey: as black as a crossing it lay between the wet stones like a hole.
  const mended = request.id === 'asphalt' && knobs.has('low');
  const worn: N = request.id !== 'asphalt' ? null : Fn(() => {
    const at = (angle: number, size: number): N => { const c = Math.cos(angle) / size, q = Math.sin(angle) / size; return vec2(p.xz.dot(vec2(c, -q)), p.xz.dot(vec2(q, c))); };
    const big = texture(noise.clouds(), at(0.27, 5.3).add(0.17)).toVar(), small = texture(noise.clouds(), at(-0.71, 3.1).add(0.53)).toVar(), clump = texture(noise.asphalt(), at(0.44, 1.7)).toVar();
    // Along Greene Street and along the cross street, as the paint is worn (O3, `markings`).
    const ring = links.ambient?.field.probes?.along(positionWorld), hump = (q: N, middle: number, wide: number): N => q.sub(middle).div(wide).pow(2).negate().exp();
    const from = (middle: N): N => fract(ring.sub(middle).div(MIDDLES.z).add(0.5)).sub(0.5).mul(MIDDLES.z).abs();
    const x = spot.x.abs().toVar(), z = ring ? from(MIDDLES.x).min(from(MIDDLES.y)).toVar() : float(1e3);
    const wheels = hump(x, 0.8, 0.34).max(hump(x, 2.3, 0.36)).max(hump(z, 0.9, 0.38)).max(hump(z, 2.6, 0.42)).toVar();
    // Towards the setts it has crumbled: no line there where grain ends and glass begins.
    const edge = remap(z, 5.9, 7.7).mul(remap(z, 9.5, 8.4)).toVar();
    const rough = big.r.mul(0.62).add(small.g.mul(0.38)).add(clump.b.sub(0.5).mul(0.10)).sub(wheels.mul(0.10)).add(edge.mul(0.16)).toVar();
    // Close by each single stone, far off a handful of them: finer than a dot nothing glints any more.
    const stones = mix(texture(noise.asphalt(), p.xz.div(kind.tile)).a, clump.a, remap(positionWorld.sub(cameraPosition).length(), 3, 10));
    return vec3(remap(rough, 0.50, 0.60).mul(WORN.x), wheels.mul(small.r.mul(1.3).clamp(0, 1)), stones.sub(0.25).div(0.33).clamp(0, 2));
  })().toVar();

  // All of it is worked out once and read by colour, roughness, normal and mirror.
  const made = Fn(() => {
    const away = positionWorld.sub(cameraPosition).length().toVar(), up = normalWorldGeometry.y.clamp(0, 1).toVar();
    const fine = texture(noise.asphalt(), p.xz.div(kind.tile)).toVar();
    // Turned out of the direction of the street, and each by another angle: laid straight, the puddles lay on the road like the rungs of a ladder.
    const turned = (angle: number, size: number): N => { const c = Math.cos(angle) / size, q = Math.sin(angle) / size; return vec2(p.xz.dot(vec2(c, -q)), p.xz.dot(vec2(q, c))); };
    const wide = texture(noise.clouds(), turned(0.61, 7.3)).toVar(), mid = texture(noise.clouds(), turned(-0.37, 2.1).add(0.31)).toVar(), broad = texture(noise.clouds(), turned(1.02, 23).add(0.7)).r;
    // 0 a rise .. 1 a hollow where water stands.
    const hollow = (s.height ? s.height.oneMinus().add(wide.r.add(broad).sub(1).mul(0.3)) : wide.r.mul(0.62).add(mid.g.mul(0.16)).add(broad.mul(0.30))).toVar();
    // Where the road has sunk (O3's corner attribute `low`: 0 as everywhere .. 1 the bottom): joints full at 0.35, stones covered from 0.6.
    if (knobs.has('low')) hollow.addAssign(t['attribute']('low', 'float'));
    // Roads are humped: it runs to the gutters and stands there.
    hollow.addAssign(world.road.sub(positionWorld.y).clamp(0, 0.1).mul(3.6).sub(0.14).mul(t['step'](positionWorld.y, world.road.add(0.02))));
    if (worn) hollow.addAssign(worn.y.mul(0.06).sub(worn.x.mul(0.26)).sub(WORN.y));
    const level = hollow.sub(float(1.04).sub(knobs.get('water', kind.water).mul(world.wetness.add(world.rain.mul(SHOWER.x))))).mul(4.2).toVar(); // under -1 only damp, over 1 a puddle
    const soft = remap(away, 2, 24).mul(0.45).add(s.height ? 0.32 : 0.10).toVar(); // on setts wider: every stone has one height, and the edge ran in steps round them like cut with scissors
    // Water stands in the pores first: a stone comes through as long as it is higher than the water.
    const grains: N = request.id === 'pavement' ? fine.b.sub(0.5).mul(PORES.x).add(mid.g.sub(0.5).mul(PORES.y)) : fine.b.sub(0.5).mul(s.height ? 1.3 : 1.7);
    const film = remap(level.sub(grains), soft.negate(), soft).mul(remap(up, 0.9, 0.985)).toVar();
    if (steep) film.mulAssign(steep.oneMinus());
    if (upright) {
      // Water stands in the gutter and creeps up the stone, here a finger wide, there a hand: no straight line where the two meet.
      const over = positionWorld.y.sub(world.road.sub(knobs.get('gutter', 0.09))), edge = wide.g.mul(0.05).add(mid.r.mul(0.035)).add(fine.b.mul(0.02)).sub(0.018);
      film.assign(film.max(remap(over.sub(edge), 0.012, -0.012).mul(t['select'](upright, float(0.9), float(0))).mul(world.wetness)));
    }
    // Her jets blow the water aside: for a moment the stones lie bare and only wet.
    if (links.opening) film.mulAssign(links.opening(positionWorld).mul(0.92).oneMinus());
    // How high it stands over the tops of the stones, not over their joints.
    return vec4(film, s.height ? level.sub(s.height.oneMinus().sub(0.25).mul(4.2)) : level, hollow, fine.b);
  })().toVar();
  const film = made.x, deep = made.y;
  const damp = world.wetness.mul(knobs.get('wet', 1));

  material.colorNode = Fn(() => {
    const fine = texture(noise.asphalt(), p.xz.div(kind.tile)).toVar(), stain = texture(noise.clouds(), p.xz.div(3.3)).toVar(), far = texture(noise.clouds(), p.xz.div(13.7).add(0.4)).r;
    const c = vec3(s.color ?? tone).toVar();
    c.mulAssign(fine.a.mul(0.55).add(0.72).mul(fine.b.mul(0.5).add(0.7)));
    c.mulAssign(stain.g.mul(0.35).add(far.mul(0.4)).add(0.62));
    if (kind.slab && !s.color) {
      const at = p.xz.div(kind.slab), id = floor(at), edge = fract(at).sub(0.5).abs();
      c.mulAssign(fract(sin(id.dot(vec2(12.99, 78.2))).mul(43758.5)).mul(0.22).add(0.87));
      c.mulAssign(remap(edge.x.max(edge.y), 0.494, 0.497).mul(0.7).oneMinus());
    }
    // Coarse asphalt has lost its black binder, and it is the first to be only damp.
    if (worn) c.mulAssign(worn.x.mul(0.5).add(mended ? 2.6 : 1).mul(worn.y.mul(-0.12).add(1)));
    // Wet stone is dark and strong in colour: light finds its way out of it less often (Jensen 1999).
    const dark = c.mul(c.add(0.26)).mul(1.15);
    const soaked = mix(c, dark, worn ? damp.mul(worn.x.mul(world.rain.oneMinus()).mul(-0.3).add(0.94)) : damp.mul(0.94));
    return soaked.mul(mix(float(1), 0.72, film)).mul(WET.x).mul(world.rain.mul(SHOWER.z).oneMinus());
  })();
  const rough = mix(mix(float(kind.dry), knobs.get('roughness', kind.wet), damp), float(0.05), film).toVar();
  material.roughnessNode = s.orm ? rough.mul(s.orm.g.mul(0.5).add(0.6)) : rough;
  material.metalnessNode = float(0);
  if (s.orm) material.aoNode = s.orm.r;

  const slope = Fn(() => {
    const fine = texture(noise.asphalt(), p.xz.div(kind.tile)), wide = texture(noise.asphalt(), p.xz.yx.div(3.7).add(0.41)); // no picture of its own: with sixteen the shader is full
    return fine.xy.sub(0.5).mul(2 * kind.relief).mul(knobs.get('relief', 1)).add(wide.xy.sub(0.5).mul(worn ? worn.x.mul(0.5).add(0.3) : 0.25)).mul(film.oneMinus());
  })().toVar();
  const inWorld = (at: N): N => cameraWorldMatrix.mul(vec4(TBNViewMatrix[0].mul(at.x).add(TBNViewMatrix[1].mul(at.y)), 0)).xyz;
  /** How crooked each single stone was laid: the same map, so small that a stone is three dots long and its round shoulders cancel out, and what it says there made stronger (O1, 23:56). */
  const crooked = Fn(() => {
    const map = request.maps?.normal as N, wide = (map.image?.width as number | undefined) ?? 1024, a = s.uv.dFdx(), b = s.uv.dFdy();
    return mapSlope(map, s.uv, a.dot(a).min(b.dot(b)).sqrt().mul(wide / 2).max(wide / 32).log2()).mul(CROOKED);
  });
  // So flat the near and the far shoulder of a course are level lines too: from there on the relief gives way to what the map of colours says, where the joints are
  // dark and every stone has its own grey.
  const clearly = remap(course, JOINTS.x, JOINTS.y).max(STONES.z.oneMinus()).toVar();
  const mapped = s.slope ? TBNViewMatrix[0].mul(s.slope.x).add(TBNViewMatrix[1].mul(s.slope.y)).mul(clearly) : null;
  material.normalNode = Fn(() => {
    const n = t['normalView'].toVar(), flat = vec4(slope.x.negate(), 0, slope.y.negate(), 0);
    const lean = cameraViewMatrix.mul(upright ? t['select'](upright, vec4(0, slope.y.negate(), slope.x.negate(), 0), flat) : flat).xyz.toVar();
    if (mapped) lean.addAssign(mapped.mul(film.oneMinus()));
    return n.add(lean).normalize();
  })();

  /** x: how dark or light a stone is against the others, joints with them. y: brown ones have open pores and are never quite smooth. */
  const each1 = Fn(() => {
    const c = vec3(s.color ?? vec3(1)).toVar(), grey = c.dot(vec3(0.2126, 0.7152, 0.0722)).toVar();
    return vec2(grey.div(0.165).clamp(0.12, 1.9).pow(STONES.x), c.r.div(c.b.max(1e-3)).sub(1).mul(1.4).add(1).clamp(0.8, 1.35));
  });
  /** The mirror of the ground. Its own, because water and stone in one pixel mirror two different things. */
  material.emissiveNode = Fn(() => {
    const { ambient, mirror } = links, { field, contacts } = ambient;
    // A road is laid of flat pieces, each with a lean of its own of a degree or two. In water at a flat angle every joint between them was a line, a fan of them at each
    // corner of the crossing. Water stands level, and so does the film on what is nearly level.
    const even = remap(normalWorldGeometry.y, 0.998, 0.9992), plain = mix(normalWorldGeometry, vec3(0, 1, 0), even).normalize().toVar();
    const view = cameraPosition.sub(positionWorld).normalize().toVar(), facing = plain.dot(view).clamp(0.02, 1).toVar();
    const wave = (links.ripple ? ripples(spot).add(links.ripple(positionWorld)) : ripples(spot)).toVar();
    const water = plain.sub(vec3(wave.x, 0, wave.y)).toVar(), each = mapped ? inWorld(crooked()).toVar() : null;
    // Between two stones a hand apart no water is level: it climbs up at both and lies as crooked as they do. Only where it covers the stones it is one mirror.
    if (mapped) water.addAssign(each.mul(0.8).add(cameraWorldMatrix.mul(vec4(mapped, 0)).xyz.mul(0.07)).mul(remap(deep, 0.6, -0.3)));
    water.assign(water.normalize());
    // Close by one sees every stone throw its own small picture, further off they melt into one long smear.
    const melt = remap(positionWorld.sub(cameraPosition).length(), 2.5, 22).toVar();
    const lean = vec3(slope.x, 0, slope.y).mul(mix(float(0.5), worn ? worn.x.mul(0.14).add(0.18) : float(0.12), melt)).toVar();
    if (mapped) lean.subAssign(cameraWorldMatrix.mul(vec4(mapped, 0)).xyz.add(each));
    // No road is flat: swells of a hand to an arm's length break the long smears into short dashes.
    const calm = world.rain.mul(SHOWER.y).mul(worn ? WORN.w : 1).oneMinus().toVar();
    const swell = texture(noise.ripples(), p.xz.div(1.31)).xy.sub(0.5).add(texture(noise.ripples(), p.xz.yx.div(0.43).add(0.37)).xy.sub(0.5).mul(0.7)).mul(0.19 * kind.relief).mul(calm).toVar();
    lean.addAssign(vec3(swell.x, 0, swell.y));
    const stone = plain.sub(lean).normalize().toVar();
    const dullness = mix(float(0.62), knobs.get('roughness', kind.wet), damp).mul(mix(float(0.66), float(1.05), melt)).mul(calm).toVar();
    if (worn) dullness.mulAssign(worn.x.mul(0.45).add(1).mul(worn.y.mul(-0.25).add(1)));
    if (steep) dullness.assign(dullness.max(steep.mul(0.45)));
    const own = s.color ? each1().toVar() : null;
    if (own) dullness.mulAssign(own.y.mul(clearly.oneMinus().mul(0.12).add(1)));
    const bounce = (n: N): N => { const r = view.negate().reflect(n).toVar(); return vec3(r.x, r.y.abs().max(0.01), r.z).normalize(); };
    const rw = bounce(water).toVar(), rs = bounce(stone).toVar();
    const pictured = !(mirror.on && request.params?.['mirror'] !== 0) ? null : mirror.look(positionWorld, water, stone, dullness);
    const clear = vec3(0).toVar(), dull = vec3(0).toVar();
    if (pictured) {
      // What the light round here knows is asked only where the mirrored picture ends.
      clear.assign(pictured.wet); dull.assign(pictured.dull);
      If(pictured.sure.lessThan(0.999), () => { clear.assign(mix(field.toward(positionWorld, rw, float(0.05), true), clear, pictured.sure)); });
      If(pictured.sureDull.lessThan(0.999), () => { dull.assign(mix(field.toward(positionWorld, rs, dullness, true), dull, pictured.sureDull)); });
    } else {
      // Nothing hangs in this sky, no crane and no cornice: it lay on the road as one sheet of blue paint with a ruler's edge (O5). Gusts an arm long break it up
      // (finer grain is lost in the blur of a small picture), and it is darker.
      const gust = texture(noise.clouds(), vec2(p.xz.dot(vec2(0.41, -0.17)), p.xz.dot(vec2(0.17, 0.41)))).rg.sub(0.5).toVar();
      clear.assign(field.toward(positionWorld, bounce(water.sub(vec3(gust.x, 0, gust.y).mul(POOL.x)).normalize()), float(0.05), false));
      const blue = clear.b.sub(clear.r).div(clear.b.max(1e-5)).clamp(0, 1).toVar();
      clear.assign(mix(clear, mix(clear, vec3(clear.dot(vec3(0.2126, 0.7152, 0.0722))), POOL.z).mul(POOL.y).mul(gust.y.mul(POOL.w).add(1).clamp(0.4, 1.8)), blue.mul(2).min(1)));
      dull.assign(field.toward(positionWorld, rs, dullness, false));
    }
    clear.addAssign(field.lamps.mirrored(positionWorld, rw, float(0.12)));
    if (!pictured) clear.addAssign(field.lamps.flames(positionWorld, rw, float(0.12)));
    dull.addAssign(field.lamps.mirrored(positionWorld, rs, dullness));
    // Rough stone mirrors a wide piece of the hour, haze and walls with it, not the one blue spot over the end of the street: grey, and the water between is blue.
    const cold = dull.b.sub(dull.r).div(dull.b.max(1e-5)).clamp(0, 1).toVar(), grey = dull.dot(vec3(0.2126, 0.7152, 0.0722)).toVar();
    dull.assign(mix(dull, vec3(1.07, 1, 0.92).mul(grey), cold.mul(2).min(1).mul(STONES.y)));
    if (own) {
      dull.mulAssign(mix(float(1), own.x, remap(course, 1.5, 5).mul(0.5).add(0.5)));
      // A joint sees no sky: seen flat, the stones before and behind it stand in the way. Only where water covers them it lies open.
      const covered = remap(deep, -0.7, 0.25).toVar();
      clear.assign(mix(mix(clear, vec3(1.07, 1, 0.92).mul(clear.dot(vec3(0.2126, 0.7152, 0.0722))), 0.7).mul(facing.mul(2.2).clamp(0.3, 0.85)), clear, covered));
      // One looks into shallow water, and from above into any: the stones and their joints stand in it, under what it mirrors.
      const through = remap(deep, 1, 0.1).max(remap(facing, 0.2, 0.55).mul(0.8)).mul(SEEN), below = own.x.mul(s.orm ? s.orm.r.pow(2).mul(0.8).add(0.3) : float(1)).clamp(0.2, 1.4);
      clear.mulAssign(mix(float(1), below, through));
      // The road is uneven. What leans towards us shows more of itself, what leans away hides, the more the flatter one looks: patches of a few stones, not level lines.
      dull.mulAssign(swell.y.negate().div(facing.add(0.06)).mul(UNEVEN).add(1).clamp(0.3, 1.8));
    }
    // Asphalt too: the broken stone in it stands through a thin sheet of water. Without that a crossing was one pane of black glass from kerb to kerb.
    else if (request.id === 'asphalt') clear.mulAssign(mix(float(1), remap(made.w, 0.15, 0.75).mul(0.75).add(0.4), remap(deep, 1.5, 0.1).mul(AGGREGATE)));
    // Lamps and windows burn longer in wet stone than the sky does: gold on blue. Without a mirror (Low) no car stands before the sky: less of it.
    dull.mulAssign(dull.r.sub(dull.b).div(dull.r.max(dull.b).max(1e-5)).clamp(0, 1).mul(pictured ? WET.z : WET.z.mul(0.4)).add(pictured ? WET.y : WET.y.mul(0.65)));
    const posts = field.posts.streaks(positionWorld, view, stone, water, dullness).mul(field.burning.weight).toVar();
    dull.addAssign(field.posts.tint.mul(posts.x));
    clear.addAssign(field.posts.tint.mul(posts.y));
    // Between the stones it is dark, and under things that stand on it too.
    const pores = s.orm ? s.orm.r.pow(2.6).mul(remap(made.w, 0.05, 0.6).mul(0.35).add(0.75)) : remap(made.w, 0.05, 0.6).mul(0.7).add(0.3);
    const open = contacts.open(positionWorld).toVar();
    dull.mulAssign(contacts.past(positionWorld, bounce(plain), dullness.mul(0.9)));
    // In the mirrored picture she stands in the water herself. Low has none: there at least the dark of her.
    if (!pictured) clear.mulAssign(contacts.past(positionWorld, rw, float(0.05)));
    // Nor does Low see a truck in the road: what stands there hides the sky from the stones under it as well, not only the light from above.
    const hidden = pictured ? open : open.mul(open).toVar(), veiled = pictured ? open.mul(0.5).add(0.5) : open;
    // Every bit of broken stone throws a glint of its own, or none: a lamp in wet asphalt is a column of sparks, not a strip of light.
    // And where it is coarse the light goes everywhere: black beside the column, not milk.
    if (worn) dull.mulAssign(mix(float(1), worn.z.mul(worn.z).mul(1.15).add(0.3), worn.x.mul(0.35).add(0.65).mul(WORN.z).min(1)).mul(worn.x.mul(COARSE.x).oneMinus()).mul(mended ? 1.4 : COARSE.y));
    const f0 = float(0.022);
    // At a low angle the lean of each stone decides how much it mirrors: the side towards us stays dark, the far edge shines. That is what makes rows of stones.
    // But no brighter line round every stone: its edge stands before the next stone, not before the sky.
    const tops = mix(facing, stone.dot(view), 0.45).max(facing.mul(0.75)).max(STONES.w).clamp(0.03, 1);
    return clear.mul(mirrorShare(f0, float(0.05), facing)).mul(film).mul(veiled)
      .add(dull.mul(mirrorShare(f0, dullness, tops)).mul(film.oneMinus()).mul(pores).mul(hidden))
      .add(field.lamps.pool(positionWorld).mul(FIRE).mul(pores).mul(own ? own.x : worn ? worn.z.mul(0.5).add(0.5) : 1).mul(film.mul(0.8).oneMinus())).mul(knobs.get('shine', 1));
  })();
  // Where water stands one sees what is in it, and that moves in its own way. Not the thread of water in a joint: it goes with its stones.
  // Moved like its mirror picture it stood still while the road flew past, and every joint was a sharp dark line in a smeared street (found by O1).
  material.userData['moved'] = () => {
    const fleeting = links.ambient.contacts.fleeting(positionWorld);
    return links.mirror.on && request.params?.['mirror'] !== 0 ? { move: links.mirror.moved(positionWorld), share: t['step'](0.5, film).mul(t['step'](0, deep)).mul(links.mirror.steady), fleeting } : { move: vec3(0), share: float(0), fleeting };
  };
  void uv;
  return material;
}
/** Wet stone against the light in it. x: how light the stone itself is, y: how strongly its rough top mirrors, z: how much more of that where the light is warm. */
export const WET: N = t['uniform'](new Vector3(0.65, 1.3, 3));
/** The single stone. x: how much its own grey shows in what it mirrors, y: how grey the cold light in it is, z: whether the relief gives way far off, w: the flattest angle that counts (stones hide each other's far sides). */
export const STONES: N = t['uniform'](new Vector4(1.3, 0.65, 1, 0.1));
/** The joints. x and y: over how many pixels a course the relief comes in, z: over how much of a course a pixel takes its mean where they would draw lines, w: under how many pixels a course that begins. */
export const JOINTS: N = t['uniform'](new Vector4(6, 18, 1.05, 10));
/** How much of the stones one sees through the water that stands on them. */
export const SEEN: N = t['uniform'](0.75);
/** How much the unevenness of the road shows at flat angles. */
export const UNEVEN: N = t['uniform'](1.2);
/** In a shower. x: how much higher the water stands, y: how much smoother it makes the stones, so that every lamp draws a long streak, z: how much darker the soaked stone is. */
export const SHOWER: N = t['uniform'](new Vector3(0.4, 0.6, 0));
export const isGround = (id: MaterialId): boolean => id in kinds;
