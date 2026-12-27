// Her bones in moments of real motion, for measuring the capsules against the mesh where it counts: npx esbuild art/courier/poses.ts --bundle --platform=node --format=esm | node --input-type=module - > out/O4/work/poses.json. O4.
import { Quaternion, Vector3 } from 'three';
import type { GameContext } from '../../src/contracts';
import { Motion } from '../../src/courier/motion';
import { BONES, N } from '../../src/courier/rig';

const c = { position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3(), speed: 11, distance: 0, altitude: 5, mode: 'fly', modeTime: 0, burning: false, thrust: 0, spool: 0.6, grounded: false, surface: 'asphalt', landsIn: null as number | null, hit: null as unknown, wetness: 0 };
const ctx = { courier: c, pieces: [], street: { ground: (_x: number, _z: number, o: { height: number; normal: Vector3; surface: string }) => { o.height = 0; o.normal.set(0, 1, 0); o.surface = 'asphalt'; return true; } } } as unknown as GameContext;
const m = new Motion(), out: Array<{ name: string; g: number[]; p: number[] }> = [];
const go = (name: string, seconds: number, set: Record<string, unknown>, vy = 0) => {
  Object.assign(c, set); c.position.y = c.altitude; c.velocity.set(0, vy, -c.speed);
  for (let i = 0; i < seconds * 120; i++) { c.distance += c.speed / 120; c.position.z -= c.speed / 120; if (c.hit) (c.hit as { time: number }).time += 1 / 120; m.step(ctx, 1 / 120, { contact() {}, lift() {} }); }
  const p = Array.from(m.pose.p); for (let i = 0; i < N; i++) { p[i * 3 + 2]! -= c.position.z; p[i * 3 + 1]! -= c.position.y; }
  out.push({ name, g: Array.from(m.pose.g), p });
};
m.reset(() => 0.5);
go('coast', 2, { mode: 'fly', thrust: 0.35 }); go('burn', 1.5, { thrust: 1, burning: true }, 5); go('fall', 1.2, { mode: 'fall', thrust: 0, burning: false }, -6);
for (let k = 0; k < 6; k++) go(`run ${k}`, k ? 0.079 : 1.5, { mode: 'run', altitude: 0, grounded: true });
go('kneel', 1.5, { mode: 'hit', speed: 0, hit: { normal: new Vector3(0, 0, 1), time: 0 } });
m.reset(() => 0.5); go('fly on', 1, { mode: 'fly', altitude: 3, grounded: false, thrust: 0.35, speed: 11, hit: null }); go('thrown', 0.6, { mode: 'hit', speed: 0, altitude: 3, grounded: false, hit: { normal: new Vector3(0, 0, 1), time: 0 } }); go('down', 1.5, { altitude: 0, grounded: true });
// Flight and running once more, closer together: here no capsule may reach far beyond her (trim.py).
m.reset(() => 0.5);
for (let k = 0; k < 5; k++) go(`way ${k}`, 0.31, { mode: 'fly', altitude: 5, grounded: false, speed: 11, hit: null, thrust: 0.35, burning: false }, 0);
for (let k = 0; k < 7; k++) go(`way up ${k}`, 0.17, { thrust: 1, burning: true }, 1.5 + k);
for (let k = 0; k < 7; k++) go(`way down ${k}`, 0.17, { mode: 'fall', thrust: 0, burning: false }, -1 - 1.2 * k);
for (let k = 0; k < 4; k++) go(`way land ${k}`, 0.09, { mode: 'fall', altitude: 1.4 - 0.4 * k, landsIn: 0.24 - 0.06 * k }, -6);
for (let k = 0; k < 12; k++) go(`way run ${k}`, k ? 0.053 : 0.9, { mode: 'run', altitude: 0, grounded: true, landsIn: null });
for (let k = 0; k < 4; k++) go(`way off ${k}`, 0.09, { mode: 'fly', altitude: 0.3 + 0.4 * k, grounded: false, thrust: 1, burning: true }, 3);
console.log(JSON.stringify({ bones: BONES, poses: out }));
