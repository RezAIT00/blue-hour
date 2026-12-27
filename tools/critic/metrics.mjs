// G4 permits a single uninterrupted High run per reserved ticket. All other
// tests must still fit the ordinary three-minute turn including startup.
export function turnBudget({ g4, quality, seeds, seconds, cpuRate, lists, air }) {
  if (g4) {
    if (quality !== 'high' || seeds.length !== 1 || ![1,2,3].includes(seeds[0]) ||
        seconds !== 180 || cpuRate !== 1 || lists || air) {
      throw new Error('G4 requires one 180 s High run on seed 1, 2 or 3 at native speed.');
    }
    return { lastStart: 193000, deadline: 197000 };
  }
  if (!(seconds >= 1 && seconds * seeds.length <= (seeds.length === 1 ? 150 : 135))) {
    throw new Error('Use up to 150 s on one seed or 135 s in total on two seeds.');
  }
  return { lastStart: 157000, deadline: 169000 };
}

// No rolling window. Retain even the intervals Chromium quantizes to exactly
// 16.7 ms. Remove binary representation error before applying strict >.
export function timings(samples, ignoredSeconds) {
  const stats = (array) => {
    const a = [...array].sort((x,y) => x-y);
    if (!a.length) return { frames: 0, p95: null, max: null };
    return { frames: a.length, p95: a[Math.ceil(.95*a.length)-1], max: a.at(-1) };
  };
  const { intervals, cpu, gpu } = samples;
  let over16 = 0, over33 = 0, elapsed = 0;
  for (const raw of intervals) {
    const ms = Math.round(raw*1e6)/1e6;
    elapsed += ms;
    if (ms > 16.7) ++over16;
    if (elapsed > 1000*ignoredSeconds && ms > 33) ++over33;
  }
  return { cpu: stats(cpu), gpu: stats(gpu), display: stats(intervals), over16, over33, over16_7: intervals.length ? over16/intervals.length : null, elapsed };
}


// The loading picture comes straight from index.html and is outside the
// engine's first group. Streaming textures can already be in flight at ready.
export function loadingImageBytes(files) {
  return files.reduce((n,f) => n + (/^core\/street(?:-tall)?\.webp$/.test(f.name) ? f.bytes : 0),0);
}

export function initialPayload(files,assets) {
  const code=files.reduce((n,f) => n + (/\.(?:html|css|m?js|wasm)$/.test(f.name) ? f.bytes : 0),0);
  const loadingImage=loadingImageBytes(files);
  return { code, assets, loadingImage, ready:files.reduce((n,f)=>n+f.bytes,0), measured:code+assets+loadingImage };
}

// Old web results kept the network log, but omitted the loading picture.
export function nestedBytes(record) {
  const first=record.first;
  if(!Number.isFinite(first?.measured)) return null;
  return first.measured+(first.loadingImage==null ? loadingImageBytes(record.traffic??[]) : 0);
}
