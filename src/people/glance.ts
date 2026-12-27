// Someone turns the head after her as she passes: late, not further than a neck goes, and slowly back again. O4.
const FAR = 17, SIDE = 1.35, LOST = 2.1, UP = 0.5;

/** Neck takes this share of the turn, the head the rest. */
const SHARE = 0.38;

export class Glance {
  readonly out = new Float64Array(3);
  yaw = 0; pitch = 0;
  private yawRate = 0; private pitchRate = 0; private care = 0;
  private readonly neck = new Float64Array(3); private readonly head = new Float64Array(3);

  rest(): void { this.yaw = this.pitch = this.yawRate = this.pitchRate = this.care = 0; }

  /** Where neck and head are joined in this moment. */
  load(frames: Float32Array, a: number, b: number, k: number, p: { neck: readonly number[]; head: readonly number[]; neckBone: number }): void {
    const n = Math.max(0, p.neckBone) * 12;
    for (let r = 0; r < 3; r++) {
      const q = n + r * 4, m = (j: number) => frames[a + q + j]! + (frames[b + q + j]! - frames[a + q + j]!) * k;
      this.neck[r] = m(0) * p.neck[0]! + m(1) * p.neck[1]! + m(2) * p.neck[2]! + m(3);
      this.head[r] = m(0) * p.head[0]! + m(1) * p.head[1]! + m(2) * p.head[2]! + m(3);
    }
  }

  /** x, y, z: from the head to her, in the space of the one who looks (forward is -z). */
  follow(x: number, y: number, z: number, dt: number): void {
    const flat = Math.hypot(x, z), side = Math.atan2(-x, -z), seen = flat < FAR && Math.abs(side) < LOST;
    this.care += ((seen ? 1 : 0) - this.care) * Math.min(1, dt * (seen ? 5 : 1.6));
    const yaw = Math.max(-SIDE, Math.min(SIDE, side)) * this.care, pitch = Math.max(-0.2, Math.min(UP, Math.atan2(y, Math.max(flat, 0.5)) * 0.7)) * this.care;
    // A spring that does not swing over, in steps short enough for a slow computer.
    const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n, w = 7.5;
    for (let i = 0; i < n; i++) {
      this.yawRate += (w * w * (yaw - this.yaw) - 2 * w * this.yawRate) * h; this.yaw += this.yawRate * h;
      this.pitchRate += (w * w * (pitch - this.pitch) - 2 * w * this.pitchRate) * h; this.pitch += this.pitchRate * h;
    }
  }

  /** Turns a column of the matrix of neck or head. `point`: the column is a place and turns about the joint. */
  turn(x: number, y: number, z: number, point: boolean, head: boolean): void {
    const { neck, head: top, out } = this, a = this.yaw * (head ? 1 - SHARE : SHARE), p = head ? this.pitch : 0;
    let u = x, v = y, w = z;
    if (head) {
      if (point) { u -= top[0]!; v -= top[1]!; w -= top[2]!; }
      const cp = Math.cos(p), sp = Math.sin(p), v1 = cp * v - sp * w, w1 = sp * v + cp * w, c = Math.cos(a), s = Math.sin(a), u2 = c * u + s * w1;
      w = -s * u + c * w1; u = u2; v = v1;
      if (point) { u += top[0]!; v += top[1]!; w += top[2]!; }
    }
    const b = this.yaw * SHARE, c = Math.cos(b), s = Math.sin(b);
    if (point) { u -= neck[0]!; w -= neck[2]!; }
    out[0] = c * u + s * w + (point ? neck[0]! : 0); out[1] = v; out[2] = -s * u + c * w + (point ? neck[2]! : 0);
  }
}
