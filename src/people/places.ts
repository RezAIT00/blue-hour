// Where somebody may stand or walk. `at`: metres of the block, x to the right. Free of every thing on the pavement and of the raised steps
// (`node art/people/lanes.mjs`, run it again when S2 or O3 move something); awnings and lit shops are those of src/world/street. O4.
import type { BlockId } from '../contracts';

export interface Place {
  readonly who: string; readonly block: BlockId; readonly at: number; readonly x: number;
  /** 0 looks the way she flies, + turns to the left. */
  readonly yaw: number;
  /** How far someone who walks goes from there. Then they stop with both feet on the ground. */
  readonly long?: number;
  /** Turns the head after her. */
  readonly looks?: true;
  /** Behind the glass of a shop. */
  readonly inside?: true;
}
const deg = Math.PI / 180, ON = 0;
export const PLACES: readonly Place[] = [
  // Under the awnings of 9 (books), 33 (print shop), 55 (flowers) and 85 (flowers): beside the window, a rolled umbrella at the arm. They look
  // along the street, away from where she comes: no face is to be seen from nearer than 12 m (O1, 27 Dec 04:08).
  { who: 'awning', block: 'canalGrand', at: 45.6, x: -6.62, yaw: -52 * deg, looks: true },
  { who: 'awning', block: 'canalGrand', at: 126.4, x: -6.62, yaw: -62 * deg, looks: true },
  { who: 'awning', block: 'broomeSpring', at: 20.4, x: -6.62, yaw: -52 * deg, looks: true },
  { who: 'awning', block: 'broomeSpring', at: 139.4, x: -6.62, yaw: -62 * deg, looks: true },
  // Before a lit window: the books of 23-25, the print shop of 56.
  { who: 'window', block: 'canalGrand', at: 90.4, x: -6.72, yaw: 83 * deg },
  { who: 'window', block: 'broomeSpring', at: 23.4, x: 6.72, yaw: -97 * deg },
  // Orders at the counter of the café in 56: a dark shape against its lit wall, seen through two panes from the crossing (O3 found the place).
  { who: 'window', block: 'broomeSpring', at: 1.9, x: 10.9, yaw: -84 * deg, inside: true },
  // Short coat, black umbrella, away from her.
  { who: 'rain', block: 'canalGrand', at: 83, x: -5.72, yaw: ON, long: 26 },
  { who: 'rain', block: 'broomeSpring', at: 30, x: 5.72, yaw: ON, long: 34 },
  // Under umbrellas, away from her. Nobody from 88 to 104 on the right: that is where the first address is (O5).
  { who: 'grey', block: 'canalGrand', at: 117.2, x: -5.6, yaw: ON, long: 20.5 },
  { who: 'grey', block: 'broomeSpring', at: 82.6, x: 5.6, yaw: ON, long: 15.2 },
  { who: 'cream', block: 'canalGrand', at: 119, x: 5.8, yaw: ON, long: 12 },
  // From the lit corner on while she runs over the crossing.
  { who: 'cream', block: 'broomeSpring', at: 9, x: 5.8, yaw: ON, long: 17 },
  { who: 'cream', block: 'broomeSpring', at: 96, x: -5.6, yaw: ON, long: 12.8 },
];

/** Not every place on the pavement is taken in every stretch of street, and always the same ones with the same seed. */
export const isThere = (place: Place, seed: number): boolean => {
  if (place.inside) return true; // a lit shop with nobody in it looks shut
  let h = (seed ^ Math.imul(Math.round(place.at * 10) + 7, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) % 10 < 8;
};
