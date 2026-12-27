// Node, no browser. Keep sub-frame timing and work near a stall independently
// of its attribution. JS wall time can include time a thread was descheduled.
import fs from 'node:fs';
import path from 'node:path';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { named, read, save } from './site.mjs';

async function* events(file) {
  const stream=fs.createReadStream(file).pipe(createGunzip());
  const lines=createInterface({input:stream,crlfDelay:Infinity});
  let started=false;
  for await(const line of lines) {
    const name='"traceEvents":';
    let s=line.trim();
    if(!started){
      if(!s.includes(name)) continue;
      started=true;
      s=s.slice(s.indexOf('[',s.indexOf(name))+1).trim();
    }
    if(s.startsWith(']')) break;
    const tail=s.indexOf('],"metadata"');
    if(tail!==-1) s=s.slice(0,tail);
    if(!s.length) continue;
    if(s.endsWith(',')) s=s.slice(0,-1);
    const item=JSON.parse(s);
    if(typeof item.ts==='number') yield item;
    if(tail!==-1) break;
  }
}

const round=(n)=>Math.round(n*1000)/1000;
const key=e=>e.pid+'/'+e.tid;
const show=(m)=>[...m].sort((a,b)=>b[1]-a[1]);
async function traceDetails(file,run,gaps) {
  const thread=new Map(), counts=new Map(), categories=new Map(), marks=new Map(), sync=[];
  let opened,closed,total=0;
  for await(const e of events(file)) {
    total++;
    if(e.name==='thread_name') thread.set(key(e),e.args.name);
    if(e.name==='S5-open') opened=e.ts;
    if(e.name==='S5-close') closed=e.ts;
    if(e.name?.startsWith('S5-gap-')) marks.set(+e.name.slice(7),e.ts);
    counts.set(e.name,(counts.get(e.name)??0)+1);
    categories.set(e.cat,(categories.get(e.cat)??0)+1);
  }
  for(const [i,t] of run.marks??[]) if(marks.has(i)) sync.push(marks.get(i)-t*1000);
  sync.sort((a,b)=>a-b);
  const origin=sync[sync.length>>1];
  const result={total,opened,closed,origin,marks:marks.size,offsetRangeUs:[sync.at(0),sync.at(-1)],thread:Object.fromEntries(thread),categories:show(categories),top:show(counts).slice(0,130)};
  console.log(total,'trace events',marks.size,'gap marks, start and end',opened,closed,'offset range',result.offsetRangeUs);
  if(!origin) return result;
  const windows=gaps.map(g=>({begin:g.prevDisplay-30,end:g.nowWall+18,frame:g.frame,entries:[]}));
  const gc=[],webgpu=[];
  result.gc=gc;
  result.webgpu=webgpu;
  const push=(e)=>{
    const start=(e.ts-origin)/1000, duration=(e.dur??0)/1000;
    const renderer=thread.get(key(e))==='CrRendererMain';
    if(!renderer && e.name==='WebGPU' && duration>=1 && thread.get(key(e))==='CrGpuMain')
      webgpu.push({start:round(start),duration:round(duration),threadMs:e.tdur!=null?round(e.tdur/1000):null});
    if(renderer && duration>0 && /GC|CollectGarbage|Scavenge/.test(e.name))
      gc.push({start:round(start),duration:round(duration),name:e.name});
    for(const w of windows) {
      if(start>w.end || start+duration<w.begin) continue;
      w.entries.push({start:round(start),duration:round(duration),thread:thread.get(key(e))??key(e),
        name:e.name,cat:e.cat,ph:e.ph,threadMs:e.tdur==null?undefined:e.tdur/1000,
        args:duration>=.4 || /Frame|Draw|Present|Swap|VSync|DComp|Buffer|Fence/.test(e.name)?e.args:undefined});
    }
  };
  const stacks=new Map();
  for await(const e of events(file)) {
    if(e.ph==='B') {
      if(!stacks.has(key(e))) stacks.set(key(e),[]);
      stacks.get(key(e)).push(e);
    } else if(e.ph==='E') {
      const b=stacks.get(key(e))?.pop();
      if(b) push({...b,dur:e.ts-b.ts,tdur:e.tts!=null && b.tts!=null?e.tts-b.tts:undefined});
    } else if(e.ph!=='M') push(e);
  }
  for(const w of windows) {
    w.entries.sort((a,b)=>a.start-b.start);
    save(file.slice(0,-8)+'-frame-'+w.frame+'.json',w);
    console.log('frame',w.frame,'events',w.entries.length);
    for(const e of w.entries.filter(e=>e.duration>=8 && e.duration<300).sort((a,b)=>b.duration-a.duration).slice(0,12))
      console.log(e.thread,e.name,e.start,e.duration,e.threadMs??'');
  }
  return result;
}

for(const id of process.argv.slice(2)) {
  const dir=named('display',id);
  for(const base of fs.readdirSync(dir).filter(n=>/^\d+-[a-z]+\.json$/.test(n))) {
    const file=path.join(dir,base), run=read(file);
    const gaps=[], any=[];
    const firstByType=new Set();
    for(const e of run.events) {
      const k=e.type+'/'+(e.detail??'');
      e.first=!firstByType.has(k);
      firstByType.add(k);
    }
    for(let i=1;i<run.samples.length;i++) {
      const [d0,b0,e0,t,m,cpu,busy]=run.samples[i-1], [d1,b1,e1]=run.samples[i];
      const stamp=round(d1-d0), wall=round(b1-b0);
      if(stamp<=16.7 && wall<=16.7) continue;
      const events=run.events.filter(e=>e.ms>=d0-50 && e.ms<=b1);
      const g={frame:i,elapsed:round(d1-run.samples[0][0]),stamp,wall,prevDisplay:d0,nowDisplay:d1,prevWall:b0,prevEnd:e0,nowWall:b1,nowEnd:e1,
        priorDraw:round(e0-b0),outside:round(b1-e0),lag0:round(b0-d0),lag1:round(b1-d1),priorClock:t,metres:m,cpu,busy,events,
        prep:run.probe?.pieces.filter(p=>p.start<=b1 && (p.end==null || p.end>=d0-50))};
      any.push(g);
      if(stamp>33 && g.elapsed>5000) gaps.push(g);
    }
    const stalls=any.filter(g=>g.wall>33 && g.elapsed>5000);
    console.log(id,base,run.valid,'over 33',gaps.length,'wall stalls',stalls.length);
    for(const g of gaps) console.log(g.frame,g.elapsed,g.metres,'display',g.stamp,'wall',g.wall,'prior draw',g.priorDraw,'outside draw',g.outside,'lag',g.lag0,g.lag1,g.events.map(e=>e.type).join(','));
    const trace=run.trace && await traceDetails(file+'.gz',run,any.filter(g=>g.stamp>16.7));
    save(file.slice(0,-5)+'-detail.json',{base,trace,gaps,wallStalls:stalls,any});
  }
}
