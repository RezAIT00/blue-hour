// Her skeleton: 47 joint angles in, the place and turn of every bone out. No three.js in here, no allocation per step.
import rig from './rig.json';

export const BONES = rig.bones.map((b) => b.name);
export const N = BONES.length;
export const PARENT = Int16Array.from(rig.bones, (b) => b.parent);
export const OFF = Float64Array.from(rig.bones.flatMap((b) => b.offset));
export const bone = (name: string): number => { const i = BONES.indexOf(name); if (i < 0) throw new Error(`no bone ${name}`); return i; };

/**
 * Angles in radians. Reference: she stands, arms and legs hang straight, palms to the thighs. Forward and outward are positive on both sides;
 * leaning forward is NEGATIVE pitch (P, S, H), as a turn about +x. P pelvis, S spine, H head: X Y Z place, P pitch, R roll, W yaw.
 */
export const A = { PX: 0, PY: 1, PZ: 2, PP: 3, PR: 4, PW: 5, SP: 6, SR: 7, SW: 8, HP: 9, HR: 10, HW: 11 } as const;
/** For each side, `side * PER` further on: clavicle up and forward, arm away / forward / twist, elbow, pronation, wrist forward / away, thigh away / forward / twist, knee, foot up, foot roll, toe, grip, foot yaw. */
export const S = { CU: 12, CF: 13, AA: 14, AF: 15, AT: 16, EL: 17, PN: 18, WF: 19, WA: 20, TA: 21, TF: 22, TT: 23, KN: 24, FP: 25, FR: 26, TO: 27, GR: 28, FY: 29 } as const;
export const PER = 18, X = 12 + PER * 2;
/** Both nozzles stand eight degrees outwards, or the flame goes through her calf (S4 measured it over 16 flights, 27 Dec 07:20: 35,498 lit moments through a leg before, 18 with this). */
const OUT = 0.14;
/** What is not her: both nozzles on their ball joints, needle of the gauge, parcel on its hook. */
export const M = { NX: X, NZ: X + 2, NEEDLE: X + 4, BX: X + 5, BZ: X + 6 } as const;
export const ANGLES = X + 7;
export type Side01 = 0 | 1; // 0 left, 1 right
export const at = (s: number, k: number): number => k + s * PER;

const two = (n: string) => [bone(`${n}L`), bone(`${n}R`)] as const;
export const B = {
  pelvis: bone('pelvis'), spine1: bone('spine1'), spine2: bone('spine2'), chest: bone('chest'), neck: bone('neck'), head: bone('head'), pack: bone('pack'), needle: bone('needle'), parcel: bone('parcel'),
  clav: two('clav'), uarm: two('uarm'), uarmT: two('uarmT'), farm: two('farm'), farmT: two('farmT'), hand: two('hand'), thigh: two('thigh'), thighT: two('thighT'), calf: two('calf'), foot: two('foot'), toe: two('toe'), nozzle: two('nozzle'),
};
const FINGERS = (['thumb', 'index', 'middle', 'ring', 'pinky'] as const).map((f) => [1, 2, 3].map((k) => two(`${f}${k}`)));
export const THIGH = -OFF[B.calf[0] * 3 + 1]!, SHIN = -OFF[B.foot[0] * 3 + 1]!;
/** From the ankle to the ball joint, and how high both stand over the ground in her boots. */
export const BALL = { down: -OFF[B.toe[0] * 3 + 1]!, ahead: -OFF[B.toe[0] * 3 + 2]! };
export const HIP_HEIGHT = OFF[B.pelvis * 3 + 1]! + OFF[B.thigh[0] * 3 + 1]!, ANKLE_HEIGHT = HIP_HEIGHT - THIGH - SHIN, BALL_HEIGHT = ANKLE_HEIGHT - BALL.down;

/** Rz(z) Rx(x) Ry(y) as a quaternion. */
export function zxy(q: Float64Array, i: number, z: number, x: number, y: number): void {
  const cz = Math.cos(z / 2), sz = Math.sin(z / 2), cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2);
  const a = cz * sx, b = sz * sx, c = sz * cx, w = cz * cx;
  q[i] = a * cy - c * sy; q[i + 1] = w * sy + b * cy; q[i + 2] = a * sy + c * cy; q[i + 3] = w * cy - b * sy;
}
/** o = a * b */
export function mul(o: Float64Array, oi: number, a: Float64Array, ai: number, b: Float64Array, bi: number): void {
  const ax = a[ai]!, ay = a[ai + 1]!, az = a[ai + 2]!, aw = a[ai + 3]!, bx = b[bi]!, by = b[bi + 1]!, bz = b[bi + 2]!, bw = b[bi + 3]!;
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = conjugate(a) * b */
export function mulInverse(o: Float64Array, oi: number, a: Float64Array, ai: number, b: Float64Array, bi: number): void {
  const ax = -a[ai]!, ay = -a[ai + 1]!, az = -a[ai + 2]!, aw = a[ai + 3]!, bx = b[bi]!, by = b[bi + 1]!, bz = b[bi + 2]!, bw = b[bi + 3]!;
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
/** o = q turned v. `o` may be `v`. */
export function turn(o: Float64Array, oi: number, q: Float64Array, qi: number, x: number, y: number, z: number): void {
  const a = q[qi]!, b = q[qi + 1]!, c = q[qi + 2]!, w = q[qi + 3]!, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[oi] = x + w * tx + b * tz - c * ty; o[oi + 1] = y + w * ty + c * tx - a * tz; o[oi + 2] = z + w * tz + a * ty - b * tx;
}

export class Pose {
  /** Turn of each bone against its parent. */
  readonly q = new Float64Array(N * 4);
  /** Place of the pelvis against the root. */
  readonly lift = new Float64Array(3);
  /** World turn and place of each bone, after `solve`. */
  readonly g = new Float64Array(N * 4);
  readonly p = new Float64Array(N * 3);

  constructor() { for (let i = 0; i < N; i++) this.q[i * 4 + 3] = 1; }
  copy(o: Pose): void { this.q.set(o.q); this.lift.set(o.lift); this.g.set(o.g); this.p.set(o.p); }

  set(d: Float64Array): void {
    const { q } = this;
    this.lift[0] = d[A.PX]!; this.lift[1] = d[A.PY]!; this.lift[2] = d[A.PZ]!;
    zxy(q, B.pelvis * 4, d[A.PR]!, d[A.PP]!, d[A.PW]!);
    zxy(q, B.spine1 * 4, d[A.SR]! * 0.3, d[A.SP]! * 0.3, d[A.SW]! * 0.2);
    zxy(q, B.spine2 * 4, d[A.SR]! * 0.35, d[A.SP]! * 0.35, d[A.SW]! * 0.3);
    zxy(q, B.chest * 4, d[A.SR]! * 0.35, d[A.SP]! * 0.35, d[A.SW]! * 0.5);
    zxy(q, B.neck * 4, d[A.HR]! * 0.4, d[A.HP]! * 0.45, d[A.HW]! * 0.4);
    zxy(q, B.head * 4, d[A.HR]! * 0.6, d[A.HP]! * 0.55, d[A.HW]! * 0.6);
    zxy(q, B.needle * 4, d[M.NEEDLE]!, 0, 0);
    zxy(q, B.parcel * 4, d[M.BZ]!, d[M.BX]!, 0);
    for (let s = 0; s < 2; s++) {
      zxy(q, B.nozzle[s]! * 4, d[M.NZ + s]! + (s ? OUT : -OUT), d[M.NX + s]!, 0);
      const o = s ? 1 : -1, k = s * PER, twist = -o * d[k + S.AT]!, hip = -o * d[k + S.TT]!, curl = d[k + S.GR]!;
      zxy(q, B.clav[s]! * 4, o * d[k + S.CU]!, 0, o * d[k + S.CF]!);
      zxy(q, B.uarm[s]! * 4, o * d[k + S.AA]!, d[k + S.AF]!, twist);
      zxy(q, B.uarmT[s]! * 4, 0, 0, -0.75 * twist);
      zxy(q, B.farm[s]! * 4, 0, d[k + S.EL]!, 0);
      zxy(q, B.farmT[s]! * 4, 0, 0, o * d[k + S.PN]! * 0.55);
      // Pronation first, then the wrist.
      zxy(q, B.hand[s]! * 4, 0, 0, o * d[k + S.PN]!);
      zxy(tmp, 0, o * d[k + S.WA]!, d[k + S.WF]!, 0);
      mul(q, B.hand[s]! * 4, q, B.hand[s]! * 4, tmp, 0);
      zxy(q, B.thigh[s]! * 4, o * d[k + S.TA]!, d[k + S.TF]!, hip);
      zxy(q, B.thighT[s]! * 4, 0, 0, -0.75 * hip);
      zxy(q, B.calf[s]! * 4, 0, -d[k + S.KN]!, 0);
      zxy(q, B.foot[s]! * 4, d[k + S.FR]!, d[k + S.FP]!, d[k + S.FY]!);
      zxy(q, B.toe[s]! * 4, 0, d[k + S.TO]!, 0);
      for (let f = 1; f < 5; f++) {
        const c = -o * curl * (1 + f * 0.05);
        zxy(q, FINGERS[f]![0]![s]! * 4, c * 0.95, (2.4 - f) * 0.05 * (1 - curl), 0);
        zxy(q, FINGERS[f]![1]![s]! * 4, c * 1.25, 0, 0);
        zxy(q, FINGERS[f]![2]![s]! * 4, c * 0.8, 0, 0);
      }
      zxy(q, FINGERS[0]![0]![s]! * 4, -o * curl * 0.35, curl * 0.25, o * curl * 0.5);
      zxy(q, FINGERS[0]![1]![s]! * 4, -o * curl * 0.4, 0, o * curl * 0.35);
      zxy(q, FINGERS[0]![2]![s]! * 4, -o * curl * 0.6, 0, 0);
    }
  }

  /** World places from the root at (x, y, z), turned by the quaternion `r`. Bones before `from` are taken as they are. */
  solve(x: number, y: number, z: number, r: Float64Array, from = 0): void {
    const { q, g, p, lift } = this;
    for (let i = from; i < N; i++) {
      const a = PARENT[i]!, i3 = i * 3, i4 = i * 4;
      if (a < 0) { p[0] = x; p[1] = y; p[2] = z; g.set(r, 0); continue; }
      const e = i === B.pelvis;
      turn(p, i3, g, a * 4, OFF[i3]! + (e ? lift[0]! : 0), OFF[i3 + 1]! + (e ? lift[1]! : 0), OFF[i3 + 2]! + (e ? lift[2]! : 0));
      p[i3] = p[i3]! + p[a * 3]!; p[i3 + 1] = p[i3 + 1]! + p[a * 3 + 1]!; p[i3 + 2] = p[i3 + 2]! + p[a * 3 + 2]!;
      mul(g, i4, g, a * 4, q, i4);
    }
  }
}
const tmp = new Float64Array(8), leg = new Float64Array(3);

/**
 * Bends hip and knee so that the ankle comes to (x, y, z), world. Needs `pose.solve` to be right down to the pelvis. Keeps the twist of the thigh.
 * Returns how far the ankle stays away from it, metres, because the leg is too short.
 */
export function reach(pose: Pose, d: Float64Array, s: number, x: number, y: number, z: number): number {
  const h = B.thigh[s]! * 3, o = s ? 1 : -1, k = s * PER, { g, p } = pose, pi = B.pelvis * 4;
  // Hip in the world, then the way to the ankle in the space of the pelvis.
  turn(leg, 0, g, pi, OFF[h]!, OFF[h + 1]!, OFF[h + 2]!);
  const wx = x - p[B.pelvis * 3]! - leg[0]!, wy = y - p[B.pelvis * 3 + 1]! - leg[1]!, wz = z - p[B.pelvis * 3 + 2]! - leg[2]!;
  tmp[4] = -g[pi]!; tmp[5] = -g[pi + 1]!; tmp[6] = -g[pi + 2]!; tmp[7] = g[pi + 3]!;
  turn(leg, 0, tmp, 4, wx, wy, wz);
  const far = Math.hypot(leg[0]!, leg[1]!, leg[2]!), most = (THIGH + SHIN) * 0.9985, len = Math.min(most, Math.max(0.3, far)), e = len / Math.max(far, 1e-6);
  const tx = leg[0]! * e, ty = leg[1]! * e, tz = leg[2]! * e;
  const knee = Math.acos(Math.max(-1, Math.min(1, (len * len - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN))));
  const ly = -THIGH - SHIN * Math.cos(knee), lz0 = SHIN * Math.sin(knee), hip = -o * d[k + S.TT]!, lx = lz0 * Math.sin(hip), lz = lz0 * Math.cos(hip);
  const y1 = -Math.sqrt(Math.max(1e-9, tx * tx + ty * ty - lx * lx));
  let flex = Math.atan2(tz, y1) - Math.atan2(lz, ly), away = Math.atan2(ty, tx) - Math.atan2(y1, lx);
  if (flex > Math.PI) flex -= 2 * Math.PI; else if (flex < -Math.PI) flex += 2 * Math.PI;
  if (away > Math.PI) away -= 2 * Math.PI; else if (away < -Math.PI) away += 2 * Math.PI;
  d[k + S.TF] = flex; d[k + S.TA] = o * away; d[k + S.KN] = knee;
  return far - len;
}
