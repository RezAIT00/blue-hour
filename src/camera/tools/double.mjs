// Do two loads read as one machine? No browser. Flies the bot, and for every hoist or platform that comes behind another one within sight looks how the two lie in the picture.
//   node src/camera/tools/double.mjs --seeds 24 --length 1500 --workers 3 [--from 1 --behind 3 --list 1]
// The front one is its load and the sling up to the hook, the rear one its load or its platform: without ropes and jibs. Lines of 1080.
import { fork } from 'node:child_process';
import { args, bundle, open } from '../../game/tools/bundle.mjs';

const FPS = 15, SIGHT = 62;
if (process.send) process.once('message', async ({ url, seeds, length, behind }) => {
  const m = await import(url), house = await open(m), { ctx } = house, lens = new m.PerspectiveCamera(50, 16 / 9, 0.05, 1000), own = Object.assign(Object.create(ctx), { camera: lens }), cam = m.createCamera(), rows = [];
  await cam.init(own);
  house.events.keep = false;
  house.forced.runs = behind;
  const poses = Array.from({ length: 24 }, () => new m.Matrix4()), v = new m.Vector3(), shape = m.newPlaced();
  const box = (h, time, z) => {
    const model = ctx.hazards.get(h.kind), b = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity }, r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    model.pose(h, time, poses);
    for (const s of model.shapes) if (model.parts[s.part] !== 'rope') { m.placeShape(s, poses[s.part], h.x, 0, z, shape); m.addTo(b, shape); }
    if (h.kind === 'hoist') b.y1 = Math.max(b.y1, b.y0 + 3.1); // the four legs of the sling, up to the hook
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.x1 : b.x0, i & 2 ? b.y1 : b.y0, i & 4 ? b.z1 : b.z0).project(lens); r.x0 = Math.min(r.x0, v.x * 960); r.x1 = Math.max(r.x1, v.x * 960); r.y0 = Math.min(r.y0, v.y * 540); r.y1 = Math.max(r.y1, v.y * 540); }
    return r;
  };
  for (const seed of seeds) {
    house.start(seed);
    ctx.interpolated.position.copy(ctx.courier.position); ctx.interpolated.distance = 0;
    const c = ctx.courier, all = new Map();
    let last = 0;
    while (c.distance < length && (ctx.run.phase === 'flying' || house.frame === 0)) {
      for (let i = 0; i < 120 / FPS; i++) house.step(house.bot());
      if (ctx.run.phase !== 'flying') break;
      ctx.interpolated.position.copy(c.position); ctx.interpolated.distance = c.distance;
      cam.render(own, { dt: 1 / 120, renderDt: house.time - last, time: house.time, frame: house.frame, alpha: 0 });
      last = house.time;
      lens.updateMatrixWorld();
      const tall = ctx.pieces.flatMap((p) => p.hazards).filter((h) => (h.kind === 'hoist' || h.kind === 'gondola') && h.at > c.distance && h.at < c.distance + 110);
      for (const a of tall) for (const b of tall) {
        const apart = b.at - a.at, tau = (a.at - c.distance) / Math.max(c.speed, 1);
        if (apart < 1.5 || apart > SIGHT || tau < 0.4 || tau > 4) continue;
        const A = box(a, house.time, c.position.z + c.distance - a.at), B = box(b, house.time, c.position.z + c.distance - b.at);
        const gap = Math.max(B.x0 - A.x1, A.x0 - B.x1, B.y0 - A.y1, A.y0 - B.y1), key = `${a.id}-${b.id}`;
        const r = all.get(key) ?? all.set(key, { seed, front: a.kind, rear: b.kind, at: a.at, apart, n: 0, into: 0, least: Infinity, now: null, y: b.y, x: b.x }).get(key);
        r.n++; if (gap < 4) r.into++; r.least = Math.min(r.least, gap);
        if (tau >= 0.9 && r.now === null | tau >= 0.9) r.now = gap;
      }
    }
    rows.push(...all.values());
  }
  process.send(rows, () => process.exit(0));
});
else {
  const count = Number(args.seeds ?? 24), first = Number(args.from ?? 1), workers = Math.min(4, Number(args.workers ?? 3), count), length = Number(args.length ?? 1500), url = await bundle('double', 'src/camera/tools/entry.mjs'), rows = [];
  await Promise.all(Array.from({ length: workers }, (_, w) => new Promise((ok, no) => {
    const child = fork(import.meta.filename, process.argv.slice(2), { windowsHide: true });
    child.on('message', (r) => rows.push(...r));
    child.on('exit', (code) => (code === 0 ? ok() : no(new Error(`worker ended with ${code}`))));
    child.send({ url, length, behind: Number(args.behind ?? 6), seeds: Array.from({ length: count }, (_, i) => first + i).filter((_, i) => i % workers === w) });
  })));
  const say = (name, list) => { if (list.length) console.log(`${name}: ${list.length} pairs, ${list.filter((r) => r.into).length} ever lie across each other, ${list.filter((r) => r.into / r.n > 0.25).length} for more than a quarter of the four seconds before the front one, ${list.filter((r) => r.now < 4).length} still 0.9 s before it`); };
  say(`in the lesson (${count} streets)`, rows.filter((r) => r.at < 170));
  for (const [f, b] of [['hoist', 'gondola'], ['hoist', 'hoist'], ['gondola', 'hoist'], ['gondola', 'gondola']]) say(`${b} behind ${f}`, rows.filter((r) => r.at >= 170 && r.front === f && r.rear === b));
  if (args.list) for (const r of rows.sort((a, b) => a.seed - b.seed || a.at - b.at).slice(0, 60)) console.log(`  seed ${r.seed} ${r.front} ${r.at.toFixed(0)}, ${r.rear} ${r.apart.toFixed(0)} m behind (x ${r.x.toFixed(1)} y ${r.y.toFixed(1)}): across ${r.into} of ${r.n}, least ${r.least.toFixed(0)}, at 0.9 s ${r.now?.toFixed(0)}`);
}
