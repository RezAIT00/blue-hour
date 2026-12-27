// Glass, and what shines by itself.
import { AddEquation, CustomBlending, DoubleSide, OneFactor, OneMinusSrcAlphaFactor, Vector2 } from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, type NodeMaterial } from 'three/webgpu';
import type { MaterialRequest } from '../contracts';
import { links } from './links';
import { type Knobs, linearOf, noise, normalFrom, place, projectPlain, remap, sample, weights, world } from './shared';
import { type N, t } from './tsl';

const { vec3, vec4, float, mix, select, smoothstep, Fn, positionWorld, normalWorld, cameraPosition } = t;

/** Where the sun went down, and how much of the clear sky's light swings one way only, at a right angle to it. */
const SUN = [-0.996, -0.087, 0] as const, POLAR = 0.75;
/** The raked panes of cars. x: how much of the sky's light still swings one way when torn clouds stand over the street after rain, y: how much more such a pane swallows of what is behind it. With the light of a clear sky they mirrored next to nothing: a glass bowl with seats in it, where a real one shows the sky with the black houses in it (S5, 06:45). */
export const SCREEN: N = t['uniform'](new Vector2(0.4, 0.35));

/** How grey the film of rain makes the panes of the cars, at most. */
export const VEIL: N = t['uniform'](0.06);

/** How round the raked panes of a car are from side to side: slope for every metre off the middle. Flat ones showed the sky overhead and nothing else, all of one blue: the houses stand in the sides of a real one. */
export const BOW: N = t['uniform'](0.34);
/** And how much steeper they stand at the foot than at the roof. One lean from top to bottom, and a windscreen was one blue from the roof to the wipers (S5, 06:45). */
export const FOOT: N = t['uniform'](0.3);

/**
 * A pane: one sees the room through it and the street in it, both at once. The room behind is drawn first and stays; the pane lays its mirror over it.
 * Old plate glass is never quite flat, so the mirrored street bends a little from pane to pane.
 */
export function glass(request: MaterialRequest, knobs: Knobs): NodeMaterial {
  const { id } = request, s = sample(request.maps, knobs), visor = id === 'visor';
  const material = new MeshStandardNodeMaterial() as N, local = visor || knobs.fixed('local', 0) === 1;
  const p = place(local), w = weights(local, 3);
  const wave = projectPlain(noise.ripples(), p, w, visor ? 0.4 : 1.7).toVar();
  const bend = knobs.fixed('wave', visor ? 0.004 : 0.012);
  const raked = local && !visor ? smoothstep(0.2, 0.4, t['normalGeometry'].y.abs()).mul(smoothstep(0.1, 0.3, t['normalGeometry'].z.abs())) : null;
  const n = normalFrom({ ...(raked ? { bow: t['positionGeometry'].x.clamp(-1, 1).mul(BOW).mul(raked) } : {}), [local ? 'local' : 'world']: vec3(wave.x.sub(0.5), wave.y.sub(0.5), wave.x.sub(wave.y)).mul(bend).add(raked ? vec3(0, remap(t['positionGeometry'].y, 1.42, 0.95).mul(FOOT).mul(raked), 0) : vec3(0)), ...(s.slope ? { tangent: s.slope } : {}), ...(!visor ? { runs: { at: p, local } } : knobs.has('runs') ? { runs: { at: p, local, hers: knobs.get('runs', 0) } } : {}) });
  material.normalNode = n;
  // What a pane swallows it does not send back: its colour only tints the little that its body scatters. White paint on glass was the grey veil on every dark window.
  const own = visor ? [0.012, 0.013, 0.015] : [0.02, 0.024, 0.023], paint = linearOf(knobs.fixed('color', 0xffffff)), tint = vec3(...own.map((c, i) => c * paint[i]!) as [number, number, number]);
  // How much of what is behind it a pane swallows: clear 0.1, a dark window with nobody at home nearly all.
  const swallows = knobs.get('density', visor ? 0.94 : id === 'glass' ? 0.9 : 0.1), dense = raked ? mix(swallows, 1, SCREEN.y.mul(raked)) : swallows, polar = raked ? mix(float(POLAR), SCREEN.x, raked) : float(POLAR);
  const soil = projectPlain(noise.clouds(), p, w, local ? 0.3 : 2.3).toVar();
  // Rain leaves fine streaks and a dull haze, no clouds.
  const dirt = remap(soil.r.mul(0.12).add(soil.g.mul(0.22)).add(soil.a.mul(0.66)), 0.3, 1.0).mul(knobs.get('dirt', visor ? 0.05 : 0.07)).toVar();
  const solid = visor || knobs.fixed('solid', 0) === 1;
  // A film of rain that tears: at 0 it is whole, at 1 gone, and in between it goes in patches with a soft edge.
  const torn = !solid && knobs.has('torn') ? knobs.get('torn', 0).mul(1.25).toVar() : null, holds = torn ? smoothstep(torn.sub(0.25), torn, remap(soil.r, 0.25, 0.75)) : float(1);
  material.outputNode = Fn(() => {
    const { field } = links.ambient;
    const view = cameraPosition.sub(positionWorld).normalize().toVar();
    const normal = normalWorld.mul(t['sign'](normalWorld.dot(view))).toVar(), facing = normal.dot(view).clamp(0, 1).toVar();
    const back = view.negate().reflect(normal).toVar();
    // Both faces of the pane mirror. The true law of Fresnel, for light that swings across the plane of view and of the normal, and in it.
    const inside = facing.pow2().oneMinus().div(1.52 * 1.52).oneMinus().sqrt().toVar();
    const across = facing.sub(inside.mul(1.52)).div(facing.add(inside.mul(1.52))).pow2().toVar(), along = facing.mul(1.52).sub(inside).div(facing.mul(1.52).add(inside)).pow2().toVar();
    const both = (r: N): N => r.mul(2).div(r.add(1));
    let share: N;
    if (visor) share = across.add(along).mul(0.5).mul(1.3).add(0.05).min(1).toVar();
    else {
      // The sky at dusk swings across the sun's direction: overhead along the street. A raked windscreen sends back next to nothing of that, and one sees the seats.
      const swing = back.cross(vec3(...SUN)).toVar(), c = back.dot(vec3(...SUN)).toVar(), one = c.pow2().add(1).toVar();
      const s = view.cross(normal).toVar(), sky = swing.dot(s).pow2().div(s.dot(s).max(1e-5)).add(c.pow2()).mul(polar).div(one).add(polar.oneMinus().mul(0.5)).toVar();
      share = mix(both(along), both(across), mix(float(0.5), sky, field.probes.free(positionWorld, back))).toVar();
    }
    const mirrored = field.radiance(positionWorld, back, knobs.get('roughness', 0.03)), seen = visor ? mirrored : mirrored.add(field.lamps.flames(positionWorld, back, float(0.03)));
    const light = field.irradiance(positionWorld, normal).div(Math.PI);
    // On a car that has stood in the rain the drops melt into a grey film, on one more than on the next: no two windscreens in a row are the same blue.
    const rained = local && !visor ? world.wetness.mul(VEIL).mul(smoothstep(0.38, 0.62, t['texture'](noise.clouds(), t['vec2'](field.probes.along(positionWorld).div(47), select(positionWorld.x.greaterThan(0), float(0.21), float(0.68)))).level(3).g)) : float(0);
    const thin = dirt.add(rained).mul(float(1).div(facing.max(0.25)).min(2.5)).clamp(0, 0.7);
    const body = light.mul(mix(tint.mul(dense), vec3(0.32, 0.31, 0.29), thin));
    const cover = float(1).sub(share.oneMinus().mul(dense.oneMinus()).mul(thin.mul(0.4).oneMinus()));
    const pane = vec4(seen.mul(share).add(body.mul(share.oneMinus())), solid ? float(1) : cover);
    return torn ? pane.mul(holds) : pane;
  })();
  material.userData.ownMirror = true; // it asks for its light itself
  if (!solid) Object.assign(material, { transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  if (knobs.fixed('twoSided', 0)) material.side = DoubleSide;
  return material;
}

/** Shines with `nits` cd/m2 in its colour or by `kelvin`. `root` 1: the picture is squared first. Bulbs, tubes, lit curtains, lit signs. */
export function emitter(request: MaterialRequest, knobs: Knobs): NodeMaterial {
  const s = sample(request.maps, knobs), material = new MeshBasicNodeMaterial();
  const warm = kelvin(knobs.fixed('kelvin', 2900));
  const given = knobs.has('color') ? linearOf(knobs.fixed('color', 0xffffff)) : warm;
  const y = Math.max(0.02, given[0] * 0.2126 + given[1] * 0.7152 + given[2] * 0.0722);
  let colour: N = s.emissive ?? s.color ?? vec3(given[0] / y, given[1] / y, given[2] / y);
  if (knobs.fixed('root', 0)) colour = colour.mul(colour); // the picture holds the root of the light: finer steps in the dark
  const lamps = knobs.fixed('always', 0) ? float(1) : links.ambient.field.shines(positionWorld, request.id === 'lampGlass');
  material.colorNode = colour.mul(knobs.get('nits', request.id === 'lampGlass' ? 3500 : 70)).div(10000).mul(lamps);
  if (knobs.fixed('twoSided', 0)) material.side = DoubleSide;
  return material;
}
/** Colour of a glowing body, linear sRGB, luminance not yet 1 (after Krystek's curve in CIE 1960). */
export function kelvin(T: number): [number, number, number] {
  const u = (0.860117757 + 1.54118254e-4 * T + 1.28641212e-7 * T * T) / (1 + 8.42420235e-4 * T + 7.08145163e-7 * T * T);
  const v = (0.317398726 + 4.22806245e-5 * T + 4.20481691e-8 * T * T) / (1 - 2.89741816e-5 * T + 1.61456053e-7 * T * T);
  const d = 2 * u - 8 * v + 4, x = (3 * u) / d, y = (2 * v) / d, X = x / y, Z = (1 - x - y) / y;
  return [Math.max(0, 3.2406 * X - 1.5372 - 0.4986 * Z), Math.max(0, -0.9689 * X + 1.8758 + 0.0415 * Z), Math.max(0, 0.0557 * X - 0.204 + 1.057 * Z)];
}
