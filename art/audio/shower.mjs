// The same microphone, shaft muted. Roof, awning and landing together,
// then sixty seconds of falling water after the rain stops.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { Rain } from '../../src/audio/rain.mjs';
import { roofs } from '../../src/audio/sites.mjs';
import { newFrame } from '../../src/audio/frame.ts';
import { sr, write } from './render.mjs';
const duration=80, fps=60, size=sr/fps, base='out/S1/G2/shower';
const out=[new Float32Array(sr*duration),new Float32Array(sr*duration)];
const rain = new Rain(sr), s={...newFrame(), block:0,
  at:roofs[0].find(x=>!x[4] && x[1]===1)[0], awning:-1, landing:1, cornice:-1,
  speed:10, altitude:1.3, wet:1, flying:true };
rain.reset(103);
let high=0, refused=0;
const totals=[0,0,0,0,0,0];
const strike=rain.strike.bind(rain);
rain.strike=(hz,q,v,...args)=>{
  const was=rain.live;
  strike(hz,q,v,...args);
  if (v && rain.live===was) refused++;
  high=Math.max(high,rain.live);
};
const report = [];
for (let i=0; i<duration*fps; i++) {
  s.time = i/fps;
  s.rain = [0,.2,.6,1][Math.floor(s.time/5)] ?? 0;
  rain.frame(s);
  for (let at=i*size; at<(i+1)*size; at+=128) {
    const n=Math.min(128,(i+1)*size-at);
    const last=[rain.helmetAt,rain.stoneAt,rain.roofAt,rain.clothAt,rain.leakAt,rain.runoffAt];
    rain.tune(s,n/sr);
    [rain.helmetAt,rain.stoneAt,rain.roofAt,rain.clothAt,rain.leakAt,rain.runoffAt]
      .forEach((t,j)=>totals[j]+=+(t>last[j]));
    for (let j=at;j<at+n;j++) {
      rain.sample();
      out[0][j]=rain.left;
      out[1][j]=rain.right;
    }
  }
  if ((i+1)%(5*fps)===0) {
    const t=(i+1)/fps;
    let e=0;
    for (const x of out) for(let j=(t-5)*sr;j<t*sr;j++) e+=x[j]**2;
    report.push({t:t-5,rain:s.rain,db:+(10*Math.log10(e/(10*sr)+1e-15)).toFixed(2),taps:[...totals]});
    totals.fill(0);
  }
}
console.log({high,refused});
for (const line of report) console.log(line.t,line.db,line.taps.join(' '));
assert(!refused && high<40);
for (let i=1;i<=3;i++) assert(report[i].db>report[i-1].db);
assert(report[3].db>report.at(-1).db+6);
assert(report[3].taps.every(n=>n>0));
assert(report.slice(4).every(r=>r.taps.slice(0,3).every(n=>n===0)));
assert(report.slice(10).every(r=>r.taps[3]===0));
assert(report.slice(12).every(r=>r.taps[5]===0));
for(const x of out) for(let i=1;i<=1024;i++) x[x.length-i]*=(i-1)/1024;
write(base+'.wav',out);
writeFileSync(base+'.json',JSON.stringify({high,refused,report}));
