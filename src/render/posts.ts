// The street lamps in the wet road. In the mirrored picture their globes are a dot or less and are left out there; here each of them is worked out exactly,
// for the lean of every stone: that draws the long streak towards the eye, and the joints break it.
import { Vector3 } from 'three';
import type { StreetLayout, StreetPiece } from '../contracts';
import { world } from '../materials/shared';
import { type N, t } from '../materials/tsl';
import { ROW, type Table } from './table';

const { vec3, float, int, Fn, Loop, uniform, renderGroup } = t;
const MOST = 8, FAR = 130;
/** Candela / 10,000: a globe of 20 cm with 20,000 cd/m2 sends 630, and its lens throws the larger part down on the street. 3,000 K at luminance 1. */
const CANDELA = 0.16, WARM = [1.72, 0.88, 0.27] as const;

export class Posts {
  /** x: how bright the streaks are, y: how much longer than the stones' own roughness says. */
  readonly gain: N = uniform(1.4).setGroup(renderGroup);
  private readonly near: Array<{ x: number; y: number; z: number; w: number; away: number }> = Array.from({ length: MOST }, () => ({ x: 0, y: 0, z: 0, w: 0, away: Infinity }));
  constructor(private readonly table: Table) {}

  /** `burns`: see Burning. */
  update(eye: Vector3, pieces: ReadonlyArray<StreetPiece>, layout: StreetLayout, burns: ReadonlyMap<string, number>): void {
    const { near, table } = this;
    let n = 0;
    for (const p of pieces) {
      const name = p.block ?? p.crossing!, { lights } = p.block ? layout.blocks[p.block] : layout.crossings[p.crossing!];
      if (lights) for (const l of lights) {
        if (l.kind !== 'lamp') continue;
        at.set(l.x, l.y, -l.at).applyMatrix4(p.entry);
        const ahead = eye.z - at.z, away = at.distanceTo(eye);
        if (ahead < -12 || away > FAR) continue;
        const w = (burns.get(`${name} ${l.name}`) ?? 1) * CANDELA * Math.min(1, (FAR - away) / 30) * Math.min(1, (ahead + 12) / 6);
        if (w <= 0) continue;
        // The nearest eight, in order.
        let i = Math.min(n, MOST - 1);
        if (n === MOST && near[i]!.away <= away) continue;
        const free = near[i]!;
        for (; i > 0 && near[i - 1]!.away > away; i--) near[i] = near[i - 1]!;
        free.x = at.x; free.y = at.y; free.z = at.z; free.w = w; free.away = away;
        near[i] = free;
        if (n < MOST) n++;
      }
    }
    for (let i = 0; i < n; i++) { const l = near[i]!; table.set(ROW.posts, i, l.x, l.y, l.z, l.w); }
    table.set(ROW.count, 2, n, 0, 0, 0);
  }

  /** What stone and water of a wet road send of them to the eye, before Fresnel: x for the stone, y for the water. Call it inside a `Fn`. */
  readonly streaks = Fn(([position, view, stone, water, rough]: [N, N, N, N, N]) => {
    const sum = float(0).toVar(), clear = float(0).toVar(), nv = stone.dot(view).clamp(0.03, 1).toVar(), wv = water.dot(view).clamp(0.03, 1).toVar();
    // Far off one dot holds many ripples, and in the rain many rings: their image grows wider and fainter instead of flickering.
    const off = t['cameraPosition'].sub(position).length().toVar(), far = off.mul(0.0012).min(0.06).add(world.rain.mul(off.mul(0.008).min(0.09))).toVar();
    const lobe = (normal: N, facing: N, a: N, way: N, half: N): N => {
      const nl = normal.dot(way).max(0).toVar(), nh = normal.dot(half).clamp(0, 1).toVar(), a2 = a.mul(a).toVar();
      const d = nh.mul(nh).mul(a2.sub(1)).add(1).toVar();
      // Shadowing after Hammon 2017: near enough, and no root.
      return a2.div(d.mul(d).mul(Math.PI)).mul(nl).mul(float(0.5).div(t['mix'](nl.mul(facing).mul(2), nl.add(facing), a).max(1e-3)));
    };
    Loop({ start: int(0), end: int(this.table.get(ROW.count, int(2)).x).toVar(), type: 'int', condition: '<' }, ({ i }: N) => {
      const l = this.table.get(ROW.posts, i).toVar(), to = l.xyz.sub(position).toVar(), d2 = to.dot(to).max(0.5).toVar(), away = d2.sqrt().toVar(), way = to.div(away).toVar(), half = way.add(view).normalize().toVar();
      const light = l.w.div(d2).toVar(), wide = float(0.06).div(away);
      sum.addAssign(light.mul(lobe(stone, nv, rough.mul(rough).add(wide).clamp(0.02, 1).toVar(), way, half)).min(0.6));
      clear.addAssign(light.mul(lobe(water, wv, wide.add(0.008).add(far).toVar(), way, half)).min(2));
    });
    return t['vec2'](sum, clear).mul(this.gain);
  });
  /**
   * What they throw on her as she flies past: x the light on a surface (lux / 10,000), y what the nap of her cloth sends on to the eye of those that stand
   * behind her, per steradian. The grid of the bake is too wide for that: in it one lamp is as even as the next. Call it inside a `Fn`.
   */
  readonly onto = Fn(([position, normal, view]: [N, N, N]) => {
    const sum = t['vec2'](0).toVar();
    Loop({ start: int(0), end: int(this.table.get(ROW.count, int(2)).x).toVar(), type: 'int', condition: '<' }, ({ i }: N) => {
      const l = this.table.get(ROW.posts, i).toVar(), to = l.xyz.sub(position).toVar(), d2 = to.dot(to).max(1.5).toVar(), way = to.div(d2.sqrt()).toVar(), light = l.w.div(d2).toVar();
      const facing = way.dot(normal).toVar(), behind = way.dot(view).negate().max(0).toVar();
      sum.addAssign(t['vec2'](light.mul(facing.max(0)), light.mul(facing.add(0.45).max(0)).mul(behind.mul(behind).mul(0.8).add(0.2))));
    });
    return sum.mul(this.gain);
  });
  readonly tint: N = vec3(...WARM);
}
const at = new Vector3();
