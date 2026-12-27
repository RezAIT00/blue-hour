// Moments of a run in full flight, each under several settings, side by side in full size: for what only shows while she moves (filter, motion blur, what stands in the water).
//   node art/light/flying.mjs --as O2 --out out/O2/flying --at 6.4,11.93 --sets '{"now":{},"b":{"js":"..."}}' [--q high] [--night 1 --rain 1] [--seed 1 --bot 1 --block broomeSpring] [--width 390 --height 844]      (through the queue)
// A set's `js` runs before the flight; `h` is the harness, `m` the path of a module: (await m('/src/materials/ground.ts')).WET
// `--then file.json`: {name: js, …}, tried one after the other at each moment, a tenth of a second apart, without flying there again.
// If it sets `window.says`, what that function gives is written beside every picture. `--js file`: the same for one long set.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';
import { swap } from './swap.mjs';
const a = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), out = path.resolve(root, a.out ?? 'out/O2/flying'), sets = a.js ? { [path.basename(a.js, '.js')]: { js: fs.readFileSync(a.js, 'utf8') } } : JSON.parse(a.sets ?? '{"now":{}}');
const times = String(a.at ?? '6.4,11.93').split(',').map(Number), then = a.then ? Object.entries(JSON.parse(fs.readFileSync(a.then, 'utf8'))) : [], inputs = a.bot ? null : fs.readFileSync(path.join(root, 'src/game/tools/film-g1.txt'), 'utf8').trim(), forced = { ...Object.fromEntries(['night', 'rain'].filter((k) => a[k] !== undefined).map((k) => [k, Number(a[k])])), ...(a.block ? { block: a.block } : {}) };
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, a.as ?? 'O2', 'flying');
swap(root, view, a.swap); // --swap src/core/x.ts=out/O2/x.ts: a try in place of somebody else's file
const { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O2') });
setTimeout(() => process.exit(1), 170000).unref();
let code = 1;
try {
  const { page, problems } = await openGame(browser, url, { width: Number(a.width ?? 1920), height: Number(a.height ?? 1080), query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: a.seed ?? '1' }) });
  for (const [name, set] of Object.entries(sets)) {
    await page.evaluate(async ({ inputs, js, forced, seed }) => {
      const h = window.__bluehour, m = (p) => import(p);
      h.bot(inputs === null);
      await h.load({ seed, forced, ...(inputs === null ? {} : { inputs }) });
      if (js) await (new Function('h', 'm', `return (async () => { ${js} })()`))(h, m);
    }, { inputs, js: set.js, forced, seed: Number(a.seed ?? 1) });
    let now = 0;
    for (const t of times) {
      const jpg = Buffer.from(await page.evaluate(async (wait) => { const h = window.__bluehour, near = Math.min(wait, 0.7); if (wait > near) await h.skip(wait - near); await h.step(Math.max(1, Math.round(near * 60))); return Array.from(new Uint8Array(await (await h.capture('image/jpeg', 0.95)).arrayBuffer())); }, t - now));
      now = t;
      fs.writeFileSync(path.join(out, `${t.toFixed(2)}-${name}.jpg`), jpg);
      const said = await page.evaluate(() => (window.says ? JSON.stringify(window.says()) : ''));
      if (said) console.log(t, name, said);
      for (const [what, js] of then) {
        fs.writeFileSync(path.join(out, `${t.toFixed(2)}-${name}-${what}.jpg`), Buffer.from(await page.evaluate(async (js) => { const h = window.__bluehour, m = (p) => import(p); await (new Function('h', 'm', `return (async () => { ${js} })()`))(h, m); await h.step(2); return Array.from(new Uint8Array(await (await h.capture('image/jpeg', 0.95)).arrayBuffer())); }, js)));
        now += 2 / 60;
      }
    }
  }
  if (problems.length) console.log(problems.slice(0, 6).join('\n').slice(0, 1500));
  code = problems.length ? 1 : 0; console.log('done');
} catch (e) { console.error(e.message.slice(0, 600)); } finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
  await server.close?.();
  process.exit(code);
}
