import { expect, test } from 'vitest';
import { initialPayload, nestedBytes, timings, turnBudget } from '../tools/critic/metrics.mjs';

const measure = (intervals:number[], cpu:number[] = []) => timings({ intervals, cpu, gpu:[] },5);

test('only reserved High tickets extend to one 180 second run', () => {
  const run = {g4:true,quality:'high',seeds:[1],seconds:180,cpuRate:1};
  for (const seed of [1,2,3]) {
    const { deadline } = turnBudget({...run,seeds:[seed]});
    expect(deadline).toBeGreaterThan(180000);
    expect(deadline).toBeLessThan(200000);
  }
  for (const option of [{g4:false},{seconds:181},{seeds:[4]},{seeds:[1,2]},{quality:'medium'},{air:true},{lists:'off'},{cpuRate:3}]) {
    expect(() => turnBudget({...run,...option})).toThrow();
  }
  expect(turnBudget({...run,g4:false,seconds:150}).deadline).toBeLessThan(180000);
  expect(() => turnBudget({...run,g4:false,seeds:[1,2],seconds:75})).toThrow();
});

test('strict frame thresholds ignore floating point noise at the exact limits', () => {
  const data = measure([16.70000000001,16.8,33,33.1]);
  expect(data.over16).toBe(3);
  expect(data.over16_7).toBe(.75);
  expect(data.over33).toBe(0);
  expect(data.gpu.p95).toBeNull();
});

test('five second allowance applies only to the long-stall count', () => {
  const data = measure([...Array<number>(100).fill(50),33,33.000000001,33.1]);
  expect(data.over16).toBe(103);
  expect(data.over33).toBe(1);
});

test('nearest rank uses every frame, including early stalls outside the engine ring', () => {
  const data = measure([], [...Array<number>(101).fill(10),...Array<number>(1899).fill(1)]);
  expect(data.cpu.frames).toBe(2000);
  expect(data.cpu.p95).toBe(10);
  expect(data.over16_7).toBeNull();
  expect(measure([],Array.from({length:20},(_,i) => i+1)).cpu.p95).toBe(19);
});

test.each(['core/street.webp','core/street-tall.webp'])('first load includes %s independently of the first group', (name) => {
  const traffic=[{name:'index.html',bytes:10},{name:'assets/main.js',bytes:20},{name,bytes:42},
    {name:'first.glb',bytes:100},{name:'stream.webp',bytes:500}];
  const first=initialPayload(traffic,100);
  expect(first).toEqual({code:30,assets:100,loadingImage:42,ready:672,measured:172});
  expect(nestedBytes({first,traffic})).toBe(172);
  expect(nestedBytes({first:{measured:130},traffic})).toBe(172);
  expect(nestedBytes({traffic})).toBeNull();
});
