// node tools/critic/round.mjs --name 0215 [--main <sha>] [--skim skimG1] [--short] [--follow-only] [--on-turn]
// Captures on one build, in one browser, with an unmodified gameplay view.
// The follow-up pairing runs outside the graphics turn.
import fs from 'node:fs';
import { Vector3,Quaternion } from 'three';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { git } from '../lib/view.mjs';
import { main,named,makeSite,root,command,read,queued,session } from './site.mjs';
import { proofs } from './proofs.mjs';

const args=parseArgs(process.argv.slice(2),['short','on-turn','follow-only']);
if (!args.name) throw new Error('Choose a new --name.');
if (args.main && args['on-turn']) throw new Error('Choose either --main for a pinned build or --on-turn for the head at queue admission.');
const revision=main(args.main), folder=args.name, dir=named('',folder);
const seed=Number(args.seed ?? 1);
const readAt=(name) => JSON.parse(git(root,['show',revision+':'+name]));
const take=(list,key) => {
  const s=list.find((shot)=>shot.name===key);
  if (!s) throw new Error('Unknown camera '+key);
  return s;
};
const game=readAt('tools/shots.json');
const shots=readAt(args['skim-file'] ?? 'art/fx/shots.json');
const cars=readAt('src/world/machines/placements.json').filter((p)=>p.block==='canalGrand' && p.at>=60 && p.at<=140);
const shapes=readAt('src/world/machines/solids.json');
// Solve distance to the nearest point of the same rotated boxes the street
// module uses for collision. The visual shell may be a few cm farther away.
function byCar(body,preferred) {
  const p=cars.filter((o)=>o.body===body).sort((a,b)=>Math.abs(a.at-preferred)-Math.abs(b.at-preferred))[0];
  if (!p) throw new Error('No '+body+' in this section of the block.');
  const sign=Math.sign(p.x);
  const turn=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-p.yaw);
  const clearance=(offset)=>{
    const eye=new Vector3(-sign*offset,1.12-p.y,0).applyQuaternion(turn);
    return Math.min(...shapes[p.name].map((s)=>{
      if(s.kind!=='box') throw new Error('Unexpected car blocker '+s.kind);
      const point=eye.clone().sub(new Vector3(...s.a));
      if(s.turn) point.applyQuaternion(new Quaternion(...s.turn).invert());
      const extent=new Vector3(...s.b);
      return point.distanceTo(point.clone().clamp(extent.clone().negate(),extent));
    }));
  };
  let lo=0,hi=5;
  for(let i=0;i<28;i++) {
    const mid=(lo+hi)*.5;
    if(clearance(mid)<2) lo=mid;
    else hi=mid;
  }
  if(Math.abs(clearance(hi)-2)>1e-5) throw new Error('Bad distance to '+body);
  const from=p.x-sign*hi;
  return { name:'car-'+body, space:'block', block:p.block, at:p.at, position:[from,1.12,0],
    target:[p.x,0.89,-0.27],focalLengthMm:21,time:1.5,empty:true,rain:0 };
}
const replay=git(root,['show',revision+':src/game/tools/film-g1.txt']).trim();
const t=Number(args.time ?? 6.45);
const extra=[
  ...read(path.join(import.meta.dirname,'walk.json')),
  ...['chase',...(args.short?[]:['running','close'])].map((n)=>take(game,n)),
  { name:'skim',space:'follow',seed,time:t,replay,stop:take(shots,args.skim ?? 'skimG1') },
  byCar('saloon',113),byCar('compact',115),byCar('panelVan',126),
  ...['estate','covered'].filter((body)=>cars.some((p)=>p.body===body)).map((body)=>byCar(body,126)),
  { name:'play',space:'follow',time:t,seed,replay },
  { name:'throw',space:'follow',time:9.65,seed,replay }
];
if (!Number.isSafeInteger(seed) || seed<1) throw new Error('Use a positive integer seed');
if(args._[0]==='plan') {
  console.log(JSON.stringify({revision,extra},null,2));
} else if(args._[0]==='turn') {
  console.log('Round',folder,revision);
  const start=Date.now();
  const build=await makeSite(revision);
  const deadline=163000-(Date.now()-start);
  if(deadline<60000) throw new Error('Insufficient ticket left after build.');
  await session(build,async({browser,url,missing})=>{
    await proofs(revision,folder,{extra,seed,landscapeOnly:!!args.short || !!args['follow-only'],followOnly:!!args['follow-only']})(browser,url);
    if(missing.length) throw new Error('Check missing files '+missing.join(', '));
  },{deadline});
} else {
  if (fs.existsSync(path.join(dir,'summary.json'))) throw new Error('Keep earlier evidence. Choose another name.');
  if(!args['on-turn']) await makeSite(revision);
  queued('turn','--name',folder,...(args['on-turn']?[]:['--main',revision]),'--seed',String(seed),'--skim',args.skim ?? 'skimG1',
    '--time',String(t),...(args['skim-file']?['--skim-file',args['skim-file']]:[]),...(args.short?['--short']:[]),...(args['follow-only']?['--follow-only']:[]));
  if(args['follow-only']) process.exit(0);
  const beside=[path.join(import.meta.dirname,'beside.mjs'),'--in',dir];
  command(process.execPath,beside);
  if(!args.short) command(process.execPath,[...beside,'--portraits',path.join(dir,'tall'),'--out',path.join(dir,'check')]);
}
