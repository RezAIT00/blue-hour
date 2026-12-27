/**
 * Distances between the capsules of her body and the solid shapes of the contract, and the sweep that lets nothing slip through between two steps.
 * No allocation. Owner: O5. The camera uses the same functions to keep the lens out of things.
 */
import type { HazardModel, HazardSpec, SolidShape } from '../contracts';
import { Matrix4 } from 'three';

/** A shape where it stands in the world. */
export interface Placed {
  kind: 0 | 1 | 2; // box, capsule, sphere
  x: number; y: number; z: number;
  /** Second end of a capsule. */
  ex: number; ey: number; ez: number;
  /** Axes of a box, unit length, and its half sizes without the rounding. */
  readonly axes: Float64Array;
  hx: number; hy: number; hz: number;
  radius: number;
  /** Sphere around all of it. */
  reach: number;
  mx: number; my: number; mz: number;
  shape: SolidShape | null;
}
export const newPlaced = (): Placed => ({ kind: 0, x: 0, y: 0, z: 0, ex: 0, ey: 0, ez: 0, axes: new Float64Array(9), hx: 0, hy: 0, hz: 0, radius: 0, reach: 0, mx: 0, my: 0, mz: 0, shape: null });

/** Puts `shape` into the world: `m` moves its part, `x y z` is added. */
export function placeShape(shape: SolidShape, m: Matrix4, x: number, y: number, z: number, out: Placed): void {
  const e = m.elements, { a, b, turn } = shape;
  out.shape = shape;
  out.x = e[0]! * a.x + e[4]! * a.y + e[8]! * a.z + e[12]! + x;
  out.y = e[1]! * a.x + e[5]! * a.y + e[9]! * a.z + e[13]! + y;
  out.z = e[2]! * a.x + e[6]! * a.y + e[10]! * a.z + e[14]! + z;
  out.radius = shape.radius;
  if (shape.kind === 'sphere') {
    out.kind = 2;
    out.mx = out.x; out.my = out.y; out.mz = out.z;
    out.reach = shape.radius;
    return;
  }
  if (shape.kind === 'capsule') {
    out.kind = 1;
    out.ex = e[0]! * b.x + e[4]! * b.y + e[8]! * b.z + e[12]! + x;
    out.ey = e[1]! * b.x + e[5]! * b.y + e[9]! * b.z + e[13]! + y;
    out.ez = e[2]! * b.x + e[6]! * b.y + e[10]! * b.z + e[14]! + z;
    out.mx = (out.x + out.ex) / 2; out.my = (out.y + out.ey) / 2; out.mz = (out.z + out.ez) / 2;
    out.reach = Math.sqrt((out.ex - out.x) ** 2 + (out.ey - out.y) ** 2 + (out.ez - out.z) ** 2) / 2 + shape.radius;
    return;
  }
  out.kind = 0;
  const { axes } = out, qx = turn?.x ?? 0, qy = turn?.y ?? 0, qz = turn?.z ?? 0, qw = turn?.w ?? 1;
  for (let i = 0; i < 3; i++) {
    // Axis i of the box, turned, then moved with the part. A scale of the part scales the half size along it.
    const ax = i === 0 ? 1 - 2 * (qy * qy + qz * qz) : i === 1 ? 2 * (qx * qy - qz * qw) : 2 * (qx * qz + qy * qw);
    const ay = i === 0 ? 2 * (qx * qy + qz * qw) : i === 1 ? 1 - 2 * (qx * qx + qz * qz) : 2 * (qy * qz - qx * qw);
    const az = i === 0 ? 2 * (qx * qz - qy * qw) : i === 1 ? 2 * (qy * qz + qx * qw) : 1 - 2 * (qx * qx + qy * qy);
    const wx = e[0]! * ax + e[4]! * ay + e[8]! * az, wy = e[1]! * ax + e[5]! * ay + e[9]! * az, wz = e[2]! * ax + e[6]! * ay + e[10]! * az;
    const n = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1e-9;
    axes[i * 3] = wx / n; axes[i * 3 + 1] = wy / n; axes[i * 3 + 2] = wz / n;
    const half = Math.max(0, (i === 0 ? b.x : i === 1 ? b.y : b.z) * n - shape.radius);
    if (i === 0) out.hx = half; else if (i === 1) out.hy = half; else out.hz = half;
  }
  out.mx = out.x; out.my = out.y; out.mz = out.z;
  out.reach = Math.sqrt(out.hx * out.hx + out.hy * out.hy + out.hz * out.hz) + shape.radius;
}

/** Whether (x, y, z) is longer than `r`. Math.hypot makes garbage. */
export const far = (x: number, y: number, z: number, r: number): boolean => x * x + y * y + z * z > r * r;

/** Answer of `gap`: out of the shape towards the capsule, and the point on the shape. */
export const touch = { nx: 0, ny: 0, nz: 0, px: 0, py: 0, pz: 0 };
const clamp = (v: number, h: number) => (v < -h ? -h : v > h ? h : v);

/** Metres between a capsule and a shape, negative when they overlap. Fills `touch`. */
export function gap(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, s: Placed): number {
  if (s.kind === 0) return gapBox(ax, ay, az, bx, by, bz, r, s);
  // Closest points of two segments (a sphere is one without length).
  const ux = bx - ax, uy = by - ay, uz = bz - az;
  const vx = s.kind === 1 ? s.ex - s.x : 0, vy = s.kind === 1 ? s.ey - s.y : 0, vz = s.kind === 1 ? s.ez - s.z : 0;
  const wx = ax - s.x, wy = ay - s.y, wz = az - s.z;
  const uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, vw = vx * wx + vy * wy + vz * wz, uw = ux * wx + uy * wy + uz * wz, uv = ux * vx + uy * vy + uz * vz;
  let p = 0, q = 0;
  if (uu < 1e-12) q = vv < 1e-12 ? 0 : clamp01(vw / vv);
  else if (vv < 1e-12) p = clamp01(-uw / uu);
  else {
    const den = uu * vv - uv * uv;
    p = den > 1e-12 ? clamp01((uv * vw - uw * vv) / den) : 0;
    q = (uv * p + vw) / vv;
    if (q < 0) { q = 0; p = clamp01(-uw / uu); } else if (q > 1) { q = 1; p = clamp01((uv - uw) / uu); }
  }
  const cx = s.x + vx * q, cy = s.y + vy * q, cz = s.z + vz * q;
  const dx = ax + ux * p - cx, dy = ay + uy * p - cy, dz = az + uz * p - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d > 1e-7) { touch.nx = dx / d; touch.ny = dy / d; touch.nz = dz / d; } else { touch.nx = 0; touch.ny = 0; touch.nz = 1; }
  touch.px = cx + touch.nx * s.radius; touch.py = cy + touch.ny * s.radius; touch.pz = cz + touch.nz * s.radius;
  return d - r - s.radius;
}
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

const slope = (t: number, px: number, py: number, pz: number, dx: number, dy: number, dz: number, hx: number, hy: number, hz: number): number => {
  const x = px + dx * t, y = py + dy * t, z = pz + dz * t;
  return dx * (x - clamp(x, hx)) + dy * (y - clamp(y, hy)) + dz * (z - clamp(z, hz));
};
function gapBox(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, s: Placed): number {
  const m = s.axes, { hx, hy, hz } = s;
  const wx = ax - s.x, wy = ay - s.y, wz = az - s.z, tx = bx - ax, ty = by - ay, tz = bz - az;
  // Into the space of the box.
  const px = wx * m[0]! + wy * m[1]! + wz * m[2]!, py = wx * m[3]! + wy * m[4]! + wz * m[5]!, pz = wx * m[6]! + wy * m[7]! + wz * m[8]!;
  const dx = tx * m[0]! + ty * m[1]! + tz * m[2]!, dy = tx * m[3]! + ty * m[4]! + tz * m[5]!, dz = tx * m[6]! + ty * m[7]! + tz * m[8]!;
  // The distance along the segment has one valley, and its slope is a broken line that only rises: halve until it is found.
  let t = 0, low = 0, high = 1, sl = slope(0, px, py, pz, dx, dy, dz, hx, hy, hz);
  if (sl < 0) {
    let sh = slope(1, px, py, pz, dx, dy, dz, hx, hy, hz);
    if (sh <= 0) t = 1;
    else {
      for (let i = 0; i < 9; i++) {
        t = low + (high - low) * (i % 2 ? 0.5 : sl / (sl - sh));
        const v = slope(t, px, py, pz, dx, dy, dz, hx, hy, hz);
        if (v < 0) { low = t; sl = v; } else { high = t; sh = v; }
        if (v > -1e-9 && v < 1e-9) break;
      }
    }
  }
  const x = px + dx * t, y = py + dy * t, z = pz + dz * t, cx = clamp(x, hx), cy = clamp(y, hy), cz = clamp(z, hz);
  let nx = x - cx, ny = y - cy, nz = z - cz, d = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (d > 1e-7) { nx /= d; ny /= d; nz /= d; } else {
    // The middle of the limb is inside: the nearest way out.
    const fx = hx - Math.abs(x), fy = hy - Math.abs(y), fz = hz - Math.abs(z);
    nx = ny = nz = 0;
    if (fz <= fx && fz <= fy) { nz = z < 0 ? -1 : 1; d = -fz; } else if (fy <= fx) { ny = y < 0 ? -1 : 1; d = -fy; } else { nx = x < 0 ? -1 : 1; d = -fx; }
  }
  touch.nx = nx * m[0]! + ny * m[3]! + nz * m[6]!; touch.ny = nx * m[1]! + ny * m[4]! + nz * m[7]!; touch.nz = nx * m[2]! + ny * m[5]! + nz * m[8]!;
  const inside = d < 0 ? -d : 0;
  touch.px = s.x + cx * m[0]! + cy * m[3]! + cz * m[6]! + touch.nx * (s.radius + inside);
  touch.py = s.y + cx * m[1]! + cy * m[4]! + cz * m[7]! + touch.ny * (s.radius + inside);
  touch.pz = s.z + cx * m[2]! + cy * m[5]! + cz * m[8]! + touch.nz * (s.radius + inside);
  return d - r - s.radius;
}

export const NEVER = 2;
const SKIN = 0.0015;
/** Smallest distance seen by the last `sweep`. */
export const swept = { least: Infinity };
/** Which share of the way (dx, dy, dz) the capsule can go before it touches, NEVER when it does not. `touch` holds place and normal of the touch, as seen from where the capsule began. */
export function sweep(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, dx: number, dy: number, dz: number, s: Placed): number {
  const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
  let t = 0;
  swept.least = Infinity;
  for (let i = 0; i < 16; i++) {
    const g = gap(ax + dx * t, ay + dy * t, az + dz * t, bx + dx * t, by + dy * t, bz + dz * t, r, s);
    if (g < swept.least) swept.least = g;
    if (g < SKIN) return touch.nx * dx + touch.ny * dy + touch.nz * dz < 0 || g < -0.02 ? t : NEVER; // gliding off is no touch
    if (length < 1e-9) return NEVER;
    t += g / length;
    if (t > 1) return NEVER;
  }
  return NEVER;
}

/** Metres from the middle of the road, and above it, from which on something is not in her way any more. */
export const ASIDE = 1.5, ABOVE = 15.4;
/** The box around everything a hazard ever fills, in its own space. */
export interface Bounds { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
const poses: Matrix4[] = Array.from({ length: 32 }, () => new Matrix4());
const probe = newPlaced();
/** `from` and `to` in seconds; without them a whole movement. `thin` leaves out ropes and wires thinner than this radius. */
export function boundsOf(model: HazardModel, spec: HazardSpec, out: Bounds, from = 0, to = spec.period || 1, looks = 12, thin = 0): Bounds {
  out.x0 = out.y0 = out.z0 = Infinity;
  out.x1 = out.y1 = out.z1 = -Infinity;
  while (poses.length < model.parts.length) poses.push(new Matrix4());
  for (let i = 0; i < looks; i++) {
    model.pose(spec, from + ((to - from) * i) / Math.max(1, looks - 1), poses);
    for (const s of model.shapes) {
      if (s.kind !== 'box' && s.radius < thin) continue;
      placeShape(s, poses[s.part]!, 0, 0, 0, probe);
      addTo(out, probe);
    }
  }
  return out;
}
export function addTo(out: Bounds, p: Placed): void {
  let x = p.radius, y = p.radius, z = p.radius;
  if (p.kind === 1) {
    x += Math.abs(p.ex - p.x) / 2; y += Math.abs(p.ey - p.y) / 2; z += Math.abs(p.ez - p.z) / 2;
  } else if (p.kind === 0) {
    const m = p.axes;
    x += Math.abs(m[0]!) * p.hx + Math.abs(m[3]!) * p.hy + Math.abs(m[6]!) * p.hz;
    y += Math.abs(m[1]!) * p.hx + Math.abs(m[4]!) * p.hy + Math.abs(m[7]!) * p.hz;
    z += Math.abs(m[2]!) * p.hx + Math.abs(m[5]!) * p.hy + Math.abs(m[8]!) * p.hz;
  }
  out.x0 = Math.min(out.x0, p.mx - x); out.x1 = Math.max(out.x1, p.mx + x);
  out.y0 = Math.min(out.y0, p.my - y); out.y1 = Math.max(out.y1, p.my + y);
  out.z0 = Math.min(out.z0, p.mz - z); out.z1 = Math.max(out.z1, p.mz + z);
}
