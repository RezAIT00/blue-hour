// Use the installed build tool to read O3's TypeScript numbers offline.
// Regenerate after a change in the street survey. No browser or rendering.
import {rolldown} from 'rolldown';
const bridge=await rolldown({input:'survey-bridge',plugins:[{
  name:'survey',
  resolveId(id){if(id==='survey-bridge')return process.cwd()+'/doors.ts';},
  load(id){if(id.endsWith('/doors.ts'))return `
    export {BLOCKS,FOOT,bayEdges,openings,CROSSINGS,profile} from './src/world/street/survey';
    export {usesOf,useAt} from './src/world/street/windows';
    export {platformsOf,TREAD} from './src/world/street/house';
    export {crossingAt} from './src/world/street/ground';`;}
}]});
const {output}=await bridge.generate({format:'es'});
await bridge.close();
const {BLOCKS,FOOT,bayEdges,openings,usesOf,useAt,platformsOf,TREAD,profile,CROSSINGS,crossingAt}=
  await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'));
export {CROSSINGS,profile,BLOCKS,FOOT,crossingAt};
export const entries=[];
export const approach=[];
for(const [block,layout] of Object.entries(BLOCKS))for(const lot of layout.lots){
  const sign=lot.side==='right'?1:-1;
  const edges=bayEdges(lot),uses=usesOf(lot,0),doors=platformsOf(lot);
  for(const p of doors){
    const run=p.steps*TREAD;
    approach.push({block,sign,id:lot.id,from:lot.at+p.from-(p.end<0?run:0),
      end:lot.at+p.to+(p.end>0?run:0),x:7.62-p.out});
  }
  for(const op of openings(lot))if(op.storey===0){
    const {what}=useAt(uses,op.bay),[l,r]=edges[op.bay];
    const bay=(l+r)/2,wide=lot.material==='iron'||lot.material==='metal';
    const raised=doors.some(p=>p.from<bay&&p.to>bay);
    const entry={block,sign,id:lot.id,bay:op.bay,at:op.at,left:lot.at+l,right:lot.at+r,what,
      raised,stoop:lot.stoop,front:7.62+(wide?.14:0),glass:7.62+(wide?.42:.30),
      y:op.y-op.height/2,floor:FOOT+lot.stoop+.02};
    entries.push(entry);
    if(process.argv.includes('--doors')&&what==='door')console.log(lot.id,sign,op.at.toFixed(3),
       (r-l).toFixed(3),raised?'raised':'flat',lot.stoop,entry.front);
  }
}
if(process.argv[1]?.endsWith('stations.mjs')&&process.argv.includes('--walk'))for(const p of approach)
  console.log(p.id,p.sign,p.from.toFixed(2),p.end.toFixed(2),p.x.toFixed(2));
