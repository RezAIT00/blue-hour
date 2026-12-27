import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import type { GameContext } from '../contracts';
import { newFrame, placeMic, readFrame } from './frame';
import { Mixer, type SoundEvent } from './mixer';

const controls = { all: 1, effects: 1, music: 1, paused: false, hidden: false };
const state = { ...newFrame(), flying: true, thrust: .88, spool: .91, wet: .9, speed: 9 };
const impact = { position: new Vector3(), normal: new Vector3(0, 1, 0), surface: 'asphalt' as const, force: .88 };
const cues: SoundEvent[] = [
  { type: 'burnStarted', data: impact }, { type: 'burnEnded', data: impact },
  { type: 'tookOff', data: impact }, { type: 'landed', data: impact },
  { type: 'footContact', data: { ...impact, foot: 'left' } },
  { type: 'footLift', data: { ...impact, foot: 'right' } },
  { type: 'hit', data: { ...impact, hazard: 1, part: 'helmet', speed: 9, kind: 'hoist', forgiven: false } },
  { type: 'touched', data: { ...impact, part: 'pack', speed: 5 } },
  { type: 'menu', data: { sound: 'press' } },
  { type: 'runStarted', data: { seed: 9 } },
  { type: 'runOver', data: { best: false, deliveries: 0, distance: 51, score: 100, tokens: 3 } },
];

function block(mix: Mixer, count: number) {
  const l = new Float32Array(count), r = new Float32Array(count);
  for (let i = 0; i < count; i += 128) mix.process(l, r, i, Math.min(128, count - i));
  return l;
}
function rms(x: Float32Array) {
  let e = 0;
  for (const v of x) e += v * v;
  return Math.sqrt(e / x.length);
}
for (const event of cues) test(event.type + ' in the first 20 ms', () => {
  const m = new Mixer(48000, state);
  m.solo = 'steps';
  expect(rms(block(m, 3072))).toBe(0);
  m.event(event);
  expect(rms(block(m, 960))).toBeGreaterThan(.001);
});

for (const rate of [44100, 48000]) {
  test('restart fades, clears the street and returns to the same seed at ' + rate, () => {
    const m = new Mixer(rate, state);
    m.event(cues[6]);
    const old = block(m, 12345);
    m.reset(state.seed, true);
    const wait = block(m, 2048);
    expect(wait[0]).toBe(old[old.length - 1]);
    expect(rms(wait.subarray(512))).toBe(0);
    m.frame(state);
    const fresh = new Mixer(rate, state);
    expect(block(m, 6000).subarray(256)).toEqual(block(fresh, 6000).subarray(256));
  });

  test('pause leaves menu live, hide silences, resume and sliders ramp at ' + rate, () => {
    const m = new Mixer(rate, state);
    const x = block(m, 3072);
    expect(x[0]).toBe(0);
    expect(rms(x)).toBeGreaterThan(.02);
    m.controls({ ...controls, paused: true });
    expect(rms(block(m, 2048).subarray(600))).toBe(0);
    m.event(cues[8]);
    expect(rms(block(m, 2048))).toBeGreaterThan(.001);
    m.controls({ ...controls, hidden: true });
    expect(rms(block(m, 2048).subarray(600))).toBe(0);
    m.event(cues[8]);
    expect(rms(block(m, 3000))).toBe(0);
    m.controls(controls);
    expect(rms(block(m, 3000))).toBeGreaterThan(.01);
    for (const c of [{ ...controls, effects: 0, music: 0 }, { ...controls, all: 0 }]) {
      m.controls(c);
      expect(rms(block(m, 2048).subarray(600))).toBe(0);
      m.reset(3);
      expect(rms(block(m, 2048))).toBe(0);
    }
  });
}

test('music and effects settings are independent, including the title', () => {
  const m = new Mixer(48000, { ...state, flying: false });
  m.controls({ ...controls, effects: 0 }, true);
  expect(rms(block(m, 6800))).toBeGreaterThan(.006);
  m.controls({ ...controls, music: 0 });
  m.solo = 'music';
  expect(rms(block(m, 6800).subarray(600))).toBe(0);
  m.solo = 'street';
  expect(rms(block(m, 6800))).toBeGreaterThan(.001);
});

test('wall delay follows fronts and dies in the crossing, road reflection survives', () => {
  const s = { ...state, altitude: 14, left: 3.43, right: 7.1 };
  const m = new Mixer(48000, s);
  m.solo = 'space';
  const room = block(m, 8000);
  expect(rms(room.subarray(0, 960))).toBe(0);
  expect(rms(room.subarray(1000, 1850))).toBeGreaterThan(.001);
  const open = new Mixer(48000, { ...s, open: 1 });
  open.solo = 'space';
  const crossing = block(open, 8000);
  expect(rms(crossing.subarray(0, 4200))).toBe(0);
  expect(rms(crossing.subarray(4600))).toBeGreaterThan(.0001);
  expect(rms(crossing)).toBeLessThan(rms(room) * .3);
});

test('only a low, side-on film insert moves the listener away from the courier', () => {
  const camera = new PerspectiveCamera();
  const s = newFrame(), position = new Vector3();
  const ctx = { camera, interpolated: { position } } as unknown as GameContext;
  camera.position.set(-.7, .6, 3);
  placeMic(s, ctx);
  expect(s.curbMic).toBe(0);
  camera.position.set(-3.55, .49, -2.95);
  camera.lookAt(0, .9, -.78);
  placeMic(s, ctx);
  expect(s.curbMic).toBe(1);
  const pan = s.micPan;
  position.set(0, 5, -11);
  s.altitude = 5;
  placeMic(s, ctx);
  expect(s.micBehind).toBeCloseTo(8.05);
  expect(Math.abs(pan - s.micPan)).toBeGreaterThan(.6);
  camera.position.y = 4.6;
  placeMic(s, ctx);
  expect(s.curbMic).toBe(0);
});

test('snapshot uses interpolated position, local fronts and both sides of a crossing', () => {
  const a = newFrame(), interpolated = { distance: 21, position: { x: .2 } };
  const plan = { fronts: { left: -7, right: 9 }, hatches: [] };
  const ctx = {
    courier: state, interpolated, pieces: [
      { block: 'canalGrand', startDistance: 0, length: 30 },
      { crossing: 'grand', startDistance: 30, length: 15 },
    ],
    layout: { blocks: { canalGrand: plan }, crossings: { grand: plan } },
    run: { phase: 'flying' }, air: { downwash: { strength: .8 }, wind: new Vector3() }, light: { wetness: .8 },
  } as unknown as GameContext;
  readFrame(a, ctx, 1);
  expect([a.left, a.right, a.open, a.thrust, a.spool, a.wash]).toEqual([7.2, 8.8, 0, .88, .91, .8]);
  for (const [distance, open] of [[30, .5], [38, 1], [45, .5], [51, 0]]) {
    interpolated.distance = distance;
    readFrame(a, ctx, 2);
    expect(a.open).toBe(open);
  }
});

test('rooms only sound past a lit shop, independently at both kerbs', () => {
  const light = { at: 18, x: 7.62, y: 1.4, side: 'right', width: 8, kind: 'lamp' };
  const lights = [light];
  const plan = { fronts: { left: -7.62, right: 7.62 }, hatches: [light], lights };
  const interpolated = { distance: 18, position: { x: 0 } };
  const ctx = {
    interpolated, courier: { ...state, speed: 10 },
    pieces: [{ block: 'canalGrand', startDistance: 0, length: 45 }],
    layout: { blocks: { canalGrand: plan } },
    run: { phase: 'flying' }, air: { downwash: { strength: 0 }, wind: new Vector3() }, light: { wetness: .8 },
  } as unknown as GameContext;
  const frame = newFrame();
  readFrame(frame, ctx, 1);
  expect([frame.shopL, frame.shopR]).toEqual([0, 0]);
  light.kind = 'shop';
  readFrame(frame, ctx, 1);
  expect([frame.shopL, frame.shopR]).toEqual([0, 1]);
  lights.push({ ...light, x: -7.62, side: 'left' });
  readFrame(frame, ctx, 1);
  expect([frame.shopL, frame.shopR]).toEqual([1, 1]);
  let duration = 0;
  for (let i=0; i<180; i++) {
    interpolated.distance = 3+i/6;
    readFrame(frame, ctx, i/60);
    if (frame.shopR > 0) duration += 1/60;
  }
  expect(duration).toBeGreaterThan(1);
  expect(duration).toBeLessThan(2);
});

test('a running state alone cannot make a footstep', () => {
  const m = new Mixer(48000, { ...state, running: true });
  m.solo = 'steps';
  expect(rms(block(m, 26000))).toBe(0);
  m.event(cues[4]);
  expect(rms(block(m, 960))).toBeGreaterThan(.01);
});

test('repeated sub-frame taps produce continuous thrust without valve chatter', () => {
  const m = new Mixer(48000, state);
  m.solo = 'steps';
  for (let i = 0; i < 120; i++) {
    m.event(cues[i % 2]);
    const x = block(m, 400);
    if (i > 80) expect(rms(x)).toBe(0);
  }
  block(m, 14000);
  m.event(cues[0]);
  expect(rms(block(m, 960))).toBeGreaterThan(.001);
});

test('linked limiter holds under coincident collisions, fixed and variable block lengths', () => {
  const m = new Mixer(48000, state);
  for (let i = 0; i < 8; i++) {
    m.event(cues[6]);
    m.event(cues[3]);
    const x = block(m, 1191);
    for (const sample of x) if (!(Math.abs(sample) <= .731)) throw Error('bad sample');
  }
});
