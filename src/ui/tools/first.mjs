// The first flight as a stranger sees it: a thumb that is late, with every lesson and text, a picture every so many seconds on one sheet. Through the queue, about a minute:
//   $Q node src/ui/tools/first.mjs [--seed 5001 --late 0.18 --to 30 --every 1.5 --size 390x844 --q medium --out out/O5/g2/first] [--plan 1: only says how the run goes]
// When the run ends before `--to` it also shows the end and the first steps of the second try.
// It also counts: no two lessons at once, none that changes before one could read it.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { bundle, open } from '../../game/tools/bundle.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), out = path.resolve(root, args.out ?? 'out/O5/g2/first'), began = Date.now();
const seed = Number(args.seed ?? 5001), late = Number(args.late ?? 0.18), to = Number(args.to ?? 30), every = Number(args.every ?? 1.5), [width, height] = (args.size ?? '390x844').split('x').map(Number), touch = width < height;
fs.mkdirSync(out, { recursive: true });
// What the thumb presses, without a browser: the bot, late, and never for less than a tenth of a second.
const m = await import(await bundle('first-ui')), house = await open(m), { courier: c, run } = house.ctx, keys = [], WAITS = 150;
house.parts.game.pilot.space = 0.7;
house.parts.game.pilot.ease = 1.5;
house.start(seed);
{
  const q = Array(Math.round(late * 120)).fill(false);
  let b = false, held = 99;
  while (house.time < to + 5 && run.phase !== 'over') {
    q.push(house.bot(1));
    const want = q.shift();
    if (want !== b && held >= 12) { b = want; held = 0; }
    held++;
    keys.push(b);
    house.step(b);
  }
}
console.log(`seed ${seed}, ${late} s late: ${run.phase} at ${house.time.toFixed(1)} s, ${c.distance.toFixed(0)} m, ${run.tokens} checks, ${run.deliveries} parcels`);
if (args.plan) process.exit(0);
const ended = run.phase === 'over';
const parts = [[WAITS, ''], [1, 'C']];
for (const k of keys) { const last = parts.at(-1), what = k ? 'B' : ''; if (last[1] === what) last[0]++; else parts.push([1, what]); }
// The end is looked at for four seconds, then she flies again.
if (ended) parts.push([Math.round(4 * 120), ''], [1, 'C'], [70, 'B'], [40, ''], [30, 'B'], [40, ''], [40, 'B'], [600, '']);
const inputs = parts.map(([n, w]) => `${n}:${w}`).join(',');
const view = await openView(root, args.as ?? 'O5', 'first'), { server, url } = await serve(root, view.dir, {}), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders/O5') });
let bad = 0;
try {
  const { page, problems } = await openGame(browser, url, { width, height, touch, query: new URLSearchParams({ harness: '', q: args.q ?? 'medium', seed: String(seed) }) });
  await page.evaluate(async ([s, i]) => { localStorage.clear(); const h = window.__bluehour; h.bot(false); await h.load({ seed: s, inputs: i }); }, [seed, inputs]);
  const shots = [], said = [], n = Math.ceil(to / every);
  for (let i = 0; i <= n; i++) {
    const now = await page.evaluate(async (pictures) => {
      const h = window.__bluehour, log = [];
      for (let k = 0; k < pictures; k++) {
        await h.step(1);
        const seen = (q) => { const e = document.querySelector(q); return e && !e.classList.contains('off') && getComputedStyle(e).display !== 'none' ? e.textContent.trim() : ''; }, { run: r, courier: her } = h.engine.ctx;
        if (r.phase === 'flying') log.push([her.distance, seen('#ui .play .hint'), seen('#ui .play .say')]);
      }
      return log;
    }, i ? Math.round(every * 60) : 30);
    said.push(...now);
    const file = path.join(out, `${String(i).padStart(2, '0')}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
  }
  // Every text with how long it stood. Two at once are one too many.
  let both = 0, last = '', since = 0;
  said.forEach(([metre, hint, say], i) => {
    if (hint && say) both++;
    const text = hint || say;
    if (text === last && i < said.length - 1) return;
    if (last) console.log(`  ${((i - since) / 60).toFixed(1).padStart(5)} s from metre ${said[since][0].toFixed(0).padStart(3)}: ${last}`);
    if (last && (i - since) / 60 < 0.7 && i < said.length - 1 && metre > said[since][0]) // not the one that the hit cut short
      { bad++; console.log('    TOO SHORT to read'); }
    last = text; since = i;
  });
  if (both > 20) { bad++; console.log(`  TWO TEXTS AT ONCE for ${(both / 60).toFixed(1)} s`); }
  const W = Math.round((height > width ? 300 : 640)), H = Math.round((W * height) / width), across = height > width ? 8 : 4;
  await sharp({ create: { width: across * (W + 4), height: Math.ceil(shots.length / across) * (H + 4), channels: 3, background: '#000' } })
    .composite(await Promise.all(shots.map(async (f, i) => ({ input: await sharp(f).resize(W, H).toBuffer(), left: (i % across) * (W + 4), top: Math.floor(i / across) * (H + 4) })))).jpeg({ quality: 88 }).toFile(path.join(out, 'sheet.jpg'));
  for (const p of problems) { bad++; console.log(p); }
} catch (e) { bad++; console.error(String(e.stack ?? e)); } finally { await browser.close(); await server.close(); }
console.log(`${bad ? `HAS ERRORS (${bad})` : 'GOOD'}  ${out}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
process.exit(bad ? 1 : 0);
