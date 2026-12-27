import { openGame, verdict } from '../lib/browser.mjs';
import { session } from './site.mjs';
import { initialPayload } from './metrics.mjs';
import { installPassProbe } from './passes.mjs';

async function checkReplay(seed) {
  const h = window.__bluehour;
  h.bot(true);
  h.botSkill(1);
  await h.load({ seed });
  await h.skip(3);
  await h.step(3);
  const hash = h.stateHash(), inputs = h.inputLog();
  const { width, height } = h.engine.options.canvas, distance = h.stats().distance;
  const { frame, dt } = h.engine.clock.info;
  h.bot(false);
  await h.load({ seed, inputs });
  await h.skip(3);
  await h.step(3);
  return { hash, replay: h.stateHash(), inputBytes: inputs.length, distance, width, height, frame, dt,
    touch:navigator.maxTouchPoints, viewport: [innerWidth, innerHeight] };
}


// A cold context for each backend and shape, no service worker or shared cache.
export async function web(build, limits, store, extra, {passes=false}={}) {
  const result = { revision: build.revision, cases: [] };
  await session(build, async ({ browser, url, traffic, missing }) => {
    for (const backend of limits.backends) {
      const q = backend === 'webgpu' ? 'high' : 'low';
      for (const [width, height] of limits.windows) {
        const record = { backend, q, width, height, ok: false };
        let page;
        const start = traffic.length, startMissing = missing.length;
        try {
          const query = new URLSearchParams({ harness: '', seed: '1', backend, q });
          const opened = await openGame(browser, url, {
            width, height, touch: Math.min(width,height) < 500, query, opened(p) { page = p; },
          });
          const ready = traffic.slice(start);
          record.first = initialPayload(ready,opened.info.downloads.first.bytes);
          record.replay = await page.evaluate(checkReplay, 1);
          const info = await page.evaluate(() => window.__bluehour.info());
          record.info = info;
          record.traffic = traffic.slice(start);
          record.problems = opened.problems;
          record.missing = missing.slice(startMissing);
          record.ok = verdict(info, opened.problems, backend) === 0 && info.quality === q &&
            record.replay.viewport[0] === width && record.replay.viewport[1] === height &&
            record.replay.distance > 0 && !record.missing.length &&
            (Math.min(width,height)>=500 || record.replay.touch>0);
          // Optional presence check only. These frames never enter a speed sample.
          if (passes && backend==='webgpu' && width===1920) {
            await page.evaluate(installPassProbe);
            result.passCheck=await page.evaluate(async()=>{
              const h=window.__bluehour, e=h.engine;
              e.measureGpu(true);
              const stop=window.__criticPasses(e.renderer.backend,32);
              h.perf(true);
              await h.step(12);
              await e.gpuIdle();
              await new Promise(resolve=>setTimeout(resolve,80));
              const {ms,counts,incomplete,error}=stop(), gpu=h.perf().gpuMs.frames;
              return {gpu,counts,incomplete,error,ok:gpu>0 && !error && !incomplete &&
                ms.length===gpu && counts.every(n=>n>0) && ms.some(t=>t>0)};
            });
            console.log('Existing timestamp pairs',result.passCheck);
          }
        } catch (e) { record.error = String(e.message).slice(0, 1500); }
        finally { await page?.close().catch(() => {}); }
        result.cases.push(record);
        console.log(backend, q, width+'x'+height, record.ok ? 'ok' : 'failed', record.replay?.hash, record.replay?.replay, record.error ?? '');
        store(result);
      }
    }
    // Check every item including optional streams and lazy imports. Do not add
    // these test requests to the actual first-load bytes above.
    const bad = [];
    for (const f of build.files) {
      const response = await fetch(url+f.name.split('/').map(encodeURIComponent).join('/'));
      if (response.status !== 200 || (await response.arrayBuffer()).byteLength !== f.bytes) bad.push(f.name);
    }
    result.files = build.files.length;
    result.bad = bad;
    result.missing = [...missing];
    store(result);
    // Keep the release check independent of any pictures requested afterwards.
    if (extra) await extra(browser,url,missing);
  });
}
