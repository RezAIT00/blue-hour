import { Band, Bank, Noise } from './bank.mjs';

const unit = x => Math.max(0, Math.min(1, x));

// The sheet is torn from the ground at the two sides of the wall jet.
// Launch positions stay in metres of the run even after a world shift.
// Each detached drop lands on its own simulation tick, even in slow motion.
export class Sheet extends Bank {
  drops = Array.from({ length: 64 }, () => ({ due: -1, x: 0, at: 0, wet: false, strength: 0 }));
  pressure = new Band();
  lipL = new Band();
  lipR = new Band();
  frothL = new Band();
  frothR = new Band();
  air = new Noise();
  atom = new Noise();
  constructor(sr) {
    super(sr, 40);
    this.pressure.set(sr, 413, 1.15);
    this.lipL.set(sr, 1510, 1.9);
    this.lipR.set(sr, 1890, 1.8);
    this.frothL.set(sr, 4710, .73);
    this.frothR.set(sr, 5310, .83);
    this.low = 1 - Math.exp(-2*Math.PI*720/sr);
  }
  reset(seed) {
    super.reset(seed ^ 0x3ca72e03);
    this.air.state = (seed ^ 0x16642c8b) || 51;
    this.atom.state = (seed ^ 0x51c75af2) || 27;
    this.pending = this.cursorDrop = 0;
    this.when = this.last = -5;
    this.tall = 0;
    this.aim = this.close = this.jetL = this.jetR = this.bodyL = this.bodyR = 0;
    this.bias = this.pan = this.vel = this.ripL = this.ripR = this.dive = 0;
    this.focus = this.aimFocus = this.spread = this.aimSpread = 0;
    this.reach = this.aimReach = 1;
    this.pressure.reset();
    this.lipL.reset(); this.lipR.reset();
    this.frothL.reset(); this.frothR.reset();
    for (const drop of this.drops) drop.due = -1;
  }
  launch(s, t, u) {
    if (this.pending === this.drops.length) return;
    const r = this.atom;
    while (this.drops[this.cursorDrop].due >= 0) this.cursorDrop = (this.cursorDrop+1)%this.drops.length;
    const drop = this.drops[this.cursorDrop];
    this.cursorDrop = (this.cursorDrop+1)%this.drops.length;
    this.pending++;
    const side = (r.next() + (s.waterPan ?? 0) * .68) > 0 ? 1 : -1;
    const spread = .68 + .57*r.next();
    const edge = side < 0 ? s.waterLeft : s.waterRight;
    // Close drops fall back on the footprint. Those beyond the sampled
    // outer ring scatter over stone or the adjacent wheel track.
    const pool = spread < .45 ? s.water : spread > 1.08 ? 0 : edge ?? s.water;
    drop.wet = pool > .26;
    drop.x = side * spread;
    drop.at = s.distance + (.36 + .33*r.next()) * t * s.speed;
    drop.due = s.time + t;
    drop.strength = (.74 + .29*r.next()) * u;
  }
  land(v, d) {
    const gain = v.strength / Math.sqrt(1 + (d*.14)**2);
    const pan = v.x * .67 / Math.sqrt(1 + (d*.071)**2);
    const f = 1 + .243*this.rng.next();
    if (v.wet) {
      // An entrained bubble closes over after the short initial tick.
      this.strike(2130*f, 2.1, .035*gain, pan, .0008, .0068);
      this.strike(1220*f, 0, .031*gain, pan, .0007, .0076, .0021, 29400*f);
      this.strike(758*f, 3.1, .025*gain, pan, .002, .013, .001);
      this.strike(3340*f, 4.6, .021*gain, pan, .0022, .007, .011);
    } else {
      this.strike(5230*f, 1.2, .041*gain, pan, .0005, .0037);
      this.strike(2610*f, 2.7, .042*gain, pan, .0008, .007);
      this.strike(916*f, 3, .021*gain, pan, .0012, .0086, .003);
      this.strike(3480/f, 1.3, .017*gain, pan, .0011, .0051, .017);
    }
    this.pending--;
    v.due = -1;
  }
  frame(s) {
    const water = s.water ?? 0;
    const focus = this.aimFocus = s.curbMic ?? 0, behind = s.micBehind ?? 0;
    this.aimSpread = .38 * focus * (s.micPan ?? 0);
    this.aimReach = 1 - focus * (1 - 1/Math.sqrt(1 + .073*Math.max(0,behind-1)**2));
    const low = unit((1.25-s.altitude)/.88);
    const power = low * unit(s.wash*1.35) * water * unit(s.speed/7);
    this.aim = power;
    this.bias = s.waterPan ?? 0;
    if (power > .08) {
      if (s.time-this.last > .16) {
        this.when = s.time;
        this.launch(s,.047,power);
        this.launch(s,.095,power);
        this.launch(s,.152,power);
        this.launch(s,1.18+.1*this.atom.next(),power);
      }
      if (s.time >= this.when) {
        // The first torn edge carries a denser spray. Tall drops fall
        // much later, by which time their contact point is behind her.
        const u = this.atom.next()*.5+.5;
        this.launch(s, .071 + .73*u*u, power);
        if (this.atom.next() > .41) this.launch(s, .94 + .4*this.atom.next(), power);
        this.when += (.028 + .019*this.atom.next()) / (.58 + power);
      }
      this.tall = Math.max(this.tall, power);
      this.last = s.time;
    } else if (this.tall > 0 && s.time - this.last > .036) {
      // The highest part of the departing crown lands last.
      this.launch(s, 1.39 + .051*this.atom.next(), this.tall);
      this.tall = 0;
    }
    if (!this.pending) return;
    for (let i = 0; i < this.drops.length; i++) {
      const v = this.drops[i];
      if (v.due >= 0 && v.due <= s.time) this.land(v, s.distance-v.at-focus*behind);
    }
  }
  sample(a, b) {
    const sr = this.rate;
    super.sample();
    this.close += (this.aim - this.close) * ((this.aim > this.close ? 67 : 20)/sr);
    this.bodyL += this.low * (a - this.bodyL);
    this.bodyR += this.low * (b - this.bodyR);
    if (this.aimFocus || this.focus > .00001) {
      // Smooth the edit over several quanta. This is independent of the
      // motion of the sheet, which may already have collapsed.
      this.focus += (this.aimFocus-this.focus) * (36/sr);
      this.spread += (this.aimSpread-this.spread) * (33/sr);
      this.reach += (this.aimReach-this.reach) * (24/sr);
      this.left *= 1 + 1.15*this.focus;
      this.right *= 1 + 1.15*this.focus;
      a *= this.reach * (1 - this.spread);
      b *= this.reach * (1 + this.spread);
    }
    if (this.close < .00005) {
      this.jetL = a; this.jetR = b;
      return;
    }
    const z = this.close, x = this.air.next(), y = this.air.next(), w = this.air.next();
    this.pan += (this.bias - this.pan) * (50/sr);
    this.vel += (w - this.vel) * (274/sr);
    this.ripL += (x - this.ripL) * (668/sr);
    this.ripR += (y - this.ripR) * (671/sr);
    this.dive += (z - this.dive) * (10/sr);
    const burst = Math.max(0, z - this.dive);
    const edge = (z * .035 + .027*burst) * (.97 + 4.3*this.vel);
    const sheets = this.pressure.tick(w) * .023 * z;
    const l = (this.lipL.tick(x)*.61 + this.frothL.tick(x)*.82) * (1 + 5.2*this.ripL);
    const r = (this.lipR.tick(y)*.66 + this.frothR.tick(y)*.85) * (1 + 5.3*this.ripR);
    this.left += (sheets + edge*l) * (1 - .74*this.pan);
    this.right += (sheets + edge*r) * (1 + .74*this.pan);
    // Intake and blade detail disappear behind spray. Keep the close
    // combustion pressure. Damping the facade return draws it nearer.
    this.jetL = a + z*(.98*this.bodyL - .74*a);
    this.jetR = b + z*(.98*this.bodyR - .74*b);
  }
}
