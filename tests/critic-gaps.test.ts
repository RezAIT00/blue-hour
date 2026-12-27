import { expect,test } from 'vitest';
import { correlate } from '../tools/critic/gaps.mjs';

const gap = { start:100, end:156, ms:56 };
const task = { start:102, end:153, ms:51 };
const prepare = { id:7, block:'broomeSpring', module:'street', start:98, syncMs:3, end:192 };
const prior = { id:6, block:'grand', module:'objects', start:20, syncMs:1, end:147 };
test('separate the synchronous copy from waiting on the same piece', () => {
  const [r] = correlate({ gaps:[gap], tasks:[task], animations:[], pieces:[prepare,prior] });
  expect(r.inFlight).toEqual(['street 7 broomeSpring','objects 6 grand']);
  expect(r.synchronous).toEqual([{ id:7, block:'broomeSpring', module:'street', ms:3 }]);
  expect(r.task).toEqual(task);
  expect(r.nearbyTask).toBeNull();
});

test('a task outside the gap cannot be the directly overlapping page task', () => {
  const next = { start:156, end:231, ms:75 };
  const [r] = correlate({ gaps:[gap], tasks:[next], animations:[], pieces:[] });
  expect(r.task).toBeNull();
  expect(r.nearbyTask).toEqual(next);
  expect(r.script).toBeNull();
  expect(r.inFlight).toEqual([]);
});

test('choose the longest task and script, including scripts that straddle an interval', () => {
  const longest = { start:110, end:193, ms:83 };
  const script = { start:97, end:128, ms:31 };
  const [r] = correlate({ gaps:[gap], tasks:[task,longest],
    animations:[{start:96,end:199,scripts:[script,{ start:160,end:198,ms:38 }]}],
    pieces:[{...prepare,start:144,end:null}] });
  expect(r.task).toEqual(longest);
  expect(r.script).toEqual(script);
  expect(r.inFlight).toEqual(['street 7 broomeSpring']);
});
