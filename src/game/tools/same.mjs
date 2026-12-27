// Does the game without a picture fly as the engine does? Plays flights recorded in the browser (art/courier/ticks.mjs) again and compares 24 values after every tick, to a billionth. Owner: O5.
//   node src/game/tools/same.mjs [--engine out/O4/work/ticks.json]
import fs from 'node:fs';
import { args, bundle, open } from './bundle.mjs';
const m = await import(await bundle('same')), house = await open(m), all = JSON.parse(fs.readFileSync(args.engine ?? 'out/O4/work/ticks.json', 'utf8'));
let same = 0, runs = 0, ticks = 0, most = 0;
for (const [seed, e] of Object.entries(all)) for (const [way, r] of Object.entries(e)) {
  house.start(+seed); let t = 0, first = -1, what = ''; runs++;
  const { courier: c, run: q } = house.ctx;
  for (const p of r.keys.split(',')) { const [n, k] = p.split(':'); for (let i = 0; i < +n && t < r.rows.length; i++, t++) {
    house.step(k === 'B');
    if (first >= 0) continue;
    const row = [c.position.x, c.position.y, c.position.z, c.velocity.x, c.velocity.y, c.velocity.z, c.orientation.x, c.orientation.w, c.speed, c.distance, c.altitude, c.grounded ? 1 : 0, c.modeTime, c.thrust, c.spool, c.wetness, q.score, q.tokens, q.deliveries, q.multiplier, q.timeScale, q.night, q.rain, house.events.log.filter((x) => x.type !== 'jobDone').length];
    row.forEach((v, j) => { const d = Math.abs(v - r.rows[t][j]); if (d > 1e-9 && first < 0) { first = t; what = `value ${j}: ${v} | ${r.rows[t][j]}`; } else if (first < 0) most = Math.max(most, d); });
  } }
  const hit = house.events.log.find((x) => x.type === 'hit');
  if (first < 0) { same++; ticks += t; } else console.log(`seed ${seed} ${way}: parts at tick ${first}, ${what}; hit at ${(hit?.time * 120).toFixed(0)} (${hit?.data.kind} ${hit?.data.part}) | ${r.hit}`);
}
console.log(`${same} of ${runs} the same, ${ticks} ticks, most ${most}`);
process.exit(same === runs ? 0 : 1);
