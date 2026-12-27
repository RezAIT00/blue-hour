/** Between two runs: what can be had for claim checks, and the small jobs. Rules only, the screen is in src/ui. Owner: O5. Everything is earned by flying. */
import { kept, save } from './kept';

export interface Offer { readonly name: string; readonly says: string; readonly price: number; readonly finishes: ReadonlyArray<{ readonly name: string; readonly price: number }> }
/** In the order of `TURBINES` in flight.ts. O4 builds them, S1 gives each its sound. */
export const OFFERS: ReadonlyArray<Offer> = [
  { name: 'Halloran No. 1', says: 'Her own. Answers at once, forgives a lot.', price: 0, finishes: [{ name: 'Cream enamel', price: 0 }, { name: 'Ink blue enamel', price: 120 }] },
  { name: 'Foundry Twin', says: 'Slow to wake. Windows pay four more.', price: 300, finishes: [{ name: 'Raw casting', price: 0 }, { name: 'Black enamel', price: 160 }] },
  { name: 'Paper Kite', says: 'Light and nervous. For short presses.', price: 500, finishes: [{ name: 'Titanium', price: 0 }, { name: 'Copper', price: 200 }] },
];
export const JACKETS: ReadonlyArray<{ readonly name: string; readonly price: number }> = [{ name: 'Vermilion', price: 0 }, { name: 'Ochre', price: 150 }];

/** What she has on now. In the workshop also what she only tries on. The game reads it while she stands at the start line, a run begins with what is hers. */
export const worn = { turbine: 0, finish: 0, jacket: 0 };
export function wearOwn(): void {
  worn.turbine = kept.turbine;
  worn.finish = kept.finish[kept.turbine]!;
  worn.jacket = kept.jacket;
}
/** Puts on what is hers already, for good. */
function keep(): void {
  if (!kept.turbines[worn.turbine]) return;
  kept.turbine = worn.turbine;
  if (kept.finishes[worn.turbine]![worn.finish]) kept.finish[worn.turbine] = worn.finish;
  if (kept.jackets[worn.jacket]) kept.jacket = worn.jacket;
  save();
}
export function tryTurbine(i: number): void { worn.turbine = i; worn.finish = kept.finish[i]!; keep(); }
export function tryFinish(i: number): void { worn.finish = i; keep(); }
export function tryJacket(i: number): void {
  worn.jacket = i;
  if (kept.jackets[i]) { kept.jacket = i; save(); }
}
/** The first thing on her that is not hers, and what it costs. */
export function unpaid(): { what: 'turbine' | 'finish' | 'jacket'; name: string; price: number } | null {
  const { turbine: t, finish: f, jacket: j } = worn, offer = OFFERS[t]!;
  if (!kept.turbines[t]) return { what: 'turbine', name: offer.name, price: offer.price };
  if (!kept.finishes[t]![f]) return { what: 'finish', name: offer.finishes[f]!.name, price: offer.finishes[f]!.price };
  if (!kept.jackets[j]) return { what: 'jacket', name: `${JACKETS[j]!.name} jacket`, price: JACKETS[j]!.price };
  return null;
}
/** Pays for it. False when there are not enough claim checks. */
export function buy(): boolean {
  const u = unpaid();
  if (!u || kept.checks < u.price) return false;
  kept.checks -= u.price;
  if (u.what === 'turbine') kept.turbines[worn.turbine] = true;
  else if (u.what === 'finish') kept.finishes[worn.turbine]![worn.finish] = true;
  else kept.jackets[worn.jacket] = true;
  keep();
  save();
  return true;
}

// ---------- Jobs ----------

/** What a run has done so far, counted by the game. */
export interface Tally {
  metres: number; tokens: number; deliveries: number;
  /** Deliveries one after the other without a miss, now. */
  row: number;
  /** Deliveries since she last stood on the road. */
  aloft: number;
  /** Metres since she last stood on the road, and all metres on her feet. */
  flown: number; run: number;
  /** Seconds in the air below half a metre, all together. */
  skim: number;
  near: number; hoists: number; helpers: number;
}
export const tally = (): Tally => ({ metres: 0, tokens: 0, deliveries: 0, row: 0, aloft: 0, flown: 0, run: 0, skim: 0, near: 0, hoists: 0, helpers: 0 });
export interface Job { readonly id: string; readonly says: string; readonly pays: number; readonly goal: number; count(t: Tally): number }
const job = (id: string, says: string, pays: number, goal: number, key: keyof Tally): Job => ({ id, says, pays, goal, count: (t) => t[key] });
/** From easy to hard. Three are open at a time. All of them count within one run. */
export const JOBS: ReadonlyArray<Job> = [
  job('two-windows', 'Deliver to two windows', 20, 2, 'deliveries'),
  job('forty-checks', 'Pick up 40 claim checks', 20, 40, 'tokens'),
  job('skim-4', 'Skim the street for 4 seconds', 30, 4, 'skim'),
  job('hoists-2', 'Pass under two hoists', 30, 2, 'hoists'),
  job('night', 'Fly into the night: 700 meters', 40, 700, 'metres'),
  job('row-3', 'Three windows in a row', 40, 3, 'row'),
  job('run-60', 'Run 60 meters on your own feet', 30, 60, 'run'),
  job('near-5', 'Pass five things within a hand', 40, 5, 'near'),
  job('aloft-3', 'Three windows without landing', 60, 3, 'aloft'),
  job('flown-500', 'Fly 500 meters without landing', 60, 500, 'flown'),
  job('checks-120', 'Pick up 120 claim checks', 50, 120, 'tokens'),
  job('row-6', 'Six windows in a row', 80, 6, 'row'),
  job('skim-15', 'Skim the street for 15 seconds', 70, 15, 'skim'),
  job('dawn', 'Fly until first light: 2,050 meters', 120, 2050, 'metres'),
  job('aloft-6', 'Six windows without landing', 120, 6, 'aloft'),
];
export const openJobs = (done: ReadonlyArray<string> = kept.done): Job[] => JOBS.filter((j) => !done.includes(j.id)).slice(0, 3);
/** The best count of this run for each job, in the order of `JOBS`: what flies in a row begins again and again. */
export const most = new Float64Array(JOBS.length);
const NONE: Job[] = [];
/** The jobs that this run has just fulfilled. `open` is what was open when it began: a new one never counts for the run in which it came. Asked in every step, so it makes nothing while nothing is done. */
export function settle(open: Job[], t: Tally): Job[] {
  let now = NONE;
  for (let i = 0; i < open.length; i++) {
    const j = open[i]!, n = JOBS.indexOf(j), c = j.count(t);
    if (c > most[n]!) most[n] = c;
    if (c < j.goal) continue;
    if (now === NONE) now = [];
    now.push(j);
    open.splice(i--, 1);
    kept.done.push(j.id);
    kept.checks += j.pays;
  }
  return now;
}
/** The open job that this run came nearest to, and how far it got. */
export function nearest(): { job: Job; got: number } | null {
  let best: Job | null = null, share = -1;
  for (const j of openJobs()) { const s = most[JOBS.indexOf(j)]! / j.goal; if (s > share && s < 1) { share = s; best = j; } }
  return best && { job: best, got: Math.floor(most[JOBS.indexOf(best)]!) };
}
/** The first machine that she could pay now. */
export const affordable = (): string | null => OFFERS.find((o, i) => !kept.turbines[i] && o.price <= kept.checks)?.name ?? null;
