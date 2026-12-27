// Is every hazard as easy to see on Low as on High? The same run on every tier, one picture of each kind of hazard so many seconds before she meets it. Through the queue, about 80 s:
//   $Q node src/camera/tools/tiers.mjs [--qs low,high --night 1 --rain 1 --before 1.3 --seed 2 --size 1280x720 --out out/O5/g2/tiers]
// A sheet with one row for each kind, and how the hazard stands out: its brightness and colour against a ring around it, 0 is no difference. Black against black tells.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve, verdict } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { bundle, open } from '../../game/tools/bundle.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), qs = list(args.qs ?? 'low,high'), [width, height] = (args.size ?? '1280x720').split('x').map(Number), seed = Number(args.seed ?? 2);
const out = path.resolve(root, args.out ?? 'out/O5/g2/tiers'), before = Number(args.before ?? 1.3), forced = { night: Number(args.night ?? 1), rain: Number(args.rain ?? 1) }, began = Date.now();
fs.mkdirSync(out, { recursive: true });
// The run first, without a browser: what she presses, and when each kind comes for the first time.
const m = await import(await bundle('tiers')), house = await open(m), { ctx } = house, c = ctx.courier, keys = [], times = new Map();
house.start(seed);
while (c.distance < 3200 && ctx.run.phase !== 'over' && times.size < 10) {
  const b = house.bot(1);
  keys.push(b);
  house.step(b);
  for (const p of ctx.pieces) for (const h of p.hazards) if (!times.has(h.kind) && h.at > c.distance && (h.at - c.distance) / Math.max(c.speed, 1) < before) {
    const band = { low: 0, high: 0 };
    ctx.hazards.get(h.kind).closed(h, house.time, band);
    times.set(h.kind, { time: house.time, at: h.at, low: band.low, high: Math.min(band.high, band.low + 4) });
  }
}
const inputs = keys.reduce((a, k) => { const last = a.at(-1); if (last && last[1] === k) last[0]++; else a.push([1, k]); return a; }, []).map(([n, k]) => `${n}:${k ? 'B' : ''}`).join(',');
if (args.kinds) for (const kind of [...times.keys()]) if (!list(args.kinds).includes(kind)) times.delete(kind);
const view = await openView(root, args.as ?? 'O5', 'shoot'), { server, url } = await serve(root, view.dir, {}), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders/O5') });
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), eye = (r, g, b) => { const [R, G, B] = [r, g, b].map(linear); return [116 * Math.cbrt(0.2126 * R + 0.7152 * G + 0.0722 * B) - 16, 60 * (Math.cbrt(R) - Math.cbrt(G)), 60 * (Math.cbrt(G) - Math.cbrt(B))]; };
let code = 1;
try {
  const { page, problems } = await openGame(browser, url, { width, height, query: new URLSearchParams({ harness: '', q: qs[0], seed: String(seed) }) });
  const cells = [], stands = {};
  for (const [n, q] of qs.entries()) for (const [k, [kind, t]] of [...times].sort((a, b) => a[1].time - b[1].time).entries()) {
    const box = await page.evaluate(async ([s, q, inputs, forced, t]) => {
      const g = window.__bluehour;
      g.bot(false);
      await g.load({ seed: s, quality: q, inputs, forced });
      await g.skip(Math.max(0, t.time - 0.4));
      await g.step(24);
      // Where it is in the picture.
      const { ctx } = g.engine, z = ctx.interpolated.position.z + ctx.interpolated.distance - t.at, road = ctx.street.roadHeight(t.at), v = ctx.camera.position.clone(), xs = [], ys = [];
      for (const x of [-1.7, 1.7]) for (const y of [t.low, t.high]) { v.set(x, y + road, z).project(ctx.camera); xs.push((v.x + 1) / 2); ys.push((1 - v.y) / 2); }
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }, [seed, q, inputs, forced, t]);
    await page.waitForTimeout(120);
    const file = path.join(out, `${kind}-${q}.png`);
    await page.screenshot({ path: file });
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const [x0, y0, x1, y1] = [box[0] * width, box[1] * height, box[2] * width, box[3] * height], room = Math.max(14, 0.35 * Math.min(x1 - x0, y1 - y0)), inside = [0, 0, 0], ring = [0, 0, 0];
    let a = 0, b = 0;
    for (let y = Math.max(0, Math.floor(y0 - room)); y < Math.min(height, y1 + room); y += 2) for (let x = Math.max(0, Math.floor(x0 - room)); x < Math.min(width, x1 + room); x += 2) {
      const o = (y * info.width + x) * 3, lab = eye(data[o], data[o + 1], data[o + 2]), mine = x >= x0 && x <= x1 && y >= y0 && y <= y1, into = mine ? inside : ring;
      for (let i = 0; i < 3; i++) into[i] += lab[i];
      if (mine) a++; else b++;
    }
    const d = Math.hypot(...inside.map((v, i) => v / Math.max(1, a) - ring[i] / Math.max(1, b)));
    (stands[kind] ??= {})[q] = d;
    const w = 640, h = Math.round((w * height) / width), rect = Buffer.from(`<svg width="${w}" height="${h}"><rect x="${box[0] * w}" y="${box[1] * h}" width="${(box[2] - box[0]) * w}" height="${(box[3] - box[1]) * h}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-dasharray="3 4"/><text x="8" y="18" font-family="Arial" font-size="15" fill="#fff">${kind}, ${q}, ${d.toFixed(1)}</text></svg>`);
    cells.push({ input: await sharp(file).resize(w, h).composite([{ input: rect }]).png().toBuffer(), left: n * (w + 6), top: k * (h + 6) });
  }
  const h = Math.round((640 * height) / width);
  await sharp({ create: { width: qs.length * 646, height: times.size * (h + 6), channels: 3, background: '#111' } }).composite(cells).png().toFile(path.join(out, `sheet-night${forced.night}-rain${forced.rain}.png`));
  for (const [kind, s] of Object.entries(stands)) console.log(`${kind.padEnd(14)} ${qs.map((q) => `${q} ${s[q].toFixed(1)}`).join('  ')}`);
  const { faults } = await page.evaluate(() => window.__bluehour.info());
  code = verdict({ software: false, backend: 'webgpu', faults }, problems, 'webgpu');
} catch (e) { console.error(String(e.stack ?? e)); } finally { await browser.close(); await server.close(); }
console.log(`${code === 0 ? 'GOOD' : 'HAS ERRORS'}  ${out}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
process.exit(code);
