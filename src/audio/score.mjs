// "Last Window", an original six-eight score. The speed of a performance is
// measured in samples. Its phrases keep their place across pictures, including
// the short blocks that end at an exact event time in the film printer.
const sine = new Float32Array(4097);
for (let i = 0; i <= 4096; i++) sine[i] = Math.sin(i * Math.PI / 2048);
function sin(t) {
  const i = t | 0, j = i & 4095;
  return sine[j] + (t - i) * (sine[j + 1] - sine[j]);
}
const clamp = x => Math.min(1, Math.max(0, x));
export const hz = note => 440 * 2 ** ((note - 69) / 12);

// Bass, two open upper voices and the colour tone. F Dorian, with a D-flat
// above the low flat-six in the rain. Keep the root below 150 Hz and the
// tine register above 500 so the combustion chamber can fill the middle.
const changes = [
  [41, 72, 80, 86], [39, 74, 79, 82], [34, 77, 80, 86], [36, 75, 79, 82],
  [44, 72, 79, 82], [38, 72, 77, 80], [37, 72, 77, 84], [43, 74, 77, 82],
];
const routes = [
  [0, 1, 2, 3], [0, 4, 5, 2], [4, 3, 2, 1], [0, 2, 1, 7],
  [5, 2, 4, 3], [2, 0, 4, 1], [0, 6, 4, 3], [6, 4, 2, 3],
];
// A line and its answers, one entry per sixteenth. A zero lets the
// previous key ring. The first shape returns in fragments at deliveries.
const lines = [
  [84,0,0,79,80,0,0,0,86,0,84,0],
  [0,0,82,0,0,0,79,0,0,77,0,0],
  [0,77,0,0,80,0,84,0,0,0,0,82],
  [79,0,0,0,0,0,0,75,0,77,0,0],
  [0,0,0,84,0,82,0,0,0,79,0,0],
  [77,0,79,0,0,80,0,0,0,0,84,0],
  [86,0,0,0,84,0,0,79,0,0,0,0],
  [0,0,0,0,75,0,77,0,0,80,0,0],
  [82,0,0,0,77,0,0,0,0,0,0,0],
  [0,79,0,82,0,0,0,0,84,0,0,0],
];
// One player answers the upper line with a soft hammer a little below it.
// Each pair is a pickup and its resolution, in sixteenths.
// The register changes after each pass through the eight rhythms.
const answers = [[2, 7], [5, 8], [3, 10], [1, 6], [6, 9], [4, 11], [1, 9], [5, 10]];
const shapes = [[2, 1], [1, 2], [3, 2], [2, 3], [1, 3], [3, 1]];
const BASS = 0, FELT = 1, KEY = 2, AIR = 3, GLASS = 4, HAMMER = 5;
class Note {
  active = false;
  kind = 0; frames = 0; delay = 0;
  phase = 0; second = 0; step = 0; ratio = 1;
  pitch = 0; bend = 0; attack = 0; level = 0; decay = 0;
  l = 0; r = 0; colour = 0; shine = 0; strike = 0;
  night = 0; dawn = 0; bow = 0;
}

export class Score {
  // Long pad tails can overlap the first-light octave and a delivery reply.
  notes = Array.from({ length: 48 }, () => new Note());
  visits = new Uint16Array(changes.length * lines.length);
  l = 0; r = 0;
  constructor(sr) {
    this.sr = sr;
    this.echoL = new Float32Array(Math.round(.46 * sr));
    this.echoR = new Float32Array(Math.round(.673 * sr));
    this.slew = 1 / (.08 * sr);
    this.reset(1);
  }
  reset(seed) {
    this.rng = (seed ^ 0x734b3a25) || 15;
    this.cursor = this.live = this.index = this.sampleTime = this.next = 0;
    this.route = this.line = this.turn = this.variant = this.lift = 0;
    this.visits.fill(0);
    this.answer = -1;
    this.section = 0;
    this.seen = -1;
    this.from = this.to = this.hour = this.changeAt = 0;
    this.low = this.upper = this.bright = this.motion = this.shade = 0;
    this.l = this.r = this.wetL = this.wetR = this.indexL = this.indexR = 0;
    this.hush = this.reply = this.high = this.skim = 0;
    this.wrecked = this.held = false;
    this.end = 1;
    this.chord = changes[0];
    this.echoL.fill(0); this.echoR.fill(0);
    for (const n of this.notes) n.active = false;
  }
  random() {
    let x = this.rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x;
    return (x >>> 0) / 4294967296;
  }
  arrive() { this.reply = 1; }
  event(e) {
    if (e.type === 'nearMiss') this.hush = 2;
    if (e.type === 'hit') {
      if (e.data.forgiven) this.hush = 3;
      else this.crash();
    }
  }
  crash() {
    this.wrecked = true;
    this.hush = this.reply = 0;
    for (const v of this.notes) if (v.active) {
      if (v.delay > 0) { v.active = false; this.live--; }
      else v.decay = Math.exp(-1 / (this.sr * .033));
    }
  }
  // A voice always decays naturally, even after its layer leaves. In the
  // unlikely case of a full pool, prefer a rest over stealing a ringing note.
  strike(kind, pitch, gain, pan, attack, decay, offset = 0) {
    if (gain < .0004 || this.live >= this.notes.length) return;
    while (this.notes[this.cursor].active) this.cursor = (this.cursor + 1) % this.notes.length;
    const v = this.notes[this.cursor], sr = this.sr;
    v.active = true;
    this.live++;
    this.cursor = (this.cursor + 1) % this.notes.length;
    v.kind = kind;
    v.night = this.shade;
    v.dawn = this.bright;
    v.phase = v.second = v.frames = v.bow = 0;
    v.delay = Math.round(sr * offset);
    v.step = hz(pitch) * (1 + (this.random() - .5) * .0018) * 4096 / sr;
    v.pitch = kind === BASS ? .06 : kind === FELT ? .59 : .0018;
    v.bend = Math.exp(-1 / (.016 * sr));
    v.ratio = kind === AIR ? 1.0023 + .0036 * this.random() : 2.003 + .004 * this.random();
    v.attack = 1 / (sr * attack);
    v.level = gain * (.9 + .2 * this.random());
    v.decay = Math.exp(-1 / (decay * sr));
    v.l = Math.sqrt(1 - pan);
    v.r = Math.sqrt(1 + pan);
    v.colour = 1;
    v.shine = Math.exp(-1 / (sr * (kind === GLASS ? .15 : .064)));
    v.strike = .14 + .14 * this.random();
  }
  // The light follows metres and can arrive early at full speed. The
  // musicians take twenty seconds from the first change in either direction.
  // Keep the same clock and let held notes finish with their original colour.
  follow(light) {
    if (this.seen < 0) this.hour = this.from = this.to = light;
    else if (light !== this.seen) {
      const to = light > this.seen ? Math.ceil(light) : Math.floor(light);
      if (this.to !== to) {
        this.from = this.hour;
        this.to = to;
        this.changeAt = this.sampleTime;
      }
    }
    this.seen = light;
    const t = clamp((this.sampleTime - this.changeAt) / (20 * this.sr));
    this.hour = this.from + (this.to - this.from) * t * t * (3 - 2 * t);
    this.shade = clamp(1 - Math.abs(1 - this.hour));
    this.bright = clamp(this.hour - 1);
  }
  choose(bar) {
    const chance = this.random();
    if (bar % 4 === 0) {
      // Make each four-bar answer distinct from the one before it.
      if (!bar) this.route = 0;
      else if (this.hour > .65 && this.hour < 1.52 && this.route < 6) this.route = 6 + (chance > .58 ? 1 : 0);
      else this.route = (this.route + 1 + Math.floor(chance * 5)) % 6;
      this.turn = Math.floor(this.random() * 6);
    }
    const chord = routes[this.route][bar % 4];
    this.chord = changes[chord];
    const pick = Math.floor(this.random() * 8);
    const line = bar % 8 === 0 ? 0 : bar % 4 === 3 ? 3 + ((pick + this.turn) % 3) : 1 + (pick + this.turn) % 9;
    this.line = line === this.line ? (line + 3) % 10 : line;
    if (!bar) this.line = 0;
    this.variant = Math.floor(this.random() * 7);
    // First state the theme. On returning to the same line and harmony,
    // play a different answer. The low part comes forward for eight bars,
    // then recedes for the upper part's return, with a rest at the cadence.
    const visit = this.visits[chord * lines.length + this.line]++;
    this.answer = visit ? (visit * 13 + this.line + chord * 7) % 48 : -1;
    this.section = bar < 16 ? 0 : Math.floor((bar-16)/8) % 4;
  }
  beat(s, slot, bar) {
    const title = !s.flying && !s.stopping;
    const night = this.shade, dawn = this.bright;
    this.skim = !title && !s.running && s.altitude < 2.4;
    this.high = !title && s.altitude > 5.2;
    if (!slot) this.choose(bar);
    const c = this.chord;
    this.low = title ? .24 : (this.high ? .63 : this.skim ? 1 : .84) + .08 * night;
    this.motion = title ? .08 : s.running ? .32 : this.skim ? 1 : .68;
    this.upper = (title ? .64 : this.high ? 1.04 : s.running ? .54 : .79) + .13 * dawn;
    this.lift = (this.high ? 1 : this.skim ? .38 : title ? .61 : .53) * (1 + .18 * dawn);
    // Midnight carries more weight on the late eighth. First light
    // thins the pulse, lengthens the upper voices and opens their register.
    this.low *= 1 - .56 * dawn;
    this.motion *= 1 + .18 * night - .69 * dawn;
    this.upper *= 1 - .48 * dawn - .19 * night;
    this.lift *= 1 - .21 * dawn;
    if (this.section === 1) { this.upper *= .75; this.low *= .82; }
    if (this.section === 2) { this.motion *= .57; this.lift *= 1.31; }
    if (this.section === 3 && bar % 8 === 7) { this.motion *= .17; this.low *= .62; }
    // The near-miss leaves a hole in the next pulse. Its answer is up high.
    if (this.hush) {
      this.low *= .15; this.motion = 0; this.upper *= .3;
      if (this.hush === 1) this.strike(AIR, c[3], .031, .13, .038, .34);
      this.hush--;
    }
    if (this.wrecked || s.stopping) {
      if (!this.wrecked) this.crash();
      if (!this.held) {
        this.held = true;
        this.strike(AIR, c[1], .047, -.04, .071, 1.41);
      }
      return;
    }
    if (!slot || (slot === 6 && this.variant !== 3 && !title)) {
      const alt = slot && (this.variant === 1 || this.section === 1) && c[0] <= 39;
      if (slot && this.section === 3 && bar % 8 === 7) return;
      this.strike(BASS, c[0] + (alt ? 7 : 0), .076 * this.low * (slot ? .81 : 1), 0, .009, slot ? .26 : .41);
    }
    if (!slot) {
      this.strike(AIR, c[1], .022 * this.lift, -.53, .16, .72 + night * .29);
      this.strike(AIR, c[2], .017 * this.lift, .51, .23, .92, .047);
    }
    if (slot && (this.high || this.variant === 4 || title))
      this.strike(AIR, c[3], .015 * this.lift, .29, .12, .54);
  }
  sixteenth(s) {
    this.follow(s.night);
    const slot = this.index % 12, bar = Math.floor(this.index / 12);
    if (slot % 6 === 0) this.beat(s, slot, bar);
    const c = this.chord;
    const pulse = this.sr * 60 / (83 + 3 * this.shade - 4 * this.bright);
    // Swing two sixteenths by equal and opposite amounts. Never accumulate
    // the rounding of an individual beat over a long shift.
    this.next += pulse / 6 * (slot % 2 ? .925 : 1.075);
    this.index++;
    if (this.wrecked) return;
    if (this.answer >= 0 && !this.hush) {
      const rhythm = answers[this.answer % 8], shape = shapes[Math.floor(this.answer / 8)];
      const part = slot === rhythm[0] ? 0 : slot === rhythm[1] ? 1 : -1;
      if (part >= 0) {
        const p = c[shape[part]] - 12;
        const weight = this.section === 1 ? 1.52 : this.section === 2 ? 1.21 : .96;
        this.strike(HAMMER, p, (part ? .028 : .022)*this.upper*weight, part ? .24 : -.29,
          .009, part ? .36 : .22, .012);
      }
    }
    if (this.reply && slot % 2 === 0) {
      this.strike(GLASS, c[1], .022, -.25, .006, .33);
      this.strike(KEY, c[3], .021, .28, .006, .38, pulse / this.sr / 3);
      this.strike(AIR, c[2], .014, -.03, .04, .63, pulse / this.sr / 2);
      this.reply = 0;
    }
    // Keep the first question legible. Further answers may lean on
    // the current shell voicing or trail off into a different interval.
    let pitch = lines[this.line][slot];
    if (pitch && bar > 1) {
      if (slot >= 8 && this.variant < 3) pitch = c[1 + (this.variant + bar) % 3];
      else if (slot < 4 && this.turn === 4) pitch = c[2];
      else if (slot >= 5 && this.turn === 2 && bar % 4 === 2) pitch = 0;
    }
    if (pitch && !(bar % 4 === 3 && slot > 8 && this.variant % 2)) {
      const lead = (slot === 0 || slot === 6 ? 1.08 : .9) * (this.high ? 1 : .96);
      this.strike(KEY, pitch, .052 * lead * this.upper, this.random() * .38 - .19,
        .0047 + .004 * this.shade + .018 * this.bright, .27 + .092 * this.random() + .09 * this.bright, .003 + .01 * this.random());
      if (slot < 4 && this.bright > 0)
        this.strike(AIR, pitch + 12, .016 * this.bright * this.lift, .46, .082, .53, .051);
    }
    if (slot === 0 || slot === 6 || (slot === 10 && this.variant % 2 === 0)) {
      this.strike(FELT, slot === 10 ? 45 : 33, this.motion * (slot === 10 ? .029 : .059), 0, .0029, .049);
    }
    if (slot === 4 || slot === 9 || (slot === 11 && this.skim && this.variant !== 2)) {
      const p = slot === 9 ? c[2] : c[1] + (this.bright > .6 ? 12 : 0);
      this.strike(GLASS, p, this.motion * (.013 + this.shade * .006), slot === 4 ? -.49 : .48, .003, .092);
    }
    if (this.shade > 0 && (slot === 3 || (slot === 8 && this.turn % 2)))
      this.strike(FELT, slot === 3 ? 35 : 41, .044 * this.shade * this.motion, .08, .0038, .058);
    if (this.bright > 0 && slot === 7 && (bar % 2 === 0))
      this.strike(GLASS, c[2] + 12, .013 * this.bright * this.upper, -.34, .007, .176);
    if (this.variant === 5 && slot === 8 && !this.high)
      this.strike(BASS, c[0], .037 * this.low, .07, .009, .19);
  }
  sample(s) {
    if (this.sampleTime >= this.next) this.sixteenth(s);
    this.sampleTime++;
    let l = 0, r = 0;
    for (let i = 0, count = this.live; count && i < this.notes.length; i++) {
      const v = this.notes[i];
      if (!v.active) continue;
      count--;
      if (v.delay-- > 0) continue;
      const phase = v.phase, second = v.second;
      const p = sin(phase), q = sin(second), kind = v.kind;
      let x;
      if (kind === BASS) {
        // At midnight the low string is stopped closer to its bridge.
        x = p + .058 * q;
        if (v.night) x += v.night * (.29 * sin(phase * 3) + .21 * v.colour * sin(phase * 5));
      }
      else if (kind === AIR) x = .65 * p + .46 * q + .085 * sin(phase * 2);
      else if (kind === FELT) {
        x = p + .1 * q * v.colour;
        if (v.night) x += v.night * v.colour * (.26 * sin(phase * 6) + .19 * sin(phase * 9));
      }
      else if (kind === HAMMER) x = p + (.17 + .28*v.colour) * q + .07*sin(phase*3)*v.colour;
      else {
        const tint = v.colour * v.strike;
        x = sin(phase + (32 + 640 * tint) * q)
          + (.08 + tint) * q + (kind === GLASS ? .14 : .044) * sin(3 * phase) * v.colour;
        // Let the bright edge of the tine go. Keep two bowed partials
        // and a breath of the octave sounding against the returning room.
        if (v.dawn && kind === KEY) {
          x += .89 * v.dawn * (.79*p + .29*sin(v.bow) + .19*q - x);
          v.bow += v.step * 1.004;
          if (v.bow >= 4096) v.bow -= 4096;
        }
      }
      const u = Math.min(1, ++v.frames * v.attack);
      const sample = x * v.level * u * u * (3 - 2 * u);
      l += sample * v.l;
      r += sample * v.r;
      v.phase += v.step * (1 + v.pitch);
      v.second += v.step * v.ratio;
      if (v.phase >= 4096) v.phase -= 4096;
      if (v.second >= 4096) v.second -= 4096;
      v.level *= v.decay;
      v.pitch *= v.bend;
      v.colour *= v.shine;
      if (v.level < .000022) { v.active = false; this.live--; }
    }
    // Two filtered returns like distant glass. A hit lets the old room
    // recede over 80 ms, leaving a single dry tone on the next downbeat.
    this.end = Math.max(0, this.end - (this.wrecked ? this.slew : 0));
    this.wetL += .31 * (this.echoL[this.indexL] - this.wetL);
    this.wetR += .32 * (this.echoR[this.indexR] - this.wetR);
    this.echoL[this.indexL] = l + .43 * this.wetR;
    this.echoR[this.indexR] = r + .41 * this.wetL;
    if (++this.indexL === this.echoL.length) this.indexL = 0;
    if (++this.indexR === this.echoR.length) this.indexR = 0;
    this.l = l + .3 * this.wetR * this.end;
    this.r = r + .28 * this.wetL * this.end;
  }
}
