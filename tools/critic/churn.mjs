// A count of live WebGPU handles in the JS wrapper domain. A weak handle
// that dies may have many GPU-side owners. No FPS measurements in this run.
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { main, makeSite, named, queued, save, session } from './site.mjs';

const args=parseArgs(process.argv.slice(2));
const revision=main(args.main), build=await makeSite(revision), seed=Number(args.seed??2);
const file=path.join(named('display',args.name),'handles.json');
async function collect({seed}) {
  const h=window.__bluehour, e=h.engine, d=e.renderer.backend.device;
  h.bot(true);
  h.botSkill(1);
  await h.load({seed});
  const total={}, examples={}, watch={};
  function wrap(obj,name) {
    const old=obj[name];
    if(!old) return;
    total[name]=0;
    watch[name]=[];
    examples[name]={};
    obj[name]=function(...args) {
      const item=old.apply(this,args);
      total[name]++;
      if(total[name]<=20000) watch[name].push(new WeakRef(item));
      const label=item.label || this.label || args[0]?.label || '(unlabelled)';
      if(total[name]<=5000) examples[name][label]=(examples[name][label]??0)+1;
      return item;
    };
  }
  for(const method of ['createTexture','createBuffer','createBindGroup','createBindGroupLayout','createShaderModule',
    'createPipelineLayout','createRenderPipeline','createRenderPipelineAsync','createSampler','createCommandEncoder','createQuerySet'])
    wrap(d,method);
  wrap(GPUTexture.prototype,'createView');
  for(const method of ['beginRenderPass','beginComputePass','finish']) wrap(GPUCommandEncoder.prototype,method);
  wrap(GPUCanvasContext.prototype,'getCurrentTexture');
  window.__criticCounts=()=>Object.fromEntries(Object.entries(watch).map(([k,v])=>[k,{created:total[k],checked:v.length,live:v.filter(r=>r.deref()).length}]));
  // Each interval draws all 60 frames/sec and advances all 120 physics ticks.
  const rows=[];
  for(let i=0;i<1200;i++){
    e.frame(1/60);
    await e.chunks.settled();
    if((i+1)%4===0) await e.gpuIdle();
    if((i+1)%60===0) rows.push({frames:i+1,time:e.clock.info.time,metres:e.ctx.courier.distance,created:{...total}});
  }
  return {rows,examples};
}
if(args._[0]!=='turn') queued('turn',...process.argv.slice(2),'--main',revision);
else await session(build,async ({browser,url,missing})=>{
  const query=new URLSearchParams({q:'high',debug:'',perf:'',harness:'',seed:String(seed)});
  const {page,problems}=await openGame(browser,url,{width:1920,height:1080,query});
  const cdp=await page.context().newCDPSession(page);
  const result=await page.evaluate(collect,{seed});
  const before=await page.evaluate(()=>window.__criticCounts());
  await cdp.send('HeapProfiler.collectGarbage');
  const after=await page.evaluate(()=>window.__criticCounts());
  const info=await page.evaluate(()=>window.__bluehour.info());
  save(file,{revision,seed,info,problems,missing,...result,before,after});
  console.table(after);
  if(verdict(info,problems,'webgpu')!==0 || missing.length) process.exitCode=1;
});
