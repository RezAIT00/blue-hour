// What all materials share: numbers that change every frame, the noise maps, and how patterns are laid on things.
import { Vector3 } from 'three';
import type { MaterialRequest, SurfaceMaps } from '../contracts';
import { links } from './links';
import { noiseMap } from './noise-maps';
import { type N, t } from './tsl';

const { uniform, texture, Fn, vec3, vec4, float, positionWorld, positionGeometry, normalWorldGeometry, cameraViewMatrix, renderGroup, instanceIndex, uv, mix, TBNViewMatrix, normalView } = t;

/** Written once a picture by src/render. */
export const world = {
  originOffset: uniform(new Vector3()).setGroup(renderGroup),
  /** 0 dry .. 1 as after twenty minutes of rain. */
  wetness: uniform(1).setGroup(renderGroup),
  rain: uniform(0).setGroup(renderGroup),
  /** Simulated seconds. */
  time: uniform(0).setGroup(renderGroup),
  /** Height of the road under the camera, world y. */
  road: uniform(0).setGroup(renderGroup),
  /** 0 blue hour, 1 night, 2 first light. */
  night: uniform(0).setGroup(renderGroup),
};

export const noise = { clouds: () => noiseMap('clouds'), stone: () => noiseMap('stone'), weave: () => noiseMap('weave'), ripples: () => noiseMap('ripples'), asphalt: () => noiseMap('asphalt') };

/** The numbers of one material as uniforms, reachable from outside as `material.userData.uniforms.<name>.value`. */
export class Knobs {
  readonly uniforms: Record<string, { value: number }> = {};
  constructor(private readonly request: MaterialRequest) {}
  /** A number that can change every frame. */
  get(name: string, standard: number): N {
    return (this.uniforms[name] ??= uniform(this.request.params?.[name] ?? standard)) as N;
  }
  /** A choice made when the material is built. */
  fixed(name: string, standard: number): number {
    return this.request.params?.[name] ?? standard;
  }
  has(name: string): boolean { return this.request.params?.[name] !== undefined; }
}

/** 0xRRGGBB as painters give it (sRGB) to linear light. */
export function linearOf(hex: number): [number, number, number] {
  const c = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return [c((hex >> 16) & 255), c((hex >> 8) & 255), c(hex & 255)];
}

/** World position that does not jump at an origin shift, or the object's own space for things that move. */
export function place(local: boolean): N {
  if (!local) return positionWorld.sub(world.originOffset);
  return Fn((_: N, builder: N) => {
    // Clones of one mesh get different patches of the same pattern.
    const shift = builder.object.isInstancedMesh ? vec3(float(instanceIndex).mul(3.17), float(instanceIndex).mul(1.93), float(instanceIndex).mul(2.71)) : vec3(0);
    return positionGeometry.add(shift);
  })();
}

/** Blend weights of the three directions a pattern is projected from. */
export function weights(local: boolean, sharp = 6): N {
  const n = local ? t['normalLocal'] : normalWorldGeometry;
  const w = n.abs().pow(vec3(sharp)).toVar();
  return w.div(w.x.add(w.y).add(w.z)).toVar();
}

export interface Projected { slope: N; height: N; tone: N }
/** A relief map projected from three sides. `slope` is the gradient in the space of `p`, `size` the tile in metres. */
export function project(map: N, p: N, w: N, size: number | N): Projected {
  const q = p.div(size);
  const x = texture(map, q.zy), y = texture(map, q.xz.add(0.37)), z = texture(map, q.xy.add(0.71));
  const all = x.mul(w.x).add(y.mul(w.y)).add(z.mul(w.z)).toVar();
  const sx = x.xy.sub(0.5).mul(2), sy = y.xy.sub(0.5).mul(2), sz = z.xy.sub(0.5).mul(2);
  const slope = vec3(0, sx.y, sx.x).mul(w.x).add(vec3(sy.x, 0, sy.y).mul(w.y)).add(vec3(sz.x, sz.y, 0).mul(w.z));
  return { slope, height: all.z, tone: all.w };
}
/** A plain RGBA map projected from three sides. */
export function projectPlain(map: N, p: N, w: N, size: number | N): N {
  const q = p.div(size);
  return texture(map, q.zy).mul(w.x).add(texture(map, q.xz.add(0.37)).mul(w.y)).add(texture(map, q.xy.add(0.71)).mul(w.z));
}

/** Slope of a tangent-space normal map: how far the surface leans along u and v. */
export function mapSlope(map: N, at: N, level?: N): N {
  const n = (level ? texture(map, at).level(level) : texture(map, at)).xyz.mul(2).sub(1);
  return n.xy.div(n.z.max(0.2));
}

/** Adds up leaning from different sources, then gives the final normal in view space. Slopes add, normals do not. */
export function normalFrom(sources: { world?: N; local?: N; tangent?: N; /** Leans towards the thing's own x, a slope: how a front or rear pane of a car is rounded. */ bow?: N; /** Drops run down here: the place, and whether that is the thing's own space. */ runs?: { at: N; local: boolean; /** On her: how much of it, 0 .. 1, a knob. */ hers?: N } }): N {
  return Fn(() => {
    const n = normalView.toVar();
    const lean = vec3(0).toVar();
    if (sources.world) lean.subAssign(cameraViewMatrix.mul(vec4(sources.world, 0)).xyz);
    if (sources.local) lean.subAssign(t['modelViewMatrix'].mul(vec4(sources.local, 0)).xyz);
    if (sources.bow) lean.addAssign(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz.cross(normalView).mul(t['normalGeometry'].z.sign()).mul(sources.bow));
    if (sources.runs && links.runoff) lean.addAssign(running(sources.runs.at, sources.runs.local, sources.runs.hers));
    // Only the part along the surface tilts it.
    lean.subAssign(n.mul(lean.dot(n)));
    if (sources.tangent) lean.addAssign(TBNViewMatrix[0].mul(sources.tangent.x).add(TBNViewMatrix[1].mul(sources.tangent.y)));
    return n.add(lean).normalize();
  })();
}

/**
 * Drops on a pane or on paint (S4) as a leaning in view space. They come in the space of the thing, and a parked car may stand the other way round, so they are
 * laid out again from what is up and from the normal: both know how the thing stands.
 */
function running(at: N, local: boolean, amount?: N): N {
  const n = (local ? t['normalGeometry'] : normalWorldGeometry).toVar(), s = vec3(links.runoff!(at, n, amount !== undefined)).mul(amount ?? 1).toVar();
  if (amount !== undefined) return carried(s, at);
  const side = n.x.abs().greaterThan(n.z.abs()).toVar();
  const up = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz.toVar(), across = up.cross(normalView).mul(t['select'](side, n.x.sign().negate(), n.z.sign()));
  return up.mul(s.y).add(across.mul(t['select'](side, s.z, s.x)));
}

/**
 * A leaning that is told in the space in which she was modelled, laid on her as she is bent now. Only her bones know how each spot was turned; but going one pixel to the
 * side is the same step in both spaces, and that says it for every pose (after Mikkelsen 2010).
 */
function carried(slope: N, at: N): N {
  const p = t['positionView'], x = p.dFdx().toVar(), y = p.dFdy().toVar(), n = normalView, a = y.cross(n).toVar(), b = n.cross(x).toVar(), det = x.dot(a).toVar();
  return a.mul(slope.dot(at.dFdx())).add(b.mul(slope.dot(at.dFdy()))).mul(det.sign()).div(det.abs().max(1e-12));
}

/** Widens a highlight where the normal changes inside one pixel, so fine relief does not sparkle and crawl. */
export function filterRoughness(rough: N): N {
  const dx = normalView.dFdx(), dy = normalView.dFdy();
  const spread = dx.dot(dx).add(dy.dot(dy)).mul(0.35).min(0.16);
  return rough.mul(rough).add(spread).sqrt().clamp(0.03, 1);
}

export interface Sampled { uv: N; color: N | null; alpha: N | null; slope: N | null; orm: N | null; height: N | null; mask: N | null; emissive: N | null }
/** Reads the maps that were given. `tile` repeats them. `reach`: over which piece of the picture a pixel takes its mean, where that is not simply the piece it covers. */
export function sample(maps: SurfaceMaps | undefined, knobs: Knobs, reach?: (at: N) => readonly [N, N]): Sampled {
  const tile = knobs.fixed('tile', 1);
  const at = tile === 1 ? uv() : uv().mul(tile);
  const over = reach?.(at), read = (map: N): N => (over ? texture(map, at).grad(over[0], over[1]) : texture(map, at));
  const base = maps?.baseColor ? read(maps.baseColor) : null;
  return {
    uv: at,
    color: base ? base.rgb : null, alpha: base ? base.a : null,
    slope: maps?.normal ? mapSlope(maps.normal, at).mul(knobs.get('normalScale', 1)) : null,
    orm: maps?.orm ? read(maps.orm).rgb : null,
    height: maps?.height ? read(maps.height).r : null,
    mask: maps?.mask ? texture(maps.mask, at) : null,
    emissive: maps?.emissive ? texture(maps.emissive, at).rgb : null,
  };
}
/** Tint and occlusion that a mesh brings in its corners (linear). 1 when it has none. */
export const cornerTint: N = Fn((_: N, builder: N) => (builder.geometry?.getAttribute('color') ? t['attribute']('color', 'vec3') : vec3(1)))();
export const remap = (x: N, from: number | N, to: number | N): N => t['smoothstep'](from, to, x);
export const lerp = (a: N, b: N, k: N): N => mix(a, b, k);
/** What a surface mirrors, all angles summed up (Karis 2014): multiply f0 with x and add y. */
export function mirrorShare(f0: N, rough: N, facing: N): N {
  const r = rough.mul(vec4(-1, -0.0275, -0.572, 0.022)).add(vec4(1, 0.0425, 1.04, -0.04)).toVar();
  const a = r.x.mul(r.x).min(facing.mul(-9.28).exp2()).mul(r.x).add(r.y);
  return f0.mul(a.mul(-1.04).add(r.z)).add(a.mul(1.04).add(r.w));
}
