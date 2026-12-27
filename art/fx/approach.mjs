// Compare the two moving hazards in the actual chase camera at 1.2 s,
// at ten metres and at contact. Then approach the same geometry with a
// fixed lens. Only the last group puts a fixture in the live world.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { parseArgs, list } from '../../tools/lib/args.mjs';

if (!turnHolder()) throw Error('Use gpu-turns');
const args = parseArgs(process.argv.slice(2), ['pairs','plate','fixed']);
const root = process.cwd(), out = path.resolve(root, 'out/S4', args._[0]);
const quality = args.q ?? 'high', backend = args.backend ?? 'webgpu';
const hours = list(args.hours??'0,1,2').map(Number), kinds=list(args.views??'steam,pigeons');
const seed = Number(args.seed??1);
const width = 1920, height = 1080;
sharp.concurrency(1);
fs.mkdirSync(out,{recursive:true});
if (args.base) process.env.BLUEHOUR_MAIN=args.base;
const view = await openView(root, 'S4', 'shoot');
const { server, url } = await serve(root, view.dir, { onSave: (name,bytes) => write(path.join(out,name),bytes) });
const browser = await launch();
const timer = setTimeout(() => void browser.close(),136000);
try {
  const {page,problems} = await openGame(browser,url,{width,height,
    query:new URLSearchParams({harness:'',seed:String(seed),q:quality,backend})});
  const shots = await page.evaluate(async ({kinds,hours,seed,plate,fixed}) => {
    const h=window.__bluehour, e=h.engine, c=e.ctx;
    const fx = e.slots.find(s=>s.key==='fx');
    const rows = [];
    const save = async name => {
      const photo = await h.capture('image/jpeg',0.984,0);
      const ok = await fetch('/__save/'+name+'.jpg',{method:'POST',body:photo});
      if (!ok.ok) throw Error('Save '+name);
    };
    const capture = async (name,spec) => {
      const mesh=fx.ctx.world.getObjectByName(spec.kind==='steam'?'fx.steam':'fx.flock');
      const d=spec.at-c.interpolated.distance;
      // Restrict the comparison to the projected hazard. Temporal
      // filtering can still change a pixel even in two stills with
      // the very same simulation time, particularly at the horizon.
      const steam=spec.kind==='steam';
      const ground=c.street.roadHeight(spec.at);
      const bounds={l:1920,r:0,t:1080,b:0};
      const model=c.hazards.get(spec.kind);
      const band={low:0,high:0};
      model.closed(spec,e.renderInfo.time,band);
      for(const x of [-1,1]) for(const z of [-1,1]) for(const y of [band.low,band.high]) {
        const v=c.interpolated.position.clone();
        v.set(spec.x+x*(steam?1:1.29)*spec.size,ground+y,v.z-d+z*(steam?1:0.82)*spec.size);
        v.project(e.camera);
        const px=Math.round((v.x+1)*960),py=Math.round((1-v.y)*540);
        bounds.l=Math.min(bounds.l,px);bounds.r=Math.max(bounds.r,px);
        bounds.t=Math.min(bounds.t,py);bounds.b=Math.max(bounds.b,py);
      }
      const row={name,time:e.renderInfo.time,speed:c.courier.speed,phase:c.run.phase,band,bounds,
        distance:d,seconds:d/c.courier.speed,night:c.light.night,rain:c.light.rain,
        eye:e.camera.position.toArray(),instances:mesh.geometry.instanceCount,visible:mesh.visible,
        spec, state:h.stateHash()};
      await save(name);
      if (plate) {
        const mask=mesh.layers.mask;
        mesh.layers.mask=0;
        await save(name+'-off');
        mesh.layers.mask=mask;
      }
      rows.push(row);
    };
    if (!fixed) for(const kind of kinds) for(const night of hours) {
      h.bot(true); h.botSkill(1);
      const rain=night===1?1:0;
      await h.load({seed,forced:{hazard:kind,night,rain}});
      await h.skip(1);
      let spec;
      for (let j=0; j<120; j++) {
        spec = c.pieces.flatMap(p=>p.hazards).filter(v=>v.kind===kind && v.at>c.courier.distance+9).sort((a,b)=>a.at-b.at)[0];
        if (spec) break;
        await h.skip(0.7);
      }
      if (!spec) throw Error('No '+kind);
      for(const cue of ['lead','ten','near','passed']) {
        let steps=0;
        for (;steps<140;steps++) {
          const left=spec.at-c.courier.distance;
          const target=cue==='lead'?1.2*c.courier.speed:cue==='ten'?10:cue==='near'?3:-0.84;
          const dt=(left-target)/Math.max(6,c.courier.speed);
          if(dt<1/60 || c.run.phase!=='flying') break;
          if(dt>0.19) await h.skip(Math.min(0.79,dt-0.14));
          else await h.step(Math.max(1,Math.min(7,Math.floor(60*dt))));
        }
        await capture(kind+'-'+night+'-'+cue,spec);
      }
    }
    for (const kind of kinds) {
      const steam=kind==='steam';
      for(const [name,eye,target,mm] of (steam ? [
        ['column',[-3.75,1.24,-4.07],[0,1.65,0],26],
        ['lip',[-2.62,0.74,-2.22],[0,0.10,0],44],
        ['iron',[-1.14,1.39,-1.31],[0,0.21,0],44],
        ['upper',[2.89,2.3,-2.4],[0,2.13,0],34],
      ] : [
        ['across',[-2.91,2.15,-0.73],[0,2.08,0],47],
        ['flock',[0,2.32,-3],[0,2.08,0],33],
        ['wing',[-1.35,2,-1.2],[-0.62,2.0,0.03],55],
        ['portrait',[-1.48,2.07,0.148],[-0.81,2.09,0.21],38],
        ['feet',[0.93,1.54,-1.16],[0.56,2.05,0],50],
      ])) {
        h.bot(true);h.botSkill(1);
        await h.load({seed,forced:{altitude:8,night:0,rain:0}});
        await h.skip(5.62);
        const at=c.courier.distance+5.68;
        const piece=c.pieces.find(p=>at>=p.startDistance && at<p.startDistance+p.length);
        if(!piece) throw Error('Fixture off street');
        const spec={kind,y:steam?1.65:2.08,x:0,size:1,phase:0.45,travel:0.21,period:4,
          side:'right',id:-10,at,seed};
        const sample = {...piece,id:-10,hazards:[spec]};
        await fx.module.prepare(sample);
        e.shot={space:'street',name,at,position:eye,target,focalLengthMm:mm};
        await h.step(15);
        await capture(name,spec);
        fx.module.release(sample.id);
      }
    }
    return rows;
  },{kinds,hours,seed,plate:!!args.plate,fixed:!!args.fixed});
  const info=await page.evaluate(()=>window.__bluehour.info());
  const tiles=[],w=430,h=242,cols=4;
  for (let i=0;i<shots.length;i++) {
    const row=shots[i],top=Math.floor(i/cols)*(h+19),left=i%cols*w;
    const on=path.join(out,row.name+'.jpg');
    if (args.plate) {
      const a=await sharp(on).removeAlpha().raw().toBuffer();
      const b=await sharp(path.join(out,row.name+'-off.jpg')).removeAlpha().raw().toBuffer();
      const tally=[0,0,0],rgb=[0,0,0];
      let x0=width,x1=0,y0=height,y1=0;
      for(let p=0;p<width*height;p++) {
        const x=p%width,y=Math.floor(p/width);
        if(x<row.bounds.l || x>row.bounds.r || y<row.bounds.t || y>row.bounds.b) continue;
        const j=3*p;
        const r=a[j]-b[j],g=a[j+1]-b[j+1],l=a[j+2]-b[j+2];
        const delta=0.213*r+0.715*g+0.072*l;
        if (Math.abs(delta)<12) continue;
        tally[0]++;
        if (Math.abs(delta)>=36) tally[1]++;
        if (Math.abs(delta)>=64) tally[2]++;
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        for(let k=0;k<3;k++) rgb[k]+=a[j+k];
      }
      row.contrast={tally,rgb:rgb.map(n=>Math.round(n/Math.max(1,tally[0]))),x0,x1,y0,y1};
      if(row.name.endsWith('-lead') && (!row.visible || !tally[0] || Math.abs(row.seconds-1.2)>0.06))
        problems.push('Missed lead '+row.name);
    }
    const tile=await sharp(on).resize(w,h).jpeg({quality:93}).toBuffer();
    const label=row.name+'   '+row.distance.toFixed(1)+' m   '+row.seconds.toFixed(2)+' s';
    const title=Buffer.from('<svg width="430" height="19"><text x="6" y="13" font-size="12" font-family="Arial" fill="#eee">'+label+'</text></svg>');
    tiles.push({input:tile,left,top:top+19},{input:title,left,top});
  }
  await sharp({create:{width:w*cols,height:Math.ceil(shots.length/cols)*(h+19),channels:3,background:'#181818'}})
    .composite(tiles).jpeg({quality:95}).toFile(path.join(out,'sheet.jpg'));
  if(args.pairs) for (const [name,file,by] of [
    ['lip','steam','Diego Torres Silvestre'],['portrait','pigeon','Hari K Patibanda'],
  ]) {
    const src=path.resolve('out/S4/ref/'+file+'.jpg');
    if(!fs.existsSync(src) || !shots.some(s=>s.name===name)) continue;
    const {width:sw,height:sh}=await sharp(src).metadata();
    const w=Math.min(width,sw),h=Math.min(height,sh);
    const crop=(file,x,y)=>sharp(file).extract({left:Math.floor((x-w)/2),top:Math.floor((y-h)/2),width:w,height:h}).png().toBuffer();
    const game=await crop(path.join(out,name+'.jpg'),width,height);
    const photo=file==='pigeon'
      ? await sharp(src).resize(w,h,{fit:'contain',background:'#171717'}).png().toBuffer()
      : await crop(src,sw,sh);
    const tag=Buffer.from('<svg width="'+w+'" height="25"><text x="6" y="17" fill="#eee" font-family="Arial" font-size="13">'+by+' / CC BY / local comparison only</text></svg>');
    await sharp({create:{width:w,height:h*2+28,channels:3,background:'#171717'}})
      .composite([{input:tag,left:0,top:0},{input:photo,left:0,top:25},{input:game,left:0,top:28+h}])
      .jpeg({quality:97}).toFile(path.join('out/S4/ref',path.basename(out)+'-'+name+'-pair.jpg'));
  }
  write(path.join(out,'report.json'),JSON.stringify({main:view.head,quality,backend,shots,problems,faults:info.faults},null,2));
  console.log(view.head,shots.map(r=>[r.name,r.distance.toFixed(1),r.contrast?.tally]),problems,info.faults);
  if (verdict(info,problems,backend)) process.exitCode=1;
} finally {clearTimeout(timer);await browser.close();await server.close();}
