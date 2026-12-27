// When does each hazard become readable? No browser. For both cameras over the same runs.
//   node src/camera/tools/readable.mjs --seeds 40 --length 3000 --workers 4 [--from 1] [--json out/O5/g0/readable.json --detail 1 --until 20]
// Readable: the whole thing is in the picture with 1 % to spare, at least 9 tenths of its front is not hidden (by her, or by a nearer hazard), and one metre of height there
// is at least 26 of 1080 lines. Counted backwards from the meeting: `from` is the first moment since which it stays so, `until` the moment it is no longer whole.
import { fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { args, bundle, open } from '../../game/tools/bundle.mjs';

const LINES = Number(args.lines ?? 26), EDGE = 0.98, FREE = 0.9, FPS = 30;
const RIGS = String(args.rigs ?? 'shoulder,kerb').split(',');
if (process.send) process.once('message', async ({ url, seeds, length, detail }) => {
  const m = await import(url), house = await open(m), { ctx } = house;
  const cameras = [];
  house.forced.runs = Number(args.behind ?? 6); // the first six flights have streets of their own
  for (const name of RIGS) {
    const lens = new m.PerspectiveCamera(50, Number(args.aspect ?? 16 / 9), 0.05, 1000), own = Object.assign(Object.create(ctx), { camera: lens }), module = m.createCamera();
    await module.init(own);
    module.use(name);
    cameras.push({ name, lens, own, module, all: new Map(), lensLeast: Infinity, where: '' });
  }
  const try_ = m.newFlight(), rows = [], poses = Array.from({ length: 24 }, () => new m.Matrix4()), v = new m.Vector3(), shape = m.newPlaced(), limb = m.newPlaced();
  const lenses = Object.fromEntries(RIGS.map((r) => [r, { least: Infinity, where: '', size: [], place: [], wall: Infinity, wallAt: '' }]));
  // The fixed things: lamp posts, stoops, parked cars. Where along the street each stands, so that only the near ones are measured.
  const fixed = new Map(), I = new m.Matrix4();
  const things = (p) => {
    let list = fixed.get(p);
    if (!list) { if (fixed.size > 40) fixed.clear(); fixed.set(p, (list = ctx.street.solids(p).map((s) => { m.placeShape(s, I, 0, 0, 0, shape); return { s, at: p.startDistance - shape.mz, reach: shape.reach }; }))); }
    return list;
  };
  const bounds = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 };
  for (const seed of seeds) {
    house.start(seed);
    ctx.interpolated.position.copy(ctx.courier.position); ctx.interpolated.distance = 0;
    const c = ctx.courier;
    let last = 0;
    while (c.distance < length && ctx.run.phase === 'flying' || house.frame === 0) {
      for (let i = 0; i < 120 / FPS; i++) house.step(house.bot());
      if (ctx.run.phase !== 'flying') break;
      ctx.interpolated.position.copy(c.position); ctx.interpolated.distance = c.distance;
      const time = house.time, f = { dt: 1 / 120, renderDt: time - last, time, frame: house.frame, alpha: 0 };
      last = time;
      const seen = [];
      for (const p of ctx.pieces) for (const h of p.hazards) if (h.at > c.distance - 10 && h.at < c.distance + 75) {
        const model = ctx.hazards.get(h.kind), z = c.position.z + c.distance - h.at;
        model.pose(h, time, poses);
        Object.assign(bounds, { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity });
        const shapes = model.shapes.map((s) => { const q = m.newPlaced(); m.placeShape(s, poses[s.part], h.x, 0, z, q); if (s.kind === 'box' || s.radius > 0.05) m.addTo(bounds, q); return q; });
        seen.push({ h, shapes, b: { ...bounds }, tau: (h.at - (bounds.z1 - z) - 0.3 - c.distance) / Math.max(c.speed, 1) });
      }
      const body = ctx.courierVisual.body.map((b) => { const q = m.newPlaced(); Object.assign(q, { kind: 1, x: b.a.x, y: b.a.y, z: b.a.z, ex: b.b.x, ey: b.b.y, ez: b.b.z, radius: b.radius }); return q; });
      for (const cam of cameras) {
        cam.module.render(cam.own, f);
        cam.lens.updateMatrixWorld();
        const eye = cam.lens.position, lens = lenses[cam.name];
        v.set(c.position.x, c.position.y + 1.8, c.position.z).project(cam.lens); const head = v.y;
        v.set(c.position.x, c.position.y, c.position.z).project(cam.lens); lens.size.push((head - v.y) / 2);
        v.set(c.position.x, c.position.y + 1, c.position.z).project(cam.lens); lens.place.push((v.x + 1) / 2);
        const eyeAt = c.distance + c.position.z - eye.z;
        for (const p of ctx.pieces) if (p.startDistance < eyeAt + 30 && p.startDistance + p.length > eyeAt - 30) for (const t of things(p)) if (Math.abs(t.at - eyeAt) < t.reach + 2) {
          m.placeShape(t.s, p.entry, 0, 0, 0, shape);
          const g = m.gap(eye.x, eye.y, eye.z, eye.x, eye.y, eye.z, 0, shape);
          if (g < lens.wall) { lens.wall = g; lens.wallAt = `seed ${seed} at ${eyeAt.toFixed(1)} m (${p.block ?? p.crossing} ${(eyeAt - p.startDistance).toFixed(1)}), a ${t.s.kind} of ${t.s.surface}, lens x ${eye.x.toFixed(1)} h ${eye.y.toFixed(1)}, she ${c.altitude.toFixed(1)}`; }
        }
        for (const { h, shapes, b, tau } of seen) {
          for (const s of shapes) { const g = m.gap(eye.x, eye.y, eye.z, eye.x, eye.y, eye.z, 0, s); if (g < lens.least) { lens.least = g; lens.where = `seed ${seed} at ${c.distance.toFixed(0)} m, ${h.kind} ${h.id}, lens x ${eye.x.toFixed(1)} h ${eye.y.toFixed(1)}, she ${c.altitude.toFixed(1)}`; } }
          if (tau < 0) continue;
          let whole = true, side = '';
          for (let i = 0; i < 8 && whole; i++) {
            v.set(i & 1 ? b.x1 : b.x0, i & 2 ? b.y1 : b.y0, i & 4 ? b.z1 : b.z0);
            const ahead = eye.z - v.z;
            v.project(cam.lens);
            whole = ahead > 0.1 && Math.abs(v.x) < EDGE && Math.abs(v.y) < EDGE;
            if (!whole) side = v.x <= -EDGE ? 'left' : v.x >= EDGE ? 'right' : v.y >= EDGE ? 'above' : 'below';
          }
          const far = Math.hypot(eye.z - b.z1, eye.x), lines = 540 / Math.tan((cam.lens.fov * Math.PI) / 360) / far;
          let free = 0, points = 0;
          if (whole && lines >= LINES) for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) {
            const x = b.x0 + ((b.x1 - b.x0) * (i + 0.5)) / 5, y = b.y0 + ((b.y1 - b.y0) * (k + 0.5)) / 5, z = b.z1;
            points++;
            const hides = (q) => m.gap(eye.x, eye.y, eye.z, x, y, z, 0, q) < 0;
            if (!body.some(hides) && !seen.some((o) => o.h.at < h.at - 1 && o.h.at > c.distance - 9 && o.shapes.some(hides))) free++;
          }
          // The edge she has to clear: is it in the picture and free, all the way from 1.4 to 0.9 s before?
          const lost = (y) => {
            const why = {};
            let n = 0;
            for (let i = 0; i < 9; i++) {
              const x = Math.max(-1.6, b.x0) + ((Math.min(1.6, b.x1) - Math.max(-1.6, b.x0)) * (i + 0.5)) / 9, hides = (q) => m.gap(eye.x, eye.y, eye.z, x, y, b.z1, 0, q) < 0;
              v.set(x, y, b.z1).project(cam.lens);
              const by = v.x <= -1 ? 'left of the picture' : v.x >= 1 ? 'right of the picture' : v.y >= 1 ? 'above the picture' : v.y <= -1 ? 'below the picture' : body.some(hides) ? 'behind her' : seen.find((o) => o.h.at < h.at - 1 && o.h.at > c.distance - 9 && o.shapes.some(hides))?.h.kind;
              if (by) why[by] = (why[by] ?? 0) + 1; else n++;
            }
            return n >= 7 ? '' : JSON.stringify(why);
          };
          const good = points > 0 && free / points >= FREE;
          let r = cam.all.get(h.id);
          if (!r) cam.all.set(h.id, (r = { seed, id: h.id, kind: h.kind, at: h.at, from: 0, until: 0, open: false, longest: 0, off: null, why: '', near: '', top: '', bottom: '', lostAt: null }));
          // 0.9 s before: how much of its front does she herself hide, of all of it, and of the four metres she could meet? A sign on the wall goes on behind her to the wall.
          if (tau >= 0.9) {
            const covered = (x0, x1) => { let n = 0; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) if (body.some((q) => m.gap(eye.x, eye.y, eye.z, x0 + ((x1 - x0) * (i + 0.5)) / 5, b.y0 + ((Math.min(b.y1, b.y0 + 4) - b.y0) * (k + 0.5)) / 5, b.z1, 0, q) < 0)) n++; return n / 25; };
            if (tau < 0.9 + 2 / FPS) { r.byHer = covered(b.x0, b.x1); r.byHerWay = covered(Math.max(-2, b.x0), Math.min(2, b.x1)); }
          }
          if (tau >= 0.9 && tau <= 1.4) {
            // Could she get as far as this edge at all in the time that is left, with the button held or let go from now on? And does another one stand between her and it?
            Object.assign(try_, m.newFlight(), { distance: c.distance, y: c.altitude, v: c.velocity.y, speed: c.speed, thrust: c.thrust, spool: 1, grounded: c.grounded });
            const above = c.altitude + 0.9 < (b.y0 + Math.min(b.y1, b.y0 + 4)) / 2;
            for (let t = 0; t < tau; t += 1 / 60) m.stepFlight(try_, above, 1 / 60, m.TURBINES[0]);
            const near = (above ? try_.y + 1.85 > b.y0 - 0.5 : try_.y < Math.min(b.y1, b.y0 + 4) + 0.5) && !seen.some((o) => o.h !== h && Math.abs(o.h.at - h.at) < 3 && ctx.hazards.get(o.h.kind).effect === 'solid' && (above ? o.b.y0 < b.y0 && o.b.y1 > c.altitude : o.b.y1 > b.y1 && o.b.y0 < c.altitude + 1.85));
            if (near && !r.near && lost(above ? b.y0 : Math.min(b.y1, b.y0 + 4))) r.near = lost(above ? b.y0 : Math.min(b.y1, b.y0 + 4));
            r.top ||= lost(Math.min(b.y1, b.y0 + 4)); r.bottom ||= lost(b.y0); if (r.top || r.bottom) r.lostAt ??= +tau.toFixed(2); }
          // The longest unbroken look, and when it ended.
          if (good) { if (!r.open) { r.open = true; r.begin = tau; } if (r.begin - tau >= r.longest) { r.longest = r.begin - tau; r.from = r.begin; r.until = tau; } }
          else { if (r.open && tau > 0.9) r.why = !whole ? `out of the picture, ${side}` : 'hidden'; r.open = false; }
          if (args.debug && tau < 1.6 && tau > 0.8 && !good && cam.name === 'shoulder' && !r.said) { r.said = 1; const y0 = v.set(0, b.y0, b.z1).project(cam.lens).toArray(), y1 = v.set(0, b.y1, b.z1).project(cam.lens).toArray(); console.log(h.kind, 'tau', tau.toFixed(2), 'she', c.altitude.toFixed(1), 'lens', eye.y.toFixed(1), eye.x.toFixed(1), 'whole', whole, 'free', free, 'bottom', y0.map((n) => n.toFixed(2)).join(), 'top', y1.map((n) => n.toFixed(2)).join(), 'fov', cam.lens.fov.toFixed(0)); }
          if (tau < 1.2 && r.off === null) {
            // Somebody who only compares heights in the picture: by how many metres is he wrong about her height there?
            const near = Math.hypot(eye.z - c.position.z, eye.x);
            r.off = Math.abs((c.altitude + 1 - eye.y) * (far / near - 1));
            r.speed = c.speed; r.h = c.altitude;
          }
          if (tau < 0.06 || !r.met) { r.time = time; r.metre = c.distance; if (tau < 0.06) { r.met = true; r.over = c.altitude + 0.9 > (b.y0 + Math.min(b.y1, b.y0 + 4)) / 2; } }
        }
      }
    }
    for (const cam of cameras) { for (const r of cam.all.values()) if (r.met && r.off !== null) rows.push({ rig: cam.name, ...r }); cam.all.clear(); }
  }
  process.send({ rows, lenses }, () => process.exit(0));
});
else {
  const count = Number(args.seeds ?? 40), first = Number(args.from ?? 1), workers = Math.min(4, Number(args.workers ?? 4), count), began = Date.now(), url = await bundle('readable', 'src/camera/tools/entry.mjs');
  const parts = [];
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((ok, no) => {
    const child = fork(import.meta.filename, process.argv.slice(2), { windowsHide: true });
    child.on('message', (x) => parts.push(x));
    child.on('exit', (code) => (code === 0 ? ok() : no(new Error(`worker ended with ${code}`))));
    child.send({ url, length: Number(args.length ?? 3000), seeds: Array.from({ length: count }, (_, i) => first + i).filter((_, i) => i % workers === w) });
  })));
  const all = parts.flatMap((p) => p.rows), at = (list, p) => list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(p * list.length))] ?? NaN;
  for (const rig of RIGS) {
    const lens = parts.map((p) => p.lenses[rig]).sort((a, b) => a.least - b.least)[0];
    const size = parts.flatMap((p) => p.lenses[rig].size), place = parts.flatMap((p) => p.lenses[rig].place), pc = (n) => (100 * n).toFixed(0);
    console.log(`\n${rig}: she fills ${pc(at(size, 0.5))} % of the height (${pc(at(size, 0.05))} to ${pc(at(size, 0.95))}) at ${pc(at(place, 0.5))} % of the width (${pc(at(place, 0.05))} to ${pc(at(place, 0.95))}), nearest the lens came to a hazard ${lens.least.toFixed(2)} m (${lens.where})`);
    const wall = parts.map((p) => p.lenses[rig]).sort((a, b) => a.wall - b.wall)[0];
    console.log(`  nearest to anything fixed ${wall.wall.toFixed(2)} m (${wall.wallAt})`);
    for (const [name, low, high] of [['9 to 11 m/s', 0, 11], ['11 to 15', 11, 15], ['15 to 18', 15, 19]]) {
      const r = all.filter((x) => x.rig === rig && x.speed >= low && x.speed < high);
      if (!r.length) continue;
      const late = r.filter((x) => x.from < 0.9 || x.until > 0.9), from = r.map((x) => x.from), off = r.map((x) => x.off);
      console.log(`  ${name.padEnd(12)} ${String(r.length).padStart(5)} hazards: readable from ${at(from, 0.5).toFixed(2)} s before (5 of 100 later than ${at(from, 0.05).toFixed(2)}, the last ${at(from, 0).toFixed(2)}), stays so until ${at(r.map((x) => x.until), 0.5).toFixed(2)}, 95 of 100 ${at(r.map((x) => x.until), 0.95).toFixed(2)}; whole and free at 0.9 s: all but ${late.length}; the edge she must clear hidden or cut between 1.4 and 0.9 s: ${r.filter((x) => x.over ? x.top : x.bottom).length}; of those she could still touch: ${r.filter((x) => x.near).length}; heights misread by ${at(off, 0.5).toFixed(1)} m, 95 of 100 ${at(off, 0.95).toFixed(1)}`);
      console.log(`     she herself hides more than a tenth of it 0.9 s before: ${r.filter((x) => x.byHer > 0.1).length}, of its part within 2 m of her line: ${r.filter((x) => x.byHerWay > 0.1).length}`);
      const why = {};
      for (const x of late) { const k = `${x.kind} ${x.why || 'late'}`; why[k] = (why[k] ?? 0) + 1; }
      if (late.length) console.log(`     ${JSON.stringify(why)}  e.g. seed ${late[0].seed} at ${late[0].at.toFixed(0)} m, ${late[0].kind}, from ${late[0].from.toFixed(2)} until ${late[0].until.toFixed(2)}, she ${late[0].h.toFixed(1)}`);
    }
  }
  for (const x of all) if (x.over ? x.top : x.bottom) console.log(`  edge lost: ${x.rig} seed ${x.seed} at ${x.at.toFixed(0)} m, ${x.kind} she passes ${x.over ? 'over' : 'under'}, she ${x.h.toFixed(1)} m up, ${x.lostAt} s before: ${x.over ? x.top : x.bottom}${x.near ? ', in her reach' : ', out of her reach'}`);
  if (args.json) {
    const rows = all.filter((r) => !args.until || r.time < Number(args.until)).sort((a, b) => a.seed - b.seed || a.at - b.at).map(({ rig, seed, id, kind, at, from, until, off, speed, time, h, over, top, bottom, lostAt, why }) => ({ camera: rig, seed, hazard: id, kind, metre: +at.toFixed(1), meets: +time.toFixed(2), speed: +speed.toFixed(1), herHeight: +h.toFixed(1), readableFrom: +from.toFixed(2), readableUntil: +until.toFixed(2), heightMisread: +off.toFixed(2), passes: over ? 'over' : 'under', edgeSeenAt09: !(over ? top : bottom), edgeLost: over ? top : bottom, lostAt, why }));
    fs.mkdirSync(path.dirname(path.resolve(args.json)), { recursive: true });
    fs.writeFileSync(path.resolve(args.json), JSON.stringify(rows, null, 1));
  }
  console.log(`\n${((Date.now() - began) / 1000).toFixed(1)} s`);
}
