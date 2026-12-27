/** What outlives a run: how far, how many claim checks are saved, what the workshop has given and which jobs are done. Owner: O5. Storage may be closed to us, then it lasts as long as the page. */
const KEY = 'bluehour.kept', OLD = 'bluehour.best';

export interface Kept {
  metres: number;
  /** Claim checks not spent yet. */
  checks: number;
  /** Which turbines are hers, and for each which finishes. The first of both is given. */
  turbines: boolean[];
  finishes: boolean[][];
  turbine: number;
  /** The finish chosen for each turbine. */
  finish: number[];
  jackets: boolean[];
  jacket: number;
  /** Names of the jobs that are done. */
  done: string[];
  /** Flights behind her. The first ones are gentle. */
  runs: number;
}
const fresh = (): Kept => ({ metres: 0, checks: 0, turbines: [true, false, false], finishes: [[true, false], [true, false], [true, false]], turbine: 0, finish: [0, 0, 0], jackets: [true, false], jacket: 0, done: [], runs: 0 });
export const kept: Kept = fresh();

/** Takes only what makes sense: a file that somebody has written into must not stop the game. */
export function read(text: string | null): Kept {
  const out = fresh();
  let raw: Record<string, unknown> = {};
  try { raw = (JSON.parse(text ?? '{}') ?? {}) as Record<string, unknown>; } catch { return out; }
  const number = (v: unknown, most: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0);
  out.metres = number(raw['metres'], 1e7);
  out.checks = number(raw['checks'], 1e7);
  if (Array.isArray(raw['turbines'])) out.turbines = out.turbines.map((v, i) => v || (raw['turbines'] as unknown[])[i] === true);
  if (Array.isArray(raw['finishes'])) out.finishes = out.finishes.map((row, i) => { const kept = (raw['finishes'] as unknown[])[i]; return row.map((v, k) => v || (Array.isArray(kept) && kept[k] === true)); });
  const t = number(raw['turbine'], 2);
  out.turbine = out.turbines[t] ? t : 0;
  if (Array.isArray(raw['finish'])) out.finish = out.finish.map((_, i) => { const f = number((raw['finish'] as unknown[])[i], 1); return out.finishes[i]![f] ? f : 0; });
  if (Array.isArray(raw['jackets'])) out.jackets = out.jackets.map((v, i) => v || (raw['jackets'] as unknown[])[i] === true);
  const j = number(raw['jacket'], 1);
  out.jacket = out.jackets[j] ? j : 0;
  if (Array.isArray(raw['done'])) out.done = [...new Set((raw['done'] as unknown[]).filter((v): v is string => typeof v === 'string' && v.length < 40))].slice(0, 100);
  // A book from before the flights were counted: whoever has come a kilometre far needs no lesson.
  out.runs = raw['runs'] !== undefined ? number(raw['runs'], 1e7) : out.metres >= 1000 ? 6 : 0;
  return out;
}
export function load(): Kept {
  try {
    Object.assign(kept, read(localStorage.getItem(KEY)));
    kept.metres = Math.max(kept.metres, Math.floor(Number(localStorage.getItem(OLD)) || 0));
  } catch { /* stays as it is */ }
  return kept;
}
export function save(): void { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* as above */ } }
/** Everything that was won, bought and learnt. The next flight is the first. */
export function forget(): void {
  Object.assign(kept, fresh());
  try { localStorage.removeItem(KEY); localStorage.removeItem(OLD); } catch { /* as above */ }
}
/** True when this is further than ever before. */
export function offer(metres: number): boolean {
  if (metres <= kept.metres) return false;
  kept.metres = Math.floor(metres);
  return true;
}
