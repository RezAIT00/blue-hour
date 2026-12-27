// Can a player change the quality in the middle of a run, and does the card survive it?
//   node src/core/tools/tiers.mjs --as O1 [--backend webgl2] [--line low,high,medium]      takes its own turn, about 40 s
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname);
await takeTurn();
const view = await openView(root, args.as, 'tiers'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 0;
const line = (args.line ?? 'low,high,medium,low').split(','), backend = args.backend ?? 'webgpu';
try {
  // Without ?q=, as a player has it: what the settings keep decides.
  const { page, problems } = await openGame(browser, url, { width: 1280, height: 720, query: new URLSearchParams({ debug: '', fine: '1', seed: '1', ...(args.backend ? { backend } : {}) }) });
  for (const q of line) {
    const t = Date.now(), now = await page.evaluate(() => window.__bluehour.info().quality ?? window.__bluehour.engine.ctx.quality);
    if (now !== q) {
      // The way the settings do it. WebGPU changes in the middle of the flight, WebGL 2 with a fresh page.
      await page.evaluate(async (q) => {
        window.old = true;
        localStorage.setItem('bluehour.settings', JSON.stringify({ quality: q }));
        window.__bluehour.engine.events.emit('qualityRequested', { quality: q });
      }, q);
      try {
        await page.waitForFunction(([q, fresh]) => (!fresh || !window.old) && window.__bluehour?.engine.ctx?.quality === q && window.__bluehour.engine.ready && !window.__bluehour.engine.starting && document.getElementById('boot').hidden, [q, backend === 'webgl2'], { timeout: 60000 });
      } catch {
        console.log(`FAIL  ${backend} ${q}: not there after 60 s: ${await page.evaluate(() => { const e = window.__bluehour?.engine; return JSON.stringify({ address: location.search, boot: document.getElementById('boot').innerText.slice(-80), quality: e?.ctx?.quality, ready: e?.ready, starting: e?.starting, lost: e?.lost, boots: e?.bootMs, faults: e?.faults.slice(0, 3).map((f) => f.message.slice(0, 200)) }); }).catch(String)}`);
        code = 1;
        break;
      }
    }
    const took = Date.now() - t;
    const r = await page.evaluate(async (fresh) => {
      const h = window.__bluehour, e = h.engine, frame = () => new Promise(requestAnimationFrame);
      h.bot(true);
      if (fresh || e.ctx.run.phase === 'ready') await h.load({ seed: 1 });
      h.play();
      const { distance } = e.ctx.courier;
      for (const until = performance.now() + 5000; performance.now() < until && !e.lost;) await frame();
      const { memory } = e.renderer.info;
      return { q: e.ctx.quality, lost: e.lost, metres: Math.round(e.ctx.courier.distance - distance), textures: memory.textures, mb: Math.round((memory.texturesSize ?? memory.total ?? 0) / 1048576), faults: e.faults.length };
    }, backend === 'webgl2');
    const good = r.q === q && !r.lost && !r.faults && r.metres > 20;
    if (!good) code = 1;
    console.log(`${good ? 'pass' : 'FAIL'}  ${backend} ${q}: ${now === q ? 'from the start' : `there after ${took} ms`}, then ${r.metres} m in 5 s, ${r.textures} textures, ${r.mb} MB${r.lost ? ', THE CARD WAS LOST' : ''}`);
    if (r.lost) break;
  }
  if (problems.length) { console.log(problems.slice(0, 8).join('\n').slice(0, 1500)); code = 1; }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
