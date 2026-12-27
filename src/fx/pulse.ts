/** Combustion and metal do not have the same clock. Advance both at
 * flight rate so a tap, a replay and a paused photograph agree. */
export class Pulse {
  heat = 0;
  private pressed = false;
  private elapsed = 1;
  private endPressure = 0;

  reset() {
    this.heat = 0;
    this.pressed = false;
    this.elapsed = 1;
    this.endPressure = 0;
  }

  step(pressed: boolean, thrust: number, dt: number) {
    this.heat += (thrust - this.heat) * (1 - Math.exp(-dt / (thrust > this.heat ? 0.66 : 0.78)));
    this.elapsed = this.pressed === pressed ? Math.min(this.elapsed + dt, 1) : 0;
    this.pressed = pressed;
    if (pressed) this.endPressure = thrust;
  }

  get ignition() {
    return this.pressed ? Math.max(0, 1 - this.elapsed / 0.12) : 0;
  }

  get release() {
    return this.pressed ? 1 : Math.min(1, this.elapsed / 0.22);
  }

  get puff() {
    const age = this.release;
    return Math.min(1, age * 5) * (1 - age * age) * Math.sqrt(this.endPressure);
  }
}

/** With the valve open even the first small flow is luminous. When
 * closed, the chamber empties before the shaft stops pushing air. */
export function emission(pressed: boolean, thrust: number) {
  if (thrust <= 0) return 0;
  return pressed ? 0.55 + 0.45 * thrust : Math.max(0, (thrust - 0.4) / 0.6);
}

/** Compression cells are already established on short repeated burns.
 * Resolve the pressure ramp once per frame, identically on both tiers. */
export function compression(thrust: number) {
  const t = Math.min(1, Math.max(0, (thrust - 0.28) / 0.50));
  return t * t * (3 - 2 * t);
}

/** Requested length at the current pressure, before small fluctuations. */
export function plumeLength(thrust: number) {
  return 0.43 + 0.885 * thrust;
}
