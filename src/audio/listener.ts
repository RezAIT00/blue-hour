import { Matrix4, Vector3 } from 'three';
import type { GameContext, GroundHit, HazardKind, HazardModel } from '../contracts';

export type Source = {
  id: number; kind: HazardKind; edge?: number;
  x: number; y: number; ahead: number; height: number; size: number;
};
const fresh = (): Source => ({ id: -1, kind: 'hoist', x: 0, y: 0, ahead: 0, height: 0, size: 1 });

// Only transmit the live prefix. Keep the rest of the pool on this side
// of the port. Positions are relative to Wren's ears, forward positive.
export class Listener {
  private sources = Array.from({ length: 8 }, fresh);
  private parts: Matrix4[] = [];
  private ground: GroundHit = { height: 0, normal: new Vector3(), surface: 'asphalt', wetness: 0, waterDepth: 0 };
  private ear = new Vector3();
  private point = new Vector3();
  init(models: ReadonlyMap<HazardKind, HazardModel>) {
    let n = 1;
    for (const model of models.values()) n = Math.max(n, model.parts.length);
    this.parts = Array.from({ length: n }, () => new Matrix4());
  }
  waterPan = 0; waterLeft = 0; waterRight = 0;
  private depth(ctx: GameContext, x: number, z: number) {
    if (!ctx.street.ground(x, z, this.ground)) return 0;
    return Math.min(1, Math.max(0, this.ground.waterDepth / .005));
  }
  water(ctx: GameContext) {
    const down = ctx.air.downwash;
    this.waterPan = this.waterLeft = this.waterRight = 0;
    if (!down.strength) return 0;
    const { x, z } = down.centre;
    const middle = down.surface === 'puddle' ? 1 : this.depth(ctx, x, z);
    // S4's expanding jet reaches beyond the hot core, often into just
    // one sunken wheel track. Sample both sides of the moving ring.
    if (!down.radius || down.strength < .02) return middle;
    const reach = 2.13 * down.radius;
    const l = this.depth(ctx, x - reach, z), r = this.depth(ctx, x + reach, z);
    this.waterLeft = l;
    this.waterRight = r;
    this.waterPan = (r - l) * (1 - middle);
    return Math.min(1, middle + .63 * (l + r));
  }
  private turned = new Matrix4();
  // Diagnostic only. O5 measures to the leading solid plus 30 cm for
  // the courier. Keep this extra geometry pass out of interactive play.
  private edge(model: HazardModel) {
    let zMax = -Infinity;
    for (const shape of model.shapes) {
      if (shape.kind !== 'box' && shape.radius <= .05) continue;
      const m = this.parts[shape.part], e = m.elements, { a, b, turn } = shape;
      let z = a.x*e[2] + a.y*e[6] + a.z*e[10] + e[14];
      if (shape.kind === 'box') {
        const u = turn ? this.turned.makeRotationFromQuaternion(turn).premultiply(m).elements : e;
        z += Math.abs(u[2])*b.x + Math.abs(u[6])*b.y + Math.abs(u[10])*b.z;
      } else if (shape.kind === 'capsule') z = Math.max(z, b.x*e[2] + b.y*e[6] + b.z*e[10] + e[14]);
      zMax = Math.max(zMax, z + shape.radius);
    }
    return Number.isFinite(zMax) ? zMax + .3 : .3;
  }
  read(out: Source[], ctx: GameContext, time: number, measure = false) {
    const { interpolated: { position, distance }, hazards, street, pieces, courier } = ctx;
    const speed = Math.max(courier.speed, 1);
    let ear: Vector3 | undefined;
    let count = 0;
    for (let i = 0; i < pieces.length; i++) {
      const specs = pieces[i].hazards;
      for (let j = 0; j < specs.length && count < this.sources.length; j++) {
        const spec = specs[j], dz = spec.at - distance;
        if (dz < -12 || dz > 2 * speed + 2) continue;
        const model = hazards.get(spec.kind);
        if (!model) continue;
        ear ??= ctx.courierVisual.joint('helmet', this.ear);
        model.pose(spec, time, this.parts);
        const p = this.point;
        // The truck mechanism sits on the exposed rear sill. The other
        // models put the audible load or leading blade in their first shape.
        const shape = model.shapes[0];
        if (spec.kind === 'tailLift' || !shape) p.set(0, 0, 0).applyMatrix4(this.parts[0]);
        else {
          p.copy(shape.a);
          if (shape.kind === 'capsule') p.lerp(shape.b, .5);
          p.applyMatrix4(this.parts[shape.part]);
        }
        const v = this.sources[count];
        if (measure) v.edge = dz - this.edge(model);
        v.id = spec.id;
        v.kind = spec.kind;
        v.size = spec.size;
        v.height = p.y;
        v.x = spec.x + p.x - ear.x;
        v.y = street.roadHeight(spec.at) + p.y - ear.y;
        v.ahead = dz - p.z + ear.z - position.z;
        out[count++] = v;
      }
    }
    out.length = count;
  }
}
