// The state after every tick in the real engine in the browser, for same.mjs. O4. Through the queue (it opens a browser):
// node art/courier/ticks.mjs <seeds> [--film seeds] -> out/O4/work/ticks.json. Keys come from out/O4/work/same.json (same.mjs writes it).
// Ways: `skip` never draws; `step` draws every picture; `film` skips to 0.4 s before the hit and then draws in slow motion, as session.mjs films.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
const root = path.resolve(import.meta.dirname, '../..'), i = process.argv.indexOf('--film'), list = (s) => (s ? s.split(',').map(Number) : []), film = i < 0 ? [] : list(process.argv[i + 1]), keys = JSON.parse(fs.readFileSync(path.join(root, 'out/O4/work/same.json'), 'utf8')), out = {}, t0 = Date.now();
const view = await openView(root, 'O4', 'shoot'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4') });
try {
  const { page } = await openGame(browser, url, { width: 640, height: 360, query: new URLSearchParams({ harness: '', q: 'high', seed: '1' }) });
  for (const [seed, way] of [...list(process.argv[2]).map((s) => [s, 'skip']), ...film.flatMap((s) => [[s, 'film'], [s, 'step']])]) {
    const r = await page.evaluate(async ({ seed, way, keys, hitAt }) => {
      const h = window.__bluehour, e = h.engine, rows = [], total = keys.split(',').reduce((n, p) => n + parseInt(p, 10), 0); let at = 0, n = 0;
      h.timeScale(1); h.bot(false); await h.load({ seed, inputs: keys });
      const { courier: c, run: r } = e.ctx, own = e.addToHash;
      e.addToHash = function () { own.call(this); const log = e.events.log; while (at < log.length) if (log[at++].type !== 'jobDone') n++; if (rows.length < total) rows.push([c.position.x, c.position.y, c.position.z, c.velocity.x, c.velocity.y, c.velocity.z, c.orientation.x, c.orientation.w, c.speed, c.distance, c.altitude, c.grounded ? 1 : 0, c.modeTime, c.thrust, c.spool, c.wetness, r.score, r.tokens, r.deliveries, r.multiplier, r.timeScale, r.night, r.rain, n]); };
      try {
        if (way === 'skip') await h.skip(total / 120);
        else { if (way === 'film') { await h.skip(Math.max(0, hitAt - 0.4)); h.timeScale(0.6); } for (let k = 0; rows.length < total && k < 6000; k++) { e.frame(way === 'film' ? 1 / 30 : 1 / 60); if (k % 20 === 19) await e.gpuIdle(); } }
      } finally { delete e.addToHash; h.timeScale(1); }
      const hit = e.events.log.find((x) => x.type === 'hit');
      return { keys, rows, turbine: r.turbine, hit: hit ? `${hit.data.kind} ${hit.data.part} ${hit.time.toFixed(3)} s` : 'no hit' };
    }, { seed, way, keys: keys[seed].keys, hitAt: parseFloat(keys[seed].hit.split(' ')[2]) || 0 });
    (out[seed] ??= {})[way] = r; console.log(((Date.now() - t0) / 1000).toFixed(0), 's', seed, way, r.rows.length, 'ticks', r.hit, 'machine', r.turbine);
  }
} finally { await browser.close(); await server.close(); }
fs.writeFileSync(path.join(root, 'out/O4/work/ticks.json'), JSON.stringify(out)); process.exit(0);
