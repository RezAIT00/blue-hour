// Repeat the same build, seed and minute on a plain canvas and in the game.
// node tools/critic/display.mjs --main SHA --name example --cases blank,game --quiet
// node tools/critic/display.mjs --main SHA --name trace --cases trace --quiet
import fs from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import { parseArgs } from '../lib/args.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { neighbours } from '../lib/queue.mjs';
import { main, makeSite, named, queued, save, session } from './site.mjs';
import { installProbe, correlate } from './gaps.mjs';
import { timings } from './metrics.mjs';

const args = parseArgs(process.argv.slice(2),['quiet','trial']);
const cases = String(args.cases).split(','), seed = Number(args.seed ?? 2);
const seconds = Number(args.seconds ?? 60), revision = main(args.main);
if (!cases.every((s) => ['blank','game','trace','blanktrace','gctrace'].includes(s)) || cases.length>2 ||
    !Number.isInteger(seed) || !(seconds>=1 && seconds<=75 && seconds*cases.length<=120) ||
    (cases.some((s) => s.endsWith('trace')) && cases.length!==1)) throw new Error('Use one trace or at most two minutes of untraced cases');
if (!args.quiet && !(args.trial && seconds<=5)) throw new Error('Check for a quiet PC with no game, then add --quiet');
const build = await makeSite(revision);
const dir = named('display',args.name);
fs.mkdirSync(dir,{recursive:true});

const tracing = {
  traceConfig: {
    recordMode:'recordContinuously', traceBufferSizeInKb: 786432,
    includedCategories: ['gpu','viz','devtools.timeline','blink.user_timing','v8'],
  },
  transferMode:'ReturnAsStream',streamFormat:'json',streamCompression:'gzip',bufferUsageReportingInterval:2000,
};
async function startTrace(browser,file) {
  const cdp = await browser.newBrowserCDPSession();
  const available=(await cdp.send('Tracing.getCategories')).categories.filter(s=>/dawn|viz|gpu|v8\.gc/i.test(s));
  const usage=[];
  cdp.on('Tracing.bufferUsage', (e)=>usage.push(e.percentFull ?? e.value));
  await cdp.send('Tracing.start',tracing);
  return async () => {
    const done = once(cdp,'Tracing.tracingComplete');
    await cdp.send('Tracing.end');
    const [{stream, dataLossOccurred}] = await done;
    const out = fs.createWriteStream(file+'.part');
    for (;;) {
      const {data,base64Encoded,eof} = await cdp.send('IO.read',{handle:stream,size:1048576});
      if (!out.write(Buffer.from(data,base64Encoded?'base64':'utf8'))) await once(out,'drain');
      if (eof) break;
    }
    await cdp.send('IO.close',{handle:stream});
    out.end();
    await once(out,'close');
    fs.renameSync(file+'.part',file);
    return {dataLossOccurred,usage,tracing,available,bytes:fs.statSync(file).size};
  };
}

// The app registers its next callback before this one. The second listener
// gets the same display time, plus the actual clock after the app's work.
// A jump between display timestamps is distinct from a slow JS callback.
async function minute({seconds,blank,induce}) {
  const h=window.__bluehour, e=h?.engine;
  const events=[], width=7, track=new Float64Array((seconds*1000+10)*width);
  const marks=[], requests=[];
  // Counterbalanced control calls at the same six-second cadence as the
  // collector requests. The next animation callback never waits on CDP.
  const order='ABBA'+'BAAB';
  let clock=0, last, start, end, frame=-1, hidden=document.hidden;
  document.addEventListener('visibilitychange',()=>{ hidden ||= document.hidden; });
  let paint, finishProbe;
  if(blank) {
    const ctx=document.querySelector('canvas').getContext('2d',{alpha:false});
    ctx.fillStyle='#132236';
    ctx.fillRect(0,0,1920,1080);
    paint=()=>{
      start=performance.now();
      ctx.fillStyle=frame%2?'#132236':'#132135';
      ctx.fillRect(0,0,1920,1080);
      end=performance.now();
    };
  } else {
    const draw=e.frame.bind(e);
    e.frame=(...args)=>{
      start=performance.now();
      draw(...args);
      end=performance.now();
    };
    const emit=e.events.emit.bind(e.events);
    e.events.emit=(type,data)=>{
      events.push({frame:frame+1,ms:performance.now(),time:e.clock.info.time,metres:e.ctx.courier.distance,
        type,detail:data?.kind ?? data?.helper ?? data?.piece ?? data?.what ?? null});
      return emit(type,data);
    };
    h.perf(true);
    finishProbe=window.__criticBegin();
  }
  performance.mark('S5-open');
  h?.play();
  await new Promise((resolve)=>{
    function next(stamp) {
      ++frame;
      if(blank) paint();
      if(last!=null) {
        const dt=stamp-last;
        clock+=dt;
        if(dt>16.700001) marks.push([frame,performance.mark('S5-gap-'+frame).startTime]);
      }
      if(induce && requests.length<order.length && clock>=5500+6000*requests.length) {
        const collect=order[requests.length]==='A';
        const r={frame,collect,begin:performance.now()};
        requests.push(r);
        window.__criticHeap(collect).then(()=>{r.end=performance.now();});
      }
      last=stamp;
      const base=frame*width;
      track[base]=stamp; track[base+1]=start; track[base+2]=end;
      if(e) {
        track[base+3]=e.clock.info.time; track[base+4]=e.ctx.courier.distance;
        track[base+5]=e.lastCpuMs; track[base+6]=e.cardBusy;
      }
      if(clock>=seconds*1000 || hidden || e?.lost || e?.ctx.run.phase==='over') resolve();
      else requestAnimationFrame(next);
    }
    requestAnimationFrame(next);
  });
  performance.mark('S5-close');
  await h?.step(0);
  await e?.gpuIdle();
  await new Promise((resolve)=>setTimeout(resolve,60));
  const late=h?.perf().latePipelines;
  if((frame+1)*width>track.length) throw new Error('Sample limit exceeded');
  const samples=Array.from({length:frame+1},(_,i)=>Array.from(track.subarray(i*width,(i+1)*width),v=>+v.toFixed(5)));
  const intervals=samples.slice(1).map((v,i)=>+(v[0]-samples[i][0]).toFixed(3));
  return {samples,marks,events,requests,exchanges:window.__criticExchanges,probe:finishProbe?.(),late,intervals,hidden,seed:e?.seed};
}

async function run() {
  const neighboursSeen=new Set();
  const check=()=>neighbours().forEach((n)=>neighboursSeen.add(n));
  check();
  if(neighboursSeen.size && !args.trial) throw new Error('Another render is active');
  const timer=setInterval(check,250);
  try {
    await session(build,async ({browser,url,missing})=>{
      for (const [i,kind] of cases.entries()) {
        const blank=kind.startsWith('blank'), trace=kind.endsWith('trace');
        const prefix=path.join(dir,i+'-'+kind), started=new Date().toISOString();
        const query=new URLSearchParams({q:'high',debug:'',perf:'',seed:String(seed)});
        const viewport={width:1920,height:1080};
        const {page,problems}=blank ? {page:await browser.newPage({viewport,deviceScaleFactor:1}),problems:[]} :
          await openGame(browser,url,{...viewport,query});
        try {
          await page.bringToFront();
          if(blank) await page.setContent('<style>body{margin:0;overflow:hidden}</style><canvas width=1920 height=1080></canvas>');
          else {
            await page.evaluate(installProbe);
            await page.evaluate(async (seed)=>{
              const h=window.__bluehour;
              const {assets}=h.engine;
              const log=window.__criticExchanges={start:performance.now(),alreadyPending:assets.exchanging?.size,requested:[],swaps:[]};
              const request=assets.exchange.bind(assets);
              assets.exchange=async (k,url)=>{
                const r={start:performance.now(),url};
                log.requested.push(r);
                try { return await request(k,url); } finally {r.end=performance.now();}
              };
              const swap=assets.stream.exchange.bind(assets.stream);
              assets.stream.exchange=(a,b)=>{
                const name=assets.kept.find(k=>k.texture===a)?.url ?? a.name;
                const r={name,start:performance.now(),width:b.image?.width,height:b.image?.height};
                log.swaps.push(r);
                try {return swap(a,b);} finally {r.end=performance.now();}
              };
              h.bot(true); h.botSkill(1);
              await h.load({seed});
              log.ready=performance.now();
              log.remaining=assets.exchanging?.size;
              log.busy=assets.busy;
            },seed);
          }
          await page.evaluate(()=>new Promise(requestAnimationFrame));
          const induce=kind==='gctrace';
          if(induce) {
            const heap=await page.context().newCDPSession(page);
            await page.exposeFunction('__criticHeap',async (collect)=>{
              await heap.send(collect?'HeapProfiler.collectGarbage':'Runtime.getHeapUsage');
            });
          }
          const stop=trace ? await startTrace(browser,prefix+'.json.gz') : null;
          const result=await page.evaluate(minute,{seconds,blank,induce});
          check();
          const info=blank ? null : await page.evaluate(()=>window.__bluehour.info());
          const stats=timings({intervals:result.intervals,cpu:[],gpu:[]},5);
          const gaps=result.probe ? correlate(result.probe) : [];
          const ok=blank || (verdict(info,problems,'webgpu')===0 && info.quality==='high' && seed===result.seed);
          const valid=!!args.quiet && !args.trial && !result.hidden && !missing.length && ok && !neighboursSeen.size && stats.elapsed>=seconds*1000-.01;
          const report={revision,kind,started,seconds,seed,valid,neighbours:[...neighboursSeen],problems,missing,info,
            columns:['display','begin','end','simulationSeconds','metres','cpu','cardBusy'], ...result,...stats,gaps};
          save(prefix+'.json',report);
          if(stop) {
            report.trace=await stop();
            save(prefix+'.json',report);
          }
          console.log(prefix,stats.display.frames,'frames, >16.7',stats.over16,'>33 after 5s',stats.over33,
            'valid',valid,'neighbours',report.neighbours,'trace bytes',report.trace?.bytes);
          if(!args.trial && !valid) throw new Error('Invalid display sample');
        } finally { await page.close().catch(()=>{}); }
      }
    },{headed:true,prefix:'/'});
  } finally { clearInterval(timer); }
}
if(args._[0]==='turn') await run();
else queued('turn',...process.argv.slice(2),'--main',revision);
