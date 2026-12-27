import { expect, it } from 'vitest';
import { afterLoss, type Loss } from './comeback';

it('begins again once, then with less, then tells the player', () => {
  let kept: Loss | null = null;
  const all: string[] = [];
  for (const at of [1000, 60_000, 90_000]) { const { next, what } = afterLoss(kept, at); kept = next; all.push(what); }
  expect(all).toEqual(['again', 'lower', 'stop']);
});
it('forgets a loss after a few minutes, and one from a clock that was set back', () => {
  expect(afterLoss({ at: 0, times: 2 }, 5 * 60_000).what).toBe('again');
  expect(afterLoss({ at: 9e9, times: 2 }, 1000).what).toBe('again');
});
