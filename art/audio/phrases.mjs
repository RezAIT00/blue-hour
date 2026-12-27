// Walk the same musical clock for ten minutes. A repeat means identical notes,
// entrances and instruments. Differences in gain and tuning do not count.
import assert from 'node:assert/strict';
import { Score } from '../../src/audio/score.mjs';

const sr = 48000;
const fly = { flying: true, altitude: 3.5, night: 0 };
function run(seed, state, seconds = 600, events = []) {
  const score = new Score(sr), phrases = [], bars = [], notes = [];
  let slot = 0;
  score.reset(seed);
  const strike = score.strike.bind(score);
  score.strike = (...args) => {
    const [kind, pitch, gain, , , , delay = 0] = args;
    if (gain < .0004) return;
    notes.push({ t: score.sampleTime/sr + delay, kind, pitch, gain });
    bars[bars.length-1] += slot + '/' + kind + '/' + pitch + ' ';
    phrases[phrases.length-1] += (bars.length % 4) + '.' + slot + '/' + kind + '/' + pitch + ' ';
    strike(...args); // random detune, duration and pan affect the next choice
    for (const n of score.notes) n.active = false;
    score.live = 0;
  };
  while (score.next < sr * seconds) {
    score.sampleTime = Math.ceil(score.next);
    slot = score.index % 12;
    if (!slot) bars.push('');
    if (score.index % 48 === 0) phrases.push('');
    while (events.length && events[0].time <= score.sampleTime/sr) {
      const e = events.shift();
      if (e.type === 'arrival') score.arrive();
      else score.event(e);
    }
    score.sixteenth(state);
  }
  return { phrases, notes, bars };
}
for (const night of [0, 1, 2]) {
  const s = { ...fly, night };
  const { phrases, notes, bars } = run(135, s);
  assert.deepEqual(phrases, run(135, s).phrases);
  assert.notDeepEqual(phrases, run(183, s).phrases);
  assert.equal(new Set(phrases).size, phrases.length);
  const seen = new Map(), gaps = [];
  for (let i=0; i<bars.length; i++) {
    if (seen.has(bars[i])) gaps.push(i-seen.get(bars[i]));
    seen.set(bars[i],i);
  }
  assert.equal(gaps.length,0);
  for (const seed of [1,183,1733,164,99,419,4144,2,7959]) {
    const other = run(seed,s).bars;
    assert.equal(new Set(other).size,other.length);
  }
  console.log({ night, phrases: phrases.length, bars: bars.length, unique: seen.size, notes: notes.length,
    repeats:gaps.length, nearest:gaps.length ? Math.min(...gaps) : null });
}
const level = (state, kind) => run(135, { ...fly, ...state }, 1).notes.filter(n => n.kind === kind).reduce((v,n) => v+n.gain, 0);
assert(level({ altitude: .6 }, 1) > level({ running: true }, 1));
assert(level({ altitude: 8 }, 3) > level({ altitude: .6 }, 3));
assert(level({ flying: false }, 0) < level({ running: true }, 0));
const after = run(135, fly, 6, [{ time: 1, type: 'hit', data: { forgiven: false } }]).notes.filter(n => n.t > 1);
assert.equal(after.length, 1);
assert.equal(after[0].kind, 3);
const reply = run(135, fly, 4, [
  { time: .99, type: 'arrival' },
]).notes.find(n => n.kind === 4 && n.gain > .02);
assert(reply && reply.t >= .99 && reply.t < 1.3);
