/**
 * The throw: she is never nearer than seven metres to a window, so she throws, forward, the way one throws a newspaper on a porch.
 * The parcel lies in the tray while the window is still in the picture. Owner: O5.
 */
import { BoxGeometry, type BufferGeometry, Color, Float32BufferAttribute, Mesh, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { DeliverySpec, FrameInfo, GameContext, HatchSpot } from '../contracts';
import { LET_GO, type Mutable, SHOWN, THROW } from './planner';

/** Where it comes to rest: S2's tray on the sill, `x` and `y` as in the street, its underside on the wood. */
export const trayOf = (h: HatchSpot, out: Vector3): Vector3 => out.set(h.x - Math.sign(h.x) * 0.29, h.y - h.height / 2 + 0.08, 0);
export const PARCEL = { length: 0.34, width: 0.24, height: 0.13 } as const;
const GRAVITY = 9.81;

export class Parcel {
  /** The address it is on its way to. */
  to: Mutable<DeliverySpec> | null = null;
  seconds = THROW;
  age = 0;
  private mesh: Mesh | null = null;
  private released = false;
  /** In the street: x, height above the road, metre. */
  private readonly from = new Vector3();
  private readonly end = new Vector3();
  private readonly hand = new Vector3();
  private readonly lie = new Quaternion();
  private readonly spin = new Quaternion();

  init(ctx: GameContext): void {
    if (typeof document === 'undefined') return; // a test without a picture
    this.mesh = new Mesh(wrapped(), ctx.materials.get({ key: 'game.parcel', id: 'paper', params: { color: 0xffffff, local: 1, wet: 0.15 } }));
    this.mesh.name = 'parcel in the air';
    this.mesh.castShadow = true;
    this.mesh.visible = false;
    ctx.world.add(this.mesh);
  }
  reset(): void { this.to = null; this.age = 0; this.released = false; if (this.mesh) this.mesh.visible = false; }

  /** `left`: metres to the window, `speed` hers. Early it takes its time, late it goes a little harder. */
  throw(to: Mutable<DeliverySpec>, left: number, speed: number): number {
    this.to = to;
    this.age = 0;
    this.released = false;
    return (this.seconds = Math.max(LET_GO + 0.36, Math.min(THROW, (left - SHOWN) / speed)));
  }
  /** True in the step in which it lands. */
  step(dt: number): boolean { return this.to !== null && (this.age += dt) >= this.seconds; }

  render(ctx: GameContext, f: FrameInfo): void {
    const { mesh, to, from, end, hand } = this, { position, distance } = ctx.interpolated;
    if (!mesh) return;
    const t = this.age - (1 - f.alpha) * f.dt - LET_GO, last = this.seconds - LET_GO;
    // It is in the air from the very step in which O4 takes it out of her hand (one step after the call), whatever part of a step this picture shows: else there is one without a parcel.
    const flies = to !== null && this.age > LET_GO - 1 / 120;
    mesh.visible = flies;
    if (flies) {
      if (!this.released) {
        // Out of the hand where it opened. O4's part draws after this one: until then the joint is that of the last step, so it is measured from where she stood in that step, not in the last picture.
        this.released = true;
        ctx.courierVisual.joint('handRight', hand);
        from.copy(hand).sub(ctx.courier.position).add(HELD.middle);
        if (from.length() > 2.3) from.set(0.54, 1.52, -0.52); // the origin has moved in between: where O4 opens her hand
        from.set(position.x + from.x, position.y + from.y - ctx.street.roadHeight(distance), distance - from.z);
        trayOf(to.hatch, end);
        end.z = to.at;
        // Lying lengthwise in the tray, which runs along the wall.
        this.lie.setFromAxisAngle(UP, Math.PI / 2);
      }
      const u = Math.max(0, Math.min(1, t / last));
      mesh.position.set(from.x + (end.x - from.x) * u, from.y + (end.y + PARCEL.height / 2 - from.y) * u + 0.5 * GRAVITY * last * last * u * (1 - u) + ctx.street.roadHeight(to.at), 0);
      mesh.position.z = position.z + distance - (from.z + (end.z - from.z) * u);
      mesh.scale.setScalar(HELD.size + (1 - HELD.size) * Math.max(0, Math.min(1, t / 0.3)));
      mesh.quaternion.copy(this.spin.setFromAxisAngle(HELD.axis, (u - 1) * HELD.spin)).multiply(this.lie);
    }
  }
}
const UP = new Vector3(0, 1, 0);
/**
 * How O4's hand holds hers when it opens, so that mine goes on from there without a jump. The turn of the hand is the same in every throw
 * (`motion.ts`, KEYS; within 16 degrees whether she rises or falls), so it is worked out once: hers is 8 x 15 x 20 cm, about 0.62 of mine; its middle is
 * `middle` from the joint; and turned back by `spin` about `axis` from how it lies in the tray, mine lies as hers does. The hand itself turns about nearly the same axis.
 */
const HELD = { size: 0.62, middle: new Vector3(0.009, 0.023, -0.018), axis: new Vector3(-0.2344, 0.8707, 0.4323).normalize(), spin: 4.92 } as const;

/** Brown paper, folded over at the ends, string both ways with a knot. One draw. */
function wrapped(): BufferGeometry {
  const { length: l, width: w, height: h } = PARCEL, parts: BufferGeometry[] = [], c = new Color();
  const add = (g: BufferGeometry, hex: number, shade?: (x: number, y: number, z: number) => number) => {
    const m = g.index ? g.toNonIndexed() : g, p = m.getAttribute('position'), colours = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { c.setHex(hex).multiplyScalar(shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1); c.toArray(colours, i * 3); }
    m.setAttribute('color', new Float32BufferAttribute(colours, 3));
    parts.push(m);
  };
  const paper = 0xd9b57f, dark = 0xb98f58, string = 0xf4ead2, r = 0.0032;
  add(new RoundedBoxGeometry(l, h, w, 2, 0.007), paper, (x, y) => 0.9 + 0.1 * Math.sin(x * 61 + y * 37));
  // The flaps at both ends and the seam below.
  for (const s of [-1, 1]) add(new BoxGeometry(0.0016, h * 0.62, w * 0.94).translate(s * (l / 2 + 0.0006), -h * 0.1, 0), dark);
  add(new BoxGeometry(l * 0.96, 0.0016, 0.03).translate(0, -h / 2 - 0.0004, 0.02), dark);
  for (const s of [-1, 1]) {
    add(new BoxGeometry(l + 4 * r, 2 * r, 2 * r).translate(0, s * (h / 2 + r * 0.7), 0.012), string);
    add(new BoxGeometry(2 * r, h + 4 * r, 2 * r).translate(s * (l / 2 + r), 0, 0.012), string);
    add(new BoxGeometry(2 * r, 2 * r, w + 4 * r).translate(-0.02, s * (h / 2 + r * 0.9), 0), string);
    add(new BoxGeometry(2 * r, h + 4 * r, 2 * r).translate(-0.02, 0, s * (w / 2 + r)), string);
    add(new BoxGeometry(0.052, 0.0045, 0.007).rotateY(s * 0.6 + 0.3).translate(-0.02 + s * 0.02, h / 2 + 0.011, 0.012 - s * 0.008), string);
  }
  add(new RoundedBoxGeometry(0.018, 0.013, 0.015, 1, 0.004).translate(-0.02, h / 2 + 0.009, 0.012), string);
  // The label, white, with two lines of ink.
  add(new BoxGeometry(0.086, 0.0014, 0.058).translate(0.082, h / 2 + 0.0008, -0.052), 0xf1ead8);
  for (const [z, long] of [[-0.066, 0.058], [-0.052, 0.066], [-0.038, 0.04]] as const) add(new BoxGeometry(long, 0.0008, 0.0036).translate(0.08 - (0.066 - long) / 2, h / 2 + 0.0019, z), 0x2b2a33);
  const all = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return all;
}
