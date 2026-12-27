// Something on her that nobody painted: one frozen moment, one thing after the other switched off, the same cut of the picture each time.
// Through the queue: node art/courier/suspects.mjs --out out/O4/sus --at 110.25 --block canalGrand --night 1 --cut 1380,530,130,130. O4.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), out = path.resolve(root, a.out ?? 'out/O4/sus');
const view = await openView(root, a.as ?? 'O4', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4s') });
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: 'high', seed: '1' }) });
  console.log(await page.evaluate(async ({ at, block, night, cut }) => {
    const h = window.__bluehour, e = h.engine, [x, y, w, hh] = cut, said = [];
    e.shot = null; h.bot(true); await h.load({ seed: 1, block, forced: { night, rain: night === 1 ? 1 : 0 } });
    for (let n = 0; e.ctx.courier.distance < at && n < 3000; n++) await h.step(1);
    const parts = []; e.scene.traverse((o) => { if (o.name === 'wren') o.traverse((m) => { if (m.isSkinnedMesh) parts.push(m); }); });
    const sheet = new OffscreenCanvas(5 * 330, 330 * 6), g = sheet.getContext('2d'); g.imageSmoothingEnabled = false; g.font = '20px sans-serif'; let k = 0;
    const take = async (name) => {
      for (let i = 0; i < 8; i++) e.frame(0);
      const b = await createImageBitmap(await h.capture('image/png', undefined, 0), x, y, w, hh), c = (k % 5) * 330, r = Math.floor(k / 5) * 330;
      g.drawImage(b, c, r, 325, 325); g.fillStyle = '#ff0'; g.fillText(name, c + 6, r + 20); k++; said.push(name);
    };
    await take('as it is');
    for (const m of parts) if (m.name !== 'trousers') { const v = m.visible; if (!v) continue; m.visible = false; await take(`no ${m.name}`); m.visible = v; }
    for (const m of parts) if (m.visible && m.castShadow && ['trousers', 'webbing', 'jacket'].includes(m.name)) { m.castShadow = false; await take(`no shadow of ${m.name}`); m.castShadow = true; }
    const cloth = parts.find((m) => m.name === 'trousers'); cloth.visible = false; await take('no trousers'); cloth.visible = true;
    const u = cloth.material.userData.uniforms ?? {}; said.push(Object.keys(u).join(','));
    for (const n of ['normalScale', 'detail', 'sheen']) if (u[n]) { const v = u[n].value; u[n].value = 0; await take(`${n} 0`); u[n].value = v; }
    const still = cloth.morphTargetInfluences.slice(); cloth.morphTargetInfluences.fill(0); for (let i = 6; i < 8; i++) cloth.morphTargetInfluences[i] = 0; await take('no folds'); still.forEach((v, i) => { cloth.morphTargetInfluences[i] = v; });
    const lights = []; e.scene.traverse((o) => { if (o.isLight && o.visible && o.intensity > 0) lights.push(o); });
    for (const l of lights.slice(0, 7)) { const v = l.intensity; l.intensity = 0; await take(`no ${l.type} ${l.name}`); l.intensity = v; }
    for (const l of lights.slice(0, 7)) if (l.castShadow) { l.castShadow = false; await take(`${l.type} ${l.name} without shadow`); l.castShadow = true; }
    const image = await sheet.convertToBlob({ type: 'image/png' }); await fetch('/__save/suspects.png', { method: 'POST', body: image });
    return said.join('; ');
  }, { at: Number(a.at ?? 110.25), block: a.block ?? 'canalGrand', night: Number(a.night ?? 1), cut: (a.cut ?? '1380,530,130,130').split(',').map(Number) }));
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await server.close(); }
process.exit(0);
