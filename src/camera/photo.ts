/**
 * Photo mode: the lens goes round her on a string of at most six metres. It begins with the picture that stands, and never goes through a wall. Owner: O5.
 * The screen (src/ui) turns the knobs, the light (O2) reads `on`, `focus`, `aperture` and `exposure`.
 */
import { Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import { newPlaced, NEVER, placeShape, sweep } from '../game/shapes';

/** Metres from the middle of her chest. */
const NEAR = 1, FAR = 6;
const LENS = 0.3, BODY = 0.35, LOWEST = 0.25, WALL = 0.45, STEEP = 1.35;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export const SHORT = 18, LONG = 85, OPEN = 1.4, SHUT = 16, STOPS = 2;
export class Photo {
  on = false;
  focus = 3;
  aperture = 2.8;
  /** Stops brighter or darker than the game. */
  exposure = 0;
  /** True: the focus stays on her helmet, wherever the lens goes. */
  onHer = true;
  mm = 35;
  /** Where the lens is, seen from her: around, up, and how far it would like to be. */
  yaw = 0; pitch = 0; away = 3;
  /** How far she is out of the middle of the picture, as angles. */
  side = 0; lift = 0;
  private roll = 0;
  /** How far it really is: something may stand in between. */
  private shown = 3;
  private was = 0;
  private readonly middle = new Vector3();
  private readonly ray = new Vector3();
  private readonly at = new Vector3();
  private readonly helmet = new Vector3();
  private readonly q = new Quaternion();
  private readonly s = newPlaced();
  private readonly poses: Matrix4[] = [];

  /** Takes over the picture that stands. */
  enter(ctx: GameContext, c: PerspectiveCamera): void {
    const { middle, ray, at } = this;
    ctx.courierVisual.joint('chest', middle);
    ray.copy(c.position).sub(middle);
    this.away = this.shown = clamp(ray.length(), NEAR, FAR);
    this.yaw = Math.atan2(ray.x, ray.z);
    this.pitch = Math.asin(clamp(ray.y / Math.max(0.01, ray.length()), -1, 1));
    c.getWorldDirection(at);
    this.side = turned(Math.atan2(-at.x, -at.z) - this.yaw);
    this.lift = Math.asin(clamp(at.y, -1, 1)) + this.pitch;
    this.roll = 0;
    this.mm = clamp(18 / (Math.tan((c.fov * Math.PI) / 360) * c.aspect), SHORT, LONG);
    this.aperture = 2.8;
    this.exposure = 0;
    this.onHer = true;
    this.was = performance.now();
    this.on = true;
  }
  leave(): void { this.on = false; this.exposure = 0; }
  /** A finger has gone this far, as a share of the picture's height. */
  turn(x: number, y: number): void {
    this.yaw -= x * 2.6;
    this.pitch = clamp(this.pitch + y * 1.9, -STEEP, STEEP);
  }
  shift(x: number, y: number, aspect: number): void {
    const up = Math.atan(12 / this.mm), wide = Math.atan(18 / this.mm);
    this.side = clamp(this.side + x * 2 * Math.atan(18 / this.mm / aspect), -wide * 0.85, wide * 0.85);
    this.lift = clamp(this.lift + y * 2 * Math.atan(18 / this.mm / aspect), -up, up);
  }
  /** 1.1 is a tenth farther away. */
  zoom(by: number): void { this.away = clamp(this.shown * by, NEAR, FAR); }

  place(ctx: GameContext, c: PerspectiveCamera, time: number): void {
    const { middle, ray, at, q } = this, now = performance.now(), dt = Math.min(0.1, (now - this.was) / 1000);
    this.was = now;
    ctx.courierVisual.joint('chest', middle);
    const flat = Math.cos(this.pitch);
    ray.set(Math.sin(this.yaw) * flat, Math.sin(this.pitch), Math.cos(this.yaw) * flat);
    const room = this.room(ctx, time);
    // In at once, out again slowly.
    this.shown = Math.min(room, this.shown + (Math.min(room, this.away) - this.shown) * (1 - Math.exp(-dt * 9)));
    at.copy(ray).multiplyScalar(this.shown).add(middle);
    const { distance, position } = ctx.interpolated;
    at.y = Math.max(at.y, ctx.street.roadHeight(distance + position.z - at.z) + LOWEST);
    c.position.copy(at);
    // Where the lens has been lifted off the road it still looks at her.
    ray.copy(at).sub(middle);
    const yaw = Math.atan2(ray.x, ray.z), pitch = Math.atan2(ray.y, Math.hypot(ray.x, ray.z));
    c.quaternion.setFromAxisAngle(UP, yaw + this.side).multiply(q.setFromAxisAngle(RIGHT, this.lift - pitch)).multiply(q.setFromAxisAngle(BACK, this.roll));
    const fov = (2 * Math.atan(18 / this.mm / c.aspect) * 180) / Math.PI;
    if (Math.abs(c.fov - fov) > 1e-4) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    c.updateMatrixWorld();
    if (this.onHer) {
      ctx.courierVisual.joint('helmet', this.helmet);
      c.getWorldDirection(ray);
      this.focus = Math.max(0.3, this.helmet.sub(c.position).dot(ray));
    }
  }

  /** Metres along `ray` from her chest until something is in the way. */
  private room(ctx: GameContext, time: number): number {
    const { middle: m, ray: r, s, poses } = this, { distance, position } = ctx.interpolated;
    let t = 1;
    const x = r.x * FAR, y = r.y * FAR, z = r.z * FAR;
    const meet = () => {
      if (Math.hypot(m.x - s.mx, m.y - s.my, m.z - s.mz) > s.reach + FAR + LENS) return;
      const hit = sweep(m.x, m.y, m.z, m.x, m.y, m.z, LENS, x, y, z, s);
      if (hit !== NEVER && hit < t) t = hit;
    };
    for (const p of ctx.pieces) {
      if (p.startDistance > distance + 9 || p.startDistance + p.length < distance - 9) continue;
      for (const h of p.hazards) {
        const model = ctx.hazards.get(h.kind);
        if (!model || model.effect !== 'solid' || Math.abs(h.at - distance) > 20) continue;
        while (poses.length < model.parts.length) poses.push(new Matrix4());
        model.pose(h, time, poses);
        for (const shape of model.shapes) { placeShape(shape, poses[shape.part]!, h.x, ctx.street.roadHeight(h.at), position.z + distance - h.at, s); meet(); }
      }
      for (const shape of ctx.street.solids(p)) { placeShape(shape, p.entry, 0, 0, 0, s); meet(); }
      const layout = p.block ? ctx.layout.blocks[p.block] : p.crossing ? ctx.layout.crossings[p.crossing] : null;
      if (layout && x > 0) t = Math.min(t, (layout.fronts.right - WALL - m.x) / x);
      if (layout && x < 0) t = Math.min(t, (layout.fronts.left + WALL - m.x) / x);
    }
    const far = Math.max(0.2, t * FAR);
    // Not into her own arm either.
    for (const b of ctx.courierVisual.body) {
      const lens = Math.min(far, this.away), px = m.x + r.x * lens, py = m.y + r.y * lens, pz = m.z + r.z * lens;
      const near = toSegment(px, py, pz, b.a, b.b) - b.radius;
      if (near < BODY && lens + BODY - near <= far) this.away = Math.max(this.away, lens + BODY - near);
    }
    return far;
  }
}
/** Distance of a point to the line between two others. */
function toSegment(x: number, y: number, z: number, a: Vector3, b: Vector3): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, long = dx * dx + dy * dy + dz * dz;
  const t = long > 0 ? clamp(((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / long, 0, 1) : 0;
  return Math.hypot(a.x + dx * t - x, a.y + dy * t - y, a.z + dz * t - z);
}
const turned = (a: number): number => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0), BACK = new Vector3(0, 0, 1);
/** There is one lens. The camera places it, the screen turns it. */
export const photo = new Photo();
