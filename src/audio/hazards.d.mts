import type { Frame } from './frame';
import type { SoundEvent } from './mixer';
export class Hazards {
  constructor(sr: number);
  readonly left: number;
  readonly right: number;
  readonly warned: number;
  reset(seed: number): void;
  frame(s: Frame): void;
  event(e: SoundEvent, s: Frame): void;
  tune(dt: number, s: Frame): void;
  sample(): void;
}
