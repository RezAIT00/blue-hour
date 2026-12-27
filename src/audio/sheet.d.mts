import type { Frame } from './frame';
export class Sheet {
  constructor(sr: number);
  readonly left: number;
  readonly right: number;
  readonly jetL: number;
  readonly jetR: number;
  readonly close: number;
  reset(seed: number): void;
  frame(s: Frame): void;
  sample(a: number, b: number): void;
}
