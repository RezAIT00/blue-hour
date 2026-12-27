/** Keeps the lens out of things: what is on its way in the next metres pushes it gently aside before it gets there. Owner: O5. No allocation after the first seconds. */
import { Matrix4 } from 'three';
import type { GameContext, HazardModel, SolidShape, StreetPiece } from '../contracts';
import { ABOVE, addTo, ASIDE, type Bounds, boundsOf, far, gap, newPlaced, type Placed, placeShape } from '../game/shapes';
import type { Eye, Must, Rig } from './rigs';

const FREE = 0.95;   // metres it wants around itself
const AHEAD = 18, FULL = 5, BEHIND = 0.8;
const CORRIDOR = 6.5;
/** From so many metres before a hazard on it stays on the side of it where it is. */
const STAY = 3.5;
// The row on the left as the lens needs it: for every half metre of a piece and every quarter metre of height, how far left it may hang.
/** What ends further right than this is not a row to pass beside. */
const ACROSS = -1.2;
const DS = 0.5, DH = 0.25, LEVELS = 60, ROOM = 0.45, NO = -99;
/** Seconds it looks ahead beside the row, metres it stays beside what it has passed. */
const SOON = 1.3, PAST = 1;
/** m/s aside that it reckons with, seconds it wants to be there before; m/s² with which she probably comes down, halved; m/s up; metres it is ever held up. */
const EASY = 2.1, LEAD = 0.25, DROP = 2.5, RISE = 3, HIGHEST = 3;

/** Seconds the lens needs to tilt. */
const TURN = 0.45;

export class Clear {
  readonly push = { x: 0, h: 0 };
  private readonly way = { x: NO, h: 0 };
  private readonly poses: Matrix4[] = [];
  private readonly s: Placed = newPlaced();
  private readonly b: Bounds = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 };
  private readonly fixed = new Map<number, SolidShape[]>();
  private x = 0; private h = 0; private road = 0; private worst = 0; private px = 0; private ph = 0;

  private readonly sizes = new Map<number, Bounds>();
  private readonly rows = new Map<string, Float32Array>();

  reset(): void { this.fixed.clear(); this.sizes.clear(); this.push.x = this.push.h = 0; }

  /** Parked cars, lamp posts, stoops on the left. The same block has the same row, so it is measured once. */
  private row(ctx: GameContext, p: StreetPiece): Float32Array {
    const name = (p.block ?? p.crossing)!;
    let row = this.rows.get(name);
    if (row) return row;
    const { b } = this, length = Math.ceil(p.length / DS);
    this.rows.set(name, (row = new Float32Array(length * LEVELS).fill(NO)));
    for (const s of ctx.street.solids(p)) {
      placeShape(s, IDENTITY, 0, 0, 0, this.s);
      b.x0 = b.y0 = b.z0 = Infinity; b.x1 = b.y1 = b.z1 = -Infinity;
      addTo(b, this.s);
      if (b.x1 > ACROSS || b.x1 < -CORRIDOR || b.y0 > LEVELS * DH) continue;
      const i0 = Math.max(0, Math.floor((-b.z1 - ROOM) / DS)), i1 = Math.min(length - 1, Math.floor((-b.z0 + ROOM) / DS)), k0 = Math.max(0, Math.floor((b.y0 - ROOM) / DH)), k1 = Math.min(LEVELS - 1, Math.floor((b.y1 + ROOM) / DH));
      for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) if (row[i * LEVELS + k]! < b.x1 + ROOM) row[i * LEVELS + k] = b.x1 + ROOM;
    }
    return row;
  }
  /**
   * The row of parked cars, `SOON` seconds ahead along the way of the lens. `x` is how far left it may hang now to be beside everything in time, going aside no faster than `EASY`;
   * `h` is how much higher it must stay where it cannot be beside in time. `low` is the height of the lens now, `climb` its speed up; it reckons with her letting go of the button.
   */
  ahead(ctx: GameContext, eye: Eye, rig: Rig, low: number, climb: number, floor: number, speed: number): { x: number; h: number } {
    const { way } = this, v = Math.max(4, speed), s = eye.s, far = Math.max(6, v * SOON), now = rig.across.value;
    way.x = NO;
    way.h = 0;
    for (let n = 0; n < ctx.pieces.length; n++) {
      const p = ctx.pieces[n]!, from = s - p.startDistance;
      if (from < -far || from > p.length + PAST) continue;
      const row = this.row(ctx, p), i0 = Math.max(0, Math.floor((from - PAST) / DS)), i1 = Math.min(Math.ceil(p.length / DS) - 1, Math.floor((from + far) / DS));
      for (let i = i0; i <= i1; i++) {
        const t = Math.max(0, i * DS - from) / v;
        // She comes down: how far, along her way and a little steeper.
        const h = Math.max(floor, low + Math.min(0, climb) * t - DROP * t * t), k0 = Math.min(LEVELS - 1, Math.floor(h / DH)), k1 = Math.min(LEVELS - 1, Math.max(k0, Math.floor((low + Math.max(0, climb) * Math.min(t, 0.3)) / DH)));
        let need = NO;
        for (let k = k0; k <= k1; k++) { const w = row[i * LEVELS + k]!; if (w > need) need = w; }
        if (need === NO) continue;
        const x = need - Math.max(0, t - LEAD) * EASY;
        if (x > way.x) way.x = x;
        // What it cannot reach any more it passes above.
        const there = now + rig.across.reach(t) + 0.05;
        if (need <= there) continue;
        let k = k0;
        while (k < LEVELS && row[i * LEVELS + k]! > there) k++;
        const up = k * DH - h - Math.max(0, t - 0.12) * RISE;
        if (up > way.h && k * DH - h < HIGHEST) way.h = up;
      }
    }
    return way;
  }

  /** What hangs across the street within reach of the lens in a piece, sifted once. */
  private near(ctx: GameContext, p: StreetPiece): SolidShape[] {
    let list = this.fixed.get(p.id);
    if (!list) {
      list = [];
      for (const s of ctx.street.solids(p)) {
        placeShape(s, IDENTITY, 0, 0, 0, this.s);
        const { b } = this;
        b.x0 = b.y0 = b.z0 = Infinity; b.x1 = b.y1 = b.z1 = -Infinity;
        addTo(b, this.s);
        if (b.x1 > ACROSS && b.x0 < 0.5 && b.y0 < 16) list.push(s);
      }
      this.fixed.set(p.id, list);
      if (this.fixed.size > 24) for (const id of this.fixed.keys()) if (id < p.id - 12) this.fixed.delete(id);
    }
    return list;
  }

  /** The hazards she meets in the next seconds, as angles above the horizon of the lens. Not the ropes they hang on. */
  see(ctx: GameContext, eye: Eye, climb: number, out: Must): void {
    const { distance } = ctx.interpolated, v = Math.max(9, ctx.courier.speed), h = Math.max(ROOM, eye.h + climb * TURN); // from where it will look when it has turned there
    out.low = 1;
    out.high = -1;
    out.over = 1;
    out.under = -1;
    const her = ctx.courier.altitude + 0.9;
    for (const p of ctx.pieces) for (const k of p.hazards) {
      const ahead = k.at - distance;
      if (ahead < v * 0.7 || ahead > v * 2.4) continue;
      let b = this.sizes.get(k.id);
      if (!b) {
        const model = ctx.hazards.get(k.kind);
        if (!model) continue;
        b = boundsOf(model, k, { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 }, 0, k.period || 1, 12, 0.05);
        b.y1 = Math.min(b.y1, b.y0 + 4);
        this.sizes.set(k.id, b);
        if (this.sizes.size > 40) for (const id of this.sizes.keys()) if (id < k.id - 25) this.sizes.delete(id);
      }
      if (k.x + b.x0 > ASIDE || k.x + b.x1 < -ASIDE || b.y0 > ABOVE) continue; // beside her lane or far above it: nothing she has to find a way past
      const near = Math.max(5, k.at - b.z1 - eye.s - v * 0.2); // the lens needs a moment to tilt
      out.low = Math.min(out.low, Math.atan2(b.y0 - h, near));
      out.high = Math.max(out.high, Math.atan2(b.y1 - h, near));
      if (ahead > v * 1.9) continue;
      if (her > (b.y0 + b.y1) / 2) out.over = Math.min(out.over, Math.atan2(b.y1 - h, near));
      else out.under = Math.max(out.under, Math.atan2(b.y0 - h, near));
    }
  }

  /** `eye` as it would be without any push: `x` and `h` in street space. The road runs level between two pieces of road. */
  look(ctx: GameContext, eye: Eye, x: number, h: number, time: number): { x: number; h: number } {
    const { poses, push } = this, { distance, position } = ctx.interpolated, road = ctx.street.roadHeight(eye.s), z = position.z + distance - eye.s;
    this.x = x; this.h = h + road; this.road = road;
    this.px = this.ph = 0;
    this.worst = 0;
    for (let i = 0; i < ctx.pieces.length; i++) {
      const p = ctx.pieces[i]!;
      if (p.startDistance > eye.s + AHEAD + 4 || p.startDistance + p.length < eye.s - 6) continue;
      for (const k of p.hazards) {
        const model = ctx.hazards.get(k.kind);
        if (!model || model.effect !== 'solid' || k.at < eye.s - 9 || k.at > eye.s + AHEAD + 5) continue;
        while (poses.length < model.parts.length) poses.push(new Matrix4());
        model.pose(k, time, poses);
        const y = ctx.street.roadHeight(k.at), hz = position.z + distance - k.at;
        for (const s of (model as HazardModel).shapes) {
          placeShape(s, poses[s.part]!, k.x, y, hz, this.s);
          this.feel(z, eye.h + road);
        }
      }
      const list = this.near(ctx, p);
      for (let n = 0; n < list.length; n++) {
        placeShape(list[n]!, p.entry, 0, 0, 0, this.s);
        this.feel(z);
      }
    }
    push.x = this.px;
    push.h = this.ph;
    return push;
  }
  /** `now`: the height of the lens itself, for what hangs across the street. */
  private feel(z: number, now = NaN): void {
    const { s, b } = this;
    if (s.mz - s.reach > z + BEHIND || s.mz + s.reach < z - AHEAD || far(s.mx - this.x, s.my - this.h, 0, s.reach + FREE)) return;
    const g = gap(this.x, this.h, z + BEHIND, this.x, this.h, z - AHEAD, 0, s);
    if (g >= FREE) return;
    // The nearest way out across the street, not along it.
    b.x0 = b.y0 = b.z0 = Infinity; b.x1 = b.y1 = b.z1 = -Infinity;
    addTo(b, s);
    const left = this.x - (b.x0 - FREE), over = b.y1 + FREE - this.h, under = this.h - (b.y0 - FREE), right = b.x1 + FREE - this.x;
    // Out to the left may end in a wall, down may end in the road.
    let x = 0, h = 0, least = Infinity;
    if (left < least && this.x - left > -CORRIDOR + 0.6) { least = left; x = -left; h = 0; }
    if (over < least) { least = over; x = 0; h = over; }
    if (under < least && this.h - under > this.road + 0.7) { least = under; x = 0; h = -under; }
    // What stands to the left, a lamp or a parked car, is always passed on the side of the road. Changing between under and beside on the way costs the room.
    if ((right < least * 0.6 || b.x1 < this.x + 0.3) && this.x + right < -0.8) { least = right; x = right; h = 0; }
    // Already above it, or below: there it stays until it is past, however fast she falls behind it.
    if (z - b.z1 < STAY) {
      if (now > b.y1 && over > 0) { least = over; x = 0; h = over; } else if (now < b.y0 && under > 0 && this.h - under > this.road + 0.7) { least = under; x = 0; h = -under; }
    }
    const ahead = Math.max(0, z - b.z1), fade = 1 - Math.max(0, ahead - FULL) / (AHEAD - FULL), k = fade <= 0 ? 0 : fade * fade * (3 - 2 * fade);
    if (least * k > this.worst) {
      this.worst = least * k;
      this.px = x * k;
      this.ph = h * k;
    }
  }
}
const IDENTITY = new Matrix4();
