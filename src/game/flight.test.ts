import { describe, expect, it } from 'vitest';
import { copyFlight, landsIn, newFlight, stepFlight, TOP, TURBINES } from './flight';
import { reachIn } from './planner';
import { wants } from './pilot';

const DT = 1 / 120, T = TURBINES[0]!;
const fly = (s: ReturnType<typeof newFlight>, seconds: number, burn: (t: number) => boolean) => { for (let i = 0; i < Math.round(seconds * 120); i++) stepFlight(s, burn(i * DT), DT, T); };

describe('flight', () => {
  it('lifts her at once and stays under the roof', () => {
    const s = newFlight();
    stepFlight(s, true, DT, T);
    expect(s.left).toBe(true);
    fly(s, 0.3, () => true);
    expect(s.y).toBeGreaterThan(0.6);
    fly(s, 6, () => true);
    expect(s.y).toBeLessThanOrEqual(TOP);
    expect(s.y).toBeGreaterThan(TOP - 1.2);
    expect(Math.abs(s.v)).toBeLessThan(0.3);
  });
  it('says when she will land, to a few hundredths of a second', () => {
    const s = newFlight();
    fly(s, 1.2, () => true);
    let said: number | null = null, at = 0;
    for (let i = 0; i < 500 && !s.grounded; i++) {
      stepFlight(s, false, DT, T);
      const l = landsIn(s);
      if (said === null && l !== null && l < 0.3) { said = l; at = i; }
      if (s.grounded) expect(Math.abs((i - at) * DT - said!)).toBeLessThan(0.03);
    }
    expect(s.grounded).toBe(true);
  });
  it('reaches the heights that the planner counts on', () => {
    for (const seconds of [0.8, 1, 1.3, 1.6, 2, 2.5]) for (const [from, sign] of [[0, 1], [3, 1], [11, -1], [6, -1]] as const) {
      const to = Math.max(0, Math.min(11.4, from + sign * reachIn(seconds))), s = newFlight();
      Object.assign(s, { y: from, grounded: from === 0, speed: 12, distance: 600 });
      fly(s, 2, () => wants(s, from));
      const start = newFlight();
      copyFlight(s, start);
      for (let i = 0; i < seconds * 120; i++) stepFlight(s, wants(s, to), DT, T);
      expect(Math.abs(s.y - to), `${seconds} s from ${start.y.toFixed(1)} to ${to.toFixed(1)}: ${s.y.toFixed(1)}`).toBeLessThan(0.75);
    }
  });
});
