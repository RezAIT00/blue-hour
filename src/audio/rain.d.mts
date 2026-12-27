import { Bank } from './bank.mjs';
import type { Frame } from './frame';

export class Rain extends Bank {
  constructor(rate: number);
  frame(s: Frame): void;
  tune(s: Frame, dt: number): void;
}
