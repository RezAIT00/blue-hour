/**
 * Where the lens is. Two ways to fly beside her, to be compared on the same run. Owner: O5.
 *
 * `shoulder` keeps the lens at the height of her chest. The horizon then runs through her, and whatever stands above the horizon is above her, whatever is below it
 * is below her: the picture itself tells which way she passes. When she comes down it tucks in behind her, between her and the parked cars.
 * `kerb` rides lower and steadier along the row of parked cars and looks up at her.
 *
 * Street space: `s` metres of the run, `x` right of the middle of the road, `h` above the road. No three.js in here, so that it can be tested without a picture.
 */
export type RigName = 'shoulder' | 'kerb';
export interface She { s: number; x: number; h: number; v: number; speed: number; thrust: number; grounded: boolean }
export interface Eye { s: number; x: number; h: number; /** Right of straight ahead, radians. */ yaw: number; /** Up, radians. */ pitch: number; roll: number; mm: number }

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ramp = (v: number, a: number, b: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Lets the first `free` through and holds the rest back more and more, never beyond twice of it. */
export const soft = (v: number, free: number) => { const over = Math.abs(v) - free; return over <= 0 ? v : Math.sign(v) * (free + free * (1 - Math.exp(-over / free))); };

/** A weight on a spring. `stiffness` in radians a second, `damping` 1 is just no overshoot. Exact for any length of picture. */
export class Spring {
  velocity = 0;
  constructor(public value = 0) {}
  reset(value: number): void { this.value = value; this.velocity = 0; }
  /** Critically damped, solved, so that it is the same at 30 and at 144 pictures a second. */
  step(target: number, stiffness: number, dt: number): number {
    const e = Math.exp(-stiffness * dt), d = this.value - target, k = this.velocity + stiffness * d;
    this.value = target + (d + k * dt) * e;
    this.velocity = (this.velocity - stiffness * k * dt) * e;
    return this.value;
  }
}

/** The lens as it really moves across the street: towards its place, but never faster than `most`, `home` on the way back, and never with more than `force`. Nothing that turns up in its way can make it jump. */
export class Glide {
  velocity = 0;
  private last = NaN;
  constructor(readonly most: number, readonly home: number, readonly force: number, public value = 0) {}
  reset(value: number): void { this.value = value; this.velocity = 0; this.last = NaN; }
  /** `lead` is how fast the target itself moves. In steps of at most 1/240 s, so that it is the same at 30 and at 144 pictures a second. */
  step(target: number, lead: number, stiffness: number, dt: number): number {
    const n = Math.max(1, Math.ceil(dt * 240)), d = dt / n;
    for (let i = 0; i < n; i++) {
      const f = clamp(stiffness * stiffness * (target - lead * (dt - (i + 1) * d) - this.value) + 2 * stiffness * (lead - this.velocity), -this.force, this.force);
      this.velocity = clamp(this.velocity + f * d, -this.home, this.most);
      this.value += this.velocity * d;
    }
    return this.value;
  }
  /** Follows something that moves: right on it as long as that is slow enough. */
  follow(target: number, stiffness: number, dt: number): number {
    if (Number.isNaN(this.last)) this.reset(target);
    else if (dt > 0) {
      const lead = (target - this.last) / dt; // when the target leaps it does not move, it is somewhere else
      this.step(target, Math.abs(lead) > 2.5 * this.most ? 0 : clamp(lead, -this.home, this.most), stiffness, dt);
    }
    this.last = target;
    return this.value;
  }
  /** How far it gets in `t` seconds towards the plus side. */
  reach(t: number): number {
    const v = Math.min(this.velocity, this.most), t1 = (this.most - v) / this.force;
    return t < t1 ? v * t + (this.force * t * t) / 2 : v * t1 + (this.force * t1 * t1) / 2 + this.most * (t - t1);
  }
}

/** Angles above the horizon of the lens. `low` and `high`: what comes, whole. `over`: the upper edge of what she passes over, `under`: the lower edge of what she passes under. These two go before everything but herself. */
export interface Must { low: number; high: number; over: number; under: number }

interface Shape {
  /** Metres left of her line, high and low. */
  readonly out: number; readonly tucked: number;
  readonly back: number; readonly mm: number;
  /** Height of the lens for her height. */
  height(h: number): number;
  /** Metres it sinks further while she stays low, and seconds it looks ahead of her climbing and falling. */
  readonly sink: number; readonly lead: number;
  /** Where she stands in the picture, -1 left to 1 right, high and low. */
  readonly right: number; readonly rightLow: number;
  readonly pitch: readonly [number, number];
  readonly stiff: number;
  /** Most metres that she may leave the lens behind, up or down. */
  readonly lag: number;
}
const SHAPES: Readonly<Record<RigName, Shape>> = {
  // 43 % of the picture's height, at 73 % of its width. Over the road the lens comes down to a hand above the water, so that the spray stands before the shops.
  shoulder: { out: 3.6, tucked: 1.8, back: 3.0, mm: 22, height: (h) => h + 0.95, sink: 0.6, lead: 0.1, right: 0.46, rightLow: 0.43, pitch: [0.09, -0.13], stiff: 8, lag: 1.0 },
  kerb: { out: 3.7, tucked: 2.0, back: 6.4, mm: 23, height: (h) => 1.35 + h * 0.6, sink: 0, lead: 0.05, right: 0.34, rightLow: 0.3, pitch: [0.09, 0.05], stiff: 5, lag: 9 },
};
/** Below this the lens is between the parked cars, above it over them. */
const CARS = [1.7, 3.4] as const;
/** The lens for another window than 16:9. An upright one keeps the height of the view, a flat phone or a very wide screen most of it: she and what comes must fit in. */
const narrow = (aspect: number) => (aspect < 16 / 9 ? aspect / (16 / 9) : (16 / 9 / aspect) ** 0.6);
export const LOWEST = 0.45;
/** It comes to rest a good hand above this. */
const ROAD = 0.35;
/** Seconds ahead of her fall that the lens begins to look down after her. */
const SOON = 0.12;

export class Rig {
  readonly eye: Eye = { s: 0, x: -4, h: 1.2, yaw: 0, pitch: 0, roll: 0, mm: 24 };
  /** Set by whoever knows what is in the way: metres to go aside and up. */
  readonly push = { x: 0, h: 0 };
  /** 0 to 1: an address on the right is near. The lens goes in behind her and she to the left, so that window, throw and tray are beside her and not hidden by her. */
  lean = 0;
  /** How far left the lens may hang now, so that it is beside everything in the row of parked cars in time. */
  least = -99;
  /** Metres it must stay higher than it would, because it cannot be beside a car any more before it is down. */
  hold = 0;
  /** The next picture starts a run: the lens is where it belongs at once. */
  snap = true;
  /** What must be in the picture, radians above and below the horizon as the lens sees it. Nothing: high below low. */
  readonly must: Must = { low: 1, high: -1, over: 1, under: -1 };
  /** Where the lens would be without any push, and how fast that place climbs. */
  readonly bare = { x: 0, h: 0, climb: 0 };
  private readonly height = new Spring();
  private readonly aside = new Spring();
  private readonly back = new Spring();
  private readonly tilt = new Spring();
  /** Across the street everything goes through here: 2.4 m/s are 4 cm in a picture and half a degree, and out again there is no hurry. */
  readonly across = new Glide(2.4, 1.5, 14);
  readonly lift = new Glide(10, 10, 80);
  /** Half a degree in a picture at the most, whatever moves the lens. */
  private readonly yaw = new Glide(0.44, 0.44, 9);
  private readonly pitch = new Glide(0.42, 0.42, 9);
  private readonly open = new Spring();
  private readonly turn = new Spring();
  private readonly sunk = new Spring();
  private readonly bank = new Spring();
  /** Metres the lens runs on towards her when something stops her dead: what it weighs. */
  private readonly swing = new Spring();
  private pace = 0;
  fresh = true;
  private readonly shape: Shape;

  constructor(readonly name: RigName) { this.shape = SHAPES[name]; }
  reset(): void { this.fresh = this.snap = true; this.lean = this.hold = 0; this.least = -99; this.push.x = this.push.h = 0; Object.assign(this.must, { low: 1, high: -1, over: 1, under: -1 }); }

  /** `aspect` is width by height of the picture. In a tall one the lens goes behind her: she stands right of the middle, the way ahead left of it. */
  update(she: She, dt: number, aspect: number): Eye {
    const { shape: c, eye } = this, fast = clamp((she.speed - 9) / 9, 0, 1);
    const sunk = this.fresh ? this.sunk.value = she.h < 1 ? c.sink : 0 : this.sunk.step(c.sink * (1 - ramp(she.h, 0.4, 1.8)), 5, dt);
    const wantH = Math.max(0.45, c.height(she.h + she.v * c.lead) - sunk), low = 1 - ramp(wantH, CARS[0], CARS[1]), { must } = this;
    const lean = this.fresh ? this.turn.value = this.lean : this.turn.step(this.lean, 3, dt);
    const tall = 1 - ramp(aspect, 0.65, 1.35);
    const wantX = -mix(mix(mix(c.out, c.tucked, low), Math.min(c.out, 1.35), lean), 1.55, tall), wantBack = mix(mix(c.back + 0.5 * low, 4, lean), 4.6, tall) + 0.5 * fast;
    let tilt = mix(c.pitch[0], c.pitch[1], clamp(she.h / 12, 0, 1)), wide = 0;
    if (must.high > must.low) {
      // The next hazards stay whole in the picture: the lens tilts to them, and opens when that is not enough.
      const half = Math.atan(Math.min(18 / c.mm / narrow(aspect) / aspect, 0.727)) * 0.88, top = must.high - half, foot = must.low + half;
      if (top > foot) { tilt = (top + foot) / 2; wide = Math.min(1, (top - foot) / 0.16); } else tilt = clamp(tilt, top, foot);
      // She falls and the edge above her runs up out of the picture, or the other way round: more of both in a wider glass, before it happens.
      const y = Math.max(0, she.h + clamp(she.v, -8, 8) * 0.4), lens = Math.max(LOWEST, y + 0.95 + clamp(she.v * -0.12, -c.lag, c.lag)), apart = Math.max(must.under - Math.atan2(y - 0.15 - lens, wantBack), Math.atan2(y + 1.95 - lens, wantBack) - must.over);
      wide = Math.max(wide, clamp((apart - 2 * half) / 0.1, 0, 1));
    }
    if (this.fresh) {
      this.fresh = false;
      this.bank.reset(0); this.swing.reset(0);
      this.height.reset(wantH); this.aside.reset(wantX); this.back.reset(wantBack); this.tilt.reset(tilt); this.open.reset(wide);
    } else if (dt > 0) {
      const was = this.height.value;
      this.height.step(wantH, c.stiff, dt);
      const lag = this.height.value - wantH;
      if (Math.abs(lag) > c.lag / 2) {
        this.height.value = wantH + soft(lag, c.lag / 2);
        this.height.velocity = (this.height.value - was) / dt; // it goes on from there when she stops at the road
      }
      this.aside.step(wantX, 3.5, dt);
      this.back.step(wantBack, 3, dt);
      if (this.pace - she.speed > 1.5) this.swing.velocity += this.pace - she.speed;
      this.swing.step(0, 9, dt);
      this.tilt.step(tilt, 5, dt);
      this.open.step(wide, 4, dt);
    }
    this.bare.x = this.aside.value + she.x;
    this.bare.h = this.height.value;
    this.bare.climb = this.height.velocity;
    const x = this.bare.x + this.push.x, h = this.push.h + Math.max(0, this.hold - Math.max(0, this.push.h)); // down under a hazard, or up above a roof
    if (this.snap) { this.across.reset(Math.max(x, this.least)); this.lift.reset(h); this.yaw.reset(0); this.pitch.reset(0); this.snap = false; }
    else if (dt > 0) {
      this.across.step(Math.max(x, this.least), x > this.least ? this.aside.velocity : 0, 9, dt);
      this.lift.follow(h, 13, dt); // holds a height while she climbs or falls away from it
    }
    eye.x = this.across.value;
    const over = this.height.value + this.lift.value - ROAD;
    eye.h = ROAD + (over + Math.sqrt(over * over + 0.04)) / 2; // she stops at the road at once, the lens does not
    const back = this.back.value - this.swing.value;
    this.pace = she.speed;
    eye.s = she.s - back;
    // Never higher than 72 degrees, else she is a doll at the foot of a tower. Upright it opens to 87 for a throw: the window stays in the picture until the parcel lies there.
    eye.mm = clamp((c.mm - 1.5 * fast - 3.7 * Math.max(1, aspect / (16 / 9)) ** 2 * this.open.value) * narrow(aspect), 18 / aspect / mix(0.727, 0.95, lean * tall), 18 / aspect / 0.43);
    // She keeps her place in the picture, the street turns behind her.
    const half = 18 / eye.mm, to = Math.atan2(she.x - eye.x, back);
    // Upright the window beside her runs out of the narrow picture first: with nothing ahead that has to be seen the lens turns further to it.
    eye.yaw = to - Math.atan(mix(mix(mix(c.right, c.rightLow, low), 0, lean), mix(0.42, must.high > must.low ? -0.2 : -0.55, lean), tall) * half);
    eye.pitch = this.tilt.value;
    // However she jumps, head and boots stay in the picture.
    const high = half / aspect, away = Math.hypot(back, she.x - eye.x), top = Math.atan2(she.h + 1.95 - eye.h, away), foot = Math.atan2(Math.max(-0.1, she.h + Math.min(0, she.v) * SOON) - 0.15 - eye.h, away), room = Math.atan(high * 0.93);
    // The edges she has to clear come first: for them she may stand closer to the edge of the picture.
    const last = Math.atan(high * 0.95);
    const up = top - room - eye.pitch, down = eye.pitch - room - foot;
    eye.pitch += (up + Math.sqrt(up * up + 0.002)) / 2 - (down + Math.sqrt(down * down + 0.002)) / 2;
    if (eye.pitch < must.under - last) eye.pitch = Math.min(must.under - last, Math.max(eye.pitch, foot + Math.atan(high * mix(0.97, 1.2, ramp(-she.v, 3, 8)))));
    if (eye.pitch > must.over + last) eye.pitch = Math.max(must.over + last, Math.min(eye.pitch, top - Math.atan(high * 0.97)));
    eye.yaw = this.yaw.follow(eye.yaw, 14, dt);
    eye.pitch = this.pitch.follow(eye.pitch, 14, dt);
    const roll = clamp(she.v * 0.0016, -0.014, 0.014);
    eye.roll = this.bank.step(roll, 7, dt); // she stops at the road at once, the horizon does not
    return eye;
  }
}
