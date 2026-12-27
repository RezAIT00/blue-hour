// What the mirror and the picture draw, by object, heaviest first: node art/light/weigh.mjs --as O2 [--shots chase,wet] [--shots-file x.json] [--seed 1] (through the queue)
import fs from 'node:fs';
import { parseArgs } from '../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';

const args = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname);
const view = await openView(root, args.as, 'shoot'), { server, url } = await serve(root, view.dir), browser = await launch();
setTimeout(() => process.exit(1), 90000).unref();
let code = 1;
try {
  const { page } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: args.q ?? 'high', seed: args.seed ?? '1' }) });
  if (args['shots-file']) await page.evaluate((s) => window.__bluehour.addShots(s), JSON.parse(fs.readFileSync(args['shots-file'], 'utf8')));
  for (const shot of (args.shots ?? 'chase').split(',')) {
    const passes = await page.evaluate(async (name) => {
      const h = window.__bluehour, r = h.engine.ctx.renderer, seen = new Map();
      r.setRenderObjectFunction((o, scene, camera, geometry, material, group, ...rest) => {
        const key = r.info.calls, n = geometry.index ? geometry.index.count : geometry.attributes.position.count;
        if (!seen.has(key)) seen.set(key, { camera: camera.name || camera.type, far: camera.far, flipped: camera.matrixWorld.elements[13] < 0, items: [] });
        const up = []; for (let p = o; p && up.length < 5; p = p.parent) if (p.name) up.push(p.name);
        seen.get(key).items.push([up.join(' < '), Math.round((Math.min(n, geometry.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : 1)), !!(o.userData.coarse?.isBufferGeometry || geometry.userData.coarse?.isBufferGeometry), material.name || material.type]);
        r.renderObject(o, scene, camera, geometry, material, group, ...rest);
      });
      await h.shot(name);
      r.setRenderObjectFunction(null);
      return [...seen.values()].filter((p) => p.items.length > 3).slice(-4);
    }, shot);
    const last = new Map(passes.map((p) => [p.flipped ? 'mirror' : 'picture', p]));
    for (const [what, p] of last) {
      const sum = new Map();
      for (const [n, t, c] of p.items) { const s = sum.get(n) ?? [0, 0, c]; s[0]++; s[1] += t; sum.set(n, s); }
      console.log(`\n${shot} ${what}: ${p.items.length} draws, ${(p.items.reduce((a, q) => a + q[1], 0) / 1e6).toFixed(2)} M triangles`);
      for (const [n, [d, t, c]] of [...sum].sort((a, b) => b[1][1] - a[1][1]).slice(0, +(args.lines ?? 16))) console.log(`  ${String(t).padStart(8)}  ${String(d).padStart(3)}x ${c ? 'has coarse' : '          '}  ${n.slice(0, 110)}`);
    }
  }
  code = 0;
} catch (e) { console.error(e); } finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
  server.close?.();
  process.exit(code);
}
