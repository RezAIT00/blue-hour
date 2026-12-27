import { Band, Bank } from './bank.mjs';

const rad = 2 * Math.PI;
const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));

// Each source gets its own resonators, pitch history and random stream.
// The initial sound carries at street distance. After that, repeat only
// the smaller mechanical actions, leaving room for a second warning.
class Machine extends Bank {
  body = new Band();
  air = new Band();
  id = -1;
  start(seed, id, kind) {
    this.reset(seed ^ (id * 78157 + 1907));
    this.id = id;
    this.kind = kind;
    this.body.reset(); this.air.reset();
    this.bearing = this.pan = this.gain = this.range = this.lane = this.rotor = 0;
    this.spin = this.step = this.pitch = this.osc = this.osc2 = this.rush = 0;
    this.next = this.turn = this.load = this.approach = this.attack = 0;
    this.last = -1;
    this.level = this.tone = this.hiss = 0;
    this.tint = 1 + this.rng.next() * .042;
    this.broken = false;
    this.runout = this.coast = this.pressure = 0;
  }
  breakApart() {
    if (this.broken) return;
    this.broken = true;
    if (this.kind === 'drone') {
      this.runout = Math.round(.14 * this.rate);
      this.coast = this.step;
      this.pressure = this.gain;
    }
  }
  track(x, y, ahead, height, size, s) {
    const range = Math.sqrt(x*x + y*y + ahead*ahead + .98);
    const dt = s.time - this.last;
    this.at = s.distance + ahead;
    this.ahead = ahead;
    const centre = clamp(1.48 * x / range, -.86, .86);
    // For a vertical pair carry the nearer rotor of the lower machine
    // left and the upper one right. Keep the moving centre line intact
    // when they separate across the street.
    this.bearing = centre + this.lane * .32 * (1 - Math.abs(centre));
    this.load = this.last < 0 || dt <= 0 ? 0 :
      this.load + (clamp((height - this.height) / dt, -4, 4) - this.load) * (1 - Math.exp(-dt * 15));
    if (this.last < 0 || dt > .25) {
      // The two freight drones can be one above the other on the
      // centre line. Different blade registers survive a mono fold.
      if (this.last < 0 && this.kind === 'drone') {
        this.tint *= 1 + clamp((height - 5) * .046 + this.lane * .089, -.239, .245);
      }
      this.approach = s.speed * ahead / range;
      this.pan = this.bearing;
    } else if (dt > 0) {
      const closing = clamp((this.range - range) / dt, -30, 30);
      this.approach += (closing - this.approach) * (1 - Math.exp(-dt * 28));
    }
    this.last = s.time;
    this.height = height;
    this.range = range;
    this.size = size;
  }
  pattern(thrust) {
    const i = this.turn++, f = this.pitch * (1 + this.rng.next() * .023);
    // Compensate for masked attacks only on admission, never as a
    // machine passes the camera. Leave steam and the solenoid alone.
    let k = i ? .71 + .15 * this.rng.next() : 1.3;
    if (!i && thrust > .38) {
      const gap = this.kind === 'hangingSign' ? .55 :
        this.kind === 'gondola' || this.kind === 'awning' || this.kind === 'drone' || this.kind === 'pigeons' ? .29 : 0;
      k *= 1 + gap * clamp((thrust - .38) / .60);
    }
    switch (this.kind) {
      case 'hoist': {
        // Links seat in pairs. Friction on the rope rises, then a plank gives.
        if (i && i % 3 === 1) {
          this.strike(1040*f, 8, .031, 0, .024, .08);
          this.strike(216*f, 2, .046, 0, .008, .031, .041);
          this.strike(1650*f, 6, .024, 0, .005, .023, .109);
          return .236 + this.rng.next() * .073;
        }
        this.strike(2340*f, 0, .043*k, 0, .0013, .041, 0, -136);
        this.strike(3942*f, 0, .036*k, 0, .001, .025, .008);
        this.strike(1914*f, 7, .039*k, 0, .0015, .018, .016);
        this.strike(3720*f, 0, .028*k, 0, .0012, .024, .07 + .012*this.rng.next());
        this.strike(5140*f, 4, .038*k, 0, .001, .012, .038);
        this.strike(768*f, 15, .048*k, 0, .023, .083, .033);
        this.strike(348/f, 7, .041*k, 0, .024, .064, .088);
        this.strike(334*f, 3.6, .06*k, 0, .004, .039, .178);
        this.strike(1116*f, 6.4, .044*k, 0, .004, .022, .188);
        return .39 + .11 * this.rng.next();
      }
      case 'gondola': {
        // Strand tension changes the rate of short catches at the drum.
        // A loose return line may skip a tooth, or two slips may follow
        // one another before the sheave settles into its longer squeal.
        const snag = this.rng.next(), lift = clamp(Math.abs(this.load)/2);
        const angle = .94 + .086*this.rng.next() + .074*lift;
        const partial = 1553 * f * angle;
        this.strike(731*f, 7.1, .032*k, 0, .007, .024+.023*lift);
        if (!i || snag > -.43) {
          this.strike(partial, 0, .024*k, 0, .003, .062+.017*snag, .008, -147 + 126*lift);
          this.strike(2450*f/angle, 11, .038*k, 0, .013, .027, .026+.012*snag);
        }
        if (snag < -.1) {
          const d = .072 + .03*this.rng.next();
          this.strike(3817*f, 18, .023*k, 0, .003, .021, d);
          this.strike(549*f, 8, .033*k, 0, .002, .032, d+.007);
        }
        if (snag > .54) this.strike(912*f, 11, .024*k, 0, .044, .084, .028);
        return (.251 + .077*this.rng.next() - .062*lift) * (snag > .6 ? 1.44 : snag < -.7 ? .65 : 1);
      }
      case 'scaffoldPole':
        this.strike(943*f, 0, .041*k, 0, .001, .088);
        this.strike(3186*f, 0, .029*k, 0, .001, .192);
        this.strike(1833*f, 7, .048*k, 0, .0015, .017);
        this.strike(4891*f, 8, .028*k, 0, .002, .018, .041);
        return .59 + .19 * this.rng.next();
      case 'tailLift':
        // Pressure relief followed by a short, slightly sagging reverse call.
        this.strike(182*f, 1.9, .042*k, 0, .01, .065);
        this.strike(2450*f, 2.7, .034*k, 0, .031, .083);
        this.strike(1195*this.pitch, 0, .068*k, 0, .015, .124, .035, -64);
        this.strike(2382*this.pitch, 0, .025*k, 0, .007, .066, .036, -197);
        this.strike(553*f, 5, .02*k, 0, .009, .043, .18);
        return .61;
      case 'drone':
        this.strike(3730*f, 4, .026*k, 0, .012, .055);
        this.strike(901*f, 0, .025*k, 0, .009, .056, 0, 881);
        return .41 + .07 * this.rng.next();
      case 'trafficLight':
        // Solenoid, return spring and the much lower cast case.
        this.strike(780*f, 2, .114*k, 0, .0007, .012);
        this.strike(2772*f, 3, .105*k, 0, .00055, .008);
        this.strike(1333*f, 0, .064*k, 0, .001, .026);
        this.strike(382*f, 2, .058*k, 0, .0007, .034, .013);
        this.strike(3010*f, 3, .081*k, 0, .0008, .011, .077);
        this.strike(1671*f, 0, .037*k, 0, .001, .023, .078);
        return .73;
      case 'hangingSign':
        this.strike(430*f, 0, .056*k, 0, .003, .139);
        this.strike(1667*f, 0, .033*k, 0, .002, .116);
        this.strike(2880*f, 3, .037*k, 0, .002, .021);
        this.strike(1862*f, 16, .029*k, 0, .043, .073, .02);
        this.strike(1131*f, 0, .019*k, 0, .014, .082, .101, -117);
        this.strike(653*f, 0, .031*k, 0, .005, .166, .018);
        this.strike(232*f, 3.7, .047*k, 0, .0016, .061, .008);
        if (i % 2) this.strike(2416*f, 8, .027, 0, .004, .05, .132);
        return .51 + .09 * this.rng.next();
      case 'awning':
        this.strike(249*f, 1.1, .076*k, 0, .013, .066);
        this.strike(1370*f, 1.8, .052*k, 0, .003, .027, .015);
        this.strike(3530*f, 1.4, .048*k, 0, .002, .017, .018);
        this.strike(618/f, 1.7, .038*k, 0, .016, .053, .056);
        this.strike(2751*f, 0, .027*k, 0, .003, .021, .112);
        return .296 + .109 * this.rng.next();
      case 'steam':
        this.strike(3100*f, 1.1, .034*k, 0, .033, .081);
        this.strike(530*f, 2.6, .033*k, 0, .043, .097, .021);
        this.strike(6017*f, 3, .024*k, 0, .064, .098, .066);
        return .57 + .11 * this.rng.next();
      case 'pigeons': {
        // Two strokes; the upstroke stays lighter. Shorter intervals and
        // a different wing join the flock as its shared pose rises.
        const rise = clamp(this.load * .54 + .5);
        this.strike(307*f, 1.5, .048*k, 0, .012, .021);
        this.strike(1640*f, 2.1, .062*k, 0, .007, .018);
        this.strike(4110*f, 1.8, .044*k, 0, .006, .021, .012);
        this.strike(2070*f, 2, .044*k, 0, .013, .019, .048);
        this.strike(3620*f, 2, .03*k*rise, 0, .011, .029, .063);
        if (!(i % 5)) this.strike(623*f, 0, .027*k, 0, .017, .043, .022, -1193);
        return .169 - .058 * rise + .021 * this.rng.next();
      }
    }
  }
  tune(dt, s) {
    if (this.broken && this.kind === 'drone') {
      if (!this.runout) this.id = -1;
      return;
    }
    const sr = this.rate, z = this.at - s.distance;
    const behind = clamp(1 + Math.min(z, 0) / 10);
    const fall = this.broken || !s.flying || (s.sources && s.time - this.last > .16) || !behind;
    if (fall && this.gain < .0001) { this.id = -1; return; }
    const distance = s.sources ? this.range : Math.max(1, Math.abs(z));
    this.level = fall ? 0 : behind * (1.12 / (1 + .088 * distance) + .066);
    const initial = !this.turn;
    if (initial) this.gain = this.level;
    const doppler = 343 / (343 - this.approach);
    this.pitch = this.tint * doppler / Math.sqrt(this.size);
    if (!fall && (this.next -= dt) <= 0) this.next += this.pattern(s.thrust);
    const f = this.pitch, strain = clamp(Math.abs(this.load) * .48);
    let body = 410, air = 3620, q = 1, h = 1.4, tone = 0, hiss = 0, shaft = 0;
    switch (this.kind) {
      case 'drone':
        shaft = (277 + 24 * strain + 6 * Math.sin(9*s.time)) * f;
        body = shaft * 3; q = 6; air = shaft * 7.3; h = 2;
        tone = .026; hiss = .017;
        break;
      case 'gondola':
        shaft = (149 + 39 * strain) * f;
        body = shaft * 3; q = 3; air = 1950*f; h = 12;
        tone = .023; hiss = .011 + .006 * strain;
        break;
      case 'tailLift':
        shaft = (346 + 18 * Math.sin(s.time * 7.3)) * f;
        body = shaft; q = 6; air = shaft * 3.63; h = 7;
        tone = .019; hiss = .014;
        break;
      case 'scaffoldPole':
        body = 618*f; q = 8; air = 2230*f; h = 18;
        tone = .014; hiss = .017 * (1 + .24 * Math.sin(s.time * 13));
        break;
      case 'steam':
        body = 746*f; q = .9; air = 4500*f; h = .78;
        tone = .018; hiss = .028 * (.63 + .52 * clamp(this.height / 2));
        break;
      case 'trafficLight':
        body = 120*f; q = 10; air = 1610*f; h = 8; tone = .011; hiss = .005;
        break;
      default:
        body = this.kind === 'awning' ? 319*f : 910*f;
        tone = .011; hiss = .007;
    }
    this.body.set(sr, body, q);
    this.air.set(sr, air, h);
    this.tone = tone; this.hiss = hiss;
    this.spin = rad * shaft / sr;
    if (initial) this.step = this.spin;
  }
  sound() {
    this.sample();
    const n = this.rng.next(), sr = this.rate;
    this.pan += (this.bearing - this.pan) * (119 / sr);
    // S3's rotorPhase integrates (1 - t/.14)^2. Preserve the last
    // angular speed at contact, including each aircraft's Doppler shift.
    const brake = this.broken && this.kind === 'drone';
    if (brake) {
      const u = this.runout / Math.round(.14 * sr);
      this.step = this.coast * u * u;
      this.gain = this.pressure * u * u;
      if (this.runout) this.runout--;
    } else this.gain += (this.level - this.gain) * (52 / sr);
    this.rush += (n - this.rush) * (154 / sr);
    let x = this.body.tick(n) * this.tone + this.air.tick(n) * this.hiss;
    if (this.spin) {
      // Blade beat is a little rougher on the second pair of motors.
      if (!brake) this.step += (this.spin - this.step) * (42 / sr);
      const a = this.osc, b = this.osc2;
      this.osc = (a + this.step * (1 + .036 * this.rush)) % rad;
      this.osc2 = (b + this.step * (1.033 + .06 * this.rush)) % rad;
      if (this.kind === 'drone') {
        // A little of the outboard rotor reaches the opposite side
        // in antiphase. It cancels exactly on a mono fold.
        this.rotor = .0095 * (Math.sin(3*a) - Math.sin(3*b) + .52*Math.sin(6*b));
        x *= .74 + .29 * Math.sin(a) + .27 * Math.sin(b);
        x += .024 * Math.sin(a) + .019 * Math.sin(b) + .018 * Math.sin(4*a)
          + .016 * Math.sin(3*b) + .013 * Math.sin(7*a + .6*Math.sin(b));
      } else x += .018 * Math.sin(a) + .014 * Math.sin(3*a) + .012 * Math.sin(2*b);
    }
    this.attack = Math.min(1, this.attack + 560/sr);
    return this.attack * this.gain * (this.left + x * (1 + 3 * this.rush));
  }
}

export class Hazards {
  left = 0; right = 0;
  constructor(sr) {
    this.pool = Array.from({ length: 8 }, () => new Machine(sr, 24));
    this.bursts = new Bank(sr, 32);
  }
  reset(seed) {
    this.seed = seed;
    this.bursts.reset(seed ^ 0x144572);
    this.warned = 0;
    this.count = 0;
    for (const v of this.pool) v.id = -1;
  }
  voice(id, kind, start) {
    let free = null;
    for (let i = 0; i < this.pool.length; i++) {
      const v = this.pool[i];
      if (v.id === id) return v;
      if (v.id < 0 && !free) free = v;
    }
    if (!start || !free) return null;
    free.start(this.seed, id, kind);
    this.warned++;
    this.count++;
    return free;
  }
  frame(s) {
    if (!s.sources || !s.flying) return;
    for (let i = 0; i < s.sources.length; i++) {
      const p = s.sources[i];
      // Let the low object's attack arrive first. Preserve both lateral
      // positions when a gate stacks two machines directly over the road.
      let lead = 1.69, lane = 0;
      for (let j = 0; j < s.sources.length; j++) {
        const other = s.sources[j];
        if (j === i || Math.abs(other.ahead - p.ahead) > .68 || Math.abs(p.x - other.x) > .85) continue;
        if (Math.abs(other.height - p.height) > 1) {
          lead = p.height < other.height ? 1.78 : 1.54;
          if (p.kind === 'drone' && other.kind === p.kind) lane = p.height < other.height ? -1 : 1;
        }
      }
      const start = p.ahead > 0 && p.ahead < s.speed * lead;
      const v = this.voice(p.id, p.kind, start);
      if (v) {
        if (lane && !v.lane) v.lane = lane;
        v.track(p.x, p.y, p.ahead, p.height, p.size, s);
      }
    }
  }
  event(e, s) {
    const d = e.data, f = this.bursts;
    if (e.type === 'hazardAhead') {
      const v = this.voice(d.hazard, d.kind, true);
      // Older take logs carried only the warning. Use its centre until
      // the first picture of the shared hazard model reaches this port.
      if (v && v.last < 0) v.track(d.position.x, d.position.y - s.altitude - 1.5,
        d.inSeconds * s.speed, d.position.y, 1, s);
      return;
    }
    if (e.type === 'nearMiss' || e.type === 'broke' || e.type === 'lifted') {
      const v = this.voice(d.hazard, d.kind, false);
      const pan = v ? v.pan : clamp(d.position.x / 3, -.8, .8);
      if (e.type === 'nearMiss') {
        const k = .6 + .4 * clamp(1 - d.missedBy * 1.7);
        f.strike(215, 1.3, .066*k, pan, .027, .055);
        f.strike(1410, 1.2, .043*k, pan, .012, .039);
        f.strike(4520, .81, .018*k, pan, .028, .051, .007);
      } else if (e.type === 'lifted') {
        f.strike(289, .84, .062, pan, .039, .12);
        f.strike(3720, .94, .051, pan, .028, .16);
      } else {
        if (v) v.breakApart();
        const metal = d.what === 'drone' || d.what === 'sign';
        const h = d.what === 'glass' ? 4190 : metal ? 1540 : d.what === 'crate' ? 604 : 367;
        f.strike(h, 1.3, .105, pan, .001, .024);
        for (let i = 0; i < 12; i++) {
          const t = i / 12;
          f.strike(h * (1.43 + .61 * f.rng.next()), h > 1000 ? 0 : 4,
            .038 - t * .029, pan * .52 + .41*f.rng.next(), .0018, .018 + t * .055, t*t*.31);
        }
      }
    }
  }
  tune(dt, s) {
    if (!this.count) return;
    for (let i = 0; i < this.pool.length; i++) {
      const v = this.pool[i];
      if (v.id < 0) continue;
      v.tune(dt, s);
      if (v.id < 0) this.count--;
    }
  }
  sample() {
    this.bursts.sample();
    let l = this.bursts.left, r = this.bursts.right;
    for (let i = 0, n = this.count; n && i < this.pool.length; i++) {
      const v = this.pool[i];
      if (v.id < 0) continue;
      const x = v.sound();
      const rotors = v.rotor * v.attack * v.gain;
      l += x * (1 - v.pan) + rotors;
      r += x * (1 + v.pan) - rotors;
      n--;
    }
    this.left = l; this.right = r;
  }
}
