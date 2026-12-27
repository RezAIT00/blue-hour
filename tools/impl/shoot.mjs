// Fixed cameras, one browser, many pictures. See docs/HOWTO.md.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { list, parseArgs } from '../lib/args.mjs';
import { launch, openGame, reportInfo, serve, verdict, write } from '../lib/browser.mjs';
import { warnOutsideQueue } from '../lib/queue.mjs';
import { findRoot, openView } from '../lib/view.mjs';

const args = parseArgs(process.argv.slice(2), ['headed', 'hud']);
const root = findRoot(import.meta.dirname);
const as = args.as;
warnOutsideQueue(as, `node tools/shoot.mjs ${process.argv.slice(2).join(' ')}`);

const [width, height] = (args.size ?? '1920x1080').split('x').map(Number);
const backend = args.backend ?? 'webgpu';
const out = path.resolve(root, args.out ?? `out/${(as ?? 'main').split(',')[0]}/latest`);
const began = Date.now();
const seconds = (since) => `${((Date.now() - since) / 1000).toFixed(1)} s`;

const view = await openView(root, as, 'shoot');
const saved = new Map();
const { server, url } = await serve(root, view.dir, { onSave: (name, bytes) => { saved.set(name, bytes.length); write(path.join(out, name), bytes); } });
const browser = await launch({ headed: args.headed, shaders: path.join(root, 'out/tmp/shaders', as ?? 'main') });
let code = 1;
try {
  const query = new URLSearchParams({ harness: '', q: args.q ?? 'high', seed: args.seed ?? '1', ...(backend === 'webgl2' ? { backend } : {}) });
  const { page, info, problems } = await openGame(browser, url, { width, height, query });
  console.log(`${as ? `${as}'s files on top of main` : 'main'} ${view.head.slice(0, 7)}, ready after ${seconds(began)}`);
  reportInfo(info);

  if (args['shots-file']) {
    const extra = JSON.parse(fs.readFileSync(path.resolve(root, args['shots-file']), 'utf8'));
    await page.evaluate((s) => window.__bluehour.addShots(s), extra);
    info.shots.push(...extra.map((s) => s.name));
  }
  if (args.isolate) await page.evaluate((m) => window.__bluehour.isolate(m), list(args.isolate));
  // Draws the next frame and stores exactly that one.
  const snap = (name, type, quality, dt) => page.evaluate(async ([n, t, q, s]) => {
    const picture = await window.__bluehour.capture(t, q, s);
    const answer = await fetch(`/__save/${encodeURIComponent(n)}`, { method: 'POST', body: picture });
    if (!answer.ok) throw new Error(await answer.text());
  }, [name, type, quality, dt]);

  const summary = { as: as ?? null, main: view.head, size: [width, height], backend: info.backend, adapter: info.adapter, card: info.card, quality: info.quality, shots: {}, problems };
  // Several cameras after a comma, and stills with --shots, all in one browser start.
  for (const strip of list(args.strip)) {
    const from = Number(args.from ?? 5), to = Number(args.to ?? from + 1), fps = Number(args.fps ?? 60), scale = Number(args.scale ?? 1);
    const frames = Math.round(((to - from) / scale) * fps);
    const folder = `${strip}-strip`;
    fs.rmSync(path.join(out, folder), { recursive: true, force: true });
    await page.evaluate(async ([name, time]) => {
      const h = window.__bluehour;
      h.bot(true); // a strip shows the run, so somebody has to play it
      if (name === 'game') { // through the camera of the game itself
        await h.load({ seed: h.engine.seed });
        await h.skip(Math.max(0, time - 0.5));
        await h.step(Math.round(Math.min(time, 0.5) * 60));
        return;
      }
      // --from is a time, so it replaces the place where the still is taken.
      // A strip shows what she does there. Stills may pin her to the run, a film of a slide must not (R-O5-2).
      const { atDistance, locomotion, ...spec } = h.engine.shotSpec(name);
      h.addShots([{ ...spec, name: '__strip', time }]);
      await h.shot('__strip');
    }, [strip, from]);
    await page.evaluate((s) => window.__bluehour.timeScale(s), scale);
    const t = Date.now();
    for (let i = 0; i < frames; i++) await snap(`${folder}/${String(i).padStart(5, '0')}.jpg`, 'image/jpeg', 0.95, 1 / fps);
    console.log(`${strip}: ${frames} frames, ${from} to ${to} s at ${scale}x, in ${seconds(t)}`);
    const mp4 = path.join(out, `${strip}-${from}-${to}-x${scale}.mp4`);
    const made = spawnSync('ffmpeg', ['-y', '-v', 'error', '-threads', '8', '-framerate', String(fps), '-i', path.join(out, folder, '%05d.jpg'), '-c:v', 'libx264', '-threads', '8', '-crf', '16', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-movflags', '+faststart', mp4], { stdio: 'inherit', windowsHide: true });
    if (made.status !== 0) problems.push('ffmpeg failed');
    const pick = Array.from({ length: Math.min(16, frames) }, (_, i) => Math.floor((i * frames) / Math.min(16, frames)));
    await sheet(pick.map((i) => ({ file: path.join(out, folder, `${String(i).padStart(5, '0')}.jpg`), label: `${(from + (i / fps) * scale).toFixed(3)} s` })), path.join(out, `${strip}-strip.png`), 4);
    console.log(mp4);
  }
  if (!args.strip || list(args.shots).length) {
    const names = list(args.shots).length ? list(args.shots) : info.shots;
    for (const name of names) {
      const t = Date.now();
      await page.evaluate((n) => window.__bluehour.shot(n), name);
      await snap(`${name}.png`, 'image/png');
      if (args.hud) await page.screenshot({ path: path.join(out, `${name}-hud.png`) });
      const stats = await page.evaluate(() => window.__bluehour.stats());
      summary.shots[name] = { ...stats, seconds: (Date.now() - t) / 1000 };
      console.log(`${name.padEnd(15)} ${seconds(t).padStart(7)}  ${stats.drawCalls} draws, ${(stats.triangles / 1e6).toFixed(2)} M triangles, ${stats.textureMB} MB textures, slip ${stats.footSlipCm.toFixed(1)} cm, at ${stats.distance.toFixed(1)} m  ${path.join(out, `${name}.png`)}`);
      if (saved.get(`${name}.png`) < 20000) problems.push(`${name}.png is only ${saved.get(`${name}.png`)} bytes: probably blank`);
    }
    if (names.length > 1) {
      await sheet(names.map((n) => ({ file: path.join(out, `${n}.png`), label: n })), path.join(out, 'sheet.png'), Math.min(4, Math.ceil(Math.sqrt(names.length))));
      console.log(`contact sheet  ${path.join(out, 'sheet.png')}`);
    }
  }
  const after = await page.evaluate(() => window.__bluehour.info());
  code = verdict({ ...after, faults: after.faults }, problems, backend);
  summary.faults = after.faults;
  write(path.join(out, 'summary.json'), JSON.stringify(summary, null, 1));
} catch (e) {
  console.error(String(e.message ?? e));
} finally {
  await browser.close();
  await server.close();
}
console.log(`${code === 0 ? 'GOOD' : code === 3 ? 'NOT VALID' : 'HAS ERRORS'}  total ${seconds(began)}`);
process.exit(code);

async function sheet(items, file, columns) {
  const w = 640, h = Math.round((w * height) / width), pad = 6, bar = 24;
  const cells = await Promise.all(items.map(async ({ file: f, label }, i) => {
    const text = Buffer.from(`<svg width="${w}" height="${bar}"><rect width="100%" height="100%" fill="#111"/><text x="6" y="17" font-family="Arial" font-size="15" fill="#fff">${label}</text></svg>`);
    const left = pad + (i % columns) * (w + pad), top = pad + Math.floor(i / columns) * (h + bar + pad);
    return [{ input: text, left, top }, { input: await sharp(f).resize(w, h).toBuffer(), left, top: top + bar }];
  }));
  const rows = Math.ceil(items.length / columns);
  await sharp({ create: { width: pad + columns * (w + pad), height: pad + rows * (h + bar + pad), channels: 3, background: '#111' } }).composite(cells.flat()).png().toFile(file);
}
