// Visible Chromium captures on one pinned release. Keep diagnostics and
// excluded turns in view. Never extrapolate a 180 s result or CPU timings.
// node tools/critic/calibrated.mjs --main SHA
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { main,named,read } from './site.mjs';

const args=parseArgs(process.argv.slice(2));
const revision=main(args.main),dir=named('measure',revision.slice(0,12));
const limits=read(path.join(import.meta.dirname,'limits.json'));
const file=name=>path.join(dir,name);
const records=fs.readdirSync(dir).filter(s=>/^(play|cpu1p75|cpu3)-(high|medium|low)-\d+-\d+\.json$/.test(s))
  .map(name=>({...read(file(name)),name})).sort((a,b)=>a.started.localeCompare(b.started));
if(!records.length||records.some(r=>r.revision!==revision))throw Error('Check the timing folder');
const ms=(n,p=2)=>Number.isFinite(n)?n.toFixed(p):'—';
const ratio=b=>b?ms(b.factor)+'×':'unknown';
const head=['# Visible play on '+revision.slice(0,12),'',
  'Chromium at 1920×1080 on one RTX 4070 Ti. Each run starts on a fresh page. CPU is the time the engine spent on the main thread. GPU span includes pauses between passes. GPU sum excludes them. All three times are p95 in milliseconds. Only the span is used for the card limit.','',
  'The Chrome setting is requested on this page only. Before and after are the median of five timeProcessor calls on the same thread divided by 1.9 ms. The ratios show the measured cost of that workload. They do not rescale any frame timing. Uncalibrated runs remain labelled unknown.','',
  '| Local | Tier | Seed | Seconds | Chrome | Before | After | CPU | GPU span | GPU sum | >16.7 ms | >33 ms after 5 s | Max after 5 s | Counted |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|'];
const rows=[], valid=[];
for(const r of records){
  const ok=r.valid&&r.seconds>=60&&r.calibration?.referenceMs===1.9&&r.calibration.before.samples.length===5&&r.calibration.after.samples.length===5;
  if(ok)valid.push(r);
  const time=new Date(r.started).toLocaleTimeString('en-GB',{timeZone:'America/Chicago'});
  const seed='['+r.seed+']('+r.name.slice(0,-5)+'.md)';
  let elapsed=0,max=0,place=0;
  for(const dt of r.samples.intervals){
    elapsed+=dt;
    if(elapsed>5000&&dt>max){max=dt;place=elapsed;}
  }
  head.push('| '+[time,r.quality,seed,r.seconds,r.cpuRate,ratio(r.calibration?.before),ratio(r.calibration?.after),
    ms(r.cpu.p95),ms(r.gpu.p95,3),r.passes?.valid?ms(r.passes.p95,3):'—',r.over16+'/'+r.display.frames+' ('+ms(100*r.over16_7,3)+'%)',
    r.over33,ms(max,1)+' @ '+ms(place/1000,2)+' s',ok?'yes':'no'].join(' | ')+' |');
  rows.push('| '+[time,r.quality,seed,r.cpuRate,ms(r.distance,1),r.draws,r.triangles,ms(r.peakBytes/1048576),
    ms(r.bootBytes/1048576),ms(r.uploads.maxMB,4),r.latePipelineCount].join(' | ')+' |');
}
const high=valid.filter(r=>r.quality==='high'&&r.cpuRate===1);
const check=(description,list,field,bound,decimal=2,scale=1,full=false,strict=false)=>{
  const values=list.map(field).map(v=>v==null?NaN:v*scale);
  const failed=values.some(v=>strict?v>=bound:v>bound+1e-8);
  const complete=values.length>0&&values.every(Number.isFinite)&&(!full||list.some(r=>r.seconds>=limits.playSeconds));
  const status=failed?'does not hold':complete?'holds':'not run';
  head.push('| '+[description,(strict?'< ':'≤ ')+bound,values.length?values.map(v=>ms(v,decimal)).join(', '):'—',status].join(' | ')+' |');
};
head.push('','## Fixed limits','','All timing samples above remain separate. Unrun counts as failed. Any excessive gap in a shorter run already fails the longer requirement.','',
  '| Measure | Limit | Observed | Result |','|---|---:|---:|---|');
for(const q of ['high','medium','low'])check(q+' GPU span in ms',valid.filter(r=>r.cpuRate===1&&r.quality===q),r=>r.gpu.p95,limits[q].gpuP95,3);
const H=limits.high;
check('High CPU in ms',high,r=>r.cpu.p95,H.cpuP95);
check('High over 16.7 ms in %',high,r=>r.over16_7,100*H.over16_7,3,100);
check('High over 33 ms after 5 s in 180 s',high,r=>r.over33,H.over33,0,1,true);
check('High draws',high,r=>r.draws,H.draws,0);
check('High triangles',high,r=>r.triangles,H.triangles,0);
check('High tracked allocation in MiB',high,r=>r.countedBytes===r.endBytes?r.peakBytes:null,H.textureMB,2,1/1048576);
check('High peak write in MiB',high,r=>r.uploads.maxMB,limits.uploadMB,4);
check('High late shaders',high,r=>r.latePipelineCount,limits.lateShaders,0);
for(const rate of [1.75,3])check('Low CPU in ms, Chrome '+rate,valid.filter(r=>r.quality==='low'&&r.cpuRate===rate),r=>r.cpu.p95,16.7,2,1,false,true);
const full=high.filter(r=>r.seconds>=limits.playSeconds).length;
head.push('','High durations in seconds • '+(high.map(r=>r.seconds).join(', ')||'none')+'. '+full+' of '+limits.runs+' continuous 180 s runs. '+(full<limits.runs?'Continuous three-run verification remains incomplete.':''),'',
  '## Reader and card counts','','| Local | Tier | Seed | Chrome | Metres | Draws | Triangles | Tracked MiB | First MiB | Peak write MiB | Late |',
  '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',...rows,'');
fs.writeFileSync(file('CALIBRATED.md'),head.join('\n'));
console.log(head.filter(row=>row.includes('× /')||row.startsWith('| 0')||row.includes('does not hold')).join('\n'));
console.log(valid.length,'calibrated of',records.length,file('CALIBRATED.md'));
