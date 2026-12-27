// What light there is at a place and from a direction: the baked street, and the lamps that move.
import type { N } from '../materials/tsl';
import { t } from '../materials/tsl';
import type { Burning } from './burning';
import type { Lamps } from './lamps';
import type { Posts } from './posts';
import type { Probes } from './probes';
import type { Sky } from './sky';

/** Warm white of 2,900 K, linear sRGB at luminance 1. */
export const WARM = [1.6, 0.89, 0.32] as const;

export class Field {
  /** Loaded before the first material is built. */
  probes!: Probes;

  /** `burning`: weight of the layer "lamps", here and there. */
  constructor(readonly sky: Sky, readonly lamps: Lamps, readonly burning: Burning, readonly posts: Posts) {}
  /** What the layer "lamps" weighs at a place. */
  readonly lit = (position: N): N => this.burning.light(this.probes.along(position), position.x.greaterThan(0));
  /** Whether the window or the lamp that stands there shines itself. */
  readonly shines = (position: N, globe: boolean): N => this.burning.source(this.probes.along(position), position.x.greaterThan(0), globe);

  /** Light on a surface (lux / 10,000), without the lamps that move. */
  readonly around = (position: N, normal: N): N => this.probes.irradiance(position, normal);
  readonly irradiance = (position: N, normal: N): N => this.around(position, normal).add(this.lamps.irradiance(position, normal));
  /** What the ground mirrors, without the lamps that move. With a true mirror it only needs a word about where that sees nothing; without one (Low) it looks at the houses. */
  readonly toward = (position: N, direction: N, rough: N, mirrored: boolean): N => (mirrored ? this.probes.rounded : this.probes.wetGround)(position, direction, rough);
  /** What a surface of this roughness mirrors from `direction`. */
  readonly radiance = (position: N, direction: N, rough: N): N => this.probes.radiance(position, direction, rough).add(this.lamps.mirrored(position, direction, rough));
}
