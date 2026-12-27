// First second of S5's blue-canal pass, and 2.0 s into night-broome.
// Repeat across hours at the same position. Use --main SHA without
// any edits for the old picture and --base SHA for the S4 overlay.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { parseArgs, list } from '../../tools/lib/args.mjs';

if (!turnHolder()) throw Error('Use gpu-turns');
sharp.concurrency(1);
const args=parseArgs(process.argv.slice(2)), root=process.cwd();
const out=path.resolve(root,'out/S4',args._[0]);
if (args.base || args.main) process.env.BLUEHOUR_MAIN=args.main||args.base;
const view=await openView(root,args.main?undefined:'S4','shoot');
const {server,url}=await serve(root,view.dir,{onSave:(name,bytes)=>write(path.join(out,name),bytes)});
const browser=await launch(), timer=setTimeout(()=>void browser.close(),Math.max(1,Math.min(117000,Number(process.env.S4_STOP??Infinity)-Date.now())));
const width=1920,height=1080;
const q=args.q??'high',backend=args.backend??'webgpu';
try {
  const {page,problems}=await openGame(browser,url,{width,height,query:new URLSearchParams({harness:'',seed:'1',q,backend})});
  const rows=await page.evaluate(async ({hours})=>{
    const h=window.__bluehour,e=h.engine,c=e.ctx;
    h.bot(true);h.botSkill(1);
    const rows=[];
    for (const night of hours) for (const block of ['canalGrand','broomeSpring']) {
      const rain=night===1?1:0;
      await h.load({seed:1,forced:{block,night,rain}});
      let t=0;
      for (const frame of block==='canalGrand'?[5,10,14,19,24,36]:[192,204,210,218]) {
        await h.step(frame-t);
        await e.chunks.settled();
        const name=block+'-'+night+'-'+frame;
        const shot=await h.capture('image/jpeg',0.986,1/60);
        const res=await fetch('/__save/'+name+'.jpg',{method:'POST',body:shot});
        if(!res.ok) throw Error(name);
        const lamps=e.modules.light.lab.field.lamps.all.filter(l=>l.source.parent?.name.startsWith('fx.exhaust'));
        rows.push({name,night,rain,frame,at:c.courier.distance,alt:c.courier.altitude,
          light:c.light.exposure,lamps:lamps.map(l=>l.candela),power:c.courier.thrust,
          time:e.clock.info.time,phase:c.run.phase,state:h.stateHash()});
        t=frame+1;
      }
    }
    return rows;
  },{hours:list(args.hours??'0,1,2').map(Number)});
  const info=await page.evaluate(()=>window.__bluehour.info());
  const before=args.compare && path.resolve(root,'out/S4',args.compare);
  const old=before && JSON.parse(fs.readFileSync(path.join(before,'report.json'),'utf8')).rows;
  const crops=[],cols=before?2:1;
  // This rectangle stays within the left thigh in the native
  // 0500 shot at 210. Keep the parcel and bright flame outside.
  const sample=async file=>{
    const {channels}=await sharp(file).extract({left:1386,top:599,width:29,height:32}).png().toBuffer().then(data=>sharp(data).stats());
    const [r,g,b]=channels.map(v=>v.mean);
    return {rgb:[r,g,b],blue:b-r,y:r*0.2126+g*0.7152+b*0.0722};
  };
  for(const row of rows) {
    if(Math.abs(row.time-(row.frame+1)/60)>0.009 || row.phase!=='flying') problems.push('Wrong tick '+row.name);
    const k=old?.find(r=>r.name===row.name);
    if (old && (!k || row.state!==k.state)) problems.push('Mismatch '+row.name);
    const file=path.join(out,row.name+'.jpg');
    if(row.frame===210) row.sample=await sample(file);
    if(![10,14,19,210].includes(row.frame))continue;
    const area={left:row.frame===210?1184:1088,top:row.frame===210?375:593,width:640,height:480};
    const top=Math.floor(crops.length/cols)*480;
    for(const [i,dir] of (before?[before,out]:[out]).entries()) {
      const input=await sharp(path.join(dir,row.name+'.jpg')).extract(area).png().toBuffer();
      crops.push({input,top,left:i*640});
    }
  }
  await sharp({create:{width:640*cols,height:480*crops.length/cols,channels:3,background:'#121213'}})
    .composite(crops).jpeg({quality:96}).toFile(path.join(out,'sheet.jpg'));
  write(path.join(out,'report.json'),JSON.stringify({main:view.head,overlay:!args.main,rows,problems,faults:info.faults},null,2));
  console.log(view.head,rows.filter(r=>r.sample).map(r=>[r.name,r.sample,r.lamps]),problems,info.faults);
  if(verdict(info,problems,backend))process.exitCode=1;
} finally {clearTimeout(timer);await browser.close();await server.close();}
