// Count the notes actually admitted at audio rate in one complete shift.
// Voice, pitch and sixteenth count. Gain, pan, delay and tuning do not.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { Score } from '../../src/audio/score.mjs';
import { Street } from '../../src/audio/street.mjs';
import { Rain } from '../../src/audio/rain.mjs';
import { render,write,wav,sr } from './render.mjs';

const name=process.argv[2]??'long';
assert(/^[a-z0-9-]+$/i.test(name));
const base='out/S1/G2/'+name, data=JSON.parse(readFileSync(base+'.json'));
const bars=[], times=[];
// Observe the processor at picture boundaries. The test records live
// actions, so a near person with both feet still never adds a heel.
const detail={feet:[0,0,0],look:0,umbrellaFrames:0,peopleFrames:0,maxPeople:0,
  passing:0,occluded:0,doors:0,addresses:[0,0,0],wetRoofs:0,wetCloth:0,iron:0,drain:0};
const first={};
const frame=Street.prototype.frame, rain=Rain.prototype.frame, open=Street.prototype.open;
let frameNo=0, passing=false;
const mark=k=>first[k]??=Number((frameNo/data.fps).toFixed(3));
Street.prototype.frame=function(s) {
  const before=this.hatch;
  frame.call(this,s);
  if(this.hatch!==before) {detail.addresses[this.kind]++;mark('address'+this.kind);}
  if(this.car.active && !passing) {
    const key=this.car.across?'passing':'occluded';
    detail[key]++; mark(key);
  }
  passing=this.car.active;
  if(s.people?.length) detail.peopleFrames++;
  detail.maxPeople=Math.max(detail.maxPeople,this.pavement.active);
  for (const w of this.pavement.walkers) {
    if (!w.seen || w.id===null) continue;
    if (w.gasp===.0001) {detail.look++;mark('look');}
    if (w.force && w.stepAge===0) {
      const p=s.people.find(x=>x.id===w.id);
      detail.feet[p.shoe]++;mark('shoe'+p.shoe);
    }
    if (w.rain>.2) {detail.umbrellaFrames++;mark('umbrella');}
  }
  frameNo++;
};
Street.prototype.open=function(side) { detail.doors++;mark('door');open.call(this,side); };
Rain.prototype.frame=function(s) {
  rain.call(this,s);
  if (this.roof.level>.3 && s.rain>.2) { detail.wetRoofs++;mark('roof'); }
  if (this.cloth.level>.3 && s.rain>.2) { detail.wetCloth++;mark('cloth'); }
  if (this.iron.level>.3) { detail.iron++;mark('iron'); }
  if (s.drainSince>0 && s.drainLeft>.01 && s.rain<.1) { detail.drain++;mark('drain'); }
};
let max=0, refused=0, slot=0, notes=0;
const {sixteenth,strike}=Score.prototype;
Score.prototype.sixteenth=function(state){
  slot=this.index%12;
  if(!slot) { bars.push(''); times.push(this.sampleTime/sr); }
  sixteenth.call(this,state);
};
Score.prototype.strike=function(kind,pitch,gain,...args) {
  const before=this.live;
  strike.call(this,kind,pitch,gain,...args);
  if(before===this.live) { if(gain>=.0004) refused++; return; }
  bars[bars.length-1]+=slot+'/'+kind+'/'+pitch+' ';
  max=Math.max(max,this.live);
  notes++;
};
const meterOnly=process.argv.includes('--meter');
const path=base+'.wav';
const before=performance.now();
const input=meterOnly ? wav(render(data)) : undefined;
if (!input) write(path,render(data));
const ms=performance.now()-before, seen=new Map(), repeats=[];
for (let i=0; i<bars.length; i++) {
  if (seen.has(bars[i])) repeats.push([seen.get(bars[i]),i]);
  seen.set(bars[i],i);
}
const p=spawnSync('ffmpeg',['-nostdin','-hide_banner','-threads','1','-filter_threads','1','-i',input?'pipe:0':path,
  '-af','loudnorm=I=-18:TP=-1:LRA=11:print_format=json','-f','null','-'],{input,encoding:'utf8',windowsHide:true});
assert.equal(p.status,0);
const {input_i,input_tp,input_lra}=JSON.parse(p.stderr.slice(p.stderr.lastIndexOf('{'),p.stderr.lastIndexOf('}')+1));
const alerts=spawnSync(process.execPath,['art/audio/warnings.mjs'],{
  input:readFileSync(base+'.json'),encoding:'utf8',windowsHide:true});
assert.equal(alerts.status,0);
const warnings=JSON.parse(alerts.stdout);
writeFileSync(base+'.warnings.json',JSON.stringify(warnings,null,2));
const kinds=[...new Set(warnings.map(x=>x.kind))];
const report={source:data.head, warnings:warnings.length, kinds, minLead:Math.min(...warnings.map(x=>x.advance)),
  maxLead:Math.max(...warnings.map(x=>x.advance)), seconds:data.frames.length/data.fps, simulation:data.frames.at(-1).time, ms,LUFS:+input_i,dBTP:+input_tp,range:+input_lra,
  bars:bars.length,unique:seen.size,notes,max,refused,repeats,detail,first};
console.log(report);
writeFileSync(base+'.levels.json',JSON.stringify(report,null,2));
writeFileSync(base+'.bars.json',JSON.stringify(bars.map((b,i)=>[times[i],b])));
assert.equal(report.seconds,600);
assert(report.minLead>1 && kinds.length===10);
assert.equal(refused,0);
assert.equal(report.bars, report.unique);
assert(detail.maxPeople<=4);
assert(detail.passing>10 && detail.occluded>5);
if (data.frames.some(s=>s.people?.length)) assert(detail.look && detail.feet.some(Boolean));
assert(report.LUFS>=-18 && report.LUFS<=-17 && report.dBTP<=-1.5 && max<=48);
