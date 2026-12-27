// Review the people where the actual pilot met them. Alternate the full
// scene and the pavement alone at the same level. Do not play to speakers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Pavement } from '../../src/audio/pavement.mjs';
import { render,sr,write } from './render.mjs';

const name=process.argv[2]??'ensemble';
assert(/^[a-z0-9-]+$/i.test(name));
const path='out/S1/G2/'+name;
const take=JSON.parse(readFileSync(path+'.json','utf8'));
const index=test=>take.frames.findIndex((s,i)=>i>2*take.fps && s.people.some(p=>test(p,s)));
const entries=[
  index((p,s)=>p.gait>=0 && Math.abs(p.ahead)<1.4 && s.altitude<2),
  index((p,s)=>Math.abs(p.glance)>.13 && Math.abs(p.ahead)<1.8 && s.altitude<3.8),
  index((p,s)=>p.umbrella && Math.abs(p.ahead)<1 && s.rain>.78),
];
assert(entries.every(i=>i>=0));
const centres=entries.map(i=>Math.round(sr*i/take.fps));
const n=Math.max(...entries)+3*take.fps;
take.frames=take.frames.slice(0,n);
take.events=take.events.filter(e=>e.time<=take.frames.at(-1).time);
const dry=[0,1].map(()=>new Float32Array(n*sr/take.fps));
const tick=Pavement.prototype.sample;
let frame=0;
Pavement.prototype.sample=function() {
  tick.call(this);
  dry[0][frame]=1.2*this.left;
  dry[1][frame++]=1.2*this.right;
};
const full=render(take), out=[0,1].map(()=>new Float32Array(8*sr*centres.length));
for(let i=0;i<centres.length;i++) {
  const t=centres[i];
  let a=0, b=0;
  for(let j=0;j<sr*4;j++) for(let c=0;c<2;c++) {
    const k=t-2*sr+j, w=Math.min(1,j/900,(4*sr-1-j)/900);
    out[c][8*sr*i+j]=full[c][k]*w;
    out[c][8*sr*i+j+4*sr]=dry[c][k]*w;
    if(Math.abs(k-t)<sr*.44) {a+=full[c][k]**2;b+=dry[c][k]**2;}
  }
  console.log('at',t/sr,'s, direct people vs complete mix',10*Math.log10(b/a),'dB');
  assert(b>0);
}
write(path+'-passes.wav',out);
