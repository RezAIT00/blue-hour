import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { openView } from '../lib/view.mjs';
import { read, root, save } from './site.mjs';

// O5's House with the modules from exactly one commit. Missing modules are
// recorded. A real module that fails to import must not quietly turn grey.
export async function loadGame(revision, here) {
  process.env.BLUEHOUR_MAIN = revision;
  const view = await openView(root,undefined,'critic');
  if (view.head !== revision) throw new Error('Wrong source for streets');
  const absolute = (file) => JSON.stringify(path.join(view.dir,file).replaceAll('\\','/'));
  const names = { street:'world/street', objects:'world/objects', machines:'world/machines', fx:'fx', courier:'courier' };
  const source = path.join(here,'entry.mjs'), file = path.join(here,'rules.mjs');
  fs.mkdirSync(here,{ recursive:true });
  let entry = 'export * from '+absolute('src/game/tools/entry.mjs')+';\n';
  entry += 'export { RandomStreams } from '+absolute('src/core/random.ts')+';\n';
  entry += "export { float, vec3 } from 'three/tsl';\n";
  const grey = [];
  for (const [key,folder] of Object.entries(names)) {
    const src = 'src/'+folder+'/index.ts';
    if (fs.existsSync(path.join(view.dir,src))) entry += 'export { create as '+key+' } from '+absolute(src)+';\n';
    else grey.push(key);
  }
  fs.writeFileSync(source,entry);
  await build({ root:view.dir, configFile:false, logLevel:'error', publicDir:false, build:{
    lib:{ entry:source, formats:['es'], fileName:() => 'rules.mjs' }, emptyOutDir:false,
    outDir:here, minify:false, rolldownOptions:{ output:{ codeSplitting:false } },
  } });
  const m = await import(pathToFileURL(file).href);
  const part = (key) => (m[key] ?? m.grey[key] ?? (() => m.grey.world(key)))();
  const chance = new m.RandomStreams();
  const house = new m.House({ game:m.createGame(), street:part('street'), courier:part('courier'), worlds:['objects','machines','fx'].map(part), chance });
  // Older House versions used constant 0.5 and simulated the body once at
  // tick zero. The engine seeds its streams and places the rig on runReset.
  const legacy = house.ctx.random !== chance.next;
  if (legacy) {
    const start=house.start.bind(house), courier=house.parts.courier;
    house.ctx.random=chance.next;
    house.start=(seed)=>{
      const simulate=courier.simulate;
      chance.reset(seed);
      try { courier.simulate=undefined; start(seed); }
      finally { courier.simulate=simulate; }
    };
  }
  // House supplies blank CPU materials. The rig also needs writable handles
  // for its rain parameters during init, before any physics step can run.
  // The nozzle heat material extends these three nodes during rig setup.
  // Construct them with the exact TSL imports used by this snapshot.
  house.ctx.materials = { get:({params={}})=>({
    colorNode:m.vec3(1), metalnessNode:m.float(0), roughnessNode:m.float(1),
    userData:{uniforms:Object.fromEntries(Object.entries(params).map(([name,value])=>[name,{value}]))},
  }) };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // No GPU in the route test. Check that each texture exists and bind an
  // empty texture to the CPU materials. The web test loads the actual maps.
  const fileBytes = async (name) => {
    const data = fs.readFileSync(path.join(view.dir,'public',name));
    return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  };
  house.ctx.assets = { buffer:fileBytes, json:async (name) => read(path.join(view.dir,'public',name)), texture: async (name) => {
    fs.accessSync(path.join(view.dir,'public',name));
    return new Texture();
  }, gltf: async (name) => loader.parseAsync(await fileBytes(name),'') };
  // Older versions of House omit the courier init entirely, newer ones
  // suppress its asset errors. Set up the rig once and let real errors escape.
  if (!grey.includes('courier')) {
    await house.parts.courier.init(house.ctx);
    house.parts.courier.init = async () => {};
  }
  await house.init();
  return { grey, house, rig:legacy ? 'seeded-adapter' : 'seeded-house' };
}

export async function streets({ revision, here, limits, count, retry, startSeed = 1 }) {
  if (![count,startSeed].every(Number.isSafeInteger) || startSeed < 1 || count < 1 || count+startSeed-1 > limits.streets) throw new Error('Check the seed count.');
  if (startSeed !== 1) here = path.join(here,'from-'+startSeed);
  const file = path.join(here,'streets.json');
  const { house, grey, rig } = await loadGame(revision,here);
  const result = fs.existsSync(file) ? read(file) : { revision, grey, rig, metres:limits.metres, startSeed, rows:[] };
  if (result.rig!==rig) throw new Error('Do not mix old approximate body positions with seeded runs. Use a fresh result folder.');
  if (result.revision !== revision || result.metres !== limits.metres || (result.startSeed ?? 1) !== startSeed || result.rows.some((r,i) => r.seed !== startSeed+i)) throw new Error('Results belong to another build.');
  const { courier, run } = house.ctx;
  const started = Date.now();
  if (retry) {
    for (const row of result.rows) {
      if (row.ok || row.alternatives) continue;
      row.alternatives = [];
      // O5's cautious pilot looks only for clearance. The initial run
      // still pursues deliveries, so failed first attempts stay visible.
      const pilot = house.parts.game.pilot;
      const cautious = typeof pilot?.careful === 'boolean';
      if (cautious) pilot.careful = true;
      for (const start of cautious ? [0,24,60,120,180] : [24,60,120,180]) {
        house.start(row.seed);
        for (let i=0; i<start; ++i) house.step(true);
        while (courier.distance < limits.metres && run.phase !== 'over' && house.time < 600) house.step(house.bot(1));
        row.alternatives.push({ cautious, burnSteps:start, distance:courier.distance });
        if (courier.distance >= limits.metres) break;
      }
      save(file,result);
      if (Date.now()-started > 55000) break;
    }
    console.log('Alternative start succeeded on',result.rows.filter((r) => r.alternatives?.some((a) => a.distance>=limits.metres)).length,
      'of',result.rows.filter((r) => !r.ok).length,'first-attempt misses. Untested',result.rows.filter((r) => !r.ok && !r.alternatives).length);
    return;
  }
  for (let seed=result.rows.length+startSeed; seed<startSeed+count; seed++) {
    house.start(seed);
    while (courier.distance < limits.metres && run.phase !== 'over' && house.time < 600) house.step(house.bot(1));
    const warnings = house.events.log.filter((e) => e.type === 'hazardAhead');
    const hit = house.events.log.find((e) => e.type === 'hit' && !e.data.forgiven);
    const ok = Number.isFinite(courier.distance) && courier.distance >= limits.metres;
    result.rows.push({ seed, ok, distance:courier.distance, time:house.time, hits:house.events.log.filter((e) => e.type === 'hit').length,
      stoppedBy: hit?.data.kind, warnings:warnings.length, minimumLead:warnings.length ? Math.min(...warnings.map((e) => e.data.inSeconds)) : null });
    if (seed%25 === 0 || seed === startSeed+count-1 || Date.now()-started > 55000) {
      save(file,result);
      console.log(result.rows.length,'tested through seed',seed,',',result.rows.filter((r) => r.ok).length,'reached', limits.metres+' m,',grey.join(',') || 'no','grey modules');
      if (Date.now()-started > 55000 && seed < startSeed+count-1) { console.log('Repeat for the remaining seeds.'); break; }
    }
  }
}

// A continuous simulated flight isolates leaks in rules and the rig. A browser
// run with a live renderer is still required before Long run can pass.
export async function endurance({ revision, here, limits, seed }) {
  if (!Number.isSafeInteger(seed) || !global.gc) throw new Error('Run node --expose-gc tools/critic/measure.mjs endurance --seed 1');
  const { grey, house } = await loadGame(revision,path.join(here,'endurance'));
  const { courier, run, pieces } = house.ctx;
  const pilot = house.parts.game.pilot;
  if (typeof pilot?.careful === 'boolean') pilot.careful = true;
  house.events.keep = false;
  let warnings = 0;
  house.events.on('hazardAhead', () => { warnings++; });
  const samples = [];
  house.start(seed);
  for (let minute=0; minute<=limits.botMinutes; minute++) {
    while (house.frame < minute*120*60 && run.phase !== 'over') house.step(house.bot(1));
    global.gc();
    const { heapUsed, arrayBuffers } = process.memoryUsage();
    samples.push({ seconds:house.time, metres:courier.distance, pieces:pieces.length, warnings, heapUsed, arrayBuffers });
    if (run.phase === 'over' || !Number.isFinite(courier.distance)) break;
  }
  const result = { revision, seed, grey, cautious:!!pilot?.careful, samples, seconds:house.time, phase:run.phase };
  save(path.join(here,'endurance-'+seed+'.json'),result);
  console.log('CPU simulation only, seed',seed,house.time,'seconds,',courier.distance,'m,',warnings,'warning events,',run.phase);
}
