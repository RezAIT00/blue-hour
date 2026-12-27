// Several commands in one turn of the queue: node tools/lib/steps.mjs <file.json> [minutes]
// The file holds a list of [program, ...arguments] or { title, run: [program, ...arguments], about: seconds }.
// It goes on after a failure and ends with the first code that was not zero. With `minutes` it begins nothing that would
// end later than that: what is left goes into <file>.rest.json, what was done into <file>.done.json, and the code is 10.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { turnHolder } from './queue.mjs';

const [file, minutes] = process.argv.slice(2);
const MORE = 10; // also what film.mjs says when pictures are still missing
const began = Date.now(), limit = minutes ? Number(minutes) * 60 : Infinity;
const gone = (since) => (Date.now() - since) / 1000;
const short = (argv) => argv.slice(0, 3).map((a) => a.split(/[\\/]/).at(-1)).join(' ');
const todo = JSON.parse(fs.readFileSync(file, 'utf8')).map((s) => (Array.isArray(s) ? { title: short(s.slice(1)), run: s, about: 0 } : s));
const done = [], rest = [];
// Without it `speed` takes the turn it runs in for somebody else's job.
const holder = turnHolder(), env = holder ? { ...process.env, BLUEHOUR_TURN: holder } : process.env;
let bad = 0;
while (todo.length) {
  const step = todo.shift();
  // Something always runs, else a long step would never have its turn.
  if (done.length && gone(began) + (step.about ?? 0) > limit) { rest.push(step); continue; }
  const [bin, ...argv] = step.run, t = Date.now();
  const { status } = spawnSync(bin, argv, { stdio: 'inherit', windowsHide: true, env });
  console.log(`[steps] ${step.title} ended with ${status} after ${gone(t).toFixed(0)} s`);
  done.push({ title: step.title, status, seconds: gone(t) });
  if (status === MORE && minutes) todo.unshift(step);
  else if (status !== 0) bad ||= status ?? 1;
}
if (minutes) {
  fs.writeFileSync(file.replace(/\.json$/, '.done.json'), JSON.stringify(done, null, 1));
  fs.writeFileSync(file.replace(/\.json$/, '.rest.json'), JSON.stringify(rest, null, 1));
}
process.exit(rest.length ? MORE : bad);
