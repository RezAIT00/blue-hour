// Long Exposure in flight, and the player's photo mode with the lens wide open, seen growing. Through the queue: node art/light/photo.mjs --as O2 --out out/O2/photo [--only long|photo] [--night 1] [--at 9.2] [--q high]
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), out = path.resolve(root, a.out ?? 'out/O2/photo');
const view = await openView(root, a.as ?? 'O2', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O2') });
/** Who takes it: turn round her, up; millimetres, opening, metres away. */
const views = [
  { name: 'back', yaw: 0.35, pitch: 0.1, mm: 50, open: 1.4, away: 3.2 },
  { name: 'front', yaw: 2.7, pitch: -0.12, mm: 85, open: 1.4, away: 3.6 },
  { name: 'low', yaw: 0.9, pitch: -0.5, mm: 28, open: 2.8, away: 2.4 },
];
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1' }) });
  // Long Exposure: with her from the start, the bot flies. The trails need the pictures before, so every one is drawn.
  if (a.only !== 'photo') console.log(await page.evaluate(async (night) => {
    const h = window.__bluehour, e = h.engine, save = (n, b) => fetch(`/__save/${encodeURIComponent(n)}`, { method: 'POST', body: b });
    h.bot(true); await h.load({ seed: 1, forced: { helper: 'longExposure', ...(night ? { night } : {}) } }); h.timeScale(1); const told = [];
    for (const n of [60, 90, 120, 120]) { await h.step(n); const r = e.ctx.run; told.push(`${r.helper ? r.helper.left.toFixed(1) : 'none'} s left, x${r.timeScale.toFixed(2)}`); await save(`long-${told.length}.png`, await h.capture('image/png', 1, 1 / 60)); }
    h.bot(false); return `long: ${told.join('; ')}`;
  }, Number(a.night ?? 0)).catch((x) => `failed: ${x.message.slice(0, 300)}`));
  if (a.only !== 'long') for (const v of views) {
    const said = await page.evaluate(async ({ v, at, inputs }) => {
      const h = window.__bluehour, e = h.engine, c = e.ctx, p = c.photo, save = (n, b) => fetch(`/__save/${encodeURIComponent(n)}`, { method: 'POST', body: b });
      h.bot(false); await h.load({ seed: 1, inputs }); await h.skip(at - 0.4); h.timeScale(1); await h.step(24);
      h.timeScale(0); p.enter(c, c.camera); Object.assign(p, { yaw: v.yaw, pitch: v.pitch, side: 0, lift: 0, mm: v.mm, aperture: v.open, away: v.away });
      for (let i = 0; i < 20; i++) { await h.step(1); await new Promise((r) => setTimeout(r, 50)); } // the lens comes to rest
      const times = [];
      await save(`${v.name}-000.jpg`, await h.capture('image/jpeg', 0.92, 0));
      for (const n of [12, 180]) { const t = performance.now(); await h.step(n); times.push(((performance.now() - t) / n).toFixed(1)); await save(`${v.name}-${String(n).padStart(3, '0')}.png`, await h.capture('image/png', 1, 0)); }
      const told = `${v.name}: focus ${p.focus.toFixed(2)} m, lens ${c.camera.position.toArray().map((x) => x.toFixed(4))}, ${times} ms a picture`;
      p.leave(); await h.step(2);
      return told;
    }, { v, at: Number(a.at ?? 9.2), inputs: a.inputs ?? '178:,61:B,54:,28:B,29:,30:B,29:,1:B,14:,38:B,40:,25:B,41:,14:B,14:,40:B,43:,25:B,41:,54:B,51:,107:B,53:,25:B,28:,29:B,29:,29:B,368:,18:B,46:' }).catch((x) => `failed: ${x.message.slice(0, 300)}`);
    console.log(said);
  }
  if (problems.length) console.log(problems.slice(0, 6).join('\n'));
} finally { await browser.close(); await server.close(); }
process.exit(0);
