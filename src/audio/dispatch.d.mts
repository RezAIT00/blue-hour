import { Bank } from './bank.mjs';
import type { Frame } from './frame';
import type { Score } from './score.mjs';
import type { SoundEvent } from './mixer';
export class Dispatch extends Bank {
  frame(s: Frame, score: Score): void;
  event(e: SoundEvent, s: Frame, score: Score): void;
}
