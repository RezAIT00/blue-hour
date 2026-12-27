/** When the driver restarts, or a phone takes the card away from a page in the background, nothing on the card can be saved. The page begins again by itself. */
export interface Loss { at: number; times: number }
/** Losses further apart than this have nothing to do with each other. */
const TOGETHER = 4 * 60_000;

/** `again`: the same once more. `lower`: it happened a second time within minutes, so the card gets less to do. `stop`: a third time, the player has to know. */
export function afterLoss(before: Loss | null, now: number): { next: Loss; what: 'again' | 'lower' | 'stop' } {
  const times = before && now - before.at < TOGETHER && now >= before.at ? before.times + 1 : 1;
  return { next: { at: now, times }, what: times === 1 ? 'again' : times === 2 ? 'lower' : 'stop' };
}
