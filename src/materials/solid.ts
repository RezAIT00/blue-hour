// Everything that is neither ground nor glass: iron in coats of paint, brick, stone, wood, bare metals, cloth, paper.
import { DoubleSide } from 'three';
import { MeshPhysicalNodeMaterial, MeshStandardNodeMaterial, type NodeMaterial } from 'three/webgpu';
import type { MaterialId, MaterialRequest } from '../contracts';
import { cornerTint, filterRoughness, type Knobs, linearOf, noise, normalFrom, place, project, projectPlain, remap, sample, weights, world } from './shared';
import { type N, t } from './tsl';

const { vec3, float, mix, Fn, normalWorldGeometry, texture, uv } = t;

type Relief = 'stone' | 'weave' | 'asphalt' | 'clouds';
interface Kind {
  color: readonly [number, number, number]; rough: number; metal?: number;
  /** Fine relief under the owner's own maps: which, a tile in metres, how strong. */
  relief: Relief; tile: number; lean: number;
  /** How much of its colour changes from place to place, and how much its roughness. */
  spots: number; patches: number;
  /** How wet it is after the rain, and how much darker wet makes it (0 paint, 1 bare brick). */
  wet: number; soaks: number;
  coat?: number; sheen?: number;
  /** Moves by itself: its patterns cling to it and not to the world. */
  moves?: true; two?: true;
}
const kinds: Partial<Record<MaterialId, Kind>> = {
  castIron: { color: [0.42, 0.4, 0.36], rough: 0.46, relief: 'stone', tile: 0.42, lean: 0.16, spots: 0.3, patches: 0.35, wet: 0.45, soaks: 0.12 },
  brick: { color: [0.21, 0.085, 0.055], rough: 0.86, relief: 'stone', tile: 0.5, lean: 0.6, spots: 0.6, patches: 0.15, wet: 0.45, soaks: 0.8 },
  stone: { color: [0.33, 0.31, 0.28], rough: 0.78, relief: 'stone', tile: 0.7, lean: 0.5, spots: 0.4, patches: 0.2, wet: 0.5, soaks: 0.75 },
  plaster: { color: [0.5, 0.48, 0.44], rough: 0.88, relief: 'stone', tile: 0.9, lean: 0.25, spots: 0.3, patches: 0.1, wet: 0.35, soaks: 0.7 },
  timber: { color: [0.22, 0.135, 0.08], rough: 0.62, relief: 'clouds', tile: 0.6, lean: 0.1, spots: 0.5, patches: 0.3, wet: 0.4, soaks: 0.65 },
  steel: { color: [0.5, 0.49, 0.47], rough: 0.4, metal: 1, relief: 'stone', tile: 0.35, lean: 0.06, spots: 0.35, patches: 0.6, wet: 0.35, soaks: 0 },
  galvanised: { color: [0.6, 0.62, 0.63], rough: 0.44, metal: 1, relief: 'stone', tile: 0.25, lean: 0.03, spots: 0.4, patches: 0.5, wet: 0.35, soaks: 0 },
  aluminium: { color: [0.78, 0.78, 0.78], rough: 0.3, metal: 1, relief: 'stone', tile: 0.2, lean: 0.03, spots: 0.14, patches: 0.4, wet: 0.2, soaks: 0, moves: true },
  titanium: { color: [0.5, 0.45, 0.41], rough: 0.28, metal: 1, relief: 'stone', tile: 0.2, lean: 0.03, spots: 0.2, patches: 0.4, wet: 0.15, soaks: 0, moves: true },
  copper: { color: [0.86, 0.46, 0.3], rough: 0.28, metal: 1, relief: 'stone', tile: 0.2, lean: 0.04, spots: 0.35, patches: 0.6, wet: 0.2, soaks: 0, moves: true },
  brass: { color: [0.8, 0.58, 0.26], rough: 0.24, metal: 1, relief: 'stone', tile: 0.2, lean: 0.03, spots: 0.35, patches: 0.7, wet: 0.25, soaks: 0 },
  chrome: { color: [0.62, 0.63, 0.64], rough: 0.07, metal: 1, relief: 'stone', tile: 0.3, lean: 0.01, spots: 0.05, patches: 0.5, wet: 0.2, soaks: 0 },
  carPaint: { color: [0.05, 0.07, 0.1], rough: 0.42, relief: 'clouds', tile: 0.05, lean: 0.004, spots: 0.05, patches: 0.1, wet: 0.5, soaks: 0, coat: 1, moves: true },
  helmet: { color: [0.62, 0.61, 0.58], rough: 0.35, relief: 'clouds', tile: 0.06, lean: 0.004, spots: 0.06, patches: 0.1, wet: 0.3, soaks: 0, coat: 0.9, moves: true },
  rubber: { color: [0.022, 0.022, 0.023], rough: 0.68, relief: 'stone', tile: 0.12, lean: 0.12, spots: 0.5, patches: 0.3, wet: 0.4, soaks: 0.1, moves: true },
  plastic: { color: [0.3, 0.3, 0.3], rough: 0.42, relief: 'stone', tile: 0.12, lean: 0.05, spots: 0.15, patches: 0.4, wet: 0.35, soaks: 0, moves: true },
  cardboard: { color: [0.4, 0.27, 0.155], rough: 0.88, relief: 'clouds', tile: 0.15, lean: 0.1, spots: 0.35, patches: 0.1, wet: 0.4, soaks: 1, moves: true },
  paper: { color: [0.72, 0.7, 0.65], rough: 0.85, relief: 'clouds', tile: 0.15, lean: 0.06, spots: 0.15, patches: 0.1, wet: 0.35, soaks: 0.6, moves: true, two: true },
  canvas: { color: [0.16, 0.035, 0.034], rough: 0.7, relief: 'weave', tile: 0.028, lean: 0.55, spots: 0.35, patches: 0.4, wet: 0.35, soaks: 0.45, sheen: 0.15, moves: true },
  webbing: { color: [0.05, 0.05, 0.052], rough: 0.75, relief: 'weave', tile: 0.034, lean: 0.8, spots: 0.25, patches: 0.2, wet: 0.35, soaks: 0.5, moves: true },
  leather: { color: [0.075, 0.042, 0.026], rough: 0.5, relief: 'stone', tile: 0.06, lean: 0.3, spots: 0.4, patches: 0.5, wet: 0.3, soaks: 0.3, moves: true },
  fruit: { color: [0.72, 0.27, 0.03], rough: 0.42, relief: 'stone', tile: 0.05, lean: 0.2, spots: 0.2, patches: 0.3, wet: 0.5, soaks: 0, moves: true },
  leaf: { color: [0.12, 0.13, 0.035], rough: 0.55, relief: 'clouds', tile: 0.06, lean: 0.12, spots: 0.4, patches: 0.4, wet: 0.5, soaks: 0.1, moves: true, two: true },
};
const maps: Record<Relief, () => N> = { stone: noise.stone, weave: noise.weave, asphalt: noise.asphalt, clouds: noise.clouds };

export function solid(request: MaterialRequest, knobs: Knobs): NodeMaterial {
  const kind = kinds[request.id]!, s = sample(request.maps, knobs);
  const coat = knobs.fixed('coat', kind.coat ?? 0), physical = coat > 0 || (kind.sheen ?? 0) > 0;
  const material: N = physical ? new MeshPhysicalNodeMaterial() : new MeshStandardNodeMaterial();
  const local = knobs.fixed('local', kind.moves || request.skinned ? 1 : 0) === 1;
  const p = place(local), w = weights(local);
  const given = knobs.has('color') ? linearOf(knobs.fixed('color', 0)) : null;
  // With a picture of its own, `color` tints it. Without one it is the colour.
  const base: N = s.color ? (given ? s.color.mul(vec3(...given)) : s.color) : vec3(...(given ?? kind.color));
  const mapped = Boolean(s.color);

  const wide = projectPlain(noise.clouds(), p, w, local ? 0.9 : 2.6).toVar(), fine = projectPlain(noise.clouds(), p, w, local ? 0.21 : 0.47).toVar();
  const relief = kind.relief === 'clouds' ? null : project(maps[kind.relief](), p, w, kind.tile);
  const upward = remap(normalWorldGeometry.y, 0.55, 0.97);
  // Rain runs down in streaks and lies on what faces up.
  const wetness = world.wetness.mul(knobs.get('wet', kind.wet)).toVar();
  const damp = wetness.mul(remap(wide.a.mul(0.6).add(wide.r.mul(0.5)), 0.35, 0.7).mul(0.75).add(0.25)).max(upward.mul(world.wetness).mul(knobs.fixed('wet', kind.wet) > 0 ? 0.9 : 0)).clamp(0, 1).toVar();

  material.colorNode = Fn(() => {
    const c = vec3(base).toVar(), k = mapped ? 0.4 : 1;
    c.mulAssign(wide.r.sub(0.5).mul(1.1).add(fine.g.sub(0.5).mul(0.6)).mul(kind.spots * k).add(1).max(0.2));
    if (request.id === 'castIron') {
      // Coats of paint: where the last one has come off one sees the red lead below, and iron in the middle of it.
      const chips = knobs.get('chips', 0.35), at = fine.b.mul(0.65).add(wide.b.mul(0.5)).add(wide.g.mul(0.25)).toVar();
      const edge = float(1.02).sub(chips.mul(0.5)).toVar();
      c.assign(mix(c, vec3(0.105, 0.036, 0.02), remap(at, edge, edge.add(0.04)).mul(0.85)));
      c.assign(mix(c, vec3(0.028, 0.02, 0.017), remap(at, edge.add(0.09), edge.add(0.14))));
      // Soot under edges and in streaks.
      c.mulAssign(wide.a.mul(fine.g).mul(-0.75).mul(knobs.get('dirt', 0.5)).add(1).clamp(0.3, 1));
    }
    c.mulAssign(cornerTint);
    const dark = c.mul(c.add(0.26)).mul(1.2);
    c.assign(mix(c, dark, damp.mul(kind.soaks)));
    return c;
  })();
  const dry = s.orm ? s.orm.g.mul(knobs.get('roughness', 1)) : knobs.get('roughness', kind.rough);
  const patched = dry.mul(wide.g.sub(0.5).add(fine.r.sub(0.5)).mul(kind.patches * (s.orm ? 0.5 : 1)).add(1)).clamp(0.03, 1);
  // A film of water is smooth, but on a wall it is thin and torn.
  material.roughnessNode = filterRoughness(mix(patched, patched.mul(0.3).min(0.2).max(0.06), damp.mul(0.85)));
  material.metalnessNode = s.orm ? s.orm.b : knobs.get('metalness', kind.metal ?? 0);
  if (s.orm) material.aoNode = s.orm.r;
  const lean = relief ? relief.slope.mul(knobs.get('detail', 1).mul(kind.lean)).mul(damp.mul(-0.4).add(1)) : null;
  // Drops: always on cars, on her as much as she is wet (`runs`), and there in the clear coat where there is one.
  const drops = request.id === 'carPaint' ? { runs: { at: p, local } } : knobs.has('runs') ? { runs: { at: p, local, hers: knobs.get('runs', 0) } } : {}, bare = coat > 0 ? {} : drops;
  if (lean || s.slope || 'runs' in bare) material.normalNode = normalFrom({ ...(lean ? (local ? { local: lean } : { world: lean }) : {}), ...(s.slope ? { tangent: s.slope } : {}), ...bare });
  if (coat > 0) {
    // Orange peel in the clear coat: soft waves of 4 to 8 mm.
    material.clearcoatNode = float(coat);
    material.clearcoatRoughnessNode = float(knobs.fixed('coatRoughness', 0.045)).add(fine.r.mul(0.05));
    const peel = projectPlain(noise.ripples(), p, w, 0.11);
    material.clearcoatNormalNode = normalFrom({ [local ? 'local' : 'world']: vec3(peel.x.sub(0.5), peel.y.sub(0.5), 0).mul(knobs.fixed('peel', 0.035)), ...drops });
  }
  // The nap of cloth, wet or dry, catches the light that comes from behind: a thin bright edge against dark houses. `sheenColor` gives it a colour of its own.
  if (kind.sheen) {
    const nap = knobs.has('sheenColor') ? vec3(...linearOf(knobs.fixed('sheenColor', 0))) : vec3(base).mul(0.6).add(0.05);
    material.sheenNode = nap.mul(knobs.get('sheen', kind.sheen));
    material.sheenRoughnessNode = float(0.5);
  }
  if (s.emissive || knobs.has('nits')) material.emissiveNode = (s.emissive ?? vec3(base)).mul(knobs.get('nits', 100)).div(10000);
  if (s.alpha && knobs.has('cutout')) { material.opacityNode = s.alpha; material.alphaTest = knobs.fixed('cutout', 0.5); }
  if (kind.two || knobs.fixed('twoSided', 0)) material.side = DoubleSide;
  void texture;
  void uv;
  return material;
}
export const isSolid = (id: MaterialId): boolean => id in kinds;
