// Does the lens ever jump? Its place across and against her height and metre, and its angles, from picture to picture at 60 a second, and how much that change changes. No browser.
//   node src/camera/tools/jolt.mjs [--seeds 20 --until 60 --aspect 1.7778 --workers 4 --worst 10 --steps 2 (1: 120 pictures a second, 4: 30)] [--inputs src/game/tools/film-g1.txt --verbose true]
import { fork } from 'node:child_process';
import fs from 'node:fs';
import { args, bundle, open } from '../../game/tools/bundle.mjs';

const DEG = 180 / Math.PI;
if (process.send) process.once('message', async ({ url, seeds, until, aspect, inputs, skill, steps }) => {
  const m = await import(url), house = await open(m), { ctx } = house, c = ctx.courier, rows = [];
  const lens = new m.PerspectiveCamera(50, aspect, 0.05, 1000), own = Object.assign(Object.create(ctx), { camera: lens }), module = m.createCamera(), v = new m.Vector3();
  await module.init(own);
  const keys = inputs ? inputs.trim().split(',').flatMap((p) => { const [n, k] = p.split(':'); return Array(Number(n)).fill(k.includes('B')); }) : null;
  for (const seed of seeds) {
    house.forced.runs = Number(args.behind ?? 6); house.start(seed);
    let a = null, b = null, i = 0;
    while (house.time < until && (ctx.run.phase === 'flying' || i === 0 || keys)) {
      for (let k = 0; k < steps; k++) house.step(keys ? keys[i++] ?? false : (i++, house.bot(skill)));
      if (ctx.run.phase === 'over') break;
      ctx.interpolated.position.copy(c.position); ctx.interpolated.distance = c.distance;
      module.render(own, { dt: 1 / 120, renderDt: steps / 120, time: house.time, frame: house.frame, alpha: 0 });
      lens.updateMatrixWorld();
      lens.getWorldDirection(v);
      const s = c.distance + c.position.z - lens.position.z, road = ctx.street.roadHeight(s);
      const now = { seed, t: house.time, d: c.distance, she: c.altitude, x: lens.position.x, h: lens.position.y - road, back: c.distance - s, yaw: Math.atan2(v.x, -v.z) * DEG, pitch: Math.asin(v.y) * DEG, fov: lens.fov, q: lens.quaternion.clone() };
      now.over = now.h - c.altitude;
      const head = v.copy(c.position).setY(c.position.y + 1.85).project(lens).y, boots = v.copy(c.position).project(lens).y;
      now.cut = Math.max(head - 1, -1 - boots) * 50;
      if (a) {
        now.dx = now.x - a.x; now.dh = now.h - a.h; now.dback = now.back - a.back; now.dyaw = now.yaw - a.yaw; now.dpitch = now.pitch - a.pitch;
        now.turn = now.q.angleTo(a.q) * DEG; now.droll = Math.sqrt(Math.max(0, now.turn ** 2 - (now.dyaw * Math.cos(now.pitch / DEG)) ** 2 - now.dpitch ** 2)); now.side = Math.hypot(now.dx, now.dback);
        if (b) { now.ddx = now.dx - a.dx; now.ddh = now.dh - a.dh; now.ddyaw = now.dyaw - a.dyaw; now.ddpitch = now.dpitch - a.dpitch; now.jolt = Math.hypot(now.ddyaw, now.ddpitch, now.droll - (a.droll ?? 0)); now.kick = Math.hypot(now.ddx, now.ddh); rows.push(now); }
      }
      b = a; a = now;
    }
  }
  process.send(rows, () => process.exit(0));
});
else {
  const count = args.inputs ? 1 : Number(args.seeds ?? 20), first = Number(args.seed ?? 1), workers = Math.min(4, Number(args.workers ?? 4), count), url = await bundle('jolt', 'src/camera/tools/entry.mjs'), rows = [];
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((ok, no) => {
    const child = fork(import.meta.filename, process.argv.slice(2), { windowsHide: true });
    child.on('message', (r) => rows.push(...r));
    child.on('exit', (code) => (code === 0 ? ok() : no(new Error(`worker ended with ${code}`))));
    child.send({ url, until: Number(args.until ?? 60), aspect: Number(args.aspect ?? 16 / 9), skill: Number(args.skill ?? 1), steps: Number(args.steps ?? 2), inputs: args.inputs ? fs.readFileSync(args.inputs, 'utf8') : null, seeds: Array.from({ length: count }, (_, i) => first + i).filter((_, i) => i % workers === w) });
  })));
  const say = (name, k, unit, f = 1) => {
    const list = rows.map((r) => Math.abs(r[k]) * f).sort((p, q) => p - q), at = (p) => list[Math.floor(p * (list.length - 1))].toFixed(2), worst = rows.reduce((p, q) => (Math.abs(q[k]) > Math.abs(p[k]) ? q : p));
    console.log(`${name.padEnd(34)} middle ${at(0.5)}, 99 of 100 ${at(0.99)}, 999 of 1000 ${at(0.999)}, most ${at(1)} ${unit}  (seed ${worst.seed}, ${worst.t.toFixed(2)} s, metre ${worst.d.toFixed(0)}, she ${worst.she.toFixed(1)} m up)`);
    return list.at(-1);
  };
  console.log(`${rows.length} pictures, ${count} runs`);
  const turn = say('turn in a picture', 'turn', 'degrees'), side = say('sideways or along in a picture', 'side', 'cm', 100);
  say('up or down in a picture', 'dh', 'cm', 100);
  say('of it left or right', 'dyaw', 'degrees'); say('of it up or down', 'dpitch', 'degrees'); say('of it rolling', 'droll', 'degrees');
  const jolt = say('the turn changes by', 'jolt', 'degrees'), kick = say('the way across or up changes by', 'kick', 'cm', 100);
  if (args.verbose) for (const r of rows.filter((r) => r.jolt > 0.25 || Math.abs(r.ddx) > 0.015).slice(0, 80)) console.log(`${r.seed} ${r.t.toFixed(3)} m ${r.d.toFixed(1)} she ${r.she.toFixed(2)} | x ${r.x.toFixed(3)} (${(100 * r.dx).toFixed(1)}) h ${r.h.toFixed(2)} (${(100 * r.dh).toFixed(1)}) back ${r.back.toFixed(2)} yaw ${r.yaw.toFixed(2)} (${r.dyaw.toFixed(2)}) pitch ${r.pitch.toFixed(2)} (${r.dpitch.toFixed(2)})`);
  const out = rows.filter((r) => r.cut > 0);
  console.log(`head or boots out of the picture in ${out.length} pictures, by ${Math.max(0, ...out.map((r) => r.cut)).toFixed(1)} % of its height at most`);
  // One line for each time, the worst picture of it.
  const times = [];
  for (const [i, r] of out.entries()) if (i === 0 || r.t - out[i - 1].t > 0.1 || r.seed !== out[i - 1].seed) times.push(r); else if (r.cut > times.at(-1).cut) times[times.length - 1] = r;
  for (const r of times.sort((a, b) => b.cut - a.cut).slice(0, 6)) console.log(`  seed ${r.seed} ${r.t.toFixed(2)} s, metre ${r.d.toFixed(0)}, she ${r.she.toFixed(1)}, lens ${r.h.toFixed(2)}, pitch ${r.pitch.toFixed(1)}, ${r.cut.toFixed(1)} %`);
  for (const [a, b] of [[0, 1], [1, 3], [3, 6], [6, 20]]) {
    const part = rows.filter((r) => r.she >= a && r.she < b), mid = (k) => part.map((r) => r[k]).sort((p, q) => p - q)[part.length >> 1]?.toFixed(2);
    console.log(`she ${a} to ${b} m up: lens middle x ${mid('x')}, ${mid('over')} above her boots, yaw ${mid('yaw')}, pitch ${mid('pitch')}`);
  }
  if (args.worst) { // the worst moments, one for every half second
    const seen = new Set();
    for (const r of [...rows].sort((p, q) => q.turn - p.turn)) {
      const at = `${r.seed} ${Math.round(r.t * 2)}`;
      if (seen.has(at) || seen.size >= Number(args.worst)) continue;
      seen.add(at);
      console.log(`  seed ${r.seed} ${r.t.toFixed(2)} s m ${r.d.toFixed(0)} she ${r.she.toFixed(2)} lens x ${r.x.toFixed(2)} (${(100 * r.dx).toFixed(1)}) h ${r.h.toFixed(2)} (${(100 * r.dh).toFixed(1)}) yaw ${r.yaw.toFixed(1)} (${r.dyaw.toFixed(2)}) pitch ${r.pitch.toFixed(1)} (${r.dpitch.toFixed(2)})`);
    }
  }
  process.exitCode = turn > 0.6 || side > 5 ? 1 : 0;
}
