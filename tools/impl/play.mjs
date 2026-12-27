// The game as a player gets it, on the display clock: the bot plays, restarts with the button, and everything is timed.
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { launch, openGame, reportInfo, serve, verdict, write } from '../lib/browser.mjs';
import { neighbours, warnOutsideQueue } from '../lib/queue.mjs';
import { findRoot, openView } from '../lib/view.mjs';

const args = parseArgs(process.argv.slice(2), ['headed', 'uncapped']);
const root = findRoot(import.meta.dirname);
warnOutsideQueue(args.as, `node tools/play.mjs ${process.argv.slice(2).join(' ')}`);
const [width, height] = (args.size ?? '1920x1080').split('x').map(Number);
const backend = args.backend ?? 'webgpu';
// The browser lets the page's own thread work only 1/N of the time. It says how the game runs on a slower processor. The card is not slowed.
const slower = Number(args.slowcpu ?? 1);
if (!(slower >= 1 && slower <= 20)) throw new Error('--slowcpu needs a number from 1 to 20');
const runs = Number(args.runs ?? 0), secondsToPlay = Number(args.seconds ?? 20), speed = Number(args.speed ?? 1);
const view = args.url ? null : await openView(root, args.as, 'shoot');
const served = view ? await serve(root, view.dir) : null;
const browser = await launch({ headed: args.headed, uncapped: args.uncapped });
let code = 1;
try {
  const query = new URLSearchParams({ debug: '', perf: '', q: args.q ?? 'high', seed: args.seed ?? '1', ...(backend === 'webgl2' ? { backend } : {}) });
  const began = Date.now();
  const { page, info, problems } = await openGame(browser, args.url ?? served.url, { width, height, query });
  console.log(`${args.headed ? 'visible window' : 'headless'}${args.uncapped ? ', no display sync' : ''}, ${width}x${height}, loaded in ${((Date.now() - began) / 1000).toFixed(1)} s`);
  reportInfo(info);
  await page.bringToFront();
  if (slower > 1) {
    // The same work before and after, because the browser does not keep to the number it is given.
    const work = () => page.evaluate(() => { const start = performance.now(); let x = 1, n = 0; for (let i = 0; i < 6e7; i++) { x = (x * 48271) % 2147483647; n += x & 7; } return n ? performance.now() - start : 0; });
    await work();
    const plain = Math.min(await work(), await work());
    await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slower });
    const slow = (await work() + await work()) / 2;
    console.log(`processor    asked for ${slower} times slower, measured ${(slow / plain).toFixed(1)} times (${plain.toFixed(0)} and ${slow.toFixed(0)} ms for the same work). The card runs at full speed, so this says nothing about weaker cards.`);
  }
  const beside = new Set(neighbours());
  const watch = setInterval(() => neighbours().forEach((n) => beside.add(n)), 1000);
  const result = await page.evaluate(async ({ runs, secondsToPlay, speed, skill }) => {
    const h = window.__bluehour, e = h.engine;
    const frame = () => new Promise(requestAnimationFrame);
    const key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
    h.bot(true);
    const start = async () => {
      const began = performance.now();
      let t = 0;
      const seed = e.events.log.find((x) => x.type === 'runStarted')?.data.seed;
      const press = async () => { t = performance.now(); key('keydown'); await frame(); key('keyup'); };
      await press();
      while (e.starting || e.ctx.run.phase !== 'flying' || e.events.log.find((x) => x.type === 'runStarted')?.data.seed === seed) {
        // The game does not take a press right after a hit as a new start. A player presses again. The time counts from the press that was taken.
        if (!e.starting && performance.now() - t > 500) await press();
        if (performance.now() - began > 10000) throw new Error('the button did not start a run');
        await frame();
      }
      await frame();
      return performance.now() - t;
    };
    const out = { restarts: [], distances: [], ends: [] };
    // Frame times, at normal speed.
    h.botSkill(skill);
    out.first = await start();
    for (let i = 0; i < 30; i++) await frame();
    h.perf(true);
    // Every picture of the stretch. The engine's own percentiles hold the last 1,200 only.
    const all = { ms: [], late: [], from: e.ctx.courier.distance, seed: e.seed };
    let last = await frame(), counting = true;
    const note = (now) => { // the browser's time of the picture, as the engine and O1 count
      const ms = now - last;
      last = now;
      all.ms.push(ms);
      if (ms > 25) all.late.push({ ms, metre: e.ctx.courier.distance, time: e.clock.info.time, at: Date.now() });
      if (counting) requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
    const until = performance.now() + secondsToPlay * 1000;
    // `triangles` is what three adds up over all passes. `viewTriangles` and `allTriangles` are counted as O1 counts, twice a second.
    const peak = { drawCalls: 0, triangles: 0, textureMB: 0, viewTriangles: null, allTriangles: null, counted: 0 };
    const countNext = null;
    let next = 0;
    while (performance.now() < until) {
      if (countNext && performance.now() > next) {
        next = performance.now() + 500;
        const c = await countNext(e, frame);
        peak.viewTriangles = Math.max(peak.viewTriangles ?? 0, Math.round(c.viewTriangles));
        peak.allTriangles = Math.max(peak.allTriangles ?? 0, Math.round(c.triangles));
        peak.counted++;
      } else await frame();
      const m = e.renderer.info.memory.texturesSize / 1048576;
      if (e.drawCalls > peak.drawCalls) peak.drawCalls = e.drawCalls;
      if (e.triangles > peak.triangles) peak.triangles = Math.round(e.triangles);
      if (m > peak.textureMB) peak.textureMB = Math.round(m * 10) / 10;
    }
    counting = false;
    all.to = e.ctx.courier.distance;
    out.all = all;
    out.peak = peak;
    out.perf = h.perf(true);
    out.stats = h.stats();
    out.phase = e.ctx.run.phase;
    // Runs from start to the end. A different share of mistakes each time, so that they end in different ways and places.
    h.timeScale(speed);
    const memory = () => { const m = e.renderer.info.memory; return { geometries: m.geometries, textures: m.textures, textureMB: h.stats().textureMB }; };
    for (let i = 0; i < runs; i++) {
      h.botSkill([0, 0.4, 0.6, 0.75][i % 4]);
      out.restarts.push(await start());
      if (i === 1) out.memoryFirst = memory();
      out.memoryLast = memory();
      const t = performance.now();
      while (e.ctx.run.phase !== 'over') {
        if (performance.now() - t > 120000) throw new Error(`run ${i + 1} never ended`);
        await frame();
      }
      const met = e.events.log.filter((x) => x.type === 'hit').at(-1)?.data.kind ?? 'nothing';
      out.distances.push(Math.round(e.ctx.courier.distance));
      out.ends.push(`${Math.round(e.ctx.courier.distance)} m ${met}`);
    }
    out.late = h.perf().latePipelines;
    out.restartWorst = h.perf().restartWorst;
    out.dressing = h.perf().dressing;
    return out;
  }, { runs, secondsToPlay, speed, skill: Number(args.skill ?? 1) });
  clearInterval(watch);
  result.shared = [...beside];
  const { perf, all } = result;
  const sorted = [...all.ms].sort((a, b) => a - b), at = (p) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] * 10) / 10;
  Object.assign(all, { frames: sorted.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1), over25: all.late.length });
  delete all.ms;
  console.log(`all pictures p50 ${all.p50}  p95 ${all.p95}  p99 ${all.p99}  max ${all.max} ms, ${all.over25} over 25 ms, of ${all.frames}, seed ${all.seed}, ${all.from.toFixed(0)} to ${all.to.toFixed(0)} m${[...all.late].sort((a, b) => b.ms - a.ms).slice(0, 12).map((x) => `\n  ${x.ms.toFixed(1)} ms at ${x.metre.toFixed(1)} m, ${x.time.toFixed(1)} s`).join('')}\nbelow: the last 1,200 pictures at most`);
  const row = (name, r) => console.log(`${name.padEnd(12)} mean ${r.mean}  p50 ${r.p50}  p95 ${r.p95}  p99 ${r.p99}  max ${r.max} ms  (${r.frames} frames)`);
  row('frame', perf.intervalMs);
  row('CPU', perf.cpuMs);
  row('GPU', perf.gpuMs);
  console.log(`CPU by part  ${Object.entries(perf.modulesMs).filter(([, m]) => m.mean >= 0.02 || m.max >= 1).map(([k, m]) => `${k} ${m.mean} (${m.max})`).join('  ')}   mean (worst) ms`);
  console.log(`over 25 ms   ${perf.hitchCount}${perf.hitches.slice(0, 8).map((x) => `\n  ${x.ms.toFixed(1)} ms at ${x.time.toFixed(1)} s, CPU ${x.cpuMs.toFixed(1)}, most in ${x.worst} ${x.worstMs.toFixed(1)}`).join('')}`);
  console.log(`to the card  most in one picture ${perf.uploads.maxMB.toFixed(2)} MB, mean ${perf.uploads.meanKB.toFixed(0)} KB${perf.uploads.overLimit.map((x) => `\n  OVER THE LIMIT ${x}`).join('')}`);
  if (backend === 'webgl2') console.log('late shaders not measured on WebGL2');
  else console.log(`late shaders ${perf.latePipelineCount}${perf.latePipelines.map((x) => `\n  ${x}`).join('')}`);
  console.log(`scene        ${result.stats.drawCalls} draws, ${(result.stats.triangles / 1e6).toFixed(2)} M triangles, ${result.stats.textureMB} MB textures, reached ${result.stats.distance.toFixed(0)} m, ${result.phase}\n             at most ${result.peak.drawCalls} draws, ${(result.peak.triangles / 1e6).toFixed(2)} M triangles, ${result.peak.textureMB} MB textures`);
  const dress = Object.entries({ ...perf.dressing }).filter(([, d]) => d.worst >= 1), later = Object.entries({ ...result.dressing }).filter(([, d]) => d.worst >= 1);
  const told = (all) => all.map(([k, d]) => `${k} ${d.mean.toFixed(1)} (${d.worst.toFixed(1)}, ${d.at})`).join('  ') || 'under 1 ms';
  console.log(`new road     holds up the page, mean (worst) ms for a piece: ${told(dress)}\n             at the restarts: ${told(later)}`);
  if (result.shared.length) console.log(`not alone    other jobs used the card meanwhile: ${result.shared.join(', ')}. Times may be too long.`);
  if (runs) {
    const r = result.restarts;
    console.log(`runs         ${r.length} from start to the end, ending at ${Math.min(...result.distances)} to ${Math.max(...result.distances)} m\n             ${result.ends.join(', ')}`);
    console.log(`restart      button to first frame of the new run: worst ${Math.max(...r).toFixed(0)} ms, mean ${(r.reduce((a, b) => a + b, 0) / r.length).toFixed(0)} ms`);
    const w = result.restartWorst;
    if (w) console.log(`             the longest, ${w.took.toFixed(0)} ms: back to the start ${w.reset.toFixed(0)}, road ${w.chunks.toFixed(0)} (${w.waited} parts to dress), first pictures ${w.picture.toFixed(0)}`);
    if (Math.max(...r) > 1000) problems.push('a restart took more than 1 s');
    const a = result.memoryFirst, b = result.memoryLast;
    if (a) {
      console.log(`memory       at the start of run 2: ${a.geometries} geometries, ${a.textures} textures, ${a.textureMB} MB. At the start of run ${runs}: ${b.geometries}, ${b.textures}, ${b.textureMB} MB`);
      if (b.geometries > a.geometries * 1.2 + 20 || b.textures > a.textures * 1.2 + 10) problems.push('memory grows from run to run: something is not released');
    }
  }
  const after = await page.evaluate(() => window.__bluehour.info());
  result.downloads = after.downloads;
  code = verdict(after, problems, backend);
  if (args.out) write(path.resolve(root, args.out), JSON.stringify({ info: after, result, problems }, null, 1));
} catch (e) {
  console.error(String(e.message ?? e));
} finally {
  await browser.close();
  await served?.server.close();
}
console.log(code === 0 ? 'GOOD' : code === 3 ? 'NOT VALID' : 'HAS ERRORS');
process.exit(code);
