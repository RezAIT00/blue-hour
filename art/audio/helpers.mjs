// Contact, release and the sound of one shield breaking over a warning.
// Each presents its mechanical response without a second scored melody.
import assert from 'node:assert/strict';
import {newFrame} from '../../src/audio/frame.ts';
import {render,sr,write} from './render.mjs';

const frames=Array.from({length:600},(_,i)=>({...newFrame(), time:(i+.5)/60,seed:42,distance:i*.2,
  speed:12,altitude:2.4,spool:.57,thrust:.27,flying:true,night:1,wet:1,rain:.38}));
const events=[];
const at=(time,type,data)=>events.push({time,type,data});
const loop=(time,helper,duration)=>{
  at(time,'helperTaken',{helper,position:{x:0}});
  if(helper==='coil') for(let i=0;i<6;i++) at(time+.45+.085*i,'tokenTaken',{token:i,streak:i+1,position:{x:0}});
  if(helper==='secondSkin'&&time>7) at(time+duration,'hit',{kind:'hoist',hazard:8,normal:{x:-1},speed:12,surface:'steel',forgiven:true});
  at(time+duration,'helperEnded',{helper});
};
loop(.2,'longExposure',1.28);
loop(2.45,'secondSkin',1.18);
loop(4.6,'coil',1.58);
loop(7.2,'secondSkin',1.09);
at(9.25,'jobDone',{job:'two-windows'});
const stems={},x=render({version:1,frames,fps:60,events},'mix',stems);
for(const e of events) {
  const start=Math.round(e.time*sr);
  const peak=Math.max(...stems.pickups[0].subarray(start,start+4800).map(Math.abs));
  if(e.type!=='hit') assert(peak>.018 && peak<.73);
}
write('out/S1/G2/helpers.wav',stems.pickups);
write('out/S1/G2/helpers-mix.wav',x);
