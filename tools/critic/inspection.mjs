// G4. Subject distance is measured to geometry inside the lens by S2's
// closeViews in art/objects/focus.mjs. Keep all twelve, including misses.
// Six ordinary flights, four reproducibly random times in each. No HUD.
// node tools/critic/inspection.mjs --name g4 --main SHA
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseArgs } from '../lib/args.mjs';
import { git } from '../lib/view.mjs';
import { openGame,verdict } from '../lib/browser.mjs';
import { command,main,named,makeSite,queued,read,root,save,session } from './site.mjs';
import { proofs } from './proofs.mjs';

const args=parseArgs(process.argv.slice(2)), action=args._[0]??'check';
const dir=named('',args.name), at=(...p)=>path.join(dir,...p), index=at('inspection.json');
const old=fs.existsSync(index)?read(index):null, revision=main(args.main??old?.revision);
const ref=read(path.join(import.meta.dirname,'limits.json'));
const objects=JSON.parse(git(root,['show',revision+':art/objects/shots.json'])).filter(s=>s.name.startsWith('close'));
if(objects.length!==ref.hero||new Set(objects.map(s=>s.name)).size!==ref.hero)throw Error('Check the twelve object lenses');
let state=27122026;
function roll(n){state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state/4294967296*n);}
const flights=Array.from({length:6},(_,i)=>{
  const seed=1+roll(1000), night=i%3, rain=night===1?1:0;
  return {seed,forced:{night,rain,block:i<3?'canalGrand':'broomeSpring'},
    stops:Array.from({length:4},(_,k)=>({name:'stop-'+String(4*i+k+1).padStart(2,'0'),frame:60+k*330+roll(330)}))};
});
const plan={revision,objects,flights};
if(flights.flatMap(f=>f.stops).length!==ref.stops)throw Error('Expected 24 stops');
if(old&&JSON.stringify(plan)!==JSON.stringify(old)) throw Error('Use a fresh name');
if(!old){
  if(fs.existsSync(at('summary.json')))throw Error('Choose a fresh inspection directory');
  save(index,plan);
}
const opts=['--name',args.name,'--main',revision], ready=i=>fs.existsSync(at('run-'+i+'.json'));
const done=()=>flights.every((_,i)=>ready(i));
const started=Date.now();

async function flightPage(browser,url,missing){
  const {page,info,problems}=await openGame(browser,url,{query:'q=high&harness&seed=1',width:1920,height:1080});
  if(verdict(info,problems,'webgpu')||info.quality!=='high'||info.software)throw Error('Check hardware');
  for(const [index,flight] of flights.entries()){
    if(ready(index))continue;
    if(Date.now()-started>112000)break;
    const rows=await page.evaluate(async ({seed,forced,stops})=>{
      const h=window.__bluehour,e=h.engine;
      h.bot(true);h.botSkill(1);
      await h.load({seed,forced});
      const rows=[];
      for(let i=1;i<=stops.at(-1).frame;i++){
        const stop=stops.find(t=>t.frame===i);
        if(!stop){
          e.frame(1/60);
          await e.chunks.settled();
          if(i%4===0)await e.gpuIdle();
          continue;
        }
        const body=await h.capture('image/jpeg',.99,1/60);
        const res=await fetch('/__save/'+String(Number(stop.name.slice(-2))).padStart(6,'0')+'.jpg',{method:'POST',body});
        if(!res.ok)throw Error(await res.text());
        const {courier:c,run:r,pieces}=e.ctx;
        const p=pieces.find(t=>t.startDistance<=c.distance&&c.distance<t.startDistance+t.length);
        rows.push({...stop,phase:r.phase,mode:c.mode,night:r.night,rain:r.rain,metres:c.distance,altitude:c.altitude,
          block:p?.block??p?.crossing,position:e.camera.position.toArray(),fov:e.camera.fov,time:e.clock.info.time,hash:h.stateHash()});
      }
      return rows;
    },flight);
    const after=await page.evaluate(()=>window.__bluehour.info());
    if(verdict(after,problems,'webgpu')||missing.length||rows.length!==4||
      rows.some(t=>t.phase!=='flying'||t.night!==flight.forced.night||t.rain!==flight.forced.rain||!fs.existsSync(at(t.name+'.jpg'))))
      throw Error('Check flight '+index+' '+JSON.stringify({rows,problems,missing}));
    save(at('run-'+index+'.json'),{revision,flight,rows,adapter:after.adapter,elapsed:Date.now()-started});
    console.log(index,flight.seed,rows.map(t=>t.frame),Date.now()-started);
  }
}
function onSave(file,bytes){
  const i=parseInt(file,10);
  if(i<1||i>24||!/^\d{6}\.jpg$/.test(file)||bytes[0]!==255||bytes[1]!==216)throw Error('Unexpected stop');
  fs.writeFileSync(at('stop-'+String(i).padStart(2,'0')+'.jpg'),bytes);
}

async function review(){
  const summary=read(at('summary.json'));
  if(summary.main!==revision||summary.problems.length||summary.faults.length)throw Error('Wrong build or faults');
  const names=objects.map(o=>o.name+'.png');
  for(let i=0;i<6;i++){
    const run=read(at('run-'+i+'.json'));
    if(run.revision!==revision)throw Error('Different stop revision');
    for(const row of run.rows)names.push(row.name+'.jpg');
  }
  const lines=['# Inspection on '+revision,'','Twelve object views followed by 24 random game stops. Native views run left to right, then down. See [plan](inspection.json) for seeds, lenses and frames. Each full-size source is linked below.',''];
  for(let n=0;n<names.length;n+=4){
    const batch=names.slice(n,n+4),sheet='page-'+String(1+n/4).padStart(2,'0')+'.jpg';
    const layers=[];
    for(const [i,name] of batch.entries()){
      const input=at(name), size=await sharp(input).metadata();
      if(size.width!==1920||size.height!==1080)throw Error('Wrong size '+name);
      layers.push({input,left:i%2*1920,top:Math.floor(i/2)*1080});
    }
    await sharp({create:{width:3840,height:2160,channels:3,background:'#101215'}}).composite(layers)
      .jpeg({quality:94,chromaSubsampling:'4:4:4'}).toFile(at(sheet));
    lines.push('- [Sheet '+(n/4+1)+']('+sheet+') • '+batch.map(f=>'['+f.split('.')[0]+']('+f+')').join(' · '));
  }
  fs.writeFileSync(at('INDEX.md'),lines.join('\n')+'\n');
}
if(action==='static'){
  const site=await makeSite(revision);
  await session(site,async({browser,url,missing})=>{
    await proofs(revision,args.name,{landscapeOnly:true,extra:objects})(browser,url);
    if(missing.length)throw Error('Missing resources');
  },{port:0,deadline:156000});
}else if(action==='fly'){
  await session(await makeSite(revision),({browser,url,missing})=>flightPage(browser,url,missing),{port:0,deadline:155000,onSave});
}else if(action==='check'){
  await makeSite(revision);
  if(!fs.existsSync(at('summary.json')))queued('static',...opts);
  if(!fs.existsSync(at('beside','sheet.png')))command(process.execPath,['tools/critic/beside.mjs','--in',dir,'--compact']);
  for(let turn=0;turn<3&&!done();turn++)queued('fly',...opts);
  if(!done()) throw Error('Not all flights completed');
  await review();
  console.log(at('INDEX.md'));
}else if(action==='plan')console.log(revision,flights.map(f=>[f.seed,...f.stops.map(t=>t.frame)]));
else if(action==='review')await review();
else throw Error('Use check, plan or review');
