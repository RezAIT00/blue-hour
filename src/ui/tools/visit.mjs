// Somebody comes for the first time: the plain address, an empty store, no pad and no word of a tool. The clock is the real one. Through the queue, about a minute and a half:
//   $Q node src/ui/tools/visit.mjs [--as O5 --out out/O5/g3/visit --size 1920x1080 --url http://127.0.0.1:5300/]
// Title, first flight with a clumsy thumb (nothing may end it in 30 s), the end, the second flight, then the seventh, which is everybody's, and "Forget everything".
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), out = path.resolve(root, args.out ?? 'out/O5/g3/visit'), [width, height] = String(args.size ?? '1920x1080').split('x').map(Number), began = Date.now();
fs.mkdirSync(out, { recursive: true });
let own = null;
if (!args.url) own = await serve(root, (await openView(root, args.as ?? 'O5', 'visit')).dir, {});
const browser = await launch({ shaders: path.join(root, 'out/tmp/shaders/O5') });
let bad = 0;
const check = (good, text) => { if (!good) bad++; console.log(`${good ? '  ' : '  WRONG: '}${text}`); };
try {
  const { page, problems } = await openGame(browser, args.url ?? own.url, {
    width, height, query: new URLSearchParams(),
    opened: (p) => p.addInitScript(() => {
      if (!sessionStorage.getItem('visit')) { localStorage.clear(); sessionStorage.setItem('visit', '1'); }
      navigator.getGamepads = undefined; // a browser that knows none
      const Own = window.AudioContext; window.ears = [];
      window.AudioContext = class extends Own { constructor(...a) { super(...a); window.ears.push(this); } };
    }),
  });
  const state = () => page.evaluate(() => { const e = window.__bluehour.engine, { run, courier, pieces } = e.ctx, own = JSON.parse(localStorage.getItem('bluehour.kept') ?? '{}'); return {
    phase: run.phase, metres: courier.distance, height: courier.altitude, checks: run.tokens, parcels: run.deliveries, runs: own.runs ?? 0, sound: window.ears.map((a) => a.state).join(','), on: document.querySelector('#ui section.on')?.className ?? '',
    first: pieces.flatMap((p) => p.hazards).filter((h) => h.at < 320).map((h) => [h.at, h.x, h.y]), text: document.body.innerText.replace(/\s+/g, ' ').trim() }; });
  const until = async (what, fine, seconds = 20) => { const end = Date.now() + seconds * 1000; let s; do { s = await state(); if (fine(s)) return s; await page.waitForTimeout(50); } while (Date.now() < end); throw new Error(`waited for "${what}": ${JSON.stringify(s)}`); };
  const picture = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });
  const gentle = (s) => s.first.length > 5 && s.first.every(([, x, y]) => Math.abs(x) > 3 || y > 16);
  const clean = (s) => !/debug|fault|undefined|NaN|fps|error/i.test(s.text);
  // A thumb that presses and lets go as it likes.
  const thumb = async (seconds, stop) => {
    const end = Date.now() + seconds * 1000; let down = false, n = 7;
    while (Date.now() < end) { n = (n * 16807) % 2147483647; down = !down; await (down ? page.keyboard.down('Space') : page.keyboard.up('Space')); await page.waitForTimeout(90 + (n % 520)); if (stop && await stop()) break; }
    if (down) await page.keyboard.up('Space');
  };
  await page.waitForTimeout(1200);
  let s = await state();
  await picture('1-title');
  check(s.phase === 'ready' && s.on.includes('title') && clean(s), `title: ${s.text}`);
  check(gentle(s), `the first street is gentle: ${s.first.length} things, all beside her lane or far above`);
  const t0 = Date.now();
  await page.keyboard.down('Space'); await page.waitForTimeout(250); await page.keyboard.up('Space');
  s = await until('off', (q) => q.phase === 'flying', 5);
  await page.waitForTimeout(300);
  s = await state();
  check(/running/.test(s.sound), `sound after the first press: ${s.sound || 'none'}`);
  await thumb(5); await picture('2-first');
  await thumb(30.4 - (Date.now() - t0) / 1000);
  s = await state(); await picture('3-first-30s');
  check(s.phase === 'flying' && clean(s), `after ${((Date.now() - t0) / 1000).toFixed(1)} s of a clumsy thumb: ${s.phase}, ${s.metres.toFixed(0)} m, ${s.checks} checks, ${s.parcels} parcels`);
  await page.keyboard.down('Space'); // now held until something stops her
  await until('something stops her', (q) => q.phase === 'over', 45); // the ceiling is watched from 600 m on
  await page.keyboard.up('Space');
  s = await until('the end', (q) => q.on.includes('over'), 8);
  await page.waitForTimeout(900); await picture('4-end');
  check(s.runs === 1 && clean(s), `the end, ${s.runs} run in the book: ${(await state()).text}`);
  await page.keyboard.press('Space');
  s = await until('the second flight', (q) => q.phase === 'flying' && q.metres < 30, 6);
  check(gentle(s), 'the second street is gentle too');
  await thumb(4); await picture('5-second');
  // The seventh flight: six are in the book.
  await page.evaluate(() => { const k = JSON.parse(localStorage.getItem('bluehour.kept')); k.runs = 6; localStorage.setItem('bluehour.kept', JSON.stringify(k)); });
  const again = async (act) => { await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), act()]); await page.waitForFunction(() => '__bluehourReady' in window); await page.evaluate(() => window.__bluehourReady); await page.waitForTimeout(500); return state(); };
  s = await again(() => page.reload());
  check(!gentle(s) && s.first.some(([at, x]) => at < 100 && x === 0), `the seventh is everybody's street: first thing at ${s.first[0]?.[0].toFixed(0)} m`);
  const press = (name) => page.locator('#ui section.on').getByRole('button', { name }).click();
  await press('Settings'); await page.waitForTimeout(300); await press('Forget everything'); await page.waitForTimeout(200); await picture('6-forget');
  s = await again(() => press(/^Sure/));
  check(gentle(s) && s.runs === 0 && !/Farthest/.test(s.text), 'after "Forget everything" it is the first visit again');
  for (const p of problems) check(false, String(p).slice(0, 300));
} catch (e) { bad++; console.error(String(e.stack ?? e)); } finally { await browser.close(); await own?.server.close(); }
console.log(`${bad ? `HAS ERRORS (${bad})` : 'GOOD'}  ${out}  ${((Date.now() - began) / 1000).toFixed(1)} s`);
process.exit(bad ? 1 : 0);
