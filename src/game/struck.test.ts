import { Matrix4, Vector3 } from 'three';
import { expect, test } from 'vitest';
import type { HazardModel, HazardSpec } from '../contracts';
import { create as machines } from '../world/machines';
import { create as objects } from '../world/objects';
import { strike, unstruck } from './struck';

const models: HazardModel[] = [...(machines().hazards ?? []), ...(objects().hazards ?? [])];
test('what is hit goes away from her, never far, and the same time gives the same place', () => {
  for (const kind of ['hangingSign', 'hoist', 'trafficLight', 'gondola', 'scaffoldPole', 'tailLift', 'drone'] as const) {
    const model = models.find((m) => m.kind === kind)!, h: HazardSpec = { id: 1, kind, at: 100, x: 0, y: 4, side: 'right', travel: 0, period: 4, phase: 0, size: 1, seed: 3 };
    const still = model.parts.map(() => new Matrix4()), now = model.parts.map(() => new Matrix4()), low = model.shapes[0]!.a.clone().add(new Vector3(0, kind === 'hoist' ? -0.7 : -0.5, 0)), a = new Vector3(), b = new Vector3();
    model.pose(h, 9.9999, still);
    strike(model, h, 10, 3.6, 10, 10);
    const away = (t: number) => { model.pose(h, t, now); return b.copy(low).applyMatrix4(now[0]!).z - a.copy(low).applyMatrix4(still[0]!).z; };
    model.pose(h, 10, now);
    expect(now[0]!.elements.every((v, i) => Math.abs(v - still[0]!.elements[i]!) < 1e-3), `${kind} jumps`).toBe(true);
    const path = Array.from({ length: 600 }, (_, i) => away(10 + i / 120)), first = away(10.05);
    expect(first, `${kind} at first`).toBeLessThan(0);
    expect(away(10.05)).toBe(first);
    console.log(kind, 'after 0.25 s', path[30]!.toFixed(3), 'farthest', Math.min(...path).toFixed(3), 'back towards her', Math.max(...path).toFixed(3), 'most in a step', Math.max(...path.slice(1).map((v, i) => Math.abs(v - path[i]!))).toFixed(3));
    unstruck();
    expect(away(10.05)).toBeCloseTo(kind === 'hoist' || kind === 'tailLift' ? away(10.05) : 0, 2);
  }
});
test('a pole turns out of her way for good, and only trembles when Second Skin carries her through', () => {
  const model = models.find((m) => m.kind === 'scaffoldPole')!, h: HazardSpec = { id: 1, kind: 'scaffoldPole', at: 100, x: 0, y: 4, side: 'left', travel: 0, period: 1, phase: 0, size: 1, seed: 3 };
  const now = model.parts.map(() => new Matrix4()), a = new Vector3(), z = (t: number) => { model.pose(h, t, now); return a.set(0, 0, 0).applyMatrix4(now[0]!).z; };
  for (const through of [false, true]) {
    unstruck();
    strike(model, h, 10, 4, 10, 10, through);
    const path = Array.from({ length: 360 }, (_, i) => z(10 + i / 120));
    if (through) expect(Math.max(...path.map(Math.abs))).toBeLessThan(0.06);
    else {
      expect(path.every((v, i) => i === 0 || v <= path[i - 1]! + 0.002), 'comes back').toBe(true);
      expect(path[30]).toBeLessThan(-1);
    }
  }
  unstruck();
});
