// The mouths of the nozzles cold, warm and glowing, in one and the same moment of a flight. Through the queue: node art/courier/nozzles.mjs --out out/O4/noz [--at 55.9 --block broomeSpring --night 0] [--what "night:0.748,0.543;dawn:x,y" says what stands there]. O4.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '../..'), lib = (n) => import(pathToFileURL(path.join(root, 'tools/lib', n)).href);
const { parseArgs } = await lib('args.mjs'), { launch, openGame, serve, write } = await lib('browser.mjs'), { openView } = await lib('view.mjs');
const a = parseArgs(process.argv.slice(2), []), out = path.resolve(root, a.out ?? 'out/O4/noz');
const view = await openView(root, a.as ?? 'O4', 'shoot'), { server, url } = await serve(root, view.dir, { onSave: (n, b) => write(path.join(out, n), b) }), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O4n') });
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q: a.q ?? 'high', seed: '1' }) });
  // Three moments of the critic's film, as they are; in the first one also cold, warm and glowing.
  const moments = a.at ? [[a.name ?? 'here', a.block ?? 'broomeSpring', Number(a.night ?? 0), Number(a.at)]] : [['blue', 'broomeSpring', 0, 55.88], ['night', 'canalGrand', 1, 110.25], ['dawn', 'canalGrand', 2, 93.79]];
  for (const [i, m] of moments.entries()) console.log(m[0], await page.evaluate(async ([name, block, night, at, heats, points]) => {
    const h = window.__bluehour, e = h.engine, air = e.ctx.air, save = (n, b) => fetch(`/__save/${n}`, { method: 'POST', body: b });
    e.shot = null; h.bot(true); await h.load({ seed: 1, block, forced: { night, rain: night === 1 ? 1 : 0 } });
    for (let n = 0; e.ctx.courier.distance < at && n < 3000; n++) await h.step(1);
    let said = `thrust ${e.ctx.courier.thrust.toFixed(2)}, heat ${air?.nozzleHeat}`;
    await save(`${name}.png`, await h.capture('image/png'));
    if (points.length) said += `, there: ${JSON.stringify(await h.what(points)).slice(0, 1500)}`;
    let v = 0;
    if (heats.length) Object.defineProperty(air, 'nozzleHeat', { configurable: true, get: () => v });
    for (v of heats) { for (let i = 0; i < 10; i++) e.frame(0); await save(`${name}-heat-${v}.png`, await h.capture('image/png', undefined, 0)); }
    delete air.nozzleHeat;
    return said;
  }, [...m, i === 0 ? [0, 0.35, 0.7, 1] : [], (a.what ?? '').split(';').filter((s) => s.startsWith(`${m[0]}:`)).map((s) => s.slice(m[0].length + 1).split(',').map(Number))]));
  if (problems.length) console.log(problems.slice(0, 5).join('\n'));
} finally { await browser.close(); await server.close(); }
process.exit(0);
