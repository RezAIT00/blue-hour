// Proves that every street has a way through: the bot flies it with the button only, in the real rules, with everybody's real shapes. What it did is the proof.
//   node src/game/tools/streets.mjs                                1,000 streets of 3 km, four processes, about a minute
//   node src/game/tools/streets.mjs --seeds 100 --from 1 --length 3000 --workers 4 [--turbine 0] [--json file]
// A street it could not fly in the first way is flown in up to five others before it counts as closed. Ends with 1 when one is closed.
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { args, bundle, open } from './bundle.mjs';

if (process.send) process.once('message', async ({ url, seeds, length, turbine }) => {
  const m = await import(url), house = await open(m), { pilot, courier: c, run } = house.parts.game, rows = [];
  house.events.keep = false;
  house.forced.turbine = turbine;
  house.forced.runs = Number(args.behind ?? 6); // the first six flights have streets of their own
  for (const seed of seeds) {
    const row = { seed, way: -1, ends: [] };
    for (let way = 0; way < 6 && row.way < 0; way++) {
      pilot.careful = way !== 1;
      house.start(seed);
      for (let i = 0; i < way * 7; i++) house.step(false); // from the second on it begins a moment later, so everything that moves stands elsewhere
      while (c.distance < length && run.phase !== 'over' && house.time < 900) house.step(house.bot());
      if (c.distance >= length) row.way = way;
      else row.ends.push({ at: +c.distance.toFixed(1), kind: house.ctx.pieces.flatMap((p) => p.hazards).find((h) => h.id === c.hit?.hazard)?.kind ?? 'street', height: +c.altitude.toFixed(1) });
    }
    row.time = +house.time.toFixed(1);
    rows.push(row);
  }
  process.send(rows, () => process.exit(0));
});
else {
  const count = Number(args.seeds ?? 1000), first = Number(args.from ?? 1), workers = Math.min(4, Number(args.workers ?? 4), count), length = Number(args.length ?? 3000), began = Date.now(), url = await bundle('streets'), rows = [];
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((ok, no) => {
    const child = fork(import.meta.filename, process.argv.slice(2), { windowsHide: true });
    child.on('message', (r) => rows.push(...r));
    child.on('exit', (code) => (code === 0 ? ok() : no(new Error(`process ${w} ended with ${code}`))));
    child.send({ url, length, turbine: Number(args.turbine ?? 0), seeds: Array.from({ length: count }, (_, i) => first + i).filter((_, i) => i % workers === w) });
  })));
  rows.sort((a, b) => a.seed - b.seed);
  const closed = rows.filter((r) => r.way < 0), later = rows.filter((r) => r.way > 0);
  console.log(`${rows.length} streets of ${length} m: ${rows.length - closed.length} have a way through, ${closed.length} not proven, in ${((Date.now() - began) / 1000).toFixed(0)} s. ${later.length} needed another try${later.length ? ` (${later.slice(0, 6).map((r) => `${r.seed}: ${r.ends[0].kind} at ${r.ends[0].at} m`).join(', ')})` : ''}`);
  for (const r of closed.slice(0, 12)) console.log(`  seed ${r.seed}: ${r.ends.map((e) => `${e.kind} at ${e.at} m, ${e.height} m up`).join('; ')}`);
  if (args.json) { fs.mkdirSync(path.dirname(path.resolve(args.json)), { recursive: true }); fs.writeFileSync(path.resolve(args.json), JSON.stringify(rows)); }
  process.exitCode = closed.length ? 1 : 0;
}
