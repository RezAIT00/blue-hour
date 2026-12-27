export interface Result { ok: boolean | null; say: string; value: unknown }
export interface Saved extends Result { main: string; at?: string; runs?: (Result & { at: string })[] }
export function together(before: Saved | null, result: Result, head: string): Result & { runs?: (Result & { at: string })[] };
