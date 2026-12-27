import { Group, Object3D } from 'three';
import type { StreetPiece } from '../contracts';
import type { Slot } from './modules';
import { restsInside } from './three-inside';

/** In their pieces nothing moves by itself: it is only shown and hidden, or its instances get other places. */
const AT_REST: ReadonlySet<string> = new Set(['street', 'objects']);

interface Dressed { slot: Slot; root: Group; object: Object3D | null; state: 'waiting' | 'preparing' | 'ready' | 'failed'; dead: boolean }
interface Live { spec: StreetPiece; key: string; parts: Dressed[] }

/**
 * three remembers every object it has drawn, once for each pass, until the object says that it is gone. Without this every piece
 * of road she has passed stays in memory. A module may hand the same object out again: three then starts anew with it.
 */
const forget = (object: Object3D) => object.traverse((o) => (o as unknown as { dispatchEvent(e: { type: 'dispose' }): void }).dispatchEvent({ type: 'dispose' }));

/** Same key, same looks. What hangs in it counts too: a forced hazard or an empty street has the same id and seed (found by S3 and S5). */
const keyOf = (spec: StreetPiece) => [spec.id, spec.seed, spec.block ?? spec.crossing, spec.startDistance, spec.length,
  ...spec.hazards.map((h) => `${h.kind} ${h.at} ${h.x} ${h.y} ${h.side} ${h.travel} ${h.period} ${h.phase} ${h.size}`),
  ...spec.deliveries.map((d) => `d ${d.id} ${d.at} ${d.hatch.name}`), ...spec.helpers.map((d) => `h ${d.id}`), spec.tokens.length].join('|');

/**
 * Dresses the chunks the track publishes and removes them when it drops them.
 * `prepare` and `release` are always paired, and never overlap for one chunk id in one module.
 */
export class ChunkLifetime {
  private readonly live = new Map<number, Live>();
  private readonly busy = new Map<string, Promise<void>>(); // module|id
  private readonly parents = new Map<Slot, Group>();
  /** How long each part holds up the page in one go when it dresses a piece of road, ms. Over 8 it costs a picture. */
  readonly standstill: Record<string, { pieces: number; mean: number; worst: number; at: string }> = {};
  private preparing = 0;
  private finished = 0;

  constructor(
    private readonly slots: ReadonlyArray<Slot>,
    /** Builds pipelines before an object is shown. */
    private readonly compile: (object: Object3D) => Promise<void>,
    private readonly fail: (slot: Slot, phase: string, error: unknown) => void,
  ) {
    for (const slot of slots) {
      const parent = new Group();
      parent.name = 'chunks';
      slot.ctx.world.add(parent);
      this.parents.set(slot, parent);
    }
  }

  /** Follows the published list. While playing it starts at most `budget` prepare calls, nearest chunk first. */
  sync(chunks: ReadonlyArray<StreetPiece>, budget: number): void {
    for (const [id, live] of this.live) {
      let keep = false;
      for (let i = 0; i < chunks.length; i++) {
        const spec = chunks[i]!;
        if (spec.id === id) keep = spec === live.spec || keyOf(spec) === live.key;
      }
      if (!keep) this.drop(id, live);
    }
    for (let i = 0; i < chunks.length; i++) {
      const spec = chunks[i]!;
      let live = this.live.get(spec.id);
      if (!live) {
        live = { spec, key: keyOf(spec), parts: this.slots.map((slot) => ({ slot, root: new Group(), object: null, state: 'waiting', dead: false })) };
        this.live.set(spec.id, live);
        for (const part of live.parts) {
          part.root.name = `chunk ${spec.id}`;
          part.root.userData['module'] = part.slot.key;
          part.root.matrixAutoUpdate = false;
        }
      }
      live.spec = spec;
      for (let p = 0; p < live.parts.length; p++) {
        const part = live.parts[p]!;
        if (part.state === 'waiting' && budget > 0) {
          budget--;
          this.prepare(part, spec);
        }
        // The track moves `entry` when the origin shifts.
        if (!part.root.matrix.equals(spec.entry)) {
          part.root.matrix.copy(spec.entry);
          part.root.matrixWorldNeedsUpdate = true;
        }
      }
    }
  }

  /**
   * Dresses everything again, after the tier has changed. `passed` are pieces she has left behind and will come back to with the next
   * run: they are dressed once as well and taken away again, so that their shaders are there.
   */
  async rebuild(chunks: ReadonlyArray<StreetPiece>, passed: ReadonlyArray<StreetPiece> = []): Promise<void> {
    for (const [id, live] of this.live) this.drop(id, live);
    const gone = passed.filter((p) => !chunks.some((c) => c.id === p.id));
    this.sync([...chunks, ...gone], Infinity);
    await this.settled();
    this.sync(chunks, 0);
  }

  /** Resolves when nothing is being prepared, or when not one part has been finished for `patience` milliseconds. Then it names what is still open. */
  async settled(patience = 0): Promise<string[]> {
    while (this.busy.size > 0) {
      const all = Promise.all(this.busy.values()), { finished } = this;
      if (patience === 0) {
        await all;
        continue;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = await Promise.race([all.then(() => false), new Promise<boolean>((done) => { timer = setTimeout(() => done(true), patience); })]);
      clearTimeout(timer);
      if (late && finished === this.finished) return [...this.busy.keys()];
    }
    return [];
  }
  get pending(): number {
    return this.preparing;
  }

  private prepare(part: Dressed, spec: StreetPiece): void {
    part.state = 'preparing';
    this.preparing++;
    const lock = `${part.slot.key}|${spec.id}`;
    const before = this.busy.get(lock);
    const work = (async () => {
      if (before) await before;
      if (part.dead) return;
      try {
        const begun = performance.now(), coming = part.slot.dresser!.prepare(spec), took = performance.now() - begun;
        const told = this.standstill[part.slot.key] ??= { pieces: 0, mean: 0, worst: 0, at: '' };
        told.mean += (took - told.mean) / ++told.pieces;
        if (took > told.worst) { told.worst = took; told.at = `piece ${spec.id}, ${spec.block ?? spec.crossing}`; }
        const object = await coming;
        part.object = object;
        if (!part.dead) {
          part.root.add(object);
          if (AT_REST.has(part.slot.key)) restsInside(part.root);
          await this.compile(part.root);
        }
        if (part.dead) {
          part.root.remove(object);
          forget(object);
          part.slot.dresser!.release(spec.id);
          return;
        }
        this.parents.get(part.slot)!.add(part.root);
        part.root.matrixWorldNeedsUpdate = true;
        part.state = 'ready';
      } catch (error) {
        part.state = 'failed';
        this.fail(part.slot, `prepare chunk ${spec.id}`, error);
      }
    })().finally(() => {
      this.preparing--;
      this.finished++;
      if (this.busy.get(lock) === work) this.busy.delete(lock);
    });
    this.busy.set(lock, work);
  }

  private drop(id: number, live: Live): void {
    this.live.delete(id);
    for (const part of live.parts) {
      part.dead = true;
      if (part.state !== 'ready') continue; // a prepare in flight releases itself
      part.root.removeFromParent();
      if (part.object) {
        part.root.remove(part.object);
        forget(part.object);
      }
      try {
        part.slot.dresser!.release(id);
      } catch (error) {
        this.fail(part.slot, `release chunk ${id}`, error);
      }
    }
  }
}
