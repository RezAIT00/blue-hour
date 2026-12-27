import { beforeEach, describe, expect, it } from 'vitest';
import { TURBINES } from './flight';
import { kept, offer, read } from './kept';
import { affordable, buy, JOBS, most, nearest, OFFERS, openJobs, settle, tally, tryFinish, tryJacket, tryTurbine, unpaid, wearOwn, worn } from './workshop';

beforeEach(() => { Object.assign(kept, read(null)); });
describe('what is kept', () => {
  it('survives writing and reading, and any rubbish', () => {
    kept.checks = 77; kept.metres = 912; kept.turbines[1] = true; kept.turbine = 1; kept.done.push('night');
    expect(read(JSON.stringify(kept))).toEqual(kept);
    for (const bad of ['', '{', 'null', '7', '[]', '{"checks":"9e99","turbine":2,"finish":[1,1,1],"done":[3,null],"turbines":"yes","metres":-4}']) expect(read(bad), bad).toEqual(read(null));
  });
  it('keeps only the farthest', () => {
    expect(offer(100.7)).toBe(true);
    expect(offer(60)).toBe(false);
    expect(kept.metres).toBe(100);
  });
});
describe('the workshop', () => {
  it('lets her try everything on and gives nothing for nothing', () => {
    expect(OFFERS.length).toBe(TURBINES.length);
    wearOwn();
    tryTurbine(1);
    expect(worn.turbine).toBe(1);
    expect(kept.turbine).toBe(0);
    expect(unpaid()).toMatchObject({ what: 'turbine', price: 300 });
    expect(buy()).toBe(false);
    kept.checks = 310;
    expect(buy()).toBe(true);
    expect(kept).toMatchObject({ checks: 10, turbine: 1 });
    tryFinish(1);
    expect(buy()).toBe(false);
    wearOwn(); // she walks out of the door in what is hers
    expect(worn).toEqual({ turbine: 1, finish: 0, jacket: 0 });
    tryJacket(1);
    expect(unpaid()?.what).toBe('jacket');
    kept.checks = 150;
    expect(buy()).toBe(true);
    tryTurbine(0);
    expect(unpaid()).toBeNull();
    expect(kept).toMatchObject({ checks: 0, turbine: 0, jacket: 1 });
    expect(read(JSON.stringify(kept))).toEqual(kept);
  });
  it('pays a job once and opens the next for the next run', () => {
    const t = tally(), open = openJobs();
    expect(open.map((j) => j.id)).toEqual(['two-windows', 'forty-checks', 'skim-4']);
    t.deliveries = 2; t.metres = 5000;
    expect(settle(open, t).map((j) => j.id)).toEqual(['two-windows']);
    expect(settle(open, t)).toEqual([]);
    expect(kept.checks).toBe(20);
    expect(openJobs().map((j) => j.id)).toContain('hoists-2');
    expect(new Set(JOBS.map((j) => j.id)).size).toBe(JOBS.length);
  });
  it('tells after a run what she came nearest to and what she could pay', () => {
    kept.done.length = 0; kept.checks = 299; kept.turbines = [true, false, false];
    most.fill(0);
    const t = tally(), open = openJobs();
    expect(affordable()).toBeNull();
    t.tokens = 32; t.skim = 1.5; settle(open, t);
    t.skim = 0.2; settle(open, t); // what she did once in this run counts
    expect(nearest()).toMatchObject({ job: { id: 'forty-checks' }, got: 32 });
    kept.checks = 300;
    expect(affordable()).toBe('Foundry Twin');
    expect(settle(open, t)).toBe(settle(open, t)); // nothing new in every step
  });
});
