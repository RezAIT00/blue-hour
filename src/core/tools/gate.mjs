// All checks of the engine for a gate, one command, one table. Two lanes side by side, each one turn of the queue (D20).
//   node src/core/tools/gate.mjs --as O1 [--only late,ways] [--gate G1]      two to three minutes and the wait in the queue
// Without --as it looks at main as committed: that is what a gate is about. Every tool's full words: out/O1/gate/<name>.log
// Speed is not here: it needs a quiet machine and belongs to S5 (measure.mjs, HOWTO).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { QUEUE, turnHolder } from '../../../tools/lib/queue.mjs';

const at = process.argv.indexOf('--as');
const as = at > 0 ? ['--as', process.argv[at + 1]] : [], value = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const own = (name, ...rest) => [`src/core/tools/${name}.mjs`, ...as, ...rest];
/** name, what it proves, command, the seconds after which something is wrong */
const LANES = {
  desk: [
    ['check', 'types, rules, unit tests of everybody', ['tools/check.mjs', ...as], 200],
  ],
  a: [
    ['first', 'the list of the first download is right', own('first', '--dry'), 60],
    ['late', 'no shader is built while she runs, with every helper and hazard', own('late', '--q', 'high', '--all'), 330],
    ['limits', 'every shader fits a card with 16 textures', own('limits'), 90],
    ['tiers', 'another quality in the middle of a run, WebGPU', own('tiers', '--line', 'high,low,high,medium'), 120],
    ['tiers-gl', 'Low on WebGL2, the only quality there', own('tiers', '--backend', 'webgl2', '--line', 'low'), 120],
  ],
  b: [
    ['share', 'draws and triangles within the shares (D10)', own('share'), 60],
    ['strips', 'big models arrive in pieces and look the same', own('strips'), 150],
    ['ways', 'start line, run, photograph, again, turned phone', own('ways'), 120],
    ['release', 'the built game in a subfolder, WebGPU and WebGL2', ['src/core/tools/release.mjs', ...as], 150],
    ['arrive', 'first visit under 8 s at 50 Mbit/s, second under 3', own('arrive'), 90],
  ],
};
const out = 'out/O1/gate', only = value('only')?.split(',');
fs.mkdirSync(out, { recursive: true });

const run = (command, log, seconds, env = {}) => new Promise((done) => {
  const file = fs.openSync(log, 'w'), t = Date.now();
  const child = spawn(process.execPath, command, { stdio: ['ignore', file, file], windowsHide: true, env: { ...process.env, ...env } });
  // Our own child only, by its handle.
  const stop = setTimeout(() => { fs.writeSync(file, `\nstopped after ${seconds} s\n`); child.kill(); }, seconds * 1000);
  child.on('exit', (code) => { clearTimeout(stop); fs.closeSync(file); done({ code: code ?? 1, seconds: Math.round((Date.now() - t) / 1000) }); });
});

const lane = value('lane');
if (lane) {
  const results = {}, wanted = LANES[lane].filter(([name]) => !only || only.includes(name));
  for (const [name, , command, seconds] of wanted) results[name] = await run(command, path.join(out, `${name}.log`), seconds, lane === 'desk' ? {} : { BLUEHOUR_TURN: turnHolder() });
  fs.writeFileSync(path.join(out, `lane-${lane}.json`), JSON.stringify(results));
  process.exit(Object.values(results).some((r) => r.code) ? 1 : 0);
}

const started = Date.now(), lanes = Object.keys(LANES).filter((l) => LANES[l].some(([name]) => !only || only.includes(name)));
for (const l of lanes) fs.rmSync(path.join(out, `lane-${l}.json`), { force: true });
const again = (l) => ['src/core/tools/gate.mjs', '--lane', l, ...as, ...(only ? ['--only', only.join(',')] : [])];
await Promise.all(lanes.map((l) => (l === 'desk' ? run(again(l), path.join(out, 'desk.log'), 300) : run([...(QUEUE ? [QUEUE, '--name', `bluehour-${as[1] ?? 'O1'}`, '--', process.execPath] : []), ...again(l)], path.join(out, `lane-${l}.log`), 3600))));

let bad = 0;
const rows = lanes.flatMap((l) => {
  const file = path.join(out, `lane-${l}.json`), results = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  return LANES[l].filter(([name]) => !only || only.includes(name)).map(([name, what]) => {
    const r = results[name], log = path.join(out, `${name}.log`), good = r?.code === 0;
    if (!good) bad++;
    // The last two lines that say something, for the ones that failed.
    const words = good || !r ? '' : fs.readFileSync(log, 'utf8').trim().split(/\r?\n/).filter((x) => x.trim() && !/^(HAS ERRORS|NOT VALID|GOOD)$/.test(x.trim())).slice(-2).join(' / ').slice(0, 260);
    return `| ${name} | ${what} | ${good ? 'passed' : r ? `**FAILED** ${words}` : '**DID NOT RUN**'} | ${r ? `${r.seconds} s` : ''} |`;
  });
});
const table = [`# ${value('gate') ?? 'Check'} of ${as[1] ? `${as[1]}'s view` : 'main'}, ${new Date().toString().slice(4, 21)}, ${Math.round((Date.now() - started) / 1000)} s with the queue`, '', '| Check | Proves | Result | Time |', '|---|---|---|---|', ...rows, ''].join('\n');
fs.writeFileSync(path.join(out, `${value('gate') ?? 'last'}.md`), table);
console.log(table);
console.log(bad ? `HAS ERRORS: ${bad} of ${rows.length}` : 'GOOD');
process.exit(bad ? 1 : 0);
