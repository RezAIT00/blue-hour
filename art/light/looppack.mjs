// Runs looppack.py once for every part, four side by side, no card. node art/light/looppack.mjs out/O2/bake/loop public/light/loop [parts]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const [from, to, some] = process.argv.slice(2), blender = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const info = JSON.parse(readFileSync(`${from}/info.json`, 'utf8'));
mkdirSync(to, { recursive: true });
const jobs = some ? some.split(',') : ['rounds.all', 'fronts.all', 'field.lamps', 'field.sky', ...Object.keys(info.maps).flatMap((m) => [`${m}.lamps`, `${m}.sky`])];
const one = (name) => new Promise((done) => {
  const p = spawn(blender, ['-b', '--factory-startup', '-P', 'art/light/looppack.py', '--', '--in', from, '--out', to, '--only', name]);
  let text = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { text += d; });
  p.on('close', () => { console.log(text.split(/\r?\n/).filter((l) => /^PACK|Error/.test(l)).join('\n')); if (/Traceback/.test(text)) { console.log(text); process.exitCode = 1; } done(); });
});
await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await one(jobs.shift()); }));
const { long, along, up, step, low, slices, rounds, maps } = info;
writeFileSync(`${to}/info.json`, JSON.stringify({ long, along, up, step, low, slices, rounds: rounds.map((r) => r.map((v) => +v.toFixed(3))), round: { size: 128, levels: 5, across: 8, down: Math.ceil(rounds.length / 8) }, fronts: { width: 4096, height: 960, levels: 5, high: +((long / 4096) * 320).toFixed(3) }, maps }));
// Packed here, so that it does not hang on the server. The game opens them (src/materials/baked.ts).
for (const f of readdirSync(to)) if (f.endsWith('.bin')) { const b = readFileSync(`${to}/${f}`); if (b[0] !== 0x1f || b[1] !== 0x8b) writeFileSync(`${to}/${f}`, gzipSync(b, { level: 9 })); }
console.log(readdirSync(to).map((f) => `${f} ${(statSync(`${to}/${f}`).size / 1048576).toFixed(2)}`).join(', '), 'MB');
