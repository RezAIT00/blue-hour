import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { photo } from '../camera/photo';
import type { HazardKind, HazardModel, HazardSpec } from '../contracts';
import * as grey from '../core/grey';
import { steam } from '../fx/models';
import { House } from './house';
import { create } from './index';
import { Planner } from './planner';
import { gap, newPlaced, placeShape } from './shapes';

const house = () => new House({ game: create(), courier: grey.courier(), street: grey.street(), worlds: [grey.machines(), { ...grey.world('fx'), hazards: [steam] }] }).init();

describe('a shift', () => {
  it('shows everything new alone first, and steam only in the night', async () => {
    const h = await house(), kinds = new Set<HazardKind>();
    for (let seed = 1; seed <= 30; seed++) {
      const plan = new Planner(seed, h.ctx.layout, h.ctx.hazards as ReadonlyMap<HazardKind, HazardModel>, { hazard: null, empty: false, block: null }), all: HazardSpec[] = [];
      let last = null;
      while (!last || last.startDistance < 2600) { last = plan.next(last); all.push(...last.hazards); }
      const met = new Set<HazardKind>();
      for (const [i, k] of all.entries()) {
        const paired = all[i - 1]?.at === k.at || all[i + 1]?.at === k.at;
        if (!met.has(k.kind) && k.at > 160) expect(paired, `seed ${seed}, first ${k.kind} at ${k.at.toFixed(0)}`).toBe(false);
        met.add(k.kind);
        kinds.add(k.kind);
        if (k.kind === 'steam') expect(k.at).toBeGreaterThan(590);
      }
    }
    expect(kinds.has('steam')).toBe(true);
  });
  it('lets steam throw her up, and the bot knows it', async () => {
    const h = await house();
    let lifts = 0;
    for (let seed = 1; seed <= 4; seed++) {
      h.start(seed);
      while (h.ctx.courier.distance < 1800 && h.ctx.run.phase !== 'over') h.step(h.bot());
      expect(h.ctx.run.phase, `seed ${seed} at ${h.ctx.courier.distance.toFixed(0)}`).toBe('flying');
      lifts += h.events.log.filter((e) => e.type === 'lifted').length;
    }
    expect(lifts).toBeGreaterThan(0);
  });
  it('brings what is near to her with the Coil, and only then', async () => {
    const h = await house(), taken = (helper: 'coil' | null) => {
      h.forced.helper = helper;
      h.forced.altitude = 3;
      h.start(3);
      while (h.time < 8) h.step(false);
      return h.ctx.run.tokens;
    };
    const without = taken(null), withIt = taken('coil');
    expect(withIt).toBeGreaterThan(without + 5);
    for (const p of h.ctx.pieces) for (const t of p.tokens) expect(Number.isFinite(t.at + t.y)).toBe(true);
  });
});

describe('photo mode', () => {
  it('begins with the picture that stands and stays out of walls, road and hazards', async () => {
    const h = await house(), { ctx } = h, c = new PerspectiveCamera(40, 16 / 9), s = newPlaced(), chest = new Vector3(), look = new Vector3(), was = new Vector3();
    for (const seconds of [3, 9, 16, 24]) {
      h.start(2);
      while (h.time < seconds) h.step(h.bot());
      const { position, distance } = ctx.courier;
      Object.assign(ctx.interpolated, { distance });
      ctx.interpolated.position.copy(position);
      ctx.courierVisual.joint('chest', chest);
      c.position.set(chest.x - 0.8, chest.y + 0.5, chest.z + 3.2);
      c.lookAt(chest.x - 0.7, chest.y + 0.1, chest.z - 6);
      c.updateMatrixWorld();
      c.getWorldDirection(was);
      photo.enter(ctx, c);
      photo.place(ctx, c, h.time);
      expect(c.getWorldDirection(look).distanceTo(was), 'the same picture').toBeLessThan(0.02);
      for (let i = 0; i < 200; i++) {
        photo.yaw = i * 2.4;
        photo.pitch = Math.sin(i * 1.7) * 1.3;
        photo.away = 1 + ((i * 7) % 50) / 10;
        photo.place(ctx, c, h.time);
        const p = c.position, road = ctx.street.roadHeight(distance + position.z - p.z);
        expect(p.distanceTo(chest)).toBeLessThan(6.6);
        expect(p.y - road).toBeGreaterThan(0.24);
        expect(Math.abs(p.x)).toBeLessThan(7.3);
        expect(photo.focus).toBeGreaterThan(0.25);
        for (const piece of ctx.pieces) for (const k of piece.hazards) {
          const model = ctx.hazards.get(k.kind)!;
          if (model.effect !== 'solid' || Math.abs(k.at - distance) > 12) continue;
          const poses = model.parts.map(() => c.matrix.clone());
          model.pose(k, h.time, poses);
          for (const shape of model.shapes) {
            placeShape(shape, poses[shape.part]!, k.x, ctx.street.roadHeight(k.at), position.z + distance - k.at, s);
            expect(gap(p.x, p.y, p.z, p.x, p.y, p.z, 0, s), `${k.kind} at ${seconds} s`).toBeGreaterThan(0.05);
          }
        }
      }
      photo.leave();
    }
  });
});
