// $Q node art/objects/cost.mjs key [shot]. High, fixed lens and clock.
// Compare medians within short runs of the same stream to limit clock drift.
import fs from 'node:fs';
import {launch,openGame,serve,verdict} from '../../tools/lib/browser.mjs';
import {openView} from '../../tools/lib/view.mjs';
const root=process.cwd(), key=process.argv[2], shot=process.argv[3]==='--quiet'?'chase':process.argv[3]??'chase';
const quiet=process.argv.includes('--quiet');
if(!/^[a-zA-Z0-9_-]+$/.test(key??''))throw Error('Give a new folder name');
const out='out/S2/'+key;
fs.mkdirSync(out,{recursive:true});
const view=await openView(root,'S2','cost');
const {server,url}=await serve(root,view.dir,{onSave(name,bytes){
  if(name!=='view.png')throw Error(name);
  fs.writeFileSync(out+'/'+name,bytes);
}});
const browser=await launch();
try{
  const {page,info,problems}=await openGame(browser,url,{width:1920,height:1080,
    query:new URLSearchParams({harness:'',q:'high',seed:'1',perf:''})});
  const result=await page.evaluate(async ({shot,quiet})=>{
    const h=window.__bluehour,e=h.engine,rows=[],groups={};
    await h.shot(shot);
    await h.streamed();
    h.timeScale(0);
    await h.step(12);
    const body=await h.capture('image/png');
    const response=await fetch('/__save/view.png',{method:'POST',body});
    if(!response.ok)throw Error(await response.text());
    const slot=e.slots.find(s=>s.key==='objects');
    const nodes=[];
    slot.ctx.world.traverseVisible(o=>{
      if(!o.geometry)return;
      const group=o.name==='objects.tree'||o.name==='objects.planter'?'leaves':
        o.parent?.name==='moving street objects'?'moving':
        ['objects.crook','objects.globe','objects.hydrant','objects.standpipe'].includes(o.name)?'cast':'yard';
      (groups[group]??=[]).push([o.name,o.count??1,Math.min(o.geometry.drawRange.count,o.geometry.index?.count??o.geometry.attributes.position.count)/3]);
      nodes.push({o,mask:o.layers.mask,group});
    });
    const others=e.slots.map(s=>s.key).filter(k=>k!=='objects');
    const regular=['full','none','leaves','yard','moving','cast','full','none'];
    // A quartet cancels linear clock drift. Exchange the outer and inner
    // measurements each round so the two passes share the same history.
    const order=round=>quiet?(round%2?['none','full','full','none']:['full','none','none','full']):
      (round%2?regular.slice().reverse():regular);
    const startUTC=new Date().toISOString();
    for(let round=0;round<(quiet?8:4);round++)for(const omit of order(round)){
      h.isolate(omit==='none'?others:null);
      for(const {o,mask,group} of nodes)o.layers.mask=group===omit?0:mask;
      await h.step(4);
      h.perf(true);
      await h.step(16);
      const meter=e.gpuMs;
      rows.push({omit,round,count:meter.count,p50:meter.percentile(.5),p25:meter.percentile(.25),
        p75:meter.percentile(.75),cpuMean:slot.cpuMs.mean(),cpu95:slot.cpuMs.percentile(.95),calls:e.drawCalls,tris:e.triangles,distance:h.stats().distance});
    }
    return {rows,groups,startUTC,endUTC:new Date().toISOString()};
  },{shot,quiet});
  const summary={};
  for(const k of new Set(result.rows.map(r=>r.omit))){
    const samples=result.rows.filter(r=>r.omit===k);
    const median=name=>{
      const v=samples.map(r=>r[name]).sort((a,b)=>a-b);
      return .5*(v[v.length/2]+v[v.length/2-1]);
    };
    summary[k]={p25:median('p25'),p50:median('p50'),p75:median('p75'),cpuMean:median('cpuMean'),cpu95:median('cpu95'),draws:median('calls'),tris:median('tris')};
  }
  console.table(summary);
  if(quiet){
    result.deltas=Array.from({length:8},(_,i)=>result.rows.slice(4*i,4*i+4)
      .reduce((sum,r)=>sum+(r.omit==='full'?.5:-.5)*r.p50,0));
    const deltas=result.deltas.slice().sort((a,b)=>a-b);
    result.deltaMs=(deltas[3]+deltas[4])/2;
    console.log('Quiet High, median of paired differences (ms)',result.deltaMs,
      'draws',summary.full.draws-summary.none.draws,'triangles',summary.full.tris-summary.none.tris);
  }
  fs.writeFileSync(out+'/cost.json',JSON.stringify({head:view.head,shot,summary,...result},null,2));
  if(result.rows.some(r=>r.count<10))throw Error('Not enough timestamps');
  process.exitCode=verdict(info,problems,'webgpu');
}finally{
  await browser.close();
  await server.close();
}
