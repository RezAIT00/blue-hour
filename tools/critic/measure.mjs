// node tools/critic/measure.mjs [web|streets|endurance|transfers|speed|report] [--main <commit>]
// Drivers take their own turns. Only measurements of the selected commit count.
// web --match g0 --trace 40 --seed 2 combines release checks, proof shots
// and a fixed-step upload diagnostic in one browser. Timing is always separate.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { turnBudget } from './metrics.mjs';
import { main, makeSite, named, queued, read, save } from './site.mjs';

const args = parseArgs(process.argv.slice(2), ['quiet','retry','air','check-air','phones','passes','g4']);
const what = args._[0] ?? 'report', revision = main(args.main);
const here = named('measure',revision.slice(0,12));
const at = (name) => path.join(here,name);
const limits = read(path.join(import.meta.dirname,'limits.json'));
const options = ['--main', revision];
const matrix = args.phones ? {...limits,windows:[...limits.windows,[844,390]],webFile:'web-phones.json'} : limits;
console.log(what, revision.slice(0,12));
if (what === 'web') {
  await makeSite(revision);
  const extra = args.trace ? ['--trace',args.trace,'--seed',String(args.seed ?? 2)] : [];
  queued('web-turn', ...options, ...(args.phones ? ['--phones'] : []), ...(args.passes ? ['--passes'] : []), ...(args.match ? ['--match',args.match] : []), ...extra);
} else if (what === 'web-turn') {
  const { web } = await import('./web.mjs');
  const { proofs } = await import('./proofs.mjs');
  const build = await makeSite(revision);
  await web(build, matrix, (result) => save(at(matrix.webFile??'web.json'),result), async (browser,url,missing) => {
    if (args.match) await proofs(revision,args.match)(browser,url);
    if (args.trace) {
      const { transfers } = await import('./transfers.mjs');
      const seed = Number(args.seed ?? 2), seconds = Number(args.trace);
      const trace = await transfers(build,seed,seconds,{browser,url,missing});
      save(at('transfers-'+seed+'-'+seconds+'.json'),trace);
      console.log(trace.frames.length,'recorded frames over budget at 60 Hz. Peak',trace.peak);
    }
  },{passes:args.passes});
} else if (what === 'streets') {
  const { streets } = await import('./streets.mjs');
  await streets({ revision, here, limits, retry:args.retry, startSeed:Number(args.from ?? 1), count: Number(args.count ?? limits.streets) });
} else if (what === 'endurance') {
  const { endurance } = await import('./streets.mjs');
  await endurance({ revision, here, limits, seed:Number(args.seed ?? 1) });
} else if (what === 'transfers' || what === 'transfer-turn') {
  const seed = Number(args.seed ?? 2), seconds = Number(args.seconds ?? 60);
  const build = await makeSite(revision);
  if (what === 'transfers') queued('transfer-turn',...options,'--seed',String(seed),'--seconds',String(seconds),...(args['check-air']?['--check-air']:[]));
  else {
    const { transfers } = await import('./transfers.mjs');
    const result = await transfers(build,seed,seconds,undefined,!!args['check-air']);
    save(at('transfers-'+seed+'-'+seconds+'.json'),result);
    console.log(result.frames.length,'frames over budget at 60 Hz. Peak',result.peak);
  }
} else if (what === 'speed' || what === 'speed-turn') {
  if (!args.quiet) throw new Error('Check the user has no game open, reserve a quiet slot, then add --quiet.');
  const quality=args.q ?? 'high', seeds=String(args.seeds ?? args.seed ?? 1).split(',').map(Number);
  const seconds=Number(args.seconds ?? 60), cpuRate=Number(args.cpu ?? 1);
  const lists=args.lists;
  if (lists!=null && !['on','off'].includes(lists)) throw new Error('Use --lists on or off on a build with command lists.');
  if (![1,1.75,3].includes(cpuRate)) throw new Error('CPU rate must be 1, 1.75 or 3.');
  if (args.air && cpuRate!==1) throw new Error('FX comparison requires the native CPU.');
  if (!limits[quality]?.gpuP95 || seeds.length>2 || seeds.some((n) => !Number.isSafeInteger(n) || n<=0)) throw new Error('Use a known tier and one or two positive seeds.');
  const budget=turnBudget({g4:args.g4,quality,seeds,seconds,cpuRate,lists,air:args.air});
  if (args.g4) options.push('--g4');
  const build=await makeSite(revision);
  if (args.air && quality!=='high') throw new Error('FX sample requires High.');
  if (what==='speed') queued('speed-turn',...options,'--q',quality,'--seeds',seeds.join(','),'--seconds',String(seconds),'--quiet','--cpu',String(cpuRate),...(lists?['--lists',lists]:[]),...(args.air?['--air']:[]),...(args.passes?['--passes']:[]));
  else {
    const { speed }=await import('./speed.mjs');
    const { describeGaps }=await import('./gaps.mjs');
    await speed(build,{quality,seeds,seconds,limits,cpuRate,lists,passes:args.passes,budget},(result)=>{
      const file = at((lists?'lists-'+lists+'-':cpuRate===1?'play-':'cpu'+String(cpuRate).replace('.','p')+'-')+quality+'-'+result.seed+'-'+Date.now());
      save(file+'.json',result);
      fs.writeFileSync(file+'.md',describeGaps(result));
      console.log(JSON.stringify({ ...result,info:undefined,samples:undefined,passes:result.passes && {p95:result.passes.p95,error:result.passes.error,valid:result.passes.valid},probe:undefined,gaps:undefined },null,1));
      console.log('Details',file+'.md');
    },args.air ? (row)=>{
      save(at('air-'+Date.now()+'.json'),row);
      console.log('Air and water',row.valid,row.on,row.off,row.delta);
    }:undefined);
  }
} else if (what === 'report') {
  const { table } = await import('./table.mjs');
  const result = await table({ build: await makeSite(revision), here, limits:matrix });
  save(at('table.json'),result);
  fs.writeFileSync(at('TABLE.md'),result.markdown);
  console.log(result.markdown,at('TABLE.md'));
  if (result.rows.some((r) => r.status !== 'holds')) process.exitCode = 1;
} else throw new Error('Use web, streets, endurance, transfers, speed or report.');
