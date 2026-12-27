import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NO_PICTURE_MS, Pauses } from './pauses';

/** The page's thread: every step of the work holds it for 6 ms, more than one pause between two pictures. */
let ahead = 0;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  ahead = 0;
  const real = performance.now.bind(performance);
  vi.spyOn(performance, 'now').mockImplementation(() => real() + ahead);
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

function road(pauses: Pauses, pieces: number, steps = 10) {
  const done: number[] = [];
  for (let n = 0; n < pieces; n++) void (async () => { for (let i = 0; i < steps; i++) { await pauses.pause(); ahead += 6; } done.push(n); })();
  return done;
}
const game = () => { const play = { on: true, drawn: 5 }; return { play, pauses: new Pauses({ running: () => play.on, pictures: () => play.drawn }) }; };

test('while she runs the pieces are built in the pauses after the pictures', async () => {
  const { play, pauses } = game(), done = road(pauses, 3);
  for (let i = 0; i < 60; i++) { play.drawn++; pauses.wake(); await vi.advanceTimersByTimeAsync(16); }
  expect(done).toHaveLength(3);
});

test('a restart while two pieces wait and no picture comes any more: both are finished within a second', async () => {
  const { play, pauses } = game(), done = road(pauses, 2);
  // One picture. The first piece has its turn and uses all of the pause, the second waits for the next picture.
  play.drawn++; pauses.wake(); await vi.advanceTimersByTimeAsync(1);
  expect(done).toEqual([]);
  play.on = false; // "again": nothing is drawn until both are there
  await vi.advanceTimersByTimeAsync(1000);
  expect(done.sort()).toEqual([0, 1]);
});

test('the engine says that a restart begins, so nobody waits out the time for it', async () => {
  const { play, pauses } = game(), done = road(pauses, 2);
  play.drawn++; pauses.wake(); await vi.advanceTimersByTimeAsync(1);
  play.on = false; pauses.wake();
  await vi.advanceTimersByTimeAsync(NO_PICTURE_MS / 2);
  expect(done).toHaveLength(2);
});

test('a hidden window draws nothing: the work goes on without pictures', async () => {
  const { play, pauses } = game(), done = road(pauses, 2);
  play.on = false; // hidden, without a word to those who wait
  await vi.advanceTimersByTimeAsync(1000);
  expect(done).toHaveLength(2);
});

test('pictures stop although the window counts as seen, as in a frame far down a page: slowly, but it comes to an end', async () => {
  const { pauses } = game(), done = road(pauses, 2, 4);
  await vi.advanceTimersByTimeAsync(NO_PICTURE_MS * 10);
  expect(done).toHaveLength(2);
});
