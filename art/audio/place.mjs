// Controlled comparison before the street is ready. Use the measured
// trajectory, flat water between block metres 97.5 and 101.5, once from
// the courier and once from a low camera stopping to look at the crown.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { placeMic } from '../../src/audio/frame.ts';
import { render,write,sr } from './render.mjs';
const base='out/S1/G1b/', input=JSON.parse(readFileSync(base+'trial.json'));
const fps=input.fps, camera=new PerspectiveCamera(), position=new Vector3();
const spec=JSON.parse(readFileSync('art/fx/shots.json')).find(s=>s.name==='skimG1');
let chase;
const energy=(channels,from,to)=>{
  let n=0;
  for(const x of channels) for(let i=Math.round(sr*from);i<Math.round(sr*to);i++) n+=x[i]*x[i];
  return 10*Math.log10(n/(2*(to-from)*sr)+1e-18);
};
for(const held of [false,true]){
  const frames=input.frames.slice(0,9*fps).map(f=>{
    const s={...f};
    if(s.time>5.9 && s.time<7.75){
      s.water=s.waterLeft=s.waterRight=+(s.distance+44.8>=97.5 && s.distance+44.8<101.5);
      if(held){
        const t=Math.min(1,(s.time-6.32)/.22);
        const travel=s.time<6.32 ? s.distance : 98.6781-44.8+9.32*.22*(t-t**3+.5*t**4);
        position.set(0,s.altitude,-s.distance);
        // The road-space Z axis points forward, Three's camera faces -Z.
        camera.position.set(spec.position[0],spec.position[1],-travel-spec.position[2]);
        camera.lookAt(spec.target[0],spec.target[1],-travel-spec.target[2]);
        placeMic(s,{camera,interpolated:{position}});
      }
    }
    return s;
  });
  const stems={}, mix=render({...input,frames,events:input.events.filter(e=>e.time<9)},'mix',stems);
  write(base+(held?'held':'chase')+'-test.wav',mix.map(x=>x.subarray(sr*5)));
  const levels={};
  for(const name of ['turbine','street','space','music']) levels[name]=energy(stems[name],7.18,7.71);
  console.log({held,...levels});
  if(!held) chase=levels;
  else {
    assert(levels.turbine<chase.turbine-2);
    assert(levels.street>chase.street);
    assert(Math.abs(chase.music-levels.music)<.08);
  }
}
