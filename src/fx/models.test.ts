import { Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { HazardSpec } from '../contracts';
import { pigeons, steam } from './models';

for (const model of [steam, pigeons]) {
  it(model.kind + ' publishes the same limits that move with the shape', () => {
    const s: HazardSpec = { id: 3, x: 0, y: 1.8, kind: model.kind, at: 50, size: 1.1, travel: 0.33, phase: 0.3, period: 4, seed: 3, side: 'right' };
    const pose = [new Matrix4()], limits = { low: -1, high: -1 }, shape = model.shapes[0]!;
    expect(model.effect).toBe(model === steam ? 'lift' : 'graze');
    expect(model.parts).toHaveLength(1);
    const y = (sign: number) => new Vector3(0, sign * shape.b.y, 0).add(shape.a).applyMatrix4(pose[0]!).y;
    for (const time of [0, 3, 117.25, 21, 0, -1.6, 1.4]) {
      model.pose(s, time, pose);
      model.closed(s, time, limits);
      expect(y(-1)).toBeCloseTo(limits.low);
      expect(y(1)).toBeCloseTo(limits.high);
      expect(limits.low).toBeGreaterThan(0);
      const fixed = pose[0]!.clone();
      model.pose(s, time + s.period, pose);
      pose[0]!.elements.forEach((n, i) => expect(n).toBeCloseTo(fixed.elements[i]!));
    }
  });
}
