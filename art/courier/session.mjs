// Many stills and films of her in one browser start, so that one turn in the queue does it all. O4. Through the queue:
// node art/courier/session.mjs <jobs.json> --out out/O4/g1 [--size 1920x1080]
// jobs: [{ name, cam, inputs?, hazard?, seed?, at, frames?, scale?, fps?, q? }]. Without `frames` a still (png), with them a film (mp4) and a sheet.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), jobs = JSON.parse(fs.readFileSync(a._[0], 'utf8')), out = path.resolve(root, a.out ?? 'out/O4/latest'), [width, height] = (a.size ?? '1920x1080').split('x').map(Number);
const shots = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'shots.json'), 'utf8')), view = await openView(root, a.as ?? 'O4', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4') });
const films = [];
try {
  const { page, problems } = await openGame(browser, url, { width, height, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1', ...(a.backend ? { backend: a.backend } : {}) }) });
  await page.evaluate((s) => window.__bluehour.addShots(s), shots);
  for (const j of jobs) {
    const said = await page.evaluate(async (j) => {
      const h = window.__bluehour, e = h.engine, save = (n, b) => fetch(`/__save/${encodeURIComponent(n)}`, { method: 'POST', body: b }); h.timeScale(1);
      if (j.shot) { h.bot(true); await h.shot(j.cam); await save(`${j.name}.png`, await h.capture('image/png')); return ['shot']; }
      h.bot(false); await h.load({ seed: j.seed ?? 1, inputs: j.inputs ?? '4000:', forced: { ...(j.hazard ? { hazard: j.hazard } : {}), ...(j.forced ?? {}) } }); for (const [mesh, knobs] of Object.entries(j.knobs ?? {})) e.scene.traverse((o) => { if (o.name === mesh) for (const [k, v] of Object.entries(knobs)) if (o.material.userData.uniforms[k]) o.material.userData.uniforms[k].value = v; }); await h.skip(Math.max(0, j.at - 0.4)); e.shot = j.cam ? e.shotSpec(j.cam) : null; await h.step(Math.round(Math.min(j.at, 0.4) * 60));
      const c = e.ctx.courier, tell = () => `${c.mode} ${c.altitude.toFixed(2)} m thrust ${c.thrust.toFixed(2)}`;
      if (!j.frames) { await save(`${j.name}.png`, await h.capture('image/png')); return [tell()]; }
      h.timeScale(j.scale ?? 1); const say = [];
      for (let i = 0; i < j.frames; i++) { const p = await h.capture('image/jpeg', 0.93, 1 / (j.fps ?? 60)); say.push(tell()); await save(`${j.name}/${String(i).padStart(5, '0')}.jpg`, p); }
      return say;
    }, j).catch((e) => [`failed: ${e.message.slice(0, 200)}`]);
    if (j.frames && !said[0].startsWith('failed')) films.push([j, said]); console.log(j.name, said[0]);
  }
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await server.close(); }
for (const [j, said] of films) {
  const fps = j.fps ?? 60, dir = path.join(out, j.name); spawnSync('ffmpeg', ['-y', '-v', 'error', '-threads', '8', '-framerate', String(fps), '-i', path.join(dir, '%05d.jpg'), '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${dir}.mp4`], { stdio: 'inherit', windowsHide: true });
  const cols = 6, n = Math.min(j.frames, 24), w = 400, h = Math.round((w * height) / width);
  const cells = (await Promise.all(Array.from({ length: n }, async (_, k) => { const i = Math.floor((k * j.frames) / n), left = (k % cols) * (w + 4), top = Math.floor(k / cols) * (h + 22); return [{ input: Buffer.from(`<svg width="${w}" height="20"><rect width="100%" height="100%" fill="#111"/><text x="4" y="15" font-family="Arial" font-size="13" fill="#fff">${(j.at + (i / fps) * (j.scale ?? 1)).toFixed(3)} s  ${said[i]}</text></svg>`), left, top }, { input: await sharp(path.join(dir, `${String(i).padStart(5, '0')}.jpg`)).resize(w, h).toBuffer(), left, top: top + 20 }]; }))).flat();
  await sharp({ create: { width: cols * (w + 4), height: Math.ceil(n / cols) * (h + 22), channels: 3, background: '#111' } }).composite(cells).png().toFile(`${dir}-sheet.png`);
}
process.exit(0);
