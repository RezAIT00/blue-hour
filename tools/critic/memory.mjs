// A continuous simulation on both backends, with no reload, split or time skip.
// Every 120 Hz physics step runs. Drawing fewer frames lets the ten minutes
// fit one rendering ticket. This is not a live-play timing certification.
// node tools/critic/memory.mjs --main SHA --backend webgpu --seed 1 --hz 5 --minutes 20 --no-event-log
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { main, makeSite, named, queued, save, session } from './site.mjs';

const args=parseArgs(process.argv.slice(2),['normal','no-event-log']);
const revision=main(args.main), backend=args.backend ?? 'webgpu', seed=Number(args.seed??1);
const hz=Number(args.hz??12), minutes=Number(args.minutes??10);
if(!['webgpu','webgl2'].includes(backend) || !Number.isInteger(seed) ||
   !Number.isInteger(minutes) || minutes<1 || minutes>20 || !(hz>=4 && hz<=60 && 120%hz===0)) throw new Error('Invalid bot run');
const quality=backend==='webgpu'?'high':'low';
const build=await makeSite(revision), dir=named('measure',revision.slice(0,12));

async function advance({to,hz,left}) {
  const h=window.__bluehour, e=h.engine, ctx=e.ctx, clock=e.clock.info;
  const start=performance.now();
  let pictures=0;
  while(clock.frame<to && ctx.run.phase!=='over' && !e.lost && performance.now()-start<left) {
    const steps=Math.min(120/hz,to-clock.frame);
    // The display clock clamps frames longer than 100 ms. Scale only its
    // input when requesting a lower display rate. Game slow motion stays on.
    e.timeScale=Math.max(1,steps/12);
    e.frame(Math.min(.1,steps/120));
    await e.chunks.settled();
    if(++pictures%4===0) await e.gpuIdle();
  }
  await e.chunks.settled();
  await e.gpuIdle();
  const mem=e.renderer.info.memory;
  return {pictures,steps:clock.frame,time:clock.time,metres:ctx.courier.distance,phase:ctx.run.phase,
    pieces:ctx.pieces.length,lost:e.lost,quality:ctx.quality,hash:h.stateHash(),inputLength:h.inputLog().length,
    tracked:e.memory?.bytes()??null,resources:e.memory?.live.size??null,
    textures:mem.textures,textureBytes:mem.texturesSize??null,geometries:mem.geometries,geometryBytes:mem.geometriesSize??null,
    faultCount:e.faults.length,events:h.eventLog().length,late:e.latePipelines.length,latePipelines:e.latePipelines.slice(0,20)};
}

async function run() {
  const start=Date.now(), file=path.join(dir,'memory-'+backend+'-'+seed+'-'+start+'.json');
  await session(build,async ({browser,url,missing})=>{
    const query=new URLSearchParams({q:quality,backend,harness:'',debug:'',seed:String(seed)});
    const {page,problems,info}=await openGame(browser,url,{width:1920,height:1080,query});
    const cdp=await page.context().newCDPSession(page);
    const ready=await page.evaluate(async ({seed,normal,noEventLog})=>{
      const h=window.__bluehour, e=h.engine;
      // The harness forces debug on. Normal play does not retain a second
      // copy of every event. Keep the run's real input recorder in both cases.
      if(noEventLog){
        if(typeof e.events.keepLog!=='boolean')throw Error('Check event logging on this build');
        e.events.keepLog=false;
      }
      h.bot(true); h.botSkill(1);
      if(typeof e.modules.game.pilot?.careful==='boolean') e.modules.game.pilot.careful=!normal;
      await h.load({seed});
      await h.step(0);
      h.perf(true);
      return {eventLogging:e.events.keepLog,careful:e.modules.game.pilot?.careful,size:[e.options.canvas.width,e.options.canvas.height]};
    },{seed,normal:!!args.normal,noEventLog:!!args['no-event-log']});
    const report={revision,backend,quality,minutes,hz,seed,started:new Date(start).toISOString(),ready,info,missing,problems,rows:[],valid:false};
    for(let minute=0;minute<=minutes;minute++) {
      const left=147000-(Date.now()-start);
      if(left<=0) break;
      const row=await page.evaluate(advance,{hz,to:minute*7200,left});
      await cdp.send('HeapProfiler.collectGarbage');
      const heap=await cdp.send('Runtime.getHeapUsage');
      const counters=await cdp.send('Memory.getDOMCounters');
      report.rows.push({...row,heap,counters,wallMs:Date.now()-start});
      console.log(backend,minute,row.steps,Math.floor(row.metres)+' m',row.phase,row.pictures,'frames',
        'heap',heap.usedSize,'tracked',row.tracked,'textures',row.textures,'geometry',row.geometries);
      save(file,report);
      if(row.steps!==minute*7200 || row.lost || row.phase==='over' || row.faultCount) break;
    }
    const final=await page.evaluate(()=>window.__bluehour.info());
    report.final=final;
    report.valid=verdict(final,problems,backend)===0 && !missing.length && report.rows.length===minutes+1 &&
      report.rows.every((r,i)=>(!args['no-event-log']||r.events===0)&&r.steps===i*7200 && r.phase!=='over' && !r.lost && !r.faultCount && r.quality===quality);
    save(file,report);
    console.log('Memory',file,report.valid?'complete':'incomplete');
    if(!report.valid) process.exitCode=1;
  });
}

if(args._[0]==='turn') await run();
else queued('turn',...process.argv.slice(2),'--main',revision);
