/** Settings that outlive the page. main.ts reads `quality` from the same place before anything is loaded. Owner: O5. */
import type { Quality } from '../contracts';

const KEY = 'bluehour.settings';
export interface Settings { quality: Quality | null; all: number; music: number; effects: number; learnt: number }
export const settings: Settings = { quality: null, all: 1, music: 1, effects: 1, learnt: 0 };
export function load(): Settings {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof Settings, unknown>>;
    for (const k of ['all', 'music', 'effects'] as const) if (typeof kept[k] === 'number') settings[k] = Math.min(1, Math.max(0, kept[k]));
    if (typeof kept.learnt === 'number') settings.learnt = kept.learnt;
    if (['low', 'medium', 'high', 'ultra'].includes(kept.quality as string)) settings.quality = kept.quality as Quality;
  } catch { /* a browser that keeps nothing */ }
  return settings;
}
export function save(): void { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* as above */ } }
