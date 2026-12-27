// Run through gpu-turns, e.g. $Q node art/machines/measure.mjs B8 flight
// 'quiet' measures the difference in complete WebGPU frame durations.
// 'flight' instead follows the real shoulder camera across both blocks.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {launch,openGame,reportInfo,serve,verdict,write} from '../../tools/lib/browser.mjs';
import {findRoot,openView} from '../../tools/lib/view.mjs';
import {installInsert} from '../../tools/critic/insert.mjs';
import {neighbours} from '../../tools/lib/queue.mjs';

const [name,mode,howMany]=process.argv.slice(2);
if(!/^[a-zA-Z0-9_-]+$/.test(name??'')||!['quiet','flight'].includes(mode))throw Error('Folder name and quiet or flight required');
const root=findRoot(import.meta.dirname),out=path.join(root,'out/S3',name);
fs.mkdirSync(out,{recursive:true});
const view=await openView(root,'S3','measure');
const {server,url}=await serve(root,view.dir,{onSave:(n,data)=>write(path.join(out,n),data)});
const browser=await launch({shaders:path.join(root,'out/tmp/shaders/S3')});
const quantile=(data,q)=>data.slice().sort((a,b)=>a-b)[Math.round(q*(data.length-1))];
const median=data=>(quantile(data,.50001)+quantile(data,.49999))*.5;
let code=1;
try{
  const {page,info,problems}=await openGame(browser,url,{width:1920,height:1080,
    query:new URLSearchParams({harness:'',q:'high',seed:1,perf:''})});
  reportInfo(info);
  if(mode==='quiet'){
    const rounds=Number(howMany??5);
    // Let a previous capture finish its last frames before sampling. A
    // longer overlap is recorded and the trial must be repeated.
    const readyBy=Date.now()+35000;
    while(rounds>1&&neighbours().length&&Date.now()<readyBy)
      await new Promise(resolve=>setTimeout(resolve,500));
    const beside=new Set(neighbours());
    // A second turn can share the middle of the trial and still be gone
    // at the end. Log UTC bounds too, for a check against the queue log.
    const start=new Date().toISOString();
    const monitor=setInterval(()=>{for(const who of neighbours())beside.add(who);},500).unref();
    const rows=await page.evaluate(async rounds=>{
      const h=window.__bluehour,e=h.engine,others=e.slots.map(s=>s.key).filter(k=>k!=='machines'),rows=[];
      const slot=e.slots.find(s=>s.key==='machines');
      // One pair of WebGPU timestamps per pass, as in art/light/passes.mjs.
      // GPUTimer uses the same descriptor field, so derive its first-to-last
      // span from these pairs instead of trying to run both clocks at once.
      e.measureGpu(false);
      const device=e.renderer.backend.device;
      if(!device?.features.has('timestamp-query'))throw Error('timestamp-query unavailable');
      const capacity=2048;
      const set=device.createQuerySet({type:'timestamp',count:capacity});
      const result=device.createBuffer({size:8*capacity,usage:GPUBufferUsage.COPY_SRC|GPUBufferUsage.QUERY_RESOLVE});
      const readback=device.createBuffer({size:8*capacity,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
      const api=GPUCommandEncoder.prototype,draw=api.beginRenderPass,compute=api.beginComputePass;
      let active=false,count=0;
      const stamp=d=>{
        if(!active||d?.timestampWrites)return d;
        if(count+2>capacity)throw Error('Timestamp capacity reached');
        count+=2;
        return {...d,timestampWrites:{querySet:set,beginningOfPassWriteIndex:count-2,endOfPassWriteIndex:count-1}};
      };
      api.beginRenderPass=function(d){return draw.call(this,stamp(d));};
      api.beginComputePass=function(d){return compute.call(this,stamp(d??{}));};
      async function totals(ends,spans){
        const cmd=device.createCommandEncoder();
        cmd.resolveQuerySet(set,0,count,result,0);
        cmd.copyBufferToBuffer(result,0,readback,0,count*8);
        device.queue.submit([cmd.finish()]);
        e.lists?.flush();
        await readback.mapAsync(GPUMapMode.READ,0,count*8);
        const stamps=new BigUint64Array(readback.getMappedRange(0,count*8));
        let sum=0;
        let first=0;
        for(const end of ends){
          if(end<=first)throw Error('Missing pass timestamps');
          let low=stamps[first],high=stamps[first+1];
          for(let i=first;i<end;i+=2) {
            if(stamps[i]<low)low=stamps[i];
            if(stamps[i+1]>high)high=stamps[i+1];
            sum+=Number(stamps[i+1]-stamps[i])/1e6;
          }
          spans.push(Number(high-low)/1e6);
          first=end;
        }
        readback.unmap();
        return sum;
      }
      try{
      for(const shot of ['chase','back','crossing']){
        h.isolate(null);
        h.timeScale(1);
        await h.shot(shot);
        await h.streamed();
        h.timeScale(0);
        await h.step(e.lists?.on?48:12);
        const image=await h.capture('image/jpeg',.94,0);
        await fetch('/__save/'+shot+'.jpg',{method:'POST',body:image});
        for(let r=0;r<rounds;r++)for(const full of r%2?[false,true,true,false]:[true,false,false,true]){
          h.isolate(full?null:others);
          await h.step(4);
          h.perf(true);
          const spans=[];
          let passes=0,workMs=0;
          for(let j=0;j<2;j++){
            count=0;
            active=true;
            const ends=[];
            for(let i=0;i<7;i++){await h.step(1); ends.push(count);}
            active=false;
            passes+=count/2;
            workMs+=await totals(ends,spans);
          }
          spans.sort((a,b)=>a-b);
          rows.push({shot,r,full,lists:e.lists?.on??false,passes:passes/14,workMs:workMs/14,
            n:spans.length,ms:(spans[6]+spans[7])/2,high:spans[13],
            machineCpu:slot.cpuMs.percentile(.5),machineCpuP95:slot.cpuMs.percentile(.95),
            calls:e.drawCalls,tris:e.triangles,distance:h.stats().distance});
        }
      }
      }finally{
        api.beginRenderPass=draw;
        api.beginComputePass=compute;
        set.destroy();
        readback.destroy();
        result.destroy();
      }
      return rows;
    },rounds).finally(()=>clearInterval(monitor));
    const end=new Date().toISOString();
    const summary=[];
    for(const shot of new Set(rows.map(r=>r.shot))){
      const group=rows.filter(r=>r.shot===shot);
      const delta=Array.from({length:rounds},(_,i)=>group.slice(i*4,i*4+4)
        .reduce((sum,r)=>sum+(r.full?.5:-.5)*r.ms,0));
      const actual=Array.from({length:rounds},(_,i)=>group.slice(i*4,i*4+4)
        .reduce((sum,r)=>sum+(r.full?.5:-.5)*r.workMs,0));
      const full=group.filter(r=>r.full),off=group.filter(r=>!r.full);
      summary.push({shot,full:median(full.map(r=>r.ms)),off:median(off.map(r=>r.ms)),median:median(delta),delta,
        activeMs:median(actual),actual,passes:median(full.map(r=>r.passes)),
        cpu:median(full.map(r=>r.machineCpu)),cpuP95:median(full.map(r=>r.machineCpuP95)),
        draws:full[0].calls-off[0].calls,triangles:full[0].tris-off[0].tris});
    }
    for(const who of neighbours())beside.add(who);
    console.log('Other scheduled users', [...beside]);
    console.table(summary.map(({delta,actual,...row})=>row));
    fs.writeFileSync(path.join(out,'quiet.json'),JSON.stringify({main:view.head,start,end,beside:[...beside],summary,rows},null,2));
    if(rows.some(r=>r.n<14||r.passes<11||r.workMs<.25||r.workMs>100))throw Error('Missing frame timestamps');
  }else{
    const frames=Number(howMany??1260),log=fs.readFileSync('src/game/tools/film-g1.txt','utf8');
    await page.evaluate(async inputs=>{
      const h=window.__bluehour;
      h.bot(false);
      h.botSkill(1);
      await h.load({seed:1,inputs});
      h.perf(true);
    },log.trim());
    const spec=JSON.parse(fs.readFileSync('art/fx/shots.json','utf8')).find(s=>s.name==='skimG1');
    await page.evaluate(installInsert,{first:354,back:429,spec});
    const record=await page.evaluate(async({frames})=>{
      const h=window.__bluehour,e=h.engine,slot=e.slots.find(s=>s.key==='machines');
      const {watchDraws}=await import('/src/core/three-inside.ts');
      const written=e.pieces.writes.length,built=e.builds.length;
      const here=e.camera.position.clone(),there=here.clone();
      const rows=[],changes=[],seen=new Set(),pool=slot.ctx.world.getObjectByName('machines in world space');
      const high=pool.children.filter(o=>/^machines\.(van|compact|saloon|estate|delivery)_carPaint$/.test(o.name));
      let tris=0,draws=0,peak=0,peakMeshes={},names=[];
      const spans=[];
      // Record the actual projected endpoints, with the *new* lens on
      // the first frame after a cut. Check those exact rows in the capture.
      function wireTrace(o,c){
        if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
        const bb=o.geometry.boundingBox,m=o.matrixWorld.clone(),centre=bb.getCenter(here.clone());
        const pixel=y=>{
          const p=centre.clone();
          p.y=y;
          p.applyMatrix4(m).project(c);
          return [(1+p.x)*960,(1-p.y)*540];
        };
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,m);
          m.premultiply(o.matrixWorld);
          spans.push({i,frame:window.__criticFrame,a:pixel(bb.min.y),b:pixel(bb.max.y),opacity:o.geometry.getAttribute('coverage').getX(i)});
        }
      }
      const unbind=watchDraws(e.renderer,(o,_mat,c,_pass,count)=>{
        if(c!==e.camera&&!(c.isPerspectiveCamera&&here.setFromMatrixPosition(e.camera.matrixWorld).distanceTo(there.setFromMatrixPosition(c.matrixWorld))<.05))return;
        if(!o.name.startsWith('machines.'))return;
        draws++;tris+=count;
        names.push(o.name);
        if(o.name==='machines.rope_steel'&&(window.__criticFrame===429||window.__criticFrame===430||window.__criticFrame===675||window.__criticFrame===739))wireTrace(o,c);
      });
      for(let i=0;i<frames;i++){
        tris=draws=0;names=[];
        window.__criticFrame=i;
        if(i===0||(i>=428&&i<435)||(i>=652&&i<761)){
          const body=await h.capture('image/jpeg',.97);
          await fetch('/__save/'+String(i).padStart(4,'0')+'.jpg',{method:'POST',body});
          await e.chunks.settled();
          await e.gpuIdle();
        }else await h.step(1);
        if(i>0&&draws>peak){peak=draws;peakMeshes={frame:i,names};}
        const carIDs=new Set();
        for(const o of high)for(let j=0;j<o.count;j++){
          const a=o.instanceMatrix.array;
          carIDs.add(o.name.split('.')[1].split('_')[0]+'@'+Math.round(a[16*j+12])+','+Math.round(-a[16*j+14]));
        }
        const add=[...carIDs].filter(k=>!seen.has(k)),drop=[...seen].filter(k=>!carIDs.has(k));
        if(add.length||drop.length)changes.push({i,add,drop});
        seen.clear();
        for(const key of carIDs)seen.add(key);
        rows.push({i,tris,draws,cpu:slot.frameMs,d:e.ctx.interpolated.distance});
      }
      unbind();
      return {peakMeshes,rows,changes,spans,shaders:[...e.pieces.wrote].filter(([k])=>k.includes('machines')),
        late:e.pieces.writes.slice(written).map(w=>w[1]),pipelines:e.builds.length-built};
    },{frames});
    // capture(0) can submit a second view while resetting. Report that
    // entire submission separately from the single-view frames in flight.
    const flight=record.rows.slice(1);
    const summary={reset:record.rows[0],draws:Math.max(...flight.map(r=>r.draws)),tris:Math.max(...flight.map(r=>r.tris)),
      cpuP95:quantile(flight.map(r=>r.cpu),.95),changes:record.changes.length,
      end:record.rows.at(-1).d,firstOver:flight.find(r=>r.draws>60||r.tris>450000)};
    fs.writeFileSync(path.join(out,'flight.json'),JSON.stringify({main:view.head,summary,...record},null,2));
    console.log('Machines shaders',record.shaders.reduce((s,[,r])=>s+r[0],0),'late',record.late,'pipelines',record.pipelines);
    console.log(summary,record.changes.filter(c=>c.i>648&&c.i<770));
    if(frames>=761){
      const made=spawnSync('ffmpeg',['-n','-v','error','-threads','4','-framerate','60','-start_number','652','-i',path.join(out,'%04d.jpg'),
        '-c:v','libx264','-threads','4','-crf','15','-pix_fmt','yuv420p',path.join(out,'van.mp4')],{stdio:'inherit',windowsHide:true});
      if(made.status!==0)throw Error('Film encoding failed');
    }
  }
  code=verdict(info,problems,'webgpu');
}finally{
  await browser.close();
  await server.close();
}
process.exitCode=code;
