import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Air } from './air';
import { lifetime, Trail, wallTime } from './trail';

function press(air: Air, pressure: number, water = 1) {
  air.downwash.strength = pressure;
  air.available = water;
}

describe('spray history', () => {
  it('keeps thrown drops and rings attached to the old strike after cutoff', () => {
    const air = new Air(), trail = new Trail(), offset = new Vector3();
    press(air, 0.74);
    for (let tick = 1; tick <= 120; tick++) trail.step(air, offset, tick);
    expect(trail.until).toBeCloseTo(1 + lifetime);
    expect(trail.crownUntil).toBeCloseTo(1 + wallTime);
    press(air, 0);
    for (let tick = 121; tick <= 145; tick++) trail.step(air, offset, tick);
    expect(trail.until).toBeCloseTo(1 + lifetime);
    trail.reset();
    expect(trail.until).toBeLessThan(0);
  });

  it('keeps the return wave on the stone under peak pressure through rebases and resets', () => {
    const air = new Air(), trail = air.trail, offset = new Vector3(0, 0, 12);
    air.downwash.centre.set(-1, 0, -4);
    press(air, 0.85);
    trail.step(air, offset, 3);
    air.downwash.centre.z = -5;
    press(air, 0.81);
    trail.step(air, offset, 6);
    trail.draw(offset, 0.05);
    expect(trail.ring.value.w).toBe(0);
    press(air, 0.79);
    trail.step(air, offset, 9);
    offset.z = 20;
    trail.draw(offset, 0.825);
    expect(trail.ring.value.toArray()).toEqual([-1, 4, 0.75, 0.85]);
    air.reset();
    trail.draw(offset, 0.02);
    expect(trail.ring.value.w).toBe(0);
  });

  it('never throws beads off a dry street or at the residual pressure of a 6 m pass', () => {
    const air = new Air(), trail = new Trail(), offset = new Vector3();
    press(air, 1, 0);
    trail.step(air, offset, 3);
    press(air, 0.038);
    trail.step(air, offset, 6);
    expect(trail.until).toBeLessThan(0);
    press(air, 0.24, 0.58);
    trail.step(air, offset, 9);
    expect(trail.until).toBeGreaterThan(0);
  });
});
