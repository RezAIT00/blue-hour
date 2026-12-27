import type { Frame } from './frame';
import type { SoundEvent } from './mixer';

export function hz(note: number): number;
export class Score {
  constructor(sr: number);
  readonly l: number;
  readonly r: number;
  readonly live: number;
  readonly chord: readonly number[];
  reset(seed: number): void;
  event(e: SoundEvent): void;
  arrive(): void;
  sample(s: Frame): void;
}
