import { describe, expect, it } from 'vitest';
import type { BodyCapsule } from '../contracts';
import * as grey from '../core/grey';
import { House } from './house';
import { create } from './index';
import { BRIDGE, GENTLE } from './planner';
import { fallen } from './struck';
import { kept, read } from './kept';
import { gap, newPlaced, placeShape, sweep, NEVER } from './shapes';
import { Matrix4, Quaternion, Vector3 } from 'three';

const house = () => new House({ game: create(), courier: grey.courier(), street: grey.street(), worlds: [grey.machines()] }).init();
const play = (h: House, seed: number, metres: number, button: () => boolean) => {
  h.start(seed);
  while (h.ctx.courier.distance < metres && h.ctx.courier.mode !== 'down' && h.time < 400) h.step(button());
};

describe('touching', () => {
  const s = newPlaced();
  const box = { kind: 'box' as const, part: 0, a: new Vector3(0, 5, 0), b: new Vector3(1, 0.5, 0.5), radius: 0, surface: 'steel' as const, turn: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2) };
  it('knows a turned box and a capsule', () => {
    placeShape(box, new Matrix4(), 0, 0, 0, s);
    expect(gap(0, 5, 2, 0, 5, 3, 0.1, s)).toBeCloseTo(0.9, 6); // turned: its long side lies along z
    expect(gap(2, 5, 0, 2, 6, 0, 0.1, s)).toBeCloseTo(1.4, 6);
    expect(gap(0, 5, 0.9, 0, 5, 3, 0.1, s)).toBeLessThan(-0.1);
    placeShape({ kind: 'capsule', part: 0, a: new Vector3(-1, 5, 0), b: new Vector3(1, 5, 0), radius: 0.05, surface: 'steel' }, new Matrix4(), 0, 0, 0, s);
    expect(gap(0, 3, 0, 0, 4.5, 0, 0.1, s)).toBeCloseTo(0.35, 6);
  });
  it('lets no thin pole slip through at 18 m/s and more', () => {
    placeShape({ kind: 'capsule', part: 0, a: new Vector3(-1, 5, 0), b: new Vector3(1, 5, 0), radius: 0.012, surface: 'steel' }, new Matrix4(), 0, 0, 0, s);
    for (let i = 0; i < 200; i++) {
      const z = 0.4 + (i / 200) * 0.6;
      const t = sweep(0, 4.8, z, 0, 5.2, z, 0.04, 0, 0, -1.5, s);
      expect(t).not.toBe(NEVER);
      expect(z - 1.5 * t).toBeGreaterThan(0.05);
    }
  });
});

describe('a run', () => {
  it('cannot be ended in the first half-minute of the first flights, whatever the button does', async () => {
    const h = await house(), forced = h.forced as { runs?: number };
    const hands: Array<(step: number) => boolean> = [() => false, () => true, (i) => i % 70 < 35, (i) => i % 260 < 150, (i) => i % 23 < 9, (i) => Math.sin(i / 47) + Math.sin(i / 131) > 0.3];
    for (let runs = 0; runs < GENTLE; runs++) for (let seed = 1; seed <= 4; seed++) for (const hand of hands) {
      forced.runs = runs;
      h.start(seed * 97 + runs);
      // It is not empty: windows to throw at, checks to take, things to look at.
      const near = h.ctx.pieces.filter((p) => p.startDistance < 200);
      expect(near.flatMap((p) => p.hazards).length).toBeGreaterThan(2);
      expect(near.flatMap((p) => p.tokens).length).toBeGreaterThan(30);
      while (h.time < 30.5) h.step(hand(h.frame));
      expect(h.ctx.run.phase).toBe('flying');
    }
    const inLane = () => h.ctx.pieces.flatMap((p) => p.hazards).find((k) => Math.abs(k.x) < 2 && k.y < 14)!.at;
    // Then three in which the calm is shorter, then everybody's street.
    for (let runs = GENTLE; runs < BRIDGE; runs++) for (const hand of hands) {
      forced.runs = runs;
      h.start(runs * 31);
      expect(inLane()).toBeGreaterThan(150);
      while (h.time < 15) h.step(hand(h.frame));
      expect(h.ctx.run.phase).toBe('flying');
    }
    forced.runs = BRIDGE;
    h.start(98);
    expect(inLane()).toBeLessThan(100);
  }, 60000);
  it('begins gently: one gate with room for a slow thumb, nothing else in pairs before metre 330', async () => {
    const h = await house(), band = { low: 0, high: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      h.start(seed);
      const near = h.ctx.pieces.flatMap((p) => p.hazards).filter((k) => k.at < 330), pairs = near.filter((k) => near.some((o) => o !== k && Math.abs(o.at - k.at) < 3));
      expect(near[0]!.at).toBeGreaterThan(70);
      for (const k of pairs) expect(Math.abs(k.at - 158)).toBeLessThan(8);
      if (pairs.length < 2) continue;
      const [a, b] = pairs.map((k) => { h.ctx.hazards.get(k.kind)!.closed(k, 0, band); return { ...band }; }).sort((x, y) => x.low - y.low);
      expect(b!.low - a!.high).toBeGreaterThan(1.85 + 2 * 1.7); // she and 1.7 m above and below, also at the worst moment of their swing
    }
  });
  it('is the same from the same seed and button', async () => {
    const h = await house(), runs: string[] = [], keys: boolean[] = [];
    play(h, 5, 700, () => { const b = h.bot(); keys.push(b); return b; });
    const again = (without = '') => { let i = 0; play(h, 5, 700, () => keys[i++] ?? false); return JSON.stringify(h.events.log.filter((e) => e.type !== without)) + h.ctx.courier.distance; };
    for (let r = 0; r < 2; r++) {
      Object.assign(kept, read(null)); // Which jobs are open belongs to what is kept, not to the run.
      runs.push(again());
    }
    expect(runs[0]).toBe(runs[1]);
    expect(kept.done.length).toBeGreaterThan(0);
    // With jobs already paid the flight itself must not change by a hair.
    const flown = again('jobDone'), jobs = kept.done.length;
    expect(again('jobDone')).toBe(flown);
    expect(kept.done.length).toBeGreaterThanOrEqual(jobs);
    expect(h.events.log.some((e) => e.type === 'landed')).toBe(true);
  });
  it('keeps metres and claim checks when she gives up on the way or starts again before she lies still', async () => {
    const h = await house();
    Object.assign(kept, read(null));
    play(h, 5, 300, () => h.bot());
    const { tokens } = h.ctx.run, paid = kept.checks;
    expect(tokens).toBeGreaterThan(0);
    h.start(6);
    expect(kept.checks).toBe(paid + tokens);
    expect(kept.metres).toBeGreaterThanOrEqual(300);
    while (h.ctx.run.phase !== 'over' && h.time < 200) h.step(h.bot(0));
    const after = kept.checks;
    h.start(6);
    expect(kept.checks).toBe(after);
  });
  it('stops her at the surface and leaves nothing of her inside, whatever she hits', async () => {
    const h = await house(), { ctx } = h, s = newPlaced(), poses = [new Matrix4()], kinds = new Set<string>();
    let hits = 0, deepest = 0, where = '';
    for (let seed = 1; seed <= 40; seed++) {
      h.start(seed);
      let n = 0;
      while (ctx.courier.mode !== 'down' && h.time < 300) {
        // She plays well for a while and then sees nothing any more.
        h.step(h.bot(ctx.courier.distance < seed * 12 ? 1 : 0));
        if (ctx.run.phase !== 'over') continue;
        if (n++ === 0) { hits++; kinds.add(String(h.events.log.findLast((e) => e.type === 'hit')?.data['kind'])); }
        for (const p of ctx.pieces) for (const k of p.hazards) if (Math.abs(k.at - ctx.courier.distance) < 6 && !fallen(k)) {
          const model = ctx.hazards.get(k.kind)!;
          model.pose(k, h.time, poses);
          for (const shape of model.shapes) {
            placeShape(shape, poses[shape.part]!, k.x, 0, ctx.courier.position.z + ctx.courier.distance - k.at, s);
            for (const b of ctx.courierVisual.body as ReadonlyArray<BodyCapsule>) {
              const g = gap(b.a.x, b.a.y, b.a.z, b.b.x, b.b.y, b.b.z, b.radius, s);
              if (g < deepest) { deepest = g; where = `seed ${seed}, ${k.kind}, ${b.part}, ${n} steps after`; }
            }
          }
        }
      }
      expect(ctx.courier.mode, `seed ${seed}`).toBe('down');
      expect(h.events.log.filter((e) => e.type === 'runOver').length).toBe(1);
    }
    expect(hits).toBeGreaterThan(36);
    expect(kinds.size).toBeGreaterThan(2);
    expect(deepest, where).toBeGreaterThan(-0.03);
  });
  it('lets the bot through a handful of streets', async () => {
    const h = await house();
    for (let seed = 100; seed < 108; seed++) {
      play(h, seed, 1500, () => h.bot());
      expect(h.ctx.run.phase, `seed ${seed} at ${h.ctx.courier.distance.toFixed(0)} m`).toBe('flying');
    }
  });
});
