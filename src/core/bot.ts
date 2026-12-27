import type { GameContext, HazardSpec } from '../contracts';
import type { MutableInput } from './input-log';
import { hashString } from './random';

const G = 12, LOOK = 1.7; // seconds ahead
/** Plays with nothing but the button, by what a player could see: the next hazards, open hatches and tokens. `skill` is the share of hazards it reacts to. */
export class Bot {
  enabled = false;
  skill = 1;
  private readonly band = { low: 0, high: 0 };

  sample(ctx: GameContext, seed: number, time: number, out: MutableInput): void {
    const { courier: c, pieces } = ctx;
    let goal = 3.2 + 1.8 * Math.sin(time * 0.7 + seed); // without anything to do it wanders, so that films show the whole range
    let next: HazardSpec | null = null;
    for (const p of pieces) {
      for (const h of p.hazards) {
        if (h.at < c.distance - 2 || h.at > c.distance + c.speed * LOOK || (next && next.at < h.at)) continue;
        if (this.skill >= 1 || (hashString(`bot${h.id}`, seed) % 1000) / 1000 < this.skill) next = h;
      }
      for (const d of p.deliveries) if (!next && d.state === 'open' && d.at > c.distance && d.at < c.distance + c.speed * LOOK) goal = d.hatch.y - 1.1;
      for (const t of p.tokens) if (!next && !t.taken && t.at > c.distance + 1 && t.at < c.distance + c.speed * 0.7) { goal = t.y - 1; break; }
    }
    const model = next && ctx.hazards.get(next.kind);
    if (next && model && model.effect === 'solid') {
      model.closed(next, time + Math.max(0, next.at - c.distance) / Math.max(c.speed, 1), this.band);
      const over = this.band.high + 1, under = this.band.low - 2.9; // she is 1.8 m tall
      goal = under < 0.2 && over < 11 ? over : over > 11 || Math.abs(under - c.altitude) < Math.abs(over - c.altitude) ? Math.max(0, under) : over;
    }
    const v = c.velocity.y, ahead = c.altitude + v * 0.22 + (v < 0 ? -0.5 : 0.5) * ((v * v) / G) * 0.25;
    out.burn = ahead < goal;
  }
}
