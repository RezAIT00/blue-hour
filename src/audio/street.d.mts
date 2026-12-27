import { Bank } from './bank.mjs';
import type { Frame } from './frame';
import type { SoundEvent } from './mixer';

export class Street extends Bank {
  readonly car: { readonly active: boolean; readonly across?: boolean };
  constructor(rate: number);
  frame(s: Frame): void;
  event(e: SoundEvent): void;
  tune(s: Frame, dt: number): void;
}
