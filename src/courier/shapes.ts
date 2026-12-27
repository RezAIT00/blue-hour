import { Vector3 } from 'three';
import type { BodyCapsule, BodyPart } from '../contracts';
import file from './capsules.json';
import { type Pose, turn } from './rig';

type Six = readonly number[];
interface Fitted { part: string; bone: number; a: Six; b: Six; r: number; or?: ReadonlyArray<Six> }
const list = file as Fitted[];

/** Her body for whoever wants to meet it: several capsules for each part, fitted to the mesh by art/courier/capsules.py and trim.py. In flight and running none reaches more than 15 mm beyond her. */
export class Shapes {
  readonly body = list.map((c) => ({ part: c.part as BodyPart, a: new Vector3(), b: new Vector3(), radius: c.r })) satisfies BodyCapsule[];
  private readonly v = new Float64Array(3);
  private readonly arms = [this.index((n) => n === 'foreArmLeft' || n === 'handLeft'), this.index((n) => n === 'foreArmRight' || n === 'handRight')] as const;
  private readonly rest = [this.index((n) => core.test(n) || n === 'handRight'), this.index((n) => core.test(n))] as const;

  private index(is: (n: string) => boolean): number[] { return list.flatMap((c, i) => (is(c.part) ? [i] : [])); }
  /** Which of the three machines she wears. Those of the pack are other ones then, as many and in the same order. */
  machine = 0;

  place(pose: Pose): void {
    const { p, g } = pose, { v, machine } = this;
    for (let i = 0; i < list.length; i++) {
      const c = list[i]!, o = this.body[i]!, k = c.bone * 3, other = machine > 0 ? c.or?.[machine - 1] : undefined, a = other ?? c.a, b = other ?? c.b, j = other ? 3 : 0;
      o.radius = other ? other[6]! : c.r;
      turn(v, 0, g, c.bone * 4, a[0]!, a[1]!, a[2]!);
      o.a.set(p[k]! + v[0]!, p[k + 1]! + v[1]!, p[k + 2]! + v[2]!);
      turn(v, 0, g, c.bone * 4, b[j]!, b[j + 1]!, b[j + 2]!);
      o.b.set(p[k]! + v[0]!, p[k + 1]! + v[1]!, p[k + 2]! + v[2]!);
    }
  }
  /** Lowest point of her in this pose, world. */
  low(pose: Pose): number {
    this.place(pose);
    let low = Infinity;
    for (const b of this.body) low = Math.min(low, Math.min(b.a.y, b.b.y) - b.radius);
    return low;
  }
  /** How deep forearm and hand of one side are in trunk, machine, parcel and thighs, metres. */
  inside(q: number): number {
    let deep = 0;
    for (const i of this.arms[q]!) for (const j of this.rest[q]!) deep = Math.max(deep, -apart(this.body[i]!, this.body[j]!));
    return deep;
  }
  /** Arms stay out of her own body: pushed away at once, let back slowly. */
  part(push: Float64Array, dt: number): void {
    for (let q = 0; q < 2; q++) {
      const deep = this.inside(q);
      push[q] = Math.min(0.9, deep > 0 ? push[q]! + Math.min(deep * 1.6, dt * 9) : push[q]! * (1 - dt * 1.2));
    }
  }
}
const core = /^(pelvis|parcel|pack|chest|thigh)/;

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Metres between two capsules, below 0 when they are in each other. */
export function apart(p: BodyCapsule, q: BodyCapsule): number {
  const ux = p.b.x - p.a.x, uy = p.b.y - p.a.y, uz = p.b.z - p.a.z, vx = q.b.x - q.a.x, vy = q.b.y - q.a.y, vz = q.b.z - q.a.z, wx = p.a.x - q.a.x, wy = p.a.y - q.a.y, wz = p.a.z - q.a.z;
  const a = Math.max(ux * ux + uy * uy + uz * uz, 1e-9), e = Math.max(vx * vx + vy * vy + vz * vz, 1e-9), b = ux * vx + uy * vy + uz * vz, c = ux * wx + uy * wy + uz * wz, f = vx * wx + vy * wy + vz * wz, n = a * e - b * b;
  let s = n > 1e-12 ? clamp((b * f - c * e) / n) : 0;
  const t = clamp((b * s + f) / e);
  s = clamp((b * t - c) / a);
  const x = wx + ux * s - vx * t, y = wy + uy * s - vy * t, z = wz + uz * s - vz * t;
  return Math.sqrt(x * x + y * y + z * z) - p.radius - q.radius; // Math.hypot leaves garbage
}
