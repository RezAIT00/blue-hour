// The sky of the hour. One formula for the dome, for the light of the street and for the bake (art/light/sky.py has the same numbers).
import { BackSide, Mesh, SphereGeometry, Vector3, Vector4 } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { type N, t } from '../materials/tsl';

const { vec3, float, Fn, mix, uniform, renderGroup, positionWorld, cameraPosition } = t;

/** cd/m2 / 10,000. Sun five degrees below the edge of the world, in the west (left of the street). */
export const HOUR = {
  zenith: [0.52, 0.90, 2.01].map((c) => c * 5.0e-4) as [number, number, number],
  edge: [0.80, 0.98, 1.55].map((c) => c * 1.15e-3) as [number, number, number],
  west: [1.35, 0.92, 0.75].map((c) => c * 9e-4) as [number, number, number],
};
/**
 * So much of the light layer "sky" the three times of night have, its tint against the one that was baked, and the tint of what it throws on things.
 * `white`: what the camera takes for white. At blue hour 4,300 K, as photographers do: shade and sky are blue, a lamp of 3,000 K stays warm but not orange. At night
 * there is nothing but lamps, and with that everything was one brown: 3,600 K, so a white wall under a lamp is nearly white and red stays red.
 * `top`: TOP in src/render/ambient.ts, on her alone.
 * `wet`: WET in src/materials/ground.ts, the stone itself, its mirror, and how much longer warm light burns in it.
 */
export const TIMES = [
  { sky: 1.32, tint: [0.99, 1.08, 0.93], shade: [2.25, 1.84, 1.46], lamps: 1.45, exposure: 1.65, white: [0.734, 1.052, 1.623], wet: [0.65, 1.3, 3], top: [0, 0, 0] }, // some minutes earlier than it was baked: half of the picture is cool. A purer blue made wet stone violet beside the lamps
  { sky: 0.12, tint: [2.0, 1.0, 0.46], shade: [2.0, 1.05, 0.52], lamps: 1.2, exposure: 1.95, white: [0.62, 1.04, 2.17], wet: [0.25, 2.4, 3.5], top: [9.4e-4, 6.6e-4, 4.2e-4] }, // the glow of the city on low clouds: a grey, or every dark pane is a blue sheet. The stone itself black, all light of the road is in its mirror
  { sky: 3.2, tint: [1.36, 0.99, 0.65], shade: [3.2, 2.15, 1.14], lamps: 0.8, exposure: 2.2, white: [0.8, 1.03, 1.36], wet: [0.65, 1.3, 3], top: [0, 0, 0] }, // pale and cool, 4,800 K: nothing violet
] as const;

/** The sky overhead as the eye and every mirror see it: less blue than the one the light was baked with. Haze and the lit city lie before it; with the pure one every raked windscreen and wet plate was the same strong blue. */
export const DEEP: N = uniform(new Vector3(0.74, 0.94, 1.42).multiplyScalar(5e-4)).setGroup(renderGroup);
/** First light comes over the roofs in the east: colour of what it adds high up, and how far the night is on its way there, 0 to 1. */
export const MORNING: N = uniform(new Vector4(1.6, 0.85, 0.35, 0)).setGroup(renderGroup);
/** The sky's light on a wall at this height over the road, times this. The houses in the west look at it, those in the east have it behind them. */
export const morning = (high: N, normal: N): N => vec3(1).add(MORNING.xyz.mul(MORNING.w).mul(t['smoothstep'](5, 21, high)).mul(normal.x.mul(0.42).add(0.58)));

export class Sky {
  /** Tint times weight of the layer "sky" at this moment. */
  readonly weight: N = uniform(new Vector3(1, 1, 1)).setGroup(renderGroup);
  /** The same for the light it throws on things. The city's own haze and a hundred walls take part in that, so it is less blue than the sky itself: brick stays brick in the shade. */
  readonly shade: N = uniform(new Vector3(1, 1, 1)).setGroup(renderGroup);

  /** 1: the pale edge stands in the west, where the sun went down. -1: in the east, where it comes up. Changes over at full night, when nobody can see it. */
  readonly side: N = uniform(1).setGroup(renderGroup);

  /** As it was baked, without the weight. */
  readonly plain = Fn(([d]: [N]) => {
    const up = d.y.max(0).toVar(), low = up.mul(-3.2).exp().toVar();
    const v = (a: readonly number[]): N => vec3(a[0], a[1], a[2]);
    const west = d.x.mul(this.side).negate().mul(0.5).add(0.5).pow2().mul(up.mul(-6).exp());
    const sky = mix(DEEP, v(HOUR.edge), low).add(v(HOUR.west).mul(west));
    // Below the edge of the world lies the dark city.
    return sky.mul(mix(float(0.06), float(1), t['smoothstep'](-0.03, 0.01, d.y)));
  });
  radiance = (d: N): N => this.plain(d).mul(this.weight);

  dome(): Mesh {
    const m = new MeshBasicNodeMaterial();
    m.name = 'sky';
    m.colorNode = this.radiance(positionWorld.sub(cameraPosition).normalize());
    m.side = BackSide;
    m.depthWrite = false;
    m.fog = false;
    const dome = new Mesh(new SphereGeometry(6000, 24, 12), m);
    dome.name = 'sky';
    dome.frustumCulled = false;
    dome.renderOrder = 1; // after the solid things: most of it is hidden
    return dome;
  }
}
