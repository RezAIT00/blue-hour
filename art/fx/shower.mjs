// Under gpu-turns only. Shoot the same place at several rain rates,
// including a dry plate. Preserve the weather except for the rain rate.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { launch, openGame, serve, verdict, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
import { parseArgs, list } from '../../tools/lib/args.mjs';

if (!turnHolder()) throw Error('Use gpu-turns');
const args = parseArgs(process.argv.slice(2), ['after','plate','pairs','course']);
const root = process.cwd(), out = path.resolve(root, 'out/S4', args._[0]);
const quality = args.q ?? 'high', backend = args.backend ?? 'webgpu';
const [width,height] = (args.size??'1920x1080').split('x').map(Number);
const angles = list(args.views??'window,street,rainLamp,basin,low,cross,overhead,gate');
const afterView = args.afterView;
if (afterView && !angles.includes(afterView)) throw Error('Unknown drainage view '+afterView);
const levels = list(args.levels??'0.2,0.6,1').map(Number);
const originals = JSON.parse(fs.readFileSync('art/fx/shots.json','utf8'));
const shots = [];
// Advance through both real weather ramps without forcing the light,
// the pilot, the wetness or an extra shower. Never skip a changing
// part of the weather. Skip only long stretches of constant weather.
if(args.course) {
  for(const at of list(args.marks??'750,792,821,848,888,936,1496,1550,1600,1660,1705,1740,1900,2280').map(Number)) {
    shots.push({name:'at-'+at,course:true,native:true,at});
  }
} else for (const name of angles) {
  const camera = name === 'chase88' ? {time:5323/60, native:true}
    : name === 'cut' ? {time:11.93,native:true,inputs:fs.readFileSync('src/game/tools/film-g1.txt','utf8').trim()}
    : originals.find(s => s.name === name);
  if (!camera) throw Error('Unknown shot '+name);
  for (const rain of levels) shots.push({...camera,name:name+'-'+String(Math.round(rain*100)).padStart(3,'0'),rain,night:Number(args.night??(name==='early'||name.startsWith('day')?2:name==='cut'&&rain===0?0:1))});
}
// Also check dry exposure at the ground and tight on the nozzles.
if (args.plate) for (const key of ['skimG1','jet','skim1']) {
  const camera=originals.find(q=>q.name===key);
  shots.push({...camera,name:key+'-dry',time:key==='skimG1'?6.4:camera.time,rain:0,night:0,control:true});
}
sharp.concurrency(1);
fs.mkdirSync(out,{recursive:true});
// To repeat a native chase picture exactly after a pilot or camera
// change, hold the other modules at the commit of the earlier still.
if(args.base) process.env.BLUEHOUR_MAIN=args.base;
const view = await openView(root,'S4','shoot');
const {server,url}=await serve(root,view.dir,{onSave:(name,bytes)=>write(path.join(out,name),bytes)});
const browser = await launch();
const timer=setTimeout(()=>void browser.close(),Math.max(1,Math.min(135000,Number(process.env.S4_STOP??Infinity)-Date.now())));
try {
  const {page,problems}=await openGame(browser,url,{
    width,height,query:new URLSearchParams({harness:'',seed:'1',backend,q:quality}),
  });
  const records=await page.evaluate(async({shots,after,afterView,frames,plate,seconds})=>{
    const h=window.__bluehour, e=h.engine, c=e.ctx;
    h.addShots(shots.filter(s=>!s.native));
    const records=[];
    const scene=e.slots.find(s=>s.key==='fx').ctx.world;
    const lamps = e.modules.light.lab.field.lamps;
    const source = (lamps?.all??[]).filter(l=>l.source.parent?.name.startsWith('fx.exhaust.'));
    const original=source.map(l=>({cone:l.cone,height:l.source.position.y}));
    const fx=e.slots.find(s=>s.key==='fx'),render=fx.module.render;
    let dim=false;
    if(plate) fx.module.render=(ctx,frame)=>{
      render(ctx,frame);
      for (let i=0;i<source.length;i++) {
        const l=source[i];
        l.source.position.y=dim?0.24:original[i].height;
        l.cone=dim?Math.cos(1):original[i].cone;
        if(dim) l.candela*=2.2/8;
      }
    };
    if (shots[0]?.course) {
      h.bot(true); h.botSkill(1);
      await h.load({seed:4});
      await h.skip(44);
    }
    for (const shot of shots) {
      // For the drainage panel, replay to the same place on each
      // pass and change when the rain ended. Real fixed steps advance
      // the water, street and pilot together. No weather time is faked.
      const replay = (after || afterView===shot.name.slice(0,-4)) && shot.rain===1;
      const move=async(seconds)=>{
        const time = replay ? Math.max(66,shot.time) : shot.time;
        const preroll = Math.min(frames,Math.round(time*60),seconds>0?Math.round(seconds*60):Infinity)/60;
        const forced={night:shot.night,rain:shot.rain,block:shot.time>60?null:shot.block??null,
          mode:shot.mode??null,altitude:shot.altitude??null};
        // Reproduce O2's Grand crossing with the same three cuts
        // and the same pressed inputs as art/light/flying.mjs.
        if (shot.inputs) {
          h.bot(false);
          await h.load({seed:1,forced,inputs:shot.inputs});
          let last=0;
          for(const t of [3,10.67,11.93]) {
            await h.skip(t-last-0.7);
            await h.step(42);
            if (t<11.93) await h.step(1);
            last=t;
          }
          return;
        }
        h.bot(true); h.botSkill(1);
        await h.load({seed:shot.time>60?4:1,forced});
        await h.skip(time-Math.max(preroll,seconds) + 1/120);
        if(seconds>0) {
          e.force({rain:0});
          if(seconds>preroll) {
            const elapsed=seconds-preroll;
            await h.skip(elapsed);
            // skip() advances fixed simulation only. Let the same
            // exposure filter see the elapsed render time as well.
            const light=e.slots.find(s=>s.key==='light');
            light.module.render(light.ctx,{...e.renderInfo,renderDt:elapsed});
          }
        }
        e.shot=shot.native?null:shot;
        await h.step(Math.max(0,Math.round(preroll*60)-1));
      };
      if (shot.course) {
        for (let step=0; step<800; step++) {
          const d=c.courier.distance;
          if (d>=shot.at-0.08 || c.run.phase!=='flying') break;
          const steady=d<730?730:d>972 && d<1470?1470:0;
          if (Math.min(shot.at,steady)-d>24) await h.skip(Math.min(6,(Math.min(shot.at,steady)-d)/18));
          else {
            const dt=(shot.at-d)/Math.max(6,c.courier.speed);
            e.frame(dt>0.27?0.1:1/60);
            await e.chunks.settled();
            await e.gpuIdle();
          }
        }
      } else await move(0);
      const capture=async (name)=>{
        const photo=await h.capture('image/jpeg',0.981);
        const resp=await fetch('/__save/'+name+'.jpg',{method:'POST',body:photo});
        if (!resp.ok) throw Error('Save '+name);
        if (plate && (shot.control || shot.native)) {
          dim=true;
          for (let i=0;i<4;i++) e.frame(0);
          const off=await h.capture('image/jpeg',0.981,0);
          const saved=await fetch('/__save/'+name+'-old-light.jpg',{method:'POST',body:off});
          if (!saved.ok) throw Error('Save lamp comparison '+name);
          dim=false;
        }
        if (plate && !shot.control) {
          // Match the wet material, exposure, framing and simulation
          // time, while isolating the physical contribution of each pass.
          for (const key of ['beads','gutter']) {
            const mesh=scene.getObjectByName('fx.'+key), mask=mesh.layers.mask;
            mesh.layers.mask=0;
            const off=await h.capture('image/jpeg',0.981,0);
            mesh.layers.mask=mask;
            const saved=await fetch('/__save/'+name+'-no-'+key+'.jpg',{method:'POST',body:off});
            if (!saved.ok) throw Error('Save plate '+name);
          }
        }
        const active=scene.children.filter(o=>o.visible && o.isMesh);
        records.push({name,time:e.renderInfo.time,night:c.light.night,rain:c.light.rain,
          thrust:c.courier.thrust,lamps:source.length,
          weather:c.run.rain,depth:c.air.ground.waterDepth, state:h.stateHash(), distance:c.courier.distance,
          wet:c.light.wetness,drips:c.air.drains?{...c.air.drains}:null,
          outlets:scene.getObjectByName('fx.gutter').geometry.instanceCount,
          blocks:c.pieces.filter(p=>p.block).map(p=>[p.block,p.entry.elements[14],p.length]),
          draws:active.length,instances:scene.getObjectByName('fx.beads').geometry.instanceCount,
          eye:e.camera.position.toArray(),lens:e.camera.projectionMatrix.toArray(),
          rotation:e.camera.quaternion.toArray(),mode:c.courier.mode,phase:c.run.phase,
          speed:c.courier.speed,suit:c.courier.wetness,position:c.interpolated.position.toArray()});
      };
      await capture(shot.name);
      if (shot.course && c.run.phase!=='flying') break;
      if (replay) {
        for (const delay of seconds) {
          await move(delay);
          await capture(shot.name+'-after'+delay);
        }
      }
    }
    if(plate) fx.module.render=render;
    return records;
  },{shots,after:!!args.after,afterView,frames:Number(args.frames??18),plate:!!args.plate,
    seconds:list(args.seconds??'1,4,10,20,25,30,35,40,60').map(Number)});
  const info=await page.evaluate(()=>window.__bluehour.info());
  for (const row of records) {
    const after = /-after(\d+)$/.exec(row.name);
    if (!after) continue;
    const base = records.find(r=>r.name===row.name.slice(0,after.index));
    const age = Number(after[1]);
    if (!base || base.eye.some((value,i)=>Math.abs(value-row.eye[i])>1e-4)) problems.push('Camera moved at '+row.name);
    if (!row.drips || Math.abs(age-row.drips.since)>1/120 ||
        Math.abs(row.drips.left-Math.max(0,1-age/39))>0.00025 ||
        Math.abs(row.rain-Math.exp(-age/1.5))>0.001 || row.weather!==0)
      problems.push('Drainage timing changed at '+row.name);
  }
  if (args.course) for (let i=0; i<shots.length;i++) {
    const shot=shots[i], row=records[i];
    if(!row || Math.abs(row.distance-shot.at)>0.8 || row.phase!=='flying') {
      problems.push('Pilot missed '+shot.name);
      break;
    }
    if(Math.abs(row.weather-row.drips.rain)>0.001) problems.push('Roof input out of sync at '+shot.name);
    if (i && shot.at>760 && shot.at<=936 && row.rain<records[i-1].rain) problems.push('Early peak at '+shot.name);
    if (i && shot.at>1500 && row.rain>records[i-1].rain+0.0001) problems.push('Late peak at '+shot.name);
  }
  const status=verdict(info,problems,backend);
  const tiles=[],w=416,h=234,cols=Math.min(4,Math.max(1,args.course?4:(args.after||afterView)?2:levels.length));
  for (let i=0;i<records.length;i++){
    const row=records[i],top=Math.floor(i/cols)*(h+19),left=i%cols*w;
    const tile=await sharp(path.join(out,row.name+'.jpg')).resize(w,h).jpeg({quality:92}).toBuffer();
    const title=Buffer.from('<svg width="416" height="19"><text x="6" y="13" font-size="12" font-family="Arial" fill="#eee">'+row.name+'  /  '+Math.round(row.rain*100)+'%  /  '+row.time.toFixed(2)+' s</text></svg>');
    tiles.push({input:tile,left,top:top+19},{input:title,left,top});
  }
  await sharp({create:{width:cols*w,height:Math.ceil(records.length/cols)*(h+19),channels:3,background:'#181818'}})
    .composite(tiles).jpeg({quality:96}).toFile(path.join(out,'sheet.jpg'));
  if (args.pairs) {
    // The photos stay in out/ only. Compare at native pixel size,
    // matched about the centre of the lens. Neither source is altered.
    const references = {
      nightRow:['out/O2/ref/night2/v12.jpg','Broadway Reflections, Eden Janine and Jim, CC BY 2.0'],
      linen1:['out/S4/ref/cloth.jpg','Clothes on a Clothes Line, Rennett Stowe, CC BY 2.0'],
      fallen:['out/S4/ref/litter.jpg','The Wet Leaves of Fall, Garry Knight, CC BY 2.0'],
      early:['out/S4/ref/dawn.jpg','Early Morning Manhattan Walk, Jazz Guy, CC BY 2.0'],
      chase88:['out/S4/ref/rain.jpg','Mathew Street in the Rain, SomeDriftwood, CC0'],
      basin:['out/S4/ref/night-flood.jpg','Night Flood, Couch-scratching-cats, CC BY 3.0'],
    };
    for (const row of records) {
      const entry=references[row.name.startsWith('day')?'early':row.name.slice(0,-4)];
      if (!entry || !fs.existsSync(entry[0])) continue;
      const {width:rw, height:rh}=await sharp(entry[0]).metadata();
      const w=Math.min(width,rw), h=Math.min(height,rh);
      const placed=async(file,sw,sh)=>sharp(file).extract({left:Math.floor((sw-w)/2),top:Math.floor((sh-h)/2),
        width:w,height:h}).png().toBuffer();
      const game=await placed(path.join(out,row.name+'.jpg'),width,height);
      const photo=await placed(entry[0],rw,rh);
      const tag=Buffer.from('<svg width="'+w+'" height="25"><text x="6" y="17" fill="#eee" font-family="Arial" font-size="13">'+entry[1]+'  /  centre crop  /  local reference only</text></svg>');
      const file=path.join('out/S4/ref',path.basename(out)+'-'+row.name+'-pair.jpg');
      await sharp({create:{width:w,height:h*2+28,channels:3,background:'#171717'}})
        .composite([{input:tag,left:0,top:0},{input:photo,left:0,top:25},{input:game,left:0,top:28+h}])
        .jpeg({quality:97}).toFile(file);
      row.pair=file;
    }
  }
  write(path.join(out,'report.json'),JSON.stringify({main:view.head,backend,quality,width,height,shots,records,problems,faults:info.faults},null,2));
  console.log(view.head,records.length,'stills',records.map(f=>[f.name,f.rain.toFixed(3),f.drips?.left]),problems,info.faults);
  if (status) process.exitCode=1;
} finally {clearTimeout(timer);await browser.close();await server.close();}
