import type { FrameInfo } from '../contracts';

export const STEP = 1 / 120;
/** A slow frame may simulate at most this much, so a stall slows the game down instead of jumping it ahead. */
export const MAX_FRAME = 0.1;

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** Turns displayed time into fixed steps. Step count is exact: time is always `frame * STEP`, never a running sum. */
export class Clock {
  readonly info: Mutable<FrameInfo> = { dt: STEP, renderDt: 1 / 60, time: 0, frame: 0, alpha: 0 };
  private pending = 0; // in steps

  reset(): void {
    this.pending = 0;
    this.info.frame = 0;
    this.info.time = 0;
    this.info.alpha = 0;
  }

  /** Adds displayed time and returns how many steps to run now. */
  advance(seconds: number, scale: number): number {
    const simulated = Math.min(Math.max(seconds, 0), MAX_FRAME) * scale;
    this.info.renderDt = simulated;
    // The rounding keeps 1/60 s at exactly two steps instead of 1.9999999.
    this.pending = Math.round((this.pending + simulated / STEP) * 1e9) / 1e9;
    const steps = Math.floor(this.pending);
    this.pending -= steps;
    this.info.alpha = this.pending;
    return steps;
  }

  beginStep(): void {
    this.info.frame++;
    this.info.time = this.info.frame * STEP;
  }
}
