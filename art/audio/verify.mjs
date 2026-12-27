// Compile the production AudioWorklet in memory and compare both channels
// with the Node mixer, including 44.1 kHz, a hidden tab and an instant restart.
import { runInNewContext } from 'node:vm';
import { mkdirSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
import assert from 'node:assert/strict';
import { newFrame } from '../../src/audio/frame.ts';
import { pack, packet } from '../../src/audio/packet.ts';
import { Mixer } from '../../src/audio/mixer.ts';
import { Hazards } from '../../src/audio/hazards.mjs';
import { render, write, wav } from './render.mjs';
import { spawnSync } from 'node:child_process';

const result = await build({ publicDir: false, configFile: false, logLevel: 'warn',
  build: { write: false, minify: true, rolldownOptions: { input: 'src/audio/index.ts', preserveEntrySignatures: 'strict' } } });
const work = result.output.find(a => a.fileName.includes('processor-'));
assert(work);
const code = Buffer.from(work.source ?? work.code);
const report = { bytes: result.output.map(a => [a.fileName, Buffer.byteLength(a.code ?? a.source)]), rates: [] };
const controls = { all: 1, music: 1, effects: 1, paused: false, hidden: false };
const sources = ['hoist','tailLift','drone','gondola'].map((kind,id) => ({
  id, kind, ahead: .87, x: id % 2 ? -.83 : .93, y: .05, height: 1.6, size: 1,
}));
const hit = { type: 'hit', data: { speed: 18, normal: { x: -.54 }, surface: 'steel' } };
function truePeak(input) {
  const meter = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-threads', '1', '-filter_threads', '1',
    '-i', 'pipe:0', '-af', 'loudnorm=I=-18:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
    { input, encoding: 'utf8', windowsHide: true });
  assert.equal(meter.status, 0);
  return +JSON.parse(meter.stderr.slice(meter.stderr.lastIndexOf('{'), meter.stderr.lastIndexOf('}') + 1)).input_tp;
}
const pavement = time => ({
  block:0, at:13+time*8, crossing:-44+time*10, awning:-.91, cornice:.72, landing:.8,
  windowId:1, windowLevel:.93, shopL:Math.max(0,Math.sin(3*time)),
  people:Array.from({length:4},(_,id)=>({ id,x:id%2 ? 5.5 : -5.6, ahead:2.1-id*.44,
    gait:(time*1.2+id*.07)%1, glance:1, shoe:id%3, umbrella:true })),
});
const landing = { type: 'landed', data: { force: 1, surface: 'puddle' } };
const foot = { type: 'footContact', data: { foot: 'left', force: 1, surface: 'puddle' } };
for (const sampleRate of [44100, 48000, 96000]) {
  // S3's rotorPhase derivative, sampled at contact, halfway and at rest.
  const air = new Hazards(sampleRate);
  const drone = { ...newFrame(), speed: 15, flying: true, sources };
  air.reset(18);
  air.frame(drone);
  air.tune(128 / sampleRate, drone);
  for (let i=0;i<128;i++) air.sample();
  const rotor=air.voice(2,'drone',false), speed=rotor.step, pressure=rotor.gain;
  assert(speed>0 && pressure>0);
  const stop={type:'broke',data:{hazard:2,what:'drone',position:{x:1}}};
  air.event(stop,drone);
  const end=Math.round(sampleRate*.14);
  for(let i=0;i<=end;i++) {
    if(i%128===0) air.tune(128 / sampleRate, drone);
    if(i===Math.round(end/3)) air.event(stop,drone);
    air.sample();
    const residual=(1-i/end)**2;
    assert(Math.abs(rotor.step-speed*residual)<1e-8 && Math.abs(rotor.gain-pressure*residual)<1e-8);
  }
  air.tune(128 / sampleRate, drone);
  assert.equal(air.voice(2,'drone',false),null);
  let Worklet;
  runInNewContext(code.toString(), {
    sampleRate, AudioWorkletProcessor: class { port = {}; },
    registerProcessor(name, Class) { assert.equal(name, 'bluehour'); Worklet = Class; },
  });
  const frame = { ...newFrame(), ...pavement(0), flying:true, speed:13, wet:1, spool:1, thrust:1, wash:1, rain:1 };
  const node = new Worklet({ processorOptions: { frame, controls } });
  const mix = new Mixer(sampleRate, frame);
  const a = new Float32Array(128), b = new Float32Array(128), out = [[new Float32Array(128), new Float32Array(128)]];
  const wire = packet();
  const send = msg => node.port.onmessage({ data: msg === frame ? pack(msg,wire) : msg });
  let error = 0, peak = 0;
  const actual=[new Float32Array(570*128),new Float32Array(570*128)];
  for (let i = 0; i < 570; i++) {
    if (i === 36 || i === 194 || i === 241 || i === 390) {
      const press = i === 194 || i === 390;
      const e = { type: press ? 'burnStarted' : 'burnEnded', data:{position:{x:0,y:0,z:0}} };
      mix.event(e); send(e);
      frame.valve = +press;
      frame.nozzleHeat = .14 + .76 * i / 570;
      frame.thrust = press ? .93 : .32;
      mix.frame(frame); send(frame);
    }
    if (i === 5 || i === 431) {
      Object.assign(frame,pavement(i*128/sampleRate));
      frame.sources = sources;
      frame.turbine = i === 5 ? 2 : 1;
      mix.frame(frame); send(frame);
      const token = { type: 'tokenTaken', data: { streak: 3 } };
      mix.event(token); send(token);
    }
    if (i % 71 === 0) { mix.event(hit); send(hit); }
    if (i === 210) { mix.event(stop); send(stop); }
    if (i === 92 || i === 124) {
      const c = { ...controls, hidden: i === 92 };
      mix.controls(c); send(c);
    }
    if (i===161 || i===230 || i===255) {
      const e={type:'menu',data:{sound:'buy',turbine:i===161?0:i===230?1:2}};
      mix.event(e); send(e);
    }
    if (i === 361) { mix.reset(153, true); send(153); }
    if (i === 388) { mix.frame(frame); send(frame); }
    mix.process(a, b);
    node.process([], out);
    for(let c=0;c<2;c++) actual[c].set(out[0][c],i*128);
    for (let j = 0; j < 128; j++) {
      error = Math.max(error, Math.abs(a[j] - out[0][0][j]), Math.abs(b[j] - out[0][1][j]));
      peak = Math.max(peak, Math.abs(a[j]), Math.abs(b[j]));
      if ((i > 100 && i < 124) || (i > 366 && i < 388)) assert(a[j] === 0 && b[j] === 0);
    }
  }
  assert(error < 1e-6 && peak > .25 && peak < .701);
  const bytes=wav(actual);
  bytes.writeUInt32LE(sampleRate,24);
  bytes.writeUInt32LE(sampleRate*6,28);
  const dBTP=truePeak(bytes);
  report.rates.push({ sampleRate, error, peak, dBTP });
  assert(dBTP<=-1.5, 'Worklet exceeded true peak at '+sampleRate+': '+dBTP);
}

const proof=process.argv.includes('--proof');
if (proof) assert(/^[0-9a-f]{40}$/.test(process.env.BLUEHOUR_MAIN??''));
const base = proof ? 'out/S1/G4/'+process.env.BLUEHOUR_MAIN : 'out/S1/G3';
mkdirSync(base, { recursive: true });
const frames = [], events = [];
for (let i = 0; i < 60 * 24; i++) {
  const time = i / 60;
  frames.push({ ...newFrame(), time, seed: 73, flying: true, speed: 18, wet: 1, rain: 1, wash: 1,
    ...pavement(time), water: 1, sources, turbine: Math.floor(time/8),
    spool: 1, thrust: 1, left: 4, right: 4.2, altitude: .35 + .35 * Math.sin(time * 6) });
  if (i % 18 === 0) for (const e of [
    { ...hit, data: { ...hit.data, forgiven: true } }, landing, foot,
    { type: 'delivered', data: { delivery: i, position: { x: 4 } } },
    { type: 'tokenTaken', data: { streak: 1 } },
    { type: 'lifted', data: { hazard: 0, position: { x: 0 } } },
    { type: 'broke', data: { hazard: 0, position: { x: 1 }, what: 'glass' } },
    { type: 'menu', data: { sound: 'buy' } },
    { ...hit, data: { ...hit.data, forgiven: true } }, foot,
  ]) events.push({ ...e, time });
}
const data = { version: 1, fps: 60, events, frames };
const check = { ...data, frames: frames.slice(0, 51), events: events.filter(e => e.time < .85), trim: 7 };
const tracks = {};
assert.deepEqual(render(check, 'mix', tracks), render(check));
for (const [stem, channels] of Object.entries(tracks)) assert.deepEqual(channels, render(check, stem));
report.identicalStems = Object.keys(tracks);
const full = render(data);
if (!process.argv.includes('--meter')) write(base + '/stress.wav', full);
const trimmed = render({ ...data, trim: 119 });
assert.equal(trimmed[0].length, (frames.length - 119) * 800);
assert.deepEqual(full[0].subarray(119 * 800), trimmed[0]);
assert.deepEqual(full[1].subarray(119 * 800), trimmed[1]);
report.stressPeak = truePeak(wav(full));
// Shorter collisions across different random streams can have a higher
// intersample crest than the 24 s print. Include the worst known two
// every time. --sweep repeats the complete set of 24 seeded runs.
const seeds=process.argv.includes('--sweep') ? Array.from({length:24},(_,i)=>i+1) : [7,24];
report.collisions=seeds.map(seed=>{
  const burst={...data, events:events.filter(e=>e.time<6), frames:frames.slice(0,360).map((s,i)=>
    ({...s,seed,turbine:Math.floor(i/120)}))};
  return {seed,dBTP:truePeak(wav(render(burst)))};
});
console.log(report);
writeFileSync(base + '/verify.json', JSON.stringify(report, null, 2));
assert(report.stressPeak <= -1.5);
assert(report.collisions.every(v=>v.dBTP<=-1.5));
assert(report.bytes.reduce((n,row)=>n+row[1],0)<1000000);
