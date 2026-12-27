import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import type { GameContext, HazardModel } from '../contracts';
import { Listener } from './listener';
import { newFrame } from './frame';
import { Mixer } from './mixer';

test('warning follows the drawn helmet and the posed midpoint through an origin shift', () => {
  const model: HazardModel = {
    kind: 'scaffoldPole', effect: 'solid', parts: ['rail'],
    shapes: [{ part: 0, kind: 'capsule', a: new Vector3(-2, 0, 0), b: new Vector3(4, 0, 0), radius: .1, surface: 'steel' }],
    pose(h, t, out) { out[0].makeScale(-1, 1, 1).setPosition(t, h.y, -.25); },
    closed() {},
  };
  const position = new Vector3(0, 3, -120);
  const ctx = {
    courier: { speed: 11 }, interpolated: { position, distance: 120 },
    courierVisual: { joint: (_: string, out: Vector3) => out.set(.25, 4.5, position.z-.125) },
    street: { roadHeight: () => 1 },
    pieces: [{ hazards: [{ kind: model.kind, id: 3, y: 5, x: 2, at: 135, size: 1 }] }],
    hazards: new Map([[model.kind, model]]),
  } as unknown as GameContext;
  const listener = new Listener(), { sources } = newFrame();
  listener.init(ctx.hazards);
  for (const z of [-120, 0]) {
    position.z = z;
    listener.read(sources, ctx, 1.25);
    expect(sources).toEqual([{ x: 2, y: 1.5, height: 5, ahead: 15.125, id: 3, kind: model.kind, size: 1 }]);
  }
});

test('the edge of the downwash can catch just the right wheel track', () => {
  const listener = new Listener();
  const ctx = {
    air: { downwash: { centre: new Vector3(0, 0, -51), strength: .71, radius: .53, surface: 'block' } },
    street: { ground(x: number, z: number, out: { waterDepth: number }) {
      out.waterDepth = x > 1 && z === -51 ? .01 : 0;
      return true;
    } },
  } as unknown as GameContext;
  expect(listener.water(ctx)).toBeCloseTo(.63);
  expect(listener.waterPan).toBe(1);
  ctx.air.downwash.centre.z -= 3;
  expect(listener.water(ctx)).toBe(0);
  expect(listener.waterPan).toBe(0);
});

test('hazardAhead confirms a tracking source without a second attack', () => {
  const s = { ...newFrame(), flying: true, speed: 10 };
  s.sources.push({ id: 2, kind: 'drone', ahead: 16, x: 3, y: 2, height: 4, size: 1 });
  const a = new Mixer(48000, s), b = new Mixer(48000, s);
  const l = new Float32Array(128), r = new Float32Array(128);
  const l2 = new Float32Array(128), r2 = new Float32Array(128);
  a.solo = b.solo = 'hazards';
  a.frame(s); b.frame(s);
  for (let i = 0; i < 30; i++) {
    if (i === 18) a.event({ type: 'hazardAhead', data: { kind: 'drone', hazard: 2, inSeconds: 1.5, position: new Vector3() } });
    a.process(l,r); b.process(l2,r2);
  }
  expect(l).toEqual(l2);
  expect(r).toEqual(r2);
  expect(Math.max(...r)).toBeGreaterThan(Math.max(...l));
});
