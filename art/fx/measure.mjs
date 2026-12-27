// Through gpu-turns only. Use --time only on a quiet machine.
// Each pose is captured on High at 1080p. This lives outside the game.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openGame, serve } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { neighbours, turnHolder } from '../../tools/lib/queue.mjs';

if (!turnHolder()) throw Error('Run this through gpu-turns');
// With --jets alternate just the two exhaust draws, preserving lamp,
// air, rain and spray, including in the street mirror.
const jets = process.argv.includes('--jets');
const quiet = jets || process.argv.includes('--quiet');
const rain = process.argv.includes('--rain');
const timed = quiet || process.argv.includes('--time'), root = process.cwd();
const quality = process.argv.includes('--low') ? 'low' : 'high';
const out = path.resolve(root, 'out/S4', process.argv[2] ?? 'metrics');
fs.mkdirSync(out, { recursive: true });
const as = process.argv.indexOf('--as');
const base = process.argv.indexOf('--base'), main = process.argv.indexOf('--main');
if (main > 0 || base > 0) process.env.BLUEHOUR_MAIN = process.argv[Math.max(main,base)+1];
const overlay = main > 0 ? undefined : as < 0 ? 'S4' : process.argv[as+1];
const view = await openView(root, overlay, 'shoot');
const { server, url } = await serve(root, view.dir);
const browser = await launch();
const deadline = setTimeout(() => void browser.close(), Math.max(1,Math.min(105000,Number(process.env.S4_STOP??Infinity)-Date.now())));
const beside = new Set(neighbours()), shared = [];
const check = setInterval(() => {
  const names = neighbours();
  if (!names.length) return;
  names.forEach(n => beside.add(n));
  shared.push([Date.now(),names]);
}, 200);
try {
  const width = 1920, height = 1080;
  const { page, info, problems } = await openGame(browser, url, {
    width, height, query: new URLSearchParams({ harness: '', seed: '1', q: quality, debug: '' }),
  });
  const shots = JSON.parse(fs.readFileSync('art/fx/shots.json', 'utf8'));
  const results = await page.evaluate(async ({ width, height, shots, timed, quiet, rain, jets }) => {
    const h = window.__bluehour, e = h.engine, r = e.renderer;
    const slot = e.slots.find(s => s.key === 'fx'), world = slot.ctx.world;
    h.addShots(shots);
    const files = performance.getEntriesByType('resource').map(q => q.name);
    const module = name => {
      const found = files.find(f => f.includes('/' + name + '.js'));
      if (!found) throw Error(name + ' not loaded: ' + files.filter(f => f.includes('three')).join(','));
      return import(found);
    };
    const T = await module('three_webgpu'), { vec4, float, uniform, instanceIndex, select, varying } = await module('three_tsl');
    const times = {}, weather = {};
    const layers = {};
    const quant = list => {
      list = [...list].sort((a, b) => a - b);
      const at = p => +list[Math.floor((list.length - 1) * p)].toFixed(4);
      return { count: list.length, p10: at(.10), p50: at(.5), p95: at(.95), max: at(1) };
    };
    // Place both non-solid hazards within view of the low pass to test
    // the busiest legal draw list, without requiring a lucky bot seed.
    const testId = -4563;
    async function pose(name) {
      slot.module.release(testId);
      const angle = name === 'mixed' ? 'skimG1' : name === 'storm' ? 'mistRain' : name;
      if (name === 'burn') {
        await h.load({seed:1,forced:{night:1,rain:1,mode:'fly',block:'broomeSpring',altitude:3.8}});
        await h.skip(3.3);
        await h.step(12);
      } else if (rain) {
        const s = shots.find(s=>s.name===angle);
        h.bot(true);
        h.botSkill(1);
        await h.load({seed:name === 'chase88'?4:1,
          forced:{night:1,rain:1,mode:s?.mode,block:s?.block,altitude:s?.altitude}});
        await h.skip((s?.time??5323/60)-0.2);
        e.shot=s??null;
        await h.step(12);
      } else await h.shot(angle);
      if (name !== 'mixed' && name !== 'storm') return;
      const hazards = ['steam','pigeons'].map((kind,i) => ({
        kind, y: i === 0 ? 1.47 : 2.15, x:0, size:1, phase:.17, travel:.28, period:4, side:'right',
        id:-4564-i, at:e.ctx.courier.distance + (i ? 5.4 : 2.65), seed:1,
      }));
      await slot.module.prepare({...e.ctx.pieces[0], id:testId, startDistance:0, entry:new T.Matrix4(), hazards});
      await h.step(2);
    }
    // Hold the camera fixed for each whole-frame pair so a new shop,
    // lamp or van entering the shot cannot masquerade as an FX expense.
    // Keep the late-pass series in motion to capture CPU simulation too.
    // ABBA vs BAAB. The overhead of the renderer's late pass is included
    // in lateOn, and subtracted out in lateDifference. Drawn in the same
    // order on a fresh camera timeline for each group of samples.
    async function measure(name, late, moving=late) {
      const lab = e.modules.light.lab, t = new T.GPUTimer(r), off = new Set(['fx']);
      let pending;
      if (late) lab.time = (tag, work) => {
        if (tag !== 'late') return work();
        t.begin();
        work();
        pending = t.end();
      };
      const cpu = [], enabled = [], baseline = [], diff = [];
      let first=0;
      await pose(name);
      const exhaust = world.children.filter(m=>m.name==='fx.exhaust'||m.name==='fx.schlieren');
      const masks = exhaust.map(m=>m.layers.mask);
      if (jets && (exhaust.length!==2 || exhaust.some(m=>!m.visible))) throw Error('No hot pair '+name);
      const tracks = e.ctx.air.tracks.value.clone();
      for (let n = 0; n < (quiet ? 26 : 40); n++) {
        if (n===4) first=Date.now();
        let pair = 0;
        for (let k = 0; k < 4; k++) {
          const on = (k === 0 || k === 3) !== !!(n & 1);
          e.without = on || jets ? null : off;
          if (jets) exhaust.forEach((m,i)=>{m.layers.mask=on?masks[i]:0;});
          else if (!on) {
            e.ctx.air.water.value.z = 0;
            e.ctx.air.tracks.value.set(0, 0);
          } else if (!late) e.ctx.air.tracks.value.copy(tracks);
          if (!late) t.begin();
          e.frame(moving ? 1 / 60 : 0);
          if (!late) pending = t.end();
          // updateFrame normally resolves the previous frame's queries.
          // In the stopped harness, submit this one before awaiting it.
          await r.backend.timestampQueryPool?.pendingResolve;
          r.backend.resolveTimestamps();
          const elapsed = await pending;
          if (!elapsed) throw Error('Missing timestamp query');
          if (n >= 4) {
            (on ? enabled : baseline).push(elapsed.delta);
            if (on) cpu.push(slot.frameMs);
            pair += (on ? 0.5 : -0.5) * elapsed.delta;
          }
        }
        if (n >= 4) diff.push(pair);
      }
      if (jets) exhaust.forEach((m,i)=>{m.layers.mask=masks[i];});
      e.without = null;
      lab.time = null;
      return { moving, first, last:Date.now(), on: quant(enabled), off: quant(baseline), difference: quant(diff), cpu: quant(cpu) };
    }
    if (timed) for (const name of jets ? ['burn','storm','jet'] : rain ? ['window', 'chase88', 'storm'] : ['skimG1', 'jet', 'storm']) {
      times[name] = { late: await measure(name, true), total: await measure(name, false) };
      if (name === 'storm') times[name].held = await measure(name,true,false);
    }

    if (quiet) return { times };

    // Count rasterised fragments, even zero-alpha margins and particles
    // hidden behind solids. Reuse the actual position nodes and geometry.
    const target = new T.RenderTarget(width, height, { depthBuffer: false });
    const camera = new T.PerspectiveCamera(), scene = new T.Scene();
    const pairs = [], buffers = new Set();
    const sprayEnd = uniform(0), showerEnd = uniform(0);
    await pose('skim1');
    for (const mesh of world.children) {
      if (!mesh.isMesh || !mesh.name.startsWith('fx.')) continue;
      const mat = new T.NodeMaterial();
      mat.positionNode = mesh.material.positionNode;
      // R counts every fragment. G counts valve-side crown and the
      // gutter. B counts aircraft spray, rain and rebounds. A counts
      // the late surfaces. Each group occupies a separate base-8 digit.
      const coverage = mesh.name === 'fx.beads'
        ? varying(select(instanceIndex.toFloat().lessThan(sprayEnd), float(1),
          select(instanceIndex.toFloat().lessThan(showerEnd),float(8),float(64))))
        : float(0);
      const fronts = {'fx.crown':1,'fx.gutter':8};
      const surfaces = {'fx.sheet':1,'fx.steam':8,'fx.exhaust':64,'fx.schlieren':64};
      mat.fragmentNode = vec4(1, fronts[mesh.name]??0, coverage, surfaces[mesh.name]??0).div(255);
      mat.fog = false;
      mat.transparent = true;
      mat.depthTest = mat.depthWrite = false;
      mat.blending = T.CustomBlending;
      mat.blendSrc = mat.blendDst = T.OneFactor;
      mat.blendSrcAlpha = mat.blendDstAlpha = T.OneFactor;
      mat.side = mesh.material.side;
      mat.forceSinglePass = true;
      const probe = new T.Mesh(mesh.geometry, mat);
      probe.frustumCulled = false;
      probe.matrixAutoUpdate = false;
      scene.add(probe);
      const g = mesh.geometry;
      for (const a of Object.values(g.attributes)) buffers.add(a.array ?? a.data?.array);
      if (g.index) buffers.add(g.index.array);
      pairs.push({ mesh, probe, triangles: (g.index?.count ?? g.attributes.position.count) / 3 });
    }
    if (pairs.length < 4) throw Error('Did not find FX meshes');
    // Draw the actual rain material in isolation, including its real
    // transmission texture. One prefix of this batch is lens drops,
    // the remainder the streaks in the street.
    async function deposition(batch,amount,read) {
      const room = new T.Scene(), item = new T.Mesh(batch.geometry,batch.material);
      item.frustumCulled = false;
      room.add(item);
      camera.copy(e.camera,false);
      camera.layers.set(0);
      const total = item.geometry.instanceCount;
      item.geometry.instanceCount = amount;
      r.setRenderTarget(target);
      r.setClearColor(0,0);
      r.render(room,camera);
      if (!weather.shader && r.debug?.getShaderAsync) {
        const {vertexShader,fragmentShader} = await r.debug.getShaderAsync(room,camera,item);
        weather.shader = {vertexShader,fragmentShader};
      }
      const bytes = await r.readRenderTargetPixelsAsync(target,0,0,width,height);
      r.setRenderTarget(null);
      item.geometry.instanceCount = total;
      read?.(bytes);
      let pixels=0, area=0, peak=0, maxAlpha=0;
      for (let i=0;i<bytes.length;i+=4) {
        if (!bytes[i+3]) continue;
        pixels++;
        area+=bytes[i+3]/255;
        peak=Math.max(peak,bytes[i],bytes[i+1],bytes[i+2]);
        maxAlpha=Math.max(maxAlpha,bytes[i+3]);
      }
      return {pixels,area,peak,maxAlpha,amount};
    }
    // Compare the opacity due to falling rain alone. The first
    // image contains exactly the same spray and lens beads. Read
    // alpha directly instead of differencing two noisy JPEGs.
    function backlight(before, after) {
      const visible=[];
      for(const piece of e.ctx.pieces) {
        if(!piece.block) continue;
        for(const lamp of e.ctx.layout.blocks[piece.block].lights??[]) {
          if(lamp.kind!=='lamp') continue;
          const p=new T.Vector3(lamp.x,lamp.y,-lamp.at).applyMatrix4(piece.entry);
          const distance=p.distanceTo(camera.position);
          const screen=p.project(camera);
          if(Math.abs(screen.x)>1 || Math.abs(screen.y)>1 || screen.z<0 || screen.z>1) continue;
          visible.push({distance,x:Math.round((1+screen.x)*width/2),y:Math.round((1-screen.y)*height/2)});
        }
      }
      const lamp=visible.sort((a,b)=>a.distance-b.distance)[0];
      if(!lamp) return null;
      const radius=Math.min(196,Math.max(54,Math.round(1330/lamp.distance)));
      const bands=[[0,0,0],[0,0,0],[0,0,0]];
      for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
        const i=(x+y*width)*4+3;
        const d=(x-lamp.x)**2+(y-lamp.y)**2;
        const b=bands[d<radius*radius?0:d<9*radius*radius?1:2];
        const alpha=Math.max(0,after[i]-before[i])/255;
        b[0]++;
        b[1]+=alpha;
        if(alpha>.02) b[2]++;
      }
      const [near,mid,far]=bands.map(([size,sum,count])=>({size,sum,count,mean:sum/size}));
      return {lamp,radius,near,mid,far,contrast:near.mean/Math.max(.000001,far.mean)};
    }
    const angles = rain ? ['storm', 'shower', 'rainLamp', 'chase88', 'street', 'window', 'sett', 'basin', 'cross']
      : ['skimG1', 'skimO5', 'bank', 'strike', 'wake', 'after', 'crest', 'jet', 'skim1', 'skim3', 'skim6', 'mixed', 'storm', 'shower', 'rainLamp'];
    for (const name of angles) {
      await pose(name);
      let maximum = 0, over = 0, worst = {}, wall = 0, beads = 0, beadPixels = 0;
      const overlap = {};
      const batch = pairs.find(p=>p.mesh.name==='fx.beads').mesh;
      weather[name] = {rain:e.ctx.light.rain, forced:e.ctx.forced.rain, count:batch.geometry.instanceCount,
        visible:batch.visible, charging:e.ctx.air.trail.until >= e.renderInfo.time };
      if (name === 'rainLamp' || name === 'shower' || name === 'chase88') {
        const count = batch.geometry.instanceCount;
        const start = weather[name].charging ? (e.ctx.quality === 'low' ? 620 : 2190) : 0;
        const lens = e.ctx.quality === 'low' ? 11 : 29;
        weather[name].emitted = await deposition(batch,start+1);
        let baseline;
        weather[name].lens = await deposition(batch,start+lens,bytes=>{baseline=bytes;});
        const falling=start+lens+(e.ctx.quality === 'low'?1190:5800);
        weather[name].falling = await deposition(batch,falling,bytes=>{
          weather[name].backlight=backlight(baseline,bytes);
        });
        weather[name].all = await deposition(batch,count);
      }
      const shown = pairs.filter(p => p.mesh.visible);
      const triangles = shown.reduce((n, p) => n + p.triangles * (p.mesh.geometry.instanceCount ?? 1), 0);
      const histogram = new Array(256).fill(0);
      for (let frame = 0; frame < 16; frame++) {
        await h.step(1);
        const wet = e.ctx.light.rain > 0.016;
        const low = e.ctx.quality === 'low';
        const prefix = wet ? (low ? 11+1190+20*24 : 29+5800+38*52) : 0;
        sprayEnd.value = Math.max(0,batch.geometry.instanceCount-prefix);
        showerEnd.value = sprayEnd.value + (wet ? low ? 11+1190 : 29+5800 : 0);
        for (const { mesh, probe } of pairs) {
          probe.matrix.copy(mesh.matrixWorld);
          probe.matrixWorldNeedsUpdate = true;
          // Opaque birds write depth and are charged above for their
          // triangles, not as layers of blended water or vapour.
          probe.visible = mesh.visible && mesh.material.transparent;
        }
        camera.copy(e.camera, false);
        camera.layers.set(0);
        r.setRenderTarget(target);
        r.setClearColor(0x000000, 0);
        r.render(scene, camera);
        const data = await r.readRenderTargetPixelsAsync(target, 0, 0, width, height);
        r.setRenderTarget(null);
        for (let i = 0; i < data.length; i += 4) {
          const n = data[i];
          histogram[n]++;
          if (!n) continue;
          const crest=data[i+1]&7, gutter=data[i+1]>>3, spray=data[i+2]&7, falling=(data[i+2]>>3)&7, rebound=data[i+2]>>6;
          const points=spray+falling+rebound;
          if (n > maximum || n > 6) {
            const sheet=data[i+3]&7,steam=(data[i+3]>>3)&7,engine=data[i+3]>>6;
            const detail = { crest, gutter, spray, falling, rebound, sheet, steam, engine };
            if (n > maximum) {
              maximum = n;
              worst = { frame, x:i/4%width, y:Math.floor(i/4/width), ...detail };
            }
            if (n > 6) {
              over++;
              const pattern=JSON.stringify(detail);
              overlap[pattern]=(overlap[pattern]??0)+1;
            }
          }
          if (crest > wall) wall = crest;
          if (points > beads) beads = points;
          if (points) beadPixels++;
        }
      }
      weather[name].meanPixels = beadPixels / 16;
      layers[name] = { maximum, over, worst, overlap, wall, beads, draws: shown.length, triangles, histogram: histogram.slice(0, maximum + 1) };
    }
    slot.module.release(testId);
    target.dispose();
    const geometryBytes = [...buffers].reduce((n, b) => n + (b?.byteLength ?? 0), 0);
    return { times, layers, weather, geometryBytes, names: pairs.map(p => p.mesh.name) };
  }, { width, height, shots, timed, quiet, rain, jets });
  if (results.weather?.shader) {
    const {vertexShader,fragmentShader} = results.weather.shader;
    fs.writeFileSync(path.join(out,'rain.vertex.txt'),vertexShader);
    fs.writeFileSync(path.join(out,'rain.fragment.txt'),fragmentShader);
    delete results.weather.shader;
  }
  for (const sample of Object.values(results.times)) {
    for (const span of Object.values(sample)) {
      span.neighbours = [...new Set(shared.filter(([t])=>t>=span.first-200 && t<=span.last+200).flatMap(([,names])=>names))];
    }
  }
  const report = { main: view.head, overlay, jets, width, height, quality, adapter: info.adapter, neighbours: [...beside], shared, problems, ...results };
  fs.writeFileSync(path.join(out, 'measure.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  if (problems.length) process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  clearInterval(check);
  await browser.close();
  await server.close();
}
