import { describe, expect, it } from 'vitest';
import { eye, STOPS } from './eye';

describe('the eye of the camera', () => {
  it('closes the ring and never jumps', () => {
    expect(eye(-3, 319.5)).toBeCloseTo(eye(316.5, 319.5), 9);
    let most = 0;
    for (let m = 0; m < 640; m++) most = Math.max(most, Math.abs(Math.log2(eye(m + 1, 319.5) / eye(m, 319.5))));
    expect(most).toBeLessThan(0.08); // stops a metre: about one a second at her speed, nobody sees it work
  });
  it('stays a small thing', () => { for (const s of STOPS) expect(Math.abs(s)).toBeLessThanOrEqual(0.6); });
});
