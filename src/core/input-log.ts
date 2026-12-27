import type { InputState } from '../contracts';

export type MutableInput = { -readonly [K in keyof InputState]: InputState[K] };
export const emptyInput = (): MutableInput => ({ burn: false, confirm: false, pause: false, home: false });

/**
 * A run as text: `steps:keys`, separated by commas. B: the button is held. C: she stood at the start line and goes from this step on.
 * Example: "120:,30:B,240:" = 1 s of nothing, 0.25 s of burning, 2 s of falling.
 */
export const encode = (input: InputState): string => `${input.burn ? 'B' : ''}${input.confirm ? 'C' : ''}`;

export class InputRecorder {
  private readonly runs: Array<{ steps: number; keys: string }> = [];
  private burn = false;
  private confirm = false;

  reset(): void {
    this.runs.length = 0;
  }
  record(input: InputState): void {
    if (this.runs.length > 0 && this.burn === input.burn && this.confirm === input.confirm) {
      this.runs[this.runs.length - 1]!.steps++;
      return;
    }
    this.burn = input.burn;
    this.confirm = input.confirm;
    this.runs.push({ steps: 1, keys: encode(input) });
  }
  toString(): string {
    return this.runs.map((r) => `${r.steps}:${r.keys}`).join(',');
  }
}

export class InputReplay {
  private readonly runs: Array<{ steps: number; burn: boolean; confirm: boolean }> = [];
  private at = 0;
  private used = 0;
  /** The log begins at the start line, before she goes. */
  get waits(): boolean { return this.runs.some((r) => r.confirm); }

  constructor(log: string) {
    for (const part of log.split(',')) {
      if (!part.trim()) continue;
      const m = /^\s*(\d+):([BC]*)\s*$/.exec(part);
      if (!m) throw new Error(`input log: cannot read "${part}"`);
      this.runs.push({ steps: Number(m[1]), burn: m[2]!.includes('B'), confirm: m[2]!.includes('C') });
    }
  }
  /** After the end of the log nothing is pressed. */
  sample(out: MutableInput): void {
    while (this.at < this.runs.length && this.used >= this.runs[this.at]!.steps) {
      this.at++;
      this.used = 0;
    }
    const run = this.runs[this.at];
    out.burn = run?.burn ?? false;
    out.confirm = run?.confirm ?? false;
    out.pause = false;
    if (run) this.used++;
  }
}
