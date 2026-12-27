/**
 * What her body meets: the hazards near her and the fixed things of the street, along the whole way of a step. Owner: O5.
 * Only the capsules of `courierVisual.body` and the shapes of the contract count. No allocation after the first seconds.
 */
import { Matrix4, Vector3 } from 'three';
import type { BodyCapsule, GameContext, HazardKind, SolidShape, StreetPiece } from '../contracts';
import { type Bounds, boundsOf, far, gap, newPlaced, NEVER, type Placed, placeShape, sweep, swept, touch } from './shapes';
import { fallen, strayed } from './struck';

export interface Contact {
  /** Share of the step before the touch, NEVER without one. */
  t: number;
  hazard: number;
  kind: HazardKind | 'street';
  body: number;
  shape: SolidShape | null;
  /** How far apart they are now, negative when they overlap. */
  gap: number;
  readonly point: Vector3;
  readonly normal: Vector3;
}
export const newContact = (): Contact => ({ t: NEVER, hazard: -1, kind: 'street', body: 0, shape: null, gap: 0, point: new Vector3(), normal: new Vector3() });

const CORRIDOR = 1.3; // metres to each side in which things of the street can meet her
const BODY = 1.35;    // radius around her middle that holds every limb

/** How near she came to each hazard of the moment. */
interface Pass { id: number; kind: HazardKind; least: number; readonly point: Vector3; until: number }

export class Meet {
  /** The first solid thing in this step. */
  readonly solid = newContact();
  /** The first thing that lifts or grazes. */
  readonly soft = newContact();
  readonly passes: Pass[] = Array.from({ length: 4 }, () => ({ id: -1, kind: 'drone', least: Infinity, point: new Vector3(), until: 0 }));
  /** Id of a hazard that is not tested: Second Skin has just taken it. */
  ignore = -1;
  /** Where the middle of each limb is from her root, and how far it goes on from there in a step: she stops, her legs do not. */
  private limbs = new Float64Array(0);
  private swing = new Float64Array(0);
  private readonly before: Matrix4[] = [];
  private readonly after: Matrix4[] = [];
  private readonly a = newPlaced();
  private readonly b = newPlaced();
  private readonly bounds = new Map<number, Bounds>();
  private readonly fixed = new Map<number, SolidShape[]>();

  reset(): void {
    this.bounds.clear();
    this.fixed.clear();
    this.ignore = -1;
    for (const p of this.passes) p.id = -1;
    this.limbs.fill(NaN);
    this.swing.fill(0);
  }
  /** Once a step, before anything is met. Limbs move after her in the step, so what they did last is what they are taken to do next. */
  follow(body: ReadonlyArray<BodyCapsule>, o: Vector3, root: Vector3): void {
    if (this.limbs.length !== body.length * 3) {
      this.limbs = new Float64Array(body.length * 3).fill(NaN);
      this.swing = new Float64Array(body.length * 3);
    }
    const { limbs, swing } = this;
    for (let i = 0; i < body.length; i++) {
      const { a, b } = body[i]!, k = i * 3, x = (a.x + b.x) / 2 + o.x - root.x, y = (a.y + b.y) / 2 + o.y - root.y, z = (a.z + b.z) / 2 + o.z - root.z;
      const dx = x - limbs[k]!, dy = y - limbs[k + 1]!, dz = z - limbs[k + 2]!, far = dx * dx + dy * dy + dz * dz;
      // A new run or a pose that was set, not swung to, is no movement (more than 0.15 m in a step).
      if (far < 0.0225) { swing[k] = dx; swing[k + 1] = dy; swing[k + 2] = dz; } else swing[k] = swing[k + 1] = swing[k + 2] = 0;
      limbs[k] = x; limbs[k + 1] = y; limbs[k + 2] = z;
    }
  }
  /** For each new piece, before anything is met. Makes everything that would otherwise be made on the way. */
  learn(ctx: GameContext, piece: StreetPiece): void {
    for (const h of piece.hazards) {
      const model = ctx.hazards.get(h.kind);
      if (!model) continue;
      while (this.before.length < model.parts.length) { this.before.push(new Matrix4()); this.after.push(new Matrix4()); }
      this.bounds.set(h.id, boundsOf(model, h, { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 }));
    }
  }
  forget(piece: StreetPiece): void {
    for (const h of piece.hazards) this.bounds.delete(h.id);
    this.fixed.delete(piece.id);
  }
  boundsOf(id: number): Bounds | undefined {
    return this.bounds.get(id);
  }

  /** The things of the street that reach into her corridor. The street answers with the same list while the piece lives, so it is sifted once. */
  private near(ctx: GameContext, piece: StreetPiece): SolidShape[] {
    let list = this.fixed.get(piece.id);
    if (!list) {
      list = [];
      const { a } = this;
      for (const s of ctx.street.solids(piece)) {
        placeShape(s, IDENTITY, 0, 0, 0, a);
        if (Math.abs(a.mx) - a.reach < CORRIDOR && a.my - a.reach < 17) list.push(s);
      }
      this.fixed.set(piece.id, list);
    }
    return list;
  }

  /**
   * She goes by `d` in this step, from `root` at `from` seconds to `to` seconds. `body` still stands where the last step has put it, `o` is what is to be
   * added to it when the origin has moved in between.
   */
  look(ctx: GameContext, body: ReadonlyArray<BodyCapsule>, o: Vector3, root: Vector3, d: Vector3, distance: number, from: number, to: number): void {
    const { solid, soft } = this;
    solid.t = soft.t = NEVER;
    solid.gap = soft.gap = Infinity;
    const { pieces } = ctx;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!;
      if (p.startDistance > distance + 12 || p.startDistance + p.length < distance - 12) continue;
      for (let k = 0; k < p.hazards.length; k++) {
        const h = p.hazards[k]!, b = this.bounds.get(h.id), model = ctx.hazards.get(h.kind);
        if (!b || !model || h.id === this.ignore || fallen(h)) continue;
        const ahead = h.at - distance; // the space of a hazard runs to -Z
        const near = BODY + 0.5 + strayed(h);
        if (ahead - b.z1 > near || ahead - b.z0 < -near) continue;
        const pass = this.pass(h.id, h.kind, h.at - b.z0 + BODY);
        model.pose(h, from, this.before);
        model.pose(h, to, this.after);
        const y = ctx.street.roadHeight(h.at), z = root.z - ahead, into = model.effect === 'solid' ? solid : soft;
        for (let n = 0; n < model.shapes.length; n++) {
          const s = model.shapes[n]!;
          placeShape(s, this.before[s.part]!, h.x, y, z, this.a);
          placeShape(s, this.after[s.part]!, h.x, y, z, this.b);
          this.test(body, o, root, d.x - (this.b.mx - this.a.mx), d.y - (this.b.my - this.a.my), d.z - (this.b.mz - this.a.mz), this.a, into, h.id, h.kind, pass);
        }
      }
      const list = this.near(ctx, p);
      for (let n = 0; n < list.length; n++) {
        placeShape(list[n]!, p.entry, 0, 0, 0, this.a);
        this.test(body, o, root, d.x, d.y, d.z, this.a, solid, -1, 'street', null);
      }
    }
  }
  private test(body: ReadonlyArray<BodyCapsule>, o: Vector3, root: Vector3, dx: number, dy: number, dz: number, s: Placed, into: Contact, id: number, kind: HazardKind | 'street', pass: Pass | null): void {
    if (far(root.x - s.mx, root.y + 1 - s.my, root.z - s.mz, s.reach + BODY + 0.6)) return;
    const { swing } = this;
    for (let i = 0; i < body.length; i++) {
      const { a, b, radius } = body[i]!;
      // A limb more than a metre away neither touches in this step nor passes closely.
      if (far((a.x + b.x) / 2 + o.x - s.mx, (a.y + b.y) / 2 + o.y - s.my, (a.z + b.z) / 2 + o.z - s.mz, s.reach + radius + 1.3)) continue;
      const t = sweep(a.x + o.x, a.y + o.y, a.z + o.z, b.x + o.x, b.y + o.y, b.z + o.z, radius, dx + swing[i * 3]!, dy + swing[i * 3 + 1]!, dz + swing[i * 3 + 2]!, s);
      if (pass && swept.least < pass.least) {
        pass.least = swept.least;
        pass.point.set(touch.px, touch.py, touch.pz);
      }
      if (t >= into.t) continue;
      into.t = t;
      into.hazard = id;
      into.kind = kind;
      into.body = i;
      into.shape = s.shape;
      into.gap = swept.least;
      into.point.set(touch.px, touch.py, touch.pz);
      into.normal.set(touch.nx, touch.ny, touch.nz);
    }
  }
  private pass(id: number, kind: HazardKind, until: number): Pass {
    const { passes } = this;
    let free = passes[0]!;
    for (let i = 0; i < passes.length; i++) {
      const p = passes[i]!;
      if (p.id === id) return p;
      if (p.id === -1) free = p;
    }
    free.id = id;
    free.kind = kind;
    free.least = Infinity;
    free.until = until;
    return free;
  }

  /** The deepest overlap with anything solid now, into `solid` (`gap` below 0). For her fall after the hit. `t` is not used. */
  deepest(ctx: GameContext, body: ReadonlyArray<BodyCapsule>, o: Vector3, root: Vector3, distance: number, time: number): Contact {
    const { solid, a } = this, { pieces } = ctx;
    solid.gap = Infinity;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i]!;
      if (p.startDistance > distance + 12 || p.startDistance + p.length < distance - 12) continue;
      for (let k = 0; k < p.hazards.length; k++) {
        const h = p.hazards[k]!, b = this.bounds.get(h.id), model = ctx.hazards.get(h.kind);
        const ahead = h.at - distance, near = BODY + 0.5 + strayed(h);
        if (!b || !model || model.effect !== 'solid' || fallen(h) || ahead - b.z1 > near || ahead - b.z0 < -near) continue;
        model.pose(h, time, this.after);
        const y = ctx.street.roadHeight(h.at);
        for (let n = 0; n < model.shapes.length; n++) {
          const s = model.shapes[n]!;
          placeShape(s, this.after[s.part]!, h.x, y, root.z - ahead, a);
          this.press(body, o, root, a, h.id, h.kind);
        }
      }
      const list = this.near(ctx, p);
      for (let n = 0; n < list.length; n++) {
        placeShape(list[n]!, p.entry, 0, 0, 0, a);
        this.press(body, o, root, a, -1, 'street');
      }
    }
    return solid;
  }
  /** How far this shape of a hazard goes between two moments, into `d`. */
  carry(ctx: GameContext, id: number, shape: SolidShape, from: number, to: number, d: Vector3): void {
    d.set(0, 0, 0);
    for (let i = 0; i < ctx.pieces.length; i++) for (let k = 0; k < ctx.pieces[i]!.hazards.length; k++) {
      const h = ctx.pieces[i]!.hazards[k]!, model = ctx.hazards.get(h.kind);
      if (h.id !== id || !model) continue;
      model.pose(h, from, this.before);
      model.pose(h, to, this.after);
      placeShape(shape, this.before[shape.part]!, 0, 0, 0, this.a);
      placeShape(shape, this.after[shape.part]!, 0, 0, 0, this.b);
      d.set(this.b.mx - this.a.mx, this.b.my - this.a.my, this.b.mz - this.a.mz);
    }
  }
  private press(body: ReadonlyArray<BodyCapsule>, o: Vector3, root: Vector3, s: Placed, id: number, kind: HazardKind | 'street'): void {
    if (far(root.x - s.mx, root.y + 1 - s.my, root.z - s.mz, s.reach + BODY + 0.6)) return;
    const { solid, swing } = this;
    for (let i = 0; i < body.length; i++) {
      const { a, b, radius } = body[i]!, x = o.x + swing[i * 3]!, y = o.y + swing[i * 3 + 1]!, z = o.z + swing[i * 3 + 2]!;
      const g = gap(a.x + x, a.y + y, a.z + z, b.x + x, b.y + y, b.z + z, radius, s);
      if (g >= solid.gap) continue;
      solid.gap = g;
      solid.hazard = id;
      solid.kind = kind;
      solid.body = i;
      solid.shape = s.shape;
      solid.point.set(touch.px, touch.py, touch.pz);
      solid.normal.set(touch.nx, touch.ny, touch.nz);
    }
  }
}
const IDENTITY = new Matrix4();
