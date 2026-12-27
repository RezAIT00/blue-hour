const TAU = 2 * Math.PI;
// Keep the random streams independent. A wet boot cannot change the next
// combustion cycle, even when a film editor isolates one bus.
export class Noise {
  state = 1;
  next() {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x;
    return x / 2147483648;
  }
}

// Two-pole bandpass, normalised for unit RMS given uniform white noise.
// Transposed form also lets us bend the centre without clearing the history.
export class Band {
  a = 0; b = 0; gain = 0;
  z1 = 0; z2 = 0;
  set(sr, hz, q) {
    const w = TAU * Math.min(.43, hz / sr), alpha = Math.sin(w) / (2 * q);
    this.a = 2 * Math.cos(w) / (1 + alpha);
    this.b = (alpha - 1) / (1 + alpha);
    this.gain = Math.sqrt(3 * alpha / (1 + alpha));
  }
  reset() { this.z1 = this.z2 = 0; }
  tick(x) {
    const u = x * this.gain, y = u + this.z1;
    this.z1 = this.a * y + this.z2;
    this.z2 = this.b * y - u;
    return y;
  }
}

class Voice {
  gain = 0; pan = 0; delay = 0; age = 0; attack = 0; decay = 0;
  phase = 0; step = 0; bend = 0; tone = false;
  filter = new Band();
}
export class Bank {
  pool;
  rng = new Noise();
  rate;
  cursor = 0;
  live = 0;
  left = 0; right = 0;
  constructor(rate, size = 32) {
    this.rate = rate;
    this.pool = Array.from({ length: size }, () => new Voice());
  }
  reset(seed) {
    this.rng.state = (seed ^ 0x65683cc) || 11;
    this.cursor = this.live = 0;
    for (const v of this.pool) v.gain = 0;
  }
  strike(hz, q, volume, pan, attack, decay, delay = 0, bend = 0) {
    let i = 0;
    while (i++ < this.pool.length && this.pool[this.cursor].gain) this.cursor = (this.cursor + 1) % this.pool.length;
    // Avoid stealing a ringing mode under a pile-up. Skip its quietest
    // additional details until there is a free voice.
    if (this.pool[this.cursor].gain || volume <= 0) return;
    const v = this.pool[this.cursor], sr = this.rate;
    this.cursor = (this.cursor + 1) % this.pool.length;
    v.pan = pan;
    v.tone = q === 0;
    v.age = v.phase = 0;
    v.delay = Math.round(sr * delay);
    v.attack = 1 / (sr * attack);
    v.decay = Math.exp(-1 / (sr * decay));
    v.step = TAU * hz / sr;
    v.bend = TAU * bend / (sr * sr);
    if (!v.gain) this.live++;
    v.gain = volume;
    if (!v.tone) {
      v.filter.reset();
      v.filter.set(sr, hz, q);
    }
  }
  sample(frozen) {
    this.left = this.right = 0;
    if (frozen || !this.live) return;
    for (let i = 0; i < this.pool.length; i++) {
      const v = this.pool[i];
      if (!v.gain || v.delay-- > 0) continue;
      const x = v.tone ? Math.sin(v.phase) : v.filter.tick(this.rng.next());
      if (v.tone) {
        v.phase += v.step;
        v.step += v.bend;
      }
      const sample = x * v.gain * Math.min(1, ++v.age * v.attack);
      this.left += sample * (1 - v.pan);
      this.right += sample * (1 + v.pan);
      v.gain *= v.decay;
      if (v.gain < .000018) { v.gain = 0; this.live--; }
    }
  }
}
