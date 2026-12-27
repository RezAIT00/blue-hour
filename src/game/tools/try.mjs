// Plays a few streets with the pilot and tells what happened. node src/game/tools/try.mjs --seeds 20 --length 3000 [--log 1]
import { args, bundle, open } from './bundle.mjs';

const m = await import(await bundle('try')), house = await open(m);
const from = Number(args.from ?? 1), count = Number(args.seeds ?? 20), length = Number(args.length ?? 3000);
if (args.careful) house.parts.game.pilot.careful = true;
if (args.quiet) house.events.keep = false;
const kinds = {}, bodies = {};
let ends = 0, tokens = 0, all = 0, hatches = 0, open_ = 0, near = 0, landed = 0;
const began = Date.now();
for (let seed = from; seed < from + count; seed++) {
  house.start(seed);
  const { courier: c, run } = house.ctx, trail = [];
  while (c.distance < length && run.phase !== 'over' && house.time < 600) { const b = house.bot(Number(args.skill ?? 1)); house.step(b); if (args.trail && house.frame % 12 === 0) trail.push(`${c.distance.toFixed(1)}m y${c.altitude.toFixed(2)} v${c.velocity.y.toFixed(1)} ${b ? 'B' : '-'}`); }
  if (args.log) for (const e of house.events.log) if (!['tokenTaken', 'burnStarted', 'burnEnded'].includes(e.type)) console.log(e.time.toFixed(2), e.type, JSON.stringify(e.data).slice(0, 220));
  const hit = house.events.log.find((e) => e.type === 'hit' && !e.data.forgiven);
  if (hit) {
    ends++;
    kinds[hit.data.kind] = (kinds[hit.data.kind] ?? 0) + 1;
    console.log(`seed ${seed}: ${hit.data.kind} ${hit.data.hazard} with ${hit.data.part} after ${c.distance.toFixed(0)} m, ${house.time.toFixed(0)} s, alt ${c.altitude.toFixed(1)}`);
    if (args.trail) { const h = house.ctx.pieces.flatMap((p) => p.hazards).filter((x) => Math.abs(x.at - c.distance) < 40); console.log(h.map((x) => `${x.kind} ${x.id} at ${x.at.toFixed(1)} y ${x.y.toFixed(1)} travel ${x.travel.toFixed(1)}`).join('; ')); console.log(trail.slice(-26).join(' | ')); }
  }
  tokens += run.tokens; hatches += run.deliveries;
  near += house.events.log.filter((e) => e.type === 'nearMiss').length;
  landed += house.events.log.filter((e) => e.type === 'landed').length;
}
const s = (Date.now() - began) / 1000;
console.log(`${count} streets of ${length} m in ${s.toFixed(1)} s (${(s / count).toFixed(2)} s each): ${ends} stopped ${JSON.stringify(kinds)}. For each street ${(tokens / count).toFixed(0)} tokens, ${(hatches / count).toFixed(1)} hatches, ${(near / count).toFixed(1)} near misses, ${(landed / count).toFixed(1)} landings`);
