// CPU diagnostic for the coarse-mesh copy. Only the call before the first
// await can hold up the host's synchronous frame. Do not infer display time.
// node --expose-gc tools/critic/clones.mjs --before d5f52a8^ --after d5f52a8 --quiet
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { neighbours } from '../lib/queue.mjs';
import { main,named,save } from './site.mjs';
import { loadGame } from './streets.mjs';

const args = parseArgs(process.argv.slice(2),['quiet']);
if (!args.quiet || !global.gc || !args.before || !args.after) throw new Error('Check no game is open, use --quiet and --expose-gc with both revisions.');
const revs = [main(args.before),main(args.after)];
const target = named('diagnostics','clone-'+revs.map((r)=>r.slice(0,7)).join('-'));
const builds=[];
for (const r of revs) {
  const {house,grey}=await loadGame(r,path.join(target,r.slice(0,12)));
  if (grey.length) throw new Error('Missing modules '+grey);
  house.start(1);
  while (house.time<22 && !house.ctx.pieces.some(p=>p.id===7)) house.step(house.bot(1));
  const piece=house.ctx.pieces.find(p=>p.id===7);
  if (piece?.block!=='broomeSpring') throw new Error('Check origin and piece number');
  builds.push({revision:r,street:house.parts.street,piece,metres:house.ctx.courier.distance});
}
const rows=[], neighboursSeen = new Set();
const check=()=>neighbours().forEach((id)=>neighboursSeen.add(id));
const start=new Date().toISOString();
for (let i=-1; i<6; ++i) {
  for (const which of (i%2===0 ? [0,1] : [1,0])) {
    const {revision,street,piece,metres}=builds[which];
    // Unique live id guarantees a cold copy from the master. Warm both
    // implementations first and keep every result until the last sample.
    const spec={...piece,id:piece.id+100*(i+1)};
    global.gc();
    check();
    const began=performance.now();
    const promise=street.prepare(spec);
    const syncMs=performance.now()-began;
    const object=await promise;
    const result={revision,round:i,metres,syncMs,onMesh:0,onGeometry:0,jsonChars:0};
    object.traverse((o)=>{
      if(o.userData.coarse) { result.onMesh++; result.jsonChars+=JSON.stringify(o.userData.coarse).length; }
      if(o.geometry?.userData.coarse) result.onGeometry++;
    });
    rows.push(result);
    check();
  }
}
const result={revs,start,finish:new Date().toISOString(),neighbours:[...neighboursSeen],valid:!neighboursSeen.size,rows};
save(path.join(target,'diagnostic-'+Date.now()+'.json'),result);
console.log('Neighbours',result.neighbours);
for(const r of revs) {
  const a=rows.filter((x)=>x.revision===r && x.round>=0);
  console.log(r.slice(0,7),a[0].metres.toFixed(3)+' m',a[0].onMesh+' on mesh, '+a[0].onGeometry+' on geometry, '+a[0].jsonChars+' characters',a.map((x)=>x.syncMs.toFixed(3)));
}
if(!result.valid) process.exitCode=2;
