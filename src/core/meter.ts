/** The last N frames, for percentiles. Nothing here allocates while the game runs. */
export class Meter {
  private readonly values: Float32Array;
  private readonly sorted: Float32Array;
  private at = 0;
  count = 0;

  constructor(size = 1200) {
    this.values = new Float32Array(size);
    this.sorted = new Float32Array(size);
  }
  reset(): void {
    this.at = this.count = 0;
  }
  add(ms: number): void {
    this.values[this.at] = ms;
    this.at = (this.at + 1) % this.values.length;
    if (this.count < this.values.length) this.count++;
  }
  mean(): number {
    let sum = 0;
    for (let i = 0; i < this.count; i++) sum += this.values[i]!;
    return this.count ? sum / this.count : 0;
  }
  percentile(p: number): number {
    if (!this.count) return 0;
    const part = this.sorted.subarray(0, this.count);
    part.set(this.values.subarray(0, this.count));
    part.sort();
    return part[Math.min(this.count - 1, Math.floor(this.count * p))]!;
  }
}
