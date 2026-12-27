// The light her jets throw on the street: road, roofs, fronts, rain and vapour. The flame itself and the small light at its lip are S4's (src/fx/jets.ts).
// It is there in the picture in which she burns. On her it goes with the flame, off is off; on the street it dies away within `fades` seconds, slowly at first: whoever presses four
// times a second sees an even glow and no flashes (O1, 07:46: the lower third of the picture went from dark to white with every press).
import { Object3D, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import type { Lamps } from './lamps';

/** Candela at full thrust at blue hour (a street lamp has 1,600), how far it reaches, how soft it is (see Lamps.add), how far down the plume it sits (metres), how long the street keeps it (seconds), by how much ignition goes over it for how long (seconds), and at which thrust the flame goes out on the way down (S4, 06:53). */
export const BURNER = { candela: 1250, aloft: 3000, reach: 13, soft: 5, down: 0.42, fades: 0.4, kick: 0.35, kicks: 0.12, out: 0.4, color: [1.25, 0.94, 0.6] as [number, number, number] };
/** `aloft` is what the flame has. Close over the road only `candela` of it arrives, or every press would whiten the lower third of the picture; between these heights of her feet (metres) it grows. */
const LOW = 0.6, HIGH = 3.2;
/** At night the picture is exposed longer: so much of that the flame gives back close over the road, or it would burn it out. */
const HOLDS = 0.6, DUSK = 1.65;

export class Burner {
  private readonly source = new Object3D();
  private readonly lamp;
  private readonly place = new Vector3();
  private readonly way = new Vector3();
  private readonly sum = new Vector3();
  private since = 1;
  private was = 0;
  private dying = false;
  private shown = false;
  /** Light on the street: what it had when the flame went back, and how long ago. */
  private peak = 0;
  private gone = 0;
  constructor(private readonly lamps: Lamps) {
    this.source.name = 'fx.exhaust.light'; // hers, as the lamps know her
    this.lamp = lamps.add(this.source, { candela: 0, radius: BURNER.reach, soft: BURNER.soft, color: BURNER.color });
  }
  /** Every picture, after everybody has moved and before the lamps are asked. */
  update(ctx: GameContext, seconds: number, exposure: number): void {
    const { source, lamp, place, way, sum } = this, thrust = ctx.forced.empty || !ctx.courierVisual ? 0 : Math.max(0, Math.min(1, ctx.courier.thrust));
    // Thrust runs out over a few pictures after the button; the light of a flame goes with the square of it.
    this.since = thrust > this.was + 0.02 && this.was < 0.25 ? 0 : this.since + seconds;
    // On the way down the flame goes out before the push has gone.
    const left = thrust < this.was - 1e-4 || (this.dying && thrust <= this.was) ? Math.max(0, Math.min(1, (thrust - BURNER.out) / 0.2)) : 1;
    this.dying = left < 1;
    this.was = thrust;
    const burns = left * thrust * thrust * (1 + BURNER.kick * Math.max(0, 1 - this.since / BURNER.kicks));
    // The street does not get the kick of ignition.
    const now = left * thrust * thrust, over = (this.gone + seconds) / BURNER.fades, rest = ctx.forced.empty || !ctx.courierVisual || over >= 1 ? 0 : this.peak * (1 - over * over);
    const street = Math.max(now, rest);
    if (now >= rest) { this.peak = now; this.gone = 0; } else this.gone += seconds;
    const up = Math.max(0, Math.min(1, (ctx.courier.altitude - LOW) / (HIGH - LOW)));
    lamp.candela = street < 0.004 ? 0 : (BURNER.candela + (BURNER.aloft - BURNER.candela) * up * up * (3 - 2 * up)) * street * Math.min(1, (DUSK / Math.max(0.1, exposure)) ** (HOLDS * (1 - up)));
    lamp.near = burns < 0.004 ? 0 : burns / Math.max(street, 0.004);
    if (!lamp.candela) { if (this.shown) for (const side of [0, 1] as const) this.lamps.flame(side, place, way, 0); this.shown = false; return; }
    this.shown = true;
    if (source.parent !== ctx.world) ctx.world.add(source);
    sum.set(0, 0, 0);
    for (const side of ['left', 'right'] as const) {
      ctx.courierVisual.nozzle(side, place, way);
      if (way.lengthSq() < 1e-6) way.set(0, -1, 0);
      sum.addScaledVector(place, 0.5).addScaledVector(way.normalize(), 0.5 * BURNER.down * (0.4 + 0.6 * thrust));
      this.lamps.flame(side === 'left' ? 0 : 1, place, way.multiplyScalar(0.43 + 0.885 * thrust), burns < 0.004 ? 0 : Math.min(1.2, burns)); // as long as S4's (`plumeLength` in src/fx/pulse.ts)
    }
    source.position.copy(sum);
    source.updateMatrixWorld(true);
  }
}
