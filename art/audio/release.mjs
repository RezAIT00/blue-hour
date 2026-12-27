// node art/audio/release.mjs cut.json release.wav
// A single captured take.json is also legal. In a cut list, paths are
// relative to the JSON file. Frames start at zero *after* any capture trim.
// {"fps":60,"frames":2400,"clips":[{"take":"a.json","seed":1,"in":0,"out":2400}]}
// For a new uninterrupted game replay the same controls through the queued
// browser with: node art/audio/release.mjs inputs.txt out.wav --seed 1 --seconds 40
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Score } from '../../src/audio/score.mjs';
import { render, sr, wav, write } from './render.mjs';

const json = file => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const samples = n => [new Float32Array(n), new Float32Array(n)];

// S5's capture writes flight and event evidence alongside each scene.
// A valid seed alone cannot tell two performances on the same street apart.
export function checkShot(take, row, scene, revision) {
  const id=scene.id;
  assert(!take.draft && row.revision===revision, 'Wrong recording or revision for '+id);
  assert(row.done===scene.count && row.track.length===row.done && take.trim===scene.trim &&
    take.frames.length===scene.trim+scene.count, 'Duration or trim mismatch for '+id);
  assert(isDeepStrictEqual(row.events,take.events), 'Different event log for '+id);
  for(let i=0;i<row.done;i++) {
    // Video metadata has the latest fixed-step time. The interpolated
    // camera and sound have the time up to one 120 Hz tick before that.
    const [frame,tick,,speed,height]=row.track[i], state=take.frames[i+take.trim];
    const lag=tick-state.time;
    assert(i===frame && state.seed===scene.seed && state.speed===speed && state.altitude===height &&
      lag>=-1e-8 && lag<=1/120+1e-8, 'Flight mismatch for '+id+' at picture '+i);
  }
  return {id,revision,hash:row.hash,seed:scene.seed,inputs:row.inputs,pictures:row.done};
}
// Let the first phrase carry over the close spray on the opening shot.
// Ride just the music return ahead of the game's linked peak control.
// Keep the sample counter across takes, even after a crash resets Score.
class FilmScore extends Score {
  printed=0;
  sample(s) {
    super.sample(s);
    const t=this.printed++ / sr;
    if(t>=3.32) return;
    const u=Math.min(1,(3.32-t)/1.96);
    const level=1+.68*u*u*(3-2*u);
    this.l*=level;
    this.r*=level;
  }
}

export function assemble(cut, load) {
  const fps = cut.fps, step = sr / fps;
  assert(Number.isInteger(fps) && fps > 0 && fps <= 240 && Number.isInteger(step), 'Use a frame rate dividing 48 kHz');
  assert(Array.isArray(cut.clips) && cut.clips.length > 0, 'Supply a non-empty clips array');
  const sources = new Map(), shots = [];
  let total = 0;
  for (const c of cut.clips) {
    assert(typeof c.take === 'string' && c.take, 'Missing take');
    if (!sources.has(c.take)) sources.set(c.take, load(c.take));
    const log = sources.get(c.take), trim = log.trim ?? 0;
    const first = c.in ?? 0, end = c.out ?? log.frames.length - trim;
    assert(log.version === 1 && log.fps === fps && Array.isArray(log.events), 'Wrong take version or frame rate: ' + c.take);
    assert(Number.isSafeInteger(c.seed) && c.seed === log.frames[0]?.seed, 'Seed mismatch: ' + c.take);
    assert([trim,first,end].every(Number.isSafeInteger) && trim >= 0 && first >= 0 && end > first &&
      trim + end <= log.frames.length, 'Frame range exceeds take: ' + c.take);
    const last = shots.at(-1);
    // A cut in the camera track alone need not interrupt the sound.
    if (last && last.take === c.take && last.out === first) last.out = end;
    else shots.push({ take: c.take, seed: c.seed, in: first, out: end, at: total, sample: total*step });
    total += end - first;
  }
  if (cut.frames !== undefined) assert.equal(total, cut.frames, 'Picture count does not match the cut');
  const channels = samples(total*step), cues = [];
  const score = new FilmScore(sr);
  score.reset(shots[0].seed);
  const fade = Math.round(.003*sr);
  for (let i=0; i<shots.length; i++) {
    const shot = shots[i], take = sources.get(shot.take), base = take.trim ?? 0;
    const trim = base + shot.in, end = base + shot.out;
    const data = { ...take, trim, frames: take.frames.slice(0,end) };
    // Each new perspective recovers its own original engine, drips and
    // wall delays from preroll. Carry sustained notes and music time through
    // the join. A crash that really ended the score permits a fresh start.
    if (score.wrecked && data.frames[trim].flying) score.reset(shot.seed);
    const tracks = shots.length > 1 ? {} : undefined;
    const mix = render(data, 'mix', tracks, { score, cue(e, offset) {
      const sample = shot.sample + offset;
      cues.push({ type:e.type, sample, frame:Math.floor(sample/step), time:e.time, shot:i });
    } });
    const n = (end-trim) * step;
    assert.equal(mix[0].length,n);
    for (let c=0; c<2; c++) {
      channels[c].set(mix[c],shot.sample);
      if (!tracks) continue;
      const ease = j => {
        const a = j/fade, k = a*a*(3-2*a);
        return k;
      };
      // Keep the music untouched. Fade the locations for three milliseconds
      // on their own sides of the cut, never inserting or stealing a sample.
      const edge = (j,gain) => {
        const music = tracks.music[c][j];
        channels[c][shot.sample+j] = music + gain*(mix[c][j]-music);
      };
      for (let j=0; j<Math.min(fade,n); j++) {
        if (i) edge(j,ease(j));
        if (i+1<shots.length) edge(n-1-j,ease(j));
      }
    }
  }
  const draft=Array.from(sources.values()).some(s=>s.draft);
  return { channels, report:{ fps, frames:total, sampleRate:sr, samples:step*total, draft, shots, cues } };
}

export function measure(pcm) {
  const m=spawnSync('ffmpeg',['-nostdin','-hide_banner','-threads','1','-filter_threads','1','-i','pipe:0',
    '-af','loudnorm=I=-18:TP=-1.5:LRA=11:print_format=json','-f','null','-'],
    {input:wav(pcm), encoding:'utf8', windowsHide:true});
  assert.equal(m.status,0,m.error?.message || m.stderr.slice(-300));
  const record=JSON.parse(m.stderr.slice(m.stderr.lastIndexOf('{'),m.stderr.lastIndexOf('}')+1));
  return { LUFS:+record.input_i, dBTP:+record.input_tp, LRA:+record.input_lra };
}

// The film uses static trim only, with headroom left before the AAC encode.
// No time stretching, auto-ducking, post limiter, or changed sample rate.
export function master({ channels, report }) {
  const before=measure(channels);
  assert(Number.isFinite(before.LUFS), 'Empty or too short for a loudness measurement');
  const dB=Math.min(3, -18-before.LUFS, -1.65-before.dBTP);
  const gain=10**(dB/20);
  for (const ch of channels) for(let i=0;i<ch.length;i++) ch[i]*=gain;
  const after=measure(channels);
  assert(after.dBTP<=-1.5, 'Release true peak too high');
  Object.assign(report,{ before, gainDB:+dB.toFixed(3), after });
  return { channels, report };
}

async function replay(file, target, seed, seconds) {
  assert(Number.isSafeInteger(seed) && seconds>0 && seconds<=45, 'Use --seed N and --seconds 1..45');
  const {takeTurn}=await import('../../src/core/tools/turn.mjs');
  await takeTurn();
  const {launch,openGame,serve}=await import('../../tools/lib/browser.mjs');
  const {openView}=await import('../../tools/lib/view.mjs');
  const {arm,save}=await import('./capture.mjs');
  const root=process.cwd(), view=await openView(root,'S1','release');
  const {server,url}=await serve(root,view.dir);
  const start=Date.now(), inputs=readFileSync(file,'utf8').trim(), count=Math.round(60*seconds);
  let browser;
  try {
    browser=await launch();
    const {page,problems}=await openGame(browser,url,{width:960,height:540,query:'harness&q=high&seed='+seed});
    await page.evaluate(async spec=>{
      const h=window.__bluehour;
      h.bot(false);
      await h.load(spec);
    }, {seed,inputs});
    await arm(page);
    for(let i=0;i<count;i+=60) {
      assert(Date.now()-start<124000,'Long replay. Use the shot log from the film tool.');
      await page.evaluate(n=>window.__bluehour.step(n), Math.min(60,count-i));
    }
    assert.deepEqual(problems,[]);
    assert.equal(await save(page,target),count);
  } finally {
    await browser?.close();
    await server.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , source, output, ...args] = process.argv;
  assert(source && output?.endsWith('.wav'), 'node art/audio/release.mjs cut.json release.wav');
  const option = name => args.includes(name) ? Number(args[args.indexOf(name)+1]) : undefined;
  let path=resolve(source);
  if (source.endsWith('.txt')) {
    path=resolve(output.slice(0,-4)+'.take.json');
    await replay(source,path,option('--seed'),option('--seconds') ?? 40);
  }
  const spec=json(path), one=Array.isArray(spec.frames);
  const cut=one ? { fps:spec.fps, clips:[{take:path,seed:option('--seed') ?? spec.frames[0].seed}] } : spec;
  const folder=dirname(path), manifest=resolve(folder,'film.json');
  const film=!one && existsSync(manifest) ? json(manifest) : null;
  const recorded=[];
  const {channels,report}=master(assemble(cut,f=>{
    if (one) return spec;
    const file=resolve(folder,f), take=json(file);
    if (Array.isArray(film?.scenes)) {
      const scene=film.scenes.find(s=>file===resolve(folder,s.id,'take.json'));
      assert(scene,'Unknown recorded scene '+f);
      const row=json(resolve(dirname(file),'track.json'));
      recorded.push(checkShot(take,row,scene,film.revision));
    }
    return take;
  }));
  if(recorded.length) report.recorded=recorded;
  if (report.draft) console.warn('Rehearsal only. Use the takes recorded with the final pictures for delivery.');
  write(output,channels);
  writeFileSync(output.slice(0,-4)+'.sync.json',JSON.stringify(report,null,2));
  console.log('frames',report.frames,'cuts',report.shots.length-1,'cues',report.cues.length,report.after);
}
