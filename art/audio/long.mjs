// O5's fixed-step House, driven at full skill. Keep all generated modules,
// PCM, and the 60 fps take under S1. This job opens no browser or GPU.
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { openView } from '../../tools/lib/view.mjs';
import { PerspectiveCamera } from 'three';

process.env.RAYON_NUM_THREADS='1';
process.env.UV_THREADPOOL_SIZE='1';
const { build } = await import('vite');
const owners=process.argv.includes('--integrate') ? 'S1,O4,S4' : 'S1';
// The CPU draft is only for listening before S5 has shot the film.
// Final masters always use the logs from the recorded pictures.
const draft=process.argv[2]==='--draft';
const folder=process.argv.includes('--folder') ? process.argv[process.argv.indexOf('--folder')+1] : 'draft';
assert(folder && /^[a-z0-9-]+$/i.test(folder));
const base=resolve(draft?'out/S1/G3/'+folder:'out/S1/G2'), view=await openView(process.cwd(),owners,'shift');
const crowd=process.argv.includes('--people');
const at=p=>JSON.stringify(join(view.dir,'src',p+'.ts').replaceAll('\\','/'));
mkdirSync(base,{recursive:true});
const entry=join(base,'setup.mjs');
writeFileSync(entry,`
export { House } from ${at('game/house')};
export { InputReplay } from ${at('core/input-log')};
export { Clock } from ${at('core/clock')};
export { RandomStreams } from ${at('core/random')};
export { create as game } from ${at('game/index')};
export { create as courier } from ${at('courier/index')};
export { create as street } from ${at('world/street/index')};
export { create as objects } from ${at('world/objects/index')};
export { create as machines } from ${at('world/machines/index')};
export { create as fx } from ${at('fx/index')};
export { Listener } from ${at('audio/listener')};
export { readFrame,newFrame,placeMic } from ${at('audio/frame')};
${crowd ? 'export { create as people } from '+at('people/index')+';' : ''}
`);
await build({ root:view.dir,configFile:join(view.dir,'vite.config.mjs'),publicDir:false,logLevel:'silent',
  ssr:{noExternal:true},build:{ssr:entry,outDir:base,emptyOutDir:false,copyPublicDir:false,
    minify:false,target:'node22',rolldownOptions:{output:{entryFileNames:'house.mjs',codeSplitting:false}}}});
const m=await import(pathToFileURL(join(base,'house.mjs')).href);
const { InputReplay, Clock, RandomStreams }=m;
async function take(shot) {
  const fx=m.fx(), air=fx.air, game=m.game(), listener=new m.Listener();
  const house=new m.House({game,street:m.street(),courier:m.courier(),worlds:[m.objects(),m.machines(),fx],
    chance:shot ? new RandomStreams() : undefined});
  const {ctx,events}=house, {courier:c,interpolated:s}=ctx;
  const prior=c.position.clone(), clock=new Clock();
  let distance=0;
  ctx.air=air;
  ctx.light={wetness:1,rain:0};
  events.on('originShifted',({offset})=>{ air.shift(offset); prior.add(offset); });
  await house.init();
  // Run the real walkers and their pose clocks in O5's CPU-only test house.
  // Read only the packed skeleton. Empty textures are enough to move it.
  const people=crowd ? m.people() : null, visible=new Set();
  if (people) {
    ctx.assets={...ctx.assets,buffer:async name=>new Uint8Array(readFileSync(join(view.dir,'public',name))).buffer};
    await people.init(ctx);
    await new Promise(resolve=>setImmediate(resolve));
    assert(people.near,'People module must expose nearby poses');
  }
  listener.init(ctx.hazards);
  game.pilot.careful=!shot;
  const count=shot ? shot.from+shot.count : Number(process.argv[2]??600)*60;
  const seed=shot?.seed??Number(process.argv[3]??135);
  const name=shot?.id??process.argv[4]??'long';
  assert(/^[a-z0-9-]+$/i.test(name));
  const skim=shot?.lens==='skim';
  if (shot?.controls) assert(/^[a-z0-9-]+\.txt$/.test(shot.controls),'Bad replay filename');
  const pattern=skim ? readFileSync(join(view.dir,'src/game/tools/film-g1.txt'),'utf8').trim() :
    shot?.controls ? readFileSync(join(view.dir,'tools/critic',shot.controls),'utf8').trim() : shot?.inputs;
  const replay=pattern ? new InputReplay(pattern) : undefined;
  if (shot) {
    Object.assign(house.forced,{block:shot.block,night:shot.night,rain:shot.rain});
    ctx.light.rain=shot.rain;
    ctx.camera=new PerspectiveCamera(22,16/9);
  }
  const lens=skim ? JSON.parse(readFileSync('art/fx/shots.json')).find(s=>s.name==='skimG1') : null;
  const frames=[];
  house.start(seed);
  air.reset();
  let nextTick=1;
  for (let i=0;i<count;i++) {
    // The draft keeps the engine's full ticks and interpolated picture
    // time separate. G2's ten-minute performance keeps its original clock.
    if (draft) nextTick=house.frame+clock.advance(1/60,ctx.run.timeScale);
    while (house.frame < Math.floor(nextTick) && ctx.run.phase!=='over') {
      if (draft) { prior.copy(c.position); distance=c.distance; }
      replay?.sample(house.input);
      house.step(replay ? house.input.burn : house.bot(1));
      air.step(ctx,house.time);
    }
    if (ctx.run.phase==='over') break;
    const alpha=clock.info.alpha;
    const time=draft ? Math.max(0,house.frame-1+alpha)/120 : house.time;
    if (draft) {
      s.position.lerpVectors(prior,c.position,alpha);
      s.distance=distance+(c.distance-distance)*alpha;
    } else {
      nextTick+=2*ctx.run.timeScale;
      s.position.copy(c.position); s.distance=c.distance;
    }
    ctx.light.rain+=(ctx.run.rain-ctx.light.rain)*(1-Math.exp(-1/(1.5*60)));
    if (people) {
      for (const id of visible) if (!ctx.pieces.some(p=>p.id===id)) {people.release(id); visible.delete(id);}
      for (const piece of ctx.pieces) if (!visible.has(piece.id)) {await people.prepare(piece); visible.add(piece.id);}
      people.render(ctx,{dt:1/120,renderDt:draft?clock.info.renderDt:1/60,time,frame:i,alpha});
      ctx.people=people.near;
    }
    const a=m.newFrame();
    a.seed=seed;
    m.readFrame(a,ctx,time);
    if (lens && i>=354 && i<(shot.back??411)) {
      // Same moving curb lens as the film operator's insert.
      let d=s.distance, x=s.position.x;
      const advance=shot.advance??0, settle=6.32+advance/9.32;
      if(time>=settle) {
        const t=Math.min(1,(time-settle)/.22);
        const road=ctx.pieces.find(p=>p.block==='canalGrand');
        d=road.startDistance+98.6781+advance+9.32*.22*(t-t**3+.5*t**4);
        x=0;
      }
      const y=ctx.street.roadHeight(d), z=s.position.z+s.distance-d;
      const [px,py,pz]=lens.position, [tx,ty,tz]=lens.target;
      ctx.camera.position.set(x+px,y+py,z-pz);
      const rise=Math.max(0,Math.min(1,(time-(shot.tiltAt??6.38))/(shot.tiltTime??.53)));
      ctx.camera.lookAt(x+tx,y+ty+(shot.lift??0)*rise*rise*(3-2*rise),z-tz);
      m.placeMic(a,ctx);
    } else if (shot?.insert?.spec.name==='pavement' && i>=shot.insert.first && i<shot.insert.back) {
      const {at,side}=shot.insert.spec, p=s.position;
      ctx.camera.position.set(side,ctx.street.roadHeight(at)+1.28,p.z+s.distance-at);
      ctx.camera.lookAt(p.x,p.y+.54,p.z);
      m.placeMic(a,ctx);
    }
    a.water=listener.water(ctx);
    a.waterPan=listener.waterPan;
    a.waterLeft=listener.waterLeft;
    a.waterRight=listener.waterRight;
    listener.read(a.sources,ctx,time,true);
    a.sources=a.sources.map(v=>({...v}));
    a.people=a.people.slice(0,4).map(v=>({...v}));
    frames.push(a);
  }
  const counts={};
  if(people) {
    console.log('Pavement frames',frames.filter(f=>f.people.length).length,
      'walking',frames.filter(f=>f.people.some(p=>p.gait>=0)).length);
    assert(frames.some(f=>f.people.length));
    people.dispose?.();
  }
  for (const e of events.log) counts[e.type]=(counts[e.type]??0)+1;
  console.log({head:view.head,seed,frames:frames.length,metres:c.distance,counts});
  assert.equal(frames.length,count);
  writeFileSync(join(base,name+'.json'),JSON.stringify({version:1,fps:60,trim:shot?.from??0,frames,events:events.log,head:view.head,owners,draft}));
}
if (!draft) await take();
else {
  const shots=JSON.parse(readFileSync(process.argv[3],'utf8'));
  for(const s of shots) await take(s);
  const frames=shots.reduce((n,s)=>n+s.count,0);
  const clips=shots.map(s=>({take:s.id+'.json',seed:s.seed,in:0,out:s.count}));
  writeFileSync(join(base,'cut.json'),JSON.stringify({fps:60,frames,clips},null,2));
}
