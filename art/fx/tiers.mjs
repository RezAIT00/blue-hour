// G0 visual and simulation check while changing quality between shots.
// The card is used serially on one queue ticket.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';

if (!turnHolder()) throw Error('Use gpu-turns');
const root = process.cwd(), out = path.resolve(root, 'out/S4', process.argv[2] ?? 'tiers');
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, 'S4', 'shoot');
const { server, url } = await serve(root, view.dir, { onSave: (name, bytes) => write(path.join(out, name), bytes) });
const browser = await launch();
const deadline = setTimeout(() => void browser.close(), 120000);
const shots = JSON.parse(fs.readFileSync('art/fx/shots.json', 'utf8'));
const result = [];
const backends = process.argv[3]?.split(',') ?? ['webgpu', 'webgl2'];
const qualities = process.argv[4]?.split(',') ?? ['high', 'medium', 'low', 'ultra'];
try {
  for (const backend of backends) {
    const { page, problems } = await openGame(browser, url, {
      width: 1280, height: 720,
      query: new URLSearchParams({ harness: '', seed: '1', q: qualities[0], ...(backend === 'webgl2' ? { backend } : {}) }),
    });
    const capture = () => write(path.join(out,backend+'-errors.json'),JSON.stringify(problems,null,2));
    capture();
    page.on('console', m=>{ if(m.type()==='error' && problems.length < 24) capture(); });
    const series = await page.evaluate(async ({ shots, backend, qualities }) => {
      const h = window.__bluehour, e = h.engine, data = [];
      h.addShots(shots);
      for (const quality of qualities) {
        await e.changeQuality(quality);
        await h.shot('drift');
        const image = await h.capture('image/jpeg', 0.98);
        await fetch('/__save/' + backend + '-' + quality + '.jpg', { method: 'POST', body: image });
        const slot = e.slots.find(s => s.key === 'fx');
        const fx = slot.ctx.world.children.filter(m => m.visible && m.isMesh);
        const air = e.ctx.air;
        data.push({
          backend, quality: e.ctx.quality, state: h.stateHash(),
          count: fx.find(m => m.name === 'fx.beads')?.geometry.instanceCount,
          surfaces: fx.length, centre: air.downwash.centre.toArray(), pressure: air.downwash.strength,
        });
      }
      return data;
    }, { shots, backend, qualities });
    capture();
    const info = await page.evaluate(() => window.__bluehour.info());
    const ok = verdict(info, problems, backend) === 0;
    result.push({ backend, ok, series, problems, faults: info.faults });
    if (!ok) process.exitCode = 1;
    await page.close();
  }
  const series = result.flatMap(test => test.series);
  const same = series.every(t => t.state === series[0].state && t.pressure === series[0].pressure &&
    t.centre.every((n, i) => n === series[0].centre[i]));
  if (!same || series.some(t => !t.count || t.surfaces !== 6)) process.exitCode = 1;
  write(path.join(out, 'tiers.json'), JSON.stringify({ main: view.head, same, result }, null, 2));
  console.log({ main: view.head, same, counts: series.map(t => t.count) });
} finally {
  clearTimeout(deadline);
  await browser.close();
  await server.close();
}
