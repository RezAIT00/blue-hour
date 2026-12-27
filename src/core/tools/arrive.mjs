// How long does a stranger wait? The built game (release.mjs first) on a line of 50 Mbit/s, a browser that has never seen it, then the second visit.
//   node src/core/tools/arrive.mjs --as O1 [--name try] [--line 50] [--backend webgl2] [--cpu 1]     takes its own turn, about 40 s
//   --profile     where the processor's time of the second visit goes (build with release.mjs --name plain --plain --no-browser)
// From the click to the start line, by the page's own clock. The shaders are built from nothing the first time, as at home.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch } from '../../../tools/lib/browser.mjs';
import { findRoot } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2), ['profile']), root = findRoot(import.meta.dirname), site = path.join(root, 'out/release', args.name ?? 'try', 'some/folder');
if (!fs.existsSync(path.join(site, 'index.html'))) { console.error(`no build in ${site}: run release.mjs first`); process.exit(2); }
await takeTurn();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
// What the usual hosts do: a file is good for ten minutes, has a mark to ask by, and code and text are packed.
const texts = new Map();
const server = http.createServer((q, a) => {
  const file = path.join(site, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!file.startsWith(site) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { a.statusCode = 404; a.end(); return; }
  const { size, mtimeMs } = fs.statSync(file), etag = `"${size}-${Math.round(mtimeMs)}"`;
  a.setHeader('etag', etag);
  a.setHeader('cache-control', 'max-age=600');
  if (q.headers['if-none-match'] === etag) { a.statusCode = 304; a.end(); return; }
  a.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream');
  if (/\.(html|js|css|json|wasm)$/.test(file)) {
    if (!texts.has(file)) texts.set(file, gzipSync(fs.readFileSync(file)));
    a.setHeader('content-encoding', 'gzip');
    a.end(texts.get(file));
    return;
  }
  a.setHeader('content-length', size);
  fs.createReadStream(file).pipe(a);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
// One profile for both visits, or the second one would start with an empty store as well.
const browser = await launch({}), stranger = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }), mbit = Number(args.line ?? 50);
let code = 0;
try {
  for (const visit of ['first visit', 'second visit']) {
    const page = await stranger.newPage(), problems = [];
    page.on('pageerror', (e) => problems.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 400)); });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: (mbit * 1e6) / 8, uploadThroughput: 1e6 });
    if (args.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(args.cpu) });
    if (args.profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    await page.goto(`http://127.0.0.1:${server.address().port}/${args.backend ? `?backend=${args.backend}` : ''}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__bluehour?.engine.ctx?.run.phase === 'ready' && !window.__bluehour.engine.starting && document.getElementById('boot').classList.contains('gone'), null, { timeout: 120000, polling: 50 });
    const r = await page.evaluate(() => {
      const e = window.__bluehour.engine, files = performance.getEntriesByType('resource'), at = performance.now();
      return { at, name: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, begun: Math.min(...files.filter((f) => /\.(ktx2|glb|bin)$/.test(f.name)).map((f) => f.startTime)), last: Math.max(...files.filter((f) => f.transferSize > 0).map((f) => f.responseEnd), 0), mb: files.reduce((s, f) => s + f.transferSize, 0) / 1048576, quality: e.ctx.quality, card: Math.round(e.cardMs * 10) / 10, parts: e.bootMs };
    });
    const limit = visit === 'first visit' ? 10000 : 3000, good = r.at < limit && !problems.length;
    if (!good) code = 1;
    console.log(`${good ? 'pass' : 'FAIL'}  ${visit}, ${mbit} Mbit/s${args.cpu ? `, processor ${args.cpu} x slower` : ''}: name after ${(r.name / 1000).toFixed(1)} s, start line after ${(r.at / 1000).toFixed(1)} s (allowed ${limit / 1000}), ${r.mb.toFixed(1)} MB fetched, first one asked for at ${(r.begun / 1000).toFixed(1)} s, last file at ${(r.last / 1000).toFixed(1)} s, quality ${r.quality}, card test ${r.card} ms\n      ${JSON.stringify(r.parts)}`);
    if (problems.length) console.log(problems.slice(0, 5).join('\n'));
    if (visit === 'second visit') {
      const { wrote, built, warmed } = await page.evaluate(() => { const e = window.__bluehour.engine; return { wrote: [...e.pieces.wrote], built: e.builds.length, warmed: e.warmed }; });
      wrote.sort((x, y) => y[1][1] - x[1][1]);
      const sum = (i) => wrote.reduce((t, [, w]) => t + w[i], 0);
      console.log(`shaders written: ${sum(0)} in ${sum(1).toFixed(0)} ms of the page's time, ${built} pipelines\n${wrote.slice(0, 45).map(([k, [n, ms]]) => `${ms.toFixed(0).padStart(6)} ms ${String(n).padStart(4)} x  ${k}`).join('\n')}`);
      // For which pictures, in which step of the start, and how many of them only because the same thing is drawn into two kinds of picture.
      const { writes, steps } = await page.evaluate(() => { const e = window.__bluehour.engine; return { writes: e.pieces.writes, steps: e.bootMs }; });
      let from = 0;
      for (const [step, ms] of Object.entries(steps)) {
        const here = writes.filter(([at]) => at >= from && at < from + ms), kinds = new Map();
        for (const [, , into] of here) kinds.set(into, (kinds.get(into) ?? 0) + 1);
        from += ms;
        if (here.length) console.log(`  ${step}: ${here.length} shaders. ${[...kinds].map(([k, n]) => `${n} for ${k}`).join(', ')}`);
      }
      const into = new Map();
      for (const [, name, k] of writes) into.set(name, (into.get(name) ?? new Set()).add(k));
      console.log(`  ${[...into.values()].reduce((t, k) => t + k.size - 1, 0)} of them again for another kind of picture`);
      // One material can need several shaders: what differs between the things that wear it?
      const twins = await page.evaluate(() => {
        const by = new Map();
        window.__bluehour.engine.scene.traverse((o) => {
          for (const m of o.isMesh ? [o.material].flat() : []) {
            const g = o.geometry, sign = [...Object.entries(g.attributes).map(([k, a]) => `${k}:${a.itemSize}${a.normalized ? 'n' : ''}${(a.array ?? a.data.array).constructor.name.replace('Array', '')}`).sort(), `shadow:${o.receiveShadow}`, `kind:${o.isInstancedMesh ? 'instanced' : o.isSkinnedMesh ? 'skinned' : o.isBatchedMesh ? 'batched' : o.count > 1 ? 'count' : 'plain'}`, `twice:${m.transparent && m.side === 2 && !m.forceSinglePass}`];
            const all = by.get(m.name || m.type) ?? by.set(m.name || m.type, new Map()).get(m.name || m.type);
            all.set(sign.join(' '), (all.get(sign.join(' ')) ?? 0) + 1);
          }
        });
        return [...by].map(([name, all]) => [name, [...all]]).filter(([, all]) => all.length > 1 || all[0][0].includes('twice:true'));
      });
      for (const [name, all] of twins) {
        const split = all.map(([k]) => new Set(k.split(' '))), common = [...split[0]].filter((x) => split.every((other) => other.has(x)));
        console.log(`  ${name}: ${all.length > 1 ? split.map((x, i) => `[${all[i][1]}x ${[...x].filter((y) => !common.includes(y)).join(' ')}]`).join(' ') : 'drawn twice, back and front'}`.slice(0, 420));
      }
      console.log(`pictures nobody sees (shot, ms on the page, ms on the card, pipelines, left out): ${warmed.map((w) => w.join(' ')).join('; ')}`);
    }
    // Was anything forgotten? A visitor's page warms up shorter than that of a tool, so it is asked here, in the game as it is given away.
    if (visit === 'second visit' && !args.profile) {
      const late = await page.evaluate(async () => {
        const h = window.__bluehour, e = h.engine, built = e.builds.length, written = e.pieces.writes.length;
        h.bot(true); e.go();
        await new Promise((r) => setTimeout(r, 15000));
        return { built: e.builds.length - built, written: e.pieces.writes.slice(written).map((w) => w[1]), metres: Math.round(e.ctx.courier.distance) };
      });
      const clean = !late.built && !late.written.length && late.metres > 50;
      if (!clean) code = 1;
      console.log(`${clean ? 'pass' : 'FAIL'}  15 s of play after it: ${late.metres} m, ${late.built} pipelines and ${late.written.length} shaders built in play ${late.written.slice(0, 8).join(', ')}`);
    }
    if (args.profile) {
      const { profile } = await cdp.send('Profiler.stop'), own = new Map(), all = new Map(), nodes = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map();
      for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
      const name = (n) => `${n.callFrame.functionName || '(nameless)'} ${path.basename(n.callFrame.url).replace(/-[\w-]{8}\.js/, '')}:${n.callFrame.lineNumber + 1}`;
      profile.samples.forEach((id, i) => {
        const ms = (profile.timeDeltas[i] ?? 0) / 1000, seen = new Set();
        own.set(name(nodes.get(id)), (own.get(name(nodes.get(id))) ?? 0) + ms);
        for (let at = id; at; at = up.get(at)) { const key = name(nodes.get(at)); if (!seen.has(key)) { seen.add(key); all.set(key, (all.get(key) ?? 0) + ms); } }
      });
      const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, ms]) => `${ms.toFixed(0).padStart(7)}  ${k}`).join('\n');
      fs.mkdirSync(path.join(root, 'out/O1/arrive'), { recursive: true });
      fs.writeFileSync(path.join(root, `out/O1/arrive/${visit.split(' ')[0]}.cpuprofile`), JSON.stringify(profile));
      if (visit === 'second visit') console.log(`own time, ms\n${top(own, 32)}\nwith everything it calls, ms\n${top(all, 60)}`);
    }
    await page.close();
  }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
server.close();
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
