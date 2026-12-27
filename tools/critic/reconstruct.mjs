// Reconstruct position and the published street pieces from a historical run.
// No renderer. These are simulation facts only, never historical task timings.
// node tools/critic/reconstruct.mjs --main b2f21a1 [--seed 1 --seconds 65]
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { main,named,read,save } from './site.mjs';
import { loadGame } from './streets.mjs';

const args = parseArgs(process.argv.slice(2));
const revision = main(args.main), here = named('measure',revision.slice(0,12));
const where = path.join(here,'reconstructed');
const { house,grey } = await loadGame(revision,where);
if (grey.length) throw new Error('Missing modules '+grey);
const stored = fs.readdirSync(here).filter((s) => /^play-.*\.json$/.test(s)).map((s) => read(path.join(here,s)))
  .filter((r) => r.valid && r.revision===revision && (!args.seed || r.seed===Number(args.seed)));
const cases = stored.length ? stored : [{seed:Number(args.seed ?? 1), seconds:Number(args.seconds ?? 65), hitches:[]}];

async function inspect({seed,seconds,hitches,distance}) {
  const {ctx,parts} = house;
  const built = [], stall = [], live = new Map(), seen = new WeakSet();
  house.start(seed);
  for (let frame=0; frame<=Math.ceil((seconds+.2)*120); frame++) {
    if (frame) house.step(house.bot(1));
    for (const [id,row] of live) if (!ctx.pieces.some((p) => p.id===id)) {
      row.until=house.time;
      parts.street.release(id);
      live.delete(id);
    }
    for (const p of ctx.pieces) if (!live.has(p.id)) {
      const block = p.block ?? p.crossing;
      const obj = await parts.street.prepare(p);
      const row = { id:p.id, block, start:p.startDistance, length:p.length, published:house.time,
        metres:ctx.courier.distance, reused:seen.has(obj), coarseOnMesh:0, coarseOnGeometry:0, meshJSON:0 };
      obj.traverse((o) => {
        if (o.userData?.coarse) { ++row.coarseOnMesh; row.meshJSON+=JSON.stringify(o.userData.coarse).length; }
        if (o.geometry?.userData?.coarse) ++row.coarseOnGeometry;
      });
      seen.add(obj);
      built.push(row); live.set(p.id,row);
    }
    for (const hit of hitches) if (Math.round(hit.time*120)===frame) {
      const at = ctx.pieces.find((p) => p.startDistance<=ctx.courier.distance && p.startDistance+p.length>ctx.courier.distance);
      stall.push({...hit, metres:ctx.courier.distance, standingOn:at?.block ?? at?.crossing, hereId:at?.id,
        lastNewPiece:built.at(-1)?.id, lastPublication:built.at(-1)?.published});
    }
    if (distance && (!inspect.check || Math.abs(distance-ctx.courier.distance)<inspect.check.error)) {
      inspect.check={time:house.time, metres:ctx.courier.distance,error:Math.abs(distance-ctx.courier.distance)};
    }
    if (ctx.run.phase==='over') break;
  }
  const check=inspect.check; inspect.check=undefined;
  for (const id of live.keys()) parts.street.release(id);
  return { revision,seed,seconds,nearestEnd:check,stall,built };
}

for (const r of cases) {
  const result=await inspect(r);
  save(path.join(where,'seed-'+r.seed+'.json'),result);
  console.log('Seed',r.seed, 'nearest final position',result.nearestEnd);
  console.table(result.stall.map((x)=>({t:x.time,metres:x.metres,ms:x.ms,here:x.hereId,last:x.lastNewPiece,published:x.lastPublication})));
  console.table(result.built.map(({id,block,published,metres,reused,coarseOnMesh,coarseOnGeometry,meshJSON})=>({id,block,published,metres,reused,coarseOnMesh,coarseOnGeometry,meshJSON})));
}
