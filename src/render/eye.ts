// The eye of the camera: a block of dark iron and brick gets more exposure than one of white paint, slowly, on the way there. It hangs on the place alone,
// not on time or on what is in the picture, so two runs with one seed stay the same to the last dot. Measured by art/light/moments.mjs --ring.
/** Stops more or less, every `long / STOPS.length` metres of the ring, from its beginning. */
export const STOPS: number[] = [0.12, 0.12, 0.08, 0.03, -0.08, -0.2, -0.22, -0.05, 0.22, 0.34, 0.3, 0.3, 0.35, 0.3, 0.28, 0.24, 0.42, 0.5, 0.25, 0.1];

/** Times the exposure. `along`: metres on the ring, may be any number. */
export function eye(along: number, long: number): number {
  const n = STOPS.length, x = ((((along / long) % 1) + 1) % 1) * n, i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f);
  return 2 ** (STOPS[i % n]! * (1 - k) + STOPS[(i + 1) % n]! * k);
}
