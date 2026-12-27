// The ways a player takes between the start line, a run and a photograph, on the display clock and without the harness holding the clock.
//   node src/core/tools/ways.mjs --as O1 [--backend webgl2] [--q low]      takes its own turn, about 40 s
// Start line, go, back to the start line (`input.home`), go, a photograph, stopped, once more. Then a turned phone, and the graphics card is taken away three times.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname), out = path.join(root, 'out/O1/ways');
await takeTurn();
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, args.as, 'ways'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 0;
const say = (good, text) => { console.log(`${good ? 'pass' : 'FAIL'}  ${text}`); if (!good) code = 1; };
try {
  const { page, problems } = await openGame(browser, url, { width: 1280, height: 720, query: new URLSearchParams({ debug: '', fine: '0.7', q: args.q ?? 'high', seed: '1', ...(args.backend ? { backend: args.backend } : {}) }) });
  const r = await page.evaluate(async () => {
    const h = window.__bluehour, e = h.engine, frame = () => new Promise(requestAnimationFrame), wait = async (ms) => { const until = performance.now() + ms; while (performance.now() < until) await frame(); };
    const until = async (what, ms = 6000) => { const t = performance.now(); while (!what()) { if (performance.now() - t > ms) return -1; await frame(); } return Math.round(performance.now() - t); };
    const key = async () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); await wait(80); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); };
    const { input } = e.modules, sample = input.sample.bind(input), rows = [], phase = () => (e.starting ? 'setting up' : e.ctx.run.phase);
    let home = false;
    input.sample = (o) => { sample(o); if (home) o.home = true; };
    const note = (name, good, more = '') => rows.push([name, good, `${more} phase ${phase()}, seed ${e.seed}, ${e.ctx.courier.distance.toFixed(1)} m`]);
    await wait(500);
    note('she waits at the start line', phase() === 'ready');
    await key();
    note('the button starts the run', (await until(() => phase() === 'flying')) >= 0);
    await wait(1500);
    const { seed } = e;
    home = true;
    let ms = await until(() => phase() === 'ready' && e.seed !== seed);
    home = false;
    await wait(800);
    note('back to the start line, and she waits there', ms >= 0 && phase() === 'ready' && e.ctx.courier.distance < 2, `${ms} ms,`);
    await key();
    note('from there the button starts again', (await until(() => phase() === 'flying')) >= 0);
    await wait(700);
    const t = performance.now(), from = e.pictures, taken = e.ctx.photograph(), drawn = await until(() => e.photo === null), blob = await taken, took = Math.round(performance.now() - t);
    note('a photograph within two seconds', blob.size > 1e5 && took < 2000, `${(blob.size / 1024).toFixed(0)} KB in ${took} ms (${drawn} for the drawing), ${e.pictures - from} pictures went by, afterwards drawn at ${e.ctx.light.fineness},`);
    const png = Array.from(new Uint8Array(await blob.arrayBuffer()));
    // She lets go of everything until something stops her, or she runs for a while.
    h.bot(true);
    h.botSkill(0);
    ms = await until(() => phase() === 'over', 45000);
    note('a run without care ends', ms >= 0, `after ${(ms / 1000).toFixed(1)} s,`);
    h.bot(false);
    await wait(900);
    const began = performance.now();
    for (let i = 0; i < 8 && phase() !== 'flying'; i++) { await key(); await until(() => phase() === 'flying', 700); }
    note('one more try', phase() === 'flying', `${Math.round(performance.now() - began)} ms,`);
    return { rows, png, faults: e.faults.map((f) => `${f.module} ${f.phase}: ${f.message}`) };
  });
  for (const [name, good, more] of r.rows) say(good, `${name}: ${more}`);
  fs.writeFileSync(path.join(out, 'photograph.png'), Buffer.from(r.png));
  const { width, height } = await sharp(Buffer.from(r.png)).metadata(), { channels } = await sharp(Buffer.from(r.png)).stats();
  say(width === 1280 && height === 720 && channels[2].mean > 8 && channels[0].stdev > 5, `the photograph is ${width} x ${height}, mean ${channels.slice(0, 3).map((c) => c.mean.toFixed(0)).join(' ')}`);
  for (const [name, w, height2] of [['held upright', 390, 844], ['turned', 844, 390]]) {
    await page.setViewportSize({ width: w, height: height2 });
    await page.waitForTimeout(500);
    const size = await page.evaluate(() => { const { canvas } = window.__bluehour.engine.options; return [canvas.width, canvas.height, window.__bluehour.engine.camera.aspect]; });
    say(Math.abs(size[0] / size[1] - w / height2) < 0.02 && Math.abs(size[2] - w / height2) < 0.02, `${name}: picture ${size[0]} x ${size[1]}`);
    await page.screenshot({ path: path.join(out, `${name.replaceAll(' ', '-')}.png`) });
  }
  // The driver restarts: once the same again, the second time with less, the third time the player is told.
  const seen = problems.length;
  for (const [turn, what] of ['begins again', 'begins again with less', 'tells the player'].entries()) {
    const before = await page.evaluate(() => {
      const { renderer } = window.__bluehour.engine, { backend } = renderer;
      if (backend.device) { backend.device.destroy(); renderer.onDeviceLost({ message: 'taken away by ways.mjs', reason: null }); } else backend.gl.getExtension('WEBGL_lose_context').loseContext();
      window.old = true;
      return performance.timeOrigin;
    });
    if (turn < 2) {
      await page.waitForFunction(() => !window.old && window.__bluehour?.engine.ctx?.run.phase === 'ready' && !window.__bluehour.engine.starting && document.getElementById('boot').hidden, null, { timeout: 40000 });
      const { took, card, q } = await page.evaluate((b) => ({ took: performance.now() + performance.timeOrigin - b, card: localStorage.getItem('bluehour.card'), q: window.__bluehour.engine.ctx.quality }), before);
      say(turn === 0 ? !card : /atMost/.test(card ?? '') && q === (args.q ? 'low' : 'medium'), `the card is gone, the page ${what}: she stands at the start line, page lived ${(took / 1000).toFixed(0)} s in all, kept ${card}, drawn in ${q}`);
    } else {
      await page.waitForTimeout(2000);
      const text = await page.evaluate(() => (window.old && !document.getElementById('boot').hidden ? document.getElementById('boot').innerText : ''));
      say(/stopped/.test(text), `the card is gone for the third time, the page ${what}: ${text.replace(/\s+/g, ' ').slice(0, 160)}`);
      await page.screenshot({ path: path.join(out, 'card-gone.png') });
    }
  }
  // What the page says about the card we took away is no fault. Everything else is.
  for (let i = problems.length - 1; i >= seen; i--) if (/graphics card stopped|device|context lost|CONTEXT_LOST/i.test(problems[i])) problems.splice(i, 1);
  if (r.faults.length || problems.length) { console.log([...r.faults, ...problems].join('\n')); code = 1; }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
