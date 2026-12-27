import sizes from 'virtual:files';
import type { LoadGroup } from '../contracts';
import type { Fetched, Wanted } from './fetch-worker';
import { mayBePacked, unpack } from './packed';

export interface FileInfo { url: string; group: LoadGroup; /** As it came over the line. */ bytes: number; /** Seconds after the page opened. */ at: number }

interface Came { data: ArrayBuffer; bytes: number }

const AT_ONCE = 4; // stream files on their way at the same time
const AHEAD = 12; // and files of the first group
const LARGE = 1 << 19;

/**
 * Fetches files and counts them. What the start of the game needs is asked for before the modules that use it exist, in the order in
 * which they begin, so that the first ones work while the rest is still on its way. `stream` files wait in a short line behind them.
 */
export class Downloads {
  /** Every file fetched so far. */
  readonly files = new Map<string, FileInfo>();
  onProgress: ((received: number, expected: number) => void) | null = null;
  /** Bytes of the first group. */
  received = 0;
  expected = 0;
  private readonly early = new Map<string, Promise<ArrayBuffer>>();
  private readonly line: Array<() => void> = [];
  private streaming = 0;
  private helper: Helper | null = null;
  private asked = 0;

  constructor(readonly sizes: Readonly<Record<string, number>> = sizesOfPublic) {}

  /** Starts the first group. A file that is no longer there is left out. `later`: these wait until the others are through, so that they do not share the line with them. */
  prefetch(urls: ReadonlyArray<string>, later: (url: string) => boolean = () => false): void {
    this.helper ??= help(); // so that it is there long before the first large file of the run
    const line: Array<() => void> = [];
    let running = 0;
    const inTurn = async (url: string, before?: Promise<unknown>) => {
      if (before) await before;
      if (running < AHEAD) running++;
      else await new Promise<void>((go) => line.push(go));
      try {
        return await this.fetch(url, 'first', true);
      } finally {
        const next = line.shift();
        if (next) next();
        else running--;
      }
    };
    const start = (all: ReadonlyArray<string>, before?: Promise<unknown>) => all.filter((url) => url in this.sizes && !this.early.has(url)).map((url) => {
      this.expected += this.sizes[url]!;
      const pending = inTurn(url, before);
      pending.catch(() => {}); // whoever asks for it gets the error
      this.early.set(url, pending);
      return pending;
    });
    start(urls.filter(later), Promise.allSettled(start(urls.filter((url) => !later(url)))));
  }
  /** Files fetched ahead that nobody asked for. They cost the player time. Also lets go of them. */
  unclaimed(): string[] {
    const left = [...this.early.keys()];
    this.early.clear();
    return left;
  }

  async get(url: string, group: LoadGroup): Promise<ArrayBuffer> {
    const early = this.early.get(url);
    if (early) {
      this.early.delete(url);
      return early;
    }
    if (group === 'first') return this.fetch(url, group);
    if (this.streaming >= AT_ONCE) await new Promise<void>((go) => this.line.push(go));
    this.streaming++;
    try {
      return await this.fetch(url, group);
    } finally {
      this.streaming--;
      this.line.shift()?.();
    }
  }

  private async fetch(url: string, group: LoadGroup, expected = false): Promise<ArrayBuffer> {
    const size = this.sizes[url] ?? 0;
    const first = group === 'first';
    if (first && !expected) this.expected += size;
    // Also a small packed one is opened by the worker while she flies: opening costs the page a few milliseconds.
    const { data, bytes } = !first && (size > LARGE || mayBePacked(url)) ? await this.beside(url) : await this.here(url, first, size);
    if (!this.files.has(url)) this.files.set(url, { url, group, bytes, at: performance.now() / 1000 });
    return data;
  }

  private async here(url: string, first: boolean, size: number): Promise<Came> {
    const response = await fetch(new URL(url, document.baseURI), { priority: first ? 'high' : 'low' });
    check(url, response.status, response.ok, response.headers.get('content-type'));
    const plain = first && size > LARGE && response.body;
    const data = plain ? await this.read(plain, size) : await response.arrayBuffer(), bytes = data.byteLength;
    if (first && !plain) this.count(bytes);
    return { data: await unpack(data), bytes };
  }

  /** Large files of the run are taken in by a worker: the last piece of a 14 MB texture held the page for 13 to 17 ms. */
  private async beside(url: string): Promise<Came> {
    const helper = this.helper ??= help();
    const answer = await helper.ask({ id: this.asked++, url: new URL(url, document.baseURI).href });
    if (!answer || answer.error !== undefined) return this.here(url, false, 0); // no connection, or no worker: once more the plain way
    check(url, answer.status, answer.status === 200, answer.type);
    return { data: answer.data!, bytes: answer.bytes ?? answer.data!.byteLength };
  }

  /** Large files report progress on the way. */
  private async read(body: ReadableStream<Uint8Array>, size: number): Promise<ArrayBuffer> {
    const reader = body.getReader();
    let out = new Uint8Array(size);
    let at = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (at + value.length > out.length) {
        const larger = new Uint8Array(Math.max(out.length * 2, at + value.length));
        larger.set(out.subarray(0, at));
        out = larger;
      }
      out.set(value, at);
      at += value.length;
      this.count(value.length);
    }
    return at === out.length ? out.buffer : out.buffer.slice(0, at);
  }
  private count(bytes: number): void {
    this.received += bytes;
    this.onProgress?.(this.received, Math.max(this.expected, this.received));
  }

  total(group: LoadGroup): { files: number; bytes: number } {
    let files = 0, bytes = 0;
    for (const f of this.files.values()) if (f.group === group) { files++; bytes += f.bytes; }
    return { files, bytes };
  }
}
const sizesOfPublic = sizes;

/** Many static hosts, and the dev server, answer a missing file with the start page. */
function check(url: string, status: number, ok: boolean, type: string | null): void {
  if (!ok || (type?.includes('text/html') && !url.endsWith('.html'))) throw new Error(`${url}: not found (${status})`);
}

const SILENT = 8, STEP_MS = 250; // two seconds, in steps: a page that stood still first reads the word that already lies there

/**
 * The worker, and what to do without it. While it has work it says twice a second that it is there, however slow the connection is.
 * Silent for two seconds, or in error, it is given up for good: the page fetches everything itself, so no file is waited for in vain.
 */
interface Helper { ask(wanted: Wanted): Promise<Fetched | null> }
function help(): Helper {
  const waiting = new Map<number, (answer: Fetched | null) => void>();
  let gone = false, silent = 0, watch: ReturnType<typeof setInterval> | undefined;
  const rest = () => { clearInterval(watch); watch = undefined; };
  const worker = new Worker(new URL('./fetch-worker.ts', import.meta.url), { type: 'module' });
  const giveUp = (why: string) => {
    if (gone) return;
    gone = true;
    rest();
    worker.terminate();
    console.warn(`[core] the worker that fetches large files ${why}: the page fetches them itself`);
    for (const answer of waiting.values()) answer(null);
    waiting.clear();
  };
  worker.onerror = () => giveUp('is in error');
  worker.onmessage = ({ data }: MessageEvent<Fetched | 'here'>) => {
    silent = 0;
    if (data === 'here') return;
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
    if (waiting.size === 0) rest();
  };
  return {
    ask: (wanted) => gone ? Promise.resolve(null) : new Promise((resolve) => {
      if (waiting.size === 0) silent = 0;
      waiting.set(wanted.id, resolve);
      watch ??= setInterval(() => { if (++silent > SILENT) giveUp('does not answer'); }, STEP_MS);
      worker.postMessage(wanted);
    }),
  };
}
