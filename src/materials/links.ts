// What the materials need from src/render. Filled in before the first shader is written.
import type { Ambient } from '../render/ambient';
import type { Mirror } from '../render/mirror';
import type { N } from './tsl';
export const links: { ambient: Ambient; mirror: Mirror; /** Slope of water that jets and drops have stirred, world x and z (S4). */ ripple: ((position: N) => N) | null; /** How much of the smooth film of water her jets have blown away here, 0..1 (S4). */ opening: ((position: N) => N) | null; /** Drops that run down panes and paint: a vector to add to the normal, in the space of the arguments (S4). */ runoff: ((position: N, normal: N, onCourier?: boolean) => N) | null } = { ambient: null as unknown as Ambient, mirror: null as unknown as Mirror, ripple: null, opening: null, runoff: null };
