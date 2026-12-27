// Beyond the kerb. A car two houses away, a door briefly off its seal
// and whatever is happening in the room at the open delivery window.
import { Band, Bank, Noise } from './bank.mjs';
import { Murmur, Pavement } from './pavement.mjs';

const tau=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const bell=t=>t>0 && t<1 ? 16*t*t*(1-t)*(1-t) : 0;

class Passing {
  motor=new Band();
  tyre=new Band();
  splash=new Band();
  rng=new Noise();
  constructor(rate) {
    this.rate=rate;
    this.motor.set(rate,149,1.12);
    this.tyre.set(rate,1140,.74);
    this.splash.set(rate,3510,.82);
  }
  reset(seed) {
    this.rng.state=(seed^0x14672)||41;
    this.wait=9+3*this.rng.next();
    this.active=false;
    this.left=this.right=this.phase=this.filter=this.time=0;
    this.motor.reset(); this.tyre.reset(); this.splash.reset();
  }
  begin(across) {
    this.across=across;
    this.active=true;
    this.time=this.phase=this.filter=0;
    this.length=(across ? 2.62 : 3.45)+.34*this.rng.next();
    this.sign=this.rng.next()>=0 ? 1 : -1;
    this.pitch=93+19*this.rng.next();
    // Passing the next junction must not restart the much longer
    // clock of the muffled cars behind the intervening houses.
    if(!across) this.wait=24+8*this.rng.next();
  }
  tune(s,dt) {
    const z=s.crossing ?? 50;
    // S3's crossingX. One clock for wheel spray and the headlights,
    // including Long Exposure. Here z is minus metres to the junction.
    const travel=.64*(32+z);
    if(Math.abs(travel)<9 && (!this.active || !this.across)) this.begin(true);
    this.wait-=dt;
    // Only start a hidden pass just after clearing a junction. Even at
    // top speed its tail is over before the next visible car arrives.
    if(!this.active && this.wait<0 && s.open<.05 && z>0 && z<30) this.begin(false);
    if(!this.active) return;
    this.time+=dt;
    const t=this.across ? .5+travel/18 : this.time/this.length, x=(t-.5)*5;
    if(t>=1 || t<=0) { this.active=false; this.left=this.right=0; return; }
    const rate=this.rate, swing=x/Math.sqrt(.63+x*x);
    const moving=this.across ? clamp(s.speed/9) : 1;
    this.step=tau*this.pitch*(1-.066*moving*swing+.024*t)/rate;
    const pan=this.across ? (s.crossingSign||this.sign)*.82*swing : this.sign*(.58+.21*swing);
    const opening=this.across ? 1/(1+.81*x*x) : 0;
    this.hiss=moving*(.63+.5*s.wet+.21*s.rain)*(.1+.9*opening);
    this.axle=bell((t-.407)*11)+.82*bell((t-.51)*11);
    this.cutoff=clamp((4100+12400*opening)/rate);
    const gain=bell(t)*(this.across ? .022 : .0115)/(1+.061*s.altitude);
    this.l=gain*(1-pan);
    this.r=gain*(1+pan);
  }
  sample() {
    if(!this.active) return;
    const n=this.rng.next(), air=this.rng.next();
    this.phase+=this.step;
    if(this.phase>tau) this.phase-=tau;
    const body=.71*this.motor.tick(n)+.36*Math.sin(this.phase)+.23*Math.sin(2*this.phase);
    const wash=this.hiss*(this.tyre.tick(air)+(.55+.63*this.axle)*this.splash.tick(n));
    this.filter+=this.cutoff*(body+wash-this.filter);
    this.left=this.filter*this.l;
    this.right=this.filter*this.r;
  }
}

export class Street extends Bank {
  steam=new Band();
  lid=new Band();
  cone=new Band();
  wood=new Band();
  paper=new Band();
  constructor(rate) {
    super(rate,28);
    this.car=new Passing(rate);
    this.pavement=new Pavement(rate);
    this.inside=new Murmur(rate);
    this.radio=new Murmur(rate);
    this.steam.set(rate,2820,.83);
    this.lid.set(rate,1940,32);
    this.cone.set(rate,890,1.93);
    this.wood.set(rate,253,2.2);
    this.paper.set(rate,1480,.85);
    this.slew=1-Math.exp(-1/(.009*rate));
    this.reset(1);
  }
  reset(seed) {
    super.reset(seed^0x78513);
    this.age=this.door=this.room=this.pan=this.doorLevel=this.sewing=this.phase=this.cloth=0;
    this.roomLevel=this.doorWet=this.doorPan=this.shut=this.stitch=this.body=this.window=0;
    this.hatch=-1;
    this.kind=-1;
    this.held=false;
    this.wait=1.65+this.rng.next();
    this.steam.reset(); this.lid.reset(); this.cone.reset(); this.wood.reset(); this.paper.reset();
    this.inside.reset(seed^135); this.radio.reset(seed^427);
    this.car.reset(seed);
    this.pavement.reset(seed);
  }
  frame(s) {
    this.pavement.frame(s);
    if(s.windowId>=0 && s.windowId!==this.hatch) {
      this.hatch=s.windowId;
      this.kind=(Math.imul(s.windowId+13,0x6389b5e7)>>>17)%3;
      this.shut=Infinity;
      this.stitch=.04;
      this.radio.reset(this.hatch);
    }
    this.window=s.windowLevel||0;
  }
  event(e) {
    if(e.type==='delivered' && this.hatch===e.data.delivery) this.shut=1.23;
    if(e.type==='deliveryMissed' && this.hatch===e.data.delivery) this.shut=0;
  }
  open(side) {
    this.door=.0001;
    this.wait=6.4+2.7*this.rng.next();
    this.doorPan=side*.71;
    const p=this.doorPan, q=1+.09*this.rng.next();
    // Plate, weather strip dragging on the wet sill, close and catch.
    this.strike(1740*q,6.2,.016,p,.0008,.017);
    this.strike(449*q,3.2,.011,p,.0018,.031,.016);
    this.strike(731,1.1,.007,p,.056,.115,.039);
    this.strike(165*q,1.6,.019,p,.003,.053,.944);
    this.strike(1830*q,5.2,.011,p,.0008,.013,.971);
  }
  tune(s,dt) {
    this.car.tune(s,dt);
    this.pavement.tune(dt);
    this.age+=dt;
    this.wait-=dt;
    const light=Math.max(s.shopL||0,s.shopR||0);
    if(light<.12) this.held=false;
    if(!this.held && light>.4 && s.flying && s.speed>2) {
      this.held=true;
      if(this.wait<=0) this.open(s.shopL>s.shopR ? -1 : 1);
    }
    if(this.door>0) {
      this.door+=dt;
      this.doorLevel=.016*clamp(this.door/.153)*clamp((.964-this.door)/.184);
      this.inside.tune(this.age,dt,0);
      if(this.door>=1) this.door=0;
    }
    this.shut-=dt;
    this.roomLevel=.012*Math.abs(this.window)*clamp(this.shut*16);
    if(this.window) this.pan=.63*Math.sign(this.window);
    if(!this.roomLevel) return;
    if(this.kind===0) this.radio.tune(this.age,dt,0);
    if(this.kind===1) {
      this.lid.set(this.rate,1775+111*Math.sin(this.age*4.7)+108*this.window,23);
    }
    if(this.kind===2) {
      this.sewing=clamp(.84+Math.sin(this.age*5.4+.51*Math.sin(this.age*2.1)));
      this.stitch-=dt*this.sewing;
      if(this.stitch<0) {
        this.stitch+=.079+.013*this.rng.next();
        const a=this.roomLevel*(.91+.14*this.rng.next()), p=this.pan;
        this.strike(436,2.71,1.69*a,p,.0015,.013);
        this.strike(1950,4.9,.95*a,p,.001,.006,.027);
      }
    }
  }
  sample() {
    super.sample();
    this.car.sample();
    this.pavement.sample();
    this.left+=this.pavement.left+this.car.left;
    this.right+=this.pavement.right+this.car.right;
    this.doorWet+=this.slew*(this.doorLevel-this.doorWet);
    if(this.doorWet>.000001) {
      const n=this.rng.next();
      const air=.48*this.wood.tick(n)+.29*this.paper.tick(n)+1.32*this.inside.sample(n);
      this.body+=.19*(air-this.body);
      this.left+=this.body*this.doorWet*(1-this.doorPan);
      this.right+=this.body*this.doorWet*(1+this.doorPan);
    }
    this.room+=this.slew*(this.roomLevel-this.room);
    if(this.room<=.000001) return;
    const n=this.rng.next();
    let x;
    if(this.kind===0) {
      // A distant, band-limited speaking voice through a little paper cone.
      x=.33*this.cone.tick(n)+2.58*this.radio.sample(n);
    } else if(this.kind===1) {
      // Steam and a loose lid. No tuned whistle.
      x=.64*this.steam.tick(n)+.73*this.lid.tick(n);
    } else {
      this.phase+=tau*(104+31*this.sewing)/this.rate;
      if(this.phase>tau) this.phase-=tau;
      x=.41*this.cone.tick(n)+this.sewing*(.55*Math.sin(this.phase)+.31*Math.sin(3*this.phase));
    }
    this.cloth+=.28*(x-this.cloth);
    const level=this.room*this.cloth;
    this.left+=level*(1-this.pan);
    this.right+=level*(1+this.pan);
  }
}
