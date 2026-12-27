// Does the street look the same when what stands still takes the short way to the card (src/core/settled.ts), and what does that save?
//   node src/core/tools/settled.mjs --as O1 [--seed 1] [--q high] [--at 30,160,420,900] [--backend webgl2]    takes its own turn, about 50 s
// Same seed, same bot, picture by picture. Then turn and turn about on the display clock.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve, verdict } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname);
await takeTurn();
const out = path.join(root, 'out/O1/settled');
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, args.as, 'settled'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
if (args.why) await why();
const marks = list(args.at ?? '30,160,420,900').map(Number), seed = Number(args.seed ?? 1);
let code = 0;
/** `--why 1`: only the reasons for the long way, a second of play, about 15 s. */
async function why() {
  const { page, problems } = await openGame(browser, url, { width: 960, height: 540, query: new URLSearchParams({ harness: '', q: args.q ?? 'high', seed: args.seed ?? '1' }) });
  const { reasons, pictures } = await page.evaluate(async ({ seed }) => {
    const h = window.__bluehour, s = h.engine.settled, pictures = 60;
    h.bot(true);
    await h.load({ seed });
    await h.step(240);
    s.why = new Map();
    await h.step(pictures);
    return { reasons: [...s.why], pictures };
  }, { seed: Number(args.seed ?? 1) });
  reasons.sort((a, b) => b[1] - a[1]);
  const kinds = new Map();
  for (const [key, n] of reasons) { const kind = key.slice(key.indexOf(': ') + 2); kinds.set(kind, (kinds.get(kind) ?? 0) + n); }
  console.log(`draws that took the long way in a picture, by reason:\n${[...kinds].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `  ${(n / pictures).toFixed(1).padStart(6)}  ${k}`).join('\n')}\nby material:\n${reasons.slice(0, Number(args.why) > 1 ? Number(args.why) : 45).map(([k, n]) => `  ${(n / pictures).toFixed(1).padStart(6)}  ${k}`).join('\n')}${problems.length ? `\n${problems.join('\n')}` : ''}`);
  await browser.close();
  await server.close();
  process.exit(problems.length ? 1 : 0);
}
const seen = {};
try {
  for (const way of ['off', 'on', 'again']) {
    const query = new URLSearchParams({ harness: '', q: args.q ?? 'high', seed, perf: '' });
    if (args.backend) query.set('backend', args.backend);
    if (way !== 'on') query.set('settled', 'off'); // `again` tells how much two equal ways differ
    const { page, problems } = await openGame(browser, url, { width: 960, height: 540, query });
    const r = await page.evaluate(async ({ marks, seed, clock }) => {
      const h = window.__bluehour, pictures = [];
      h.bot(true);
      await h.load({ seed });
      let at = 0;
      for (const m of marks) {
        await h.step(m - at - 1);
        at = m;
        pictures.push({ png: Array.from(new Uint8Array(await (await h.capture('image/png', 1)).arrayBuffer())), metres: Math.round(h.stats().distance), draws: h.stats().drawCalls, triangles: h.stats().triangles });
      }
      const nodes = h.engine.renderer._nodes, ask = nodes.needsRefresh, alone = {};
      nodes.needsRefresh = function (o) { const key = `${o.material.name || o.object.name || o.object.type}${o.material.transparent ? ' (glass)' : ''}`; alone[key] = (alone[key] ?? 0) + 1; return ask.call(this, o); };
      await h.step(1);
      nodes.needsRefresh = ask;
      // Leaps: pieces of the road are released and come again, some as the very same things.
      for (const name of ['chase', 'crossing', 'chase', 'pavement', 'street']) {
        await h.shot(name);
        await h.step(40);
        pictures.push({ name, png: Array.from(new Uint8Array(await (await h.capture('image/png', 1)).arrayBuffer())), metres: Math.round(h.stats().distance), draws: h.stats().drawCalls, triangles: h.stats().triangles });
      }
      h.engine.shot = null;
      if (!clock) return { pictures, alone };
      await h.load({ seed });
      h.play();
      // Turn and turn about in one page: two pages one after the other differ by a millisecond for no reason at all.
      const e = h.engine, wait = async (ms) => { const until = performance.now() + ms; while (performance.now() < until) await new Promise(requestAnimationFrame); };
      const sum = { on: [], off: [] };
      await wait(1500);
      for (let i = 0; i < 10; i++) {
        const name = i % 2 ? 'on' : 'off';
        e.settled.on = name === 'on';
        await wait(500);
        h.perf(true);
        await wait(1000);
        const p = h.perf();
        sum[name].push({ mean: p.cpuMs.mean, p95: p.cpuMs.p95, light: p.modulesMs.light.mean, gpu: p.gpuMs?.mean ?? 0, ...p.settled, draws: e.drawCalls });
      }
      return { pictures, alone, sum, lively: h.perf().settled.lively };
    }, { marks, seed, clock: way === 'on' });
    seen[way] = r;
    code ||= verdict(await page.evaluate(() => window.__bluehour.info()), problems, args.backend ?? 'webgpu');
    await page.close();
    for (const [name, all] of Object.entries(r.sum ?? {})) {
      const mean = (k) => (all.reduce((t, x) => t + x[k], 0) / all.length).toFixed(2);
      console.log(`${name.padEnd(4)} processor mean ${mean('mean')} (${all.map((x) => x.mean).join(' ')}), p95 ${mean('p95')}, light ${mean('light')}, card ${mean('gpu')}, draws ${mean('draws')}${name === 'on' ? `: the short way ${mean('short')} (${mean('first')} of them first of their shader), the long way ${mean('long')}` : ''}`);
    }
  }
  const raw = async (p) => (await sharp(Buffer.from(p.png)).removeAlpha().raw().toBuffer());
  const apart = (a, b) => { let n = 0, most = 0; for (let i = 0; i < a.length; i += 3) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > 3) n++; if (d > most) most = d; } return { share: n / (a.length / 3), most }; };
  for (let i = 0; i < seen.on.pictures.length; i++) {
    const name = seen.on.pictures[i].name ? `${i}-${seen.on.pictures[i].name}` : marks[i];
    const [off, on, again] = [seen.off.pictures[i], seen.on.pictures[i], seen.again.pictures[i]], a = await raw(off), b = await raw(on), c = await raw(again);
    const x = apart(a, b), y = apart(a, c), bad = x.share > y.share + 0.002;
    fs.writeFileSync(path.join(out, `${name}-off.png`), Buffer.from(off.png));
    fs.writeFileSync(path.join(out, `${name}-on.png`), Buffer.from(on.png));
    const d = Buffer.alloc(a.length);
    for (let k = 0; k < a.length; k++) d[k] = Math.min(255, Math.abs(a[k] - b[k]) * 8);
    await sharp(d, { raw: { width: 960, height: 540, channels: 3 } }).png().toFile(path.join(out, `${name}-difference.png`));
    if (bad) code = 1;
    console.log(`${bad ? 'FAIL' : 'pass'}  picture ${name}, ${off.metres} m: ${(x.share * 100).toFixed(3)} % of the pixels differ, at most by ${x.most} (two equal ways: ${(y.share * 100).toFixed(3)} %, ${y.most}). Draws ${off.draws} / ${on.draws}, triangles ${off.triangles} / ${on.triangles}`);
  }
  const alone = Object.entries(seen.on.alone).sort((a, b) => b[1] - a[1]);
  console.log(`the long way in one picture: ${alone.reduce((t, [, n]) => t + n, 0)}, both pictures and the passes of the lens. ${alone.slice(0, 60).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  if (seen.on.sum.on.some((x) => x.short < x.draws * 0.2)) { console.log('FAIL  hardly anything takes the short way, so this proves little'); code = 1; }
  console.log(`numbers of their own that changed while the thing stood still: ${seen.on.lively.join(', ') || 'none'}`);
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
