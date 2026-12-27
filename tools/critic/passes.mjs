// Extra diagnostic from the same timestamps as GPUTimer. Never issue a GPU
// command, change a pass or wait for another readback. The fixed limit still
// applies to the recorded first-to-last span. Runs only in the test page.
export function installPassProbe() {
  window.__criticPasses = (backend, capacity) => {
    const sums = new Float64Array(capacity), counts = new Uint16Array(capacity);
    let used = 0, incomplete = 0, previous = 0, error = null;
    const start = backend.beginTimer;
    // Old frame results can arrive after the play clock starts. Tag only timers
    // begun after attaching the probe. Do not disturb the engine's own meter.
    const begin = function () {
      const timer = start.call(this);
      if (timer) timer.criticCurrent = true;
      return timer;
    };
    // The pool is created lazily on the first timed picture.
    backend.beginTimer = function () {
      backend.beginTimer = begin;
      const timer = begin.call(this);
      if (!timer) { error = 'No GPU timer'; return timer; }
      const pool = this.timestampQueryPool, memory = pool?.resultBuffer;
      if (!memory?.getMappedRange || !pool?._resolveQueries || !pool?.getDuration) {
        error = 'Unknown timestamp pool';
        return timer;
      }
      const resolve = pool._resolveQueries, read = memory.getMappedRange, duration = pool.getDuration;
      let active, stamps;
      // One readback can hold many pictures. A picture can span two pools.
      // Follow the query owners, as allocation order can differ from draw order.
      pool._resolveQueries = function (batch) {
        active = batch.queryTimers;
        return resolve.call(this,batch);
      };
      const note = (owners,i) => {
        const ns = Number(stamps[i+1]-stamps[i]);
        if (ns < 0 || !Number.isSafeInteger(ns)) error = 'Invalid pass timestamp';
        for (const t of owners) {
          t.criticNs = (t.criticNs ?? 0)+ns;
          t.criticN = (t.criticN ?? 0)+1;
        }
      };
      memory.getMappedRange = function (offset,size) {
        const data = read.call(this,offset,size);
        // A map already pending when we attached belongs to the title.
        if (!active) return data;
        try {
          stamps = new BigUint64Array(data);
          active.forEach(note);
        } catch (err) { error = String(err); }
        finally { stamps = active = null; }
        return data;
      };
      pool.getDuration = function (t) {
        const span = duration.call(this,t);
        if (!t.criticCurrent) { ++previous; return span; }
        if (span == null || !t.criticN || used >= capacity) ++incomplete;
        else {
          const ms = t.criticNs/1e6;
          if (ms > span + 1e-6) error = 'Pass sum exceeds span';
          counts[used] = t.criticN;
          sums[used++] = ms;
        }
        return span;
      };
      return timer;
    };
    return () => ({ error, incomplete, previous, ms:Array.from(sums.subarray(0,used)),
      counts:Array.from(counts.subarray(0,used)) });
  };
}
