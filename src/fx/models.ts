import { Vector3 } from 'three';
import type { HazardModel, HazardSpec } from '../contracts';

const phase = (s: HazardSpec, t: number) =>
  s.travel * Math.sin(2 * Math.PI * (s.phase + (s.period > 0 ? t / s.period : 0)));

// A rounded box keeps the column broad down to the cover when stretched.
// The band used by the pilot is exactly the vertical extent of the box.
const height = (s: HazardSpec, t: number) => Math.max(0.3, 2 * s.y + phase(s, t));
export const steam: HazardModel = {
  kind: 'steam', effect: 'lift', parts: ['column'],
  shapes: [{ kind: 'box', part: 0, a: new Vector3(), b: new Vector3(0.53, 0.5, 0.53), radius: 0.37, surface: 'ironPlate' }],
  pose(s, t, out) {
    const h = height(s, t);
    out[0]!.makeScale(s.size, h - 0.06, s.size).setPosition(0, h / 2, 0);
  },
  closed(s, t, out) {
    out.low = 0.03;
    out.high = height(s, t) - 0.03;
  },
};

const mid = (s: HazardSpec, t: number) => Math.max(0.46 * s.size, s.y + phase(s, t));
const half = 0.42;
export const pigeons: HazardModel = {
  kind: 'pigeons', effect: 'graze', parts: ['flock'],
  shapes: [{ kind: 'box', part: 0, a: new Vector3(), b: new Vector3(1.17, half, 0.67), radius: 0.28, surface: 'body' }],
  pose(s, t, out) {
    out[0]!.makeScale(s.size, s.size, s.size).setPosition(0, mid(s, t), 0);
  },
  closed(s, t, out) {
    const y = mid(s, t);
    out.low = y - half * s.size;
    out.high = y + half * s.size;
  },
};
