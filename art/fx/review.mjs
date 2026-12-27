// The critic's 08:00 reel. Replay the whole lead-in at 60 Hz so the
// pressure, gimbals, camera and exposure are the ones in the film.
// $Q node art/fx/review.mjs night --base 7942908
// --main <sha> uses the committed files alone for an A/B print.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { parseArgs } from '../../tools/lib/args.mjs';

if (!turnHolder()) throw Error('Use gpu-turns');
sharp.concurrency(1);
const root = process.cwd(), args = parseArgs(process.argv.slice(2));
const name = args._[0];
if (!name || !/^[a-z0-9_-]+$/i.test(name)) throw Error('Give this comparison a new folder name');
const out = path.resolve(root,'out/S4',name);
if (fs.existsSync(path.join(out,'shots.json'))) throw Error('Comparison already exists');
if (args.main || args.base) process.env.BLUEHOUR_MAIN = args.main ?? args.base;
const overlay = args.main ? undefined : 'S4', q = args.q ?? 'high', backend = args.backend ?? 'webgpu';
const view = await openView(root,overlay,'shoot');
const takes = [
  { label:634, frame:184, night:1, rain:1, left:1330, top:540, altitude:2.3569123882 },
  { label:1059, frame:714, night:2, rain:0, left:1230, top:560, altitude:2.0955078357 },
];
const prints = new Map();
const {server,url} = await serve(root,view.dir,{onSave:(name,bytes)=>{prints.set(name,bytes);}});
const browser = await launch();
const timer = setTimeout(()=>void browser.close(),Math.max(1,Math.min(128000,Number(process.env.S4_STOP??Infinity)-Date.now())));
try {
  const {page,problems} = await openGame(browser,url,{width:1920,height:1080,
    query:new URLSearchParams({q,backend,seed:'1',harness:''})});
  const rows = await page.evaluate(async takes=>{
    const h=window.__bluehour, e=h.engine, c=e.ctx.courier, rows=[];
    h.bot(true);
    h.botSkill(1);
    for (const {night,rain,label,frame} of takes) {
      await h.load({seed:1,forced:{night,rain,block:'broomeSpring'}});
      await h.step(frame-10);
      for(let d=-10;d<=(night===1?9:0);d++){
        await e.chunks.settled();
        const blob=await h.capture('image/jpeg',0.97,1/60);
        if(night===2 && d)continue;
        const file='f'+(label+d)+'.jpg';
        const response=await fetch('/__save/'+file,{method:'POST',body:blob});
        if(!response.ok)throw Error('Failed to save '+file);
        const p=e.camera.position.clone(), v=p.clone();
        const axes=['left','right'].map(side=>{
          e.ctx.courierVisual.nozzle(side,p,v);
          const at=m=>p.clone().addScaledVector(v,m).project(e.camera).toArray().slice(0,2)
            .map((z,i)=>(1+(i?-z:z))*(i?540:960));
          return {exit:at(0),end:at(1.25)};
        });
        rows.push({file,night,label,d,axes,exposure:e.ctx.light.exposure,time:e.clock.info.time,
          altitude:c.altitude,thrust:c.thrust,button:c.burning,hash:h.stateHash()});
      }
    }
    return rows;
  },takes);
  const info=await page.evaluate(()=>window.__bluehour.info());
  fs.mkdirSync(out,{recursive:true});
  const panels=[],strip=[];
  for(const [i,shot] of takes.entries()){
    for(const row of rows.filter(r=>r.label===shot.label)){
      const bytes=prints.get(row.file);
      if(!row.d){
        if(Math.abs(shot.altitude-row.altitude)>1e-5)problems.push('Different flight '+row.file);
        write(path.join(out,row.file),bytes);
        const input=await sharp(bytes).extract({left:shot.left,top:shot.top,width:370,height:460})
          .resize(925,1150).png().toBuffer();
        panels.push({input,left:i*935,top:0});
        const pixels=await sharp(bytes).greyscale().raw().toBuffer();
        row.luma=row.axes.map(axis=>profile(axis,row.thrust,pixels));
        console.log(row);
      }
      if(!i){
        const input=await sharp(bytes).extract({left:shot.left-40,top:shot.top-108,width:475,height:594})
          .resize(235,294).jpeg({quality:95}).toBuffer();
        strip.push({input,left:(row.d+10)%5*237,top:Math.floor((row.d+10)/5)*296});
      }
      if (row.d && !i) write(path.join(out,row.file),await sharp(bytes)
        .extract({left:shot.left-40,top:shot.top-108,width:475,height:594}).jpeg({quality:97}).toBuffer());
    }
  }
  const sheet=(file,items,width,height)=>sharp({create:{width,height,channels:3,background:'#080808'}})
    .composite(items).png().toFile(path.join(out,file));
  await sheet('look.png',panels,1860,1150);
  await sheet('sequence.png',strip,1183,1182);
  write(path.join(out,'shots.json'),JSON.stringify({main:view.head,overlay,q,backend,problems,faults:info.faults,rows},null,2));
  if(verdict(info,problems,backend))process.exitCode=1;
} finally {
  clearTimeout(timer);
  await browser.close();
  await server.close();
}

// Display values, 0..255. Probe three compression centres and the two
// spaces between. Stay within 6 px of the projected nozzle axis to avoid
// measuring a bright window through the gas. Average 3 px across and
// 5 px down the axis to reject an isolated highlight or thin rain streak.
function profile({exit:[x,y],end:[ex,ey]},thrust,pixels){
  const dx=(ex-x)/1.25, dy=(ey-y)/1.25, scale=Math.hypot(dx,dy);
  const pitch=0.154+0.127*thrust, run=0.43+0.885*thrust;
  const trace=[];
  for(let i=0;i<=200;i++){
    let sum=0;
    for(let j=-2;j<=2;j++){
      const m=i/200+j/scale;
      let best=0;
      for(let k=-6;k<=6;k++){
        let total=0;
        for(let w=k-1;w<=k+1;w++){
          const u=Math.round(x+dx*m+dy*w/scale),v=Math.round(y+dy*m-dx*w/scale);
          total+=pixels[v*1920+u];
        }
        best=Math.max(best,total/3);
      }
      sum+=best;
    }
    trace.push(Math.round(sum/5));
  }
  return [0.5,1,1.5,2,2.5].map(phase=>{
    const m=(phase-0.026)*pitch, centre=Math.round(200*m/(1+0.117*m/run));
    const window=trace.slice(centre-9,centre+9);
    return phase%1 ? Math.max(...window) : Math.min(...window);
  });
}
