import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { newFrame } from './frame';
import { Mixer, type SoundEvent, type Stem } from './mixer';

const position = new Vector3(1, 2, 3), velocity = new Vector3(0, -1, -8);
const s = { ...newFrame(), flying: true, speed: 10 };
const gain = { all: 1, effects: 1, music: 0, paused: false, hidden: false };
function peak(stem: Stem, e: SoundEvent, paused = false) {
  const mixer = new Mixer(48000, s);
  mixer.solo = stem;
  mixer.controls({ ...gain, paused }, true);
  mixer.event(e);
  const left = new Float32Array(128), right = new Float32Array(128);
  let max = 0;
  for (let i = 0; i < 36; i++) {
    mixer.process(left,right);
    max = Math.max(max, ...left, ...right);
  }
  return max;
}

test('every menu switch and quality confirmation sounds over a paused run', () => {
  for (const sound of ['press','move','back','buy','refused','shutter'] as const)
    expect(peak('steps', { type: 'menu', data: { sound } }, true)).toBeGreaterThan(.01);
  expect(peak('steps', { type: 'qualityRequested', data: { quality: 'high' } }, true)).toBeGreaterThan(.01);
  expect(peak('pickups', { type: 'jobDone', data: { job: 'hatch' } }, true)).toBe(0);
});

test('a full bank of frozen impacts leaves the workshop controls available', () => {
  const m = new Mixer(48000, s);
  const left = new Float32Array(128), right = new Float32Array(128);
  m.controls({ ...gain, paused: true }, true);
  for (let i = 0; i < 20; i++) m.event({ type: 'hit', data: {
    hazard: 1, kind: 'drone', part: 'helmet', position, normal: velocity,
    speed: 18, surface: 'steel', forgiven: true,
  } });
  m.process(left, right);
  expect(Math.max(...left)).toBe(0);
  m.event({ type: 'menu', data: { sound: 'buy' } });
  m.process(left, right);
  m.process(left, right);
  expect(Math.max(...left)).toBeGreaterThan(.01);
});

test('helpers, jobs and parcels still respond with music disabled', () => {
  for (const helper of ['longExposure','secondSkin','coil'] as const) {
    expect(peak('pickups', { type: 'helperTaken', data: { helper, position } })).toBeGreaterThan(.01);
    expect(peak('pickups', { type: 'helperEnded', data: { helper } })).toBeGreaterThan(.01);
  }
  for (const e of [
    { type: 'jobDone', data: { job: 'hatch' } },
    { type: 'tokenTaken', data: { position, token: 9, streak: 30 } },
    { type: 'parcelThrown', data: { from: position, to: position, delivery: 4, seconds: .4 } },
    { type: 'delivered', data: { position, delivery: 4, streak: 2 } },
    { type: 'deliveryMissed', data: { position, delivery: 9 } },
  ] satisfies SoundEvent[]) expect(peak('pickups', e)).toBeGreaterThan(.007);
});

test('breaks, near misses and lift have a dry hazard response', () => {
  const hazard = 9;
  for (const what of ['glass','crate','sign','drone','cardboard'] as const) {
    expect(peak('hazards', { type: 'broke', data: { what, hazard, position, velocity } })).toBeGreaterThan(.02);
  }
  expect(peak('hazards', { type: 'lifted', data: { hazard, position } })).toBeGreaterThan(.02);
  expect(peak('hazards', { type: 'nearMiss', data: { kind: 'drone', hazard, position, missedBy: .25 } })).toBeGreaterThan(.02);
});
