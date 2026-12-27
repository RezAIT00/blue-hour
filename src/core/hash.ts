/** Rolling FNV-1a over the exact bits of numbers. Two runs match only if every step matched. */
export class StateHash {
  private a = 0x811c9dc5;
  private b = 0x1b873593;
  private readonly f = new Float64Array(1);
  private readonly u = new Uint32Array(this.f.buffer);

  reset(): void {
    this.a = 0x811c9dc5;
    this.b = 0x1b873593;
  }
  add(n: number): void {
    this.f[0] = n + 0; // -0 and 0 are the same state
    this.a = Math.imul(this.a ^ this.u[0]!, 0x01000193) ^ (this.a >>> 15);
    this.a = Math.imul(this.a ^ this.u[1]!, 0x01000193) ^ (this.a >>> 13);
    this.b = Math.imul(this.b ^ this.u[1]!, 0x85ebca6b) ^ (this.b >>> 16);
    this.b = Math.imul(this.b ^ this.u[0]!, 0xc2b2ae35) ^ (this.b >>> 14);
  }
  addText(text: string): void {
    for (let i = 0; i < text.length; i++) this.add(text.charCodeAt(i));
  }
  toString(): string {
    return (this.a >>> 0).toString(16).padStart(8, '0') + (this.b >>> 0).toString(16).padStart(8, '0');
  }
}
