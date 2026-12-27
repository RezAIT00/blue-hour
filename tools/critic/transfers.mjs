// Separate from speed. Attribute single-frame writes without instrumenting a timed run.
import { openGame, verdict } from '../lib/browser.mjs';
import { session } from './site.mjs';

async function inspect({ seed, seconds }) {
  const h = window.__bluehour, e = h.engine;
  h.bot(true);
  h.botSkill(1);
  await h.load({ seed });
  const counter = e.uploads, queue = e.renderer.backend.device.queue;
  if (!counter?.by?.entries || !Number.isFinite(counter.bytes)) throw new Error('Upload accounting changed');
  const send = queue.writeBuffer.bind(queue);
  const record = counter.picture.bind(counter);
  const writes = new Map();
  const frames = [], background = [], strips = [];
  let overCount = 0;
  const owners = new WeakMap(), stream = e.assets.stream;
  const geometry = stream.geometry.bind(stream), pump = stream.pump.bind(stream);
  // The geometry helper schedules its writes synchronously, then waits for
  // them to drain. Label buffers at scheduling time, before a strip is sent.
  stream.geometry = (root) => {
    const pending = geometry(root);
    root.traverse((node) => {
      if (!node.geometry?.attributes) return;
      const shape = node.geometry;
      const attributes = { ...shape.attributes, index:shape.index };
      for (const [key, attribute] of Object.entries(attributes)) {
        if (!attribute) continue;
        const target = e.renderer.backend.get(attribute.data ?? attribute)?.buffer;
        if (target && !owners.has(target)) owners.set(target,[root.userData.module,root.name,node.name || shape.name,key].filter(Boolean).join(' / '));
      }
    });
    return pending;
  };
  stream.pump = (dt) => {
    const before = counter.bytes;
    pump(dt);
    if ((dt > 1/60+1e-6 || stream.hurry) && counter.bytes !== before) {
      background.push({ step:e.clock.info.frame, dt, hurry:stream.hurry, bytes:counter.bytes-before });
    }
  };
  let peak = null;
  queue.writeBuffer = (buffer, offset, source, from, size) => {
    const stride = source.BYTES_PER_ELEMENT ?? 1;
    const bytes = size == null ? source.byteLength-(from ?? 0)*stride : size*stride;
    if (bytes >= 4096) {
      const name = (owners.get(buffer) || buffer.label || 'unnamed')+' / '+buffer.size+' B / usage '+buffer.usage;
      writes.set(name, (writes.get(name) ?? 0)+bytes);
    }
    send(buffer,offset,source,from,size);
  };
  counter.picture = (live) => {
    const bytes = counter.bytes;
    if (bytes > 1048576) overCount++;
    if (bytes > 1048576 || !peak || bytes > peak.bytes || stream.sent>0) {
      const frame = { step:e.clock.info.frame, seconds:e.clock.info.time, metres:e.ctx.courier.distance, bytes,
        allowanceUsed:stream.sent, previousOther:stream.others,
        by:Object.fromEntries(counter.by), largeWrites:Object.fromEntries(writes) };
      if (stream.sent>0) strips.push(frame);
      if (!peak || bytes > peak.bytes) peak = frame;
      if (bytes > 1048576 && frames.length<80) frames.push(frame);
    }
    writes.clear();
    record(live);
  };
  // h.step waits for chunks after every frame. That lets the background
  // uploader process the entire next block in a single counted interval.
  // Drive the same clock as h.step but allow preparations to span pictures.
  for (let i = 0; i < seconds*60; i++) {
    e.frame(1/60);
    await e.gpuIdle();
    if (e.lost || e.ctx.run.phase === 'over') throw new Error('Transfer run ended early');
  }
  return { peak, frames, background, strips, overCount, state:h.stateHash(), distance:e.ctx.courier.distance };
}

export async function transfers(build, seed, seconds, existing, checkAir=false) {
  if (!Number.isSafeInteger(seed) || !Number.isInteger(seconds) || seconds<1 || seconds>90) throw new Error('Use an integer seed and 1–90 seconds');
  const run = async ({ browser,url,missing }) => {
    const query = new URLSearchParams({ q:'high',harness:'',seed:String(seed) });
    const { page,problems } = await openGame(browser,url,{ width:1920,height:1080,query });
    const report = await page.evaluate(inspect,{ seed,seconds });
    const info = await page.evaluate(() => window.__bluehour.info());
    if (report.background.length) throw new Error('Background uploads interrupted the fixed-step trace '+JSON.stringify(report.background.slice(0,3)));
    if (verdict(info,problems,'webgpu') || missing.length || info.quality!=='high') throw new Error('Invalid transfer run');
    if(checkAir) {
      // Smoke test only. The shared device disqualifies every time here.
      const {airPose,airShare}=await import('./air.mjs');
      const sample=await page.evaluate(airShare,airPose(build.revision));
      console.log('FX smoke only, no timings.',sample.rows.length,'samples,',
        sample.depth,'m water. Draws',sample.rows.filter((r)=>r.on)[0].draws,'on,',
        sample.rows.filter((r)=>!r.on)[0].draws,'off.');
      if (verdict(await page.evaluate(()=>window.__bluehour.info()),problems,'webgpu') || missing.length) throw new Error('FX pose failed');
    }
    return { revision:build.revision, seed, seconds, hz:60, ...report };
  };
  return existing ? run(existing) : session(build,run,{ prefix:'/' });
}
