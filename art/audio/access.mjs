// A temporary, muted Chromium profile. Probe the real worklet output with an
// unconnected analyser. No recording device and no OS audio settings involved.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { rehearse } from './rehearse.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { takeTurn } from '../../src/core/tools/turn.mjs';

await takeTurn();
const root = process.cwd(), view = await openView(root, 'S1', 'access');
const { server, url } = await serve(root, view.dir, { port: 5306 });
// Chrome runs headless on a new temporary profile with user activation
// required. The normal project Chromium fixture allows autoplay for pad tests.
const chrome = process.argv.includes('--chrome');
const browser = chrome ? await chromium.launch({channel:'chrome',headless:true,
  args:['--enable-webgpu-developer-features','--mute-audio','--autoplay-policy=document-user-activation-required']}) : await launch();
const out = { head: view.head, browser:browser.version(), cases: {} };
const step = (p, frames=4) => p.evaluate(n => window.__bluehour.step(n), frames);
async function probe(p, blocked=false) {
  await p.evaluate(async locked => {
    const h = window.__bluehour;
    const Audio = window.AudioContext, Node = window.AudioWorkletNode;
    window.addEventListener('pointerdown',()=>{log.firstPress ??= performance.now();}, true);
    const log = window.audioProbe = { locked, created: 0, nodes: 0, resumed: 0, events: [], trials: [], controls: [] };
    window.AudioContext = class extends Audio {
      constructor(...args) {
        super(...args);
        log.created++;
        log.ac = this;
        if (log.locked) void this.suspend();
      }
      get state() { return log.locked ? 'suspended' : super.state; }
      resume() {
        log.resumed++;
        if (log.locked) return Promise.reject(new DOMException('Blocked for test', 'NotAllowedError'));
        return super.resume();
      }
    };
    window.AudioWorkletNode = class extends Node {
      constructor(ac, name, opts) {
        super(ac, name, opts);
        log.nodes++;
        if (log.firstPress) log.setupMs=performance.now()-log.firstPress;
        log.controls.push({ ...opts.processorOptions.controls });
        const post = this.port.postMessage.bind(this.port);
        this.port.postMessage = (m, ...args) => {
          if (typeof m === 'object' && 'all' in m) log.controls.push({ ...m });
          if (m.type==='menu' && m.data.turbine!==undefined) log.trials.push(m.data.turbine);
          if (m.type) log.events.push(m.type==='menu'?m.data.sound:m.type);
          post(m, ...args);
        };
        log.meter = this.connect(ac.createAnalyser());
        log.meter.fftSize = 2048;
      }
    };
    await h.wait(135);
    await h.step(4);
  },blocked);
  const first = await p.evaluate(()=>window.audioProbe.created);
  assert.equal(first,0,'before the first press');
}
async function state(p) {
  await p.waitForTimeout(155);
  return p.evaluate(() => {
    const a = window.audioProbe;
    const pcm = new Float32Array(2048);
    a.meter?.getFloatTimeDomainData(pcm);
    return { contexts:a.created, nodes:a.nodes, state:a.ac?.state, peak: Math.max(...pcm.map(Math.abs)),
      resumed:a.resumed, setupMs:a.setupMs, events:a.events, trials:a.trials, controls:a.controls.at(-1),
      phase:window.__bluehour.engine.ctx.run.phase };
  });
}
async function ready(p) {
  await p.waitForFunction(()=>window.audioProbe.nodes===1 && window.audioProbe.ac.state==='running',null,{ timeout:6000 });
  return state(p);
}
async function pad(p,button) {
  await p.evaluate(i=>{
    if (!window.audioProbe.pad) {
      const pad = window.audioProbe.pad = { connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false})) };
      Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
      window.dispatchEvent(new Event('gamepadconnected'));
    }
    window.audioProbe.pad.buttons.forEach((b,j)=>b.pressed=i===j);
  },button);
  await step(p);
}
async function touch(p) {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:155,y:221}]});
  await step(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
  await step(p);
}
async function screens() {
  const {page:p,problems}=await openGame(browser,url,{width:1280,height:720,query:'harness&q=low&seed=1'});
  p.setDefaultTimeout(6000);
  const report=out.cases.screens={};
  const current=()=>p.locator('#ui section.on');
  const tap=async(name)=>{
    await current().getByRole('button',{name}).first().click();
    await step(p);
  };
  try {
    // Only the disposable profile gets a rehearsal purse. Nothing leaves it.
    await p.evaluate(()=>localStorage.setItem('bluehour.kept',JSON.stringify({checks:342,metres:912})));
    await p.reload();
    await p.waitForFunction(()=>!!window.__bluehourReady);
    await p.evaluate(()=>window.__bluehourReady);
    await probe(p);
    await tap('Workshop');
    const title=report.title=await ready(p);
    assert(title.phase==='ready' && title.peak>.001);
    for(const name of ['Halloran','Foundry Twin','Paper Kite']) {
      await tap(name);
      const r=report[name]=await state(p);
      assert(r.peak>.01);
      if(name==='Foundry Twin') await tap('Take the Foundry Twin');
      // If short on brass, the new workshop offers to fly with the
      // owned pack. There is no longer a disabled purchase to press.
      if(name==='Paper Kite') assert(await current().getByRole('button',{name:'Fly with Foundry Twin'}).isVisible());
    }
    await tap('Jobs');
    const jobs=report.jobs=await state(p);
    assert.deepEqual(jobs.trials,[0,1,1,2]);
    for(const kind of ['buy','move']) assert(jobs.events.includes(kind));
    await tap('Back');
    await p.keyboard.press('Space');
    await step(p,24);
    await p.click('#ui .halt');
    await step(p);
    await tap('Take a picture');
    await tap('Focus on her');
    await tap('Save picture');
    await step(p,24);
    const picture=report.picture=await state(p);
    assert(picture.controls.paused && picture.events.includes('shutter'));
    assert(!picture.events.includes('refused'));
    await tap('Back');
    await tap('Go on');
    await p.evaluate(async()=>{
      const h=window.__bluehour;
      await h.load({seed:1,inputs:'170:,60:B,1600:'});
      await h.step(930);
    });
    const end=report.over=await state(p);
    assert(end.phase==='over' && end.events.includes('hit') && end.events.includes('runOver'));
    // The scripted fall is over. Give the next Space to the actual input
    // module, past its 450 ms lockout, on the same page and audio device.
    await p.evaluate(()=>{window.__bluehour.engine.replay=null;});
    await step(p);
    await p.waitForTimeout(475);
    await p.keyboard.down('Space');
    await step(p,18);
    await p.keyboard.up('Space');
    await step(p);
    const again=report.again=await state(p);
    assert(again.phase==='flying' && again.contexts===1 && again.nodes===1);
    assert(again.peak>.001 && !again.controls.paused);
    assert(again.events.slice(end.events.length).includes('runStarted'));
    assert.deepEqual(problems,[]);
    console.log('screens',jobs.trials, picture.events.slice(-7),end.phase,again.phase);
  } finally { await p.close(); }
}
async function check(kind) {
  const phone = kind==='touch';
  const {page:p,info,problems} = await openGame(browser,url,{width:phone?390:768,height:phone?844:432,
    query:'harness&q=low&seed=135',touch:phone});
  p.setDefaultTimeout(5000);
  assert.equal(info.modules.audio.standIn,false);
  const report = out.cases[kind] = {};
  try {
    await probe(p,kind==='blocked');
    if (phone) await touch(p);
    else if (kind==='pad') {
      await pad(p,0);
      await pad(p,-1);
    } else {
      await p.keyboard.press('Space');
      await step(p,22);
      const fail = report.blocked = await state(p);
      assert.equal(fail.nodes,0);
      assert(fail.resumed && fail.contexts===1 && fail.peak===0);
      await p.evaluate(()=>{ window.audioProbe.locked=false; });
      await p.keyboard.press('Space');
      await step(p);
    }
    const first = report.start = await ready(p);
    assert(first.contexts===1 && first.peak>.001 && first.phase==='flying');
    if (kind==='blocked') assert(!first.events.includes('runStarted'),'old launch leaked after recovery');
    if (kind==='pad') {
      await pad(p,9);
      await pad(p,-1);
      const pause = report.pause = await state(p);
      assert(pause.controls.paused && pause.peak===0);
      // Down focuses the first range. Two left edges must keep focus
      // and make two adjustments, not merely update the displayed value.
      for (const key of [13,-1,14,-1,14,-1]) await pad(p,key);
      const changed=report.level=await state(p);
      assert(Math.abs(changed.controls.all-.90)<1e-6);
      const ticks=changed.events.filter(e=>e==='move').length;
      await pad(p,9);
      await pad(p,-1);
      const wait=report.wait=await state(p);
      // O5 holds the courier in mid-air until the next burn.
      assert(wait.controls.paused && wait.peak===0);
      await pad(p,0);
      await pad(p,-1);
      const resume = report.resume = await state(p);
      assert(!resume.controls.paused && resume.peak>.001);
      await p.reload();
      await p.waitForFunction(()=>!!window.__bluehourReady);
      await p.evaluate(()=>window.__bluehourReady);
      await probe(p);
      await pad(p,0);
      await pad(p,-1);
      const restored=report.restored=await ready(p);
      assert(Math.abs(restored.controls.all-.90)<1e-6,'volume changed on pad must persist through reload');
      assert(ticks>=2,'pad volume ticks');
    }
    if (phone && !info.modules.ui.standIn) {
      await p.click('#ui .halt');
      await step(p);
      await p.locator('#ui .pause input[type=range]').evaluateAll(inputs => {
        if(inputs.length!==3) throw Error('Expected master, music and effects sliders');
        for (const [i,value] of ['0','.45','.65'].entries()) {
          inputs[i].value=value;
          inputs[i].dispatchEvent(new Event('input',{bubbles:true}));
          inputs[i].dispatchEvent(new Event('change',{bubbles:true}));
        }
      });
      await step(p);
      const saved = report.muted = await state(p);
      assert.equal(saved.peak,0);
      assert(saved.controls.paused && saved.controls.all===0 && saved.controls.music===.45 && saved.controls.effects===.65);
      await p.reload();
      await p.waitForFunction(()=>!!window.__bluehourReady);
      await p.evaluate(()=>window.__bluehourReady);
      await probe(p);
      await touch(p);
      const restored = report.restored = await ready(p);
      assert.equal(restored.peak,0);
      assert(restored.controls.all===0 && restored.controls.music===.45 && restored.controls.effects===.65);
    }
    if (kind==='blocked') {
      await p.evaluate(()=>{
        Object.defineProperty(document,'hidden',{configurable:true,value:true});
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await step(p);
      const hidden = report.hidden = await state(p);
      assert(hidden.controls.hidden && hidden.peak===0);
      await p.evaluate(()=>{
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await step(p);
      const shown = report.shown = await state(p);
      assert(!shown.controls.hidden && shown.controls.paused && shown.peak===0);
    }
    assert.deepEqual(problems,[]);
    console.log(kind,Object.entries(report).map(([name,r])=>[name,r.peak,r.phase]));
  } finally {
    await p.close();
  }
}
try {
  if (process.argv.includes('--replay')) out.rehearsal=await rehearse(browser,url,process.argv.includes('--g1'));
  if (process.argv.includes('--screens')) await screens();
  const cases=process.argv.includes('--pad') ? ['pad'] : chrome ? ['touch','blocked'] : ['touch','blocked','pad'];
  for (const kind of cases) await check(kind);
} finally {
  mkdirSync('out/S1/G2',{recursive:true});
  writeFileSync('out/S1/G2/'+(process.argv.includes('--pad')?'pad':chrome?'chrome':'access')+'.json',JSON.stringify(out,null,2));
  await browser.close();
  await server.close();
}
