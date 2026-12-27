// Lamps that move or flicker: jets, headlights, drones. The nearest eight burn, and they give way to one another slowly.
import { type Object3D, Vector2, Vector3 } from 'three';
import { type N, t } from '../materials/tsl';
import { ROW, type Table } from './table';

const { vec3, float, int, mix, Fn, If, Loop, cameraPosition } = t;
const MOST = 10, BURN = 8;
/** So bright at most is the image of such a lamp in a wet road, cd/m2 / 10,000. */
export const GLARE: N = t['uniform'](0.0025);
/** See `onHer`. */
export const NEAR: N = t['uniform'](new Vector2(0.1056, 0.011));
/** So much light at most (lux / 10,000) drops and vapour take from them: right under her jets the spray was one white sheet. */
export const CLOUD: N = t['uniform'](0.004);
/** Her two flames as one sees them mirrored in panes, paint and brass. x: how bright (cd/m2 / 10,000), y: radius in metres, z: how much a rough surface spreads them. */
export const FLAME: N = t['uniform'](new Vector3(0.04, 0.05, 0.8));
/** Where they stand in the rows of the lamps: behind all of those. */
const HERS = 20;
const FARTHEST = 70, GIVES_WAY = 0.3;

interface Lamp { source: Object3D; candela: number; radius: number; color: readonly [number, number, number]; cone: number; at: Vector3; way: Vector3; away: number; level: number; hers: boolean; near: number; remove(): void }

export class Lamps {
  private readonly all: Lamp[] = [];
  private readonly lit: Lamp[] = [];
  /** Those that burn and are not hers. */
  readonly others: Lamp[] = [];
  constructor(private readonly table: Table) {}

  /** `cone`: half angle in radians, along -Z of `source` as with three's cameras. `color` is taken at luminance 1. `soft`, square metres: falls off as if it were so wide, for a light that shall reach the fronts without burning out the road. */
  add = (source: Object3D, { candela, radius, color, cone, soft = 0 }: { candela: number; radius: number; color: readonly [number, number, number]; cone?: number; soft?: number }): { candela: number; near: number; remove(): void } => {
    const y = Math.max(1e-4, color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722);
    const lamp: Lamp = {
      source, candela, radius, color: [color[0] / y, color[1] / y, color[2] / y], cone: cone === undefined ? -2 - soft : Math.cos(cone), at: new Vector3(), way: new Vector3(), away: 0, level: 0, hers: false, near: 1,
      remove: () => { for (const list of [this.all, this.lit]) { const i = list.indexOf(lamp); if (i >= 0) list.splice(i, 1); } },
    };
    this.all.push(lamp);
    return lamp;
  };
  update(eye: Vector3, seconds: number, cut: boolean): void {
    const { all, lit } = this, step = cut ? 1 : seconds / GIVES_WAY;
    for (const f of all) {
      f.at.setFromMatrixPosition(f.source.matrixWorld); // made for this picture already
      let on = f.candela > 0;
      f.hers = false;
      for (let o: Object3D | null = f.source; o; o = o.parent) { if (!o.visible) on = false; if (o.name === 'courier' || o.name.startsWith('fx.exhaust')) f.hers = true; if (!o.parent && !(o as N).isScene) on = false; }
      f.away = on ? Math.max(0, f.at.distanceTo(eye) - f.radius) : Infinity;
    }
    all.sort((a, b) => a.away - b.away);
    const last = Math.min(all[BURN - 1]?.away ?? Infinity, FARTHEST);
    for (let i = lit.length - 1; i >= 0; i--) {
      const f = lit[i]!;
      f.level = f.hers && f.away <= last ? 1 : Math.min(1, f.level + (f.away <= last ? step : -step)); // her fire does not wait
      if (f.level <= 0 || f.away === Infinity) { f.level = 0; lit.splice(i, 1); }
    }
    for (const f of all) {
      if (lit.length === MOST || f.away > last || f.away === Infinity) break;
      if (!lit.includes(f)) { f.level = f.hers ? 1 : Math.min(1, step); lit.push(f); }
    }
    this.others.length = 0;
    lit.forEach((f, i) => {
      const k = (f.candela / 10000) * f.level;
      if (!f.hers && f.candela > 0) this.others.push(f);
      const { elements: e } = f.source.matrixWorld;
      f.way.set(-e[8]!, -e[9]!, -e[10]!).normalize();
      this.table.set(ROW.lampAt, i, f.at.x, f.at.y, f.at.z, f.radius);
      this.table.set(ROW.lampLight, i, f.color[0] * k, f.color[1] * k, f.color[2] * k, 0.0025);
      // One without a cone needs no direction: there stands how much of it she herself gets (`near`), whose light goes out at once while the street still glows.
      if (f.cone < -2) this.table.set(ROW.lampWay, i, f.near, 0, 0, f.cone); else this.table.set(ROW.lampWay, i, f.way.x, f.way.y, f.way.z, f.cone);
    });
    this.table.set(ROW.count, 0, lit.length, 0, 0, 0);
  }

  private each(position: N, work: (way: N, light: N, size: N, held: (light: N, most: N) => N, jets: N) => void, exact = false): void {
    Loop({ start: int(0), end: int(this.table.get(ROW.count, int(0)).x).toVar(), type: 'int', condition: '<' }, ({ i }: N) => {
      const f = this.table.get(ROW.lampAt, i).toVar(), r = f.w, to = f.xyz.sub(position).toVar(), d2 = to.dot(to).toVar();
      If(d2.lessThan(r.mul(r)), () => {
        const light = this.table.get(ROW.lampLight, i).toVar(), aim = this.table.get(ROW.lampWay, i).toVar(), way = to.div(d2.max(1e-4).sqrt()).toVar();
        const edge = d2.div(r.mul(r)).oneMinus(), cone = t['smoothstep'](aim.w, aim.w.add(0.12), way.negate().dot(aim.xyz));
        const soft = aim.w.negate().sub(2).max(0).toVar();
        // Only the light of her jets has a soft core, and only that is held back as film would do it: the brighter, the less it still gains.
        const held = (l: N, most: N): N => l.div(l.x.max(l.y).max(l.z).div(most).mul(t['step'](0.5, soft)).add(1));
        work(way, light.rgb.mul(edge.mul(edge)).mul(cone).div(d2.add(light.w).add(exact ? 0 : soft)).mul(exact ? mix(float(1), NEAR.x.mul(aim.x), t['step'](0.5, soft)) : 1).toVar(), light.w.div(d2.add(light.w)).sqrt(), held, t['step'](0.5, soft));
      });
    });
  }
  /** Light on a surface. */
  readonly irradiance = Fn(([position, normal]: [N, N]) => {
    const sum = vec3(0).toVar();
    this.each(position, (way, light) => sum.addAssign(light.mul(way.dot(normal).add(0.1).div(1.1).max(0))));
    return sum;
  });
  /** That of her jets alone, on ground that faces up: broken stone throws it to all sides, however wet it is. Gathered under her: with the plain cosine the whole width of the road went on and off with the button. */
  readonly pool = Fn(([position]: [N]) => {
    const sum = vec3(0).toVar();
    this.each(position, (way, light, _, __, jets) => sum.addAssign(light.mul(way.y.max(0).pow(3)).mul(jets)));
    return sum;
  });
  /** The same on her. The film would have to be stopped down for a calf half a metre from the flame: she takes a small share of it, and beyond so much light (lux / 10,000) it hardly rises. */
  readonly onHer = Fn(([position, normal]: [N, N]) => {
    const all = vec3(0).toVar();
    this.each(position, (way, light, _, held) => all.addAssign(held(light.mul(way.dot(normal).add(0.1).div(1.1).max(0)), NEAR.y)), true);
    return all;
  });
  /** Its image in a surface of this roughness that mirrors `direction` towards the camera (GGX): on a wet floor a long streak towards the eye. */
  readonly mirrored = Fn(([position, direction, roughness]: [N, N, N]) => {
    const sum = vec3(0).toVar();
    const view = cameraPosition.sub(position).normalize().toVar(), normal = view.add(direction).normalize().toVar(), nv = normal.dot(view).clamp(0.02, 1).toVar();
    this.each(position, (way, light, size, held) => {
      const a = roughness.mul(roughness).add(size.mul(0.4)).clamp(0.02, 1).toVar(), a2 = a.mul(a).toVar();
      const nl = normal.dot(way).max(0).toVar(), nh = normal.dot(way.add(view).normalize()).clamp(0, 1);
      const d = nh.mul(nh).mul(a2.sub(1)).add(1).toVar(), shape = a2.div(d.mul(d).mul(Math.PI));
      const seen = float(0.5).div(nl.mul(nv.mul(nv).mul(a2.oneMinus()).add(a2).sqrt()).add(nv.mul(nl.mul(nl).mul(a2.oneMinus()).add(a2).sqrt())).max(1e-4));
      sum.addAssign(held(light.mul(shape.mul(seen).mul(nl)).mul(4).toVar(), GLARE).min(vec3(1)));
    });
    return sum;
  });
  /** One of her flames: from the mouth of the nozzle, `way` as long as it burns, how strong (0 none). */
  flame(side: 0 | 1, from: Vector3, way: Vector3, strength: number): void {
    this.table.set(ROW.lampAt, HERS + side, from.x, from.y, from.z, strength);
    this.table.set(ROW.lampWay, HERS + side, way.x, way.y, way.z, 0);
  }
  /** Their image in what mirrors `direction` towards the camera: two thin strokes that fly along in the windows beside her. A single dot for both said nothing. */
  readonly flames = Fn(([position, direction, roughness]: [N, N, N]) => {
    const sum = vec3(0).toVar(), first = this.table.get(ROW.lampAt, int(HERS)).toVar();
    If(first.w.greaterThan(0).and(roughness.lessThan(0.5)), () => {
      for (const side of [0, 1]) {
        const from = side ? this.table.get(ROW.lampAt, int(HERS + 1)) : first, way = this.table.get(ROW.lampWay, int(HERS + side)).xyz.toVar();
        // Where the mirrored ray and the flame come closest: `s` along the flame, `far` along the ray.
        const to = from.xyz.sub(position).toVar(), b = direction.dot(way).toVar(), d = direction.dot(to).toVar();
        const s = b.mul(d).sub(way.dot(to)).div(way.dot(way).sub(b.mul(b)).max(1e-4)).clamp(0, 1).toVar(), far = d.add(s.mul(b)).toVar();
        const gap = to.add(way.mul(s)).sub(direction.mul(far)), wide = FLAME.y.mul(s.mul(0.5).add(1)).add(roughness.mul(roughness).mul(far).mul(FLAME.z)).toVar();
        const there = gap.dot(gap).div(wide.mul(wide)).negate().exp().mul(FLAME.y).div(wide).mul(s.oneMinus().mul(t['step'](0.05, far)));
        sum.addAssign(mix(vec3(1.1, 1, 0.86), vec3(0.42, 0.66, 1), t['smoothstep'](0, 0.4, s)).mul(there));
      }
      sum.mulAssign(first.w.mul(FLAME.x));
    });
    return sum;
  });
  /** Light that air takes from them, per steradian. */
  readonly glow = Fn(([position]: [N]) => {
    const sum = vec3(0).toVar();
    this.each(position, (_, light, __, held) => sum.addAssign(held(light, CLOUD)));
    return sum.div(4 * Math.PI);
  });
}
