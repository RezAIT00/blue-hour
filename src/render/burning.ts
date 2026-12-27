// Which lamps burn at first light. The bake holds the light of all of them in one layer; here every 2.7 m of either side of the street has its own share of it,
// so that lamps go out one after another and every second shop is dark. Until full night all of it is 1 and costs one question.
import type { StreetLayout } from '../contracts';
import { type N, t } from '../materials/tsl';
import { ROW, type Table } from './table';

const { float, select, mix, Fn, If, uniform, renderGroup, int } = t;
/** Cells along the ring, for each side. */
const CELLS = 120, WIDE = 24;
/** How far the light of a shop and of a lamp reaches along the street, metres, and what they weigh beside one another. */
const SHOP = { far: 4.5, weight: 1 }, LAMP = { far: 7, weight: 0.7 }, ACROSS = 6, REST = 0.06;
/** One source: middle and half its length along the ring, side, when it goes out (0 full night, 1 first light, more than 1: never). */
interface Source { name: string; at: number; half: number; right: boolean; off: number; lamp: boolean }
const part = (x: number) => x - Math.floor(x);

/** Windows burn brighter than they were painted: they throw more light than one sees of them (`SPILL` in art/light/loop.py), and the brightest shall reach white. */
const SHINE = 1.4;

export class Burning {
  /** Of the whole layer. */
  readonly weight: N = uniform(1).setGroup(renderGroup);
  private readonly dawn: N = uniform(0).setGroup(renderGroup);
  private sources: Source[] = [];
  private long = 1;
  private was = -1;
  /** How bright each lamp and shop is now, 0 to 1, by the name of its block and its own. */
  readonly now = new Map<string, number>();
  constructor(private readonly table: Table) {}

  /** `begins`: metres from the beginning of the ring to each part. */
  lay(layout: StreetLayout, begins: ReadonlyMap<string, number>, long: number): void {
    this.long = long;
    this.sources = [];
    let shops = 0, lamps = 0;
    for (const [name, piece] of Object.entries({ ...layout.blocks, ...layout.crossings })) for (const l of piece.lights ?? []) {
      const lamp = l.kind === 'lamp', k = lamp ? lamps++ : shops++;
      // Lamps look at the sky, each with its own eye: two of nine are late. Every second shop goes home before that.
      const off = lamp ? (part(k * 0.618 + 0.3) > 0.78 ? 2 : 0.4 + 0.55 * part(k * 0.618 + 0.3)) : part(k * 0.618) < 0.5 ? 0.08 + 0.6 * part(k * 0.377) : 2;
      this.sources.push({ name: `${name} ${l.name}`, at: begins.get(name)! + l.at, half: l.width / 2, right: l.side === 'right', off, lamp });
    }
    this.was = -1;
  }
  /** `night` as everywhere: 1 full night, 2 first light. */
  update(night: number): void {
    const time = Math.max(0, Math.min(1, night - 1));
    this.dawn.value = time > 0 ? 1 : 0;
    if (Math.abs(time - this.was) < 0.001 || (time === 0 && this.was === 0)) return;
    this.was = time;
    const { sources, long } = this, burns = sources.map((s) => 1 - Math.max(0, Math.min(1, (time - s.off) / 0.03)));
    sources.forEach((s, k) => this.now.set(s.name, burns[k]!));
    for (let side = 0; side < 2; side++) for (let i = 0; i < CELLS; i++) {
      const at = ((i + 0.5) / CELLS) * long;
      let all = REST, on = REST, window = -1, near = Infinity, globe = 1;
      sources.forEach((s, k) => {
        const d = Math.abs(at - s.at), away = Math.max(0, Math.min(d, long - d) - s.half), same = s.right === (side === 1), { far, weight } = s.lamp ? LAMP : SHOP, r = Math.hypot(away, same ? 0 : ACROSS) / far, w = weight * Math.exp(-r * r);
        all += w; on += w * burns[k]!;
        if (!s.lamp && same && away < 0.01) window = burns[k]!;
        if (s.lamp && same && away < near) { near = away; globe = burns[k]!; }
      });
      // Behind windows that belong to no shop somebody gets up, or sleeps.
      if (window < 0) window = part(Math.floor(at / 5.3) * 0.618 + side * 0.4) < 0.6 ? 1 - Math.max(0, Math.min(1, (time - 0.2) / 0.03)) : 1;
      const cell = side * CELLS + i;
      this.table.set(ROW.burns + Math.floor(cell / WIDE), cell % WIDE, on / all, window, globe, 0);
    }
  }

  private cell(i: N, right: N): N { const k = int(i).add(select(right, int(CELLS), int(0))).toVar(); return this.table.at(k.mod(int(WIDE)), k.div(int(WIDE)).add(int(ROW.burns))); }
  private at(along: N): N { return along.div(this.long).fract().mul(CELLS); }
  /** Share of the baked light of the lamps that is there. `along`: metres on the ring, `right`: whether it lies east of the middle. */
  readonly light = (along: N, right: N): N => Fn(() => {
    const share = float(1).toVar();
    If(this.dawn.greaterThan(0.5), () => {
      const x = this.at(along).sub(0.5).toVar(), first = x.floor().toVar(), one = (k: N): N => this.cell(k.add(CELLS).mod(CELLS), right).x;
      share.assign(mix(one(first), one(first.add(1)), x.sub(first)));
    });
    return share.mul(this.weight);
  })();
  /** Whether the window or the lamp that stands here shines itself. */
  readonly source = (along: N, right: N, globe: boolean): N => Fn(() => {
    const share = float(1).toVar();
    If(this.dawn.greaterThan(0.5), () => { const c = this.cell(this.at(along).floor().min(CELLS - 1), right).toVar(); share.assign(globe ? c.z : c.y.mul(0.997).add(0.003)); });
    return share.mul(this.weight).mul(globe ? 1 : SHINE);
  })();
}
