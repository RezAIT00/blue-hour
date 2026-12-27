export class Noise {
  state: number;
  next(): number;
}
export class Band {
  set(sr: number, hz: number, q: number): void;
  reset(): void;
  tick(x: number): number;
}
export class Bank {
  constructor(rate: number, size?: number);
  readonly rng: Noise;
  readonly rate: number;
  readonly left: number;
  readonly right: number;
  reset(seed: number): void;
  strike(hz: number, q: number, volume: number, pan: number, attack: number, decay: number, delay?: number, bend?: number): void;
  sample(frozen?: boolean): void;
}
