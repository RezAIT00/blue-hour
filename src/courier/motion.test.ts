import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CourierMode, GameContext } from '../contracts';
import { Motion } from './motion';
import { ANKLE_HEIGHT, B, BALL_HEIGHT, Pose, S, at, turn } from './rig';
import { Shapes } from './shapes';

/** A street with a slope and the plain flight of the stand-in: enough to see her feet, arms and joints. */
function fly(seconds: number, pace: (t: number) => number, button: (t: number) => boolean, look: (m: Motion, c: ReturnType<typeof state>, t: number, height: (z: number) => number, body: Shapes) => void) {
  const c = state(), m = new Motion(), rise = 0.012, height = (z: number) => -z * rise, body = new Shapes(), contacts: Array<{ t: number; foot: string; force: number }> = [];
  let n = 1;
  const ctx = { courier: c, pieces: [], street: { ground: (_x: number, z: number, o: { height: number; normal: Vector3; surface: string }) => { o.height = height(z); o.normal.set(0, 1, 0); o.surface = 'asphalt'; return true; } } } as unknown as GameContext;
  m.reset(() => { n = (n * 16807) % 2147483647; return n / 2147483647; });
  let vy = 0, landed = 0, left = 0;
  for (let i = 0; i < seconds * 120; i++) {
    const t = i / 120, dt = 1 / 120, burn = button(t), ready = t < 0.5;
    c.speed = ready ? 0 : pace(t);
    c.thrust += ((burn ? 1 : 0) - c.thrust) * (1 - Math.exp(-dt * (burn ? 11 : 8)));
    c.distance += c.speed * dt; c.position.z -= c.speed * dt;
    vy += (27 * c.thrust - 15) * dt;
    let y = c.altitude + vy * dt; const was = c.grounded;
    if (y <= 0) { y = 0; vy = Math.max(0, vy); }
    if (y > 13) { y = 13; vy = Math.min(0, vy); }
    c.grounded = y <= 0.001 && !burn; c.altitude = y; c.position.y = height(c.position.z) + y; c.velocity.set(0, vy, -c.speed);
    if (c.grounded && !was) landed = t; if (!c.grounded && was) left = t;
    c.landsIn = !c.grounded && vy < 0 ? (vy + Math.sqrt(vy * vy + 30 * y)) / 15 : null;
    const mode: CourierMode = ready ? 'ready' : c.grounded ? (t - landed < 0.18 ? 'land' : 'run') : t - left < 0.3 ? 'launch' : c.landsIn !== null && c.landsIn < 0.25 && !burn ? 'land' : burn || vy > 0 ? 'fly' : 'fall';
    if (mode !== c.mode) { c.mode = mode; c.modeTime = 0; } c.modeTime += dt;
    m.step(ctx, dt, { contact: (foot, _p, _n, _s, force) => contacts.push({ t, foot, force }), lift() {} });
    body.place(m.pose); body.part(m.push, dt);
    look(m, c, t, height, body);
  }
  return { m, contacts };
}
const state = () => ({ position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3(), speed: 0, distance: 0, altitude: 0, mode: 'ready' as CourierMode, modeTime: 0, burning: false, thrust: 0, spool: 0.35, grounded: true, surface: 'asphalt', landsIn: null as number | null, hit: null, wetness: 0 });
const say = (globalThis as { process?: { env: Record<string, string> } }).process?.env['O4_SAY'] ? console.log : () => {};
const v = new Float64Array(3);
/** Heights of ball, heel and toe tip over the ground under each. */
const soles = (p: Pose, q: number, h: (z: number) => number): number[] => {
  const f = B.foot[q]! * 3, t = B.toe[q]! * 3, out = [p.p[t + 1]! - BALL_HEIGHT - h(p.p[t + 2]!)];
  turn(v, 0, p.g, B.foot[q]! * 4, 0, -ANKLE_HEIGHT, 0.062); out.push(p.p[f + 1]! + v[1]! - h(p.p[f + 2]! + v[2]!));
  turn(v, 0, p.g, B.toe[q]! * 4, 0, -BALL_HEIGHT, -0.075); out.push(p.p[t + 1]! + v[1]! - h(p.p[t + 2]! + v[2]!));
  return out;
};
describe('Wren', () => {
  for (const speed of [9, 13, 18]) it(`runs at ${speed} m/s on planted feet`, () => {
    let low = 0, jump = 0, slip = 0, down = 0, at0 = '', spread = 0; void spread;
    const { m, contacts } = fly(8, (t) => Math.min(speed, 3 + 14 * (t - 0.5)), () => false, (m, c, t, h) => {
      for (let q = 0; q < 2; q++) { const y = soles(m.pose, q, h), k = Math.min(...y); if (k < low) { low = k; at0 = `${t.toFixed(2)} ${c.mode} ${m.feet[q]!.down ? 'planted' : 'swings'} ball heel tip ${y.map((x) => (x * 100).toFixed(1))}`; } if (t > 2 && m.feet[q]!.down) down++; if (t > 2) spread = Math.max(spread, Math.abs(m.d[at(q, S.TF)]!)); if (t > 2) { slip = Math.max(slip, m.feet[q]!.slip); for (const k of [S.TF, S.KN]) jump = Math.max(jump, Math.abs(m.d[at(q, k)]! - m.before[at(q, k)]!) * 120); } }
    });
    say(`run ${speed}: slip mean ${m.slipCm.toFixed(2)} cm, worst ${(slip * 100).toFixed(2)}, deepest sole ${(low * 100).toFixed(1)} cm, steps/s ${(contacts.filter((x) => x.t > 2).length / 6).toFixed(2)}, fastest joint ${jump.toFixed(0)} rad/s, each contact ${((down / contacts.filter((x) => x.t > 2).length) * 1000 / 120).toFixed(0)} ms = ${((down / contacts.filter((x) => x.t > 2).length) / 120 * speed).toFixed(2)} m, low at ${at0}`);
    expect(slip).toBeLessThan(0.03);
    expect(low).toBeGreaterThan(-0.02);
    expect(contacts.length).toBeGreaterThan(20);
  });
  it('lands on a foot that reaches for the ground and runs on', () => {
    let low = 0, jump = 0, worst = '', slip = 0, deep = 0, where = '', kinkAt = '';
    const button = (t: number) => t > 1.5 && t % 3 < 1.0;
    const { m, contacts } = fly(24, () => 11, button, (m, c, t, h, body) => {
      if (t < 1) return;
      const u = `${t.toFixed(2)} ${c.mode} run ${m.run.toFixed(2)}`;
      for (let q = 0; q < 2; q++) {
        const y = Math.min(...soles(m.pose, q, h)); if (y < low) { low = y; worst = u; }
        slip = Math.max(slip, m.feet[q]!.slip);
      }
      for (let i = 0; i < 48; i++) { const r = Math.abs(m.d[i]! - m.before[i]!) * 120; if (r > jump) { jump = r; kinkAt = `joint ${i} ${u}`; } }
      if (t > 1.5) for (let q = 0; q < 2; q++) { const g = body.inside(q); if (g > deep) { deep = g; where = `${q ? 'right' : 'left'} ${u}`; } }
    });
    say(`landing: deepest sole ${(low * 100).toFixed(1)} cm (${worst}), slip mean ${m.slipCm.toFixed(2)}, worst ${(slip * 100).toFixed(2)} cm, fastest joint ${jump.toFixed(0)} rad/s (${kinkAt}), arm in body ${(deep * 100).toFixed(1)} cm (${where}), steps ${contacts.length}`);
    expect(slip).toBeLessThan(0.03);
    expect(low).toBeGreaterThan(-0.02);
  });
  it('sinks onto her knees behind what she ran into, on the road and upright', () => {
    const c: Omit<ReturnType<typeof state>, 'hit'> & { hit: unknown } = state(), m = new Motion(), body = new Shapes(), rows: string[] = [];
    const ctx = { courier: c, pieces: [], street: { ground: (_x: number, _z: number, o: { height: number; normal: Vector3; surface: string }) => { o.height = 0; o.normal.set(0, 1, 0); o.surface = 'asphalt'; return true; } } } as unknown as GameContext;
    m.reset(() => 0.5);
    let low = 9, ahead = 9, deepest = 9, hover = -9;
    for (let i = 0; i < 480; i++) {
      const t = i / 120, hit = t >= 2;
      c.mode = hit ? 'hit' : 'run'; c.grounded = true; c.speed = hit ? 0 : 11; c.distance += c.speed / 120; c.position.z -= c.speed / 120; c.velocity.set(0, 0, -c.speed);
      c.hit = hit ? { normal: new Vector3(0, 0, 1), time: t - 2 } : null;
      m.step(ctx, 1 / 120, { contact() {}, lift() {} }); body.place(m.pose); body.part(m.push, 1 / 120);
      if (!hit) continue;
      low = 9; let who = '', front = ''; ahead = 9;
      for (const k of body.body) { const y = Math.min(k.a.y, k.b.y) - k.radius, z = Math.min(k.a.z, k.b.z) - k.radius - c.position.z; if (y < low) { low = y; who = k.part; } if (y > 0.3 && z < ahead) { ahead = z; front = k.part; } }
      deepest = Math.min(deepest, low); hover = Math.max(hover, low);
      if (i % 24 === 0) rows.push(`${(t - 2).toFixed(1)}s ${who} ${(low * 100).toFixed(1)} cm, front ${front} ${(ahead * 100).toFixed(0)} cm`);
    }
    say(rows.join('\n'), `deepest ${(deepest * 100).toFixed(1)} cm, highest ${(hover * 100).toFixed(1)} cm`);
    expect(low).toBeGreaterThan(-0.03);
    expect(low).toBeLessThan(0.03);
    expect(deepest).toBeGreaterThan(-0.06);
    expect(hover).toBeLessThan(0.04);
  });
  it('takes the parcel from her hip, throws it on call and goes back to flying, all without a jump', () => {
    const c = state(), m = new Motion(), body = new Shapes(), address = { id: 1, at: 60, state: 'open', hatch: { at: 60, x: 8, y: 5.9, width: 1, height: 1.2 } }, rows: string[] = [];
    const ctx = { courier: c, pieces: [{ deliveries: [address] }], street: { ground: () => false } } as unknown as GameContext;
    m.reset(() => 0.5); c.grounded = false; c.altitude = 5; c.position.y = 5; c.mode = 'fly'; c.speed = 11; c.thrust = 0.4;
    let jump = 0, deep = 0, called = -1, took = -1, reach = 0, hand0: number[] | null = null, fast = 0; const hand = new Vector3(), was = new Vector3();
    for (let i = 0; i < 960; i++) {
      const t = i / 120; c.distance += 11 / 120; c.position.z -= 11 / 120; c.velocity.set(0, 0, -11);
      const left = 60 - c.distance;
      if (called < 0 && left < 4.5 + 11 * 0.85) { called = t; address.state = 'done'; m.letGo(); }
      m.step(ctx, 1 / 120, { contact() {}, lift() {} }); body.place(m.pose); body.part(m.push, 1 / 120);
      turn(v, 0, m.pose.g, B.hand[1] * 4, 0, -0.08, 0); hand.set(m.pose.p[B.hand[1] * 3]! + v[0]!, m.pose.p[B.hand[1] * 3 + 1]! + v[1]! - 5, m.pose.p[B.hand[1] * 3 + 2]! + v[2]! - c.position.z);
      if (t > 1) { for (let k = 0; k < 48; k++) jump = Math.max(jump, Math.abs(m.d[k]! - m.before[k]!) * 120); deep = Math.max(deep, body.inside(1)); fast = Math.max(fast, hand.distanceTo(was) * 120); }
      was.copy(hand);
      if (took < 0 && m.held > 0.99) { took = t; reach = Math.hypot(hand.x + 0.22, hand.y - 1.0, hand.z + 0.2); }
      if (called >= 0 && !hand0 && m.seen === 0) hand0 = [t - called, hand.x, hand.y, hand.z];
      if (t > 3 && t < 6 && i % 6 === 0) rows.push(`${(t - Math.max(called, 0)).toFixed(2)} hand ${hand.x.toFixed(2)} ${hand.y.toFixed(2)} ${hand.z.toFixed(2)} held ${m.held.toFixed(1)} seen ${m.seen.toFixed(1)}`);
    }
    say(rows.join('\n'), `took it ${(called - took).toFixed(2)} s before the call, hand ${(reach * 100).toFixed(0)} cm from the hook, let go ${hand0?.map((x) => x.toFixed(2)).join(' ')}, fastest joint ${jump.toFixed(0)} rad/s, hand ${fast.toFixed(1)} m/s, arm in body ${(deep * 100).toFixed(1)} cm`);
    expect(took).toBeGreaterThan(0); expect(took).toBeLessThan(called);
    expect(hand0![0]).toBeGreaterThan(0.12); expect(hand0![0]).toBeLessThan(0.16);
    expect(hand0![1]).toBeGreaterThan(0.3); expect(m.seen).toBe(1); expect(m.held).toBe(0);
    expect(jump).toBeLessThan(40); expect(deep).toBeLessThan(0.05);
  });
});
