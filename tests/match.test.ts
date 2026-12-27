import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { GameContext, ShotSpec } from '../src/contracts';
import { placeShotCamera } from '../src/core/shots';
import shots from '../tools/critic/match.json';
import controls from '../tools/critic/controls.json';

// Independent cross-check of solve.py with the game's own projection, including
// portrait-to-landscape crop, roll, and the offset between block and run origins.
type Line = [string, number, number[], number[][], number];
describe('Greene Street cameras', () => {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.05, 500);
  const player = { position: new Vector3(0, 2, -13), orientation: new Quaternion(), distance: 13 };
  const ctx = { pieces: [{ startDistance: -20, block: 'canalGrand' }], street: { roadHeight: () => 0 } } as unknown as Pick<GameContext, 'pieces' | 'street'>;
  for (const s of shots) {
    it(s.name + ' projects measured lines in the registered crop', () => {
      const c = controls[s.name as keyof typeof controls];
      expect(s.space).toBe('block');
      expect(s.empty).toBe(true);
      placeShotCamera(camera, s as unknown as ShotSpec, player, ctx);
      const uv = ([x, y, at]: number[]) => {
        const p = new Vector3(x, y, 20 - at).project(camera);
        return [960 * (p.x + 1), 540 * (1 - p.y) + c.top];
      };
      const errors = (c.lines as Line[]).flatMap(([, axis, xyz, observed]) => {
        const [ax, ay] = uv(xyz);
        const [bx, by] = uv(xyz.map((v, i) => v + Number(i === axis)));
        return observed.map(([x, y]) =>
          ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay));
      });
      const rms = Math.hypot(...errors) / Math.sqrt(errors.length);
      expect(errors.length).toBeGreaterThan(8);
      // Check the saved solution, not whether the rendered architecture passes.
      expect(rms).toBeCloseTo(c.rmsPx, 1);
    });
  }
});
