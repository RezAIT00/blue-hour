// Native PNGs from a planned scene, with all input, lighting and camera history.
// node tools/critic/cover.mjs --name release --shot wake --frames 380,386 [--tall] [--ultra]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { openGame, verdict } from '../lib/browser.mjs';
import { named, read, makeSite, queued, save, session } from './site.mjs';
import { installInsert } from './insert.mjs';

const opts=process.argv.slice(2),args=parseArgs(opts,['tall','ultra']);
const quality=args.ultra?'ultra':'high';
const dir=named('film',args.name),film=read(path.join(dir,'film.json'));
const scene=film.scenes.find(s=>s.id===args.shot);
const frames=String(args.frames).split(',').map(Number).sort((a,b)=>a-b);
if(!scene||!frames.length||frames.length>12||new Set(frames).size!==frames.length||
  frames.some(n=>!Number.isInteger(n)||n<scene.trim||n>=scene.trim+scene.count))
  throw Error('Supply up to twelve unique frame indices, counting from the start of the run');
const shape=args.tall?'portrait':'landscape', [width,height]=args.tall?[1080,1920]:[1920,1080];
const file=n=>path.join(dir,'covers',scene.id+'-'+shape+'-'+n+(args.ultra?'-ultra':''));
if(frames.some(n=>fs.existsSync(file(n)+'.png')))throw Error('A cover with that name already exists');
const build=await makeSite(film.revision);
if(args._[0]!=='turn'){
  queued('turn',...opts);
  process.exit(0);
}
const pending=new Map();
const rows=await session(build,async({browser,url,missing})=>{
  const query=new URLSearchParams({q:quality,harness:'',seed:String(scene.seed)});
  const {page,info,problems}=await openGame(browser,url,{query,width,height});
  if(info.quality!==quality||info.software||verdict(info,problems,'webgpu'))throw Error('Expected '+quality);
  await page.evaluate(async s=>{
    const h=window.__bluehour;
    h.bot(!s.replay);h.botSkill(1);
    await h.load({seed:s.seed,forced:s.forced,inputs:s.replay??undefined});
  },scene);
  if(scene.insert)await page.evaluate(installInsert,scene.insert);
  const samples=await page.evaluate(async frames=>{
    const h=window.__bluehour,e=h.engine,rows=[];
    for(let i=0;i<=frames.at(-1);i++){
      window.__criticFrame=i;
      if(!frames.includes(i)){await h.step(1);continue;}
      const body=await h.capture('image/png',1,1/60);
      const res=await fetch('/__save/'+String(i).padStart(6,'0')+'.png',{method:'POST',body});
      if(!res.ok)throw Error('Missing picture '+i);
      const c=e.ctx.courier,r=e.ctx.run,p=e.ctx.pieces.find(p=>p.startDistance<=c.distance&&p.startDistance+p.length>c.distance);
      rows.push({i,metres:c.distance,altitude:c.altitude,night:r.night,rain:r.rain,phase:r.phase,burning:c.burning,
        block:p?.block??p?.crossing,fov:e.camera.fov,hash:h.stateHash(),inputs:h.inputLog()});
    }
    return rows;
  },frames);
  if(missing.length||verdict(await page.evaluate(()=>window.__bluehour.info()),problems,'webgpu'))throw Error('Page error');
  return samples;
},{port:0,deadline:150000,onSave:(name,bytes)=>{
  const frame=Number(name.slice(0,6));
  if(!frames.includes(frame)||pending.has(frame)||bytes.readUInt32BE(0)!==0x89504e47||
    bytes.readUInt32BE(16)!==width||bytes.readUInt32BE(20)!==height)throw Error('Expected a native PNG');
  pending.set(frame,bytes);
}});
for(const row of rows){
  if(row.phase!=='flying'||!pending.has(row.i))throw Error('No clean flight at '+row.i);
  save(file(row.i)+'.json',{revision:film.revision,width,height,quality,seed:scene.seed,...row});
  fs.writeFileSync(file(row.i)+'.png',pending.get(row.i),{flag:'wx'});
  console.log(file(row.i)+'.png',row.block,row.burning?'burn':'coast');
}
