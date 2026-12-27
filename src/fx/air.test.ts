import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { renderGroup, vec3 } from 'three/tsl';
import type { GameContext, GroundHit } from '../contracts';
import { Air } from './air';

function drive(air: Air, altitude: number, thrust = 1, found = true, depth = 0, wetness = 1) {
  const position = new Vector3(0, 2 + altitude, -13);
  const ctx = {
    courier: { position, speed: 0, surface: 'block', altitude, thrust, burning:thrust>0 }, forced: { empty: false },
    courierVisual: {
      nozzle(_side: string, p: Vector3, d: Vector3) {
        p.copy(position).add(new Vector3(0, 1, 0.24));
        d.set(0, -1, 0.16).normalize();
      },
    }, interpolated: { position },
    street: {
      ground(_x: number, _z: number, out: GroundHit) {
        Object.assign(out, { height: 2, surface: depth > 0 ? 'puddle' : 'asphalt', wetness, waterDepth: depth });
        return found;
      },
    },
  } as unknown as GameContext;
  air.step(ctx, 1.2);
  air.draw(ctx, 1.2);
  return air.downwash;
}

it('widens the stream as it falls and turns it along the surface without a singularity', () => {
  const a = new Air(), out = new Vector3();
  const { centre, radius } = drive(a, 1);
  const read = (x: number, y: number) => a.velocityAt(x, centre.y + y, centre.z - 0.16 * y, out).sub(a.wind);
  expect(read(0, 0).length()).toBe(0);
  expect(read(0, 2).y).toBeLessThan(-55);
  const near = read(0.35, 1.98).y / read(0, 1.98).y;
  expect(read(0.35, 0.3).y / read(0, 0.3).y).toBeGreaterThan(near);
  expect(read(-radius, 0).x).toBeCloseTo(-read(radius, 0).x);
  expect(read(radius, 0).x).toBeGreaterThan(read(radius * 2, 0).x);
  expect(read(radius * 2, 0).x).toBeGreaterThan(read(radius * 4, 0).x);
  expect(read(radius * 3, 0).x).toBeGreaterThan(read(radius * 3, 1.5).x);
  expect(a.velocity(vec3(0)).isNode && a.ripple(vec3(0)).isNode).toBe(true);
});

it('follows height and ground query, with a weak ripple at six metres', () => {
  const a = new Air();
  expect(drive(a, 0).strength).toBe(1);
  const small = drive(a, 1).radius;
  expect(a.downwash.strength).toBeGreaterThan(0.65);
  expect(drive(a, 3).radius).toBeGreaterThan(small);
  expect(a.downwash.strength).toBeLessThan(0.28);
  expect(drive(a, 6).strength).toBeGreaterThan(0);
  expect(a.downwash.strength).toBeLessThan(0.05);
  expect(drive(a, 9).strength).toBe(0);
  expect(drive(a, 1, 0).strength).toBe(0);
  expect(drive(a, 1, 1, false).strength).toBe(0);
  expect(a.water.value.z).toBe(0);
  drive(a, 1, 1, true, 0, 0);
  expect(a.water.value.z).toBe(0);
  drive(a, 1, 1, true, 0.013);
  expect(a.downwash.centre.y).toBe(2.013);
  expect(a.downwash.surface).toBe('puddle');
  expect(a.water.value.z).toBe(1);
});

it('moves with the origin and produces the same field after a reset', () => {
  const air = new Air(), out = new Vector3();
  drive(air, 1);
  const sample = air.velocityAt(0.3, 2.62, -12.6, out).clone();
  air.shift(new Vector3(0, -8, 400));
  expect(air.velocityAt(0.3, -5.38, 387.4, out).distanceTo(sample)).toBeLessThan(1e-8);
  air.reset();
  drive(air, 1);
  expect(air.velocityAt(0.3, 2.62, -12.6, out)).toEqual(sample);
});

it('follows both gimballed nozzles and merges the two peaks farther down', () => {
  const a = new Air(), out = new Vector3();
  let angle = 0.2;
  const ctx = {
    courier: { position: new Vector3(0, 1, 0), speed: 0, altitude: 1, thrust: 1 },
    forced: { empty: false }, courierVisual: {
      nozzle(side: string, p: Vector3, d: Vector3) {
        p.set(side === 'left' ? -0.2 : 0.2, 1.9, 0.25);
        d.set(0, -1, angle).normalize();
      },
    },
    street: { ground: () => true },
  } as unknown as GameContext;
  a.step(ctx, 2);
  expect(a.downwash.centre.x).toBeCloseTo(0);
  expect(a.downwash.centre.z).toBeCloseTo(0.25 + 1.9 * 0.2);
  const before = a.velocityAt(0, 1.8, 0.27, out).clone();
  expect(a.velocityAt(-0.2, 1.8, 0.27, out).y).toBeLessThan(2 * before.y);
  expect(a.velocityAt(0.2, 1.8, 0.27, out).y).toBeLessThan(2 * before.y);
  const merged = a.velocityAt(0, 0.45, 0.54, out).y;
  expect(merged).toBeLessThan(a.velocityAt(0.2, 0.45, 0.54, out).y);
  angle = -0.1;
  a.step(ctx, 2);
  expect(a.downwash.centre.z).toBeCloseTo(0.25 - 1.9 * 0.1);
});

it('catches a wheel track on just one side without changing the surface under the jet', () => {
  const air = new Air(), position = new Vector3(0, 1, -10);
  let side = 1;
  const ctx = {
    courier: { position, speed: 10, altitude: 1, thrust: 1 }, forced: { empty: false },
    courierVisual: {
      nozzle(_side: string, p: Vector3, d: Vector3) { p.set(0, 2, -9.9); d.set(0, -1, 0); },
    },
    street: {
      ground(x: number, _z: number, out: GroundHit) {
        const track = side * x > 1.1;
        Object.assign(out, { height: 0, wetness: 0, waterDepth: track ? 0.01 : 0, surface: track ? 'puddle' : 'block' });
        return true;
      },
    },
  } as unknown as GameContext;
  for (side of [1, -1, 0]) {
    air.step(ctx, 1);
    expect(air.downwash.surface).toBe('block');
    expect(air.available).toBe(0);
    expect(air.tracks.value.x).toBe(Number(side < 0));
    expect(air.tracks.value.y).toBe(Number(side > 0));
    expect(air.wettest).toBe(Math.abs(side));
  }
});

it('peels water away, refills in place after cutoff and resets the shared uniforms', () => {
  const a = new Air();
  for (let i = 0; i < 48; i++) drive(a, 0.3, 1, true, 0.012);
  for (const item of [a.footprint, a.cavity, a.tracks, a.water]) expect(item.groupNode).toBe(renderGroup);
  expect(a.opening(vec3(0)).isNode).toBe(true);
  expect(a.runoff(vec3(0), vec3(1, 0, 0)).isNode).toBe(true);
  const hole = a.cavity.value;
  expect(hole.w).toBeGreaterThan(0.95);
  const z = hole.y;
  a.shift(new Vector3(0, 0, 420));
  drive(a, 1, 0);
  expect(hole.y).toBeCloseTo(z + 420);
  expect(hole.w).toBeGreaterThan(0.7);
  for (let i = 0; i < 55; i++) drive(a, 1, 0);
  expect(hole.w).toBeLessThan(0.02);
  a.reset();
  expect(hole.w).toBe(0);
  for (let i = 0; i < 20; i++) drive(a, 6);
  expect(hole.w).toBe(0);
});

it('reports the same nozzle heat on a second run, independent of presentation', () => {
  const a = new Air();
  for(let run=0;run<2;run++) {
    expect(a.nozzleHeat).toBe(0);
    for(let i=0;i<120;i++) drive(a,2);
    const first = 1 - Math.exp(-1 / 0.66);
    expect(a.nozzleHeat).toBeCloseTo(first,9);
    for(let i=0;i<120;i++) drive(a,2,0);
    expect(a.nozzleHeat).toBeCloseTo(first * Math.exp(-1 / 0.78),9);
    a.reset();
  }
});
