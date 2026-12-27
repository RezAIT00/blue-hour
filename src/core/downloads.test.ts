import { afterEach, expect, test, vi } from 'vitest';
import { Downloads } from './downloads';
import type { Fetched, Wanted } from './fetch-worker';

const MB = 1 << 20, sizes = { 'a/large.4k.ktx2': 2 * MB, 'a/small.ktx2': 1000 };
type Answer = (wanted: Wanted, say: (word: Fetched | 'here') => void) => Omit<Fetched, 'id'> | void;
/** A worker that answers as told, or never starts. */
function setUp(answer: Answer | null) {
  const asked: string[] = [], plain: string[] = [];
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('document', { baseURI: 'http://game/' });
  vi.stubGlobal('Worker', class {
    onmessage?: (e: { data: Fetched | 'here' }) => void;
    onerror?: () => void;
    terminate() {}
    postMessage(w: Wanted) {
      asked.push(w.url);
      queueMicrotask(() => {
        if (!answer) return asked.length === 1 ? this.onerror?.() : undefined; // a browser says it once
        const said = answer(w, (data) => this.onmessage?.({ data }));
        if (said) this.onmessage?.({ data: { id: w.id, ...said } });
      });
    }
  });
  vi.stubGlobal('fetch', async (url: URL) => { plain.push(url.href); return new Response(new Uint8Array(8)); });
  return { downloads: new Downloads(sizes), asked, plain };
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

test('a large file of the run comes through the worker, a small one and the first download do not', async () => {
  const { downloads, asked, plain } = setUp(() => ({ status: 200, type: '', data: new ArrayBuffer(2 * MB) }));
  expect((await downloads.get('a/large.4k.ktx2', 'stream')).byteLength).toBe(2 * MB);
  await downloads.get('a/small.ktx2', 'stream');
  await downloads.get('a/large.4k.ktx2', 'first');
  expect(asked).toEqual(['http://game/a/large.4k.ktx2']);
  expect(plain).toEqual(['http://game/a/small.ktx2', 'http://game/a/large.4k.ktx2']);
  expect(downloads.total('stream')).toEqual({ files: 2, bytes: 2 * MB + 8 });
});
test('a missing file is an error, also when the host answers with its start page', async () => {
  await expect(setUp(() => ({ status: 404, type: '' })).downloads.get('a/large.4k.ktx2', 'stream')).rejects.toThrow('not found (404)');
  await expect(setUp(() => ({ status: 200, type: 'text/html; charset=utf-8', data: new ArrayBuffer(9) })).downloads.get('a/large.4k.ktx2', 'stream')).rejects.toThrow('not found');
});
test('without a worker it comes the plain way', async () => {
  const { downloads, plain } = setUp(null);
  expect((await downloads.get('a/large.4k.ktx2', 'stream')).byteLength).toBe(8);
  expect(plain).toEqual(['http://game/a/large.4k.ktx2']);
  expect((await downloads.get('a/large.4k.ktx2', 'stream')).byteLength).toBe(8); // nor is it asked again: nobody would answer
});
test('a worker that never answers is given up after two seconds, for all files, and that is said once', async () => {
  vi.useFakeTimers();
  const { downloads, asked, plain } = setUp(() => {});
  const both = Promise.all([downloads.get('a/large.4k.ktx2', 'stream'), downloads.get('a/large.4k.ktx2', 'stream')]);
  await vi.advanceTimersByTimeAsync(1900);
  expect(plain).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(400);
  expect((await both).map((data) => data.byteLength)).toEqual([8, 8]);
  await downloads.get('a/large.4k.ktx2', 'stream');
  expect(asked).toHaveLength(2);
  expect(plain).toHaveLength(3);
  expect(console.warn).toHaveBeenCalledTimes(1);
});
test('a slow connection is no silence: the worker says that it is there', async () => {
  vi.useFakeTimers();
  const { downloads, plain } = setUp(({ id }, say) => {
    const there = setInterval(() => say('here'), 500);
    setTimeout(() => { clearInterval(there); say({ id, status: 200, type: '', data: new ArrayBuffer(2 * MB) }); }, 30000);
  });
  const file = downloads.get('a/large.4k.ktx2', 'stream');
  await vi.advanceTimersByTimeAsync(30000);
  expect((await file).byteLength).toBe(2 * MB);
  expect(plain).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});
test('the first group comes in the order given, twelve at a time, and its whole size is known at once', async () => {
  const { plain } = setUp(null), many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, 100])), downloads = new Downloads(many), open: Array<() => void> = [];
  vi.stubGlobal('fetch', (url: URL) => { plain.push(url.pathname.slice(1)); return new Promise((go) => open.push(() => go(new Response(new Uint8Array(100))))); });
  downloads.prefetch(Object.keys(many));
  expect(downloads.expected).toBe(3000);
  expect(plain).toEqual(Object.keys(many).slice(0, 12));
  for (let i = 0; i < 30; i++) { open[i]!(); await downloads.get(`f${i}`, 'first'); }
  expect(plain).toEqual(Object.keys(many));
  expect(downloads.received).toBe(3000);
  expect(downloads.expected).toBe(3000);
});
test('what may come later waits until the others are through', async () => {
  const { plain } = setUp(null), downloads = new Downloads({ a: 100, b: 100, c: 100 }), open = new Map<string, () => void>();
  vi.stubGlobal('fetch', (url: URL) => { const name = url.pathname.slice(1); plain.push(name); return new Promise((go) => open.set(name, () => go(new Response(new Uint8Array(100))))); });
  downloads.prefetch(['a', 'b', 'c'], (url) => url === 'a');
  expect(downloads.expected).toBe(300);
  expect(plain).toEqual(['b', 'c']);
  open.get('b')!();
  await downloads.get('b', 'first');
  expect(plain).toEqual(['b', 'c']);
  open.get('c')!();
  await vi.waitFor(() => { expect(plain).toEqual(['b', 'c', 'a']); });
  open.get('a')!();
  expect((await downloads.get('a', 'first')).byteLength).toBe(100);
});
