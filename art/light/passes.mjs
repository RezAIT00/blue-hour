// What each pass costs the card while the bot flies: the target it draws into, milliseconds a picture on average, and what the dearest tenth of pictures takes.
//   node art/light/passes.mjs --as O2 --q high,medium [--seconds 24] [--from 0] [--sets '{"now":{},"b":{"js":"..."}}']      (through the queue, alone on the card)
// A set's `js` runs in the page before the flight; `h` is the harness. Chrome rounds its clock to 0.1 ms: averages are right, single pictures are not.
import path from 'node:path';
import { list, parseArgs } from '../../tools/lib/args.mjs';
import { launch, openGame, serve, write } from '../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../tools/lib/view.mjs';
import { swap } from './swap.mjs';
const a = parseArgs(process.argv.slice(2), []), root = findRoot(import.meta.dirname), sets = JSON.parse(a.sets ?? '{"now":{}}');
/** Views are made while the game loads, so their names are kept from the first moment. */
const names = () => {
  if (!('GPUTexture' in window)) return;
  const views = new WeakMap(), look = GPUTexture.prototype.createView;
  GPUTexture.prototype.createView = function (d) {
    const v = look.call(this, d), l = d?.baseMipLevel ?? 0;
    views.set(v, `${this.label || '?'} ${Math.max(1, this.width >> l)}x${Math.max(1, this.height >> l)} ${this.format}${this.sampleCount > 1 ? ' x4' : ''}`);
    return v;
  };
  window.__passes = { views, begin: GPUCommandEncoder.prototype.beginRenderPass, compute: GPUCommandEncoder.prototype.beginComputePass };
};
const view = await openView(root, a.as ?? 'O2', 'passes');
swap(root, view, a.swap); // --swap src/core/x.ts=out/O2/x.ts: a try in place of somebody else's file
const { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', 'O2') });
setTimeout(() => process.exit(1), 290000).unref();
let code = 1;
try {
  for (const q of list(a.q ?? 'high')) for (const [name, set] of Object.entries(sets)) {
    const { page } = await openGame(browser, url, { width: 1920, height: 1080, opened: (p) => { void p.addInitScript(names); }, query: new URLSearchParams({ harness: '', q, seed: a.seed ?? '1' }) });
    const told = await page.evaluate(async ({ seconds, js }) => {
      const h = window.__bluehour, e = h.engine, device = e.renderer.backend.device, MOST = 2048, { views, begin, compute } = window.__passes;
      if (!device?.features.has('timestamp-query')) return { error: 'no clock on this card' };
      let used = [], frame = 0, on = false;
      const set = device.createQuerySet({ type: 'timestamp', count: MOST }), sums = new Map(), frames = new Map(), spans = new Map();
      const watch = (d, what) => {
        if (!on || used.length * 2 + 2 > MOST) return d;
        const i = used.length * 2;
        used.push([what, frame]);
        return { ...d, timestampWrites: { querySet: set, beginningOfPassWriteIndex: i, endOfPassWriteIndex: i + 1 } };
      };
      GPUCommandEncoder.prototype.beginRenderPass = function (d) {
        const c = [...d.colorAttachments].filter(Boolean), v = c[0]?.view ?? d.depthStencilAttachment?.view;
        return begin.call(this, watch(d, `${views.get(v) ?? '?'}${c.length > 1 ? ` +${c.length - 1}` : ''}${d.depthStencilAttachment ? '' : ' flat'}`));
      };
      GPUCommandEncoder.prototype.beginComputePass = function (d) { return compute.call(this, watch(d ?? {}, 'compute')); };
      const read = async () => {
        const mine = used; used = [];
        if (!mine.length) return;
        const n = mine.length * 16, copy = device.createBuffer({ size: n, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), back = device.createBuffer({ size: n, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const c = device.createCommandEncoder(); c.resolveQuerySet(set, 0, mine.length * 2, copy, 0); c.copyBufferToBuffer(copy, 0, back, 0, n); device.queue.submit([c.finish()]);
        await back.mapAsync(GPUMapMode.READ);
        const t = new BigUint64Array(back.getMappedRange());
        mine.forEach(([what, f], i) => {
          const ms = Number(t[i * 2 + 1] - t[i * 2]) / 1e6;
          if (!(ms >= 0 && ms < 100)) return;
          const s = sums.get(what) ?? { ms: 0, n: 0, by: new Map() }; s.ms += ms; s.n++; s.by.set(f, (s.by.get(f) ?? 0) + ms); sums.set(what, s);
          frames.set(f, (frames.get(f) ?? 0) + ms);
          const span = spans.get(f) ?? [t[i * 2], 0n]; spans.set(f, [span[0] < t[i * 2] ? span[0] : t[i * 2], span[1] > t[i * 2 + 1] ? span[1] : t[i * 2 + 1]]);
        });
        mine.forEach(([what, f], i) => { const s = sums.get(what), from = spans.get(f)?.[0]; if (s && from !== undefined && t[i * 2] >= from) { const late = Number(t[i * 2] - from) / 1e6; if (late < 100) { s.late = (s.late ?? 0) + late; s.lates = (s.lates ?? 0) + 1; } } });
        back.unmap(); back.destroy(); copy.destroy();
      };
      h.bot(true);
      await h.load({ seed: e.seed });
      if (js) await (new Function('h', `return (async () => { ${js} })()`))(h);
      h.play();
      const wait = async (ms) => { const until = performance.now() + ms; while (performance.now() < until) await new Promise(requestAnimationFrame); };
      await wait(2500);
      const until = performance.now() + seconds * 1000;
      while (performance.now() < until) {
        on = true;
        for (let i = 0; i < 8; i++) { await new Promise(requestAnimationFrame); frame++; }
        on = false;
        await read();
      }
      const all = [...frames.values()].sort((x, y) => x - y), n = all.length, at = (p) => all[Math.floor(p * (n - 1))];
      const dear = new Set([...frames].sort((x, y) => y[1] - x[1]).slice(0, Math.ceil(n / 10)).map(([f]) => f));
      GPUCommandEncoder.prototype.beginRenderPass = begin;
      return { lists: e.lists ? JSON.stringify([e.lists.stats, e.lists.where]) : '', n, half: at(0.5), high: at(0.95), span: [...spans.values()].map(([p, q]) => Number(q - p) / 1e6).sort((x, y) => x - y).filter((_, i, l) => i === Math.floor(l.length * 0.5) || i === Math.floor(l.length * 0.95)), metres: Math.round(e.ctx.courier.distance), rows: [...sums].map(([what, s]) => ({ what, ms: s.ms / n, late: (s.late ?? 0) / Math.max(1, s.lates ?? 0), times: s.n / n, dear: [...s.by].reduce((p, [f, ms]) => p + (dear.has(f) ? ms : 0), 0) / dear.size })).sort((x, y) => y.ms - x.ms) };
    }, { seconds: Number(a.seconds ?? 24), js: set.js });
    if (told.error) throw new Error(told.error);
    console.log(`\n${q} ${name}: ${told.n} pictures, ${told.metres} m, all passes together: half ${told.half.toFixed(2)} ms, 95 % ${told.high.toFixed(2)} ms; from the first pass to the last, waiting for the processor counted: half ${told.span[0].toFixed(2)}, 95 % ${told.span[1].toFixed(2)}\n   mean  dearest tenth  times  begins after`);
    for (const r of told.rows) if (r.ms > 0.004) console.log(`  ${r.ms.toFixed(3)}  ${r.dear.toFixed(3)}  ${r.times.toFixed(2).padStart(5)}  ${r.late.toFixed(2)}  ${r.what}`);
    console.log(`  lists ${told.lists}`);
    if (a.out) write(path.join(path.resolve(root, a.out), `${q}-${name}.png`), await page.screenshot()); // what the flight looks like at its end
    await page.close();
  }
  code = 0;
} catch (e) { console.error(e.message.slice(0, 600)); } finally {
  await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
  await server.close?.();
  process.exit(code);
}
