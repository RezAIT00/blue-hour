// Standalone fixtures for the two non-solid hazards and a diagnostic of
// heat distortion before the lighting module has a dedicated compositor.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openGame, serve, write } from '../../tools/lib/browser.mjs';
import { openView } from '../../tools/lib/view.mjs';
import { turnHolder } from '../../tools/lib/queue.mjs';
if (!turnHolder()) throw Error('Use gpu-turns');
const root = process.cwd(), out = path.resolve(root, 'out/S4', process.argv[2] ?? 'probe');
fs.mkdirSync(out, { recursive: true });
const view = await openView(root, 'S4', 'shoot');
const { server, url } = await serve(root, view.dir, { onSave: (name, bytes) => write(path.join(out, name), bytes) });
const browser = await launch();
const deadline = setTimeout(() => void browser.close(), 100000);
try {
  const { page, problems } = await openGame(browser, url, {
    width: 1920, height: 1080, query: new URLSearchParams({ harness: '', seed: '1', q: 'high' }),
  });
  const shots = JSON.parse(fs.readFileSync('art/fx/shots.json', 'utf8'));
  const report = await page.evaluate(async ({ shots, details }) => {
    const h = window.__bluehour, e = h.engine, fx = e.slots.find(s => s.key === 'fx'), r = e.renderer;
    h.addShots(shots);
    const pictures = [];
    for (const [name, eye, y] of [['steam', [-3.75,1.24,-2.17], 1.65], ['cover', [-1.14,1.39,0.59], 0.21], ['pigeons', [-2.95,1.6,-2.1], 2.08]]) {
      h.addShots([{ name, space: 'road', position: eye, target: [0,y,1.9], time: 5.79, altitude: 8, focalLengthMm: name === 'steam' ? 26 : 44 }]);
      await h.shot(name);
      const s = e.ctx;
      const spec = { kind: name === 'cover' ? 'steam' : name, y: name === 'cover' ? 1.65 : y, x: 0, size: 1, phase: 0.45, travel: 0.21, period: 4, side: 'right', id: -10, at: s.courier.distance + 3.04, seed: 1 };
      const sample = { ...s.pieces[0], id: -1, entry:s.pieces[0].entry.clone().identity(), hazards: [spec], startDistance: 0 };
      const group = await fx.module.prepare(sample);
      fx.ctx.world.add(group);
      await h.step(6);
      const ext = details ? 'jpeg' : 'png';
      const picture = await h.capture('image/' + ext, 0.96);
      await fetch('/__save/' + name + '.' + ext, { method: 'POST', body: picture });
      pictures.push({ name, at: spec.at });
      group.removeFromParent();
      fx.module.release(sample.id);
    }
    const files = performance.getEntriesByType('resource').map(q => q.name);
    const T = await import(files.find(f => f.includes('/three_webgpu.js')));
    if (details) {
      // Read the real runoff normal twice, at two times on the same
      // half-metre pane. Swapping the car's axes must leave it unchanged.
      const { screenCoordinate, vec3, vec4, float, Fn } = await import(files.find(f => f.includes('/three_tsl.js')));
      const target = new T.RenderTarget(512, 512, { type: T.FloatType, depthBuffer: false });
      const air = e.ctx.air, uv = screenCoordinate.xy.div(1024);
      const dx = air.runoff(vec3(0,uv.y,uv.x), vec3(-1,0,0));
      const dz = air.runoff(vec3(uv.x,uv.y,0), vec3(0,0,1));
      const m = new T.NodeMaterial();
      m.fragmentNode = vec4(dx.zy,dz.xy);
      const quad = new T.QuadMesh(m), snapshots = [];
      for (const time of [0, 0.23, 0]) {
        air.water.value.x = time;
        r.setRenderTarget(target);
        quad.render(r);
        snapshots.push(await r.readRenderTargetPixelsAsync(target,0,0,512,512));
        r.setRenderTarget(null);
      }
      m.dispose();
      const [a,b,repeated] = snapshots;
      let moving = 0, active = 0;
      for (let i=0;i<a.length;i+=4) {
        const magnitude = Math.hypot(a[i],a[i+1]);
        if (!Number.isFinite(magnitude) || magnitude > 2 || a[i] !== a[i+2] || a[i+1] !== a[i+3])
          throw Error('Different or invalid gradients on glass and paint');
        if (a[i] !== repeated[i] || a[i+1] !== repeated[i+1]) throw Error('Drift at same time');
        if (magnitude > 0.05) active++;
        if (Math.hypot(a[i]-b[i],a[i+1]-b[i+1]) > 0.05) moving++;
      }
      if (!moving || active <= moving) throw Error('Expected still and moving beads');
      // The crown is approximately horizontal in bind space. Test it
      // and the side of a canister separately, using the same speed.
      const wet = new T.NodeMaterial();
      const crown = air.runoff(vec3(uv.x,0,uv.y),vec3(0,1,0),true);
      const shell = air.runoff(vec3(0,uv.y,uv.x),vec3(1,0,0),true);
      wet.fragmentNode = vec4(crown.xz,shell.zy);
      const sample = async (material) => {
        r.setRenderTarget(target);
        new T.QuadMesh(material).render(r);
        const grid=await r.readRenderTargetPixelsAsync(target,0,0,512,512);
        r.setRenderTarget(null);
        return grid;
      };
      air.water.value.w=13;
      const metal=await sample(wet);
      air.water.value.w=0;
      const rest=await sample(wet);
      const count=[0,0,0];
      for(let i=0;i<metal.length;i+=4) {
        const top=Math.hypot(metal[i],metal[i+1]), side=Math.hypot(metal[i+2],metal[i+3]);
        if(!Number.isFinite(top+side) || Math.max(top,side)>2.5) throw Error('Invalid metal runoff');
        if(top>0.05) count[0]++;
        if(side>0.05) count[1]++;
        if(Math.hypot(metal[i+2]-rest[i+2],metal[i+3]-rest[i+3])>0.05) count[2]++;
      }
      if(count.some(n=>!n)) throw Error('Helmet crown or canister did not catch water');
      wet.dispose();

      // A vertical section through both hot streams, two metres
      // across. Record surviving water and the sideways displacement.
      await h.shot('jet');
      const drop = new T.NodeMaterial();
      drop.fragmentNode = Fn(()=>{
        const down=uv.y.mul(2.4);
        const source=air.outlets().add(air.tilt.mul(down)).add(vec3(uv.x.mul(4).sub(1),down.negate(),0));
        const result=air.partRain(source,float(.49));
        return vec4(result.point.sub(source),result.left);
      })();
      const cut=await sample(drop);
      let gone=0,full=0,out=0;
      for(let i=0;i<cut.length;i+=4) {
        if(!Number.isFinite(cut[i]+cut[i+1]+cut[i+2]+cut[i+3]) || cut[i+3]<0 || cut[i+3]>1)
          throw Error('Invalid drop in the jet');
        if(cut[i+3]<.1) gone++;
        if(cut[i+3]>.99) full++;
        out=Math.max(out,Math.abs(cut[i]));
      }
      if(gone<5000 || full<20000 || out<.05 || out>.5) throw Error('Missing or unbounded hole in shower');
      drop.dispose();
      target.dispose();
      for (const name of ['gutter','along','runners']) {
        await h.shot(name);
        const pic = await h.capture('image/jpeg',0.96);
        await fetch('/__save/' + name + '.jpeg', {method:'POST', body:pic});
      }
      return { pictures, wet:{moving,active,helmet:count[0],shell:count[1],leaning:count[2],gone,full,out}, faults:(await h.info()).faults };
    }
    const { createHaze } = await import('/src/fx/haze.ts');
    const { flowTexture } = await import('/src/fx/noise.ts');
    const tex = flowTexture(), haze = createHaze(tex, 0);
    const room = new T.Scene();
    room.add(...haze.meshes);
    const buffer = new T.RenderTarget(1920, 1080, { type: T.HalfFloatType, depthBuffer: false });
    const sources = fx.ctx.world.children.filter(o => o.name.startsWith('fx.exhaust.')).map(mesh => ({ mesh }));
    const distortion = [];
    for (const name of ['jet','skim1']) {
      await h.shot(name);
      for (let i = 0; i < 3; i++) {
        await h.step(1);
        haze.align(e.ctx, e.renderInfo.time, sources);
        r.setRenderTarget(buffer);
        r.setClearColor(0, 0);
        r.render(room, e.camera);
        const data = await r.readRenderTargetPixelsAsync(buffer, 0, 0, 1920, 1080);
        r.setRenderTarget(null);
        let max = 0, affected = 0, rms = 0;
        for (let j = 0; j < data.length; j += 4) {
          if (!data[j] && !data[j+1]) continue;
          const k = Math.hypot(T.DataUtils.fromHalfFloat(data[j]), T.DataUtils.fromHalfFloat(data[j+1])) * 1080;
          if (k > 0.15) { max = Math.max(k,max); affected++; rms += k*k; }
        }
        distortion.push({ name, max, affected, rms: Math.sqrt(rms/Math.max(1,affected)) });
      }
    }
    const { screenCoordinate, uniformArray, vec4 } = await import(files.find(f => f.includes('/three_tsl.js')));
    // Read back the same sample grid used by velocityAt. Float target so
    // only ESSL/WGSL arithmetic and world position precision can differ.
    const p = Array.from({ length: 256 }, () => new T.Vector3());
    const v = new T.Vector3(), gpu = new T.Vector3(), air = e.ctx.air;
    const positions = uniformArray(p, 'vec3');
    const target = new T.RenderTarget(p.length, 1, {
      type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false,
    });
    const mat = new T.NodeMaterial();
    const point = positions.element(screenCoordinate.x.toInt());
    mat.fragmentNode = vec4(air.velocity(point), air.ripple(point).length());
    const check = new T.QuadMesh(mat), velocity = [];
    for (const name of ['skim1', 'skim3', 'skim6', 'burn']) {
      await h.shot(name);
      for (let i = 0; i < p.length; i++) {
        const a = i * 2.399963, d = 5 * ((i % 16) / 15) ** 2;
        p[i].set(Math.sin(a) * d, (i >> 4) ** 2 / 30, Math.cos(a) * d).add(air.downwash.centre);
      }
      r.setRenderTarget(target);
      check.render(r);
      const data = await r.readRenderTargetPixelsAsync(target, 0, 0, p.length, 1);
      r.setRenderTarget(null);
      let max = 0, rms = 0, slope2 = 0;
      for (let i = 0; i < p.length; i++) {
        const { x, y, z } = p[i];
        const delta = gpu.fromArray(data, i * 4).distanceTo(air.velocityAt(x, y, z, v));
        max = Math.max(max, delta);
        rms += delta * delta;
        slope2 += data[i * 4 + 3] ** 2;
      }
      velocity.push({ name, max, rms: Math.sqrt(rms / p.length), samples: p.length,
        rippleRMS: Math.sqrt(slope2 / p.length), pressure: air.downwash.strength,
        depth: air.ground.waterDepth, surface: air.ground.surface,
        spray: fx.ctx.world.children.filter(o => o.name === 'fx.sheet' || o.name === 'fx.beads').some(o => o.visible) });
    }
    target.dispose(); mat.dispose();
    // The left wheel track near the 28-30 shop is just over 1.2 m from
    // the dry crown. Sample it as the same 1 m pass moves through.
    await h.shot('drift');
    let track = null;
    for (let frame = 0; frame < 36; frame++) {
      await h.step(1);
      if (air.tracks.value.lengthSq() > 0.08) {
        track = {
          time: e.renderInfo.time, distance: e.ctx.courier.distance, centre: air.downwash.centre.toArray(),
          left: air.tracks.value.x, right: air.tracks.value.y, middle: air.available,
        };
        const picture = await h.capture('image/png');
        await fetch('/__save/track.png', { method: 'POST', body: picture });
        break;
      }
    }
    const active = fx.ctx.world.children.filter(o => o.name === 'fx.schlieren');
    if (active.length !== 1) throw Error('Missing game heat volumes');
    const render = fx.module.render;
    let show = false;
    fx.module.render = (ctx, f) => {
      render(ctx, f);
      for (const m of active) m.visible &&= show;
    };
    for (const name of ['jet', 'drift']) {
      for (show of [false, true]) {
        await h.shot(name);
        const picture = await h.capture('image/png');
        await fetch('/__save/' + name + (show ? '-hot.png' : '-cold.png'), { method: 'POST', body: picture });
      }
    }
    fx.module.render = render;
    haze.dispose(); tex.dispose(); buffer.dispose();
    return { pictures, distortion, velocity, track, faults: (await h.info()).faults };
  }, {shots,details:process.argv.includes('--details')});
  console.log(JSON.stringify({ main: view.head, ...report, problems }));
  write(path.join(out, 'probe.json'), JSON.stringify({ main: view.head, ...report, problems }, null, 2));
  if (report.velocity) {
    const [low, mid, high] = report.velocity;
    const height = low.spray && mid.spray && !high.spray && high.rippleRMS > 0 && low.rippleRMS > mid.rippleRMS && mid.rippleRMS > high.rippleRMS;
    if (!height || report.velocity.some(v => !(v.max < 0.01))) process.exitCode = 1;
  }
  if (problems.length || report.faults.length) process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  await browser.close();
  await server.close();
}
