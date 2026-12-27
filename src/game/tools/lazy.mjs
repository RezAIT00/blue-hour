// How far does one get who does nothing but hold (or never presses, or keeps one height)? None of them may be a way to play.
//   node src/game/tools/lazy.mjs [--seeds 40 --from 1 --behind 0 --workers 4 --after 0]      --after 300: the bot flies the first 300 m
import { fork } from 'node:child_process';
import { args, bundle, open } from './bundle.mjs';

const at = (y) => (c) => c.altitude + c.velocity.y * 0.25 < y, ways = { hold: () => true, never: () => false, 'at 3 m': at(3), 'at 6 m': at(6), 'at 9 m': at(9), 'at 11 m': at(11), 'at 12 m': at(12) };
if (process.send) process.once('message', async ({ url, seeds, behind, after }) => {
  const m = await import(url), house = await open(m), { courier: c, run } = house.ctx, rows = [];
  house.parts.game.pilot.space = 0.7;
  house.forced.runs = behind;
  for (const seed of seeds) for (const [way, hand] of Object.entries(ways)) {
    house.start(seed); house.events.log.length = 0;
    while (house.time < 400 && run.phase !== 'over' && c.mode !== 'down') house.step(c.distance < Math.max(12, after) ? house.bot(1) : hand(c));
    rows.push({ seed, way, metres: c.distance, seconds: house.time, kind: house.events.log.findLast((e) => e.type === 'hit' && !e.data.forgiven)?.data.kind ?? 'nothing' });
  }
  process.send(rows, () => process.exit(0));
});
else {
  const n = Number(args.seeds ?? 40), from = Number(args.from ?? 1), workers = Number(args.workers ?? 4), url = await bundle('lazy'), seeds = Array.from({ length: n }, (_, i) => from + i);
  const rows = (await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((done, fail) => {
    const child = fork(import.meta.filename, process.argv.slice(2), { windowsHide: true });
    child.once('message', done); child.once('error', fail); child.once('exit', (code) => code && fail(new Error(`a worker ended with ${code}`)));
    child.send({ url, seeds: seeds.filter((_, i) => i % workers === w), behind: Number(args.behind ?? 6), after: Number(args.after ?? 0) });
  })))).flat();
  for (const way of Object.keys(ways)) {
    const own = rows.filter((r) => r.way === way).sort((a, b) => a.metres - b.metres), kinds = {};
    for (const r of own) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
    console.log(`${way.padEnd(7)} middle ${own[own.length >> 1].metres.toFixed(0)} m (${own[own.length >> 1].seconds.toFixed(0)} s), nine in ten end by ${own[Math.floor(own.length * 0.9)].metres.toFixed(0)}, farthest ${own.slice(-4).map((r) => `${r.metres.toFixed(0)} (seed ${r.seed})`).join(', ')} | ${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
}
