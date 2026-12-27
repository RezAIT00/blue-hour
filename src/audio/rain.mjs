// Drops above, at ear height and below the courier. Separate clocks keep
// the impacts irregular when the shower rises, or she passes another car.
import { Bank, Band } from './bank.mjs';
import { roofs } from './sites.mjs';

const clamp = v => Math.max(0, Math.min(1, v));
const tau = 2*Math.PI;

class Patch {
  level = 0;
  pan = 0;
  hear(value, width) {
    this.pan = Math.sign(value)*width;
    this.level = Math.abs(value);
  }
  locate(items, s, spread, width) {
    this.level = this.pan = 0;
    this.covered = false;
    if (!items) return;
    for (let i=0; i<items.length; i++) {
      const x = items[i], z = x[0] - s.at;
      if (z > spread + 8) break;
      const edge = Math.max(0, Math.abs(z)-x[3]);
      if (edge >= spread) continue;
      const y = x[2] - s.altitude - 1.25;
      const level = (1 - (edge/spread)**2)**2 / (1 + .073*y*y);
      if (level > this.level) {
        this.level = level;
        this.pan = width*x[1];
        this.covered = !!x[4];
      }
    }
  }
}

export class Rain extends Bank {
  roof = new Patch();
  cloth = new Patch();
  iron = new Patch();
  pavementL = new Band();
  pavementR = new Band();
  transformer = new Band();

  constructor(rate) {
    super(rate,40);
    this.pavementL.set(rate,3610,.86);
    this.pavementR.set(rate,3950,.91);
    this.transformer.set(rate,247,5.1);
    this.reset(1);
  }
  reset(seed) {
    super.reset(seed ^ 0x58321);
    this.helmetAt = .08;
    this.roofAt = .27;
    this.stoneAt = .11;
    this.clothAt = .31;
    this.leakAt = .44;
    this.runoffAt = .14;
    this.stone = this.busL = this.busR = this.angle = this.gutter = 0;
    this.peak = this.since = this.last = 0;
    this.gust = this.wash = 0;
    this.pavementL.reset();
    this.pavementR.reset();
    this.transformer.reset();
    this.iron.level = this.roof.level = this.cloth.level = 0;
  }
  frame(s) {
    this.roof.locate(roofs[s.block], s, 4.5, .54);
    this.cloth.hear(s.awning || 0, .76);
    this.iron.hear(s.landing || 0, .78);
    if (s.drainPeak >= 0) {
      this.peak = s.drainPeak;
      this.since = s.drainSince;
      return;
    }
    // Even when a processor stalls, drainage follows the simulation clock.
    const amount = clamp(s.rain || 0);
    this.since += Math.max(0, s.time-this.last);
    this.last = s.time;
    if (amount >= this.peak || this.since >= 60) {
      this.peak = amount;
      this.since = 0;
    }
  }
  interval() { return .067 - Math.log(Math.max(.00001,.5+.5*this.rng.next())); }
  tune(s,dt) {
    const wet = clamp(s.rain || 0), speed = clamp(s.speed/18), close = 1/(1+.27*s.altitude);
    // Iron empties first. The awning sags, then its low edge gives a
    // second string of drops. The remaining trickle collects at the kerb.
    const direct = s.drainPeak >= 0 ? s.drainRain : wet;
    const iron = Math.max(direct,this.peak * clamp(1-this.since/21));
    const cloth = Math.max(direct,this.peak * clamp(1-this.since/29));
    const ledge = s.drainPeak >= 0 ? s.drainLeft : Math.max(wet,this.peak*clamp(1-this.since/39));
    const drain = Math.max(wet,this.peak * clamp(1-this.since/60));
    const k = 1-Math.exp(-dt*24), shade = 1-.69*wet;
    this.stone += k*(close*(.0177*wet + .002*drain + .0014*ledge)-this.stone);
    this.gutter += k*(.0027*close*drain - this.gutter);
    // The mains buzz sits inside the grille. Hold direction while the
    // little resonant hum dies, even if the next landing is opposite.
    const vent = .0065*this.iron.level*shade;
    this.busL += k*(vent*(1-this.iron.pan)-this.busL);
    this.busR += k*(vent*(1+this.iron.pan)-this.busR);
    this.helmetAt -= dt*wet*(3+15*speed);
    if (this.helmetAt <= 0) {
      const x = this.rng.next(), p = .42*x, a = .73+.36*this.rng.next();
      this.strike(3260+x*770,2.6,.026*a,p,.00052,.0035);
      this.strike(770-x*212,2,.014*a,p,.0007,.0071);
      this.strike(1420+182*x,0,.006*a,p,.001,.003,.0022,46500);
      this.helmetAt += this.interval();
    }
    this.roofAt -= dt*wet*12*this.roof.level;
    if (this.roofAt <= 0) {
      const x=this.rng.next(), p=this.roof.pan+.08*x, a=this.roof.level*(.86+.49*this.rng.next());
      if (this.roof.covered) {
        this.strike(760+145*x,2.2,.014*a,p,.0013,.008);
      } else {
        this.strike(4760+1270*x,2,.021*a,p,.00052,.0024);
        this.strike(564+79*x,0,.015*a,p,.0006,.014);
        this.strike(1240-133*x,0,.009*a,p,.0016,.023,.001);
      }
      this.roofAt += this.interval();
    }
    this.stoneAt -= dt*wet*(12+17*close);
    if (this.stoneAt <= 0) {
      const x=this.rng.next(), p=.73*x, a=close*(.83+.36*this.rng.next());
      this.strike(4500+1800*x,1.43,.028*a,p,.00058,.0029);
      this.strike(1490+633*x,1.6,.012*a,p,.0009,.004,.0016);
      this.stoneAt += this.interval();
    }
    this.clothAt -= dt*(14*wet+1.7*cloth)*this.cloth.level;
    if (this.clothAt <= 0) {
      const x=this.rng.next(), p=this.cloth.pan+.11*x, a=this.cloth.level*(.9+.44*this.rng.next());
      this.strike(385+94*x,3.6,.021*a,p,.00088,.012);
      this.strike(1710+353*x,1,.013*a,p,.0007,.006);
      this.clothAt += this.interval();
    }
    this.leakAt -= dt*(2.1*iron+.39)*this.iron.level;
    if (this.leakAt <= 0) {
      const x=this.rng.next(), p=this.iron.pan, a=this.iron.level*(.76+.26*x);
      this.strike(2450+600*x,1.9,.018*a,p,.0006,.003);
      this.strike(1160+267*x,17,.011*a,p,.0008,.014,.0008);
      this.strike(2381+515*x,0,.005*a,p,.00059,.009,0,3200);
      this.leakAt += this.interval();
    }
    this.runoffAt -= dt*(ledge*Math.abs(s.cornice || 0)+cloth*this.cloth.level)*2.6;
    if (this.runoffAt <= 0) {
      const x=this.rng.next(), p=this.cloth.level>.35 ? this.cloth.pan : Math.sign(s.cornice || 0)*.77;
      this.strike(1170+390*x,0,.011*close,p,.0009,.006,0,27000);
      this.strike(3760+980*x,2.2,.013*close,p,.0013,.011,.003);
      this.runoffAt += this.interval();
    }
  }
  sample() {
    super.sample();
    if (this.stone>.000001) {
      const x=this.rng.next(), y=this.rng.next();
      this.gust += .00083 * (x + y - this.gust);
      this.wash += .00177 * (this.gust - this.wash);
      const hiss = this.stone * (1 + 8*this.wash);
      this.left += this.pavementL.tick(x)*hiss+this.gutter*x;
      this.right += this.pavementR.tick(y)*hiss+this.gutter*y;
    }
    this.angle += tau*119.92/this.rate;
    if (this.angle>=tau) this.angle-=tau;
    if (this.busL+this.busR>.000001) {
      const buzz=.83*Math.sin(this.angle)+.22*Math.sin(2*this.angle)+.34*this.transformer.tick(this.rng.next());
      this.left += this.busL*buzz;
      this.right += this.busR*buzz;
    }
  }
}
