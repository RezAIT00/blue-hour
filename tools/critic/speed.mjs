import { neighbours } from '../lib/queue.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { root,session } from './site.mjs';
import { git } from '../lib/view.mjs';
import { stripTypeScriptTypes } from 'node:module';

// Run the reference workload from exactly the measured revision, on this
// page and on the same thread. Never inject its work into a sampled frame.
function processorSource(revision) {
  const source=git(root,['show',revision+':src/core/tier.ts']);
  const start=source.indexOf('export function timeProcessor(');
  const end=source.indexOf('\n}',start);
  if(start<0||end<start)throw Error('Missing processor workload on this revision');
  return stripTypeScriptTypes(source.slice(start+7,end+2));
}
async function calibration(page) {
  const samples=await page.evaluate(()=>Array.from({length:5},()=>window.__criticProcessor()));
  if(samples.some(ms=>!Number.isFinite(ms)||ms<=0))throw Error('Invalid processor calibration');
  const medianMs=[...samples].sort((a,b)=>a-b)[2];
  return {samples,medianMs,factor:medianMs/1.9};
}

import { installPassProbe } from './passes.mjs';
import { initialPayload, timings } from './metrics.mjs';
import { correlate,installProbe } from './gaps.mjs';
import { airPose,airShare } from './air.mjs';

// Runs in a separate visible Chromium on its display clock, outside test code.
async function play({ seed, seconds, lists }) {
  const h = window.__bluehour, e = h.engine;
  if(lists) {
    if(!e.lists) throw new Error('No switch for shared command lists on this commit.');
    e.lists.on=lists==='on';
  }
  h.bot(true);
  h.botSkill(1);
  await h.load({ seed });
  await new Promise(requestAnimationFrame);
  const cap = Math.ceil(seconds * 1000) + 10;
  let overflow = false, hidden = document.hidden;
  document.addEventListener('visibilitychange', () => { hidden ||= document.hidden; });
  const memory = e.memory?.live;
  let total = e.memory?.bytes() ?? null, peak = total;
  if (memory) {
    const set = memory.set.bind(memory), remove = memory.delete.bind(memory);
    memory.set = (k,v) => {
      total += v.bytes-(memory.get(k)?.bytes ?? 0);
      peak = Math.max(peak,total);
      return set(k,v);
    };
    memory.delete = (k) => {
      total -= memory.get(k)?.bytes ?? 0;
      return remove(k);
    };
  }
  const startBytes = total;
  let draws = 0, triangles = 0, textureMB = 0, elapsed = 0;
  const tap = (meter, note) => {
    const add = meter.add.bind(meter), values = new Float64Array(cap);
    let i = 0;
    meter.add = (n) => {
      if (i < cap) values[i++] = n; else overflow = true;
      if (note) note(n);
      add(n);
    };
    return () => Array.from(values.subarray(0,i));
  };
  h.perf(true);
  const intervals = tap(e.intervalMs, (ms) => { elapsed += ms; });
  const cpu = tap(e.cpuMs, () => {
    draws = Math.max(draws,e.drawCalls);
    triangles = Math.max(triangles,e.triangles);
    textureMB = Math.max(textureMB,e.renderer.info.memory.texturesSize/1048576);
  });
  const gpu = tap(e.gpuMs);
  const finishProbe = window.__criticBegin();
  const finishPasses = window.__criticPasses?.(e.renderer.backend,cap);
  const beforeLists=e.lists ? {...e.lists.stats} : null;
  h.play();
  const ended = await new Promise((resolve) => {
    const frame = () => {
      if (elapsed >= seconds*1000 || hidden || e.lost || e.ctx.run.phase === 'over') resolve(e.ctx.run.phase);
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  // Freeze before draining outstanding GPU timestamps. Never add an idle interval.
  await h.step(0);
  await e.gpuIdle();
  // Let Chromium deliver the final task entries after pausing the display.
  await new Promise((resolve) => setTimeout(resolve,80));
  const probe = finishProbe();
  const { uploads, latePipelineCount, latePipelines, hitches } = h.perf();
  const { canvas } = e.options;
  const listCounts=beforeLists && Object.fromEntries(Object.entries(e.lists.stats).map(([k,v])=>[k,v-beforeLists[k]]));
  return { ended, passes:finishPasses?.(), lists:e.lists?.on,listCounts, distance: e.ctx.courier.distance, activeSeed: e.seed, hidden, overflow, size:[canvas.width, canvas.height],
    draws, triangles, textureMB, startBytes, endBytes: total, peakBytes: peak, countedBytes:e.memory?.bytes() ?? null,
    uploads, latePipelineCount, latePipelines, hitches, probe, samples: { intervals:intervals(), cpu:cpu(), gpu:gpu() } };
}

// Two cold contexts in one process keep a pair of one-minute seeds inside
// a three-minute ticket. Persist each before starting the next one.
export async function speed(build, { quality, seeds, seconds, limits, cpuRate=1, lists, passes=false, budget }, store, saveAir) {
  const workload=processorSource(build.revision);
  const others = new Set(neighbours());
  if (others.size) throw new Error('Shared GPU at start, no timing taken.');
  const watch = () => neighbours().forEach((n) => others.add(n));
  const timer = setInterval(watch, 250);
  const start = Date.now();
  try {
    return await session(build, async ({ browser,url,missing,traffic }) => {
      for (const seed of seeds) {
        watch();
        if (others.size) throw new Error('Shared GPU, wait for a quiet turn.');
        if (Date.now()-start+seconds*1000 > budget.lastStart) throw new Error('Insufficient turn left for another seed.');
        const [width,height] = limits.size;
        const query = new URLSearchParams({ q:quality,debug:'',perf:'',seed:String(seed) });
        const started = new Date().toISOString();
        const offset = traffic.length, missingAt=missing.length;
        const { page,problems,info:boot } = await openGame(browser,url,{ width,height,query });
        try {
          const bootBytes=initialPayload(traffic.slice(offset),boot.downloads.first.bytes).measured;
          await page.bringToFront();
          // Only this new test page is throttled. A simulated 3× CPU slowdown
          // leaves the GPU, other processes and the user’s browser untouched.
          if (cpuRate!==1) {
            const cdp=await page.context().newCDPSession(page);
            await cdp.send('Emulation.setCPUThrottlingRate',{ rate:cpuRate });
          }
          await page.evaluate('window.__criticProcessor=('+workload+'), window.__criticProcessor()');
          const before=await calibration(page);
          await page.evaluate(installProbe);
          if (passes) await page.evaluate(installPassProbe);
          const record=await page.evaluate(play,{ seed,seconds,lists });
          const after=await calibration(page);
          record.calibration={referenceMs:1.9,before,after,factor:(before.factor+after.factor)/2};
          const info=await page.evaluate(() => window.__bluehour.info());
          watch();
          const misses=missing.slice(missingAt);
          const ok=verdict(info,problems,'webgpu')===0 && info.quality===quality && !misses.length;
          const stats=timings(record.samples,limits.ignoreFirstSecondsFor33);
          const gaps=correlate(record.probe);
          const sums=record.passes;
          if (sums) {
            sums.valid=!sums.error && !sums.incomplete && sums.ms.length>0 &&
              sums.ms.length<=stats.gpu.frames && sums.ms.length>=stats.display.frames-1;
            if (sums.valid) sums.p95=timings({intervals:[],cpu:[],gpu:sums.ms},0).gpu.p95;
          }
          const countsValid=ok && (!lists || record.lists===(lists==='on')) && !record.hidden && !record.overflow &&
            record.size.every((d,i) => d===limits.size[i]) && record.activeSeed===seed &&
            /4070 Ti/i.test(info.card+' '+info.adapter) && record.distance>0 &&
            stats.elapsed>=seconds*1000-.01 && stats.cpu.frames>0 && stats.gpu.frames>0;
          const telemetryValid=record.probe.intervals===stats.display.frames && gaps.length===stats.over16;
          const valid=countsValid && telemetryValid && !others.size;
          store({ revision:build.revision,prefix:'/',started,quality,seed,seconds,cpuRate,countsValid,telemetryValid,
            valid,neighbours:[...others],...stats,...record,ok,problems,info,missing:misses,bootBytes,gaps });
          if (!valid) throw new Error('Excluded timing, see the report.');
          if(saveAir && seed===seeds.at(-1)) {
            if(Date.now()-start>151000) throw new Error('Insufficient time for separate FX check.');
            const pose=airPose(build.revision);
            const row=await page.evaluate(airShare,pose);
            const after=await page.evaluate(()=>window.__bluehour.info());
            watch();
            const quiet=!others.size && !missing.length && verdict(after,problems,'webgpu')===0;
            saveAir({revision:build.revision,quality,card:info.card,valid:quiet,neighbours:[...others],...row});
            if(!quiet) throw new Error('Excluded FX timing.');
          }
        } finally { await page.close().catch(() => {}); }
      }
    }, { headed:true,prefix:'/',deadline:budget.deadline });
  } finally { clearInterval(timer); }
}
