// The small things she does, for posed.py: looks back after a delivery, starts at what nearly hit her, works her cold fingers. O4.
// npx esbuild art/courier/react.ts --bundle --platform=node --format=esm | node --input-type=module - > out/O4/work/react.json; cd art/courier; python posed.py ../../out/O4/work/react.json --out react
import { Quaternion, Vector3 } from 'three';
import type { GameContext } from '../../src/contracts';
import { Motion } from '../../src/courier/motion';
import { ANGLES, BONES, N } from '../../src/courier/rig';

const c = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3(), speed: 11, distance: 0, altitude: 3, mode: 'fly', modeTime: 0, burning: false, thrust: 0.35, spool: 0.6, grounded: false, surface: 'asphalt', landsIn: null, hit: null, wetness: 0 };
const ctx = { courier: c, pieces: [], street: { ground: (_x: number, _z: number, o: { height: number; normal: Vector3; surface: string }) => { o.height = 0; o.normal.set(0, 1, 0); o.surface = 'asphalt'; return true; } } } as unknown as GameContext;
const m = new Motion(), out: Array<{ name: string; g: number[]; p: number[]; ground?: number }> = []; let fast = 0;
const go = (seconds: number, name?: string) => {
  c.position.y = c.altitude; c.velocity.set(0, 0, -c.speed);
  for (let i = 0; i < Math.round(seconds * 120); i++) { c.distance += c.speed / 120; c.position.z -= c.speed / 120; m.step(ctx, 1 / 120, { contact() {}, lift() {} }); for (let a = 0; a < ANGLES - 7; a++) fast = Math.max(fast, Math.abs(m.d[a]! - m.before[a]!) * 120); }
  if (!name) return;
  const p = Array.from(m.pose.p); for (let i = 0; i < N; i++) { p[i * 3 + 2]! -= c.position.z; p[i * 3 + 1]! -= c.position.y; }
  out.push({ name, g: Array.from(m.pose.g), p, ground: -c.altitude });
};
const at = (x: number, y: number, z: number) => new Vector3(c.position.x + x, c.position.y + y, c.position.z + z), said: string[] = [], tell = (n: string) => { said.push(`${n} fastest joint ${fast.toFixed(1)} rad/s`); fast = 0; };
m.reset(() => 0.5); go(1.5); fast = 0;
m.delivered(at(4.4, 2, 1)); go(0.35, 'look back'); go(0.5, 'look back 2'); go(2); tell('look back');
m.missed(at(-0.5, -0.1, 0.2), 0.05); go(0.16, 'low left'); go(0.25, 'low left 2'); go(8); tell('start, low');
m.missed(at(0.3, 2.0, 0.2), 0.05); go(0.16, 'high right'); go(8); tell('start, high');
Object.assign(c, { mode: 'ready', speed: 0, altitude: 0, grounded: true, thrust: 0 }); m.reset(() => 0.5); go(0.5); fast = 0; go(6, 'stands'); go(1.6, 'cold'); go(0.7, 'cold 2'); go(4); tell('cold');
console.error(said.join('\n')); console.log(JSON.stringify({ bones: BONES, poses: out }));
