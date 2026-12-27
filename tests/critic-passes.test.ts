import { afterEach, expect, test, vi } from 'vitest';
import { installPassProbe } from '../tools/critic/passes.mjs';

afterEach(() => { vi.unstubAllGlobals(); });

function probe() {
  const w = { __criticPasses: (_: unknown, _n: number) => () => ({}) };
  vi.stubGlobal('window',w);
  installPassProbe();
  let source = new ArrayBuffer(0);
  const buffer = { getMappedRange: () => source };
  const pool = {
    resultBuffer:buffer,
    _resolveQueries: (_:unknown) => buffer.getMappedRange(),
    getDuration: (timer:{ span:number|null }) => timer.span,
  };
  const backend = { beginTimer: () => ({}), timestampQueryPool:pool };
  const finish = w.__criticPasses(backend,10);
  backend.beginTimer();
  const read = (times:number[], owners:object[][]) => {
    source = BigUint64Array.from(times.map(t=>BigInt(t*1e6))).buffer;
    const queryTimers = new Map(owners.map((a,i)=>[2*i,a]));
    expect(pool._resolveQueries({queryTimers})).toBe(source);
  };
  const tick = (span:number|null) => Object.assign(backend.beginTimer(),{ span });
  return { finish, read, pool, tick };
}

test('pass totals omit wait time and survive shared or split readbacks', () => {
  const { finish, read, pool, tick } = probe();
  const a=tick(12), b=tick(4);
  read([21,22,10,14,24,25],[[a],[a],[b]]);
  read([27,28],[[b]]);
  expect(pool.getDuration(a)).toBe(12);
  expect(pool.getDuration(b)).toBe(4);
  expect(finish()).toEqual({ ms:[5,2], counts:[2,2], error:null, incomplete:0, previous:0 });
});

test('missing reads and a sum above the span invalidate the diagnostic', () => {
  const { finish, read, pool, tick } = probe();
  const a=tick(1);
  read([20,25],[[a]]);
  expect(pool.getDuration(a)).toBe(1);
  expect(pool.getDuration(tick(null))).toBeNull();
  expect(finish()).toMatchObject({ incomplete:1, error:'Pass sum exceeds span' });
});

test('a pending readback from the title is kept out of the pass diagnostic', () => {
  const { finish, read, pool, tick } = probe();
  const before={span:7};
  pool.resultBuffer.getMappedRange();
  expect(pool.getDuration(before)).toBe(7);
  const now=tick(10);
  read([100,103,106,109],[[now],[now]]);
  expect(pool.getDuration(now)).toBe(10);
  expect(finish()).toEqual({ ms:[6], counts:[2], error:null, incomplete:0, previous:1 });
});
