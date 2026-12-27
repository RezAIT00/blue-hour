import { describe, expect, it } from 'vitest';
import { COST, FINE, Fineness, fineFor, lower, Pace, PROCESSOR, REFERENCE, tierFor, timeProcessor } from './tier';

describe('the first quality', () => {
  it('follows the card and the size of the page, and is never ultra', () => {
    expect(tierFor(REFERENCE, 1920, 1080, 1)).toBe('high');
    expect(tierFor(REFERENCE / 4, 1280, 720, 1)).toBe('high');
    expect(tierFor(REFERENCE * 2, 1920, 1080, 1)).toBe('high'); // half as fast
    expect(tierFor(REFERENCE * 2, 2560, 1440, 1)).toBe('low');
    expect(tierFor(REFERENCE * 3, 1920, 1080, 1)).toBe('medium');
    expect(tierFor(REFERENCE * 12, 1920, 1080, 1)).toBe('low'); // graphics inside the processor
  });
  it('is Low on a slow processor, however good the card is', () => {
    expect(tierFor(REFERENCE / 2, 1920, 1080, 1, PROCESSOR * 1.8)).toBe('high');
    expect(tierFor(REFERENCE / 2, 1920, 1080, 1, PROCESSOR * 3)).toBe('low');
  });
  it('times the processor by its quickest round, whatever else the page is doing', () => {
    let clock = 0, calls = 0;
    const ms = timeProcessor(() => { calls++; clock += calls % 3 ? 5 : 2.5; return clock; });
    expect(ms).toBeLessThanOrEqual(5);
    expect(ms).toBeGreaterThan(0);
  });
});
describe('watching the first pictures', () => {
  const run = (between: number, work: number) => { const p = new Pace(); let said = null; for (let i = 0; i < 180; i++) said = p.add(between, work) ?? said; return said; };
  it('goes down only when the PC is at its limit', () => {
    expect(run(16.7, 14)).toBe(null);
    expect(run(33.3, 6)).toBe(null); // the browser saves power
    expect(run(33.3, 30)).toBe('later');
    expect(run(70, 65)).toBe('now');
    expect(lower(lower(lower('ultra')))).toBe('low');
  });
  it('goes straight to Low when the processor alone holds the game up', () => {
    const p = new Pace(), says = (between: number, cpu: number) => { let said = null; for (let i = 0; i < 180; i++) said = p.add(between, cpu, cpu) ?? said; return said; };
    expect(says(16.7, 9)).toBe(null);
    expect(says(21, 15)).toBe('lean');
    expect(says(70, 60)).toBe('now');
  });
});

describe('how finely a slow card draws', () => {
  /** A card that needs `full` ms for the whole size, on a screen with 60 pictures a second. Says at which share it comes to rest, and after how many pictures. */
  const play = (f: Fineness, full: number, { calm = false, blind = false, cpu = 5, pictures = 1200, line = 1 } = {}) => {
    const said: string[] = [];
    let rest = 0;
    for (let i = 0; i < pictures; i++) {
      const card = 1 + (full - 1) * f.share ** 2, between = Math.ceil(Math.max(card, cpu) / 16.7) * 16.7, s = f.add(between, blind ? 0 : card * (card > 16.7 ? line : 1), cpu, calm); // only a card that is behind has a line
      if (s) { said.push(s); if (s !== 'spent') rest = i; }
    }
    return { share: f.share, said, rest };
  };
  it('leaves a quick card alone', () => {
    expect(play(new Fineness(), 9).said).toEqual([]);
    expect(play(new Fineness(), 9, { blind: true }).said).toEqual([]);
  });
  it('comes to rest at 60 a second within two seconds, without going to and fro', () => {
    for (const full of [18, 22, 26, 33]) for (const blind of [false, true]) for (const calm of [false, true]) {
      const { share, said, rest } = play(new Fineness(), full, { calm, blind });
      expect(1 + (full - 1) * share ** 2).toBeLessThan(16.7);
      expect(said.every((s) => s === 'coarser')).toBe(true);
      expect(rest).toBeLessThan(170);
    }
  });
  it('does not take the wait in line for work', () => {
    const { share } = play(new Fineness(), 20.6, { line: 3.6 });
    expect(share).toBe(FINE[2]);
    expect(play(new Fineness(3), 9, { line: 3.6, calm: true }).share).toBeGreaterThan(FINE[3]);
  });
  it('says so when that is not enough', () => {
    const { share, said } = play(new Fineness(0, 2), 60);
    expect(share).toBe(FINE[2]);
    expect(said).toContain('spent');
  });
  it('does not blame the card for a slow processor or a browser that saves power', () => {
    expect(play(new Fineness(), 6, { cpu: 25 }).said).toEqual([]);
    expect(play(new Fineness(), 6, { cpu: 25, blind: true }).said).toEqual([]);
  });
  it('gets finer again between two runs only', () => {
    expect(play(new Fineness(3), 9).share).toBe(FINE[3]);
    expect(play(new Fineness(3), 9, { calm: true }).share).toBe(1);
  });
  it('begins where the test of the card says', () => {
    expect(fineFor('high', REFERENCE, 1920, 1080, 1)).toBe(0);
    expect(fineFor('low', (REFERENCE * 18) / COST.low, 1920, 1080, 1)).toBeGreaterThan(0);
    expect(fineFor('low', REFERENCE * 40, 1920, 1080, 1)).toBe(FINE.length - 1);
  });
});
