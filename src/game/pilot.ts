/**
 * Plays with nothing but the button. It flies the real machine a few seconds ahead in its head, towards a handful of heights, and takes the best. Owner: O5.
 * It knows what a player can see: hazards, hatches and tokens within `LOOK` seconds.
 */
import type { GameContext, HazardModel, HazardSpec } from '../contracts';
import { copyFlight, type Flight, G, liftFlight, newFlight, paceAt, stepFlight, TOP, type Turbine, TURBINES } from './flight';
import { MIDDLE, TALL, throwsAt } from './planner';
import { ABOVE, ASIDE, type Bounds, boundsOf } from './shapes';

const LOOK = 2.6, EVERY = 6; // seconds seen ahead, steps between two decisions
const HEIGHTS = [0, 0.35, 1.2, 2.2, 3.2, 4.2, 5.2, 6.2, 7.2, 8.2, 9.2, 10.2, 11.2, 12.2];
const SLOW = 1 / 40; // step of the flights in its head
const LEAN = 0.75;   // metres that her body reaches ahead of and behind her soles

interface Goal { at: number; y: number; kind: 0 | 1 | 2 }
interface Seen { spec: HazardSpec; model: HazardModel; z0: number; z1: number }

/** What it would do in an empty street, bar by bar: up to the roofs, down to a hand above the road, a few steps on it, up again. */
const MOODS = [8.5, 0.35, 0, 6, 10.5, 3, 0.3, 0, 9, 5];
const wish = (distance: number): number => MOODS[Math.max(0, Math.floor(distance / (13 + distance / 400))) % MOODS.length]!;

/** Whether the button must be down to come to `goal` and stay there. */
export function wants(s: Flight, goal: number, soft = false): boolean {
  if (goal <= 0) {
    // Down to the road. Who can play catches herself with one short burn just above it; every third time she comes down hard.
    if (!soft || s.v > -3.4 || Math.floor(s.distance / 90) % 3 === 0) return false;
    return s.y < (s.v * s.v - 9) / 30 - s.v * 0.085;
  }
  // Where would she be if she burned now, or let go, until she is calm?
  const v = s.v + (s.thrust - 0.5) * 1.6;
  return s.y + (v < 0 ? -(v * v) / 26 : (v * v) / (2 * G)) < goal;
}

export class Pilot {
  private readonly now = newFlight();
  private readonly try = newFlight();
  private readonly seen: Seen[] = [];
  private readonly spare: Seen[] = [];
  private readonly goals: Goal[] = [];
  private count = 0;
  private readonly known = new Map<number, Bounds>();
  private readonly band = { low: 0, high: 0 };
  /** Only through, for the checker: no tokens, no wishes, more room. */
  careful = false;
  /** How much room it wants to a hazard, metres. A person wants more than a bot. */
  space = 0.22;
  /** From how near on it would rather be further away, metres: a person aims for the middle of a gap. 0 is a bot that only counts what touches. */
  ease = 0;
  private goal = 0;
  private wait = 0;
  private last = Infinity;
  /** What the best plan costs: 1000 and more means it sees no way. */
  worst = 0;

  reset(): void {
    this.goal = this.wait = this.worst = 0;
    this.last = Infinity;
    this.known.clear();
  }

  /** `flight`: her machine as the game has it. `heeds`: whether it notices a hazard at all. */
  sample(ctx: GameContext, flight: Flight, time: number, heeds: (h: HazardSpec) => boolean, turbine: Turbine = TURBINES[0]!): boolean {
    if (time < this.last) this.reset();
    this.last = time;
    if (this.wait-- <= 0) {
      this.wait = (this.careful ? 2 * EVERY : EVERY) - 1;
      this.think(ctx, flight, time, heeds, turbine);
    }
    return wants(flight, this.goal, !this.careful);
  }

  private think(ctx: GameContext, flight: Flight, time: number, heeds: (h: HazardSpec) => boolean, turbine: Turbine): void {
    const { seen, spare, now } = this, reach = flight.distance + Math.max(paceAt(flight.distance), 9) * LOOK;
    copyFlight(flight, now);
    while (seen.length) spare.push(seen.pop()!);
    for (const p of ctx.pieces) for (const h of p.hazards) {
      const model = ctx.hazards.get(h.kind);
      if (!model || h.at > reach + 4 || h.at < flight.distance - 8 || !heeds(h)) continue;
      let b = this.known.get(h.id);
      if (!b) this.known.set(h.id, (b = boundsOf(model, h, { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 }, 0, h.period || 1, 12, 0)));
      // What stands beside her lane or far above it is nothing to fly around.
      if (h.x + b.x0 > ASIDE || h.x + b.x1 < -ASIDE || b.y0 > ABOVE) continue;
      const s = spare.pop() ?? ({} as Seen);
      s.spec = h; s.model = model; s.z0 = h.at - b.z1; s.z1 = h.at - b.z0;
      seen.push(s);
    }
    this.count = 0;
    if (!this.careful) for (const p of ctx.pieces) {
      if (p.startDistance > reach || p.startDistance + p.length < flight.distance) continue;
      for (const d of p.deliveries) if (d.state === 'open') this.aim(throwsAt(d.at), d.hatch.y, 0, flight.distance, reach);
      for (const o of p.tokens) if (!o.taken) this.aim(o.at, o.y, 1, flight.distance, reach);
      for (const o of p.helpers) if (!o.taken) this.aim(o.at, o.y, 2, flight.distance, reach);
    }
    // The height it would like without any danger: the next hatch, the next tokens, or a slow wander from the road to the roofs.
    // First until the next hazard is behind her, then on from there: the four best ways to begin, each with every way to go on.
    let next = Infinity;
    for (let i = 0; i < seen.length; i++) if (seen[i]!.z1 + LEAN > flight.distance) next = Math.min(next, seen[i]!.z1);
    // Two that stand together count as one, also when the lower one is longer.
    for (let more = true; more;) {
      more = false;
      for (let i = 0; i < seen.length; i++) if (seen[i]!.z0 < next + 3 && seen[i]!.z1 > next) { next = seen[i]!.z1; more = true; }
    }
    next += LEAN + 0.1;
    const { firsts } = this;
    for (let i = 0; i < firsts.length; i++) firsts[i]!.cost = Infinity;
    for (let i = 0; i < HEIGHTS.length; i++) this.begin(HEIGHTS[i]!, time, next, turbine);
    // Between two of its heights, when there is something to gain.
    const middle = firsts[0]!.goal;
    for (let k = -1; k < 2; k += 2) if (middle + k * 0.5 > 0.1 && middle + k * 0.5 < TOP) this.begin(middle + k * 0.5, time, next, turbine);
    let best = Infinity, choice = this.goal;
    for (let i = 0; i < firsts.length; i++) {
      const f = firsts[i]!;
      if (f.cost >= best) continue;
      let rest = f.time >= time + LOOK ? 0 : Infinity;
      // The checker is content with the first way that is free to the end.
      if (rest > 0) for (let k = 0; k < HEIGHTS.length && !(this.careful && rest < 1); k += 2) rest = Math.min(rest, this.fly(f.end, HEIGHTS[k]!, f.time, time, Infinity, turbine, 0.9));
      if (f.cost + rest < best) { best = f.cost + rest; choice = f.goal; }
    }
    this.worst = best;
    this.goal = choice;
  }
  private readonly firsts = Array.from({ length: 4 }, () => ({ cost: Infinity, goal: 0, time: 0, end: newFlight() }));
  private until = 0;
  private begin(goal: number, time: number, next: number, turbine: Turbine): void {
    const cost = this.fly(this.now, goal, time, time, next, turbine) + Math.abs(goal - this.goal) * 0.05 + Math.abs((this.careful ? 5 : wish(this.now.distance)) - goal) * (this.careful ? 0.02 : 0.11), { firsts } = this;
    let i = firsts.length - 1;
    if (cost >= firsts[i]!.cost) return;
    const f = firsts[i]!;
    while (i > 0 && firsts[i - 1]!.cost > cost) { firsts[i] = firsts[i - 1]!; i--; }
    firsts[i] = f;
    f.cost = cost;
    f.goal = goal;
    f.time = this.until;
    copyFlight(this.try, f.end);
  }

  private aim(at: number, y: number, kind: 0 | 1 | 2, from: number, to: number): void {
    if (at <= from || at > to) return;
    const g = (this.goals[this.count++] ??= { at, y, kind });
    g.at = at; g.y = y; g.kind = kind;
  }

  /** What it costs to go to this height from here on, until `end` metres or the end of its sight. */
  private fly(start: Flight, goal: number, t: number, time: number, end: number, turbine: Turbine, later = 0.4): number {
    // It decides ten times a second and falls a metre in that time: the checker leaves more room to what comes after the next.
    const { try: s, seen, band } = this, SPACE = this.careful ? later : this.space;
    copyFlight(start, s);
    let cost = 0;
    while (t < time + LOOK && s.distance < end) {
      const from = s.distance;
      stepFlight(s, wants(s, goal, !this.careful), SLOW, turbine);
      t += SLOW;
      for (let i = 0; i < seen.length; i++) {
        const h = seen[i]!;
        if (s.distance + LEAN < h.z0 || from - LEAN > h.z1) continue;
        h.model.closed(h.spec, t, band);
        if (h.model.effect === 'lift') {
          // Steam is no danger, only a push. Where it takes her is what counts.
          if (s.y < band.high) liftFlight(s, SLOW);
          continue;
        }
        const into = Math.min(s.y + TALL + SPACE - band.low, band.high - (s.y - SPACE));
        if (into <= 0) {
          if (this.ease > 0 && into > -this.ease) cost += 0.12 * (1 + into / this.ease);
          continue;
        }
        // The later the trouble, the less it counts: it will plan again before that.
        const weight = (h.model.effect === 'graze' ? 2 : 100) * (1.2 - (0.8 * (t - time)) / LOOK);
        cost += weight * Math.min(1, into) + (into > SPACE && h.model.effect === 'solid' ? weight * 4 : 0);
      }
      const near = 1 - (0.6 * (t - time)) / LOOK;
      for (let i = 0; i < this.count; i++) {
        const g = this.goals[i]!;
        if (g.at <= from || g.at > s.distance) continue;
        const off = Math.abs(s.y + MIDDLE - g.y);
        if (g.kind === 0) cost += near * (Math.min(3, 1.6 * Math.max(0, off - 0.4)) - 2);
        else if (off < 0.8) cost -= (g.kind === 1 ? 0.55 : 1.5) * near;
      }
    }
    this.until = t;
    return cost;
  }
}
