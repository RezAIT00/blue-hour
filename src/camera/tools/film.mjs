// Films the same run through both cameras. Through the queue:
//   $Q node src/camera/tools/film.mjs --seed 1 --from 0 --to 20 --fps 60 --size 1920x1080 --out out/O5/g0 [--rigs shoulder,kerb] [--inputs file]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve, verdict, write } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname);
const [width, height] = (args.size ?? '1280x720').split('x').map(Number), fps = Number(args.fps ?? 30), from = Number(args.from ?? 0), to = Number(args.to ?? 20), seed = Number(args.seed ?? 1);
const out = path.resolve(root, args.out ?? 'out/O5/film'), rigs = (args.rigs ?? 'shoulder,kerb').split(','), began = Date.now();
const view = await openView(root, args.as ?? 'O5', 'shoot');
const { server, url } = await serve(root, view.dir, { onSave: (name, bytes) => write(path.join(out, name), bytes) });
const browser = await launch({ shaders: path.join(root, 'out/tmp/shaders/O5') });
let code = 1;
const encoders = [];
try {
  const { page, problems } = await openGame(browser, url, { width, height, query: new URLSearchParams({ harness: '', q: args.q ?? 'high', seed: String(seed) }) });
  // --turbine 1 --finish 1 --jacket 1 --night 1 --rain 1 --helper coil: what she wears and what the night does.
  const forced = Object.fromEntries(['turbine', 'finish', 'jacket', 'night', 'rain', 'helper'].filter((k) => args[k] !== undefined).map((k) => [k, k === 'helper' ? args[k] : Number(args[k])]));
  let log = args.inputs ? fs.readFileSync(path.resolve(root, args.inputs), 'utf8') : null;
  const films = [];
  for (const rig of rigs) {
    const folder = path.join(out, rig), frames = Math.round((to - from) * fps);
    fs.rmSync(folder, { recursive: true, force: true });
    await page.evaluate(async ([name, inputs, start, s, forced]) => {
      const h = window.__bluehour;
      h.engine.modules.camera.use(name);
      h.bot(inputs === null);
      await h.load({ seed: s, forced, ...(inputs === null ? {} : { inputs }) });
      if (start > 0.5) await h.skip(start - 0.5);
      await h.step(Math.round(Math.min(start, 0.5) * 60));
    }, [rig, log, from, seed, forced]);
    for (let i = 0; i < frames; i++) await page.evaluate(async ([n, s]) => {
      const picture = await window.__bluehour.capture('image/jpeg', 0.94, s);
      await fetch(`/__save/${encodeURIComponent(n)}`, { method: 'POST', body: picture });
    }, [`${rig}/${String(i).padStart(5, '0')}.jpg`, 1 / fps]);
    const end = await page.evaluate(() => ({ log: window.__bluehour.inputLog(), hash: window.__bluehour.stateHash(), events: window.__bluehour.eventLog().filter((e) => ['landed', 'hit', 'nearMiss', 'delivered', 'hazardAhead', 'helperTaken', 'helperEnded'].includes(e.type)) }));
    log ??= end.log;
    films.push({ rig, folder, frames, hash: end.hash });
    write(path.join(out, 'events.json'), JSON.stringify(end.events, null, 1));
  }
  write(path.join(out, 'inputs.txt'), log);
  const { faults } = await page.evaluate(() => window.__bluehour.info());
  code = verdict({ software: false, backend: 'webgpu', faults }, problems, 'webgpu');
  if (new Set(films.map((f) => f.hash)).size > 1) { console.error('the runs are not the same'); code = 1; }
  const mp4 = (list) => path.join(out, `${list}-seed${seed}-${from}-${to}.mp4`);
  for (const { rig, folder, frames } of films) {
    encoders.push(['-framerate', String(fps), '-i', path.join(folder, '%05d.jpg'), mp4(rig)]);
    const n = Math.min(Number(args.cells ?? 20), frames), w = 640, h = Math.round((w * height) / width), cells = await Promise.all(Array.from({ length: n }, async (_, k) => {
      const i = Math.floor((k * frames) / n), left = (k % 4) * (w + 6), top = Math.floor(k / 4) * (h + 28);
      const text = Buffer.from(`<svg width="${w}" height="22"><text x="6" y="16" font-family="Arial" font-size="15" fill="#fff">${rig} ${(from + i / fps).toFixed(2)} s</text></svg>`);
      return [{ input: text, left, top }, { input: await sharp(path.join(folder, `${String(i).padStart(5, '0')}.jpg`)).resize(w, h).toBuffer(), left, top: top + 22 }];
    }));
    await sharp({ create: { width: 4 * (w + 6), height: Math.ceil(n / 4) * (h + 28), channels: 3, background: '#111' } }).composite(cells.flat()).png().toFile(path.join(out, `${rig}-sheet.png`));
    console.log(`${mp4(rig)}\n${path.join(out, `${rig}-sheet.png`)}`);
  }
  if (films.length === 2) encoders.push(['-framerate', String(fps), '-i', path.join(films[0].folder, '%05d.jpg'), '-framerate', String(fps), '-i', path.join(films[1].folder, '%05d.jpg'), '-filter_complex', '[0]scale=960:-2[a];[1]scale=960:-2[b];[a][b]hstack', mp4('both')]);
} catch (e) { console.error(String(e.stack ?? e)); } finally {
  await browser.close();
  await server.close();
}
for (const e of encoders) {
  const last = e.pop(), made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-threads', '8', ...e, '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', last], { stdio: 'inherit', windowsHide: true });
  if (made.status !== 0) code = 1;
}
console.log(`${code === 0 ? 'GOOD' : 'HAS ERRORS'}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
process.exit(code);
