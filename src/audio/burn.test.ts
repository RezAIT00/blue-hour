import { expect, test } from 'vitest';
import { newFrame } from './frame';
import { Mixer, type Stem } from './mixer';
import { Vector3 } from 'three';

function print(turbine: number, rate: number, stem: Stem, open=0, heat=1, warning=false) {
  const s={...newFrame(), flying:true, speed:14, altitude:5, open, turbine, valve:0, nozzleHeat:heat};
  const m=new Mixer(rate,s);
  m.solo=stem;
  const position=new Vector3();
  const left=new Float32Array(rate), right=new Float32Array(rate);
  const rise=[.095,.115,.050][turbine], die=[.085,.11,.050][turbine];
  for(let i=0; i<60; i++) {
    if (i===6 || i===33) {
      s.valve=+(i===6);
      m.event({type:i===6?'burnStarted':'burnEnded', data:{ position }});
    }
    s.time=i/60;
    s.thrust=s.valve ? 1+(s.thrust-1)*Math.exp(-1/60/rise) : s.thrust*Math.exp(-1/60/die);
    s.spool+=((s.valve?1:.35)-s.spool)*(1-Math.exp(-1/60/.4));
    if(warning && i===17) s.sources.push({id:34,kind:'hoist',size:1,ahead:17,x:1,y:1,height:5});
    m.frame({...s});
    const end=Math.round(rate*(i+1)/60);
    for(let j=Math.round(rate*i/60);j<end;j+=128) m.process(left,right,j,Math.min(128,end-j));
  }
  return left;
}

function energy(w:Float32Array,a:number,b:number) {
  const start=Math.round(w.length*a), end=Math.round(w.length*b);
  let n=0;
  for(let i=start;i<end;i++) n+=w[i]*w[i];
  return n/(end-start);
}
for(const [kit,rate] of [[0,48000],[1,44100],[2,96000]]) {
  test('jet '+kit+' lights with the picture and clears after the puff at '+rate,()=>{
    const x=print(kit,rate,'turbine');
    expect(energy(x,0,.1)).toBe(0);
    const onset=x.findIndex(v=>Math.abs(v)>.001)/rate-.1;
    expect(onset).toBeGreaterThanOrEqual(0);
    expect(onset).toBeLessThan(1/60);
    expect(energy(x,.1,.11)).toBeGreaterThan(.00025);
    expect(energy(x,.35,.54)).toBeGreaterThan(energy(x,.1,.14));
    expect(energy(x,.705,.755)).toBeGreaterThan(.000001);
    expect(energy(x,.771,1)).toBe(0);
  });
}
test('heat increases the push and a warning makes room in the turbine bus',()=>{
  const hot=print(0,48000,'turbine'), cold=print(0,48000,'turbine',0,0);
  expect(energy(hot,.34,.54)).toBeGreaterThan(energy(cold,.34,.54));
  const ducked=print(0,48000,'turbine',0,1,true);
  expect(energy(ducked,.31,.41)).toBeLessThan(.8*energy(hot,.31,.41));
});
test('the walls reply after the exhaust has cleared, then the crossing loses the reply',()=>{
  const street=print(0,48000,'space'), cross=print(0,48000,'space',1);
  expect(energy(street,.772,.85)).toBeGreaterThan(energy(cross,.772,.85)*4);
});
test('a take that opens on a falling shaft cannot fire a new ignition',()=>{
  const m=new Mixer(48000,{...newFrame(), flying:true, speed:15, altitude:6, thrust:.32, spool:.89, valve:0});
  m.solo='turbine';
  const a=new Float32Array(128), b=new Float32Array(128);
  for(let i=0;i<4;i++) {
    m.process(a,b);
    expect(energy(a,0,1)+energy(b,0,1)).toBe(0);
  }
});
test('a press shorter than one picture still lights once and clears',()=>{
  const s={...newFrame(), flying:true, speed:15, altitude:2, valve:0};
  const m=new Mixer(48000,s), position=new Vector3();
  m.solo='turbine';
  const a=new Float32Array(14400), b=new Float32Array(14400);
  for(let i=0;i<36;i++) {
    if (i===2 || i===3) m.event({ type:i===2?'burnStarted':'burnEnded', data:{position} });
    if (i%2===1) m.frame({...s});
    for(let k=0;k<400;k+=128) m.process(a,b,i*400+k,Math.min(128,400-k));
  }
  expect(energy(a,0,2/36)).toBe(0);
  expect(energy(a,2/36,3/36)).toBeGreaterThan(.00001);
  expect(energy(a,.9,1)).toBe(0);
});
test('release still eases to silence when no fresh pressure arrives for 300 ms',()=>{
  const s={...newFrame(),valve:1,thrust:1,spool:1,nozzleHeat:1,speed:12,altitude:5,flying:true};
  const m=new Mixer(48000,s), a=new Float32Array(24000), b=new Float32Array(24000);
  m.solo='turbine';
  for(let i=0;i<a.length;i+=128) {
    if (i===9600) {
      m.event({type:'burnEnded',data:{position:new Vector3()}});
      m.frame({...s,valve:0});
    }
    m.process(a,b,i,Math.min(128,a.length-i));
  }
  expect(energy(a,.3,.4)).toBeGreaterThan(.001);
  for (const channel of [a,b]) {
    expect(Math.abs(channel[20160]-channel[20161])).toBeLessThan(.00001);
    expect(energy(channel,.85,1)).toBe(0);
  }
});
