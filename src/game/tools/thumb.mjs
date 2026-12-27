// Is the street fair to a hand? The bot with the thumb of a person: every press comes late and lasts at least a tenth of a second, so she wavers by a metre, and it keeps more away from things.
//   node src/game/tools/thumb.mjs [--late 0.12,0.14,0.18 --runs 60 --space 0.7 --skill 1 --from 5001 --turbine 0 --workers 6 --all 1]
//   node src/game/tools/thumb.mjs --novice 1.7      somebody in a first flight: sees one thing at a time, so many seconds ahead, misjudges its middle by up to 0.7 m and plans nothing
//   --behind 0     flights behind her: 0 to 2 gentle, 3 to 5 the bridge, from 6 on everybody's street
// 0.12 plays as somebody who has played for an hour, 0.18 as somebody with a phone in a bus: half of those must reach 30 s.
import { fork } from 'node:child_process';
import { args, bundle, open } from './bundle.mjs';

/** Knows nothing of the pilot: looks for the wide gap of the next thing, holds below its middle, lets go above it. */
function novice(house, seed, sight) {
  const { courier: c, hazards, pieces } = house.ctx, band = { low: 0, high: 0 }, errors = new Map();
  let state = seed * 2654435761 >>> 0;
  const dice = () => { state = (Math.imul(state ^ (state >>> 15), 2246822519) + 1) >>> 0; return state / 4294967296; };
  return () => {
    const reach = c.distance + sight * Math.max(c.speed, 6), shut = [];
    let next = null;
    for (const p of pieces) for (const h of p.hazards) if (h.at > c.distance - 0.6 && h.at < reach && hazards.get(h.kind)?.effect !== 'lift' && (!next || h.at < next.at)) next = h;
    let goal = 3.5;
    if (next) {
      // What stands together with it closes the street too.
      for (const p of pieces) for (const h of p.hazards) if (Math.abs(h.at - next.at) < 1.5 && hazards.get(h.kind)?.effect !== 'lift') { hazards.get(h.kind).closed(h, house.time, band); shut.push([band.low, band.high]); }
      shut.sort((a, b) => a[0] - b[0]);
      let low = 0, best = 0;
      goal = 0;
      for (const [a, b] of [...shut, [13, 13]]) {
        const room = Math.min(a, 13) - low;
        if (room > 2.2) { const middle = low + Math.min(room / 2, 2.6), worth = 1 / (1 + Math.abs(middle - c.altitude - 0.9)); if (worth > best) { best = worth; goal = middle - 0.9; } }
        low = Math.max(low, b);
      }
      if (!errors.has(next.id)) errors.set(next.id, (dice() - 0.5) * 1.4);
      goal += errors.get(next.id);
    } else for (const p of pieces) for (const o of p.tokens) if (!o.taken && o.at > c.distance && o.at < reach) { goal = o.y - 0.9; break; }
    return c.altitude + c.velocity.y * 0.3 < goal;
  };
}
if (process.send) process.once('message', async ({ url, jobs, space, skill, turbine, first, runs }) => {
  const m = await import(url), house = await open(m), { courier: c, run } = house.ctx, rows = [];
  house.parts.game.pilot.space = space;
  house.parts.game.pilot.ease = 1.5; // it aims for the middle of a gap, as people do
  if (turbine) house.forced.turbine = turbine;
  house.forced.runs = runs;
  for (const { seed, late } of jobs) {
    house.start(seed); house.events.log.length = 0;
    const q = Array(Math.round(late * 120)).fill(false);
    let b = false, held = 99, three = 0;
    const hand = first ? novice(house, seed, first) : () => house.bot(skill);
    while (house.time < 240 && run.phase !== 'over') {
      q.push(hand());
      const want = q.shift();
      if (want !== b && held >= 12) { b = want; held = 0; }
      held++;
      house.step(b);
      if (!three && run.tokens >= 3) three = house.time;
    }
    const h = house.events.log.findLast((e) => e.type === 'hit' && !e.data.forgiven);
    rows.push({ seed, late, kind: h?.data.kind ?? null, metres: c.distance, seconds: house.time, windows: run.deliveries, tokens: run.tokens, three });
  }
  process.send(rows, () => process.exit(0));
});
else {
  const lates = String(args.late ?? '0.12,0.14,0.18').split(',').map(Number), runs = Number(args.runs ?? 60), first = Number(args.from ?? 5001), space = Number(args.space ?? 0.7), skill = Number(args.skill ?? 1), url = await bundle('thumb');
  const jobs = lates.flatMap((late) => Array.from({ length: runs }, (_, i) => ({ seed: first + i, late }))), workers = Math.min(8, Number(args.workers ?? 6)), rows = [];
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((ok, no) => {
    const child = fork(import.meta.filename, process.argv.slice(2), { windowsHide: true });
    child.on('message', (r) => rows.push(...r));
    child.on('exit', (code) => (code === 0 ? ok() : no(new Error(`worker ended with ${code}`))));
    child.send({ url, space, skill, first: args.novice ? Number(args.novice) : 0, runs: Number(args.behind ?? 6), turbine: Number(args.turbine ?? 0), jobs: jobs.filter((_, i) => i % workers === w) });
  })));
  const mid = (a, p = 0.5) => a.toSorted((x, y) => x - y)[Math.floor(p * (a.length - 1))];
  for (const late of lates) {
    const list = rows.filter((r) => r.late === late), t = list.map((r) => r.seconds), past = (s) => `${Math.round((100 * t.filter((x) => x >= s).length) / t.length)} %`, ends = {};
    for (const r of list) if (r.kind) ends[r.kind] = (ends[r.kind] ?? 0) + 1;
    console.log(`${late} s late, ${space} m room: past 12 s ${past(12)}, 20 s ${past(20)}, 30 s ${past(30)}, 45 s ${past(45)}, 60 s ${past(60)}; middle ${mid(t).toFixed(0)} s, ${mid(list.map((r) => r.metres)).toFixed(0)} m (a quarter under ${mid(t, 0.25).toFixed(0)}, over ${mid(t, 0.75).toFixed(0)} s), ${mid(list.map((r) => r.windows))} deliveries, three checks after ${mid(list.map((r) => r.three)).toFixed(1)} s`);
    console.log(`  by ${JSON.stringify(ends)}; at ${list.filter((r) => r.kind).map((r) => Math.round(r.metres)).toSorted((x, y) => x - y).slice(0, args.all ? 999 : 30).join(' ')}`);
  }
}
