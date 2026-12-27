// How fast does she wander across the picture? The eye follows her, so she should stand still in it. Pixels of 1920 in a sixtieth of a second, over a film's inputs. No browser.
//   node src/camera/tools/steady.mjs [--seed 1 --inputs src/game/tools/film-g1.txt --until 20 --limit 5 --verbose true]
import fs from 'node:fs';
import { args, bundle, open } from '../../game/tools/bundle.mjs';
const m = await import(await bundle('steady', 'src/camera/tools/entry.mjs')), house = await open(m), { ctx } = house, c = ctx.courier;
const lens = new m.PerspectiveCamera(50, 16 / 9, 0.05, 1000), own = Object.assign(Object.create(ctx), { camera: lens }), module = m.createCamera(), v = new m.Vector3();
await module.init(own);
const keys = fs.readFileSync(args.inputs ?? 'src/game/tools/film-g1.txt', 'utf8').trim().split(',').flatMap((p) => { const [n, k] = p.split(':'); return Array(Number(n)).fill(k.includes('B')); });
house.start(Number(args.seed ?? 1));
let last = null, all = [], limit = Number(args.limit ?? 5), i = 0;
while (house.time < Number(args.until ?? 20)) {
  house.step(keys[i++] ?? false); house.step(keys[i++] ?? false);
  ctx.interpolated.position.copy(c.position); ctx.interpolated.distance = c.distance;
  module.render(own, { dt: 1 / 120, renderDt: 1 / 60, time: house.time, frame: house.frame, alpha: 0 });
  lens.updateMatrixWorld();
  v.set(c.position.x, c.position.y + 1, c.position.z).project(lens);
  const now = { t: house.time, x: v.x * 960, y: v.y * 540 };
  if (last) all.push({ t: now.t, px: Math.hypot(now.x - last.x, now.y - last.y), dx: now.x - last.x, dy: now.y - last.y, right: (v.x + 1) / 2 });
  last = now;
}
const sorted = all.map((a) => a.px).sort((a, b) => a - b), at = (p) => sorted[Math.floor(p * (sorted.length - 1))].toFixed(1);
console.log(`she moves ${at(0.5)} px in a picture, 95 of 100 ${at(0.95)}, most ${at(1)}; over ${limit}: ${all.filter((a) => a.px > limit).length} of ${all.length}`);
let open_ = null; for (const a of [...all, { px: 0, t: 99 }]) { if (a.px > limit) { open_ ??= { from: a.t, most: a }; if (a.px > open_.most.px) open_.most = a; open_.to = a.t; } else if (open_) { console.log(`  ${open_.from.toFixed(2)} to ${open_.to.toFixed(2)} s, most ${open_.most.px.toFixed(1)} (${open_.most.dx.toFixed(1)}, ${open_.most.dy.toFixed(1)})`); open_ = null; } }
