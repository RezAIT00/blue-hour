// Run the editor alone. A frame cut must not disturb a musical line,
// duplicate a pickup or shift an event even one 48 kHz sample.
import assert from 'node:assert/strict';
import { assemble, master, checkShot } from './release.mjs';
import { fixture } from './firing.mjs';
import { render, sr } from './render.mjs';

const a = fixture(0,false), b = fixture(2,false);
const log = { a, b, tail:{ ...b, trim:60 } };
const scene={id:'example',seed:53,trim:60,count:b.frames.length-60};
const row={revision:'game',done:scene.count,events:b.events,track:b.frames.slice(60).map((s,i)=>
  [i,s.time+1/120,s.distance,s.speed,s.altitude])};
assert.equal(checkShot(log.tail,row,scene,'game').pictures,scene.count);
assert.throws(()=>checkShot(log.tail,row,scene,'older'),/revision/);
assert.throws(()=>checkShot(log.tail,{...row,events:[]},scene,'game'),/event log/);
assert.throws(()=>checkShot({...log.tail,draft:true},row,scene,'game'),/recording/);
row.track[12][4]+=.02;
assert.throws(()=>checkShot(log.tail,row,scene,'game'),/picture 12/);
const cut = clips => assemble({ fps:60, clips }, k=>log[k]);
const left={take:'a',seed:53,in:0,out:180};
const right={take:'a',seed:53,in:180,out:360};
const other={take:'tail',seed:53,in:120,out:300};
assert.throws(()=>cut([{...left,seed:1}]),/Seed/);
assert.throws(()=>cut([{...left,out:601}]),/Frame range/);
assert.throws(()=>cut([{...left,in:-1}]),/Frame range/);
assert.throws(()=>cut([{...left,in:180}]),/Frame range/);
assert.throws(()=>assemble({fps:60,frames:170,clips:[left]},()=>a),/Picture count/);
const same=cut([left,right]);
assert.equal(same.report.shots.length,1);
assert.deepEqual(same.channels,cut([{...left,out:360}]).channels);
const raw=render({...a,frames:a.frames.slice(0,360)});
for (let c=0;c<2;c++) {
  assert.notDeepEqual(same.channels[c].subarray(0,24000),raw[c].subarray(0,24000));
  assert.deepEqual(same.channels[c].subarray(4*sr),raw[c].subarray(4*sr));
}
const two=cut([left,other]);
assert.equal(two.report.shots[1].sample,144000);
assert.equal(two.report.samples,288000);
assert.equal(two.report.cues.length,same.report.cues.length);
for(const [i,event] of two.report.cues.entries()){
  assert.equal(event.sample,same.report.cues[i].sample);
  assert.equal(event.sample,Math.round(sr*event.time));
}
const join=two.report.shots[1].sample;
for(const ch of two.channels) {
  assert(Math.abs(ch[join]-ch[join-1])<.02);
  assert(Math.abs(ch[join])+Math.abs(ch[join-1])>1e-6);
}
const music={};
render(a,'mix',music);
for(let c=0;c<2;c++) {
  // Right at the join the carried score alone crosses both locations.
  for (const i of [join-1,join]) {
    const u=(3.32-i/sr)/1.96;
    assert(Math.abs(two.channels[c][i]-music.music[c][i]*(1+.68*u*u*(3-2*u)))<1e-6);
  }
}
const test=master(two);
assert(test.report.after.dBTP<=-1.5 && test.report.after.LUFS<=-17.9);
console.log('One uninterrupted score and',test.report.cues.length,'edges in exact positions',test.report.after);
