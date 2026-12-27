// Is there a head under every umbrella? The critic's match shot `wet`, then every walker from the front, the side and behind at 3 m and from the height of the chase, the camera put where each of them is by then.
// Through the queue: node art/people/heads.mjs --out out/O4/heads [--gloss 1,0.4]. O4.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), out = path.resolve(root, a.out ?? 'out/O4/heads');
const view = await openView(root, a.as ?? 'O4', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4s') });
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1' }) });
  await page.waitForFunction(() => { let there = false; window.__bluehour.engine.scene.traverse((o) => { if (o.name === 'people' && o.isSkinnedMesh) there = true; }); return there; }, null, { timeout: 60000 });
  const all = JSON.parse(fs.readFileSync(path.join(root, 'tools/critic/match.json'), 'utf8')), wet = (all.shots ?? all).find((q) => q.name === 'wet');
  console.log(await page.evaluate(async ({ wet, gloss }) => {
    const h = window.__bluehour, e = h.engine, said = [], { links } = await import('/src/materials/links.ts'), spots = links.ambient.contacts.all, save = async (n) => fetch(`/__save/${n}.png`, { method: 'POST', body: await h.capture('image/png', undefined, 0) });
    let cloth; e.scene.traverse((o) => { if (o.name === 'people') cloth = o.material; });
    h.addShots([wet]); await h.shot('wet'); await save('wet');
    const zero = e.camera.getWorldPosition(e.camera.position.clone()).z + wet.at;
    for (const [who, x, from, to] of [['cream', 5.8, 118, 133], ['grey', -5.6, 116, 139], ['rain', -5.72, 82, 111]]) for (const [side, p, mm, up] of [['front', [0, 1.7, 3], 36, 1.12], ['side', [-Math.sign(x) * 3, 1.85, 0], 36, 1.12], ['behind', [0.15, 1.7, -3], 36, 1.12], ['chase', [-x * 0.9, 3.1, -9], 60, 1]]) {
      const c = spots.filter((q) => q.halfWidth === 0.085 && Math.abs(q.at.x - x) < 0.4 && zero - q.at.z > from && zero - q.at.z < to); if (!c.length) { said.push(`${who} not there`); if (side === 'front') { h.addShots([{ ...wet, name: `${who}-find`, at: from + 8, position: [0, 2, 0], target: [x, 1, 4], rollDegrees: 0, shiftY: 0 }]); await h.shot(`${who}-find`); } continue; }
      const at = zero - c.reduce((s, q) => s + q.at.z, 0) / c.length + 0.35, name = `${who}-${side}`; h.addShots([{ name, space: 'block', block: 'canalGrand', at, position: [x + p[0], p[1], p[2]], target: [x, up, 0], focalLengthMm: mm, time: 0.3, empty: true, night: 0, rain: 0 }]);
      await h.shot(name); await save(name); said.push(`${name} at ${at.toFixed(1)}`);
      if (side === 'behind') for (const g of gloss) { const was = cloth.specularIntensity; cloth.specularIntensity = g; for (let i = 0; i < 16; i++) e.frame(0); await save(`${name}-gloss-${g}`); cloth.specularIntensity = was; }
    }
    return said.join('; ');
  }, { wet, gloss: a.gloss ? String(a.gloss).split(',').map(Number) : [] }).catch((e) => `failed ${e.message.slice(0, 400)}`));
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await server.close(); }
process.exit(0);
