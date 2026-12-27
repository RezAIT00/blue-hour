// A fixed 10 s performance at flight rate, with a pair of hazards in a
// sustained burn. Repeatable without browser, picture capture or playback.
import { stepFlight, TURBINES } from '../../src/game/flight.ts';
import { newFrame } from '../../src/audio/frame.ts';
import { render, write, sr } from './render.mjs';
import { measure } from './release.mjs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const edges = [ .45, 1.48, 2.21, 2.30, 2.68, 2.87, 3.39, 4.16, 4.69, 6.33, 6.98, 7.12, 7.28, 7.36, 7.82, 9.06 ];
export function fixture(kit=0, hazards=true) {
  const frames=[], events=[], at={x:0,y:0,z:0};
  const f={ distance:0, y:5, v:0, speed:14, thrust:0, spool:.35, bite:0, rest:1, a:0, grounded:false, burning:false, landed:0, left:false };
  let edge=0, pressed=false, heat=0;
  for(let i=0;i<1200;i++) {
    const time=i/120;
    if(i===Math.round(edges[edge]*120)) {
      pressed=!pressed;
      events.push({ type:pressed?'burnStarted':'burnEnded', time, data:{position:at} });
      edge++;
    }
    stepFlight(f,pressed,1/120,TURBINES[kit]);
    heat+=(f.thrust-heat)*(1-Math.exp(-1/(120*(f.thrust>heat?.66:.78))));
    if(i%2) continue;
    const sources=[];
    if(hazards) for (const [id,kind,t,x,h] of [[53,'drone',5.08,-1.2,4.1],[79,'hoist',5.15,1.2,6.8]]) {
      const ahead=f.speed*(1.64+t-time);
      if(ahead>1.82*f.speed || ahead< -11) continue;
      sources.push({id,kind,ahead,height:h,size:1,x,y:h-4});
    }
    frames.push({ ...newFrame(), time:time+1/120, seed:53, flying:true, thrust:f.thrust,
      spool:f.spool, valve:+pressed, nozzleHeat:heat, altitude:Math.max(1.7,f.y), speed:f.speed,
      distance:f.distance, rain:.57, wet:1, wind:2, left:7.6,right:8.1,
      open: Math.max(0,Math.min(1,(time-7.6)*2)), sources, turbine:kit });
  }
  return {version:1, fps:60, frames, events, trim:0};
}
export function level(bus, start, end) {
  let energy=0;
  const a=Math.round(start*sr), b=Math.round(end*sr);
  for(let i=a;i<b;i++) energy+=bus[0][i]**2+bus[1][i]**2;
  return 10*Math.log10(energy/(2*(b-a)));
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const name=process.argv[2]??'press';
  assert(/^[a-z0-9-]+$/i.test(name));
  const output='out/S1/G3/'+name, tracks={};
  const take=fixture(), mix=render(take,'mix',tracks);
  const stamps=[[.2,.4],[.45,.46],[.46,.51],[.53,.58],[.72,1.39],[1.48,1.56],[1.56,1.70],[1.73,2.17],[2.21,2.30],[5.08,5.34],[8.25,8.9]];
  console.log(name,measure(mix));
  console.log('seconds | turbine space hazards music whole in dBFS');
  for(const [a,b] of stamps) console.log(a,b,...[tracks.turbine,tracks.space,tracks.hazards,tracks.music,mix].map(x=>level(x,a,b).toFixed(1)));
  if(!process.argv.includes('--meter')) write(output+'.wav',mix);
  if(process.argv.includes('--stems')) for(const [k,v] of Object.entries(tracks)) write(output+'.'+k+'.wav',v);
}
