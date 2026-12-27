// Preview the three machines at the same throttle, then change machines
// in mid-burn, back out, trip the shutter and retry under a saved mute.
import assert from 'node:assert/strict';
import { Mixer } from '../../src/audio/mixer.ts';
import { newFrame } from '../../src/audio/frame.ts';
import { sr, write } from './render.mjs';
const m=new Mixer(sr,newFrame());
const settings={all:1,effects:1,music:1,paused:true,hidden:false};
m.controls(settings,true);
const L=new Float32Array(10*sr), R=new Float32Array(L.length);
const switches=[
  [0,'move'],[.26,'press',0],[1.96,'press',1],[3.66,'press',2],
  [5.20,'refused',1],[5.66,'buy',1],[5.95,'press',2],[6.08,'press',0],
  [6.37,'back'],[7.11,'shutter'],[7.85,'mute'],[8.07,'buy',1],[8.36,'shutter'],
];
let i=0;
for(let j=0;j<L.length;j+=128){
  while(i<switches.length && j>=sr*switches[i][0]){
    const [,sound,turbine]=switches[i++];
    if(sound==='mute') m.controls({...settings,all:0});
    else m.event({type:'menu',data:{sound,turbine}});
  }
  m.process(L,R,j,Math.min(128,L.length-j));
}
const rms=(start,end,d=0)=>{
  let s=0;
  for(let i=Math.round(start*sr);i<Math.round(end*sr);i++)
    s+=(L[i]-(d ? L[i-1] : 0))**2;
  return Math.sqrt(s/(end-start)/sr);
};
const stats=[.26,1.96,3.66].map(t=>{
  const full=rms(t+.22,t+.39);
  return {full,early:rms(t+.123,t+.175)/full,
    tail:rms(t+.489,t+.65)/full,brightness:rms(t+.22,t+.39,1)/full};
});
console.log(stats);
assert(stats.every(v=>v.full>.01 && v.full<.14));
assert(stats[1].early<stats[0].early && stats[0].early<stats[2].early);
assert(stats[1].tail>stats[0].tail && stats[0].tail>stats[2].tail);
assert(stats[2].brightness>stats[0].brightness && stats[0].brightness>stats[1].brightness);
assert.equal(rms(5.48,5.63),0);
assert.equal(rms(6.8,7.09),0);
assert(rms(7.11,7.21)>.004);
assert.equal(rms(8,10),0);
write('out/S1/G2/panel.wav',[L,R]);
