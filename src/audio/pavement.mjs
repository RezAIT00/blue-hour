// Four nearby people, keyed by O4's persistent id. Reordering on a pass
// never restarts a syllable, repeats a heel or turns a head a second time.
import { Band, Noise } from './bank.mjs';

const clamp = v => Math.max(0, Math.min(1, v));

// Breath and an uneven glottal pulse through two changing cavities.
// No phonemes, samples, words or pitched sequence.
export class Murmur {
  mouth = new Band();
  throat = new Band();
  air = new Band();
  constructor(rate) {
    this.rate = rate;
    this.air.set(rate,1820,1.15);
    this.reset(0);
  }
  reset(id) {
    this.phase = this.loudness = this.breath = this.step = this.noise = 0;
    this.bias = (Math.imul(id+193,0x491753ab) >>> 17)/32768;
    this.mouth.reset(); this.throat.reset(); this.air.reset();
  }
  tune(t, dt, gasp) {
    const z=t+11*this.bias;
    const curl=Math.sin(9.1*z+1.8*Math.sin(3.22*z));
    const tongue=Math.sin(14.5*z+.75*Math.sin(1.931*z));
    const reaction = gasp*(.88+.41*this.bias);
    const shape = clamp((reaction-.073)/.062)*clamp((.24-reaction)/.12);
    const breath = clamp(reaction/.036)*clamp((.28-reaction)/.19);
    const short = clamp(.47+.34*curl+.43*tongue);
    const long = clamp(.36+.54*Math.sin(4.17*z)+.34*Math.sin(2.9*z));
    const k=1-Math.exp(-dt*49);
    this.loudness += k*(short*long*.39 + .51*shape-this.loudness);
    this.breath += k*(.18*short*long + 1.92*breath-this.breath);
    const f = 116 + 84*this.bias + 9*tongue + 9*curl + 66*shape;
    this.step = f/this.rate;
    this.throat.set(this.rate,461+113*curl+127*shape,2.9);
    this.mouth.set(this.rate,1430+179*tongue+302*shape,4.3);
    this.air.set(this.rate,1420+250*tongue+802*breath,1.7);
  }
  sample(noise) {
    this.noise+=.009*(noise-this.noise);
    this.phase += this.step*(1+.29*this.noise);
    if(this.phase>=1) this.phase-=1;
    const u=1-this.phase;
    const pulse = u*u*(1-u)*5.6-.466;
    const source=pulse+.52*noise;
    const tone=.5*this.throat.tick(source)+.28*this.mouth.tick(source);
    return this.loudness*tone+this.breath*.74*this.air.tick(noise);
  }
}

class Walker {
  rng = new Noise();
  heel = new Band();
  sole = new Band();
  fabric = new Band();
  wet = new Band();
  constructor(rate) {
    this.rate=rate;
    this.voice=new Murmur(rate);
    this.wet.set(rate,4070,1.3);
    this.fabric.set(rate,510,3.1);
    this.follow=1-Math.exp(-1/(.014*rate));
    this.reset();
  }
  reset() {
    this.id=null;
    this.forward=this.distance=this.target=this.gain=this.pan=0;
    this.seen=this.surprised=false;
    this.gait=-1;
    this.gasp=this.walkAge=this.stepAge=this.rain=this.drop=this.until=0;
    this.force=0;
    this.fabric.reset(); this.wet.reset();
  }
  meet(p,seed) {
    this.reset();
    this.id=p.id;
    this.rng.state=(Math.imul(p.id+27,0x3761115)^seed)||27;
    this.voice.reset(p.id);
    this.heel.reset(); this.sole.reset();
    const shoe=p.shoe;
    this.heel.set(this.rate,shoe===1 ? 760 : shoe===2 ? 162 : 312,shoe===1 ? 3.9 : 1.33);
    this.sole.set(this.rate,shoe===1 ? 2360 : shoe===2 ? 940 : 1480,1.7);
    this.heelGain=shoe===1 ? .039 : shoe===2 ? .045 : .025;
    this.toeGain=shoe===1 ? .031 : shoe===2 ? .023 : .016;
    this.half=shoe===2 ? .025 : shoe===1 ? .009 : .017;
    this.gap=shoe===2 ? .088 : shoe===1 ? .062 : .052;
    this.pan=Math.sign(p.x)*.72;
    this.until=.45*(1+this.rng.next());
  }
  place(p,s) {
    this.seen=true;
    const y=s.altitude-.4;
    const fall=clamp(1-(p.ahead/18)**2);
    this.target=fall*fall*32/(18+p.x*p.x+.71*p.ahead*p.ahead+1.72*y*y);
    this.pan=.78*p.x/Math.sqrt(4+p.x*p.x+.21*p.ahead*p.ahead);
    if(this.gait>=0 && p.gait>=0 && ((this.gait<.5 && p.gait>=.5) || p.gait<this.gait-.5)) {
      this.stepAge=0;
      this.force=.95+.21*this.rng.next();
      this.water=clamp(.32*(s.wet||0)+.68*(s.rain||0));
    }
    this.gait=p.gait;
    this.rain=p.umbrella ? s.rain : 0;
    if(!this.surprised && Math.abs(p.glance)>.13 && p.ahead<2.3 && p.ahead>-4.7 &&
       s.altitude<3.8 && s.speed>5 && Math.abs(p.x)<8.1) {
      this.surprised=true;
      this.gasp=.0001;
    }
  }
  tune(dt) {
    if(this.gasp) this.gasp+=dt;
    this.walkAge+=dt;
    this.voice.tune(this.walkAge,dt,this.gasp);
    this.until-=dt*this.rain*16;
    if(this.until<0) {
      this.until+=.06-Math.log(Math.max(.0001,.5+.5*this.rng.next()));
      this.drop=.014+.009*this.rng.next();
      this.dropDecay=Math.exp(-1/(this.rate*(.009+.004*this.rng.next())));
      this.fabric.set(this.rate,520+170*this.rng.next(),3.6);
    }
  }
  sample() {
    this.gain+=this.follow*(this.target-this.gain);
    const x=this.rng.next(), y=this.rng.next();
    let v=.0095*this.voice.sample(x);
    if(this.force) {
      const t=this.stepAge;
      this.stepAge+=1/this.rate;
      if(t>=.19) this.force=0;
      const heel=this.heelGain*this.heel.tick(y)*Math.exp(-t/this.half)*clamp(940*t);
      const u=t-this.gap;
      const sole=u>0 ? this.toeGain*this.sole.tick(x)*Math.exp(-u/.017)*clamp(780*u) : 0;
      const grit=this.water*.024*this.wet.tick(y)*Math.exp(-t/.024)*clamp(490*t);
      v+=(heel+sole+grit)*this.force;
    }
    if(this.drop>.00001) {
      v+=this.drop*(this.fabric.tick(x)+.47*y);
      this.drop*=this.dropDecay;
    }
    return this.gain*v;
  }
}

export class Pavement {
  constructor(rate) {
    this.walkers=Array.from({length:4},()=>new Walker(rate));
    this.reset(1);
  }
  reset(seed) {
    this.seed=seed;
    this.left=this.right=this.active=0;
    for(const w of this.walkers) w.reset();
  }
  frame(s) {
    const people=s.people, n=people ? Math.min(4,people.length) : 0;
    if(!n && !this.active) return;
    const walkers=this.walkers;
    let matched=0;
    for(let j=0;j<4;j++) {
      const w=walkers[j];
      w.seen=false;
      if(w.id===null) continue;
      for(let i=0;i<n;i++) if(w.id===people[i].id) {
        w.place(people[i],s);
        matched|=1<<i;
        break;
      }
      if(!w.seen) w.target=0;
    }
    for(let i=0;i<n;i++) {
      if(matched&(1<<i)) continue;
      for(let j=0;j<4;j++) {
        const w=walkers[j];
        // Let someone leaving fade first if all four are occupied.
        if(w.id!==null) continue;
        w.meet(people[i],this.seed);
        w.place(people[i],s);
        this.active++;
        break;
      }
    }
  }
  tune(dt) {
    if(!this.active) return;
    for(let i=0;i<4;i++) {
      const w=this.walkers[i];
      if(w.id===null) continue;
      if(!w.seen && w.gain<.0001) { w.reset(); this.active--; }
      else w.tune(dt);
    }
  }
  sample() {
    this.left=this.right=0;
    if(!this.active) return;
    for(let i=0;i<4;i++) {
      const w=this.walkers[i];
      if(w.id===null) continue;
      const x=w.sample();
      this.left+=x*(1-w.pan);
      this.right+=x*(1+w.pan);
    }
  }
}
