// Flies a line by hand, for films: a list of metres and what to do from there on. Writes the inputs that every tool takes.
//   node src/game/tools/fly.mjs --seed 1 --until 20 [--line "0:0 9:3.9 40:- 50:+ 60:0h"] [--wait 0.8] --out out/O5/g1/inputs.txt [--verbose true]
// `metre:height` flies her soles there and keeps them there, 0 comes down to the road softly, `0h` hard; `metre:+` holds the button, `metre:-` lets go.
// The button is pressed as a thumb does it: never shorter than a tenth of a second, never faster than that again. Without --line the one of the G1 film.
import fs from 'node:fs';
import path from 'node:path';
import { args, bundle, open } from './bundle.mjs';

const FILM = '0:0 9.5:3.7 27:3.4 31:2.2 36:0.6 50:- 52.8:+ 57:1.7 61:3.2 64:4.6 67:5.7 85:0h 112:0.7 125:0.7 131:2.0 138:3.4 143:4.3 165:5.0 184:5.0';
const SHORTEST = 13;
const m = await import(await bundle('fly')), house = await open(m), seed = Number(args.seed ?? 1), until = Number(args.until ?? 20), wait = Math.round(Number(args.wait ?? 0) * 120);
const line = String(args.line ?? FILM).trim().split(/\s+/).map((p) => { const [at, y] = p.split(':'); return { at: Number(at), y: parseFloat(y), press: y === '+' ? true : y === '-' ? false : null, hard: y.endsWith('h') }; });
house.start(seed);
const { courier: c, run } = house.ctx, keys = new m.InputRecorder(), rows = [], presses = [];
if (wait) { for (let i = 0; i < wait; i++) keys.record({ burn: false, confirm: false }); keys.record({ burn: false, confirm: true }); }
let burn = false, since = 99, was = null;
while (house.time < until - wait / 120 && run.phase !== 'over') {
  const now = line.findLast((l) => l.at <= c.distance) ?? line[0];
  // The third part of ninety metres is the hard landing of the pilot.
  const s = { y: c.altitude, v: c.velocity.y, thrust: c.thrust, distance: now.hard ? 0 : 91 };
  let next = now.press ?? m.wants(s, now.y + (burn ? 0.05 : -0.05), !now.hard);
  if (since < SHORTEST && now === was) next = burn;
  was = now;
  since = next === burn ? since + 1 : 0;
  if (next !== burn) { burn = next; if (burn) presses.push(house.time); }
  house.step(burn);
  keys.record({ burn, confirm: false });
  if (house.frame % 12 === 0) rows.push(`${house.time.toFixed(2)} s ${(c.distance + 44.8).toFixed(1).padStart(6)} m  ${c.altitude.toFixed(2)} m up, ${c.velocity.y.toFixed(1)} m/s${c.burning ? ' burns' : ''}${c.grounded ? ' runs' : ''}`);
}
if (args.verbose) console.log(rows.filter((_, i) => args.verbose === 'all' || i % 3 === 0).join('\n'));
for (const e of house.events.log) if (/parcel|deliver|landed|tookOff|hit$|helper|nearMiss/.test(e.type)) console.log(`${(e.time + wait / 120).toFixed(2)} s ${e.type}${e.data.force ? ` ${e.data.force.toFixed(2)}` : ''}${e.data.kind ? ` ${e.data.kind}` : ''}`);
const over = rows.map((r) => r.match(/s +([\d.]+) m +([\d.]+)/)).filter((r) => r && +r[1] > 97 && +r[1] < 102);
console.log(`over the puddle ${over.map((r) => r[2]).join(', ')} m up`);
console.log(`${run.phase} at ${c.distance.toFixed(1)} m after ${until} s, ${run.tokens} tokens, ${run.deliveries} deliveries, ${presses.length} presses`);
if (args.out) { fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true }); fs.writeFileSync(path.resolve(args.out), keys.toString()); }
