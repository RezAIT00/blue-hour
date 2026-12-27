import { describe, expect, it } from 'vitest';
import { GLYPHS, grouped, set } from './glyphs';
import { address, count, Lessons } from './words';

describe('signs', () => {
  it('has every numeral and the name of the game', () => {
    for (const c of '0123456789BLUE HOUR') expect(GLYPHS[c], c).toBeDefined();
    expect(set('BLUE HOUR').signs.length).toBe(8);
    expect(set('111').width).toBeLessThan(set('888').width);
  });
  it('sets thousands apart', () => {
    expect(grouped(999.9)).toBe('999');
    expect(grouped(12345)).toBe('12,345');
    expect(() => set(grouped(1234567))).not.toThrow();
  });
});
describe('words', () => {
  it('writes an address as on a parcel', () => {
    expect(address('36 floor 2 window 6')).toBe('No. 36, second floor');
    expect(address('20-26 floor 1 window 7')).toBe('No. 20, ground floor');
    expect(count(1, 'parcel')).toBe('1 parcel');
    expect(count(0, 'parcel')).toBe('0 parcels');
  });
  it('teaches hold, let go and short presses, each until it is done', () => {
    const l = new Lessons(), at = (burning: boolean, altitude: number, climb: number, time: number) => l.step({ burning, altitude, climb, time, address: Infinity }, 0.1, 'touch');
    expect(at(true, 0, 0, 0)).toBe(''); // the title has said it
    for (let i = 0; i < 40; i++) at(false, 0, 0, i / 10);
    expect(at(false, 0, 0, 4)).toContain('Hold anywhere');
    expect(l.learnt).toBe(0);
    for (let i = 0; i < 5; i++) at(true, 0.4 * i, 3, 4 + i / 10);
    expect(l.learnt).toBe(1);
    expect(at(true, 3, 4, 5)).toContain('Let go');
    expect(l.step({ burning: true, altitude: 3, climb: 1, time: 5.2, address: 30 }, 0.1, 'touch')).toContain('window'); // the first window does not wait for the lessons
    at(false, 3, -2, 5.1);
    expect(at(false, 3, -2, 5.2)).toContain('Let go'); // long enough to be read
    at(false, 3, -2, 5.8);
    expect(at(false, 3, -2, 5.9)).toContain('Short');
    for (let i = 0; i < 10; i++) at(i % 2 === 0, 3, 0, 6 + i / 10);
    expect(at(false, 3, 0, 8)).toBe('');
    expect(l.step({ burning: false, altitude: 3, climb: 0, time: 9, address: 30 }, 0.1, 'touch')).toContain('window');
    l.delivered();
    expect(l.learnt).toBe(4);
  });
});
