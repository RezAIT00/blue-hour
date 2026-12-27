// Run with gpu-turns. Hold the weather and lighting, and take the same
// virtual exposures with and without the extra rain instances. This also
// measures whether the streaks survive compositing into the final image.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';

if (!turnHolder()) throw Error('Use gpu-turns');
const root = process.cwd(), out = path.resolve(root, 'out/S4', process.argv[2] ?? 'wet');
const [backend, quality] = [process.argv[3] ?? 'webgpu',process.argv[4] ?? 'high'];
sharp.concurrency(1);
fs.mkdirSync(out, { recursive: true });
const view = await openView(root,'S4','shoot');
const {server,url} = await serve(root,view.dir,{onSave:(name,bytes)=>write(path.join(out,name),bytes)});
const browser = await launch();
const deadline = setTimeout(()=>void browser.close(),136000);
const shots = JSON.parse(fs.readFileSync('art/fx/shots.json','utf8'));
const width = 1600, height = 900;
try {
  const {page,problems} = await openGame(browser,url,{
    width,height,query:new URLSearchParams({harness:'',seed:'1',backend,q:quality}),
  });
  const pairs = ['rainLamp','alley','fall','shower'];
  const others = [];
  for (const token of process.argv.slice(5)) {
    const [shot, offset] = token.split('+');
    if (!offset) { others.push(shot); continue; }
    const spec = shots.find(s=>s.name===shot);
    if (!spec || !Number.isFinite(+offset)) throw Error('Invalid shot or offset '+token);
    const name = shot + '-' + Math.round(+offset*1000);
    shots.push({...spec, name, time: spec.time+Number(offset)});
    others.push(name);
  }
  const records = await page.evaluate(async ({shots,pairs,others})=>{
    const h = window.__bluehour,e = h.engine;
    h.addShots(shots);
    const fx = e.slots.find(s=>s.key==='fx');
    const bead = fx.ctx.world.getObjectByName('fx.beads'), render = fx.module.render;
    let dry = false;
    const count = {low:620,medium:1280,high:2190,ultra:3400};
    fx.module.render = (ctx,frame) => {
      render(ctx,frame);
      if (dry) {
        const lens = dry === 'glass' ? ({low:11,medium:18,high:29,ultra:42})[ctx.quality] : 0;
        bead.geometry.instanceCount = (frame.time <= ctx.air.trail.until ? count[ctx.quality] : 0) + lens;
        bead.visible = bead.geometry.instanceCount > 0;
      }
    };
    const report = [];
    for (const name of pairs.concat(others)) {
      for (dry of (pairs.includes(name)?[false,'glass',true]:[false])) {
        await h.shot(name);
        const file = name+(dry==='glass'?'-glass':dry?'-without':'')+'.jpg';
        const image = await h.capture('image/jpeg',0.987);
        const resp = await fetch('/__save/'+file,{method:'POST',body:image});
        if (!resp.ok) throw Error('Saving '+file);
        report.push({name,file,dry,rain:e.ctx.light.rain,indexCount:bead.geometry.instanceCount,
          state:h.stateHash(),time:e.renderInfo.time,distance:e.ctx.courier.distance});
      }
    }
    fx.module.render = render;
    return report;
  },{shots,pairs,others});
  const info = await page.evaluate(()=>window.__bluehour.info());
  const status = verdict(info,problems,backend);
  const changes = {};
  for (const name of pairs) {
    const [wet,lens,dry] = records.filter(s=>s.name===name);
    if (!wet || !dry || wet.state!==dry.state || wet.state!==lens.state) throw Error('Flight changed for '+name);
    const read = async record=>sharp(path.join(out,record.file)).greyscale().raw().toBuffer();
    const a = await read(wet), b = await read(dry), c = await read(lens);
    let total=0, high=0, peak=0, brightest=0, middle=0, glass=0, streaks=0;
    for (let i=0;i<a.length;i++) {
      const d=Math.abs(a[i]-b[i]);
      if (d>peak) {peak=d;brightest=i;}
      if (d>8) total++;
      if (Math.abs(a[i]-c[i])>8) streaks++;
      if (Math.abs(b[i]-c[i])>8) glass++;
      if (d>30) high++;
      const x=i%width,y=i/width;
      if (d>8 && x>0.29*width && x<0.71*width && y>height*0.23 && y<height*0.85) middle++;
    }
    changes[name]={total,high,peak,middle,glass,streaks,brightest:[brightest%width,Math.floor(brightest/width)]};
  }
  const result = {main:view.head,quality,backend,records,changes,problems,faults:info.faults};
  write(path.join(out,'weather.json'),JSON.stringify(result,null,2));
  console.log(view.head,changes,problems,info.faults);
  if (status) process.exitCode=1;
} finally {
  clearTimeout(deadline);
  await browser.close();
  await server.close();
}
