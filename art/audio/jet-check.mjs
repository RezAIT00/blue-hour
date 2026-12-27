// CPU only. Five hundred milliseconds at full power before each warning.
// Find the most exposed third octave in each 50 ms of the opening 250 ms.
// This measures masking risk, not human recognition.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Band } from '../../src/audio/bank.mjs';
import { newFrame } from '../../src/audio/frame.ts';
import { fixture, level } from './firing.mjs';
import { render, sr, write } from './render.mjs';
import { measure } from './release.mjs';

const dir='out/S1/G3/';
mkdirSync(dir,{recursive:true});
const db = n=>+n.toFixed(2);
const kinds=['hoist','gondola','scaffoldPole','tailLift','drone','trafficLight','hangingSign','awning','steam','pigeons'];
const report={kits:[],warnings:[]};
const audition=[new Float32Array(sr*kinds.length),new Float32Array(sr*kinds.length)];
function first(bus) {
  return bus[0].findIndex((v,i)=>Math.max(Math.abs(v),Math.abs(bus[1][i]))>.001);
}
for (let kit=0;kit<3;kit++) {
  const s={}, take=fixture(kit);
  const mix=render(take,'mix',s);
  const at=first(s.turbine);
  const delay=(at/sr-take.events[0].time)*1000;
  const tail=level(s.turbine,1.71,2.16);
  assert(at>=0 && Math.abs(delay)<1000/60 && tail===-Infinity);
  const test={kit,onsetMs:db(delay),first10:db(level(s.turbine,.45,.46)),
    held:db(level(s.turbine,.72,1.39)),silentAfterPuff:tail===-Infinity,...measure(mix)};
  assert(test.dBTP<=-1.5);
  report.kits.push(test);
}
for(const [id,kind] of kinds.entries()) {
  const frames=Array.from({length:60},(_,i)=>{
    const time=(i+.5)/60;
    const ahead=14*(1.685+.5-i/60);
    return {...newFrame(), time, seed:77, flying:true, speed:14, altitude:4,
      valve:1, thrust:1, spool:1, nozzleHeat:1, wet:1, rain:.85,
      sources:[{id,kind,ahead,height:5,size:1,x:1.2,y:.5}]};
  });
  const stems={};
  const mix=render({version:1,fps:60,frames,events:[]},'mix',stems);
  for(let c=0;c<2;c++) audition[c].set(mix[c],sr*id);
  const fx=stems.hazards;
  const start=first(fx), step=sr/20;
  assert(start>=sr*.5 && start<sr*.6);
  let best=-Infinity, hz=0, offset=0;
  for(const centre of [250,315,400,500,630,800,1000,1250,1600,2000,2500,3150,4000,5000,6300,8000]) {
    const a=new Band(),b=new Band();
    a.set(sr,centre,4.32); b.set(sr,centre,4.32);
    let target=0,others=0;
    for(let i=start-step;i<start+step*5;i++) {
      const cue=fx[0][i]+fx[1][i];
      target+=a.tick(cue)**2;
      others+=b.tick(mix[0][i]+mix[1][i]-cue)**2;
      if((i+1-start)%step===0) {
        const margin=10*Math.log10(target/others);
        if(margin>best) {best=margin;hz=centre;offset=Math.round((i+1-start-step)*1000/sr);}
        target=others=0;
      }
    }
  }
  report.warnings.push({kind,lead:db(2.185-start/sr),bestDB:db(best),hz,offset});
}
if(process.argv.includes('--print')) write(dir+'full-load.wav',audition);
if(process.argv[2]?.endsWith('.json')) {
  const take=JSON.parse(readFileSync(process.argv[2]));
  const pulse=JSON.parse(readFileSync(process.argv[3]));
  const frames=pulse.records.game;
  const on=frames.find(f=>f.lit), off=frames.find(f=>f.time>on.time&&!f.button);
  assert.equal(take.frames[0].seed,pulse.seed);
  const jet=render(take,'turbine');
  const start=first(jet)/sr;
  const quiet=level(jet,off.time+.24,frames.at(-1).time);
  const drift=(start-on.time)*1000;
  report.pulse={lit:on.time,valveOff:off.time,firstJet:start,deltaMs:db(drift),silence:quiet===-Infinity};
  assert(Math.abs(drift)<1000/60 && quiet===-Infinity);
}
console.table(report.kits);
console.table(report.warnings);
if(report.pulse) console.log(report.pulse);
writeFileSync(dir+'jet-check.json',JSON.stringify(report,null,2));