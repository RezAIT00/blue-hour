// Runs pack.py once for each light map, three side by side. node art/light/pack.mjs <in> <out>
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const [from, to] = process.argv.slice(2), blender = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const jobs = [...Object.entries(JSON.parse(readFileSync(`${from}/info.json`, 'utf8')).atlases).sort((a, b) => b[1] - a[1]).map(([k]) => k), 'probes'];
const one = (name) => new Promise((done) => {
  const p = spawn(blender, ['-b', '--factory-startup', '-P', 'art/light/pack.py', '--', '--in', from, '--out', to, '--only', name]);
  let text = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { text += d; });
  p.on('close', () => { console.log(text.split(/\r?\n/).filter((l) => /lux|rounds|grid|Error|error/.test(l)).join('\n')); if (/Traceback/.test(text)) { console.log(text); process.exitCode = 1; } done(); });
});
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await one(jobs.shift()); }));
