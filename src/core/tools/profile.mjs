// Where the processor's time in a frame goes, by function. The bot plays, Chrome's own profiler watches.
//   $Q node src/core/tools/profile.mjs --as O5 [--q ultra] [--seconds 8] [--out out/O5/profile]
// Opens in Chrome's DevTools too: Performance, Load profile, <out>.cpuprofile
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, reportInfo, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2), []);
const root = findRoot(import.meta.dirname);
await takeTurn();
const out = path.resolve(root, args.out ?? `out/${(args.as ?? 'main').split(',')[0]}/profile`);
const view = await openView(root, args.as, 'shoot');
const { server, url } = await serve(root, view.dir);
const browser = await launch();
setTimeout(async () => { console.error('stopped after 100 s'); await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]); process.exit(1); }, 100000).unref();
let code = 1;
try {
  const query = new URLSearchParams({ q: args.q ?? 'high', seed: '1' });
  const { page, info } = await openGame(browser, url, { width: 1920, height: 1080, query });
  reportInfo(info);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame);
    __bluehour.bot(true);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
    await frame();
    dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
    const until = performance.now() + 3000;
    while (performance.now() < until) await frame();
  });
  await cdp.send('Profiler.start');
  const seen = await page.evaluate(async (ms) => {
    const e = __bluehour.engine, until = performance.now() + ms;
    let frames = 0, draws = 0;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame);
      frames++;
      draws += e.drawCalls;
    }
    return { frames, draws: Math.round(draws / frames) };
  }, Number(args.seconds ?? 8) * 1000);
  const { profile } = await cdp.send('Profiler.stop');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(`${out}.cpuprofile`, JSON.stringify(profile));

  const byId = new Map(profile.nodes.map((n) => [n.id, { ...n, self: 0 }]));
  profile.samples.forEach((id, i) => { byId.get(id).self += (profile.timeDeltas[i] ?? 0) / 1000; });
  const nameOf = (n) => `${n.callFrame.functionName || '(anonymous)'}  ${n.callFrame.url.split('?')[0].split('/').slice(-2).join('/')}:${n.callFrame.lineNumber + 1}`;
  const self = new Map(), total = new Map(), files = new Map();
  const add = (map, key, ms) => map.set(key, (map.get(key) ?? 0) + ms);
  const walk = (n, above) => {
    const name = nameOf(n), outermost = !above.has(name);
    if (outermost) above.add(name);
    let sum = n.self;
    for (const child of n.children ?? []) sum += walk(byId.get(child), above);
    if (outermost) {
      above.delete(name);
      add(total, name, sum);
    }
    if (!n.callFrame.functionName.startsWith('(')) {
      add(self, name, n.self);
      add(files, n.callFrame.url.split('?')[0].replace(/^https?:\/\/[^/]+\//, '') || '(browser)', n.self);
    }
    return sum;
  };
  walk(byId.get(profile.nodes[0].id), new Set());
  const table = (title, map, count) => [`## ${title} (ms a frame)`, ...[...map].sort((a, b) => b[1] - a[1]).slice(0, count).map(([k, ms]) => `${(ms / seen.frames).toFixed(3).padStart(8)}  ${k}`), ''];
  const text = [
    `main ${view.head.slice(0, 7)}, ${args.q ?? 'high'}: ${seen.frames} frames, ${seen.draws} draws a frame`, '',
    ...table('By file, own time', files, 20), ...table('By function, own time', self, 45), ...table('By function, with all it calls', total, 70),
  ].join('\n');
  fs.writeFileSync(`${out}.txt`, text);
  console.log(text.split('\n').slice(0, 75).join('\n'));
  console.log(`\n${out}.txt`);
  code = 0;
} finally {
  await browser.close();
  await server.close?.();
}
process.exit(code);
