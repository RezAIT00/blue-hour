import { Quaternion, Vector3 } from 'three';
import { Motion } from '../../src/courier/motion';
import { A, B, PER, S } from '../../src/courier/rig';
const names: string[] = []; for (const k in A) names[A[k as keyof typeof A]] = k; for (const k in S) { names[S[k as keyof typeof S]] = k + 'L'; names[S[k as keyof typeof S] + PER] = k + 'R'; }
const c: any = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3(), speed: 0, distance: 0, altitude: 0, mode: 'ready', modeTime: 0, thrust: 0, spool: 0.35, grounded: true, surface: 'asphalt', landsIn: null, hit: null }, m = new Motion();
const ctx: any = { courier: c, pieces: [], street: { ground: (_x: number, _z: number, o: any) => { o.height = 0; o.normal.set(0, 1, 0); o.surface = 'asphalt'; return true; } } };
let n = 1; m.reset(() => { n = (n * 16807) % 2147483647; return n / 2147483647; });
let vy = 0, landed = 0, left = 0; const evs: { t: number; what: string }[] = [], frames: { d: Float64Array; down: string; t: number; v: Float64Array; mode: string; run: number; hip: number }[] = [];
for (let i = 0; i < 24 * 120; i++) {
  const t = i / 120, dt = 1 / 120, burn = t > 1.5 && t % 4 < (Math.floor(t / 4) % 2 ? 0.45 : 0.7), ready = t < 0.5; c.speed = ready ? 0 : 11; c.thrust += ((burn ? 1 : 0) - c.thrust) * (1 - Math.exp(-dt * (burn ? 11 : 8))); c.distance += c.speed * dt; c.position.z -= c.speed * dt; vy += (27 * c.thrust - 15) * dt;
  let y = c.altitude + vy * dt; const was = c.grounded; if (y <= 0) { y = 0; vy = Math.max(0, vy); } if (y > 13) { y = 13; vy = Math.min(0, vy); }
  c.grounded = y <= 0.001 && !burn; c.altitude = y; c.position.y = y; c.velocity.set(0, vy, -c.speed); if (c.grounded && !was) { landed = t; evs.push({ t, what: 'land' }); } if (!c.grounded && was) { left = t; evs.push({ t, what: 'off' }); }
  c.landsIn = !c.grounded && vy < 0 ? (vy + Math.sqrt(vy * vy + 30 * y)) / 15 : null;
  const mode = ready ? 'ready' : c.grounded ? (t - landed < 0.18 ? 'land' : 'run') : t - left < 0.3 ? 'launch' : c.landsIn !== null && c.landsIn < 0.25 && !burn ? 'land' : burn || vy > 0 ? 'fly' : 'fall'; if (mode !== c.mode) { c.mode = mode; c.modeTime = 0; } c.modeTime += dt;
  m.step(ctx, dt, { contact() {}, lift() {} }); const v = new Float64Array(48); for (let k = 0; k < 48; k++) v[k] = (m.d[k]! - m.before[k]!) * 120; frames.push({ d: Float64Array.from(m.d), down: m.feet.map((f) => (f.down ? 'D' : '-')).join(''), t, v, mode, run: m.run, hip: m.pose.p[B.pelvis * 3 + 1]! - y });
}
// jump of a joint's speed within one step, worst joints; steady run as the yardstick
const worst = (from: number, to: number) => { const o: Record<string, [number, number]> = {}; for (let i = Math.max(1, Math.round(from * 120)); i < Math.min(frames.length, to * 120); i++) for (let k = 0; k < 48; k++) { const a = Math.abs(frames[i]!.v[k]! - frames[i - 1]!.v[k]!); if (a > (o[names[k]!]?.[0] ?? 0)) o[names[k]!] = [a, frames[i]!.t]; } return Object.entries(o).sort((a, b) => b[1][0] - a[1][0]).slice(0, 7).map(([k, [a, t]]) => `${k} ${a.toFixed(1)}@${t.toFixed(3)}`).join('  '); };
console.log('steady run', worst(1.0, 1.45));
for (const e of evs.slice(0, 8)) console.log(e.what, e.t.toFixed(3), '|', worst(e.t - 0.15, e.t + 0.02), '||', worst(e.t + 0.02, e.t + 0.4), '| hips', [-0.1, 0, 0.05, 0.1, 0.2].map((x) => (frames[Math.round((e.t + x) * 120)]?.hip ?? 0).toFixed(2)).join(' '));

if (process.env.DUMP) { const [a, b, ...ks] = process.env.DUMP.split(','); for (const f of frames) if (f.t >= +a! && f.t <= +b!) console.log(f.t.toFixed(3), f.mode, f.run.toFixed(2), f.down, ks.map((k) => k + ' ' + f.v[names.indexOf(k)]!.toFixed(1) + '/' + f.d[names.indexOf(k)]!.toFixed(2)).join('  ')); }
