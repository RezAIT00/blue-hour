// How long from the hit until she flies again? On the display clock, with the keys of a player. Through the queue, about 40 s:
//   $Q node src/ui/tools/again.mjs [--runs 5]
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), view = await openView(root, args.as ?? 'O5', 'again'), { server, url } = await serve(root, view.dir, {}), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders/O5') });
let code = 1;
try {
  const { page, problems } = await openGame(browser, url, { width: 1280, height: 720, query: new URLSearchParams({ q: args.q ?? 'high', seed: '1' }) });
  await page.evaluate(() => {
    const e = window.__bluehour.engine, w = (window.seen = { rows: [], hit: 0, over: 0, press: 0, flying: 0, drawn: 0, longest: 0, last: performance.now() });
    e.ctx.events.on('hit', () => { w.hit = performance.now(); });
    addEventListener('keydown', (k) => { if (k.code === 'Space' && !k.repeat && e.ctx.run.phase === 'over') { w.press = performance.now(); w.flying = w.drawn = w.longest = 0; } }, true);
    let was = '', pictures = 0;
    const look = () => {
      const now = performance.now(), phase = e.starting ? 'setting up' : e.ctx.run.phase;
      if (phase === 'over' && was !== 'over') w.over = now;
      if (w.press && !w.drawn) w.longest = Math.max(w.longest, now - w.last);
      if (w.press && !w.flying && phase === 'flying') { w.flying = now; pictures = e.pictures; }
      if (w.flying && !w.drawn && e.pictures > pictures) { w.drawn = now; w.rows.push({ over: w.over - w.hit, flying: w.flying - w.press, drawn: w.drawn - w.press, longest: w.longest, metre: e.ctx.courier.distance }); w.press = 0; }
      was = phase; w.last = now;
      requestAnimationFrame(look);
    };
    look();
  });
  const phase = (p) => page.waitForFunction((q) => !window.__bluehour.engine.starting && window.__bluehour.engine.ctx.run.phase === q, p, { timeout: 40000, polling: 30 });
  await page.waitForTimeout(500);
  await page.keyboard.press('Space');
  for (let i = 0; i < Number(args.runs ?? 5); i++) {
    await phase('flying');
    await phase('over'); // she runs along the road into the first lorry
    // Every other time somebody in a hurry: too early, but the finger stays down.
    await page.waitForTimeout(i % 2 ? 480 : 700 + 60 * i);
    await page.keyboard.press('Space', { delay: i % 2 ? 400 : 60 });
    await page.waitForFunction((n) => window.seen.rows.length > n, i, { timeout: 8000 });
  }
  const rows = await page.evaluate(() => window.seen.rows), ms = (v) => `${v.toFixed(0)} ms`;
  for (const r of rows) console.log(`hit to the end screen ${ms(r.over)}, press to flying ${ms(r.flying)}, first picture ${ms(r.drawn)}, longest picture in between ${ms(r.longest)}, at ${r.metre.toFixed(1)} m`);
  code = problems.length || rows.some((r) => r.drawn > 1000) ? 1 : 0;
  for (const p of problems) console.log(p);
} catch (e) { console.error(String(e.stack ?? e)); } finally { await browser.close(); await server.close(); }
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
