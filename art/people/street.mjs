// People in the street: stills from fixed places and from the camera of the game while the bot flies. One browser. O4. Through the queue:
// node art/people/street.mjs <jobs.json> --out out/O4/people/s1 [--size 1920x1080] [--q high] [--as O4,S4,O2]
// jobs: { stills: [shot of tools/shots.json with space block, with `frames` a film from there as well], runs: [{ name, seed, block, at: [metres of the run], frames?, fps?, inputs? (file with a flight, `at` then in seconds), jacket?, helper?, look? }] }
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), jobs = JSON.parse(fs.readFileSync(a._[0], 'utf8')), out = path.resolve(root, a.out ?? 'out/O4/people/latest'), [width, height] = (a.size ?? '1920x1080').split('x').map(Number);
const view = await openView(root, a.as ?? 'O4,S4,O2', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4') });
try {
  const { page, problems } = await openGame(browser, url, { width, height, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1' }) }), t0 = Date.now(), told = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s ${s}`);
  await page.waitForFunction(() => { let there = false; window.__bluehour.engine.scene.traverse((o) => { if (o.name === 'people' && o.isSkinnedMesh) there = true; }); return there; }, null, { timeout: 60000 }); told('people are there');
  await page.evaluate((s) => window.__bluehour.addShots(s), jobs.stills ?? []);
  for (const j of jobs.stills ?? []) told(`${j.name} ${await page.evaluate(async (j) => {
    const h = window.__bluehour; await h.shot(j.name); await fetch(`/__save/${j.name}.png`, { method: 'POST', body: await h.capture('image/png') }); let s = ''; h.engine.scene.traverse((o) => { if (o.name === 'people' && o.isSkinnedMesh) { const m = o.skeleton.next, n = o.skeleton.boneMatrices; s = `stands at ${[m[12], m[13], m[14]].map((v) => v.toFixed(2))}, drawn ${[n[12], n[14]].map((v) => v.toFixed(2))}`; } }); return `${s}, pieces ${h.engine.ctx.pieces.map((p) => `${p.block} ${p.startDistance.toFixed(1)} seed ${p.seed}`).join('; ')}`;
  }, j).catch((e) => `failed: ${e.message.slice(0, 200)}`)}`);
  const film = (name, fps) => spawnSync('ffmpeg', ['-y', '-v', 'error', '-threads', '8', '-framerate', String(fps), '-i', path.join(out, name, '%05d.jpg'), '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, `${name}.mp4`)], { stdio: 'inherit', windowsHide: true });
  for (const j of (jobs.stills ?? []).filter((j) => j.frames)) {
    told(`${j.name} ${await page.evaluate(async (j) => { const h = window.__bluehour; await h.shot(j.name); for (let i = 0; i < j.frames; i++) await fetch(`/__save/${j.name}/${String(i).padStart(5, '0')}.jpg`, { method: 'POST', body: await h.capture('image/jpeg', 0.93, 1 / 60) }); return `${j.frames} frames`; }, j).catch((e) => `failed: ${e.message.slice(0, 200)}`)}`); film(j.name, 60);
  }
  for (const j of jobs.runs ?? []) {
    if (j.inputs) j.inputs = fs.readFileSync(path.resolve(root, j.inputs), 'utf8').trim();
    told(`${j.name} ${await page.evaluate(async (j) => {
      const h = window.__bluehour, e = h.engine, save = (n, b) => fetch(`/__save/${encodeURIComponent(n)}`, { method: 'POST', body: b }); e.shot = null; h.bot(!j.inputs); await h.load({ seed: j.seed ?? 1, ...(j.inputs ? { inputs: j.inputs } : {}), forced: { ...(j.inputs ? {} : { block: j.block ?? 'canalGrand' }), ...j.forced } }); const said = [], far = () => (j.inputs ? Infinity : e.ctx.interpolated.distance); let gone = 0; let n = 0;
      for (const d of j.at) { if (j.inputs) { await h.skip(Math.max(0, d - gone - 0.5)); await h.step(Math.round(Math.min(0.5, d - gone) * 60)); gone = d; } while (far() < d && n++ < 3000) await h.step(1); if (!j.frames) { await save(`${j.name}-${d}.png`, await h.capture('image/png')); said.push(far().toFixed(1)); } }
      for (let i = 0; i < (j.frames ?? 0); i++) await save(`${j.name}/${String(i).padStart(5, '0')}.jpg`, await h.capture('image/jpeg', 0.93, 1 / (j.fps ?? 30)));
      return said.join(' ');
    }, j).catch((e) => `failed: ${e.message.slice(0, 200)}`)}`);
    if (j.frames) film(j.name, j.fps ?? 30);
  }
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await server.close(); }
process.exit(0);
