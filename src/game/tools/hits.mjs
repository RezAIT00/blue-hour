// Lets her run into everything, at every speed, and measures how deep any part of her ever gets into anything. Limit of the contract: 3 cm.
//   node src/game/tools/hits.mjs --hits 500 --workers 3 [--from 1] [--only 120,109]
import { fork } from 'node:child_process';
import { args, bundle, open } from './bundle.mjs';

if (process.send) process.once('message', async ({ url, seeds }) => {
  const m = await import(url), house = await open(m), { ctx } = house, { courier: c, run } = house.parts.game, s = m.newPlaced(), rows = [];
  let poses = null;
  for (const seed of seeds) {
    house.start(seed);
    poses ??= Array.from({ length: 24 }, () => ctx.pieces[0].entry.clone());
    const blind = 30 + (seed * 37) % (seed % 4 ? 500 : 2600), row = { seed, deep: 0, what: '', kind: '', part: '', speed: 0, slow: 0, jump: 0 };
    let after = 0, last = null, was = 20;
    while (c.mode !== 'down' && house.time < 400) {
      house.step(house.bot(c.distance < blind ? 1 : 0));
      if (run.phase !== 'over') continue;
      if (after++ === 0) { const e = house.events.log.findLast((x) => x.type === 'hit'); Object.assign(row, { kind: e.data.kind, part: e.data.part, speed: e.data.speed, at: c.distance, height: c.altitude }); }
      const now = c.position.clone();
      if (last && last.distanceTo(now) < 5) row.jump = Math.max(row.jump, last.distanceTo(now) - Math.max(was, c.velocity.length()) / 120); // farther than she flies: a pop
      was = c.velocity.length();
      last = now;
      for (const p of ctx.pieces) for (const k of p.hazards) if (Math.abs(k.at - c.distance) < 14) {
        const model = ctx.hazards.get(k.kind);
        if (model.effect !== 'solid' || m.fallen(k)) continue;
        model.pose(k, house.time, poses);
        for (const shape of model.shapes) {
          m.placeShape(shape, poses[shape.part], k.x, ctx.street.roadHeight(k.at), c.position.z + c.distance - k.at, s);
          for (const b of ctx.courierVisual.body) {
            const g = m.gap(b.a.x, b.a.y, b.a.z, b.b.x, b.b.y, b.b.z, b.radius, s);
            if (g < row.deep) { row.deep = g; row.what = `${b.part} in ${k.kind}, ${(after / 120).toFixed(2)} s after`; }
          }
        }
      }
    }
    row.slow = after / 120;
    rows.push(row);
  }
  process.send(rows, () => process.exit(0));
});
else {
  const only = args.only ? String(args.only).split(',').map(Number) : null, count = only?.length ?? Number(args.hits ?? 500), first = Number(args.from ?? 1), workers = Math.min(8, Number(args.workers ?? 3), count), url = await bundle('hits'), rows = [], began = Date.now();
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((ok, no) => {
    const child = fork(import.meta.filename, process.argv.slice(2), { windowsHide: true });
    child.on('message', (r) => rows.push(...r));
    child.on('exit', (code) => (code === 0 ? ok() : no(new Error(`ended with ${code}`))));
    child.send({ url, seeds: (only ?? Array.from({ length: count }, (_, i) => first + i)).filter((_, i) => i % workers === w) });
  })));
  const by = Map.groupBy(rows, (r) => r.kind), bad = rows.filter((r) => r.deep < -0.03);
  for (const [kind, r] of by) console.log(`${kind.padEnd(14)} ${String(r.length).padStart(4)} hits, ${Math.min(...r.map((x) => x.speed)).toFixed(0)} to ${Math.max(...r.map((x) => x.speed)).toFixed(0)} m/s against it, deepest ${(-100 * Math.min(...r.map((x) => x.deep))).toFixed(1)} cm, at rest after ${Math.max(...r.map((x) => x.slow)).toFixed(1)} s at most, longest pop ${(100 * Math.max(...r.map((x) => x.jump))).toFixed(0)} cm`);
  console.log(`${rows.length} hits, ${bad.length} deeper than 3 cm, ${((Date.now() - began) / 1000).toFixed(0)} s`);
  for (const r of bad.sort((a, b) => a.deep - b.deep).slice(0, 10)) console.log(`  seed ${r.seed}: ${(-100 * r.deep).toFixed(1)} cm, ${r.what}; hit ${r.kind} with ${r.part} at ${r.speed.toFixed(1)} m/s, ${r.height.toFixed(1)} m up`);
  console.log(`  pops, farther in a step than she flies: ${rows.filter((r) => r.jump > 0.06).length} over 6 cm, ${rows.sort((a, b) => b.jump - a.jump).slice(0, 5).map((r) => `seed ${r.seed} ${(100 * r.jump).toFixed(0)} cm (${r.kind})`).join(', ')}`);
  process.exitCode = bad.length ? 1 : 0;
}
