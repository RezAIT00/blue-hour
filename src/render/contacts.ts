// Soft dark patches where a loose thing stands on the ground or comes near it.
import { type Object3D, Vector3, Vector4 } from 'three';
import { type N, t } from '../materials/tsl';
import { dice } from './gpu';
import { ROW, type Table } from './table';

const { float, int, vec2, Fn, If, Loop } = t;
const MOST = 24;
/** So many metres further than the thing itself reaches the soft part of its shadow. */
const ROUND = 0.3;
/** She as a post in the light that wet ground mirrors: half as thick as this, so tall (metres), and so much of the light behind her she takes. */
export const BODY: N = t['uniform'](new Vector3(0.21, 1.72, 0.85));
/** The car that drives through the crossing: where it is (w 1 while it drives) and how far it went since the last picture. */
export const PASSER: N = t['uniform'](new Vector4()).setGroup(t['renderGroup']), PASSED: N = t['uniform'](new Vector3(1, 0, 0)).setGroup(t['renderGroup']);
interface Contact { source: Object3D; halfWidth: number; halfLength: number; strength: number; at: Vector3; was: Vector3; away: number; remove(): void }

export class Contacts {
  private readonly all: Contact[] = [];
  /** Where her feet are. */
  readonly her: N = t['uniform'](new Vector3()).setGroup(t['renderGroup']);
  /** 1 on ground that her shadow runs over, or that of a car that drives (follow.ts). */
  readonly fleeting = (position: N): N => {
    const d = position.sub(this.her).toVar(), c = position.sub(PASSER.xyz).toVar(), way = PASSED.xz.normalize().toVar();
    // It runs out softly: the rough road round about mirrors the car too, and a border would be seen as a line.
    const off = vec2(c.xz.dot(way).abs().sub(2.3), c.x.mul(way.y).sub(c.z.mul(way.x)).abs().sub(0.9)).max(0).length();
    const car = t['step'](off, dice(t['screenCoordinate'], PASSER.x.abs().mul(64)).x.mul(2.8).add(0.3)).mul(t['step'](c.y.abs(), 0.7)).mul(PASSER.w);
    return t['step'](d.x.mul(d.x).add(d.z.mul(d.z)), 0.8).mul(t['step'](d.y.abs(), 0.7)).max(car);
  };
  /**
   * What she leaves of the light that comes along `ray` to a spot of wet ground: 1 all .. 0 none. She is a post there, as tall as she is, half a shoulder thick. Rough stone
   * mirrors a wide cone, and in the blurred mirror she thinned out to nothing: a runner without the dark band under her that every wet road shows.
   * `spread`: how far the cone opens up and down, half a radian for wet setts; to the sides a flat look narrows it.
   */
  readonly past = Fn(([position, ray, spread]: [N, N, N]) => {
    const left = float(1).toVar(), to = this.her.sub(position).toVar(), flat = ray.xz.length().max(1e-3).toVar(), way = ray.xz.div(flat).toVar(), along = to.xz.dot(way).toVar();
    If(along.greaterThan(0).and(along.lessThan(14)), () => {
      const aside = to.x.mul(way.y).sub(to.z.mul(way.x)).toVar(), height = ray.y.div(flat).mul(along).sub(to.y).toVar(), up = along.mul(spread).add(0.12).toVar(), wide = along.mul(spread).mul(0.16).add(0.03).add(BODY.x).toVar();
      const on = t['smoothstep'](up.negate(), up, height).sub(t['smoothstep'](up.negate(), up, height.sub(BODY.y)));
      left.subAssign(on.mul(aside.div(wide).pow(2).negate().exp()).mul(BODY.x.div(wide)).mul(BODY.z).clamp(0, 1));
    });
    return left;
  });
  constructor(private readonly table: Table) {}

  add = (source: Object3D, halfWidth: number, halfLength: number): { strength: number; remove(): void } => {
    const c: Contact = { source, halfWidth, halfLength, strength: 1, at: new Vector3(), was: new Vector3(), away: 0, remove: () => { const i = this.all.indexOf(c); if (i >= 0) this.all.splice(i, 1); } };
    this.all.push(c);
    return c;
  };
  /** `ahead`: where the camera looks. What stands behind it takes no place from what one sees (O4: people 15 m ahead had no shadow, those behind her had). */
  update(eye: Vector3, ahead: Vector3): void {
    const { all } = this;
    PASSER.value.w = 0;
    for (const c of all) {
      c.at.setFromMatrixPosition(c.source.matrixWorld); // made for this picture already: `getWorldPosition` would make it and all above it again
      // Long as a car and on its way. More than two metres is a new origin of the world, or another crossing.
      const went = c.halfLength > 1.5 ? c.at.distanceTo(c.was) : 0;
      if (went > 0.01 && went < 2 && c.source.visible) { PASSER.value.set(c.at.x, c.at.y, c.at.z, 1); PASSED.value.subVectors(c.at, c.was); }
      c.was.copy(c.at);
      let on = c.strength > 0.001;
      for (let o: Object3D | null = c.source; o; o = o.parent) if (!o.visible) on = false;
      c.away = on && (c.at.x - eye.x) * ahead.x + (c.at.y - eye.y) * ahead.y + (c.at.z - eye.z) * ahead.z > -2 - c.halfLength ? c.at.distanceTo(eye) : Infinity;
    }
    all.sort((a, b) => a.away - b.away);
    let n = 0;
    for (const c of all) {
      if (n === MOST || c.away > 60) break;
      const e = c.source.matrixWorld.elements, l = Math.hypot(e[0]!, e[2]!) || 1;
      this.table.set(ROW.contactAt, n, c.at.x, c.at.y, c.at.z, c.strength);
      this.table.set(ROW.contactTurn, n, e[0]! / l, e[2]! / l, 1 / Math.max(0.01, c.halfWidth), 1 / Math.max(0.01, c.halfLength));
      n++;
    }
    this.table.set(ROW.count, 1, n, 0, 0, 0);
  }
  /** 1 open .. 0 closed, on ground that faces up. */
  readonly open = Fn(([position]: [N]) => {
    const left = float(1).toVar();
    Loop({ start: int(0), end: int(this.table.get(ROW.count, int(1)).x).toVar(), type: 'int', condition: '<' }, ({ i }: N) => {
      const a = this.table.get(ROW.contactAt, i).toVar(), b = this.table.get(ROW.contactTurn, i).toVar(), d = position.sub(a.xyz).toVar();
      If(d.dot(d).lessThan(36), () => {
        const x = d.x.mul(b.x).add(d.z.mul(b.y)).mul(b.z).toVar(), z = d.z.mul(b.x).sub(d.x.mul(b.y)).mul(b.w).toVar(), high = d.y.abs().toVar();
        // The higher it hangs, the wider and the weaker.
        const wide = high.mul(b.z.add(b.w)).mul(0.6).add(1).toVar();
        const r = x.mul(x).add(z.mul(z)).div(wide.mul(wide));
        left.mulAssign(r.mul(-1.4).exp().mul(a.w).mul(0.82).div(wide.mul(wide)).oneMinus());
        // What stands above it takes a good part of the sky from the ground round about too. Seen flat, the dark right under a sole is six pixels high: a boot on the setts stood on nothing.
        const p = x.div(b.z.mul(ROUND).add(1)), q = z.div(b.w.mul(ROUND).add(1)), up = high.mul(1.6).add(1);
        left.mulAssign(p.mul(p).add(q.mul(q)).mul(-1.2).exp().mul(a.w).mul(0.5).div(up.mul(up)).oneMinus());
      });
    });
    return left;
  });
}
