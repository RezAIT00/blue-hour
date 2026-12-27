// Does the game hold 60 pictures a second on a card that is too slow for its tier (Fineness in src/core/tier.ts)? This PC has one quick card,
// so the tool makes it slow: with every picture the card also draws a wall whose work grows with the number of dots of the scene.
//   node src/core/tools/slowcard.mjs --as O1 [--q low] [--card 30] [--seconds 14] [--backend webgl2 is blind to the card, not possible here]
// `--card`: milliseconds a picture shall cost at full size. It shows how the game reacts, not how fast a certain other card is.
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname);
await takeTurn();
const view = await openView(root, args.as, 'slowcard'), { server, url } = await serve(root, view.dir), browser = await launch({});
let code = 0;
try {
  const { page, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ debug: '', fine: '', q: args.q ?? 'low', seed: '1' }) });
  const r = await page.evaluate(async ({ card, seconds }) => {
    const h = window.__bluehour, e = h.engine, device = e.renderer.backend.device, frame = () => new Promise(requestAnimationFrame);
    const module = device.createShaderModule({ code: `
      @vertex fn corner(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0, 1); }
      @fragment fn wall(@builtin(position) at: vec4f) -> @location(0) vec4f { var s = vec4f(at.xy, 0.3, 0.7) * 0.01; for (var k = 0; k < 120; k++) { s = sin(s * 1.7 + s.yzwx); } return s; }` });
    const pipeline = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: 'rgba8unorm' }] } });
    const target = device.createTexture({ size: [1920, 1080], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT }).createView();
    const wall = (passes, share) => {
      const encoder = device.createCommandEncoder(), whole = Math.floor(passes);
      for (let i = 0; i <= whole; i++) {
        const part = i < whole ? 1 : passes - whole, pass = encoder.beginRenderPass({ colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(pipeline);
        pass.setScissorRect(0, 0, Math.max(1, Math.round(1920 * share)), Math.max(1, Math.round(1080 * share * part)));
        pass.draw(3);
        pass.end();
      }
      device.queue.submit([encoder.finish()]);
    };
    const time = async (n) => { const t = performance.now(); wall(n, 1); await device.queue.onSubmittedWorkDone(); return performance.now() - t; };
    await time(20);
    const one = Math.min(await time(40), await time(40)) / 40, passes = Math.max(0, card - 3) / one;
    const own = h.perf().latePipelineCount; // the wall itself
    h.bot(true);
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    await frame();
    dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    const began = performance.now(), rows = [], at = () => e.ctx.light.fineness ?? 1;
    let last = await frame(), ms = [], steps = [], share = at(), next = 1000, worst = 0, sizes = e.modules.light.lab.image.scene;
    while (performance.now() - began < seconds * 1000) {
      wall(passes, at());
      const now = await frame();
      ms.push(now - last);
      worst = Math.max(worst, now - last);
      last = now;
      if (at() !== share) { share = at(); steps.push([Math.round(performance.now() - began) / 1000, share]); }
      if (performance.now() - began > next) { ms.sort((a, b) => a - b); rows.push([next / 1000, ms[ms.length >> 1], ms[Math.floor(ms.length * 0.95)], share, `${sizes.width}x${sizes.height}`, e.cardBusy, e.ctx.run.phase]); ms = []; next += 1000; }
    }
    return { rows, steps, one, passes, late: h.perf().latePipelineCount - own, quality: e.ctx.quality };
  }, { card: Number(args.card ?? 30), seconds: Number(args.seconds ?? 14) });
  console.log(`the wall costs ${r.one.toFixed(2)} ms, ${r.passes.toFixed(1)} of them with every picture. Tier ${r.quality}`);
  for (const [t, p50, p95, share, size, busy, phase] of r.rows) console.log(`${String(t).padStart(3)} s  middle ${p50.toFixed(1).padStart(5)}  p95 ${p95.toFixed(1).padStart(5)} ms  share ${share}  scene ${size}  card busy ${busy.toFixed(1)} ms  ${phase}`);
  console.log(`steps: ${r.steps.map(([t, s]) => `${s} at ${t.toFixed(1)} s`).join(', ') || 'none'}. Shaders built meanwhile: ${r.late}`);
  const end = r.rows.slice(-4);
  if (r.late || problems.length || end.some((x) => x[1] > 18)) { console.log(problems.join('\n')); code = 1; }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
