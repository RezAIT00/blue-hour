// Does the player see the throw? For each delivery: how long are the parcel in the air and the tray hidden behind her, how large is she, where in the picture is the window. No browser.
//   node src/camera/tools/throw.mjs [--seeds 12 --until 60 --aspect 1.7778] [--inputs src/game/tools/film-g1.txt --verbose true]
import fs from 'node:fs';
import { args, bundle, open } from '../../game/tools/bundle.mjs';
const m = await import(await bundle('throw', 'src/camera/tools/entry.mjs')), house = await open(m), { ctx } = house, c = ctx.courier, body = ctx.courierVisual.body;
const lens = new m.PerspectiveCamera(50, Number(args.aspect ?? 16 / 9), 0.05, 1000), own = Object.assign(Object.create(ctx), { camera: lens }), module = m.createCamera(), v = new m.Vector3(), tray = new m.Vector3(), parcel = new m.Vector3(), from = new m.Vector3();
await module.init(own);
const keys = args.inputs ? fs.readFileSync(args.inputs, 'utf8').trim().split(',').flatMap((p) => { const [n, k] = p.split(':'); return Array(Number(n)).fill(k.includes('B')); }) : null;
const LET_GO = 0.14, all = [], until = Number(args.until ?? 60);
/** Distance between the line lens-point and the middle line of a limb. */
const between = (p, q, a, b) => {
  const d1 = q.clone().sub(p), d2 = b.clone().sub(a), r = p.clone().sub(a), A = d1.dot(d1), E = d2.dot(d2), F = d2.dot(r), C = d1.dot(r), B = d1.dot(d2), den = A * E - B * B;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0, t = E > 1e-9 ? (B * s + F) / E : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -C / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - C) / A)); }
  return p.clone().addScaledVector(d1, s).distanceTo(a.clone().addScaledVector(d2, t));
};
const hidden = (p) => { for (const b of body) if (between(lens.position, p, b.a, b.b) < b.radius) return true; return false; };
const spot = (p) => { v.copy(p).project(lens); return [(v.x + 1) / 2, (1 - v.y) / 2]; };
for (let seed = Number(args.seed ?? 1), end = seed + Number(args.inputs ? 1 : args.seeds ?? 12); seed < end; seed++) {
  house.forced.runs = Number(args.behind ?? 6); house.start(seed); house.events.log.length = 0;
  let i = 0, now = null; const watch = new Map();
  while (house.time < until && ctx.run.phase !== 'over') {
    for (let k = 0; k < 2; k++) house.step(keys ? keys[i++] ?? false : house.bot());
    ctx.interpolated.position.copy(c.position); ctx.interpolated.distance = c.distance;
    module.render(own, { dt: 1 / 120, renderDt: 1 / 60, time: house.time, frame: house.frame, alpha: 0 });
    lens.updateMatrixWorld();
    const thrown = house.events.log.findLast((e) => e.type === 'parcelThrown');
    for (const p of ctx.pieces) for (const d of p.deliveries) {
      const left = d.at - c.distance;
      if (d.hatch.side !== 'right' || left > 22 || left < 1.5) continue;
      if (!watch.has(d.id)) { watch.set(d.id, { seed, id: d.id, at: d.at, rows: [] }); all.push(watch.get(d.id)); }
      const w = watch.get(d.id), h = d.hatch, road = ctx.street.roadHeight(d.at);
      tray.set(h.x - 0.29, h.y - h.height / 2 + 0.2 + road, c.position.z - left);
      const row = { t: house.time, state: d.state, tray: hidden(tray), window: spot(tray), she: spot(v.set(c.position.x, c.position.y + 1, c.position.z).clone()) };
      const mine = thrown && thrown.data.delivery === d.id;
      if (mine) {
        w.thrown = thrown.time;
        const u = (house.time - thrown.time - LET_GO) / (thrown.data.seconds - LET_GO), T = thrown.data.seconds - LET_GO;
        if (u >= 0 && !w.from) w.from = [c.distance + 0.52, c.position.y + 1.52];
        if (u >= 0 && u <= 1) {
          from.set(c.position.x + 0.54, w.from[1], c.position.z + c.distance - w.from[0]);
          parcel.lerpVectors(from, tray, u); parcel.y += 0.5 * 9.81 * T * T * u * (1 - u);
          row.parcel = hidden(parcel); row.u = u;
        }
      }
      if (d.state === 'done' && !w.done) w.done = house.time;
      w.rows.push(row);
    }
  }
}
const good = all.filter((w) => w.done && w.thrown), mid = (a, p = 0.5) => a.toSorted((x, y) => x - y)[Math.floor(p * (a.length - 1))];
const table = good.map((w) => {
  const fly = w.rows.filter((r) => r.parcel !== undefined), before = w.rows.filter((r) => r.t > w.thrown - 1 && r.t < w.thrown), last = w.rows.findLast((r) => r.t <= w.done + 0.01);
  return { seed: w.seed, done: w.done, parcel: fly.filter((r) => r.parcel).length / 60, tray: fly.filter((r) => r.tray).length / 60, long: fly.length / 60, lost: w.done - (w.rows.findLast((r) => r.window[0] > 0.02 && r.window[0] < 0.98)?.t ?? w.thrown - 9), before: before.filter((r) => r.tray).length / 60, x: last.window[0], y: last.window[1], she: last.she[0], rows: fly };
});
if (args.verbose) for (const t of table) console.log(`${t.seed} ${t.done.toFixed(2)} s: parcel hidden ${t.parcel.toFixed(2)} of ${t.long.toFixed(2)} s, tray ${t.tray.toFixed(2)}, tray in the second before ${t.before.toFixed(2)}; at the end window at ${t.x.toFixed(2)}, ${t.y.toFixed(2)}, she ${t.she.toFixed(2)}  ${t.rows.map((r) => (r.parcel ? (r.tray ? '#' : 'p') : r.tray ? 't' : '.')).join('')}`);
const say = (name, k) => console.log(`${name}: middle ${mid(table.map((t) => t[k])).toFixed(2)}, 90 of 100 ${mid(table.map((t) => t[k]), 0.9).toFixed(2)}, most ${mid(table.map((t) => t[k]), 1).toFixed(2)}`);
console.log(`${table.length} throws, ${all.length} addresses on the right`);
say('parcel hidden by her, s', 'parcel'); say('tray hidden during the throw, s', 'tray'); say('tray hidden in the second before, s', 'before'); say('window has left the picture before the parcel is there, s', 'lost'); say('window across at the end', 'x'); say('she across at the end', 'she');
console.log(`window out of the picture at the end: ${table.filter((t) => t.x > 0.97 || t.y < 0.03 || t.y > 0.97).length}`);
