// The shader language without its static types. They cost more than they catch in long node expressions: a wrong node
// shows up at once as a compile error in the console. Everything outside shader code stays strictly typed.
import * as TSL from 'three/tsl';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type N = any;
export const t = TSL as unknown as Record<string, N>;
