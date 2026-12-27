import { Band, Bank } from './bank.mjs';
import { hz } from './score.mjs';

const clamp = a => Math.max(0, Math.min(1, a));
const hand = .14; // O5 releases at 140 ms. Flight length comes from the event.
const hook = Math.PI / 8.4; // Half a swing, matching S2's lamp.

// One parcel in the hand, then in flight, then settling on a tray.
// Time follows the simulation even in Long Exposure. Every resonance
// and gust uses the audio clock, so the pitch stays true in slow motion.
class Parcel extends Bank {
  id = -1;
  wind = new Band();
  seam = new Band();
  open(id, time, side, seed) {
    this.reset(seed ^ (id * 2731 + 15));
    this.id = id;
    this.time = time;
    this.side = side;
    this.delivered = this.legacy = this.released = this.blind = this.hem = false;
    this.beat = this.volume = this.target = this.pan = this.bearing = 0;
    this.wind.reset(); this.seam.reset();
    this.wind.set(this.rate, 485, .87);
    this.seam.set(this.rate, 2620, 1.3);
  }
  take(d) {
    this.length = d.seconds;
    const pan = this.side * .13;
    // Palm, paper being gripped, then three tiny creases opening up.
    this.strike(338, 1.2, .046, pan, .004, .022);
    this.strike(1307, 1.6, .038, pan, .003, .029);
    this.strike(3150, .81, .028, pan, .013, .032);
    for (let i = 0; i < 4; i++) {
      const u = this.rng.next();
      this.strike(4210 + 922*u, 2.7, .028 + .01*u, pan, .0006, .0045, .011 + .027*i + .006*u);
    }
    this.strike(722, 0, .024, pan, .001, .019, .077, -740);
  }
  throw() {
    this.released = true;
    this.strike(411, 1.4, .036, this.side*.19, .014, .048);
    this.strike(1970, 2, .031, this.side*.21, .003, .014, .012);
    // The string slips off the finger and slaps against the parcel.
    this.strike(622, 0, .029, this.side*.19, .001, .018, 0, -1853);
    this.strike(3390, 3, .032, this.side*.22, .0014, .008, .025);
  }
  arrive(s, score) {
    if (this.delivered) return;
    this.delivered = true;
    this.target = 0;
    this.time = s.time;
    this.distance = s.distance;
    const u = 1 + .035 * this.rng.next(), pan = this.side * .61;
    // Two kilos deaden the board at once. Its iron support rings on.
    this.strike(98*u, 1.35, .114, pan, .0021, .037);
    this.strike(179*u, 0, .116, pan, .0014, .051, .001, -187);
    this.strike(351*u, 5.3, .056, pan, .001, .034);
    this.strike(727*u, 6, .042, pan, .0015, .016, .006);
    this.strike(2886/u, 1.48, .048, pan, .0012, .016);
    this.strike(889*u, 0, .032, pan, .0022, .098, .005);
    this.strike(1955*u, 0, .024, pan, .0018, .051, .008);
    this.strike(222*u, 2.1, .063, pan, .002, .027, .053);
    this.strike(1674*u, 1.2, .032, pan, .017, .027, .063);
    this.strike(631/u, 5.6, .028, pan, .004, .029, .095);
    score.arrive();
  }
  move(s, score) {
    const t = s.time - this.time;
    if (!this.delivered) {
      if (t >= hand && !this.released) this.throw();
      const q = clamp((t - hand) / Math.max(.05, this.length - hand));
      this.target = .039 * Math.sin(Math.PI * q) ** .75 * (1 - .65 * q);
      this.bearing = this.side * (.17 + .5 * q);
      if (this.legacy && t >= this.length) this.arrive(s, score);
      else if (t > this.length + 1) this.id = -1;
      return;
    }
    const z = 4.5 - (s.distance - this.distance);
    const pan = this.side * .81 / Math.sqrt(1 + (z/7.2)**2);
    const reach = 1 / Math.sqrt(1 + (z/12)**2);
    // A loaded lantern rubs the hook near reversal and ticks against
    // its wire guard. No repetitive bell, and no more travel after 2 s.
    if (t >= .054 + this.beat*hook && t < 2) {
      const i = this.beat++, a = (.35 + .65*clamp((2-t)/1.8)) * reach * (1-t/2);
      const f = 1 + .023*this.rng.next();
      this.strike(1774*f, 16, .026*a, pan, .018, .044);
      this.strike(2832*f, 0, .032*a, pan, .001, .053, .013);
      this.strike(3920/f, 0, .016*a, pan, .001, .041, .016);
      this.strike(611*f, 13, .029*a, pan, .003, .037, .028);
      if (!(i % 2)) this.strike(2167*f, 6.5, .021*a, pan, .002, .014, .052);
    }
    if (!this.blind && t >= 1.2) {
      this.blind = true;
      lampSwitch(this, pan, reach);
      this.strike(151, 1.4, .035*reach, pan, .034, .11, .013);
      this.strike(1250, .8, .023*reach, pan, .06, .097, .033);
      this.strike(3410, 1.9, .016*reach, pan, .071, .082, .058);
      for (let i = 0; i < 5; i++) {
        this.strike(610 + 141*this.rng.next(), 4, .024*reach, pan, .004, .017, .043 + i*.053);
      }
    }
    if (!this.hem && t >= 1.58) {
      this.hem = true;
      this.strike(320, 3, .044*reach, pan, .002, .033);
      this.strike(1790, 6, .032*reach, pan, .002, .015, .004);
    }
    if (t >= 2 && !this.live) this.id = -1;
  }
  sound() {
    this.sample();
    this.volume += (this.target - this.volume) * (140 / this.rate);
    this.pan += (this.bearing - this.pan) * (72 / this.rate);
    if (this.volume < .000001) return;
    const x = this.rng.next();
    const air = this.volume * (.94 * this.wind.tick(x) + .68 * this.seam.tick(x));
    this.left += air * (1 - this.pan);
    this.right += air * (1 + this.pan);
  }
}

function lampSwitch(bank, pan, gain) {
  bank.strike(2496, 2.5, .064*gain, pan, .0006, .0049);
  bank.strike(774, 4, .053*gain, pan, .001, .013, .003);
  bank.strike(3670, 2.7, .034*gain, pan, .0007, .004, .013);
  bank.strike(529, 0, .028*gain, pan, .0014, .017, .014);
}

// Things hanging on S2's webbing. A separate set of modes leaves room
// for a helper exchange even in a dense row of checks pulled by the coil.
class Gear extends Bank {
  reset(seed) {
    super.reset(seed);
    this.held = null;
    this.crack = -1;
  }
  change(kind, on, time) {
    this.held = on ? kind : null;
    const k = on ? 1 : .74, side = on ? -.15 : .23;
    const f = 1 + .025*this.rng.next();
    if (on) {
      this.strike(531*f, 1.2, .066, -.19, .0013, .021);
      this.strike(3230, 1.24, .037, -.07, .012, .026);
    }
    if (kind === 'longExposure') {
      // Opening and closing are the two halves of the same shutter.
      const p = on ? 1 : -1;
      this.strike(2910*f, 3.2, .061*k, -.23*p, .0007, .013);
      this.strike(850*f, 1.3, .063*k, -.17*p, .002, .019, .008);
      this.strike(1630/f, 5, .042*k, .14*p, .001, .018, .036);
      this.strike(486*f, 3.8, .051*k, .21*p, .001, .034, .044);
      this.strike(1940, 0, .022*k, .1*p, .001, .041, .049);
      // Air through the open curtain, easing into the longer picture.
      if (on) {
        this.strike(952, .8, .041, -.26, .11, .23, .01);
        this.strike(2270, 1.8, .027, .27, .17, .26, .076);
      }
    } else if (kind === 'secondSkin') {
      // The wet clear cape catches air. The wire hanger springs back,
      // the hood snaps open, then the last folds pull off the shoulders.
      const split = !on && time-this.crack < .05;
      if (on) {
        this.strike(1722*f, 0, .023, -.29, .001, .062, .011, -124);
        this.strike(2991/f, 0, .013, -.22, .002, .052, .019);
        this.strike(740, 5, .037, .18, .002, .024, .037);
      }
      this.strike(453*f, .97, .059*k, side, .003, .037);
      this.strike(2870/f, 1.56, .036*k, -side, .007, .043, .016);
      this.strike(702*f, 1.27, .063*k, .09, .017, .062, .059);
      this.strike(1620, .89, .032*k, -.19, .025, .055, .108);
      const count=split ? 14 : on ? 9 : 6;
      for (let i=0; i<count; i++) {
        const u=i/count, r=this.rng.next();
        const delay=split ? .035+.15*u : .021+.238*u*u;
        this.strike((split?4920:3190) + 970*r, 1.07+1.3*u,
          (split ? .062 : .04*k) * (1-.42*u), (on ? 1 : -1)*(.83*u-.42),
          .00065, .0038+.002*u, delay+.004*r);
      }
      if (split) {
        // After the protected hit, one seam opens from left to right.
        this.strike(1040*f, 1.3, .061, .27, .019, .067, .085);
        this.strike(2360, .75, .053, .4, .011, .046, .156);
        this.strike(614, 1.8, .064, .32, .001, .037, .203);
      }
    } else if (kind === 'coil') {
      // Each turn slipping against the previous grows more closely
      // spaced as the copper draws taut. It uncoils on release.
      for (let i=0; i<6; i++) {
        const u=(on ? i : 5-i)/5;
        this.strike((1420+755*u)*f, 6.4, (.057-.003*i)*k, .35*(2*u-1),
          .0008, .015, on ? .054*i-.0045*i*i : .013*i+.0045*i*i);
      }
      this.strike(382*f, 4.2, .056*k, .11, .002, .064);
      this.strike(442*f, 0, .035*k, -.04, .003, .062, .002, on ? 178 : -142);
      this.strike(1247*f, 0, .023*k, .12, .002, .076, .018, on ? 82 : -69);
      this.strike(2523/f, 3.6, .034*k, .22, .008, .041, .091);
      this.strike(681*f, 4.5, .042*k, .12, .001, .038, .161);
    }
  }
}

// F Dorian, lower than the score's tines. Cross the upper and lower
// plate modes as the row climbs. The first slap is dull at every pitch.
const steps = [0, 2, 3, 5, 7, 9, 10];
export class Dispatch extends Bank {
  constructor(sr, size) {
    super(sr, size);
    this.gear = new Gear(sr, 48);
    this.flights = Array.from({ length: 4 }, () => new Parcel(sr, 26));
  }
  reset(seed) {
    this.seed = seed;
    super.reset(seed ^ 0x543eed11);
    this.gear.reset(seed ^ 0x10abc);
    for (const v of this.flights) v.id = -1;
    this.last = -10;
    this.n = this.row = 0;
  }
  frame(s, score) {
    for (let i = 0; i < this.flights.length; i++) {
      const v = this.flights[i];
      if (v.id >= 0) v.move(s, score);
    }
  }
  sample() {
    super.sample();
    this.gear.sample();
    this.left += this.gear.left;
    this.right += this.gear.right;
    for (let i = 0; i < this.flights.length; i++) {
      const v = this.flights[i];
      if (v.id < 0) continue;
      v.sound();
      this.left += v.left;
      this.right += v.right;
    }
  }
  event(e, s, score) {
    const d = e.data;
    switch (e.type) {
      case 'parcelThrown': {
        const v = this.flights[this.n++ % this.flights.length];
        v.open(d.delivery, s.time, d.to.x < d.from.x ? -1 : 1, this.seed);
        v.take(d);
        break;
      }
      case 'delivered': {
        for (let i = 0; i < this.flights.length; i++) {
          const v = this.flights[i];
          if (v.id !== d.delivery) continue;
          // Old film logs announced success at dispatch. Only those
          // simultaneous events need a delayed impact.
          if (s.time - v.time < .025) v.legacy = true;
          else v.arrive(s, score);
          return;
        }
        const v = this.flights[this.n++ % this.flights.length];
        v.open(d.delivery, s.time, d.position.x < 0 ? -1 : 1, this.seed);
        v.arrive(s, score);
        break;
      }
      case 'deliveryMissed':
        lampSwitch(this, d.position.x < 0 ? -.65 : .65, .9);
        break;
      case 'tokenTaken': {
        if (s.time - this.last > .73 || d.streak === 1) this.row = 0;
        const n = this.row++, i = n % steps.length;
        const k = (.68 + .34*clamp((s.time-this.last)*3.8)) / (1 + .026*Math.min(n, 18));
        this.last = s.time;
        const speed = clamp((s.speed - 7) / 11);
        const f = hz(53 + steps[i]) * (1 + .0011 * this.rng.next());
        const pan = (n % 2 ? .14 : -.14) + .09 * this.rng.next();
        const colour = .97 + .043*this.rng.next(), rise = i / steps.length;
        if (this.gear.held === 'coil') {
          this.gear.strike(1530*colour, 9, .02*k, -pan, .002, .029);
          this.gear.strike(691*colour, 0, .02*k, pan, .004, .032, .004, -730);
        }
        this.strike(212 + 63*speed, 1.04, .043*k, pan, .0013, .016);
        this.strike(1440*colour, 1.7, (.016 + .014*speed)*k, pan, .0011, .008);
        this.strike(f, 0, .053*k, pan, .0034, .074, .003, -9);
        this.strike(f*.5, 0, .052*k*rise, pan, .0032, .049, .004);
        this.strike(f*2, 0, .041*k*(1-rise), pan, .0028, .053, .004);
        this.strike(f*2.376, 0, .026*k, pan, .0022, .047, .004);
        // A stiff rim and the two thin corners either side of the slot.
        this.strike(f*3.294, 0, .022*k, pan, .004, .051, .004);
        this.strike(1712*colour, 0, .018*k, -pan*.4, .003, .059, .005);
        this.strike(2411*colour, 0, .015*k, pan, .0018, .047, .005);
        this.strike(f*4.18, 0, .016*k, -pan*.5, .0015, .026, .005);
        this.strike(f*6.73, 0, .008*k*(.67+speed), pan, .0012, .019, .007);
        this.strike(1698*colour, 0, .012*k, pan, .002, .053, .0056);
        this.strike(3820*colour, 0, .008*k, pan, .0012, .031, .006);
        break;
      }
      case 'helperTaken':
      case 'helperEnded':
        this.gear.change(d.helper, e.type === 'helperTaken', s.time);
        break;
      case 'hit':
        if (d.forgiven) this.gear.crack = s.time;
        break;
      case 'jobDone':
        this.strike(1590, 2.5, .037, 0, .001, .013);
        this.strike(353, 1.5, .043, 0, .003, .021, .034);
        this.strike(hz(score.chord[3]), 0, .026, 0, .003, .12, .046);
        break;
    }
  }
}
