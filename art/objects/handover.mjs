// G1 replay at normal speed in the original camera. No extra lights, no
// simulated delivery state. Write only our own view of O5's inputs.
import fs from 'node:fs';
import {launch, openGame, serve, verdict} from '../../tools/lib/browser.mjs';
import {openView} from '../../tools/lib/view.mjs';
const root=process.cwd(),key=process.argv[2];
if(!/^[a-zA-Z0-9_-]+$/.test(key??''))throw Error('Give a new look name');
const out='out/S2/'+key;
fs.mkdirSync(out,{recursive:true});
const view=await openView(root,'S2','handover');
const {server,url}=await serve(root,view.dir,{onSave(name,bytes){
  if(!/^at[0-9]+\.png$/.test(name))throw Error(name);
  fs.writeFileSync(out+'/'+name,bytes);
}});
const browser=await launch(), cost=process.argv.includes('--cost');
try {
  const {page,info,problems}=await openGame(browser,url,{width:1920,height:1080,
    query:new URLSearchParams({harness:'',q:'high',seed:'1',...(cost?{perf:''}:{})})});
  const original='out/S2/edgesBefore/path.json';
  const inputs=process.argv.includes('--edges') && fs.existsSync(original)
    ? JSON.parse(fs.readFileSync(original,'utf8')).inputs
    : fs.readFileSync('src/game/tools/film-g1.txt','utf8').trim();
  const frames=process.argv.includes('--edges')?[113,115,117,118,162,205,252,280,310,344,374,406,468,532,575]:
    [86,156,216,319,469,535,560,584,598,604,610,616,620,633,660];
  const trace=process.argv.includes('--trace');
  const {rows,timing}=await page.evaluate(async ({inputs,frames,trace})=>{
    const h=window.__bluehour, rows=[];
    const {watchDraws}=await import('/src/core/three-inside.ts');
    const root=h.engine.slots.find(s=>s.key==='objects').ctx.world;
    h.bot(false);
    await h.load({seed:1,inputs});
    await h.streamed();
    h.perf(true);
    let elapsed=0;
    const steps=trace?Array.from({length:frames.at(-1)},(_,i)=>i+1):frames;
    for(const frame of steps) {
      if(frame-elapsed>30) {
        await h.skip((frame-elapsed-28)/60);
        elapsed=frame-28;
      }
      await h.step(frame-elapsed-1);
      elapsed=frame;
      const eye=h.engine.camera.position.clone(),there=eye.clone(),groups={};
      let draws=0,triangles=0;
      const stop=watchDraws(h.engine.renderer,(o,_,camera,pass,faces)=>{
        if(camera!==h.engine.camera&&(!camera.isPerspectiveCamera||eye.setFromMatrixPosition(h.engine.camera.matrixWorld)
          .distanceTo(there.setFromMatrixPosition(camera.matrixWorld))>.05))return;
        for(let p=o;p;p=p.parent)if(p===root){
          draws++;triangles+=faces;
          const record=groups[o.name]??={calls:0,faces:0};
          record.calls++;record.faces+=faces;
          break;
        }
      });
      const body=frames.includes(frame)?await h.capture('image/png'):await h.step(1);
      stop();
      if(body){
        const result=await fetch('/__save/at'+frame+'.png',{method:'POST',body});
        if(!result.ok)throw Error(await result.text());
      }
      const e=h.engine, ctx=e.ctx, d=ctx.pieces.flatMap(p=>p.deliveries).find(d=>d.hatch.name==='36 floor 2 window 6');
      const {x,y,z}=ctx.interpolated.position;
      rows.push({frame,time:frame/60,state:d?.state,x,y,z,distance:ctx.interpolated.distance,at:d?.at,draws,triangles,groups});
    }
    const cpu=h.engine.slots.find(s=>s.key==='objects').cpuMs;
    return {rows,timing:{frames:cpu.count,meanMs:cpu.mean(),p95Ms:cpu.percentile(.95),maxMs:cpu.percentile(1)}};
  },{inputs,frames,trace});
  if(trace){
    // The first call after a reset may draw the scene twice. Keep it in
    // the file and show both totals so a change there cannot go unnoticed.
    const [reset,...flight]=rows;
    console.log('Reset frame',reset.draws,'draws',reset.triangles,'triangles');
    const peak=k=>flight.reduce((a,b)=>a[k]>=b[k]?a:b);
    console.log(flight.length,'flight frames, most draws at',peak('draws').frame,peak('draws').draws,
      'most triangles at',peak('triangles').frame,peak('triangles').triangles);
  }
  console.table(rows.filter(row=>frames.includes(row.frame)).map(({frame,time,state,distance,at,draws,triangles})=>({frame,time,state,distance,at,draws,triangles})));
  console.log('objects module CPU',timing);
  fs.writeFileSync(out+'/path.json',JSON.stringify({inputs,head:view.head,rows,timing},null,2));
  if(cost) {
    // Hold the production chase camera still. Hide just the geometry, not
    // gameplay or the registered lamps. This includes the cost in the mirror.
    // Alternate order so that warm-up and clock drift weigh equally.
    const samples=await page.evaluate(async()=>{
      const h=window.__bluehour,e=h.engine, rows=[];
      await h.shot('chase');
      await h.streamed();
      h.timeScale(0);
      const rest=e.slots.map(s=>s.key).filter(k=>k!=='objects');
      for(const visible of [true,false,false,true,false,true,true,false]){
        h.isolate(visible?null:rest);
        await h.step(6);
        h.perf(true);
        await h.step(24);
        const meter=e.gpuMs;
        rows.push({visible,count:meter.count,median:meter.percentile(.5),mean:meter.mean(),
          calls:e.drawCalls,tris:e.triangles,distance:h.stats().distance});
      }
      return rows;
    });
    console.table(samples);
    const median=on=>samples.filter(s=>s.visible===on).reduce((sum,s)=>sum+s.median,0)/4;
    const delta=median(true)-median(false);
    fs.writeFileSync(out+'/cost.json',JSON.stringify({head:view.head,samples,delta},null,2));
    if(samples.some(r=>r.count<12))console.log('insufficient GPU timestamps');
    else console.log('Change in time for the entire frame, average of median differences (ms)',delta);
  }
  process.exitCode=verdict(info,problems,'webgpu');
}finally{
  await browser.close();
  await server.close();
}
