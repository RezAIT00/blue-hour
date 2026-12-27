// A/B fixture, same 0.30 m skim and 9.6 m/s in every print.
// The launch is active for 0.4 s. Dry road, stone edges, water edges.
import assert from 'node:assert/strict';
import { newFrame } from '../../src/audio/frame.ts';
import { Sheet } from '../../src/audio/sheet.mjs';
import { render, write, sr } from './render.mjs';

const root = 'out/S1/G1b/', fps = 60, n = sr/fps, seconds = 4;
const out = [0,1].map(()=>new Float32Array(seconds*sr*3));
const report = [];
for (const side of [-1, 0, 1]) {
  const h = new Sheet(sr);
  h.reset(129);
  const frames = [], isolated = [0,1].map(()=>new Float32Array(seconds*sr));
  for (let i = 0; i < fps*seconds; i++) {
    const time = (i+.5)/fps;
    const wet = time > 1 && time < 1.4 && side >= 0;
    const s = { ...newFrame(), flying: true, time, distance: time*9.6, speed: 9.6, altitude: .30,
      water: +wet, waterLeft: wet ? side : 0, waterRight: wet ? side : 0, wet: 1, seed: 129,
      thrust: .87, wash: .83, spool: .88 };
    frames.push(s);
    h.frame(s);
    for (let k = 0; k < n; k++) {
      h.sample(0,0);
      isolated[0][i*n+k] = h.left;
      isolated[1][i*n+k] = h.right;
    }
  }
  const tracks = {};
  const a = render({ version: 1, fps, frames, events: [] }, 'mix', tracks);
  const rms = (x,from,to,diff=0) => {
    let e = 0;
    for (let i = Math.round(from*sr); i < Math.round(to*sr); i++) e += (x[i] - (diff?x[i-1]:0))**2;
    return 10*Math.log10(e/((to-from)*sr) + 1e-20);
  };
  const end = isolated[0].findLastIndex(x=>Math.abs(x)>.00025)/sr - 1.4;
  const jet = tracks.turbine[0], room = tracks.space[0];
  report.push({ side, end, blade: rms(jet,1.13,1.38,1), direct: rms(jet,1.13,1.38),
    space: rms(room,1.13,1.38), fall: rms(isolated[0],1.5,2.8) });
  for (let c = 0; c < 2; c++) for (let i=0;i<a[c].length;i++)
    out[c][(side+1)*a[c].length+i] = a[c][i] * Math.min(1, i/512, (a[c].length-i-1)/512);
  if (side>=0) {
    write(root+'sheet.'+(side ? 'water':'stone')+'.wav',isolated);
    assert(end>=1 && end<1.7);
  }
}
write(root+'skim.wav',out);
console.log(report);
assert(report[1].direct > report[0].direct && report[1].blade < report[0].blade);
assert(report[1].space < report[0].space);
