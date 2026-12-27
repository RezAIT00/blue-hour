/**
 * The game without a picture, for tests and for the checker of the streets: the same rules, street and body as in the browser, stepped as the engine does it.
 * The parts of others are handed in, so that nothing here knows whose they are. Owner: O5.
 */
import { Matrix4, Object3D, Quaternion, Texture, Vector3 } from 'three';
import type { AssetLoader, CourierModule, EventBus, ForcedState, GameContext, GameEvents, GameRules, HazardKind, HazardModel, InputState, StreetModule, WorldModule } from '../contracts';

export interface Parts {
  readonly game: GameRules;
  readonly courier: CourierModule;
  readonly street: StreetModule;
  readonly worlds: ReadonlyArray<WorldModule>;
  /** The seeded chance of the engine (`RandomStreams` of the core). Without it every draw is one half: her small movements are others then, and with them the millimetre she touches something at. */
  readonly chance?: { readonly next: (stream: string) => number; reset(seed: number): void };
}
class Bus implements EventBus {
  private readonly list = new Map<string, Array<(e: never) => void>>();
  readonly log: Array<{ time: number; type: keyof GameEvents; data: Record<string, unknown> }> = [];
  time = 0;
  keep = true;
  on<K extends keyof GameEvents>(type: K, fn: (e: GameEvents[K]) => void): () => void {
    const all = this.list.get(type) ?? [];
    all.push(fn as (e: never) => void);
    this.list.set(type, all);
    return () => { all.splice(all.indexOf(fn as (e: never) => void), 1); };
  }
  emit<K extends keyof GameEvents>(type: K, e: GameEvents[K]): void {
    if (this.keep) {
      const data: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(e)) data[k] = v instanceof Vector3 ? { x: v.x, y: v.y, z: v.z } : v;
      this.log.push({ time: this.time, type, data });
    }
    for (const fn of this.list.get(type) ?? []) (fn as (e: GameEvents[K]) => void)(e);
  }
}

/** Shapes are read from the disk (from the project's folder), pictures and models are empty: whoever only needs them for the picture gets nothing. */
async function read(url: string): Promise<ArrayBuffer> {
  const node = 'node:fs/promises', { readFile } = await import(/* @vite-ignore */ node) as { readFile(file: string): Promise<Uint8Array> }, data = await readFile(`public/${url}`).catch(() => new Uint8Array(0));
  return new Uint8Array(data).buffer;
}
const NOTHING: AssetLoader = {
  gltf: async () => ({ scene: new Object3D(), animations: [] }), texture: async () => new Texture(), buffer: read, json: async <T>() => ({}) as T,
};
const STEP = 1 / 120, SHIFT = 400, GRID = 40;
export class House {
  readonly events = new Bus();
  readonly input: { -readonly [K in keyof InputState]: InputState[K] } = { burn: false, confirm: false, pause: false };
  readonly forced: { -readonly [K in keyof ForcedState]: ForcedState[K] } = { night: null, rain: null, mode: null, block: null, hazard: null, altitude: null, empty: false };
  readonly ctx: GameContext;
  frame = 0;
  time = 0;
  private readonly shift = new Vector3();

  constructor(readonly parts: Parts) {
    const { game, courier, street, worlds, chance } = parts, hazards = new Map<HazardKind, HazardModel>();
    for (const w of worlds) for (const h of w.hazards ?? []) hazards.set(h.kind, h);
    this.ctx = {
      quality: 'high', random: chance ? chance.next : () => 0.5, events: this.events, input: this.input, interpolated: { position: new Vector3(), orientation: new Quaternion(), distance: 0 }, forced: this.forced,
      courier: game.courier, courierVisual: courier.visual, run: game.run, pieces: game.pieces, layout: street.layout, street: street.query, hazards,
      materials: { get: () => ({}) }, light: {}, assets: NOTHING, world: new Object3D(), scene: new Object3D(), originOffset: new Vector3(),
    } as unknown as GameContext;
  }
  async init(): Promise<this> {
    await this.parts.street.init(this.ctx);
    // She wants her model here and there is none. What she needs to move she has set up before she asks for it.
    await this.parts.courier.init(this.ctx).catch(() => {});
    await this.parts.game.init(this.ctx);
    return this;
  }
  start(seed: number): void {
    this.frame = this.time = this.events.time = 0;
    this.events.log.length = 0;
    this.input.burn = false;
    this.parts.chance?.reset(seed);
    this.events.emit('runReset', { seed });
    this.events.emit('runStarted', { seed });
  }
  step(burn: boolean): void {
    this.frame++;
    this.events.time = this.time = this.frame * STEP;
    this.input.burn = burn;
    const f = { dt: STEP, renderDt: STEP, time: this.time, frame: this.frame, alpha: 0 }, { game, courier } = this.parts;
    game.simulate!(this.ctx, f);
    courier.simulate?.(this.ctx, f);
    const p = game.courier.position;
    if (p.lengthSq() < SHIFT * SHIFT) return;
    this.shift.set(-Math.round(p.x / GRID) * GRID, -Math.round(p.y / GRID) * GRID, -Math.round(p.z / GRID) * GRID);
    p.add(this.shift);
    for (const { entry } of this.ctx.pieces) (entry as Matrix4).premultiply(new Matrix4().makeTranslation(this.shift));
    this.events.emit('originShifted', { offset: this.shift });
  }
  bot(skill = 1): boolean {
    return this.parts.game.pilot!.sample(this.ctx, this.time, skill);
  }
}
