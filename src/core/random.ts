/**
 * Seeded random streams. The same seed and stream name always give the same numbers.
 * Draws made while rendering come from their own set of streams, so a visual effect can never disturb the simulation.
 */
export function hashString(text: string, seed: number): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

export class RandomStreams {
  /** Set by the loop. True between the first `render` and the end of `draw`. */
  rendering = false;
  private seed = 1;
  private readonly simulation = new Map<string, Uint32Array>();
  private readonly visual = new Map<string, Uint32Array>();

  reset(seed: number): void {
    this.seed = seed >>> 0;
    for (const [name, state] of this.simulation) state[0] = hashString(name, this.seed);
    for (const [name, state] of this.visual) state[0] = hashString(name, this.seed ^ 0x5bd1e995);
  }

  /** mulberry32, 0 <= n < 1 */
  readonly next = (stream: string): number => {
    const streams = this.rendering ? this.visual : this.simulation;
    let state = streams.get(stream);
    if (!state) {
      state = new Uint32Array(1);
      state[0] = hashString(stream, this.rendering ? this.seed ^ 0x5bd1e995 : this.seed);
      streams.set(stream, state);
    }
    state[0] = (state[0]! + 0x6d2b79f5) >>> 0;
    let t = state[0]!;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
