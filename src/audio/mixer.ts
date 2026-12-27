import type { GameEvents, Surface } from '../contracts';
import type { Frame } from './frame';
import { Band, Bank, Noise } from './bank.mjs';
import { Dispatch } from './dispatch.mjs';
import { Hazards } from './hazards.mjs';
import { Sheet } from './sheet.mjs';
import { Rain } from './rain.mjs';
import { Street } from './street.mjs';
import { Score } from './score.mjs';

export type SoundEvent = { [K in keyof GameEvents]: { type: K; data: GameEvents[K] } }[keyof GameEvents];
export type Controls = { all: number; music: number; effects: number; paused: boolean; hidden: boolean };
const TAU = 2 * Math.PI;
const sat = (x: number) => Math.max(0, Math.min(1, x));
const slew = (x: number, to: number, step: number) => x + Math.max(-step, Math.min(step, to - x));

// Same pair of shafts, three workshop builds. The larger combustor
// stores pressure and breathes through a long duct. The light kit has
// less inertia, fewer blades and a much more exposed compressor.
const builds = [
  { response: 1, rotor: 1, blades: 11, core: 1, mouth: 1, ring: 1, air: 1, spit: 1, bass: .92, voice: 1 },
  { response: .68, rotor: .84, blades: 13, core: .74, mouth: .77, ring: .79, air: .68, spit: .65, bass: 1.22, voice: .71 },
  { response: 1.53, rotor: 1.19, blades: 9, core: 1.21, mouth: 1.24, ring: 1.19, air: 1.7, spit: 1.52, bass: .65, voice: 1.25 },
];

// Each hot section has its own shaft, fuel lag, pressure excursions and
// broadband exhaust. The rotor never retriggers at a button edge.
class Engine {
  readonly noise = new Noise();
  readonly fire = new Band();
  readonly rumble = new Band();
  readonly duct = new Band();
  readonly air = new Band();
  readonly edge = new Band();
  readonly side: number;
  private build = builds[0];
  private pressure = 0; private after = 0; private airLag = 0;
  private vane = 0; private metal = 0; private tail = 0; private snap = 0;
  private hunt = 0; private wobble = 0; private slow = 0;
  private readonly rate: number;
  private shaft = 0; private load = 0; private flow = 0;
  private phase = 0; private flutter = 0; private grit = 0; private pop = 0;
  private step = 0; private level = 0; private crackle = 0;
  constructor(sr: number, side: number) {
    this.side = side;
    this.rate = 48000 / sr;
    this.rumble.set(sr, 78 + side * 4, .88);
  }
  reset(seed: number) {
    this.noise.state = (seed ^ (this.side < 0 ? 0x78d36c13 : 0x12cefa79)) || 1;
    this.phase = this.noise.next() * Math.PI;
    this.pressure = this.after = this.hunt = this.wobble = this.slow = this.airLag = 0;
    this.vane = this.metal = this.tail = this.snap = 0;
    this.shaft = this.flow = this.load = this.flutter = this.grit = this.pop = 0;
    this.fire.reset(); this.rumble.reset(); this.duct.reset(); this.air.reset(); this.edge.reset();
  }
  tune(sr: number, dt: number, spool: number, thrust: number, turbine: number) {
    const b = this.build = builds[turbine] ?? builds[0], side = this.side;
    dt *= b.response;
    if (this.shaft === 0 && spool) this.shaft = Math.min(.35, spool);
    this.shaft += (spool - this.shaft) * (1 - Math.exp(-dt * (spool ? 20 + 4 * side : 2.9)));
    this.load += (thrust - this.load) * (1 - Math.exp(-dt * (thrust > this.load ? 58 + 10 * side : 9 + side)));
    this.flow += (thrust - this.flow) * (1 - Math.exp(-dt * 10));
    this.tail += (this.shaft - this.tail) * (1 - Math.exp(-dt * (5.3 + side)));
    const rpm = this.shaft, hz = Math.max(85, (120 + 603 * rpm) * (1 + .0039 * side) * b.rotor);
    this.step = TAU * hz / sr;
    this.metal = TAU * (619 + 1140 * this.tail + side * 11) * b.ring / sr;
    this.level = sat(rpm * 4);
    this.fire.set(sr, (247 + 76 * this.load + 9 * side) * b.core, 1.34 * b.core);
    this.duct.set(sr, (827 + 437 * this.flow + 21 * side) * b.mouth, 14 * b.ring);
    this.air.set(sr, 2180 + 1670 * rpm, .81);
    this.edge.set(sr, b.blades * hz, 9);
    // The shock cells are tied to the visible jet, not the coasting shaft.
    this.crackle = sat((thrust - .72) / .22) * b.spit;
  }
  sample() {
    const x = this.noise.next(), y = this.noise.next();
    const k = this.rate, b = this.build;
    this.flutter += .0041 * k * (y - this.flutter);
    this.slow += .00037 * k * (x - this.slow);
    this.grit += .046 * k * (x - this.grit);
    this.hunt += .00078 * k * (this.slow - this.hunt);
    this.wobble += .00031 * k * (this.hunt - this.wobble);
    this.phase += this.step * (1 + .44 * this.wobble + .079 * this.flutter + .009 * this.grit);
    if (this.phase > TAU) this.phase -= TAU;
    const load = this.load, rpm = this.shaft;
    this.vane += this.metal * (1 + .18 * this.wobble + .05 * this.flutter);
    if (this.vane > TAU) this.vane -= TAU;
    const rotor = Math.sin(this.phase), blade = Math.sin(this.phase * b.blades + .45 * this.grit);
    const strain = Math.max(0, load - rpm + .24);
    const core = this.fire.tick(x) + b.bass * this.rumble.tick(y);
    this.pressure += .128 * k * b.ring * (core - this.pressure);
    this.after += .16 * k * b.ring * (this.pressure - this.after);
    const breath = 1 + 4.55 * this.flutter + 9.8 * this.slow + 11 * this.wobble;
    const combustion = (.016 + .062 * load) * this.after * breath;
    // Casing, second shaft order and impeller. The casing resonates through
    // the rising order and hangs back on deceleration as pressure equalises.
    const whine = (.006 + (.014 + .018 * load) * rpm * rpm + .01 * strain) * rotor * (1 + 4 * this.flutter)
      + (.003 + .004 * this.flow) * Math.sin(2 * this.phase + .98 * this.grit)
      + (.0025 + .0055 * load) * Math.sin(this.vane + .6 * this.grit) * (1 - 6 * this.slow)
      + (.003 + .006 * load + .013 * strain) * this.duct.tick(y);
    const inlet = (.00095 + .0023 * this.flow) * this.air.tick(y)
      + (.0006 + .0016 * rpm) * (this.edge.tick(x) + .52 * blade);
    this.airLag += .62 * Math.min(k, 1) * (inlet - this.airLag);
    this.pop *= 1 - .25 * k;
    this.snap *= 1 - .061 * k;
    if (x > 1 - this.crackle * (133 + 87 * breath) * k / 48000) {
      this.pop += .084 + .045 * y;
      // Fewer, longer little spits live on the top end of the pressure wave.
      if (y > .74) this.snap += .091 * breath;
    }
    return this.level * (combustion + whine * b.voice + this.airLag * b.air + this.pop * (y + this.grit) + this.snap * this.airLag * 45);
  }
}

// The shafts above keep turning during a fall. What crosses the two
// exhausts together is the pressure wave on opening the fuel valve.
// The timing follows S4's Pulse, including the much slower metal heat.
class Burn {
  private readonly rng = new Noise();
  private readonly chest = new Band();
  private readonly rim = new Band();
  private readonly spray = new Band();
  private readonly dt: number;
  private down = false;
  private explicit = false;
  private age = 1;
  private heat = 0;
  private kick = 0;
  private puff = 0;
  private length = 0;
  private aim = 0;
  private gate = 0;
  private weight = 0;
  private push = 0;
  private previous = 0;
  private since = 1;
  private lastWarning = 0;
  private hollow = 0;
  gain = 0;
  pressure = 0;
  constructor(sr: number) {
    this.dt = 1 / sr;
    this.chest.set(sr, 69, 1.17);
    this.rim.set(sr, 148, 1.66);
    this.spray.set(sr, 1370, .93);
  }
  reset(seed: number) {
    this.down = this.explicit = false;
    this.age = this.since = 1;
    this.rng.state = (seed ^ 0x37cf269) || 1;
    this.chest.reset(); this.rim.reset(); this.spray.reset();
    this.kick = this.puff = this.heat = this.length = this.previous = 0;
    this.gate = this.aim = this.weight = this.push = this.lastWarning = this.hollow = 0;
    this.gain = this.pressure = 0;
  }
  valve(pressed: boolean, thrust: number) {
    this.explicit = true;
    if (this.down === pressed) return;
    // Rapid corrections do not reload the chamber. An isolated tap does.
    if (pressed) this.kick = sat((this.age - .024) / .13);
    else this.puff = sat((this.age - .013) / .073) * Math.sqrt(Math.max(thrust, this.previous));
    this.age = 0;
    this.down = pressed;
  }
  tune(s: Frame, dt: number, fuel: number, rpm: number, warned: number) {
    // A take can begin halfway through the tail of a previous burn.
    if (!this.explicit && s.valve >= 0) this.valve(s.valve === 1, fuel);
    else if (!this.explicit && fuel > 0) this.valve(true, fuel);
    if (warned !== this.lastWarning) { this.lastWarning = warned; this.since = 0; }
    const metal = s.nozzleHeat >= 0 ? s.nozzleHeat :
      this.heat + (fuel - this.heat) * (1 - Math.exp(-dt / (fuel > this.heat ? .66 : .78)));
    this.heat = metal;
    const air = .46 * fuel + .54 * sat((rpm - .35) / .65);
    this.weight = (.63 + .27 * air + .10 * metal) * (builds[s.turbine] ?? builds[0]).bass;
    this.length = this.down ? .55 + .45 * fuel : sat((fuel - .40) / .60);
    // Reopening before the plume goes out sustains the broadband core.
    // Let the visible length carry the change in the lower resonances.
    this.aim = this.down || this.length > 0 ? 1 : 0;
    this.previous = fuel;
  }
  sample() {
    const dt = this.dt, t = this.age;
    this.age += dt;
    this.since += dt;
    // A narrow opening for each real approach, including overlapping pairs.
    const dip = sat((.31 - this.since) / .16);
    this.hollow += (dip - this.hollow) * (dt * 184);
    // A stalled picture can leave thrust at 1 even after burnEnded.
    // Allow a complete 30 ms decay before the puff expires in that case.
    const aim = !this.down && t >= .18 ? 0 : this.aim;
    this.gate = slew(this.gate, aim, dt * (aim ? 250 : 33));
    if (!this.down && t >= .22) {
      this.gain = this.pressure = 0;
      return;
    }
    const x = this.rng.next(), y = this.rng.next();
    const low = this.chest.tick(x), mid = this.rim.tick(y), air = this.spray.tick(y);
    const flash = this.down ? this.kick * sat(1 - t / .12) : 0;
    const u = this.down ? 1 : sat(t / .22);
    const release = this.puff * sat(u * 5) * (1 - u*u);
    const blast = flash * flash * sat(t * 800);
    this.push += (this.length * this.weight - this.push) * (dt * 92);
    const near = this.gate * (1 + .35 * flash) * (1 - .23 * this.hollow);
    this.gain = near;
    this.pressure = (.032 * this.push * near + .054 * blast) * (low + .42 * mid)
      + .019 * blast * air + .019 * release * (.51 * low + .48 * mid + .75 * air);
  }
}

// Emissions pass through three fractional delays. Each facade sends part
// of its first image to the opposite facade. The ground path has no feedback.
class StreetSpace {
  private readonly left: Float32Array;
  private readonly right: Float32Array;
  private readonly road: Float32Array;
  private write = 0;
  private dL = 0; private dR = 0; private dG = 0;
  private goalL = 0; private goalR = 0; private goalG = 0;
  private l = 0; private r = 0; private g = 0;
  private wallL = 0; private wallR = 0; private floor = 0;
  private smoothing: number;
  private damping: number;
  outL = 0; outR = 0;
  constructor(sr: number) {
    this.left = new Float32Array(Math.ceil(sr * .18));
    this.right = new Float32Array(this.left.length);
    this.road = new Float32Array(this.left.length);
    this.smoothing = 1 - Math.exp(-34 / sr);
    this.damping = 1 - Math.exp(-TAU * 5400 / sr);
  }
  reset() {
    this.left.fill(0); this.right.fill(0); this.road.fill(0);
    this.write = this.dL = this.dR = this.dG = this.l = this.r = this.g = 0;
    this.wallL = this.wallR = this.floor = 0;
  }
  tune(sr: number, dt: number, s: Frame) {
    const scale = 2 * sr / 343, h = Math.max(0, s.altitude) + 1.12;
    this.goalL = scale * Math.min(28, s.left);
    this.goalR = scale * Math.min(28, s.right + .19);
    this.goalG = scale * Math.min(28, h);
    if (!this.dL) {
      this.dL = this.goalL; this.dR = this.goalR; this.dG = this.goalG;
    }
    const k = 1 - Math.exp(-dt * 30), wall = 1 - s.open;
    this.wallL += (wall * Math.min(.58, 3.31 / s.left) - this.wallL) * k;
    this.wallR += (wall * Math.min(.58, 3.29 / s.right) - this.wallR) * k;
    this.floor += ((.48 + .12 * s.wet) / (1 + .52 * h) - this.floor) * k;
  }
  private tap(line: Float32Array, delay: number) {
    const n = this.write - delay;
    // A delay of 288.00000000000006 at 44.1 kHz can round the
    // wrapped coordinate to line.length, exactly one sample past the end.
    const u = n < 0 ? n + line.length : n;
    if (u >= line.length) return line[0];
    const i = u | 0;
    return line[i] + (u - i) * (line[i + 1 === line.length ? 0 : i + 1] - line[i]);
  }
  sample(a: number, b: number) {
    const k = this.smoothing;
    this.dL += (this.goalL - this.dL) * k;
    this.dR += (this.goalR - this.dR) * k;
    this.dG += (this.goalG - this.dG) * k;
    this.l += (this.tap(this.left, this.dL) - this.l) * this.damping;
    this.r += (this.tap(this.right, this.dR) - this.r) * this.damping;
    this.g += (this.tap(this.road, this.dG) - this.g) * this.damping;
    const l = this.l * this.wallL, r = this.r * this.wallR, g = this.g * this.floor;
    this.left[this.write] = a + r * 1.46;
    this.right[this.write] = b + l * 1.46;
    this.road[this.write] = .5 * (a + b);
    if (++this.write === this.left.length) this.write = 0;
    this.outL = l + .18 * r + g;
    this.outR = r + .18 * l + g;
  }
}

// One side of the street. The train rises through gratings at irregular
// intervals and the air conditioner is occluded between shop openings.
class Curb {
  private readonly rng = new Noise();
  private readonly traffic = new Band();
  private readonly wheels = new Band();
  private readonly drain = new Band();
  private readonly wash = new Band();
  private readonly grate = new Band();
  private readonly vent = new Band();
  private readonly voices = new Band();
  private glass = 0; private breath = 0;
  private readonly side: number;
  private readonly sr: number;
  private drop = 0; private dropAge = 0; private dropPitch = 0; private dropLevel = 0;
  private nextDrop = 0; private fan = 0; private gust = 0;
  private cars = 0; private wind = 0; private water = 0; private room = 0; private train = 0;
  private spray = 0; private delay = 0;
  private readonly rail = new Band();
  private readonly tyre = new Band();
  private axle = 0; private gap = 0; private pair = false;
  private pass = 0; private carPhase = 0; private carStep = 0;
  constructor(sr: number, side: number) {
    this.sr = sr;
    this.side = side;
    this.traffic.set(sr, 132 + 16 * side, .83);
    this.wheels.set(sr, 870 + 42 * side, .65);
    this.drain.set(sr, 2270 + side * 430, 1.41);
    this.wash.set(sr, 4910, .75);
    this.grate.set(sr, 55 - 7 * side, 1.37);
    this.vent.set(sr, 314 + 36 * side, 3.5);
    this.voices.set(sr, 630 - 65 * side, 2.1);
    this.rail.set(sr, 272 + 13 * side, 4.3);
    this.tyre.set(sr, 1420, 1.1);
  }
  reset(seed: number) {
    this.rng.state = (seed ^ (this.side < 0 ? 0x19e3387 : 0xb4d2452)) || 13;
    this.drop = this.nextDrop = this.fan = this.gust = this.dropLevel = 0;
    this.cars = this.wind = this.water = this.room = this.train = this.spray = 0;
    this.delay = (seed % 7) * .53;
    this.pair = false;
    this.axle = this.gap = this.pass = this.carPhase = this.carStep = 0;
    this.rail.reset(); this.tyre.reset();
    this.traffic.reset(); this.wheels.reset(); this.drain.reset(); this.wash.reset();
    this.grate.reset(); this.vent.reset(); this.voices.reset();
    this.glass = this.breath = 0;
  }
  tune(s: Frame, dt: number, age: number) {
    const k = 1 - Math.exp(-dt * 22);
    const near = 1 / (1 + .39 * s.altitude);
    const car = Math.sin(age * .79 + this.side * 1.3 + this.delay);
    const train = sat(1 - Math.abs(age - 5 - this.delay) / 3.8);
    // In old takes a close pass was the only moving car. Leave it out
    // when the picture carries S3's actual car on the far cross street.
    const x = (s.crossing ?? 50) / 4.6;
    const offset = x - this.side * (s.seed % 2 ? .95 : -.95);
    this.pass += k * ((s.crossingSign ? 0 : .038) * s.open / (1 + offset * offset) - this.pass);
    this.carStep = TAU * (121 - 5.6 * x / Math.sqrt(1 + x * x)) / this.sr;
    if (age > this.delay + 9) this.delay += 14 + 4 * this.rng.next();
    this.cars += k * (.008 + .003 * car + s.open * (.012 + .007 * car) - this.cars);
    this.train += k * (.023 * train * near - this.train);
    this.wind += k * (.002 + .00037 * s.speed + .00042 * s.wind - this.wind);
    const lit = (this.side < 0 ? s.shopL : s.shopR) ?? 0;
    this.room += k * (lit * .022 - this.room);
    this.breath = .53 + .24*Math.sin(age*9 + this.delay) + .22*Math.sin(age*17.3 - this.side);
    this.water += k * ((.0025 + .0015 * s.wet + .005 * s.rain) * near - this.water);
    this.spray += k * (.032 * near * (.22 + .78 * s.wet) * s.wash - this.spray);
  }
  sample() {
    const x = this.rng.next(), y = this.rng.next(), z = this.rng.next();
    this.gust += .00083 * (y - this.gust);
    if (--this.nextDrop <= 0) {
      this.nextDrop = this.sr * (.086 + .29 * (1 + x) ** 2);
      this.dropLevel = this.water * (4.9 + 4 * z);
      this.dropAge = this.drop = 0;
      this.dropPitch = (1280 + 720 * y) * TAU / this.sr;
    }
    let drip = 0;
    if (this.dropAge < .08) {
      this.drop += this.dropPitch * (1 + 14 * this.dropAge);
      drip = this.dropLevel * Math.sin(this.drop) * Math.exp(-95 * this.dropAge) * sat(1400 * this.dropAge);
      this.dropAge += 1 / this.sr;
    }
    this.fan += TAU * (119 + 5 * this.side) / this.sr;
    if (this.fan > TAU) this.fan -= TAU;
    const a = this.traffic.tick(x), rubber = this.wheels.tick(z);
    if (--this.gap <= 0) {
      this.pair = !this.pair;
      this.gap = this.sr * (this.pair ? .109 + .007 * z : .43 + .047 * x);
      this.axle = .72 + .18 * y;
    }
    this.axle *= 1 - 26 / this.sr;
    const rail = this.train * (this.grate.tick(y) + .22 * a + this.axle * this.rail.tick(y));
    this.carPhase += this.carStep;
    if (this.carPhase > TAU) this.carPhase -= TAU;
    const pass = this.pass * (.43 * Math.sin(this.carPhase) + .21 * Math.sin(3 * this.carPhase + .39)
      + .83 * a + .45 * this.tyre.tick(z));
    const street = this.cars * (.69 * a + .37 * rubber) + rail + pass;
    const gutter = this.drain.tick(y) * this.water + drip;
    const breeze = (.4 * rubber + .9 * a) * this.wind;
    // Distant fan and a changing murmur, with treble lost in glass.
    const room = .49*Math.sin(this.fan) + .17*Math.sin(4*this.fan)
      + .51*this.vent.tick(x) + .77*this.voices.tick(z)*this.breath;
    this.glass += Math.min(1, 3800/this.sr) * (room - this.glass);
    const glass = this.glass * this.room;
    return (street + breeze) * (1 + 7.1 * this.gust) + glass + gutter
      + this.spray * (.52 * this.wash.tick(z) + .58 * rubber) * (1 + 11 * this.gust);
  }
}

class Foley extends Bank {
  private landing = -1;
  private valve = -1;
  override reset(seed: number) {
    super.reset(seed);
    this.landing = this.valve = -1;
  }
  private sole(speed: number, pan: number, surface: Surface, weight: number) {
    const f = 1 + this.rng.next() * .11 + pan * .033;
    const metal = surface === 'ironPlate' || surface === 'castIron' || surface === 'steel';
    const wet = surface === 'puddle' ? 1 : .45 + .15 * this.rng.next();
    weight *= .74 + .09 * this.rng.next();
    this.strike(153 * f, 1.35, .132 * weight, pan, .0016, .021);
    this.strike(162 * f, 0, .11 * weight, pan, .001, .018, 0, -970);
    this.strike(1080 * f, .87, .074 * weight, pan, .00065, .009);
    this.strike(630 / f, 1.6, .055 * weight, pan, .002, .018, .024 * f);
    this.strike(3270 * f, .69, .079 * wet * weight, pan, .0032, .026, .009 * f);
    this.strike(5560 / f, 1.6, .028 * wet * weight, pan, .011, .034, .031 * f);
    // Thin displaced water droplets outlive the body of the impact.
    this.strike(2840 * f, 7, .054 * wet * weight, -.22, .001, .004, .018 * f);
    this.strike(1800 / f, 0, .039 * wet * weight, pan, .001, .008, .043 * f, 19900);
    this.strike(3970 * f, 5.5, .02 * wet * weight, .21, .001, .006, .061 * f);
    if (metal) this.strike(824 * f, 0, .074 * weight, pan, .0014, .066);
    if (speed > 7) this.strike(1704 * f, 5, .017 * weight, -pan, .001, .021, .042 * f);
  }
  event(e: SoundEvent, s: Frame, age: number) {
    switch (e.type) {
      case 'runStarted':
        this.strike(1370, 3.1, .029, -.2, .001, .009, .011);
        this.strike(415, 1.2, .027, .09, .001, .017, .03);
        break;
      case 'runOver':
        this.strike(419, 3, .048, .16, .001, .014);
        this.strike(1387, 0, .021, -.12, .001, .044, .007);
        this.strike(315, 1.6, .032, .21, .0014, .022, .037);
        break;
      case 'burnStarted':
      case 'burnEnded': {
        // A series of taps faster than the valve can reseat moves the
        // shaft continuously. Only the available pressure makes a transient.
        const pressure = sat((age - this.valve - .038) * 4.7);
        this.valve = age;
        if (!pressure) break;
        const f = .93 + .22 * s.spool + .048 * this.rng.next();
        if (e.type === 'burnStarted') {
          this.strike(2170 * f, 2.9, .022 * pressure, -.18, .001, .006);
          this.strike(215 * f, .8, .039 * pressure, .05, .016, .044, .002);
          this.strike(920 * f, .91, .019 * pressure, .2, .018, .041, .009);
        } else {
          this.strike(3220 * f, 2.4, .014 * pressure, .23, .001, .006);
          this.strike(1620 * f, 1.2, .019 * pressure, -.08, .014, .076, .002);
          this.strike(2460 * f, 4.7, .012 * pressure, .19, .029, .047, .014);
        }
        break;
      }
      case 'tookOff':
        this.strike(3050, .87, .019, .1, .021, .053);
        this.strike(115, 1.24, .036, -.13, .025, .062);
        break;
      case 'landed': {
        // Grey flight can emit a zero-force landing every step of launch.
        if (e.data.force <= .001 || age - this.landing < .085) return;
        this.landing = age;
        const weight = .48 + sat(e.data.force) * .61;
        this.strike(91, .87, .185 * weight, 0, .002, .048);
        this.strike(235, 1.32, .087 * weight, -.07, .001, .032);
        this.strike(1740, .91, .079 * weight, -.08, .001, .014);
        this.strike(4120, 1.2, .049 * weight, .23, .011, .051, .012);
        this.strike(681, 0, .023 * weight, -.29, .002, .026, .054);
        this.strike(1260, 3.7, .022 * weight, -.16, .0019, .02, .041);
        this.strike(1750, 0, .019 * weight, .16, .001, .009, .072, 26000);
        this.strike(2760, 0, .014 * weight, -.19, .001, .012, .102, 30700);
        break;
      }
      case 'footContact':
        this.sole(s.speed, e.data.foot === 'left' ? -.2 : .2, e.data.surface,
          (.61 + sat(e.data.force) * .46) * (age - this.landing < .04 ? .75 : 1));
        break;
      case 'footLift':
        this.strike(2690, .94, .025, e.data.foot === 'left' ? -.22 : .22, .003, .017);
        break;
      case 'hit':
      case 'touched': {
        const weight = (.55 + .65 * sat(e.data.speed / 12)) * (e.type === 'hit' ? 1 : .46);
        const pan = -.42 * e.data.normal.x;
        this.strike(95, .88, .23 * weight, pan, .001, .072);
        this.strike(411, 1.1, .17 * weight, pan, .00075, .04);
        this.strike(2870, .84, .149 * weight, pan, .00052, .019);
        this.strike(196, .66, .087 * weight, -pan, .003, .044, .047);
        if (e.data.surface === 'steel' || e.data.surface === 'castIron') {
          this.strike(583, 0, .092 * weight, pan, .0009, .146);
          this.strike(1551, 0, .051 * weight, pan, .0009, .087, .002);
        }
        break;
      }
    }
  }
}

// A short, unloaded run on the bench. The two hot sections need their
// own shaft state while play is frozen. Fade out before changing kits.
class Bench {
  private readonly a: Engine;
  private readonly b: Engine;
  private pending = -1;
  private kit = -1;
  private level = 0;
  private elapsed = 0;
  private fuel = 0;
  private end = false;
  private readonly fade: number;
  left = 0; right = 0;

  constructor(sr: number) {
    this.a = new Engine(sr, -1);
    this.b = new Engine(sr, 1);
    this.fade = 1 / (sr * .014);
  }
  reset() {
    this.level = this.left = this.right = 0;
    this.pending = this.kit = -1;
  }
  event({ sound, turbine }: GameEvents['menu']) {
    if (sound === 'back' || sound === 'shutter') {
      this.pending = -1;
      this.end = true;
    } else if (turbine !== undefined && builds[turbine] && sound !== 'refused') {
      this.pending = turbine;
      this.end = true;
    }
  }
  tune(sr: number, dt: number) {
    if (this.kit < 0 && this.pending >= 0) {
      this.kit = this.pending;
      this.pending = -1;
      this.end = false;
      this.elapsed = this.fuel = 0;
      this.a.reset(3421);
      this.b.reset(3421);
    }
    if (this.kit < 0) return;
    const t = this.elapsed, k = this.kit;
    const burn = t > .092 && t < .395;
    const rise = k === 1 ? .15 : k === 2 ? .05 : .095;
    const fall = k === 1 ? .17 : k === 2 ? .05 : .085;
    this.fuel += ((burn ? .94 : 0) - this.fuel) * (1 - Math.exp(-dt/(burn ? rise : fall)));
    const spin = t < .55 ? .35 + .65 * this.fuel : 0;
    this.a.tune(sr, dt, spin, this.fuel, k);
    this.b.tune(sr, dt, spin, this.fuel, k);
    this.elapsed += dt;
    if (t > .93 + 2.1 * fall) this.end = true;
  }
  sample() {
    if (this.kit < 0) return;
    this.level = slew(this.level, this.end ? 0 : 1, this.fade);
    if (!this.level && this.end) {
      this.left = this.right = 0;
      this.kit = -1;
      return;
    }
    const a = this.a.sample(), b = this.b.sample();
    this.left = this.level * (.48 * a + .19 * b);
    this.right = this.level * (.48 * b + .19 * a);
  }
}

// A pause can arrive with every shoe and impact voice occupied. Keep
// the physical switches running independently of the frozen game clock.
class Switches extends Bank {
  event(e: SoundEvent) {
    if (e.type === 'qualityRequested') {
      this.strike(1080, 5.5, .024, 0, .001, .012, .031);
      this.strike(3390, 4.4, .017, 0, .0012, .009, .052);
      return;
    }
    if (e.type !== 'menu') return;
    const { sound } = e.data;
    const v = .97 + .03*this.rng.next();
    if (sound === 'shutter') {
      // Spring, first curtain, second curtain and the catch settling.
      this.strike(1420*v, 4.1, .047, -.19, .0007, .011);
      this.strike(524, 1.1, .071, -.14, .001, .021, .009);
      this.strike(3320/v, 2, .042, -.06, .003, .011, .013);
      this.strike(369*v, 2.7, .067, .09, .0014, .026, .066);
      this.strike(1965*v, 5, .037, .16, .0008, .019, .068);
      this.strike(883, 0, .025, .2, .001, .024, .082);
      return;
    }
    if (sound === 'move') {
      this.strike(1206*v, 2.2, .032, 0, .0007, .007);
      this.strike(2979/v, 3.2, .019, 0, .001, .006, .002);
      return;
    }
    const base = sound === 'refused' ? 236 : sound === 'back' ? 409 : 641;
    this.strike(base*v, 2.4, .054, 0, .0008, .013);
    this.strike(base*1.61, 0, .037, 0, .002, .016, .003);
    if (sound === 'buy') {
      // Two slips of a ratchet and the socket seating against its stop.
      this.strike(1980*v, 6.4, .046, .12, .001, .014, .026);
      this.strike(2971/v, 4, .039, .16, .001, .011, .054);
      this.strike(281, 2, .087, .08, .0013, .039, .088);
      this.strike(1120*v, 0, .037, .08, .001, .057, .091);
    } else if (sound === 'refused') {
      this.strike(328*v, 1.5, .067, 0, .002, .024, .044);
    } else if (sound === 'back') {
      this.strike(683*v, 4.2, .024, 0, .001, .013, .045);
    }
  }
}

export type Stem = 'mix' | 'turbine' | 'space' | 'street' | 'steps' | 'music' | 'hazards' | 'pickups';

// The AudioWorklet and the film printer call exactly this class. Block
// length may be less than 128 to place a recorded foot on its own sample.
export class Mixer {
  private readonly sr: number;
  private readonly left: Engine;
  private readonly right: Engine;
  private readonly burn: Burn;
  private readonly west: Curb;
  private readonly east: Curb;
  private readonly room: StreetSpace;
  private readonly foley: Foley;
  private readonly panel: Switches;
  private readonly bench: Bench;
  // The film printer can hand the same playing score across camera cuts.
  score: Score;
  private readonly hazards: Hazards;
  private readonly dispatch: Dispatch;
  private readonly rain: Rain;
  private readonly street: Street;
  private readonly sheet: Sheet;
  private s: Frame;
  private age = 0;
  private waiting = false;
  private paused = false;
  private hidden = false;
  private all = 1;
  private fx = 1;
  private allTarget = 1;
  private fxTarget = 1;
  private music = 1;
  private musicTarget = 1;
  private level = 0;
  private lastL = 0; private lastR = 0; private fadeL = 0; private fadeR = 0;
  private resetGain = 0;
  muted = false;
  solo: Stem = 'mix';
  // Only a film starting on foot takes a street pickup before the first bar.
  streetStart = false;
  private pickupTime = 0;
  // Optional film tracks. Never allocated or posted by the browser.
  print?: Record<Exclude<Stem, 'mix'>, [Float32Array, Float32Array]>;
  master = 1.2;

  constructor(sr: number, s: Frame) {
    this.sr = sr;
    this.s = s;
    this.left = new Engine(sr, -1);
    this.right = new Engine(sr, 1);
    this.burn = new Burn(sr);
    this.west = new Curb(sr, -1);
    this.east = new Curb(sr, 1);
    this.room = new StreetSpace(sr);
    this.foley = new Foley(sr);
    this.panel = new Switches(sr, 24);
    this.bench = new Bench(sr);
    this.score = new Score(sr);
    this.hazards = new Hazards(sr);
    this.dispatch = new Dispatch(sr, 48);
    this.rain = new Rain(sr);
    this.street = new Street(sr);
    this.sheet = new Sheet(sr);
    this.reset(s.seed);
    this.rain.frame(s);
    this.street.frame(s);
  }
  reset(seed: number, waitForFrame = false) {
    this.waiting = waitForFrame;
    this.fadeL = this.lastL;
    this.fadeR = this.lastR;
    this.resetGain = 1;
    this.level = this.age = this.pickupTime = 0;
    this.left.reset(seed);
    this.right.reset(seed);
    this.burn.reset(seed);
    this.west.reset(seed);
    this.east.reset(seed);
    this.foley.reset(seed);
    this.panel.reset(seed ^ 7031);
    this.bench.reset();
    this.score.reset(seed);
    this.hazards.reset(seed);
    this.dispatch.reset(seed);
    this.rain.reset(seed);
    this.street.reset(seed);
    this.sheet.reset(seed);
    this.room.reset();
  }
  frame(s: Frame) {
    this.s = s;
    if (s.valve >= 0) this.burn.valve(s.valve === 1, s.thrust);
    this.hazards.frame(s);
    this.rain.frame(s);
    this.street.frame(s);
    this.sheet.frame(s);
    this.dispatch.frame(s, this.score);
    this.waiting = false;
  }
  controls(c: Controls, initial = false) {
    this.hidden = c.hidden;
    this.paused = c.paused;
    this.allTarget = Number.isFinite(c.all) ? sat(c.all) ** 2 : 1;
    this.fxTarget = Number.isFinite(c.effects) ? sat(c.effects) ** 2 : 1;
    this.musicTarget = Number.isFinite(c.music) ? sat(c.music) ** 2 : 1;
    if (initial) { this.all = this.allTarget; this.fx = this.fxTarget; this.music = this.musicTarget; }
  }
  event(e: SoundEvent) {
    if (this.streetStart && e.type === 'runStarted') return;
    if (e.type === 'burnStarted' || e.type === 'burnEnded') this.burn.valve(e.type === 'burnStarted', this.s.thrust);
    this.foley.event(e, this.s, this.age);
    this.panel.event(e);
    if (e.type === 'menu') this.bench.event(e.data);
    this.score.event(e);
    this.hazards.event(e, this.s);
    this.dispatch.event(e, this.s, this.score);
    this.street.event(e);
  }
  process(l: Float32Array, r: Float32Array, at = 0, n = l.length - at) {
    const sr = this.sr, dt = n / sr, s = this.s, f = this.foley, h = this.hazards, p = this.dispatch;
    const stop = this.paused || this.hidden || this.muted || this.waiting;
    const freeze = stop && !this.level;
    if (!freeze) {
      // During a crash the game keeps decaying shaft speed and thrust.
      // Follow that same state right down to rest.
      const moving = s.flying || s.stopping;
      const rpm = moving ? sat(s.spool) : 0, fuel = moving ? sat(s.thrust) : 0;
      this.left.tune(sr, dt, rpm, fuel, s.turbine);
      this.right.tune(sr, dt, rpm, fuel, s.turbine);
      this.burn.tune(s, dt, fuel, rpm, h.warned);
      this.west.tune(s, dt, this.age);
      this.east.tune(s, dt, this.age);
      this.room.tune(sr, dt, s);
      h.tune(dt, s);
      this.rain.tune(s, dt);
      this.street.tune(s, dt);
      this.age += dt;
    }
    this.bench.tune(sr, dt);
    const fade = 1 / (.01 * sr), smooth = 1 / (.004 * sr);
    for (let i = at; i < at + n; i++) {
      this.level = slew(this.level, stop ? 0 : 1, fade);
      this.all = slew(this.all, this.hidden || this.muted ? 0 : this.allTarget, fade);
      this.fx = slew(this.fx, this.fxTarget, fade);
      this.music = slew(this.music, this.musicTarget, fade);
      f.sample(freeze);
      this.panel.sample();
      this.bench.sample();
      let jetL = 0, jetR = 0, streetL = 0, streetR = 0, wetL = 0, wetR = 0;
      if (!freeze) {
        const pickup = this.streetStart && this.pickupTime < 1.35 * sr;
        if (!pickup) this.score.sample(s);
        h.sample();
        p.sample();
        this.burn.sample();
        const hotL = this.left.sample() * this.burn.gain, hotR = this.right.sample() * this.burn.gain;
        const pool = this.sheet;
        pool.sample(.81 * hotL + .41 * hotR + this.burn.pressure, .81 * hotR + .41 * hotL + this.burn.pressure);
        jetL = pool.jetL; jetR = pool.jetR;
        const west = this.west.sample(), east = this.east.sample();
        this.rain.sample();
        this.street.sample();
        streetL = west + .28 * east + this.rain.left + pool.left + this.street.left;
        streetR = east + .28 * west + this.rain.right + pool.right + this.street.right;
        if (pickup) {
          // Let the first shoe land in the city, then bring the idle up
          // under the acceleration. Start the score just before liftoff.
          const t = this.pickupTime++ / sr;
          const idle = sat((t - .12) * 1.71), city = 1 + .86 * sat(1 - t / 1.23);
          jetL *= idle; jetR *= idle;
          streetL *= city; streetR *= city;
        }
        const reflected = 1 - .54 * pool.close;
        this.room.sample(jetL * reflected + f.left + p.left + .55 * h.left + .33 * streetL,
          jetR * reflected + f.right + p.right + .55 * h.right + .33 * streetR);
        wetL = this.room.outL;
        wetR = this.room.outR;
      }
      const gain = this.master * this.fx * this.all, w = gain * this.level;
      const menuL = gain * (this.panel.left + this.bench.left), menuR = gain * (this.panel.right + this.bench.right);
      const song = this.music * this.all * this.level * 1.23;
      let a = w * (jetL + wetL + streetL + f.left + h.left + p.left) + menuL + song * this.score.l;
      let b = w * (jetR + wetR + streetR + f.right + h.right + p.right) + menuR + song * this.score.r;
      // A linked, soft peak knee. Apply the same gain to each stem so
      // they reconstruct the film mix, even on an overloaded landing.
      const peak = Math.max(Math.abs(a), Math.abs(b));
      // Keep room for intersample peaks when glass, metal and the
      // exhaust all strike together. Below .54 the path is unchanged.
      const limit = peak > .54 ? (.54 + .16 * Math.tanh((peak - .54) / .16)) / peak : 1;
      const tracks = this.print;
      if (tracks) {
        const k = limit * (1 - this.resetGain);
        tracks.turbine[0][i] = w * jetL * k; tracks.turbine[1][i] = w * jetR * k;
        tracks.street[0][i] = w * streetL * k; tracks.street[1][i] = w * streetR * k;
        tracks.space[0][i] = w * wetL * k; tracks.space[1][i] = w * wetR * k;
        tracks.steps[0][i] = (w * f.left + menuL) * k; tracks.steps[1][i] = (w * f.right + menuR) * k;
        tracks.pickups[0][i] = w * p.left * k; tracks.pickups[1][i] = w * p.right * k;
        tracks.hazards[0][i] = w * h.left * k; tracks.hazards[1][i] = w * h.right * k;
        tracks.music[0][i] = song * this.score.l * k; tracks.music[1][i] = song * this.score.r * k;
      }
      switch (this.solo) {
        case 'turbine': a = w * jetL; b = w * jetR; break;
        case 'street': a = w * streetL; b = w * streetR; break;
        case 'space': a = w * wetL; b = w * wetR; break;
        case 'steps': a = w * f.left + menuL; b = w * f.right + menuR; break;
        case 'pickups': a = w * p.left; b = w * p.right; break;
        case 'hazards': a = w * h.left; b = w * h.right; break;
        case 'music': a = song * this.score.l; b = song * this.score.r; break;
      }
      l[i] = this.lastL = a * limit * (1 - this.resetGain) + this.fadeL * this.resetGain;
      r[i] = this.lastR = b * limit * (1 - this.resetGain) + this.fadeR * this.resetGain;
      this.resetGain = Math.max(0, this.resetGain - smooth);
    }
  }
}
