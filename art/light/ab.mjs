// What does one way of drawing cost against another? Both take turns in the same flight, 90 pictures each, so whatever else the PC does disturbs both alike.
//   node art/light/ab.mjs --as O2 [--seconds 40] [--q high]     (through the queue). Now: the mirror with the picture's kind of target against colour alone.
import { parseArgs } from '../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { neighbours } from '../../tools/lib/queue.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';
const a = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname);
const view = await openView(root, a.as ?? 'O2', 'ab'), { server, url } = await serve(root, view.dir), browser = await launch({});
setTimeout(() => process.exit(1), 170000).unref();
let code = 1;
try {
  const { page } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ debug: '', perf: '', q: a.q ?? 'high', seed: '1' }) }), beside = new Set(neighbours());
  const r = await page.evaluate(async (seconds) => {
    const h = window.__bluehour, e = h.engine, { target } = e.modules.light.lab.mirror, moved = target.textures[1], frame = () => new Promise(requestAnimationFrame), key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
    const ways = { both: () => { target.textures[1] = moved; }, alone: () => { target.textures.length = 1; } }, told = { both: [], alone: [] };
    h.bot(true);
    const end = performance.now() + seconds * 1000;
    // The first round of each builds its shaders and does not count.
    for (let round = 0; performance.now() < end || round < 6; round++) for (const name of round % 2 ? ['both', 'alone'] : ['alone', 'both']) {
      while (e.starting || e.ctx.run.phase !== 'flying') { key('keydown'); await frame(); key('keyup'); for (let i = 0; i < 30; i++) await frame(); }
      ways[name]();
      for (let i = 0; i < (round < 2 ? 120 : 12); i++) await frame();
      h.perf(true);
      for (let i = 0; i < 90; i++) await frame();
      const p = h.perf(true);
      if (round > 1) told[name].push([p.gpuMs.p50, p.cpuMs.p50, p.gpuMs.p95, p.cpuMs.p95]);
    }
    ways.both();
    return told;
  }, Number(a.seconds ?? 40));
  const middle = (l) => [...l].sort((p, q) => p - q)[l.length >> 1];
  for (const n of Object.keys(r)) console.log(`${n.padEnd(6)} ${r[n].length} rounds, card p50 ${middle(r[n].map((x) => x[0]))} p95 ${middle(r[n].map((x) => x[2]))}, processor p50 ${middle(r[n].map((x) => x[1]))} p95 ${middle(r[n].map((x) => x[3]))} ms`);
  const d = r.both.map((x, i) => x[0] - r.alone[i][0]), c = r.both.map((x, i) => x[1] - r.alone[i][1]);
  console.log(`both - alone, middle of the pairs: card ${middle(d).toFixed(2)}, processor ${middle(c).toFixed(2)} ms. Beside: ${[...beside, ...neighbours()].join(', ') || 'nobody'}`);
  code = 0;
} catch (e) { console.error(e.message.slice(0, 600)); } finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
  await server.close?.();
  process.exit(code);
}
