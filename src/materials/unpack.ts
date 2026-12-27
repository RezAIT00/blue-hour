// The light files come packed (gzip, and the blocks of the maps taken apart, tight.ts). Two workers open them; where there are none it is done on the spot.
import { loosen } from './tight';

const SECONDS = 6, MANY = 2;
interface Job { data: ArrayBuffer; done(open: ArrayBuffer): void; left: number }
const jobs = new Map<number, Job>();
let workers: Worker[] = [], clock: ReturnType<typeof setInterval> | undefined, count = 0, broken = false;

const here = async (data: ArrayBuffer): Promise<ArrayBuffer> => {
  try { return loosen(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); } catch { return data; }
};
function rest(): void {
  if (jobs.size) return;
  clearInterval(clock); clock = undefined;
  for (const w of workers) w.terminate();
  workers = [];
}
/** Once a worker has failed all that still waits is done here, and what comes later too. */
function give(): void {
  broken = true;
  const all = [...jobs.values()];
  jobs.clear(); rest();
  for (const j of all) void here(j.data).then(j.done);
}
function start(): void {
  for (let i = 0; i < MANY; i++) {
    const w = new Worker(new URL('./tight-worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<{ id: number; data?: ArrayBuffer }>) => {
      const job = jobs.get(data.id);
      if (!job) return;
      jobs.delete(data.id);
      if (data.data) job.done(data.data); else void here(job.data).then(job.done);
      rest();
    };
    w.onerror = give;
    workers.push(w);
  }
  // Second by second: a page that stood still itself for as long must not take that for a dead worker.
  clock = setInterval(() => { for (const j of jobs.values()) if (--j.left < 0) { give(); return; } }, 1000);
}

/** One that is not packed is taken as it is. */
export function unpacked(data: ArrayBuffer): Promise<ArrayBuffer> {
  const [a, b, c] = new Uint8Array(data, 0, Math.min(3, data.byteLength));
  if (a !== 0x1f || b !== 0x8b || c !== 8) return Promise.resolve(loosen(data));
  if (broken || typeof Worker === 'undefined') return here(data);
  return new Promise((done) => {
    const id = count++;
    jobs.set(id, { data, done, left: SECONDS });
    try { if (!workers.length) start(); workers[id % workers.length]!.postMessage({ id, data }); } catch { give(); }
  });
}
