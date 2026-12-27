// node tools/critic/compare-takes.mjs g1-final g1-final-2
// Camera and microphone changes affect the print even on an identical flight.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { named,read,save } from './site.mjs';

const [before,after]=process.argv.slice(2);
const digest=(value)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function take(name){
  const dir=named('film',name), at=(file)=>path.join(dir,file);
  const film=read(at('film.json')), {columns,track,events}=read(at('track.json')), log=read(at('take.json'));
  if(columns.slice(0,7).join()!=='frame,time,metres,speed,altitude,mode,phase' ||
    film.done!==film.count || track.length!==film.count || log.frames.length!==film.count) throw new Error('Incomplete take '+name);
  if (!Array.isArray(events) || !Array.isArray(log.events) || log.fps!==film.rate || log.trim!==film.trim) throw new Error('Bad trigger log '+name);
  const cuts=track.filter((v)=>v[15]==='skimG1').map(v=>v[0]);
  const first=film.insert?.first,back=film.insert?.back;
  if(cuts.length && (cuts.length!==back-first || cuts.some((n,i)=>n!==i+first))) throw new Error('Cut mismatch '+name);
  const flight=track.map(v=>v.slice(0,7));
  const render=log.frames.map(({time,distance,speed,altitude,thrust,spool,running,flying,stopping})=>
    [time,distance,speed,altitude,thrust,spool,running,flying,stopping]);
  return { name,revision:film.revision,count:film.count,first,back,steps:film.steps,state:film.hash,late:film.late,
    inputs:digest(fs.readFileSync(at('inputs.txt'),'utf8').trim()),flight:digest(flight),render:digest(render),
    events:digest(events),view:digest(track),sound:digest(log),audioEvents:digest(log.events),
    triggerCount:log.events.length,triggerTiming:digest([log.fps,log.trim,log.frames.map(v=>v.time),log.events]) };
}
const a=take(before), b=take(after);
const same=Object.fromEntries(['count','steps','state','inputs','flight','render','events','view','sound','audioEvents','triggerTiming'].map(k=>[k,a[k]===b[k]]));
const result={ a,b,same };
save(path.join(named('film',after),'check','comparison.json'),result);
console.log('Flight',a.flight,b.flight,'\nEndpoints',a.state,b.state,'\n',same);
if(!same.flight || !same.inputs || !same.render) process.exitCode=1;
