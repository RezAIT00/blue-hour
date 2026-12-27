// The moments of the film through the game's own lens, under several weights of sky and lamps, measured as photographs are: grey on a copy of 320 x 180.
// --ring 20: at so many places of the ring instead, as the lens flies, for STOPS in src/render/eye.ts.
//   node art/light/moments.mjs --as O2 --out out/O2/moments --sets '{"now":{},"b":{"exposure":1.5}}' [--at 1.5,5.9] [--time 0]   (through the queue)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';
const a = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), out = path.resolve(root, a.out ?? 'out/O2/moments'), sets = JSON.parse(a.sets ?? '{"now":{}}'), names = Object.keys(sets);
const times = String(a.at ?? '1.5,5.9,6.4,7.4,10.3,14,17,19.2').split(',').map(Number), inputs = fs.readFileSync(path.join(root, 'src/game/tools/film-g1.txt'), 'utf8').trim();
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, a.as ?? 'O2', 'moments'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O2') });
setTimeout(() => process.exit(1), 170000).unref();
let code = 1;
try {
  const { page } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1' }) });
  await page.evaluate((i) => { window.__bluehour.bot(false); return window.__bluehour.load({ seed: 1, inputs: i }); }, inputs);
  const ring = Number(a.ring ?? 0), blocks = [['canalGrand', 0, 143.4], ['broomeSpring', 158.5, 304.3]];
  if (ring) times.splice(0, times.length, ...Array.from({ length: ring }, (_, i) => (i * 319.5) / ring));
  const told = Object.fromEntries(names.map((n) => [n, []])), tiles = [];
  let now = 0;
  for (const t of times) {
    if (ring) {
      const [block, from] = t < 156 ? blocks[0] : blocks[1];
      await page.evaluate(async ({ block, at }) => { const h = window.__bluehour; h.addShots([{ name: 'ring', space: 'block', block, at, position: [-1.8, 4.2, 0], target: [0.5, 3.9, 10], focalLengthMm: 24, time: 0.5, empty: true }]); await h.shot('ring'); }, { block, at: Math.max(0, t - from) });
    } else await page.evaluate(async (wait) => { const h = window.__bluehour, near = Math.min(wait, 0.5); h.timeScale(1); if (wait > near) await h.skip(wait - near); await h.step(Math.max(1, Math.round(near * 60))); }, t - now);
    now = t;
    for (const n of names) {
      const jpg = Buffer.from(await page.evaluate(async ({ set, time }) => {
        const h = window.__bluehour, { TIMES } = await import('/src/render/sky.ts'), { HERS } = await import('/src/render/ambient.ts'), { WET } = await import('/src/materials/ground.ts'), { hers, wet, ...rest } = set, was = { ...TIMES[time] }, own = HERS.value, stone = WET.value.clone();
        if (wet) TIMES[time].wet = wet;
        Object.assign(TIMES[time], rest);
        if (hers !== undefined) HERS.value = hers;
        h.timeScale(0); await h.step(14); // the filter forgets the light before
        const shot = Array.from(new Uint8Array(await (await h.capture('image/jpeg', 0.94)).arrayBuffer()));
        Object.assign(TIMES[time], was); HERS.value = own; WET.value.copy(stone);
        return shot;
      }, { set: sets[n], time: Number(a.time ?? 0) }));
      fs.writeFileSync(path.join(out, `${n}-${t.toFixed(1)}.jpg`), jpg);
      const g = [...(await sharp(jpg).resize(320, 180).greyscale().raw().toBuffer())].sort((p, q) => p - q), at = (p) => g[Math.floor(p * (g.length - 1))];
      told[n].push([g.reduce((p, q) => p + q, 0) / g.length, at(0.1), at(0.5), at(0.9), at(0.99)]);
      tiles.push({ input: await sharp(jpg).resize(800, 450).toBuffer(), left: names.indexOf(n) * 800, top: times.indexOf(t) * 450 });
    }
  }
  for (const n of names) console.log(`${n.padEnd(6)} ${['mean', '10 %', '50 %', '90 %', '99 %'].map((w, i) => `${w} ${told[n].map((r) => String(Math.round(r[i])).padStart(3)).join(' ')}`).join(' | ')}`);
  await sharp({ create: { width: names.length * 800, height: times.length * 450, channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 88 }).toFile(path.join(out, 'sheet.jpg'));
  code = 0;
} catch (e) { console.error(e.message.slice(0, 500)); } finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
  await server.close?.();
  process.exit(code);
}
