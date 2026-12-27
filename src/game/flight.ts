/**
 * How she flies. Plain numbers and one step, so that the game, the bot and the checker of the streets all fly the same machine. Owner: O5.
 * Heights are metres of her soles above the road.
 */

/** What the workshop sells. The first one is what everybody starts with. */
export interface Turbine {
  readonly name: string;
  /** m/s2 at full thrust, weight not yet taken off. */
  readonly push: number;
  /** Seconds in which thrust comes, with an idling and with a fast shaft, and in which it goes. */
  readonly slow: number;
  readonly quick: number;
  readonly die: number;
  /** Extra share of push in the first moment of a burn, after a rest. */
  readonly bite: number;
  /** Claim checks that each delivery brings on top: a strong machine carries more. */
  readonly tips: number;
}
export const TURBINES: ReadonlyArray<Turbine> = [
  { name: 'Halloran No. 1', push: 32, slow: 0.095, quick: 0.05, die: 0.085, bite: 0.42, tips: 0 },
  { name: 'Heavy', push: 34, slow: 0.115, quick: 0.062, die: 0.11, bite: 0.25, tips: 4 },
  { name: 'Light', push: 30, slow: 0.05, quick: 0.035, die: 0.05, bite: 0.6, tips: 0 },
];

export const G = 18.5;
export const TOP = 13.4;
const SOFT = 1.7;        // metres below the top in which the turbine is held back
const DRAG_UP = 1.2, DRAG_DOWN = 0.85;
const LEGS = 2.6;        // m/s that her legs give when she leaves the ground
const CUSHION = 1.5;     // metres above the road in which the jets press back
const CUSHION_PUSH = 0.4;
const BITE_TIME = 0.13, REST = 0.35;
export const IDLE = 0.35;
export const SLOWEST = 9, FASTEST = 18;

/** Metres per second along the street after so many metres. */
export function paceAt(distance: number): number {
  const i = distance / CELL, k = i <= 0 ? 0 : i | 0;
  return k >= CELLS ? FASTEST : PACE[k]! + (PACE[k + 1]! - PACE[k]!) * (i <= 0 ? 0 : i - k);
}
const CELL = 10, CELLS = 1500;
const PACE = Float64Array.from({ length: CELLS + 1 }, (_, i) => (i === CELLS ? FASTEST : SLOWEST + (FASTEST - SLOWEST) * (1 - Math.exp((-i * CELL) / 1500))));

export interface Flight {
  distance: number;
  y: number;
  /** Up, m/s. */
  v: number;
  speed: number;
  thrust: number;
  spool: number;
  bite: number;
  /** Seconds since the last burn. */
  rest: number;
  /** Acceleration in the last step. */
  a: number;
  grounded: boolean;
  burning: boolean;
  /** Impact of a landing in this step, m/s, else 0. */
  landed: number;
  /** She left the ground in this step. */
  left: boolean;
}
export const newFlight = (): Flight => ({ distance: 0, y: 0, v: 0, speed: 0, thrust: 0, spool: IDLE, bite: 0, rest: 1, a: 0, grounded: true, burning: false, landed: 0, left: false });
export function copyFlight(from: Flight, to: Flight): void {
  to.distance = from.distance; to.y = from.y; to.v = from.v; to.speed = from.speed; to.thrust = from.thrust; to.spool = from.spool; to.bite = from.bite;
  to.rest = from.rest; to.a = from.a; to.grounded = from.grounded; to.burning = from.burning; to.landed = from.landed; to.left = from.left;
}

/** What is left of something after one step, for the step of the game and the longer one of the bot. */
interface Fade { readonly dt: number; readonly up: number; readonly down: number; readonly bite: number }
const fades: Fade[] = [];
function fadeOf(dt: number): Fade {
  for (let i = 0; i < fades.length; i++) if (fades[i]!.dt === dt) return fades[i]!;
  const f = { dt, up: 1 - Math.exp(-dt / 0.4), down: 1 - Math.exp(-dt / 0.9), bite: Math.exp(-dt / BITE_TIME) };
  if (fades.length < 8) fades.push(f);
  return f;
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);

export function stepFlight(s: Flight, burn: boolean, dt: number, t: Turbine): void {
  s.landed = 0;
  s.left = false;
  const f = fadeOf(dt), fast = clamp01((s.spool - IDLE) / (1 - IDLE));
  if (burn) {
    if (!s.burning) s.bite = Math.max(s.bite, t.bite * clamp01(s.rest / REST));
    if (s.thrust < 0.9995) s.thrust += (1 - s.thrust) * (1 - Math.exp(-dt / (t.slow + (t.quick - t.slow) * fast)));
    s.spool += (1 - s.spool) * f.up;
    s.rest = 0;
  } else {
    if (s.thrust > 0) s.thrust = s.thrust < 0.002 ? 0 : s.thrust * Math.exp(-dt / t.die);
    s.spool += (IDLE - s.spool) * f.down;
    s.rest += dt;
  }
  s.bite *= f.bite;
  s.burning = burn;

  // Along the street. On her feet she cannot keep up with the machine; in the air it pulls her back to the pace of the street.
  const want = paceAt(s.distance) * (s.grounded ? 0.9 : 1), d = want - s.speed;
  s.speed += d > 0 ? Math.min(d, (s.speed < 8 ? 13 : 4) * dt) : Math.max(d, -3.5 * dt);
  s.distance += s.speed * dt;

  if (s.grounded) {
    if (!burn) {
      s.v = s.y = s.a = 0;
      return;
    }
    s.grounded = false;
    s.left = true;
    s.v = LEGS;
  }
  const low = clamp01(1 - s.y / CUSHION), roof = smooth(clamp01((s.y - TOP + SOFT) / SOFT));
  let push = t.push * s.thrust * (1 + s.bite) * (1 + CUSHION_PUSH * low * low);
  push *= 1 - roof * (1 - G / t.push);
  s.a = push - G - (s.v > 0 ? DRAG_UP + roof * 7 : DRAG_DOWN) * s.v;
  s.v += s.a * dt;
  s.y += s.v * dt;
  if (s.y > TOP) {
    s.y = TOP;
    s.v = Math.min(0, s.v);
  }
  if (s.y <= 0) {
    s.landed = Math.max(0.01, -s.v);
    s.y = s.v = 0;
    s.grounded = true;
    s.speed *= 1 - 0.09 * Math.min(1, s.landed / 13);
  }
}

/** A column of steam pushes her for as long as she is in it, but never throws her faster than this. */
const STEAM = 46, STEAM_FASTEST = 9.5;
export function liftFlight(s: Flight, dt: number): void {
  if (s.grounded) {
    s.grounded = false;
    s.left = true;
  }
  s.v = Math.max(s.v, Math.min(STEAM_FASTEST, s.v + STEAM * dt));
}

/** Seconds until her soles meet the road if thrust stays as it is, or null when they do not. */
export function landsIn(s: Flight): number | null {
  if (s.grounded || s.v >= 0) return null;
  // The drag grows with the fall, so the fall is taken in two halves with its mean acceleration.
  const root = (a: number): number | null => {
    if (Math.abs(a) < 0.01) return s.y / -s.v;
    const under = s.v * s.v - 2 * a * s.y;
    return under < 0 ? null : (-s.v - Math.sqrt(under)) / a;
  };
  const first = root(s.a);
  if (first === null) return null;
  const end = s.v + s.a * first; // speed at the ground without more drag
  return root(s.a + DRAG_DOWN * 0.5 * (s.v - end)) ?? first;
}
