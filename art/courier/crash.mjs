// Lets the real game run her into things, without a picture and without the queue, and looks at her body afterwards. O4.
// node art/courier/crash.mjs [--from 1] [--hits 80] [--show seed,seed] -> numbers, and out/O4/work/crash.json with her bones at chosen moments: python posed.py ../../out/O4/work/crash.json --out crash
import fs from 'node:fs';
import path from 'node:path';
import { house as open, m } from './headless.mjs'; // set up as the engine is: with S4's hazards and the seeded chance, else it is another street and another fall (O4.md, Mind)
const root = path.resolve(import.meta.dirname, '../..'), arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
let motion; const step = m.Motion.prototype.step; m.Motion.prototype.step = function (...a) { motion = this; return step.apply(this, a); };
const house = await open(), { ctx } = house, c = ctx.courier, body = ctx.courierVisual.body;
const TIMES = [0, .05, .12, .25, .45, .8, 1.3], hits = Number(arg('hits', 60)), show = arg('show', '').split(',').filter(Boolean).map(Number), poses = [], rows = [], box = Array.from({ length: 24 }, () => ctx.pieces[0]?.entry.clone()), s = m.newPlaced();
const lowest = () => { let l = 9, p = ''; for (const b of body) { const y = Math.min(b.a.y, b.b.y) - b.radius; if (y < l) { l = y; p = b.part; } } return [l - ctx.street.roadHeight(c.distance), p]; };
const from = Number(arg('from', 1)); // `--from 31 --hits 60`: a part, so that several can run side by side
for (let seed = from; seed <= hits; seed++) {
  if (show.length && !show.includes(seed)) continue;
  house.start(seed); box.forEach((b, i) => { if (!b) box[i] = ctx.pieces[0].entry.clone(); });
  const keys = [], feet = seed % 4 === 0, blind = 30 + (seed * 37) % 160, r = { seed, deep: 0, into: 0, jerk: 0, top: 0 }, was = new Float64Array(motion.d.length); let n = 0, k = 0, before = null;
  while (c.mode !== 'down' && house.time < 400 || (n && n < 1.8 * 120)) {
    const b = ctx.run.phase !== 'over' && !(feet && c.distance > blind) && house.bot(c.distance < blind ? 1 : 0); if (keys.at(-1)?.[1] === b) keys.at(-1)[0]++; else keys.push([1, b]); house.step(b); if (!c.hit || ctx.run.phase !== 'over') { was.set(motion.d); continue; }
    if (!n) { r.time = house.time; const e = house.events.log.findLast((x) => x.type === 'hit').data; Object.assign(r, { kind: e.kind, part: e.part, speed: e.speed, up: c.altitude, n: [e.normal.x, e.normal.y, e.normal.z], p: [e.position.x - c.position.x, e.position.y - c.position.y, e.position.z - c.position.z] }); }
    let v = 0; for (let i = 0; i < 48; i++) v = Math.max(v, Math.abs(motion.d[i] - was[i]) * 120); was.set(motion.d); r.top = Math.max(r.top, v);
    const [low, part] = lowest(); if (low < r.deep) { r.deep = low; r.with = part; r.when = n / 120; }
    for (const p of ctx.pieces) for (const h of p.hazards) if (Math.abs(h.at - c.distance) < 6) { const d = ctx.hazards.get(h.kind); if (!d || d.effect !== 'solid') continue; d.pose(h, house.time, box); for (const q of d.shapes) { m.placeShape(q, box[q.part], h.x, ctx.street.roadHeight(h.at), c.position.z + c.distance - h.at, s); for (const b of body) { const g = m.gap(b.a.x, b.a.y, b.a.z, b.b.x, b.b.y, b.b.z, b.radius, s); if (g < r.into) { r.into = g; r.inWith = b.part; r.inWhen = n / 120; r.inPart = q.surface ?? q.kind; } } } }
    if (k < TIMES.length && n >= Math.round(TIMES[k] * 120)) { if (show.length) poses.push(take(`${r.kind} ${r.part} ${TIMES[k]}`, r)); k++; }
    n++; if (c.mode === 'down' && r.rest === undefined) r.rest = n / 120;
  }
  if (!r.kind) continue; [r.float, r.on] = lowest(); r.stood = motion.stood; r.keys = keys.map(([n, b]) => `${n}:${b ? 'B' : ''}`).join(); r.last = Math.max(...Array.from(motion.d, (d, i) => Math.abs(d - motion.before[i]) * 120)); if (show.length) poses.push(take(`${r.kind} ${r.part} rest`, r)); rows.push(r);
}
function take(name, r) { const g = Array.from(motion.pose.g), p = Array.from(motion.pose.p); for (let i = 0; i < m.N; i++) { p[i * 3] -= c.position.x; p[i * 3 + 1] -= c.position.y; p[i * 3 + 2] -= c.position.z; } return { name, g, p, seed: r.seed, ground: ctx.street.roadHeight(c.distance) - c.position.y }; }
const f = (v, n = 1) => v.toFixed(n), cm = (v) => f(v * 100);
for (const r of rows) if (show.length || process.argv.includes('--all') || r.into < -.03 || r.deep < -.01 || r.top > 25) console.log(`${String(r.seed).padStart(3)} ${r.kind.padEnd(12)} ${r.part.padEnd(13)} ${f(r.speed)} m/s ${f(r.up)} m up n ${r.n.map((x) => f(x)).join(' ')} at ${r.p.map((x) => f(x, 2)).join(' ')} ${r.stood ? 'on her feet' : 'in the air'}: ${cm(r.deep)} cm in the road (${r.with ?? '-'} ${f(r.when ?? 0, 2)} s), ${cm(r.into)} in it (${r.inWith ?? '-'} ${f(r.inWhen ?? 0, 2)} s ${r.inPart ?? ''}), rest ${f(r.rest ?? 9)} s, then ${cm(r.float)} cm over it (${r.on}), top ${f(r.top, 0)} rad/s, last ${f(r.last, 2)}`);
const worst = (k, w = Math.min) => rows.reduce((a, b) => (w(a[k], b[k]) === b[k] ? b : a));
const kinds = Map.groupBy(rows, (r) => r.kind); console.log([...kinds].map(([k, v]) => `${k} ${v.length}`).join(', ')); console.log(`${rows.length} hits, ${rows.filter((r) => r.stood).length} on her feet. In the road ${cm(worst('deep').deep)} cm (seed ${worst('deep').seed}, ${worst('deep').with}), in a thing ${cm(worst('into').into)} (seed ${worst('into').seed}, ${worst('into').inWith}), at rest over the road ${cm(worst('float', Math.max).float)} (seed ${worst('float', Math.max).seed}), fastest joint ${f(worst('top', Math.max).top, 0)} rad/s (seed ${worst('top', Math.max).seed}), still moving ${f(worst('last', Math.max).last, 2)} rad/s`);
if (arg('jobs')) fs.writeFileSync(arg('jobs'), JSON.stringify(rows.map((r) => ({ name: `crash${r.seed}`, cam: 'crash', seed: r.seed, inputs: r.keys, at: +(r.time - .1).toFixed(3), frames: 54, scale: .8, fps: 30 })), null, 1)); // the same crashes for session.mjs
if (poses.length) fs.writeFileSync(path.join(root, 'out/O4/work/crash.json'), JSON.stringify({ bones: m.BONES, poses }));
