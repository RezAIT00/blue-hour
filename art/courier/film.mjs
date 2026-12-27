// Films her with a button log of my own, from cameras of art/courier/shots.json. O4. Through the queue:
// node art/courier/film.mjs --cams left,right --inputs "60:,40:B,600:" --from 0 --to 2 --scale 0.25 [--name landing] [--fps 30] [--columns 6]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { list, parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), fps = Number(a.fps ?? 30), scale = Number(a.scale ?? 0.25), from = Number(a.from ?? 0), to = Number(a.to ?? 2), name = a.name ?? 'film', out = path.join(root, 'out/O4', name), [width, height] = (a.size ?? '960x540').split('x').map(Number);
const shots = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'shots.json'), 'utf8')), view = await openView(root, 'O4', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4') });
try {
  const { page, problems } = await openGame(browser, url, { width, height, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1' }) });
  await page.evaluate((s) => window.__bluehour.addShots(s), shots);
  for (const cam of list(a.cams ?? 'left')) {
    const spec = shots.find((s) => s.name === cam), frames = Math.round(((to - from) / scale) * fps), dir = `${cam}-frames`;
    fs.rmSync(path.join(out, dir), { recursive: true, force: true });
    await page.evaluate(async ([s, inputs, t, forced]) => {
      const h = window.__bluehour; h.bot(false); await h.load({ seed: 1, inputs, forced }); await h.skip(Math.max(0, t - 0.4)); h.engine.shot = h.engine.shotSpec(s.name); await h.step(Math.round(Math.min(t, 0.4) * 60));
    }, [spec, a.inputs ?? "60:,40:B,600:", from, a.hazard ? { hazard: a.hazard } : {}]);
    await page.evaluate((s) => window.__bluehour.timeScale(s), scale);
    const said = [];
    for (let i = 0; i < frames; i++) said.push(await page.evaluate(async ([n, dt]) => { const h = window.__bluehour, p = await h.capture('image/jpeg', 0.93, dt), c = h.engine.ctx.courier; await fetch(`/__save/${encodeURIComponent(n)}`, { method: 'POST', body: p }); return `${c.mode} ${c.altitude.toFixed(2)} m`; }, [`${dir}/${String(i).padStart(5, '0')}.jpg`, 1 / fps]));
    const mp4 = path.join(out, `${cam}.mp4`);
    spawnSync('ffmpeg', ['-y', '-v', 'error', '-threads', '8', '-framerate', String(fps), '-i', path.join(out, dir, '%05d.jpg'), '-c:v', 'libx264', '-crf', '17', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { stdio: 'inherit', windowsHide: true });
    const cols = Number(a.columns ?? 6), n = Math.min(frames, cols * Number(a.rows ?? 4)), w = 400, h = Math.round((w * height) / width);
    const cells = (await Promise.all(Array.from({ length: n }, async (_, k) => { const i = Math.floor((k * frames) / n), left = (k % cols) * (w + 4), top = Math.floor(k / cols) * (h + 22); return [{ input: Buffer.from(`<svg width="${w}" height="20"><rect width="100%" height="100%" fill="#111"/><text x="4" y="15" font-family="Arial" font-size="13" fill="#fff">${(from + (i / fps) * scale).toFixed(3)} s  ${said[i]}</text></svg>`), left, top }, { input: await sharp(path.join(out, dir, `${String(i).padStart(5, '0')}.jpg`)).resize(w, h).toBuffer(), left, top: top + 20 }]; }))).flat();
    await sharp({ create: { width: cols * (w + 4), height: Math.ceil(n / cols) * (h + 22), channels: 3, background: '#111' } }).composite(cells).png().toFile(path.join(out, `${cam}.png`));
    console.log(mp4, frames, 'frames,', path.join(out, `${cam}.png`));
  }
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await server.close(); }
process.exit(0);
