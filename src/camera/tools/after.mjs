// After a hit, without a picture: how the lens runs on, turns and how near it comes to what she hit.  node src/camera/tools/after.mjs 1,2,3 [verbose]
import { bundle, open } from '../../game/tools/bundle.mjs';
const m = await import(await bundle('after', 'src/camera/tools/entry.mjs')), house = await open(m), { ctx } = house, c = ctx.courier, D = 180 / Math.PI;
const lens = new m.PerspectiveCamera(50, 16 / 9, 0.05, 1000), own = Object.assign(Object.create(ctx), { camera: lens }), module = m.createCamera(); await module.init(own);
const S = m.newPlaced(); let poses;
const near = () => { poses ??= Array.from({ length: 24 }, () => new m.Matrix4()); let g = 99; const e = lens.position; for (const p of ctx.pieces) { for (const k of p.hazards) if (Math.abs(k.at - c.distance) < 20) { const model = ctx.hazards.get(k.kind); if (model.effect !== 'solid') continue; model.pose(k, house.time, poses); for (const shape of model.shapes) { m.placeShape(shape, poses[shape.part], k.x, ctx.street.roadHeight(k.at), c.position.z + c.distance - k.at, S); g = Math.min(g, m.gap(e.x, e.y, e.z, e.x, e.y, e.z, 0, S)); } } } return g; };
const gaps = [];
let worst = { stop: 0, turn: 0, side: 0, cut: 0 };
for (const seed of process.argv[2].split(',').map(Number)) { house.start(seed); const blind = 30 + (seed * 37) % 500; let a, b, after = 0; const lines = [];
  while (after < 90 && house.time < 200) { for (let k = 0; k < 2; k++) house.step(house.bot(c.distance < blind ? 1 : 0)); if (ctx.run.phase === 'over') after++; ctx.interpolated.position.copy(c.position); ctx.interpolated.distance = c.distance;
    module.render(own, { dt: 1 / 120, renderDt: 1 / 60, time: house.time, frame: house.frame, alpha: 0 });
    const s = c.distance + c.position.z - lens.position.z, now = { s, x: lens.position.x, h: lens.position.y - ctx.street.roadHeight(s), q: lens.quaternion.clone(), back: c.distance - s };
    if (a) { now.ds = now.s - a.s; now.turn = now.q.angleTo(a.q) * D; now.dx = now.x - a.x; now.dh = now.h - a.h; if (after > 0 && a.ds !== undefined) { const v = new m.Vector3(), head = v.copy(c.position).setY(c.position.y + 1.6).project(lens).y; const cut = Math.max(0, Math.abs(head) - 1, Math.abs(v.x) - 1) * 50; worst.across = Math.max(worst.across ?? 0, v.x);
      worst.stop = Math.max(worst.stop, Math.abs(now.ds - a.ds) * 100); worst.turn = Math.max(worst.turn, now.turn); worst.side = Math.max(worst.side, Math.abs(now.dx) * 100); worst.cut = Math.max(worst.cut, cut); const g = near(); if (!(gaps[seed] < g)) gaps[seed] = g;
      if (process.argv[3] && after < 40) console.log(`${(after / 60).toFixed(2)} along ${(now.ds * 100).toFixed(1)} side ${(now.dx * 100).toFixed(1)} up ${(now.dh * 100).toFixed(1)} back ${now.back.toFixed(2)} turn ${now.turn.toFixed(2)} she ${c.altitude.toFixed(2)}`); } }
    a = now; }
  if (process.argv[3]) console.log(seed, c.hit?.hazard, 'end'); }
console.log(JSON.stringify(worst, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v));
console.log('nearest to a hazard', gaps.map((g, i) => [i, g]).filter((v) => v).sort((p, q) => p[1] - q[1]).slice(0, 6).map(([i, g]) => `${i}: ${g.toFixed(2)}`).join(', '));
