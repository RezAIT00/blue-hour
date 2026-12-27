// Run fast changes of the game clock under an uninterrupted performance.
// In the game each visual ramp takes a different time as the courier speeds up.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { Score } from '../../src/audio/score.mjs';
import { write, sr } from './render.mjs';

const score = new Score(sr), path='out/S1/G2/hours';
const s={flying:true,altitude:3.5,running:false,night:0};
const seconds=76, out=[new Float32Array(sr*seconds),new Float32Array(sr*seconds)];
const steps=[], levels=[];
let last=0, peak=0;
score.reset(135);
for (let i=0;i<out[0].length;i++) {
  const t=i/sr;
  s.night=Math.max(0,Math.min(1,(t-12)/13))+Math.max(0,Math.min(1,(t-43)/17));
  score.sample(s);
  out[0][i]=1.23*score.l;
  out[1][i]=1.23*score.r;
  peak=Math.max(peak,score.live);
  if (last!==score.index) {
    steps.push({ t, light:s.night, hour:score.hour, active:score.live });
    last=score.index;
  }
}
for (const n of [0,1]) {
  const ramp=steps.filter(v=>v.hour>n && v.hour<n+1);
  const start=steps.find(v=>v.light>n), end=steps.find(v=>v.hour>=n+1);
  const duration=end.t-start.t;
  assert(duration>=20 && duration<20.16);
  assert(ramp.length>140);
  for (let i=1;i<ramp.length;i++) assert(ramp[i].hour-ramp[i-1].hour<.012);
  console.log('from',n,'elapsed',duration,'sixteenths',ramp.length);
}
for (const start of [1,33,64]) {
  let rms=0, high=0;
  for (const x of out) for (let j=start*sr;j<(start+10)*sr;j++) {
    rms+=x[j]**2;
    high+=(x[j]-x[j-1])**2;
  }
  levels.push({start,rms:10*Math.log10(rms/(20*sr)),slope:10*Math.log10(high/rms)});
}
console.log({peak,levels});
assert(levels[2].rms<Math.min(levels[0].rms,levels[1].rms)-2);
for(const x of out) for(let i=1;i<=4800;i++) x[x.length-i]*=(i-1)/4800;
write(path+'.wav',out);
writeFileSync(path+'.json',JSON.stringify({steps,levels,peak}));
