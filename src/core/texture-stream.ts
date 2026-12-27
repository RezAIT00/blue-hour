import type { BufferGeometry, Mesh, Object3D, Texture } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { type BufferWrite, clampSharpness, gpuDevice, gpuTexture, rebind, roomForGeometry, swapGpu } from './three-inside';

interface Level { data: Uint8Array; width: number; height: number }
interface Job { texture: Texture; levels: Level[]; level: number; row: number; done: () => void; failed: (e: unknown) => void }
interface Geometry { writes: BufferWrite[]; done: number; ready: () => void }
interface Fade { texture: Texture; from: number; seconds: number; shown: number }

const BYTES_PER_SECOND = 42e6; // 0.67 MB in a picture of 1/60 s
const ALL_TOGETHER = 0.95 * 1048576; // at most 1 MB goes to the card in one picture, with everything that moves (CONTRACT 3)
const AT_LEAST = 65536; // so that a road that is needed still arrives
const NOTHING_DRAWN_MS = 300;
const FADE_SECONDS = 0.6;
const FADE_STEPS = 8; // for each doubling of size

/** Puts textures on the graphics card a strip at a time, and exchanges a small one for a large one so that nobody sees it happen. */
export class TextureStream {
  /** While loading, and while a tool waits, everything goes at once and nothing fades. */
  hurry = true;
  /** What everybody else sent with the last picture, bytes. The strips get what is left. */
  others = 0;
  /** What the last `pump` sent. */
  sent = 0;
  /** Longest single `pump`, for the self-test. */
  worstMs = 0;
  /** After an exchange: recorded bundles hold the old binding. */
  private readonly jobs: Job[] = [];
  private readonly shapes: Geometry[] = [];
  private readonly known = new WeakMap<BufferGeometry, Promise<void>>();
  private drawn = 0; // when a picture last moved them on
  private watching = false;
  private readonly fades: Fade[] = [];
  private readonly device: GPUDevice | null;

  constructor(private readonly renderer: WebGPURenderer) {
    this.device = gpuDevice(renderer);
    clampSharpness(renderer, (t) => this.fades.find((f) => f.texture === t)?.shown ?? 0);
  }
  /** Exchanging works on WebGPU only. The WebGL2 tiers keep what they loaded. */
  get canExchange(): boolean {
    return this.device !== null;
  }
  get busy(): boolean {
    return this.jobs.length > 0 || this.shapes.length > 0 || this.fades.length > 0;
  }

  /** Resolves when every level is on the card. */
  async upload(texture: Texture): Promise<void> {
    const levels = (texture.mipmaps ?? []) as unknown as Level[];
    const compressed = (texture as { isCompressedTexture?: boolean }).isCompressedTexture === true;
    if (!this.device || !compressed || !levels.length || this.hurry) {
      this.renderer.initTexture(texture);
      return;
    }
    // Without data three only makes room for it.
    texture.source.dataReady = false;
    this.renderer.initTexture(texture);
    texture.source.dataReady = true;
    await new Promise<void>((done, failed) => {
      this.jobs.push({ texture, levels, level: 0, row: 0, done, failed });
      this.watch();
    });
  }
  /** The corners of everything under `root`, strip by strip. Resolves when it may be drawn. */
  async geometry(root: Object3D): Promise<void> {
    if (!this.device || this.hurry) return; // three does it with the first picture, that nobody sees
    const all: Array<Promise<void>> = [];
    root.traverse((o) => {
      const { geometry } = o as Mesh;
      if (!geometry?.attributes) return;
      let there = this.known.get(geometry);
      if (!there) {
        const writes = roomForGeometry(this.renderer, geometry);
        there = writes.length ? new Promise<void>((ready) => { this.shapes.push({ writes, done: 0, ready }); }) : Promise.resolve();
        this.known.set(geometry, there);
      }
      all.push(there);
    });
    if (this.shapes.length) this.watch();
    await Promise.all(all);
  }
  /** Uploads move on with the frames. When nothing is drawn, as in a hidden tab or while a tool waits, they move on by themselves. */
  private watch(): void {
    if (this.watching) return;
    this.watching = true;
    const look = () => {
      if (performance.now() - this.drawn > NOTHING_DRAWN_MS) this.move(1); // sooner, and a slow picture would get two strips
      this.watching = this.jobs.length > 0 || this.shapes.length > 0;
      if (this.watching) setTimeout(look, 30);
    };
    setTimeout(look, 60);
  }

  /** `small` keeps its identity and gets the contents of `large`, which is used up. Sharpness fades in. */
  exchange(small: Texture, large: Texture): void {
    const before = gpuTexture(this.renderer, small).texture!.width;
    swapGpu(this.renderer, small, large);
    const from = Math.log2(gpuTexture(this.renderer, small).texture!.width / before);
    const running = this.fades.findIndex((f) => f.texture === small);
    if (running >= 0) this.fades.splice(running, 1);
    if (from > 0 && !this.hurry) this.fades.push({ texture: small, from, seconds: 0, shown: from });
    large.dispose(); // now holds the old contents. Work already handed to the card keeps them alive
  }

  /** Once a frame. */
  pump(seconds: number): void {
    this.drawn = performance.now();
    this.move(seconds);
  }
  private move(seconds: number): void {
    this.sent = 0;
    if (!this.busy) return;
    const start = performance.now();
    const room = this.hurry ? Infinity : Math.min(Math.max(1 / 240, Math.min(seconds, 1 / 60)) * BYTES_PER_SECOND, Math.max(AT_LEAST, ALL_TOGETHER - this.others * 1.15));
    let budget = room;
    while (this.shapes.length && budget > 0) budget -= this.corners(this.shapes[0]!, budget);
    while (this.jobs.length && budget > 0) budget -= this.strip(this.jobs[0]!, budget);
    this.sent = this.hurry ? 0 : room - budget;
    for (let i = this.fades.length - 1; i >= 0; i--) {
      const fade = this.fades[i]!;
      fade.seconds += seconds;
      const left = this.hurry ? 0 : fade.from * (1 - fade.seconds / FADE_SECONDS);
      const shown = Math.max(0, Math.ceil(left * FADE_STEPS) / FADE_STEPS);
      if (shown === fade.shown) continue;
      fade.shown = shown;
      if (shown === 0) this.fades.splice(i, 1);
      rebind(this.renderer, fade.texture);
    }
    this.worstMs = Math.max(this.worstMs, performance.now() - start);
  }

  private corners(job: Geometry, budget: number): number {
    const { buffer, at, bytes } = job.writes[0]!, size = Math.min(bytes.byteLength - job.done, Math.max(4096, Math.floor(budget / 4) * 4));
    this.device!.queue.writeBuffer(buffer, at + job.done, bytes as Uint8Array<ArrayBuffer>, job.done, size);
    job.done += size;
    if (job.done >= bytes.byteLength) {
      job.done = 0;
      job.writes.shift();
      if (!job.writes.length) {
        this.shapes.shift();
        job.ready();
      }
    }
    return size;
  }

  /** Writes part of one level and returns the bytes written. */
  private strip(job: Job, budget: number): number {
    const { data, width, height } = job.levels[job.level]!;
    const columns = Math.ceil(width / 4), rows = Math.ceil(height / 4);
    const block = data.byteLength / (columns * rows); // 8 or 16 bytes for 4x4 pixels
    let count = 0;
    try {
      const gpu = gpuTexture(this.renderer, job.texture).texture;
      if (!gpu) throw new Error(`${job.texture.name} was disposed while it was being uploaded`);
      // A card without compressed formats gets plain pixels, 64 bytes for 4x4, and those are laid out in rows of pixels.
      const plain = block > 16;
      const lines = plain ? height : rows;
      const lineBytes = data.byteLength / lines;
      count = Math.min(lines - job.row, Math.max(1, Math.floor(budget / lineBytes)));
      this.device!.queue.writeTexture(
        { texture: gpu, mipLevel: job.level, origin: [0, plain ? job.row : job.row * 4, 0] },
        data as Uint8Array<ArrayBuffer>, { offset: job.row * lineBytes, bytesPerRow: lineBytes, rowsPerImage: count },
        plain ? [width, count, 1] : [columns * 4, count * 4, 1],
      );
      job.row += count;
      if (job.row >= lines) {
        job.row = 0;
        job.level++;
      }
      if (job.level >= job.levels.length) {
        this.jobs.shift();
        job.done();
      }
      return count * lineBytes;
    } catch (error) {
      this.jobs.shift();
      job.failed(error);
      return 0;
    }
  }
}
