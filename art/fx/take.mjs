// Reproduce S5's actual frame numbers, start times and camera edit.
// Contains no footage. Requires the local first take made by S5.
// $Q node art/fx/take.mjs haze01
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { installInsert } from '../../tools/critic/insert.mjs';
if (!turnHolder()) throw Error('Use gpu-turns');
sharp.concurrency(1);
const root = process.cwd(), out = path.resolve(root,'out/S4',process.argv[2]);
const before = path.resolve(root,'out/critic/film/g1-final');
const film = JSON.parse(fs.readFileSync(path.join(before,'film.json'),'utf8'));
const old = JSON.parse(fs.readFileSync(path.join(before,'track.json'),'utf8'));
const {width,height,quality,seed}=film;
const view=await openView(root,'S4','shoot');
fs.mkdirSync(out,{recursive:true});
const {server,url}=await serve(root,view.dir,{onSave:(name,bytes)=>write(path.join(out,name),bytes)});
const browser=await launch();
const timer=setTimeout(()=>void browser.close(),137000);
try {
  const {page,problems}=await openGame(browser,url,{width,height,
    query:new URLSearchParams({harness:'',q:quality,seed:String(seed)})});
  await page.evaluate(async(film)=>{
    const h=window.__bluehour;
    h.bot(false); h.botSkill(1);
    await h.load({seed:film.seed,inputs:film.replay});
    h.perf(true);
  },film);
  await page.evaluate(installInsert,film.insert);
  const records=await page.evaluate(async()=>{
    const h=window.__bluehour, e=h.engine, records=[];
    for(let frame=0;frame<=400;frame++){
      await e.chunks.settled();
      window.__criticFrame=frame;
      if (frame<380) {await h.step(1);continue;}
      const picture=await h.capture('image/jpeg',.97,1/60);
      const stem=String(frame).padStart(6,'0');
      const r=await fetch('/__save/'+stem+'.jpg',{method:'POST',body:picture});
      if(!r.ok) throw Error('save failed');
      const c=e.camera, p=e.ctx.courier, o=e.ctx.originOffset;
      records.push({frame,stem,pose:[frame,e.clock.info.time,p.distance,p.speed,p.altitude,p.mode,e.ctx.run.phase,
        c.position.x-o.x, c.position.y-o.y, c.position.z-o.z,
        c.quaternion.x,c.quaternion.y,c.quaternion.z,c.quaternion.w,c.fov,window.__criticFrame===window.__criticInsert?'skimG1':'game'],
        time:e.renderInfo.time,state:h.stateHash(),pressure:e.ctx.air.downwash.strength,wet:e.ctx.air.available});
    }
    return records;
  });
  const info=await page.evaluate(()=>window.__bluehour.info());
  const status=verdict(info,problems,'webgpu');
  const gap=records.filter(r=>JSON.stringify(r.pose)!==JSON.stringify(old.track[r.frame])).map(r=>r.frame);
  const layers=[];
  for (const [row,frame] of [380,383,386,390,394,397,400].entries()) {
    const name=String(frame).padStart(6,'0')+'.jpg';
    for(const [j,dir] of [path.join(before,'frames'),out].entries()){
      const input=await sharp(path.join(dir,name)).extract({left:396,top:520,width:1200,height:390})
        .resize(810,263).jpeg({quality:97}).toBuffer();
      layers.push({input,left:810*j,top:263*row});
    }
  }
  await sharp({create:{width:1620,height:1841,channels:3,background:'#101010'}})
    .composite(layers).jpeg({quality:96}).toFile(path.join(out,'pairs.jpg'));
  write(path.join(out,'report.json'),JSON.stringify({head:view.head,comparison:film.revision,gap,records,problems,faults:info.faults},null,2));
  console.log(view.head,records.length,'frames','differences in flight or camera',gap,problems,info.faults);
  if (status||gap.length) process.exitCode=1;
} finally { clearTimeout(timer);await browser.close();await server.close(); }
