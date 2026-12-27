// Finds a run whose first seconds show everything: a climb, a heavy fall, a skim, steps on the road, a pair to go between, a hatch. node src/game/tools/scene.mjs --seeds 400 --until 21
import { args, bundle, open } from './bundle.mjs';
const m = await import(await bundle('scene')), house = await open(m), until = Number(args.until ?? 21), out = [];
for (let seed = 1; seed <= Number(args.seeds ?? 300); seed++) {
  house.start(seed);
  const { courier: c, run } = house.ctx;
  let skim = 0, steps = 0, high = 0, fall = 0, both = 0;
  while (house.time < until && run.phase !== 'over') {
    house.step(house.bot());
    if (!c.grounded && c.altitude < 0.7) skim += 1 / 120;
    if (c.grounded && c.distance > 12) steps += 1 / 120;
    high = Math.max(high, c.altitude);
    fall = Math.min(fall, c.velocity.y);
  }
  if (run.phase === 'over') continue;
  const all = [...new Map(house.events.log.filter((e) => e.type === 'hazardAhead').map((e) => [e.data.hazard, e])).values()];
  for (let i = 1; i < all.length; i++) if (Math.abs(all[i].time - all[i - 1].time) < 0.1) { const k = [all[i].data.kind, all[i - 1].data.kind].sort().join(); both += k === 'drone,hoist' ? 2 : 0.7; }
  const near = house.events.log.filter((e) => e.type === 'nearMiss').length, hatch = run.deliveries, kinds = new Set(all.map((e) => e.data.kind)).size, land = house.events.log.filter((e) => e.type === 'landed').length;
  out.push({ seed, score: Math.min(skim, 1.5) + Math.min(steps, 1.6) + high / 8 + -fall / 9 + Math.min(both, 3) + Math.min(near, 4) * 0.25 + Math.min(hatch, 3) * 0.5 + kinds * 0.4, skim: skim.toFixed(1), steps: steps.toFixed(1), high: high.toFixed(1), fall: fall.toFixed(1), both, near, hatch, land, kinds: [...new Set(all.map((e) => e.data.kind))].join() });
}
out.sort((a, b) => b.score - a.score);
for (const o of out.slice(0, 8)) console.log(JSON.stringify(o));
