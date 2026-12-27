/**
 * Lays the street of a run: pieces, hazards, hatches, tokens and helpers, all from the seed. Owner: O5.
 *
 * It first draws a line of flight that can be flown (heights at certain metres, no steeper than the turbine allows) and then sets the hazards against that line:
 * one above it, one below it, or both. So there is a way by construction, and the checker (streets.test.ts) proves it with the real rules.
 */
import { HOUR, HOURS, LONG, type Hour, type HourName } from './hours';
import type { AnchorSpot, BlockId, CrossingId, DeliverySpec, HatchSpot, HazardKind, HazardModel, HazardSpec, HelperKind, HelperSpec, PieceLayout, StreetLayout, StreetPiece, TokenSpec } from '../contracts';
import { Matrix4 } from 'three';
import { paceAt, TOP } from './flight';
import { type Bounds, boundsOf } from './shapes';

export type Mutable<T> = { -readonly [K in keyof T]: T[K] };
export type PlannedHazard = HazardSpec & { readonly anchor: AnchorSpot | null };
export interface Piece extends Mutable<StreetPiece> {
  hazards: PlannedHazard[];
  deliveries: Array<Mutable<DeliverySpec>>;
  tokens: Array<Mutable<TokenSpec>>;
  helpers: Array<Mutable<HelperSpec>>;
}
export interface Wishes { readonly hazard: HazardKind | null; readonly empty: boolean; readonly block: BlockId | null }

export const TALL = 1.85, MIDDLE = 1.0;
/** Seconds from the throw to the tray, the part of it that the parcel is still in her hand, and how many metres before the window she is when it lies there. */
export const THROW = 0.85, LET_GO = 0.14, SHOWN = 4.5;
/** Where on the run she should be level with a window: there she throws. */
export const throwsAt = (at: number): number => at - SHOWN - paceAt(at) * THROW;
/** Metres behind the start line that stand already. */
export const BEFORE = 60;
/** Metres between two loads that hang from the roofs, hoist or platform. The front one climbs in the picture as she comes nearer, so whatever hangs behind it within sight lies across its sling at some moment. */
const APART = 64;
/** From `LONG` on at most about so many metres under an open ceiling. */
const LID = 90;
/** Never higher than this on the planned line: there is air left above her. */
const HIGH = TOP - 2;
/** The underside of something she is to fly over: at the height of her chest it says no, from the second number on she fits under it with a metre to spare. */
const SHUT_BELOW = 1.4, OPEN_BELOW = TALL + 1;

/** Small and quick, one for each run: the street does not depend on what else draws numbers. */
export function randomFrom(seed: number): () => number {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

type Way = 'under' | 'over';
interface Rule {
  readonly ways: ReadonlyArray<Way>;
  /** Where its middle may be, metres above the road. */
  readonly low: number; readonly high: number;
  readonly travel: readonly [number, number];
  readonly period: readonly [number, number];
  /** Hangs or stands on something real, so it needs an anchor where the street has any. */
  readonly held: boolean;
  /** Nothing before this many metres of the run. */
  readonly from: number;
  readonly weight: number;
}
const RULES: Readonly<Record<HazardKind, Rule>> = {
  hoist: { ways: ['under'], low: 3.4, high: 9, travel: [0.5, 0.9], period: [6, 7.5], held: true, from: 0, weight: 3 },
  gondola: { ways: ['under', 'over'], low: 3.5, high: 10, travel: [0.6, 1.6], period: [7, 11], held: true, from: 150, weight: 2.5 },
  scaffoldPole: { ways: ['under', 'over'], low: 2.8, high: 9.5, travel: [0, 0], period: [1, 1], held: true, from: 250, weight: 1.6 },
  tailLift: { ways: ['over'], low: 1.5, high: 1.5, travel: [0, 0], period: [1, 1], held: true, from: 0, weight: 2.5 },
  drone: { ways: ['under', 'over'], low: 2.5, high: 11.5, travel: [0, 0.8], period: [3.2, 5], held: false, from: 0, weight: 1.1 },
  trafficLight: { ways: ['under'], low: 5, high: 7, travel: [0.15, 0.4], period: [3, 4], held: true, from: 0, weight: 3 },
  hangingSign: { ways: ['under', 'over'], low: 3, high: 7, travel: [0.08, 0.25], period: [2.4, 3.2], held: true, from: 200, weight: 1.6 },
  awning: { ways: ['over', 'under'], low: 2.6, high: 4.2, travel: [0.1, 0.3], period: [1.2, 2], held: true, from: 200, weight: 1 },
  steam: { ways: ['over'], low: 1.3, high: 2.4, travel: [0.2, 0.5], period: [4, 6], held: false, from: 600, weight: 1.4 },
  pigeons: { ways: ['over', 'under'], low: 1.2, high: 3, travel: [0.1, 0.3], period: [2, 3], held: false, from: 300, weight: 0.6 },
};

/** A place on the line of flight. `y` is the height of her soles. `row`: checks lead all the way to it. */
export interface Node { readonly at: number; readonly y: number; readonly what: 'hazard' | 'delivery' | 'rest'; readonly row?: boolean }
/** One bar of a phrase: which way past, how high on the line (0 road, 1 top), and how long it takes to get there (1 = the pace of the moment). */
export interface Bar { readonly way: Way | 'gate'; readonly height: number; readonly time: number; readonly first?: ReadonlyArray<HazardKind>; readonly second?: ReadonlyArray<HazardKind>; /** Over a lorry drones wait for their turn, one above the other, up to the line: she has to go over them all. */ readonly queue?: true }
/**
 * Each phrase says one thing, says it again and then turns it round. They come with the hours: one thing at a time before dark, gates at night, two heights
 * one after the other towards the morning. The older ones stay, but are drawn less often the longer they have been known.
 */
const PHRASES: ReadonlyArray<{ readonly name: string; readonly from: number; readonly bars: ReadonlyArray<Bar> }> = [
  { name: 'wave', from: 0, bars: [{ way: 'under', height: 0.05, time: 1 }, { way: 'over', height: 0.55, time: 1.1 }, { way: 'under', height: 0.05, time: 1 }, { way: 'gate', height: 0.45, time: 1.1 }] },
  { name: 'cellar', from: 0, bars: [{ way: 'under', height: 0, time: 1 }, { way: 'under', height: 0, time: 0.8 }, { way: 'over', height: 0.45, time: 1.1 }] },
  { name: 'lorries', from: 0, bars: [{ way: 'over', height: 0.35, time: 1 }, { way: 'under', height: 0.1, time: 1 }, { way: 'over', height: 0.35, time: 1 }, { way: 'gate', height: 0.35, time: 1.2 }] },
  { name: 'stairs', from: 200, bars: [{ way: 'over', height: 0.35, time: 1 }, { way: 'over', height: 0.6, time: 0.85 }, { way: 'over', height: 0.88, time: 0.85 }, { way: 'under', height: 0.05, time: 1.45 }] },
  { name: 'needle', from: 350, bars: [{ way: 'gate', height: 0.4, time: 1.1 }, { way: 'gate', height: 0.65, time: 1 }, { way: 'gate', height: 0.3, time: 1.05 }] },
  { name: 'down', from: 350, bars: [{ way: 'over', height: 0.85, time: 1.3 }, { way: 'gate', height: 0.6, time: 0.9 }, { way: 'gate', height: 0.32, time: 0.9 }, { way: 'under', height: 0, time: 0.9 }] },
  // The steam carries her over what comes next: once with a lorry, then it stands under something and she has to pass between.
  { name: 'kettle', from: 620, bars: [{ way: 'over', height: 0.42, time: 1.15, first: ['steam'] }, { way: 'over', height: 0.4, time: 1.05, first: ['tailLift', 'drone'] }, { way: 'gate', height: 0.48, time: 1.3, first: ['steam'] }] },
  { name: 'saw', from: 900, bars: [{ way: 'under', height: 0.05, time: 0.95 }, { way: 'over', height: 0.5, time: 0.95 }, { way: 'under', height: 0.05, time: 0.95 }, { way: 'over', height: 0.7, time: 1.05 }, { way: 'under', height: 0.1, time: 1.05 }] },
  { name: 'keyholes', from: 1500, bars: [{ way: 'gate', height: 0.3, time: 1.1 }, { way: 'gate', height: 0.62, time: 1.05 }, { way: 'under', height: 0.05, time: 1.2 }, { way: 'gate', height: 0.7, time: 1.3 }] },
  { name: 'laundry', from: 1900, bars: [{ way: 'under', height: 0.3, time: 0.9 }, { way: 'under', height: 0.05, time: 0.85 }, { way: 'gate', height: 0.35, time: 0.95, first: ['steam', 'tailLift'] }, { way: 'over', height: 0.8, time: 1.05 }, { way: 'gate', height: 0.5, time: 1 }] },
];

/** Metre and height of her soles before the first hazard: she tries the button here, and nothing can hit her. */
const LESSON = [[10, 0], [27, 4.2], [47, 0.4], [57.5, 0.35]] as const;
/** So many flights are gentle: for their first half-minute nothing stands in her way, whatever she does with the button. In the next ones, up to `BRIDGE`, the calm ends `EARLY` metres sooner, after a quarter of a minute. Then comes everybody's street. */
export const GENTLE = 3, BRIDGE = 6;
const EARLY = 174;
/** The lens flies on her left: on that side things stand so many metres farther out. */
const LENS = 1.6;
/** The things of the street are there all the same, beside her lane or far above the highest she can fly. `x`: how far out their middle is, `low` and `high`: where it may be. Nothing of them comes nearer than a metre and a half. */
const BESIDE: Readonly<Partial<Record<HazardKind, { readonly x: number; readonly low: number; readonly high: number }>>> = {
  hoist: { x: 4.1, low: 3.4, high: 6.5 }, hangingSign: { x: 4.6, low: 4.5, high: 6.3 }, drone: { x: 3.4, low: 2.4, high: 7.5 }, trafficLight: { x: 3.2, low: 5.4, high: 6.4 }, gondola: { x: 0, low: 17.5, high: 18.2 },
};
/** Metres of the run where they stand, the crossings among them. The last one is behind her after 29 seconds. */
const STANDS = [66, 106, 134, 160, 186, 212, 238, 267, 292] as const;
/** What comes then, still wide and one at a time: twice under, once over. */
const THEN: ReadonlyArray<{ readonly at: number; readonly way: Way; readonly y: number; readonly margin: number; readonly kinds: ReadonlyArray<HazardKind> }> = [
  { at: 334, way: 'under', y: 0.6, margin: 3.9, kinds: ['hoist', 'gondola', 'drone'] },
  { at: 380, way: 'under', y: 1, margin: 3.4, kinds: ['drone', 'gondola'] },
  { at: 428, way: 'over', y: 4.9, margin: 2.7, kinds: ['drone'] },
];
/** Metres of air on either side in the first gate. Up to `ONE` no other comes, and for some `YOUNG` metres everything stands wider and later: a slow thumb must get to half a minute. */
const GATE = 2.3, ONE = 330, YOUNG = 170;
/** The first address is always given, never drawn. */
const FIRST = 100;

interface Frame { readonly start: number; readonly layout: PieceLayout; readonly block: BlockId | null; readonly crossing: CrossingId | null }

/** Metres she can surely climb or drop in so many seconds and be calm again. Measured with flight.ts, see flight.test.ts. */
export const reachIn = (seconds: number): number => Math.max(0, 5 * (seconds - 0.42));

export class Planner {
  /** Everything planned so far, for tests and for the pilot's films. */
  readonly nodes: Node[] = [];
  private readonly random: () => number;
  private readonly frames: Frame[] = [];
  private readonly ahead: PlannedHazard[] = [];
  private made = 0;
  private hazards = 0;
  private things = 0;
  /** Up to where hazards are set. */
  private cursor = 0;
  private lastPhrase = '';
  /** Up to this metre the hour lasts. */
  private until = LONG;
  /** The hours so far, and the metre each began. */
  readonly hours: Array<{ readonly from: number; readonly hour: Hour }> = [];
  private lastKind: HazardKind | null = null;
  /** Where each kind stood last. */
  private readonly lastAt = new Map<HazardKind, number>();
  private twice = false;
  /** Where something closed the ceiling last, and how many drones have been set for that. */
  private lid = LONG - LID;
  private lids = 0;
  /** Where something came for the first time in this street. It is met alone. */
  private newAt = -Infinity;
  /** Two that stand together are being set. */
  private pair = false;
  private nextHelper = 0;
  private lastHelper: HelperKind | null = null;
  private lastAddress = -Infinity;
  private readonly bounds: Bounds = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 };
  private readonly half = new Map<HazardKind, { low: number; high: number; front: number; rear: number }>();

  /** Where the lesson ends and the seed begins. */
  private taught = 158;

  /** One of the first flights, and how many metres sooner its calm ends. */
  private readonly gentle: boolean;
  private readonly early: number;

  /** `flown`: how many flights are behind her. */
  constructor(readonly seed: number, private readonly layout: StreetLayout, private readonly models: ReadonlyMap<HazardKind, HazardModel>, private readonly wishes: Wishes, flown = BRIDGE) {
    this.gentle = flown < BRIDGE;
    this.early = flown < GENTLE ? 0 : EARLY;
    this.random = randomFrom(seed);
    this.nodes.push({ at: 0, y: 0, what: 'rest' });
    // The first one before most runs end: about half a minute.
    this.nextHelper = (this.gentle ? 225 : 230) + this.random() * (this.gentle ? 20 : 90);
    if (!wishes.empty) this.lesson();
  }

  // ---------- The row of pieces ----------

  private frame(i: number): Frame {
    const { layout, frames, wishes } = this, turn = wishes.block === 'broomeSpring' ? 1 : 0;
    while (frames.length <= i) {
      // The first is the crossing behind her, then block, crossing, block ...
      const n = frames.length + 1, last = frames[frames.length - 1], other = ((n >> 1) + turn) % 2 === 0;
      const block: BlockId | null = n % 2 === 0 ? ((((n >> 1) - 1 + turn) % 2 === 0 ? 'canalGrand' : 'broomeSpring')) : null;
      const crossing: CrossingId | null = block ? null : other ? 'spring' : 'grand';
      const part = block ? layout.blocks[block] : layout.crossings[crossing!];
      frames.push({ start: last ? last.start + last.layout.length : -BEFORE, layout: part, block, crossing });
    }
    return frames[i]!;
  }
  private frameAt(at: number): Frame {
    let i = 0;
    while (this.frame(i).start + this.frame(i).layout.length <= at) i++;
    return this.frame(i);
  }

  /** The next piece of the street. `last` is the one before it. */
  next(last: StreetPiece | null): Piece {
    const i = this.made++, f = this.frame(i), end = f.start + f.layout.length;
    if (!this.wishes.empty) while (this.cursor < end + 40) this.phrase();
    const entry = new Matrix4();
    if (last) {
      entry.copy(last.entry);
      entry.elements[13]! += this.frame(i - 1).layout.rise;
      entry.elements[14]! -= last.length;
    } else entry.makeTranslation(0, 0, BEFORE);
    const hazards: PlannedHazard[] = [];
    while (this.ahead.length && this.ahead[0]!.at < end) hazards.push(this.ahead.shift()!);
    const piece: Piece = {
      id: i, seed: (this.seed * 31 + i * 7919) >>> 0, block: f.block, crossing: f.crossing, startDistance: f.start, length: f.layout.length, entry,
      hazards, deliveries: [], tokens: [], helpers: [],
    };
    if (!this.wishes.empty) {
      this.addresses(f, piece);
      this.lead(f.start, end, piece);
    }
    return piece;
  }

  // ---------- Hazards ----------

  private size(kind: HazardKind): { low: number; high: number; front: number; rear: number } {
    let half = this.half.get(kind);
    if (!half) {
      const model = this.models.get(kind)!, rule = RULES[kind], y = (rule.low + rule.high) / 2, out = { low: 0, high: 0 };
      const spec: HazardSpec = { id: 0, kind, at: 0, x: 0, y, side: 'right', travel: 0, period: rule.period[0], phase: 0, size: 1, seed: 1 };
      model.closed(spec, 0, out);
      const b = boundsOf(model, spec, this.bounds, 0, 0, 1);
      half = { low: y - out.low, high: kind === 'hoist' ? 99 : out.high - y, front: b.z1, rear: -b.z0 };
      this.half.set(kind, half);
    }
    return half;
  }

  /** Everybody's first fifteen seconds. They are also the film of the game. */
  private lesson(): void {
    // A picture of one kind wants it at once, whatever the street would allow so early.
    const { hazard } = this.wishes;
    if (hazard && this.models.has(hazard)) {
      this.bar(62, RULES[hazard].ways[0]!, RULES[hazard].ways[0] === 'under' ? 0.6 : 4.6, 1.3, [hazard]);
      this.cursor = 66;
      return;
    }
    // Up, down to a hand above the puddle, up over the lorry, level with the first window, down on the crossing, under the hoist, between two.
    for (const [at, y] of LESSON) this.nodes.push({ at, y, what: 'rest' });
    if (this.gentle) {
      this.stand();
      for (const t of THEN) this.bar(t.at - this.early, t.way, t.y, t.margin, t.kinds);
      this.cursor = this.taught = THEN[THEN.length - 1]!.at - this.early;
      return;
    }
    this.bar(76.2, 'over', 5.7, 1.3, ['tailLift', 'gondola', 'drone']);
    this.bar(128, 'under', 0.6, 2.7, ['hoist', 'gondola', 'drone']);
    this.bar(158, 'gate', 4.3, GATE, ['drone'], ['drone']);
    this.cursor = 158;
  }

  /** Up to here nothing stands in her way: well before the first of `THEN`. */
  private get calm(): number { return THEN[0]!.at - this.early - 20; }
  /** The first half-minute of a gentle flight: up and down along the checks, past things that swing and hover beside her. */
  private stand(): void {
    const { random } = this;
    let last: HazardKind | null = null, up = true, left = random() < 0.5, high = -Infinity;
    for (const at of STANDS) {
      if (at > this.calm) break;
      const frame = this.frameAt(at), kinds: ReadonlyArray<HazardKind> = frame.crossing ? ['trafficLight'] : ['hoist', 'drone', 'gondola', 'hangingSign'];
      const open = kinds.filter((k) => this.models.has(k) && (k !== last || kinds.length === 1) && (k !== 'gondola' || at - high > 90)), kind = open[Math.floor(random() * open.length)];
      const y = up ? 5.2 + random() : 0.3 + random(); // up is where most of the windows are
      up = !up;
      if (kind) {
        const rule = RULES[kind], place = BESIDE[kind]!, anchor = rule.held ? this.anchor(frame, kind, at, 12) : null;
        if (anchor || !rule.held || !frame.layout.anchors.length) {
          // Two of the small ones now and then: she passes between them. What hangs from a house stays on the side of its house.
          const two = kind === 'drone' && random() < 0.5, middle = mix(place.low, place.high, random());
          if (!anchor || kind === 'trafficLight') left = !left;
          for (const x of two ? [-place.x - LENS, place.x] : [left && (!anchor || kind === 'trafficLight') ? -place.x - LENS : place.x]) this.ahead.push({
            id: this.hazards++, kind, at: anchor ? frame.start + anchor.at : at, x, y: middle, side: anchor?.side ?? (x < 0 ? 'left' : 'right'), travel: mix(rule.travel[0], rule.travel[1], random()) * 0.6,
            period: kind === 'hoist' ? 2 * Math.PI * Math.sqrt(Math.max(4, (anchor?.y ?? 17) - middle) / 9.81) : mix(rule.period[0], rule.period[1], random()),
            phase: random(), size: 1, seed: Math.floor(random() * 0x7fffffff), anchor,
          });
          last = kind;
          if (kind === 'gondola') high = at;
        }
      }
      this.nodes.push({ at, y, what: 'rest' });
    }
  }

  private phrase(): void {
    const { random } = this, d = 1 - Math.exp(-this.cursor / 1400), kind = this.gentle ? 1.6 : 1, young = kind * Math.exp(-Math.max(0, this.cursor - this.taught) / (YOUNG * kind)), margin = mix(1.8, 0.62, 1 - Math.exp(-this.cursor / 1100)) + 0.9 * young, beat = mix(2.3, 1.28, d) + 0.5 * young;
    const fresh = this.cursor >= this.until, hour = this.hour(), wide = beat * (hour?.beat ?? 1) * (hour && hour.name !== 'round' ? mix(1, 0.92, clamp((this.cursor - 1500) / 2500, 0, 1)) : 1), air = margin + (hour?.air ?? 0);
    let phrase: { readonly name: string; readonly bars: ReadonlyArray<Bar> };
    if (hour && (fresh || random() < 0.68)) {
      let n = Math.floor(random() * hour.bars.length);
      if (hour.name + n === this.lastPhrase) n = (n + 1) % hour.bars.length;
      phrase = { name: hour.name + n, bars: hour.bars[n]! };
    } else {
      const open = PHRASES.filter((p) => p.from <= this.cursor && p.name !== this.lastPhrase);
      // New ones count double for as long as they are new.
      const count = open.map((p) => (p.from > 0 && this.cursor - p.from < 500 ? 2 : 1));
      let pick = random() * count.reduce((a, b) => a + b, 0), n = 0;
      while (n < open.length - 1 && (pick -= count[n]!) > 0) n++;
      phrase = open[n]!;
    }
    this.lastPhrase = phrase.name;
    // A breath before each phrase. That is where the addresses are.
    let at = this.cursor + wide * mix(0.75, 0.5, d) * paceAt(this.cursor);
    for (let i = 0; i < phrase.bars.length; i++) {
      const bar = phrase.bars[i]!, way = bar.way === 'gate' && at < ONE ? 'over' : bar.way, last = this.nodes[this.nodes.length - 1]!;
      at = Math.max(at, last.at + 2) + bar.time * wide * paceAt(at);
      const seconds = (at - last.at) / paceAt(at), far = reachIn(seconds);
      const y = clamp(clamp(bar.height * HIGH + (random() - 0.5) * 1.6, 0, HIGH), last.y - far, last.y + far);
      this.bar(at, way, Math.max(0, y), air * (i === 0 ? 1.15 : 1), bar.first, bar.second);
      if (bar.queue && this.lastKind === 'tailLift') this.queue(air);
      if (hour?.name === 'swarm' && random() < 0.6) this.beside(at + 5 + random() * 4);
    }
    this.cursor = at;
  }

  /** Fills the air between the lorry that was set last (`close` may have hung a drone above it since) and her line. */
  private queue(air: number): void {
    const { random, ahead, nodes } = this, last = ahead[ahead.length - 1]!, lorry = last.kind === 'tailLift' ? last : ahead[ahead.length - 2]!, half = this.size('drone'), line = nodes[nodes.length - 1]!.y - air, model = this.models.get('tailLift')!, band = { low: 0, high: 0 };
    if (!this.models.has('drone')) return;
    model.closed(lorry, 0, band);
    for (let low = band.high + 0.8; low + half.low + half.high + 0.1 < line; low += half.low + half.high + 1) this.ahead.push({
      id: this.hazards++, kind: 'drone', at: lorry.at, x: 0, y: low + half.low + 0.05, side: 'right', travel: 0.05, period: mix(3.2, 5, random()), phase: random(), size: 1, seed: Math.floor(random() * 0x7fffffff), anchor: null,
    });
    this.lastAt.set('drone', lorry.at);
  }
  /** One of a flight of drones that passes beside her lane, as in the first flights. Nobody can touch it. */
  private beside(at: number): void {
    const { random } = this, place = BESIDE.drone!, rule = RULES.drone, left = random() < 0.5;
    this.ahead.push({
      id: this.hazards++, kind: 'drone', at, x: left ? -place.x - LENS : place.x, y: mix(place.low, place.high, random()), side: left ? 'left' : 'right', travel: mix(rule.travel[0], rule.travel[1], random()) * 0.6,
      period: mix(rule.period[0], rule.period[1], random()), phase: random(), size: 1, seed: Math.floor(random() * 0x7fffffff), anchor: null,
    });
  }

  /** The hour that rules at the end of what is planned. A new one begins with a breath. */
  private hour(): Hour | null {
    const { hours, random } = this;
    if (this.cursor < LONG || this.wishes.hazard) return null;
    if (this.cursor >= this.until) {
      const n = hours.length, open = n < HOURS.length ? [HOURS[n]!] : HOURS.filter((h) => !hours.slice(-3).some((o) => o.hour === h));
      const hour = open.length > 1 ? open[Math.floor(random() * open.length)]! : open[0]!;
      hours.push({ from: this.cursor, hour });
      this.until = n < 1 ? 1000 : Math.max(this.until, this.cursor - HOUR / 2) + HOUR;
      if (n > 0) this.breath();
    }
    return hours[hours.length - 1]!.hour;
  }
  /** The hour at this metre. */
  hourAt(at: number): HourName | null {
    const { hours } = this;
    for (let i = hours.length - 1; i >= 0; i--) if (hours[i]!.from <= at) return hours[i]!.hour.name;
    return null;
  }
  /** Between two hours the street is empty for four seconds, later for three, and one long string of checks goes up and down it. */
  private breath(): void {
    const { nodes } = this, last = nodes[nodes.length - 1]!, low = last.y < HIGH / 2;
    let { at, y } = last;
    for (const h of low ? [0.74, 0.06] : [0.04, 0.6]) {
      const time = this.hours.length < 6 ? 2 : 1.6, far = reachIn(time);
      at += time * paceAt(at);
      y = clamp(h * HIGH, y - far, y + far);
      nodes.push({ at, y, what: 'rest', row: true });
    }
    this.cursor = at;
  }

  /** Sets one or two hazards against the line at `y`. */
  private bar(at: number, way: Way | 'gate', y: number, margin: number, first?: ReadonlyArray<HazardKind>, second?: ReadonlyArray<HazardKind>): void {
    const last = this.nodes[this.nodes.length - 1]!;
    // What a phrase asks for is a wish: where it cannot stand, something else does.
    const one = (w: Way) => this.set(at, w, y, margin, first) ?? (first ? this.set(at, w, y, margin) : null);
    this.pair = way === 'gate';
    const below = way === 'gate' ? one('over') : null;
    this.pair = false;
    if (!below) {
      const set = one(way === 'gate' ? 'under' : way);
      if (set) this.place(set, set.y);
      return;
    }
    this.pair = true;
    // A lower one that could not go as low as planned lifts the line, but never out of reach.
    const above = this.set(below.at, 'under', below.y, margin, second, below.at);
    this.pair = false;
    const far = reachIn((below.at - last.at) / paceAt(below.at));
    this.place({ at: below.at, front: Math.max(below.front, above?.front ?? 0), rear: Math.max(below.rear, above?.rear ?? 0) }, clamp(above ? Math.min(above.y, below.y) : below.y, 0, last.y + Math.max(far, below.y - last.y)));
  }

  /** The line stays level from the front of a hazard to its end: a lorry is eight metres long. */
  private place(h: { at: number; front: number; rear: number }, y: number): void {
    const row = this.cursor >= LONG && this.hours[this.hours.length - 1]?.hour.rows === true;
    this.nodes.push({ at: h.at - h.front, y, what: 'hazard', row }, { at: h.at + h.rear + 0.4, y, what: 'hazard' });
    if (h.at >= LONG && h.at - this.lid > LID && h.at !== this.newAt && !this.wishes.hazard) this.close(h.at, y);
  }
  /**
   * Whoever only holds the button lies at the ceiling, where nothing but a hoist would ever meet her. So a drone hovers up there above a thing
   * whose way through is well below it. It draws no lots and its number lies between those of the others: the street is the same without it.
   * At this height it shuts everything from about 11 m to the ceiling.
   */
  private close(at: number, y: number): void {
    const half = this.size('drone'), middle = TOP + 0.25, travel = 0.25, n = this.lids++, dice = Math.imul(this.seed + 1, 0x9e3779b1) ^ Math.imul(n + 1, 0x85ebca6b);
    if (!this.models.has('drone') || y + TALL + 1.1 > middle - travel - half.low) return;
    this.lid = at;
    this.ahead.push({ id: this.hazards - 0.5, kind: 'drone', at, x: 0, y: middle, side: 'right', travel, period: 3.6 + (dice >>> 24) / 256, phase: ((dice >>> 12) & 1023) / 1024, size: 1, seed: dice & 0x7fffffff, anchor: null });
  }

  /** `exact`: the second of a pair stands in the same place as the first. Answers where the line goes now. */
  private set(at: number, way: Way, y: number, margin: number, only?: ReadonlyArray<HazardKind>, exact?: number): { at: number; y: number; front: number; rear: number } | null {
    const { random, wishes, models } = this, frame = this.frameAt(at);
    const last = this.nodes[this.nodes.length - 1]!, pick: Array<{ kind: HazardKind; anchor: AnchorSpot | null; at: number; y: number; weight: number }> = [];
    for (const kind of Object.keys(RULES) as HazardKind[]) {
      const rule = RULES[kind];
      if (!models.has(kind) || !rule.ways.includes(way) || (only && !only.includes(kind))) continue;
      const wished = wishes.hazard === kind;
      if (!wished && (at < rule.from || (!only && rule.weight === 0))) continue;
      if (wishes.hazard && wishes.hazard !== kind && RULES[wishes.hazard].ways.includes(way) && models.has(wishes.hazard)) continue;
      // The light hangs over a crossing: one that is near is worth a step to the side.
      const own = kind === 'trafficLight' && exact === undefined ? this.crossingNear(at) : frame;
      if (kind === 'trafficLight' ? !own?.crossing : own!.crossing !== null && rule.held) continue;
      // A car drives through the middle of a crossing (S3), 1.45 m high: nothing hangs that low there.
      if (kind === 'drone' && way === 'over' && frame.crossing && Math.abs(at - frame.start - frame.layout.length / 2) < 2.4) continue;
      if (kind === this.lastKind && this.twice && !only) continue;
      // Everything new is met alone first.
      if (this.pair && (!only || at >= LONG) && !wished && !this.lastAt.has(kind)) continue;
      const half = this.size(kind);
      const anchor = rule.held && own!.layout.anchors.length ? this.anchor(own!, kind, at, exact !== undefined ? 1.2 : kind === 'trafficLight' ? 16 : 6) : null;
      if (rule.held && own!.layout.anchors.length && !anchor) continue;
      // It hangs where its beam is, not where the phrase wanted it: how far can she get until there?
      const there = anchor && exact === undefined ? own!.start + anchor.at : at, free = exact !== undefined || this.cursor === 0;
      const reach = reachIn((there - half.front - last.at) / paceAt(there)), line = free ? y : clamp(y, last.y - reach, last.y + reach);
      // Would it have to hang where it cannot, or push her line out of reach?
      const middle = way === 'under' ? line + TALL + margin + half.low : line - margin - half.high;
      if (way === 'over' && middle < rule.low - (free ? 3.2 : Math.min(3.2, last.y + reach - line + 0.2))) continue;
      if (way === 'under' && middle > rule.high + 0.01) continue;
      if (way === 'over' && (kind === 'hangingSign' || kind === 'scaffoldPole') && Math.max(middle, rule.low) - half.low < OPEN_BELOW) continue;
      // An order in the lesson is a wish: the first that is there.
      // What has just been seen is seldom drawn again, and the tall ones (a hoist hangs from the roofs) never two in one view.
      const since = at - (this.lastAt.get(kind) ?? -Infinity), tall = kind === 'hoist' || kind === 'gondola';
      if (tall && there - Math.max(this.lastAt.get('hoist') ?? -Infinity, this.lastAt.get('gondola') ?? -Infinity) < APART && (!only || at >= LONG) && !wished) continue;
      // Two tubes would share one scaffold.
      if (kind === 'scaffoldPole' && exact !== undefined && kind === this.lastKind) continue;
      const fresh = clamp(since / 130, 0.12, 1) * (at < LONG ? 1 : (this.hours[this.hours.length - 1]?.hour.often[kind] ?? 1));
      pick.push({ kind, anchor, at: there, y: line, weight: only ? 10 ** (only.length - only.indexOf(kind)) : (rule.weight || 1) * fresh });
    }
    if (!pick.length) return null;
    let choice = pick[0]!, sum = pick.reduce((n, p) => n + p.weight, 0) * random();
    if (only) choice = pick.reduce((a, b) => (b.weight > a.weight ? b : a));
    else for (const p of pick) { choice = p; sum -= p.weight; if (sum <= 0) break; }
    const { kind, anchor } = choice, rule = RULES[kind], half = this.size(kind);
    y = choice.y;
    this.twice = kind === this.lastKind;
    this.lastKind = kind;
    if (!this.lastAt.has(kind)) this.newAt = choice.at;
    this.lastAt.set(kind, choice.at);
    if (kind === 'hoist') this.lid = choice.at;
    // Hoist, sign and light swing across, the others move up and down and need that room as well.
    const across = kind === 'hoist' || kind === 'hangingSign' || kind === 'trafficLight';
    let travel = mix(rule.travel[0], rule.travel[1], random()) * (exact === undefined && way !== 'over' ? 1 : 0.6), room = across ? 0 : travel;
    let middle = way === 'under' ? y + TALL + margin + half.low + room : y - margin - half.high - room;
    // A column stands on the road: its middle is half its height.
    if (kind === 'steam') middle = (y - margin - room) / 2;
    middle = clamp(middle, rule.low, rule.high);
    // No false doors: what she is to fly over and could just about get under goes down until it is shut. Signs and poles cannot, `set` does not pick them there.
    if (way === 'over' && (kind === 'drone' || kind === 'gondola') && middle + room - half.low > SHUT_BELOW && middle - room - half.low < OPEN_BELOW) {
      travel = room = Math.min(travel, 0.55);
      middle = SHUT_BELOW - room + half.low;
    }
    const line = way === 'under' ? Math.min(y, middle - half.low - room - margin - TALL) : Math.max(y, middle + (kind === 'steam' ? middle : half.high) + room + margin);
    const pivot = anchor?.y ?? 17;
    this.ahead.push({
      id: this.hazards++, kind, at: choice.at, x: 0, y: middle, side: anchor?.side ?? 'right', travel,
      period: kind === 'hoist' ? 2 * Math.PI * Math.sqrt(Math.max(4, pivot - middle) / 9.81) : mix(rule.period[0], rule.period[1], random()),
      phase: random(), size: 1, seed: Math.floor(random() * 0x7fffffff), anchor,
    });
    return { at: choice.at, y: Math.max(0, line), front: half.front, rear: half.rear };
  }

  private crossingNear(at: number): Frame | null {
    for (const d of [0, 9, -9]) { const f = this.frameAt(Math.max(-BEFORE, at + d)); if (f.crossing) return f; }
    return null;
  }
  private anchor(frame: Frame, kind: HazardKind, at: number, within: number): AnchorSpot | null {
    const last = this.nodes[this.nodes.length - 1]!;
    let best: AnchorSpot | null = null, far = within;
    for (const a of frame.layout.anchors) {
      const d = Math.abs(frame.start + a.at - at);
      if (d < far && a.for.includes(kind) && frame.start + a.at > last.at + 9) { best = a; far = d; }
    }
    return best;
  }

  // ---------- What draws her into it ----------

  /** The line between two of its places: flat at both ends, as she flies it. */
  heightAt(at: number): number {
    const { nodes } = this;
    let i = nodes.length - 1;
    while (i > 0 && nodes[i]!.at > at) i--;
    const a = nodes[i]!, b = nodes[i + 1];
    if (!b) return a.y;
    const t = clamp((at - a.at) / (b.at - a.at), 0, 1);
    return mix(a.y, b.y, t * t * (3 - 2 * t));
  }

  /** Opens hatches in the breath between two hazards, where she can reach them and still get back. */
  private addresses(frame: Frame, piece: Piece): void {
    const { nodes, random } = this;
    // Only on the right: there the window and the throw are beside her, on the left they would be behind the lens.
    const list: HatchSpot[] = frame.layout.hatches.filter((h) => h.side === 'right').sort((a, b) => a.at - b.at);
    for (const hatch of list) {
      const at = throwsAt(frame.start + hatch.at), y = clamp(hatch.y - MIDDLE, 0, HIGH);
      const given = at < FIRST;
      const round = this.hourAt(at) === 'round';
      if (at < (this.wishes.hazard ? 30 : 78) || at - this.lastAddress < (round ? 24 : 34) || (random() < 0.2 && !given && !round && !(this.gentle && at < this.taught))) continue;
      const i = nodes.findIndex((n) => n.at > at), a = nodes[i - 1], b = nodes[i];
      if (!a || !b) continue;
      const v = paceAt(at), before = (at - a.at) / v, after = (b.at - at) / v;
      // In the calm of a gentle flight there is nothing before or behind it to look after.
      const calm = this.gentle && b.at <= this.calm, off = given ? 0.4 : calm ? 0.8 : 0;
      if ((!given && !calm && Math.min(before, after) < 0.5) || Math.abs(y - a.y) > Math.max(off, reachIn(before)) || Math.abs(y - b.y) > Math.max(off, reachIn(after))) continue;
      nodes.splice(i, 0, { at, y, what: 'delivery' });
      piece.deliveries.push({ id: this.things++, hatch, at: frame.start + hatch.at, state: 'open' });
      this.lastAddress = given && !this.gentle ? at + 40 : at; // after the first one she may land and breathe
    }
  }

  /** Brass shines where a lamp or a shop is: the middle of a row goes to the nearest one that it can reach. */
  private lit(middle: number, from: number, to: number): number {
    const frame = this.frameAt(middle);
    let best = middle, far = to > from ? 9 : 0;
    for (const l of frame.layout.lights ?? []) {
      const at = clamp(frame.start + l.at, from, to), d = Math.abs(at - middle) + Math.abs(at - frame.start - l.at) * 2;
      if (d < far) { far = d; best = at; }
    }
    return best;
  }

  /** Strings of tokens along the line, most of them where it dives or climbs. */
  private lead(from: number, to: number, piece: Piece): void {
    const { nodes, random } = this;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1]!, b = nodes[i]!, middle = (a.at + b.at) / 2;
      if (middle < from || middle >= to) continue;
      const steep = Math.abs(b.y - a.y), low = Math.min(a.y, b.y) < 0.8;
      // To an address there is always a row, and it ends where she throws.
      const leads = b.what === 'delivery', row = b.row === true;
      if (i > 1 && random() > 0.35 + steep * 0.09 + (low ? 0.2 : 0) && !leads && !row && b.at > (this.gentle ? this.taught : FIRST)) continue;
      if (a.what === 'delivery' && b.at - a.at < 16) continue;
      const count = row ? Math.min(b.what === 'rest' ? 30 : 9, Math.floor((b.at - a.at - 2.4) / 1.6)) : Math.min(9, Math.floor((b.at - a.at - (leads ? 2 : 5)) / 1.6), 4 + Math.floor(random() * 6)), half = ((count - 1) / 2) * 1.6, start = leads ? b.at - 0.6 - 2 * half : row ? middle - half : this.lit(middle, a.at + half + 2.5, b.at - half - 2.5) - half;
      // A helper hangs at the end of a row, two checks free before it: else the last check hides it.
      const helps = middle > this.nextHelper && !leads && count >= 4;
      for (let k = 0; k < (helps ? count - 2 : count); k++) {
        const at = start + k * 1.6;
        if (at >= 6) piece.tokens.push({ id: this.things++, at, y: Math.max(0.75, this.heightAt(at) + MIDDLE), taken: false });
      }
      if (helps) {
        const kinds = (['coil', 'secondSkin', 'longExposure'] as const).filter((k) => k !== this.lastHelper), at = start + (count - 1) * 1.6;
        // Whoever is new gets the one that forgives first: it lasts from the calm into the first real ones.
        this.lastHelper = this.gentle && !this.lastHelper ? 'secondSkin' : kinds[Math.floor(random() * kinds.length)]!;
        piece.helpers.push({ id: this.things++, kind: this.lastHelper, at, y: this.heightAt(at) + MIDDLE, taken: false });
        this.nextHelper = middle + 340 + random() * 220;
      }
    }
  }
}
