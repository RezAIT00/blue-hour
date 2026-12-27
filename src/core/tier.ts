import type { Quality } from '../contracts';

/**
 * Which quality a stranger starts with. Nobody can ask a browser how fast its graphics card is, so the card draws something like a
 * stone wall for an eighth of a second and is held against the card the budgets were measured on (RTX 4070 Ti).
 */

/**
 * Milliseconds one picture keeps the reference card at work, 1920x1080: all passes together, 95 % of a flight (O2, 27 Dec 05:40: high 3.3, dear
 * moments 4.8, medium 3.3, low 1.6), with something to spare. Without the pauses in which the card waits for the processor: a slower card has none.
 */
export const COST: Record<Quality, number> = { low: 1.8, medium: 3.4, high: 4.8, ultra: 6.4 };
/** Milliseconds the reference card needs for one pass of the test: 0.61 to 0.80 in four starts on 25 Dec, 0.94 with two other jobs drawing. */
export const REFERENCE = 0.7;
/** How many pixels of the screen a tier draws for each pixel of the page, at most. */
export const SHARPEST: Record<Quality, number> = { low: 1, medium: 1, high: 1.5, ultra: 2 };
/** Of the 16.7 ms of a picture at 60 a second the card may use this much. The rest is for the browser and for worse moments than the test. */
const ROOM = 12;

/** Milliseconds one round of `timeProcessor` takes on the processor the budgets were measured on (Chrome, 27 Dec: 1.9; braked 1.5, 2 and 3 times 4.0, 5.8 and 9). */
export const PROCESSOR = 2;
/**
 * So many times slower a processor may be. High and Medium ask it for 3.6 ms in the middle and 5.5 in worse moments, and a slow one also has to
 * do everything else of the page. Low asks for two thirds of that, so beyond it Low is the smoother game (S5, 27 Dec: at three times slower
 * half of High's pictures came late, on Low one in ten).
 */
const SLOWEST = 2.2;

/** Ultra is never chosen for anybody: it costs half as much again and few see the difference. */
export function tierFor(passMs: number, width: number, height: number, ratio: number, roundMs = PROCESSOR): Quality {
  if (roundMs > PROCESSOR * SLOWEST) return 'low';
  for (const q of ['high', 'medium'] as const) {
    const pixels = width * height * Math.min(ratio, SHARPEST[q]) ** 2;
    if (COST[q] * (passMs / REFERENCE) * (pixels / (1920 * 1080)) < ROOM) return q;
  }
  return 'low';
}

/**
 * How fast is one thread of this processor? The same kind of work as a picture: things that hang in each other, their matrices, notes about them
 * in maps. The quickest of many rounds, so that a page that is loading does not count against it.
 */
export function timeProcessor(now: () => number = () => performance.now()): number {
  const things = Array.from({ length: 500 }, (_, i) => ({ at: Float64Array.from({ length: 16 }, (__, k) => Math.sin(i + k)), to: new Float64Array(16), seen: 0 }));
  const notes = new WeakMap<object, { count: number; far: number }>(things.map((t) => [t, { count: 0, far: 0 }]));
  let best = Infinity;
  for (let round = 0, begun = now(); round < 6 || (now() - begun < 40 && round < 30); round++) {
    const start = now();
    for (let turn = 0; turn < 96; turn++) {
      let { to: above } = things[things.length - 1]!;
      for (const thing of things) {
        const { at, to } = thing;
        for (let c = 0; c < 16; c += 4) for (let l = 0; l < 4; l++) to[c + l] = (above[l]! * at[c]! + above[l + 4]! * at[c + 1]! + above[l + 8]! * at[c + 2]! + above[l + 12]! * at[c + 3]!) * 0.5 + at[c + l]! * 0.5;
        const note = notes.get(thing)!;
        note.count++;
        note.far = Math.hypot(to[12]!, to[13]!, to[14]!);
        thing.seen = note.far > 1 ? note.count : 0;
        above = to;
      }
    }
    best = Math.min(best, now() - start);
  }
  return best;
}

const WGSL = /* wgsl */ `
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;
@vertex fn corner(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0, 1);
}
@fragment fn wall(@builtin(position) at: vec4f) -> @location(0) vec4f {
  var p = at.xy / 700.0;
  var sum = vec4f(0);
  for (var i = 0; i < 12; i++) {
    let c = textureSampleLevel(picture, smooth_, p, f32(i % 3));
    p = p * 1.37 + c.xy * 0.13;
    for (var k = 0; k < 6; k++) { sum = sum * 0.97 + sin(c * (f32(k) + 1.7) + sum.yzwx) * 0.21; }
  }
  return sum;
}`;

/** Milliseconds for one full picture of 1920x1080 of the test. The quickest of many, so a busy page does not count against the card. */
export async function timeCard(device: GPUDevice): Promise<number> {
  const side = 1024, bytes = new Uint8Array(side * side * 4);
  for (let i = 0, x = 1; i < bytes.length; i++) bytes[i] = (x = (x * 48271) % 2147483647) >> 8; // flat colour would be read faster than any stone
  const picture = device.createTexture({ size: [side, side], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST, mipLevelCount: 3 });
  for (let level = 0; level < 3; level++) device.queue.writeTexture({ texture: picture, mipLevel: level }, bytes, { bytesPerRow: (side >> level) * 4 }, [side >> level, side >> level]);
  const target = device.createTexture({ size: [1920, 1080], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT }), view = target.createView();
  try {
    const module = device.createShaderModule({ code: WGSL });
    const pipeline = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: 'rgba16float' }] } });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: picture.createView() }, { binding: 1, resource: device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' }) }] });
    const draw = async (passes: number): Promise<number> => {
      const encoder = device.createCommandEncoder();
      for (let i = 0; i < passes; i++) {
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.draw(3);
        pass.end();
      }
      const start = performance.now();
      device.queue.submit([encoder.finish()]);
      await device.queue.onSubmittedWorkDone();
      return performance.now() - start;
    };
    await draw(1);
    // A card that has slept needs some tens of milliseconds to reach its speed.
    let passes = 1, best = Infinity;
    for (const began = performance.now(); performance.now() - began < 125;) {
      const ms = await draw(passes);
      best = Math.min(best, ms / passes);
      if (ms < 12) passes *= 2;
    }
    return best;
  } finally {
    picture.destroy();
    target.destroy();
  }
}

/** Shares of a tier's own size of the picture. The filter over time puts the finished picture together again at full size. */
export const FINE = [1, 0.88, 0.78, 0.69, 0.6] as const;
/** Where to begin on a card that needs `passMs` for the test. */
export function fineFor(q: Quality, passMs: number, width: number, height: number, ratio: number): number {
  const ms = COST[q] * (passMs / REFERENCE) * ((width * height * Math.min(ratio, SHARPEST[q]) ** 2) / (1920 * 1080));
  const i = FINE.findIndex((share) => ms * share * share < ROOM);
  return i < 0 ? FINE.length - 1 : i;
}
/**
 * Holds 60 pictures a second on a card that is a little too slow for its tier: the scene is drawn with fewer dots, the finished picture
 * keeps its size. Down within a second, up only between two runs, so that it never goes to and fro before the player's eyes.
 */
export class Fineness {
  private readonly between: number[] = [];
  private readonly card: number[] = [];
  private readonly cpu: number[] = [];
  /** `last`: the coarsest it may take by itself. After that comes the next tier. */
  constructor(public at = 0, public last: number = FINE.length - 1) {}
  get share(): number { return FINE[this.at]!; }
  /** `card`: milliseconds from handing over a picture until the card was done with it, 0 where nobody can know (WebGL). Answers what has changed: 'spent' when it is at its end and that is not enough. */
  add(between: number, card: number, cpu: number, calm: boolean): 'coarser' | 'finer' | 'spent' | null {
    if (between > 500) return null; // the tab was away
    this.between.push(between);
    // Up to four pictures wait in line for a card that is behind, and `card` counts the wait. It cannot work on one for longer than from one to the next.
    this.card.push(Math.min(card, between));
    this.cpu.push(cpu);
    if (this.between.length < 40) return null;
    const ms = middle(this.between), busy = middle(this.card), own = middle(this.cpu), now = this.share;
    this.clear();
    // Slow because of the card, not because of the processor or a browser that saves power.
    if (ms > 18.5 && (busy > 0 ? busy > 13 : own < ms * 0.6 && ms < 200)) {
      if (this.at >= this.last) return 'spent';
      const need = 13.5 / (busy > 0 ? busy : ms), next = FINE.findIndex((s, i) => i > this.at && (s / now) ** 2 <= need);
      // Two steps at most, then it looks again: what it knows of the card is a guess that is rather too high.
      this.at = Math.min(next < 0 ? this.last : next, this.at + 2, this.last);
      return 'coarser';
    }
    if (calm && this.at > 0 && busy > 0 && ms < 17.5 && busy * (FINE[this.at - 1]! / now) ** 2 < 10.5) {
      this.at--;
      return 'finer';
    }
    return null;
  }
  clear(): void { this.between.length = this.card.length = this.cpu.length = 0; }
}

const PICTURES = 180;
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
/**
 * The test can be wrong: a hot laptop, a slow processor, another game behind this one. So the first pictures are watched too.
 * `add` answers 'later' when a lower tier should come at the next pause, 'now' when this cannot be played.
 */
export class Pace {
  private readonly between: number[] = [];
  private readonly work: number[] = [];
  private readonly own: number[] = [];
  /**
   * `between`: from picture to picture. `work`: what the processor or the card needed, whichever was longer. A browser that saves power shows 30 a second
   * with little work: that is not slow. `cpu`: the processor alone. When that is what holds the game up, only Low helps: 'lean'.
   */
  add(between: number, work: number, cpu = 0): 'later' | 'now' | 'lean' | null {
    if (between > 500) return null; // the tab was away
    this.between.push(between);
    this.work.push(work);
    this.own.push(cpu);
    if (this.between.length < PICTURES) return null;
    const ms = middle(this.between), busy = middle(this.work), own = middle(this.own);
    this.clear();
    if (ms > 18.5 && ms <= 50 && own > 11) return 'lean';
    return ms > 24 && busy > 18 ? (ms > 50 ? 'now' : 'later') : null;
  }
  clear(): void {
    this.between.length = this.work.length = this.own.length = 0;
  }
}
export const lower = (q: Quality): Quality => (q === 'ultra' ? 'high' : q === 'high' ? 'medium' : 'low');
