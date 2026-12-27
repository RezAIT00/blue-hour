// Installed in the page before a measured run. No polling or JSON encoding
// during play. Only record preparation events and intervals over the limit.
export function installProbe() {
  const e = window.__bluehour.engine;
  window.__criticBegin = () => {
    const started = performance.now();
    const tasks = [], animations = [], pieces = [], gaps = [];
    const observers = [];
    const observe = (type, note) => {
      if (!PerformanceObserver.supportedEntryTypes.includes(type)) return false;
      const observer = new PerformanceObserver((list) => list.getEntries().forEach(note));
      observer.observe({ type });
      observers.push({ observer,note });
      return true;
    };
    const clock = (r) => ({ start:r.startTime, end:r.startTime+r.duration, ms:r.duration });
    const longTasks = observe('longtask',(r) => tasks.push({ ...clock(r), name:r.name }));
    const longFrames = observe('long-animation-frame',(r) => {
      const scripts = r.scripts.map((s) => ({ ...clock(s), invoker:s.invoker,
        function:s.sourceFunctionName, char:s.sourceCharPosition, file:s.sourceURL?.split('/').pop() }));
      animations.push({ ...clock(r), blocking:r.blockingDuration, scripts });
    });
    const chunks = e.chunks;
    const prepare = chunks.prepare.bind(chunks);
    const named = (p) => p.block ?? p.crossing;
    // A chunk may spend a long time in flight without blocking the page.
    // Record its synchronous preparation separately from its full lifetime.
    chunks.prepare = (part, spec) => {
      const key = part.slot.key;
      const rec = { id:spec.id, block:named(spec), module:key, metres:e.ctx.courier.distance,
        at:e.clock.info.time, start:performance.now(), syncMs:0, end:null };
      pieces.push(rec);
      prepare(part,spec);
      rec.syncMs = performance.now()-rec.start;
      const ready = chunks.busy.get(key+'|'+spec.id);
      if (ready) ready.then(() => { rec.end=performance.now(); });
      else rec.end=performance.now();
    };
    // noteInterval is called immediately before the next engine.frame, with
    // the difference of two display timestamps. Its position is pre-advance.
    const note = e.noteInterval.bind(e);
    let previous = started, index=0;
    e.noteInterval = (ms) => {
      const end = performance.now();
      if (ms>16.700001) {
        const metres = e.ctx.courier.distance;
        const at = e.ctx.pieces.find((p) => metres>=p.startDistance && metres<p.startDistance+p.length);
        gaps.push({ index, start:previous, end, ms, at:e.clock.info.time, metres, on:at && named(at),
          id:at?.id, frame:e.renderInfo.frame, cpu:e.lastCpuMs, pending:[...chunks.busy.keys()] });
      }
      index++;
      previous=end;
      note(ms);
    };
    return () => {
      for (const {observer,note} of observers) {
        observer.takeRecords().forEach(note);
        observer.disconnect();
      }
      return { started,longTasks,longFrames,tasks,animations,pieces,gaps,intervals:index };
    };
  };
}

// The timestamp of a delayed callback can lag the display time by one frame.
// Surface neighbouring tasks separately and never call them the cause.
export function correlate(probe) {
  const { tasks,animations,pieces } = probe;
  const longest = (a) => a.reduce((best,v) => (!best || v.ms>best.ms) ? v : best,null);
  return probe.gaps.map((g) => {
    const overlaps = (v) => v.start<g.end && (v.end ?? Infinity)>g.start;
    const nearby = (v) => v.start<g.end+16.7 && (v.end ?? Infinity)>g.start-16.7;
    const inFlight = pieces.filter(overlaps);
    const direct = inFlight.filter((p) => p.start+p.syncMs>g.start);
    const synchronous = direct.map((p) => ({ id:p.id, block:p.block, module:p.module, ms:p.syncMs }));
    const task = longest(tasks.filter(overlaps));
    const script = longest(animations.filter(nearby).flatMap((r) => r.scripts).filter(overlaps));
    return { ...g, inFlight:inFlight.map((p) => p.module+' '+p.id+' '+p.block),
      synchronous, task, nearbyTask:task ? null : longest(tasks.filter(nearby)), script };
  });
}

export function describeGaps(record) {
  const fixed = (n) => Number.isFinite(n) ? n.toFixed(2) : 'unknown';
  const lines = ['# High-latency pictures, '+record.revision.slice(0,12)+' · '+record.quality+' · seed '+record.seed,'',
    (record.valid ? 'Quiet timing.' : 'Invalid for timing.')+' '+record.seconds+' seconds, '+record.display.frames+' intervals, '+record.over16+' over 16.7 ms, '+record.over33+' over 33 ms past 5 seconds.',
    ...(record.calibration ? ['Chrome rate '+record.cpuRate+'. Processor round before '+fixed(record.calibration.before.medianMs)+' ms ('+fixed(record.calibration.before.factor)+'×), after '+fixed(record.calibration.after.medianMs)+' ms ('+fixed(record.calibration.after.factor)+'×). Mean of both ratios '+fixed(record.calibration.factor)+'× relative to 1.9 ms. CPU p95 '+fixed(record.cpu.p95)+' ms.'] : []),
    'A browser long task is at least 50 ms. A dash means no observed overlap. In-flight includes waiting for the GPU. Synchronous preparation is measured on the page. A time overlap alone cannot identify a cause. Times and metres refer to the last frame before the display gap.',
    'Long Task API '+(record.probe.longTasks?'available':'unavailable')+', Long Animation Frames '+(record.probe.longFrames?'available':'unavailable')+'.','',
    '| Gap ms | s | m | Road piece | Prior CPU ms | Pieces preparing | Synchronous starts in ms | Longest overlapping task ms | Script ms | Task within one frame only |',
    '|---:|---:|---:|---|---:|---|---|---:|---|---:|'];
  for (const g of record.gaps) {
    const a = g.synchronous.map((p) => p.module+' '+p.id+' '+fixed(p.ms)).join(', ');
    const near = g.nearbyTask;
    lines.push('| '+[fixed(g.ms),fixed(g.at),fixed(g.metres),(g.on||'?')+' '+g.id,fixed(g.cpu),g.inFlight.join(', ')||'—',a||'—',
      g.task ? fixed(g.task.ms) : '—',g.script ? fixed(g.script.ms)+' '+(g.script.function||g.script.invoker) : '—',near?fixed(near.ms):'—'].join(' | ')+' |');
  }
  lines.push('','## All street preparations','','| Part | Published at m | Starts at s | Sync ms | Until ready ms |','|---|---:|---:|---:|---:|');
  for (const p of record.probe.pieces) lines.push('| '+[p.module+' '+p.id+' '+p.block,fixed(p.metres),fixed(p.at),fixed(p.syncMs),p.end==null?'unfinished':fixed(p.end-p.start)].join(' | ')+' |');
  return lines.join('\n')+'\n';
}
