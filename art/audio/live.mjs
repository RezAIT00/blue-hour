// Muted Chromium. This separate measuring processor uses currentFrame on
// the game's own AudioContext. No speaker output and no microphone capture.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openView } from '../../tools/lib/view.mjs';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { neighbours } from '../../tools/lib/queue.mjs';
import { takeTurn } from '../../src/core/tools/turn.mjs';
import { rehearse } from './rehearse.mjs';
import { arm, save } from './capture.mjs';

await takeTurn();
const began=performance.now();
const proof=process.argv.includes('--proof');
if(proof) assert(/^[0-9a-f]{40}$/.test(process.env.BLUEHOUR_MAIN??''),'Set BLUEHOUR_MAIN to the full release commit');
const jets = process.argv.includes('--jets');
const owners = process.argv.includes('--integrate') ? 'S1,O4,S4' : jets ? 'S1,S4' : 'S1';
const root = process.cwd(), view = await openView(root, proof ? undefined : owners, 'soundtest');
if(proof) assert(view.head===process.env.BLUEHOUR_MAIN && !jets && !process.argv.includes('--crowd'));
const { server, url } = await serve(root, view.dir);
const browser = await launch();
const beside = new Set(neighbours()), watch = setInterval(() => neighbours().forEach(n => beside.add(n)), 500);
try {
  const { page, problems, info } = await openGame(browser, url, {
    width: 1920, height: 1080, query: 'harness&q=high&seed=135',
    opened(p) {
      p.on('console', m => { if (m.type() === 'warning' && m.text().includes('[audio]')) console.log(m.text()); });
    },
  });
  assert.equal(info.modules.audio.standIn, false);
  await page.evaluate(async jets => {
    const h = window.__bluehour;
    await h.wait(135);
    const Node = window.AudioWorkletNode;
    const log = window.probe = { samples: [], events: [], gates: [], created: 0, jets, flames: [] };
    window.AudioWorkletNode = class extends Node {
      constructor(ac, name, options) {
        options.processorOptions.solo = jets ? 'turbine' : 'steps';
        super(ac, name, options);
        log.created++;
        log.ac = ac;
        const post = this.port.postMessage.bind(this.port);
        this.port.postMessage = (m, ...args) => {
          if (typeof m === 'object' && 'all' in m) log.gates.push([m.hidden, m.paused]);
          if (jets && log.exhaust && m instanceof Float64Array) {
            const lit = log.exhaust.visible;
            if (lit !== log.lit) log.flames.push({lit, at:Math.round(ac.currentTime*ac.sampleRate), picture:log.picture, heat:h.engine.ctx.air.nozzleHeat});
            log.lit = lit;
          }
          if (jets ? m.type === 'burnStarted' || m.type === 'burnEnded' : m.type === 'landed' || m.type === 'footContact')
            log.events.push({ type: m.type, at:Math.round(ac.currentTime*ac.sampleRate) });
          post(m, ...args);
        };
        const probe=this.port.postMessage;
        log.observe=on=>{ if (on) this.port.postMessage=probe; else delete this.port.postMessage; };
        const script = `class Meter extends AudioWorkletProcessor {
          process(inputs){
            const x=inputs[0]?.[0];
            if(x){
              let peak=0, first=-1;
              for(let i=0;i<x.length;i++){
                peak=Math.max(peak,Math.abs(x[i]));
                if(first<0&&Math.abs(x[i])>${jets ? .001 : .01})first=i;
              }
              this.port.postMessage({frame:currentFrame,peak,first});
            }
            return true;
          }
        } registerProcessor('meter',Meter);`;
        const blob = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
        ac.audioWorklet.addModule(blob).then(() => {
          const meter = new Node(ac, 'meter');
          meter.port.onmessage = e => log.samples.push(e.data);
          this.connect(meter);
          meter.connect(ac.destination);
          URL.revokeObjectURL(blob);
          log.ready = true;
        });
      }
    };
    await h.step(3);
  }, jets);
  assert.equal(await page.evaluate(() => window.probe.created), 0);
  await page.keyboard.down('Space');
  await page.waitForFunction(() => window.probe.ready, null, { timeout: 8000 });
  await page.keyboard.up('Space');
  const result = await page.evaluate(async () => {
    const h = window.__bluehour, log = window.probe, ac = log.ac;
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    // End before the first obstacle. Keep O4's running contacts and warning audio.
    const take={ seed: 135, inputs: log.jets ? '61:,68:B,91:,28:B,83:,65:B,111:,69:B,172:' : '65:B,127:,67:B,214:,51:B,260:' };
    await h.load(take);
    if (log.jets) {
      log.exhaust=h.engine.slots.find(s=>s.key==='fx').ctx.world.getObjectByName('fx.exhaust.left');
      if (!log.exhaust) throw Error('Missing FX flame');
      log.lit=false;
      log.events.length=0;
    }
    const play = async () => {
      h.perf(true);
      const before = performance.now();
      for (let i = 0; i < 360; i++) {
        log.picture=i;
        await h.step(1);
        const ahead = before + 1000 * (i + 1) / 60 - performance.now();
        if (ahead > 0) await wait(ahead);
      }
      const meter = h.engine.slots.find(s => s.key === 'audio').cpuMs;
      return { count: meter.count, mean: meter.mean(), p95: meter.percentile(.95), max: meter.percentile(1) };
    };
    const withProbe=await play();
    await wait(300);
    const flames = log.flames.filter(f=>f.lit);
    const samples = log.events.map(({ type, at }, index) => {
      if (type === 'burnEnded') {
        const end=log.events[index+1]?.at ?? Infinity;
        const silent=log.samples.filter(b=>b.frame>at+ac.sampleRate*.25 && b.frame+128<end);
        return { type, quietQuanta:silent.length, peak:Math.max(0,...silent.map(b=>b.peak)) };
      }
      const i = log.samples.findIndex(b => b.frame >= at && b.first >= 0);
      const lit = type === 'burnStarted' ? flames.shift() : null;
      const hit = i<0 ? null : log.samples[i].frame + log.samples[i].first;
      return { type, ms: hit===null ? null : (hit - at) * 1000 / ac.sampleRate,
        picture:lit?.picture, heat:lit?.heat, fromFlameMs:lit && hit!==null ? (hit-lit.at)*1000/ac.sampleRate : undefined };
    });
    const quanta=log.samples.length, peak=Math.max(...log.samples.map(b=>b.peak));
    // Repeat the identical flight for CPU timing. Reading the flame flag
    // or stamping a contact in postMessage charges test code to the game.
    // Preserve the first timing as well as the unwrapped module's timing.
    log.observe(false);
    await h.load(take);
    const cpu=await play();
    log.observe(true);
    return { sr: ac.sampleRate, baseLatency: ac.baseLatency, outputLatency: ac.outputLatency,
      cpu, withProbe, samples, quanta, peak };
  });
  let crowd;
  if (process.argv.includes('--crowd')) {
    const inputs=readFileSync(join(view.dir,'src/game/tools/film-g1.txt'),'utf8').trim();
    crowd=await page.evaluate(async inputs=>{
      const h=window.__bluehour;
      window.probe.observe(false);
      await h.load({seed:1,inputs,forced:{night:1,rain:1}});
      await h.skip(5);
      h.perf(true);
      let walkers=0, umbrellas=0, heads=0, maximum=0, frames=0;
      for(let i=0;i<360;i++) {
        await h.step(1);
        const people=h.engine.ctx.people||[];
        if(people.length) frames++;
        maximum=Math.max(maximum,people.length);
        for (const p of people) {
          if(p.gait>=0) walkers++;
          if(p.umbrella) umbrellas++;
          if(Math.abs(p.glance)>.13) heads++;
        }
      }
      const m=h.engine.slots.find(s=>s.key==='audio').cpuMs;
      return {count:m.count, mean:m.mean(), p95:m.percentile(.95), max:m.percentile(1),
        rain:h.engine.ctx.light.rain, frames, maximum, walkers, umbrellas, heads};
    },inputs);
    await page.evaluate(()=>window.probe.observe(true));
  }
  // If the measured run misses its budget, time its parts afterwards
  // using the last picture. Never add timers to the measured frames.
  if (crowd && (crowd.p95>.1001 || result.cpu.p95>.1001)) {
    crowd.breakdownUs=await page.evaluate(async()=>{
      const {readFrame,newFrame}=await import('/src/audio/frame.ts');
      const {Listener}=await import('/src/audio/listener.ts');
      const {pack,packet}=await import('/src/audio/packet.ts');
      const engine=window.__bluehour.engine, ctx=engine.ctx;
      const listener=new Listener(), frame=newFrame(), data=packet();
      listener.init(ctx.hazards);
      const {port1,port2}=new MessageChannel();
      const time=engine.clock.info.time;
      const parts={
        layout:()=>readFrame(frame,ctx,time),
        downwash:()=>listener.water(ctx),
        sources:()=>listener.read(frame.sources,ctx,time),
        packet:()=>pack(frame,data),
        send:()=>port1.postMessage(data),
        original:()=>port1.postMessage(frame),
      };
      const numbers={};
      for (const [name,fn] of Object.entries(parts)) {
        const start=performance.now();
        for (let i=0;i<384;i++) fn();
        numbers[name]=Number(((performance.now()-start)*1000/384).toFixed(2));
      }
      port1.close(); port2.close();
      return numbers;
    });
  }
  await page.evaluate(async () => {
    const h = window.__bluehour;
    await h.load({ seed: 135 });
    await h.step(3);
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await h.step(2);
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.keyboard.press('p');
  await page.evaluate(() => window.__bluehour.step(4));
  const gates = await page.evaluate(() => window.probe.gates);
  const report = { head: view.head, owners:proof ? 'main' : owners, ...result, crowd, gates, problems,
    beside: [...beside], seconds:(performance.now()-began)/1000 };
  const folder=proof ? 'out/S1/G4/'+view.head : jets ? 'out/S1/G3' : 'out/S1/G2';
  const file=join(folder,jets?'ignition.json':crowd?'crowd.json':'live.json');
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(report);
  if (process.argv.includes('--drone')) {
    // Same forced collision as S3's blade measurement, after timing ends.
    await page.evaluate(()=>window.__bluehour.load({seed:1,inputs:'840:,79:B,700:',forced:{hazard:'drone'}}));
    await arm(page);
    await page.evaluate(()=>window.__bluehour.step(540));
    const path='out/S1/G2/impact.json';
    const length=await save(page,path);
    const take=JSON.parse(readFileSync(path));
    const strike=take.events.find(e=>e.type==='broke' && e.data.what==='drone');
    console.log('drone',length,'pictures, break at',strike?.time);
    assert(length===540 && strike);
  }
  if (process.argv.includes('--replay')) {
    await page.close();
    await rehearse(browser,url,process.argv.includes('--g1'));
  }
  assert.equal(problems.length, 0);
  assert(result.cpu.p95 <= .1001 && result.cpu.count === 360);
  if (crowd) assert(crowd.p95<=.1001 && crowd.count===360 && crowd.frames>0 && crowd.rain>.9);
  if (jets) {
    const on=result.samples.filter(s=>s.type==='burnStarted'), off=result.samples.filter(s=>s.type==='burnEnded');
    assert(on.length===4 && off.length===4);
    assert(on.every(s=>Math.abs(s.fromFlameMs)<1000/60));
    assert(off.every(s=>s.quietQuanta>0 && s.peak===0));
  } else {
    assert(result.samples.some(s => s.type === 'landed'));
    assert(result.samples.some(s => s.type === 'footContact'));
    assert(result.samples.every(s => s.ms !== null && s.ms < 20));
  }
  if (proof) {
    assert(report.seconds<120,'Exceeded two-minute sound slot');
    writeFileSync(file,JSON.stringify({...report,passed:true},null,2));
  }
} finally {
  clearInterval(watch);
  await browser.close();
  await server.close();
}
