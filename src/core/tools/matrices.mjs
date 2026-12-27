// Does every object stand where its parents put it, though most of the scene is not looked at any more in most pictures (`onlyWhatMoved`,
// `restsInside` in src/core/three-inside.ts)? Flies 900 m, so the origin moves twice, and works every matrix out anew at 60 places.
//   node src/core/tools/matrices.mjs --as O1 [--q low] [--seed 1]      takes its own turn, about 30 s
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname);
await takeTurn();
const view = await openView(root, args.as, 'shoot'), { server, url } = await serve(root, view.dir), browser = await launch();
setTimeout(() => { console.error('stopped after 120 s'); process.exit(1); }, 120000).unref();
const failures = [];
try {
  const { page, problems } = await openGame(browser, url, { width: 640, height: 360, query: new URLSearchParams({ harness: '', q: args.q ?? 'low', seed: args.seed ?? '1' }) });
  const r = await page.evaluate(async (seed) => {
    const h = __bluehour, e = h.engine, wrong = new Map();
    let checked = 0, shifts = 0, last = null;
    h.bot(true);
    await h.load({ seed });
    const look = (o, metres) => {
      const p = o.parent, m = o.matrixWorld.elements;
      if (p && o.matrixWorldAutoUpdate) {
        if (o.matrixAutoUpdate) o.updateMatrix();
        const want = o.matrix.clone().premultiply(p.matrixWorld).elements;
        checked++;
        for (let i = 0; i < 16; i++) if (Math.abs(want[i] - m[i]) > 1e-6 * Math.max(1, Math.abs(m[i]))) { const names = []; for (let q = o; q; q = q.parent) names.unshift(q.name || q.type); wrong.set(names.join(' / '), `${metres.toFixed(0)} m, number ${i}: ${m[i]} for ${want[i]}`); break; }
      }
      for (const c of o.children) look(c, metres);
    };
    for (let i = 0; i < 60; i++) {
      await h.skip(1);
      await h.step(1);
      const { distance, phase } = e.ctx.run, z = e.ctx.originOffset.z;
      if (last !== null && z !== last) shifts++;
      last = z;
      look(e.scene, distance);
      if (phase !== 'flying') await h.load({ seed: seed + i });
    }
    return { checked, shifts, wrong: [...wrong], errors: h.errors ?? [] };
  }, Number(args.seed ?? 1));
  console.log(`${r.checked} matrices looked at, the origin moved ${r.shifts} times, ${r.wrong.length} objects stand wrong`);
  for (const [name, what] of r.wrong.slice(0, 20)) console.log(`  ${name}: ${what}`);
  if (r.wrong.length) failures.push(`${r.wrong.length} objects stand wrong`);
  if (!r.shifts) failures.push('the origin never moved, this proves nothing');
  failures.push(...problems);
} catch (error) { failures.push(String(error.stack ?? error)); }
await browser.close();
await server.close();
for (const f of failures.slice(0, 8)) console.log(`FAIL  ${String(f).slice(0, 600)}`);
console.log(failures.length ? 'HAS ERRORS' : 'GOOD');
process.exit(failures.length ? 1 : 0);
