// The same seed and the same keys: is it the same flight everywhere? O4. Without a picture and without the queue:
// node art/courier/same.mjs [--seeds 1,2,57] [--engine file.json]
// Flies every seed with a pilot in the headless game set up like the engine, writes the keys down and gives them to other set-ups. Says the first tick that differs and in what.
// `--engine`: states of the real engine (art/courier/ticks.mjs, that one through the queue), compared the same way.
import fs from 'node:fs';
import path from 'node:path';
import { house, NAMES, state } from './headless.mjs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; }, root = path.resolve(import.meta.dirname, '../..');
const seeds = arg('seeds', '') ? arg('seeds').split(',').map(Number) : Array.from({ length: 60 }, (_, i) => i + 1);
export const keysOf = (h, seed) => { // the pilot of crash.mjs: sees everything for a while, then nothing
  h.start(seed); const c = h.ctx.courier, keys = [], blind = 30 + (seed * 37) % 160, feet = seed % 4 === 0; let after = 0;
  while (h.time < 400 && after < 216) { const b = h.ctx.run.phase !== 'over' && !(feet && c.distance > blind) && h.bot(c.distance < blind ? 1 : 0); if (keys.at(-1)?.[1] === b) keys.at(-1)[0]++; else keys.push([1, b]); h.step(b); if (h.ctx.run.phase === 'over') after++; }
  return keys.map(([n, b]) => `${n}:${b ? 'B' : ''}`).join();
};
// Jobs of the workshop are done once and then never again: `jobDone` depends on what the player did before, not on seed and keys.
const flown = (log) => { while (seen.at < log.length) if (log[seen.at++].type !== 'jobDone') seen.n++; return seen.n; }, seen = { at: 0, n: 0 };
const fly = (h, seed, keys) => {
  const rows = []; h.start(seed); seen.at = seen.n = 0;
  for (const p of keys.split(',')) { const [n, k] = p.split(':'); for (let i = 0; i < +n; i++) { h.step(k === 'B'); rows.push(state(h.ctx, flown(h.events.log))); } }
  const hit = h.events.log.find((e) => e.type === 'hit'); return { rows, hit: hit ? `${hit.data.kind} ${hit.data.part} ${hit.time.toFixed(3)} s` : 'no hit', street: h.ctx.pieces.flatMap((p) => p.hazards.map((z) => `${z.kind}@${z.at.toFixed(2)}`)).join(' ') };
};
// `near`: two JavaScript engines round Math.exp and its like differently in the last digit, so Node and a browser are never the same to the bit.
const compare = (a, b, near = 0) => { const n = Math.min(a.length, b.length); for (let t = 0; t < n; t++) { const d = NAMES.filter((_, i) => !(Object.is(a[t][i] + 0, b[t][i] + 0) || Math.abs(a[t][i] - b[t][i]) <= near)); if (d.length) return { t, d }; } return null; };
const like = await house({}), others = { 'without fx (crash.mjs until now)': await house({ fx: false }), 'chance always 0.5 (House)': await house({ seeded: false }), 'both': await house({ fx: false, seeded: false }), 'one more step of the body at the start (House)': await house({ more: true }) };
const out = {}, tally = Object.fromEntries(Object.keys(others).map((k) => [k, { flights: 0, hits: 0, first: Infinity }]));
for (const seed of seeds) {
  const keys = keysOf(like, seed), a = fly(like, seed, keys); out[seed] = { keys, hit: a.hit };
  const again = compare(a.rows, fly(like, seed, keys).rows); if (again) console.log(`seed ${seed}: NOT EVEN THE SAME TWICE, tick ${again.t}`);
  for (const [name, h] of Object.entries(others)) {
    const b = fly(h, seed, keys), d = compare(a.rows, b.rows), t = tally[name]; if (d) { t.flights++; t.first = Math.min(t.first, d.t); } if (a.hit !== b.hit) t.hits++;
    if (arg('seeds', '')) console.log(`seed ${seed}, ${name}: ${d ? `parts at tick ${d.t} (${((d.t + 1) / 120).toFixed(3)} s) in ${d.d.slice(0, 6).join(', ')}` : 'the same to the last bit'}; ${a.hit} | ${b.hit}${a.street === b.street ? '' : `\n   street ${a.street.slice(0, 200)}\n   there  ${b.street.slice(0, 200)}`}`);
  }
}
for (const [name, t] of Object.entries(tally)) console.log(`${name}: ${t.flights} of ${seeds.length} flights part${t.flights ? `, first at tick ${t.first}` : ''}, ${t.hits} end in another hit`);
if (!arg('seeds', '')) fs.writeFileSync(path.join(root, 'out/O4/work/same.json'), JSON.stringify(out));
// Which headless set-up flies as the engine does?
if (arg('engine')) { const all = { 'headless.mjs': like, ...others }, sum = {};
  for (const [seed, e] of Object.entries(JSON.parse(fs.readFileSync(arg('engine'), 'utf8')))) for (const [way, r] of Object.entries(e)) for (const [name, h] of Object.entries(all)) {
    const a = fly(h, +seed, r.keys), d = compare(a.rows, r.rows, 1e-9), t = sum[name] ??= { runs: 0, same: 0, ticks: 0, hits: 0, end: 0 }, end = (q) => q.rows.at(-1)[NAMES.indexOf('altitude')]; t.runs++; if (Math.abs(end(a) - end(r)) > .05) t.end++; if (!d) { t.same++; t.ticks += Math.min(a.rows.length, r.rows.length); } if (a.hit !== r.hit) t.hits++;
    if (d) console.log(`engine, seed ${seed}, ${way} | ${name}: parts at tick ${d.t} in ${d.d.slice(0, 6).join(', ')} (${d.d.slice(0, 2).map((k) => `${r.rows[d.t][NAMES.indexOf(k)]} | ${a.rows[d.t][NAMES.indexOf(k)]}`).join('; ')}); ${r.hit} | ${a.hit}; at the end ${end(r).toFixed(2)} | ${end(a).toFixed(2)} m up`);
  }
  for (const [name, t] of Object.entries(sum)) console.log(`${name} against the engine: ${t.same} of ${t.runs} flights the same to a billionth (${t.ticks} ticks), ${t.hits} with another hit, ${t.end} end more than 5 cm higher or lower`);
  for (const [seed, e] of Object.entries(JSON.parse(fs.readFileSync(arg('engine'), 'utf8')))) for (const [way, r] of Object.entries(e)) if (way !== 'skip' && e.skip) { const d = compare(e.skip.rows, r.rows); console.log(`the engine itself, seed ${seed}, ${way} against skip: ${d ? `parts at tick ${d.t} in ${d.d.join(', ')}` : `the same to the last bit, ${Math.min(r.rows.length, e.skip.rows.length)} ticks`}`); }
}
process.exit(0);
