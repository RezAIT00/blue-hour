import { Group, type Object3D, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three';
import { GPUTimer, WebGPURenderer } from 'three/webgpu';
import type { ForcedState, GameContext, HazardKind, HazardModel, Quality, ShotSpec, StreetPiece, WorldModule } from '../contracts';
import { Assets } from './assets';
import { Bot } from './bot';
import { ChunkLifetime } from './chunks';
import { Clock, STEP } from './clock';
import { Downloads } from './downloads';
import { describe, showBadge } from './errors';
import { Events, NOT_OF_THE_FLIGHT } from './events';
import firstFiles from './first.json';
import small from 'virtual:small';
import { StateHash } from './hash';
import { emptyInput, InputRecorder, InputReplay, type MutableInput } from './input-log';
import { keepPlaces } from './keep-places';
import { GpuMemory } from './memory';
import { Meter } from './meter';
import { createModules, dresserKeys, type Fault, type ModuleKey, type Modules, ownerOf, type Slot } from './modules';
import { oneList, type OneList } from './one-list';
import { Pauses } from './pauses';
import { RandomStreams } from './random';
import { placeShotCamera, shots } from './shots';
import { Settled } from './settled';
import { BESIDE, type Build, type Builder, compileInPieces, giveBackOnlyWhatIsThere, gpuDevice, isPass, keepShaders, mirrorApart, onlyWhatMoved, type Pieces, rememberAcrossShifts, setShaderTime, shareWithAllStages, uploadOnlyChanges, watchBuilds } from './three-inside';
import { FINE, Fineness, fineFor, lower, Pace, timeCard, timeProcessor, tierFor } from './tier';
import { Uploads } from './uploads';

const SHIFT_EVERY = 400; // D10
const SHIFT_GRID = 40;
const FAULT_LIMIT = 3;
const HITCH_MS = 25;
const CALM_AFTER = 5; // seconds of a run
const OPEN_MS = 10_000; // a restart waits so long for a part of the road while no other is finished
const TRIES = 40; // pictures until every shader must be there
const HIDDEN_MS = 90; // making new objects in one picture that nobody sees
const IDLE = emptyInput();

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  quality: Quality;
  forceWebGL: boolean;
  seed: number;
  /** What tools set from the start (page options ?block= ?night= ?rain=). */
  forced?: Partial<ForcedState>;
  /** Show module faults on screen and time every module. */
  debug: boolean;
  /** 'auto': the game draws coarser by itself to hold 60 pictures a second. A number: always this share of the tier's size. */
  fineness?: 'auto' | number;
  onStatus: (text: string, share: number) => void;
  /** The graphics card is gone, and with it everything on it. Nothing is drawn any more. */
  onLost: (quality: Quality) => void;
  /** This browser changes the tier only with a fresh page. */
}
const rank = (q: Quality): number => ['low', 'medium', 'high', 'ultra'].indexOf(q);
interface Photo { left: number; share: number; promise: Promise<Blob>; resolve(b: Blob): void; reject(e: Error): void }
/** Presses keys, given the seconds since the start of the run. */
export interface Player { sample(ctx: GameContext, time: number, out: MutableInput): void }
export interface Hitch { frame: number; time: number; ms: number; cpuMs: number; worst: string; worstMs: number }

/** Is there anything in it to build a shader for? Landscape and plants hand out empty groups, and asking three for one costs 2 ms. */
const isDrawn = (o: Object3D): boolean => 'geometry' in o || o.children.some(isDrawn);

export class Engine {
  readonly events = new Events();
  readonly clock = new Clock();
  readonly random = new RandomStreams();
  readonly bot = new Bot();
  /** Makes a player that plans each run. It takes the bot's place, for tests that must last. */
  planner: ((seed: number) => Player) | null = null;
  private player: Player | null = null;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(50, 16 / 9, 0.05, 20000);
  readonly faults: Fault[] = [];
  readonly hitches: Hitch[] = [];
  readonly latePipelines: string[] = [];
  readonly intervalMs = new Meter();
  readonly cpuMs = new Meter();
  readonly gpuMs = new Meter();
  readonly restartMs: number[] = [];
  /** Where the time of the last start of a run went, in milliseconds. */
  readonly restartParts = { reset: 0, chunks: 0, picture: 0 };
  /** The longest one since the last look, and the parts of the road it had to wait for. */
  restartWorst = { took: 0, reset: 0, chunks: 0, picture: 0, waited: 0 };
  readonly input = emptyInput();
  readonly forced: Mutable<ForcedState> = { night: null, rain: null, mode: null, block: null, hazard: null, altitude: null, empty: false, turbine: null, finish: null, jacket: null, helper: null };
  readonly recorder = new InputRecorder();

  modules!: Modules;
  slots!: Slot[];
  ctx!: GameContext;
  assets!: Assets;
  chunks!: ChunkLifetime;
  /** What goes to the card in each picture. Only on WebGPU. */
  uploads: Uploads | null = null;
  /** What stands still goes to the card without three's checks. `?settled=off` for a comparison. */
  settled: Settled | null = null;
  /** Only with `debug`, and only on WebGPU. */
  memory: GpuMemory | null = null;
  private inputSlot!: Slot;
  private lightSlot!: Slot;
  timeScale = 1;
  seed: number;
  /** True while a run is being set up. Nothing is simulated. */
  starting = true;
  /** A fixed camera that replaces the one of the game. */
  shot: ShotSpec | null = null;
  drawCalls = 0;
  triangles = 0;

  private readonly interpolated = { position: new Vector3(), orientation: new Quaternion(), distance: 0 };
  private readonly previous = { position: new Vector3(), orientation: new Quaternion(), distance: 0 };
  private readonly current = { position: new Vector3(), orientation: new Quaternion(), distance: 0 };
  private readonly shift = new Vector3();
  private readonly totalShift = new Vector3();
  /** How far the origin has moved since the last picture. */
  private readonly unseenShift = new Vector3();
  /** The passes of a picture in few lists (one-list.ts). */
  lists: OneList | null = null;
  /** Instanced meshes whose list was packed anew, and in how many pictures (keep-places.ts). */
  placesFound = new Map<string, number>();
  private lookAtPlaces: ReturnType<typeof keepPlaces>['look'] = () => {};
  private readonly hash = new StateHash();
  private readonly renderInfo = { dt: STEP, renderDt: 1 / 60, time: 0, frame: 0, alpha: 0 };
  private replay: InputReplay | null = null;
  private only: Set<string> | null = null;
  private readonly hidden: Object3D[] = [];
  private readonly uncovered: Object3D[] = [];
  private readonly woken: Object3D[] = [];
  private calling: Slot | null = null;
  private confirmHeld = true;
  private restartWanted = false;
  /** Back to the start line, where she waits. */
  private homeWanted = false;
  private homeHeld = false;
  /** The piece every run begins with, kept for a change of the tier while she is far beyond it. */
  private startLine: StreetPiece[] = [];
  /** The next step is the first of the run she has been waiting for. */
  private goWanted = false;
  private goAt = 0;
  /** She and the camera have leapt since the last picture, so the next one would be smeared: it is drawn twice. */
  private leapt = false;
  private ready = false;
  private timer: GPUTimer | null = null;
  private drawFailed = false;
  /** Hides these modules and does not call their `render`, to find out what they cost. */
  without: ReadonlySet<string> | null = null;
  /** Starting a run and changing the tier wait for each other. */
  private turn: Promise<unknown> = Promise.resolve();
  /** The next picture shows every object, also those out of view or still hidden, so that all of them are built. */
  private showAll = false;
  private live = false;
  /** Milliseconds each step of loading took. */
  readonly bootMs: Record<string, number> = {};
  /** Every picture drawn before the first one is shown: camera, ms of the page, ms of the card, shaders built inside it, objects left out. */
  readonly warmed: Array<[string, number, number, number, number]> = [];
  /** Every pipeline built for an object so far. */
  readonly builds: Build[] = [];
  private builder!: Builder;
  private pieces!: Pieces;
  /** Nobody sees the pictures that are drawn now: what lacks a shader is left out, all of them are built at the same time, and it is drawn again. */
  private warming = false;
  /** When the hidden picture began. */
  private hiddenFrom = 0;
  /** Shaders asked for and there, while the game loads. */
  private readonly shaders = { asked: 0, there: 0, from: 0, to: 0 };
  /** Called once, right after the next picture. */
  private readonly afterPicture: Array<() => void> = [];
  /** Long work beside the game, see pauses.ts. */
  private readonly pauses = new Pauses({ running: () => this.live && this.ready && !this.starting && !document.hidden, pictures: () => this.pictures });
  private pictures = 0;
  /** Set while nobody has chosen a quality: the game watches whether its own choice was right. */
  private pace: Pace | null = null;
  private tooMuch = false;
  private lean = false;
  private photo: Photo | null = null;
  /** Set while the game may choose how finely the card draws. */
  private fine: Fineness | null = null;
  private lastCpuMs = 0;
  /** Milliseconds from handing over a picture until the card was done with it, now and then. */
  private cardBusy = 0;
  private asking = false;
  /** What the test of the card said, 0 without it. */
  cardMs = 0;
  /** The same for one thread of the processor. */
  roundMs = 0;
  /** The game has gone down by itself. */
  onLowered: ((quality: Quality) => void) | null = null;
  /** The graphics device is gone. */
  private lost = false;

  private constructor(readonly renderer: WebGPURenderer, readonly downloads: Downloads, readonly options: EngineOptions) {
    this.seed = options.seed;
    this.events.keepLog = options.debug;
  }

  // ---------- Boot ----------

  /** `quality` null: as good as this card can. `atMost`: what an earlier visit has shown to be too much is not tried again. */
  static async boot({ quality, atMost, ...others }: Omit<EngineOptions, 'quality'> & { quality: Quality | null; atMost?: Quality | null }): Promise<Engine> {
    const options: EngineOptions = { ...others, quality: quality ?? 'low' };
    options.onStatus('Loading', 0.02);
    const downloads = new Downloads();
    // What everybody waits for goes first. A texture has a tiny one in its place until it is there (assets.ts).
    downloads.prefetch(firstFiles as string[], (url) => !options.forceWebGL && url in small);
    const renderer = new WebGPURenderer({
      canvas: options.canvas, forceWebGL: options.forceWebGL, antialias: false, alpha: false,
      reversedDepthBuffer: true, powerPreference: 'high-performance',
      requiredLimits: options.forceWebGL ? {} : await wantedLimits(),
    });
    await renderer.init();
    // Frames are numbered by the loop, so `time` in shaders follows simulated time and stills are repeatable.
    renderer.frameAutoUpdate = false;
    onlyWhatMoved();
    keepShaders(renderer);
    uploadOnlyChanges(renderer);
    shareWithAllStages(renderer);
    mirrorApart(renderer);
    giveBackOnlyWhatIsThere(renderer);
    // The driver restarted or the card ran out of memory. Nothing on the card can be saved, so the game stops. The page decides what comes next.
    renderer.onDeviceLost = (info: { message?: string; reason?: string | null }) => {
      if (info.reason === 'destroyed') return;
      engine.lost = true;
      console.error(`[core] the graphics card stopped: ${info.message || 'no reason given'}`);
      options.onLost(options.quality);
    };
    const engine = new Engine(renderer, downloads, options);
    rememberAcrossShifts(engine.unseenShift);
    const device = gpuDevice(renderer);
    if (!quality && device) {
      engine.cardMs = await timeCard(device);
      engine.roundMs = timeProcessor();
      const fits = tierFor(engine.cardMs, innerWidth, innerHeight, devicePixelRatio, engine.roundMs);
      options.quality = atMost && rank(atMost) < rank(fits) ? atMost : fits;
      engine.pace = new Pace();
    }
    // The sky is painted once and must be there at once. Every other pass comes again with the next picture.
    const patient = (scene: object, object: Object3D) => (scene === engine.scene ? engine.warming || (engine.live && engine.ready && !engine.starting) : engine.warming && isPass(object) && object.name !== 'sky');
    const room = () => !engine.warming || performance.now() - engine.hiddenFrom < HIDDEN_MS;
    engine.pieces = compileInPieces(renderer, () => engine.pauses.pause(), patient, room, (more) => engine.tellShaders(more));
    ({ found: engine.placesFound, look: engine.lookAtPlaces } = keepPlaces(renderer, engine.unseenShift));
    engine.builder = watchBuilds(renderer, engine.builds, patient);
    if (device) engine.lists = oneList(device);
    if (device) engine.uploads = new Uploads(device, () => engine.running);
    if (device && options.debug) engine.memory = new GpuMemory(device, () => engine.running);
    engine.resize();
    await engine.load();
    return engine;
  }

  private async load(): Promise<void> {
    const { options, scene, renderer } = this;
    this.assets = new Assets(renderer, this.downloads, options.quality);
    const { modules, slots } = await createModules((key, phase, error) => this.fault(key, phase, error));
    this.modules = modules;
    this.slots = slots;
    this.inputSlot = slots.find((s) => s.key === 'input')!;
    this.lightSlot = slots.find((s) => s.key === 'light')!;

    const world = new Group();
    world.name = 'world';
    scene.add(world);
    this.ctx = {
      quality: options.quality, qualities: gpuDevice(renderer) ? ['low', 'medium', 'high', 'ultra'] : ['low'], random: this.random.next, events: this.events, input: this.input,
      interpolated: this.interpolated, forced: this.forced,
      courier: modules.game.courier, courierVisual: modules.courier.visual, run: modules.game.run, pieces: modules.game.pieces,
      layout: modules.street.layout, street: modules.street.query, hazards: this.gatherHazards(slots),
      light: modules.light.light, air: modules.fx.air,
      ...(modules.people.near ? { people: modules.people.near } : {}), ...(modules.camera.photo ? { photo: modules.camera.photo } : {}), photograph: () => this.photograph(),
      camera: this.camera, materials: modules.light.materials, assets: this.assets, renderer, scene, world, originOffset: this.totalShift,
    };
    // Each module gets its own `world` group and leaves its name on what it adds to the scene, so that `isolate` can find it.
    const add = scene.add;
    scene.add = (...objects: Object3D[]) => {
      for (const o of objects) o.userData['module'] ??= this.calling?.key ?? 'unknown';
      return add.apply(scene, objects);
    };
    for (const slot of slots) {
      const own = new Group();
      own.name = slot.key;
      world.add(own);
      slot.ctx = Object.assign(Object.create(this.ctx) as GameContext, { world: own });
    }
    this.events.onError = (owner, type, error) => this.fault(owner as ModuleKey | 'core', `event ${type}`, error);

    let done = 0;
    const progress = () => {
      const { received, expected } = this.downloads;
      const share = expected ? Math.min(1, received / expected) : 0;
      // The files come while the modules start. The bar shares the way by the time each step takes, and the text names what one still waits for.
      options.onStatus(share < 0.99 ? (expected ? `Loading ${mb(received)} of ${mb(expected)} MB` : 'Loading') : `Unpacking ${done} of ${slots.length}`, 0.02 + 0.28 * share + 0.25 * (done / slots.length));
    };
    this.downloads.onProgress = progress;
    for (const slot of slots) {
      progress();
      done++;
      if (!slot.alive) continue;
      const start = performance.now();
      this.enter(slot);
      try {
        await slot.module.init(slot.ctx);
      } catch (error) {
        slot.alive = false;
        this.fault(slot.key, 'init', error);
      }
      slot.initMs = performance.now() - start;
      await this.pauses.pause(); // two modules in one piece would hold the page twice as long
    }
    this.enter(null);
    const mark = (step: string) => { this.bootMs[step] = Math.round(performance.now() - Object.values(this.bootMs).reduce((a, b) => a + b, 0)); };
    mark('page, files, init');
    this.downloads.onProgress = null; // the bar goes on with the shaders

    this.chunks = new ChunkLifetime(
      slots.filter((s) => s.alive && s.dresser && (dresserKeys as ReadonlyArray<string>).includes(s.key)),
      async (object) => { await this.assets.stream.geometry(object); await this.compile(object); },
      (slot, phase, error) => this.fault(slot.key, phase, error),
    );
    this.force(options.forced ?? {});
    this.beginFineness();
    options.onStatus('Laying the street', 0.55);
    await this.startRun(this.seed);
    mark('first chunks');
    options.onStatus('Lighting the lamps', 0.62);
    this.countShaders(0.62, 0.85);
    await this.compile(null);
    mark('shaders');
    this.countShaders(0.85, 0.98);
    await this.warmUp();
    this.countShaders(0, 0);
    mark('first pictures');
    const rest = () => { options.onStatus(`Loading ${mb(this.downloads.received)} of ${mb(this.downloads.expected)} MB`, 0.98); };
    this.downloads.onProgress = rest;
    rest();
    await this.assets.complete();
    mark('last textures');
    this.watchPipelines();
    this.ready = true;
    this.downloads.onProgress = null;
    this.assets.start();
    const unused = this.downloads.unclaimed();
    if (unused.length && options.debug) console.warn(`[assets] fetched ahead but never used, update src/core/first.json: ${unused.join(', ')}`);
    this.events.owner = 'core';
    this.events.on('qualityRequested', ({ quality }) => {
      this.pace = null; // from now on the player decides
      if (!this.ctx.qualities.includes(quality)) return;
      this.changeQuality(quality).catch((error: unknown) => this.fault('core', 'changeQuality', error));
    });
    // The first run starts when the player confirms. Until then the modules show their state at the start of a run.
    await this.startRun(this.seed, true);
  }

  /** One description for each kind of hazard, from whoever draws it. The one that comes later in the table wins, so a grey one never hides a real one. */
  private gatherHazards(slots: ReadonlyArray<Slot>): ReadonlyMap<HazardKind, HazardModel> {
    const all = new Map<HazardKind, HazardModel>();
    for (const real of [false, true]) for (const slot of slots) for (const h of (slot.module as Partial<WorldModule>).hazards ?? []) if (slot.standIn !== real) all.set(h.kind, h);
    return all;
  }

  private async compile(object: Object3D | null): Promise<void> {
    const slot = this.lightSlot;
    if (!slot.alive || (object && !isDrawn(object))) return;
    // three builds only what the camera sees now. What is behind it, round the corner or still hidden would be built in the run.
    const culled: Object3D[] = [], asleep: Object3D[] = [];
    (object ?? this.scene).traverse((o) => {
      if (o.frustumCulled) culled.push(o);
      if (!o.visible) asleep.push(o);
    });
    for (const o of culled) o.frustumCulled = false;
    for (const o of asleep) o.visible = true;
    try {
      let work: Promise<void>;
      try {
        work = this.modules.light.compile(slot.ctx, object);
      } finally {
        for (const o of asleep) o.visible = false; // the list of objects is made before the first wait
      }
      await work;
    } catch (error) {
      this.fault('light', 'compile', error);
    } finally {
      for (const o of culled) o.frustumCulled = true;
    }
  }

  private async shadersIdle(): Promise<void> {
    await this.pieces.idle();
    await this.builder.idle();
  }
  /** Says how many shaders are done, on the part of the bar that belongs to them now. */
  private tellShaders(more: number): void {
    const { shaders } = this;
    if (more > 0) shaders.asked += more;
    else shaders.there -= more;
    if (!this.ready && shaders.to) this.options.onStatus(`Preparing ${shaders.there} of ${shaders.asked}`, shaders.from + (shaders.to - shaders.from) * (shaders.there / shaders.asked));
  }
  private countShaders(from: number, to: number): void {
    Object.assign(this.shaders, { asked: 0, there: 0, from, to });
  }

  /** Draws a few pictures nobody sees, because shadow and post passes only build what they draw. The first one shows everything there is. */
  private async warmUp(): Promise<void> {
    const draw = async () => {
      const start = performance.now(), built = this.builds.length, { skipped } = this.pieces;
      this.pieces.missing.clear();
      this.hiddenFrom = start;
      this.assets.pump(1 / 60);
      this.draw();
      const drawn = performance.now();
      await this.gpuIdle();
      this.warmed.push([this.shot?.name ?? 'chase', Math.round(drawn - start), Math.round(performance.now() - drawn), this.builds.length - built, this.pieces.skipped - skipped]);
    };
    /** The same picture again, until nothing was missing in two of them and nothing new was built for them. */
    const complete = async (everything: boolean) => {
      for (let i = 0, quiet = 0; quiet < 2; i++) {
        const before = this.builds.length + this.pieces.skipped;
        this.showAll = everything;
        await draw();
        await this.shadersIdle();
        quiet = this.builds.length + this.pieces.skipped === before ? quiet + 1 : 0;
        if (i < TRIES) continue;
        console.error(`[core] still missing after ${TRIES} pictures: ${[...this.pieces.missing.keys()].slice(0, 12).join('; ') || 'nothing, but shaders are built again and again'}`);
        return;
      }
    };
    this.warming = true;
    try {
      await complete(true);
      // Nothing new has come up here since the first of these checks was written. A visitor need not wait for them, the tools look all the same.
      for (const name of this.options.debug ? [null, 'street', 'close', null] : []) {
        this.shot = name ? (shots.get(name) ?? null) : null;
        await complete(false);
      }
      if (this.options.debug) await complete(true);
      if (this.pieces.owed.size) console.error(`[core] left out while loading and never drawn again: ${[...this.pieces.owed].join(', ')}`);
    } finally {
      this.warming = false;
    }
    this.shot = null;
  }

  // ---------- A run ----------

  /**
   * Puts everything at the start of a run. With `hold` she waits there, phase `ready`, until the player confirms (`go`).
   * An input log that holds the confirmation waits by itself.
   */
  startRun(seed: number, hold = false, inputs?: string): Promise<void> {
    return this.alone(() => this.beginRun(seed, hold, inputs));
  }
  /** The same in front of a player: the last picture stays until the first good one of the new run. */
  watchedRun(seed: number, hold = false): Promise<void> {
    return this.alone(() => this.beginRun(seed, hold, undefined, true));
  }
  /** From the starting line she runs, out of the picture that stands there. Nothing begins again: water, light and camera go on. */
  go(inputs?: string): void {
    if (this.ctx.run.phase !== 'ready') return;
    if (inputs !== undefined) this.replay = new InputReplay(inputs);
    this.goWanted = true;
  }
  private alone<T>(work: () => Promise<T>): Promise<T> {
    const mine = this.turn.then(work);
    this.turn = mine.catch(() => {});
    return mine;
  }
  private async beginRun(seed: number, hold: boolean, inputs?: string, watched = false): Promise<void> {
    const began = performance.now();
    this.starting = true;
    if (!watched) this.live = false; // a tool, and tools draw by themselves
    this.pauses.wake(); // no pictures from here on, so nobody may wait for one
    this.seed = seed >>> 0;
    this.replay = inputs === undefined ? null : new InputReplay(inputs);
    if (this.replay) {
      hold ||= this.replay.waits;
      this.confirmHeld = false; // what the player held before does not belong to the log
    }
    this.goWanted = false;
    this.goAt = 0;
    this.player = this.planner?.(this.seed) ?? null;
    this.random.reset(this.seed);
    this.random.rendering = false;
    this.clock.reset();
    this.hash.reset();
    this.recorder.reset();
    this.events.log.length = this.events.count = 0;
    this.events.time = 0;
    this.renderInfo.frame = 0;
    this.renderInfo.time = 0;
    Object.assign(this.input, emptyInput());
    setShaderTime(this.renderer, 0);
    this.moveWorld(this.totalShift.negate());
    this.totalShift.set(0, 0, 0);
    this.unseenShift.set(0, 0, 0);
    this.events.emit('runReset', { seed: this.seed });
    if (!hold) this.events.emit('runStarted', { seed: this.seed });
    this.remember();
    this.previousFromCurrent();
    const reset = performance.now();
    this.startLine = this.ctx.pieces.filter((c) => c.startDistance === 0).map((c) => ({ ...c, entry: c.entry.clone() }));
    this.chunks.sync(this.ctx.pieces, Infinity);
    const pieces = this.chunks.pending;
    // Nothing should ever stay open. If something does, a road with a hole is better than a game that stands still for ever.
    const open = await this.chunks.settled(this.ready ? OPEN_MS : 0);
    if (open.length > 0) console.error(`[core] the run begins without ${open.join(', ')} (module|piece): not finished, and nothing else was for ${OPEN_MS / 1000} s`);
    const dressed = performance.now();
    // The first picture of a run draws every shadow map anew. Better here than in the first frame she moves in.
    // It has no light from the sky yet and is smeared by the leap to the start, so a player only gets to see the second.
    // Camera and pose take their new place in a step. Tools count their steps from zero, so the hidden one is only for players.
    if (this.ready && watched) {
      this.step();
      this.draw();
    }
    if (this.ready) this.draw();
    this.leapt = !watched;
    Object.assign(this.restartParts, { reset: reset - began, chunks: dressed - reset, picture: performance.now() - dressed });
    this.starting = false;
    this.restartWanted = false;
    if (this.ready && !hold) {
      const took = performance.now() - began;
      if (took > this.restartWorst.took) this.restartWorst = { took, ...this.restartParts, waited: pieces };
      this.restartMs.push(took);
      if (this.restartMs.length > 100) this.restartMs.shift();
    }
  }

  /** One displayed frame that stands for `seconds` of real time. In `live` play nothing waits for a shader: what lacks one comes a few pictures later. */
  frame(seconds: number, live = false): void {
    this.live = live;
    if (this.lost) return;
    const start = performance.now();
    for (const slot of this.slots) slot.frameMs = 0;
    this.assets.pump(seconds);
    if (!this.starting) {
      if (this.input.pause) this.sampleInput();
      if (this.input.pause) this.clock.advance(0, 1);
      else {
        const steps = this.clock.advance(seconds, this.timeScale * this.ctx.run.timeScale);
        for (let i = 0; i < steps && !this.restartWanted; i++) this.step();
      }
      this.chunks.sync(this.ctx.pieces, 1);
    } else return; // a run or a tier is being set up: the last picture stays until everything stands, and nothing is drawn half built
    if (this.leapt) {
      this.leapt = false;
      this.draw(0);
    }
    this.draw();
    const cpu = performance.now() - start;
    this.pictures++;
    if (this.photo && --this.photo.left <= 0) this.deliverPhoto(this.photo);
    if ((this.pace || this.fine) && !this.asking) this.askCard();
    this.pauses.wake();
    if (this.afterPicture.length) for (const done of this.afterPicture.splice(0)) done();
    this.lastCpuMs = cpu;
    this.cpuMs.add(cpu);
    for (const slot of this.slots) slot.cpuMs.add(slot.frameMs);
    if (this.restartWanted && !this.starting) this.requestedRun();
  }

  /** Simulates without drawing. */
  skip(steps: number): void {
    this.live = false;
    for (let i = 0; i < steps; i++) this.step();
    this.leapt = true;
    this.chunks.sync(this.ctx.pieces, Infinity);
  }

  private step(): void {
    const { clock, ctx, slots } = this;
    this.sampleInput();
    if (this.restartWanted) return;
    clock.beginStep();
    this.events.time = clock.info.time;
    if (this.goWanted) {
      this.goWanted = false;
      this.goAt = clock.info.time;
      this.input.confirm = true; // also when a tool said go, so that the log holds it
      this.events.emit('runStarted', { seed: this.seed });
    }
    this.recorder.record(this.input);
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!;
      if (!slot.alive || !slot.module.simulate) continue;
      this.enter(slot);
      const start = performance.now();
      try {
        slot.module.simulate(slot.ctx, clock.info);
      } catch (error) {
        this.fault(slot.key, 'simulate', error);
      }
      slot.frameMs += performance.now() - start;
    }
    this.enter(null);
    this.previousFromCurrent();
    this.remember();
    const p = ctx.courier.position;
    if (p.x * p.x + p.y * p.y + p.z * p.z > SHIFT_EVERY * SHIFT_EVERY) this.shiftOrigin();
    this.addToHash();
  }

  private sampleInput(): void {
    const input = this.input;
    if (this.replay) this.replay.sample(input);
    else {
      const slot = this.inputSlot;
      Object.assign(input, IDLE);
      if (slot.alive) {
        this.enter(slot);
        try {
          this.modules.input.sample(input);
        } catch (error) {
          this.fault('input', 'sample', error);
        }
        this.enter(null);
      }
      if (this.bot.enabled && this.modules.game.pilot && !this.player) input.burn = this.modules.game.pilot.sample(this.ctx, this.clock.info.time, this.bot.skill);
      else if (this.bot.enabled) this.player ? this.player.sample(this.ctx, this.clock.info.time - this.goAt, input) : this.bot.sample(this.ctx, this.seed, this.clock.info.time, input);
    }
    if (input.confirm && !this.confirmHeld) {
      if (this.ctx.run.phase === 'ready') this.goWanted = true;
      else this.restartWanted = true;
    }
    this.confirmHeld = input.confirm;
    if (input.home && !this.homeHeld && this.ctx.run.phase !== 'ready') this.restartWanted = this.homeWanted = true;
    this.homeHeld = Boolean(input.home);
  }

  /** After a run the player gets a new one, or the start line when that is what was asked for. */
  private requestedRun(): void {
    const hold = this.homeWanted;
    this.homeWanted = false;
    this.watchedRun((this.seed + 1) >>> 0, hold).catch((error: unknown) => this.fault('core', 'startRun', error));
  }

  // ---------- Interpolation and origin ----------

  private remember(): void {
    const { courier } = this.ctx;
    this.current.position.copy(courier.position);
    this.current.orientation.copy(courier.orientation);
    this.current.distance = courier.distance;
  }
  private previousFromCurrent(): void {
    const { previous, current } = this;
    previous.position.copy(current.position);
    previous.orientation.copy(current.orientation);
    previous.distance = current.distance;
  }
  private interpolate(alpha: number): void {
    const { previous, current, interpolated } = this;
    interpolated.position.lerpVectors(previous.position, current.position, alpha);
    interpolated.orientation.slerpQuaternions(previous.orientation, current.orientation, alpha);
    interpolated.distance = previous.distance + (current.distance - previous.distance) * alpha;
  }

  private shiftOrigin(): void {
    const p = this.ctx.courier.position;
    // Whole multiples of the grid, so repeating patterns in world space do not jump.
    this.shift.set(-Math.round(p.x / SHIFT_GRID) * SHIFT_GRID, -Math.round(p.y / SHIFT_GRID) * SHIFT_GRID, -Math.round(p.z / SHIFT_GRID) * SHIFT_GRID);
    this.totalShift.add(this.shift);
    this.unseenShift.add(this.shift);
    this.moveWorld(this.shift);
    p.add(this.shift);
    for (const { entry } of this.ctx.pieces) {
      entry.elements[12]! += this.shift.x;
      entry.elements[13]! += this.shift.y;
      entry.elements[14]! += this.shift.z;
    }
    // Modules draw before the camera is placed, so they look from where it was in the last picture. That place moves along.
    this.camera.position.add(this.shift);
    this.camera.updateMatrixWorld();
    this.events.emit('originShifted', { offset: this.shift });
    this.remember();
    this.previous.position.add(this.shift);
  }

  /** Everything directly under a module's `ctx.world`, except the chunks, which follow `spec.entry`. */
  private moveWorld(offset: Vector3): void {
    if (offset.x === 0 && offset.y === 0 && offset.z === 0) return;
    for (const slot of this.slots) {
      for (const child of slot.ctx.world.children) {
        if (child.name === 'chunks') continue;
        child.position.add(offset);
        if (!child.matrixAutoUpdate) {
          child.updateMatrix();
          child.matrixWorldNeedsUpdate = true;
        }
      }
    }
  }

  // ---------- Drawing ----------

  private draw(renderDt = this.clock.info.renderDt): void {
    const { clock, renderInfo, slots, renderer } = this;
    const { info } = clock;
    this.interpolate(info.alpha);
    renderInfo.renderDt = renderDt;
    renderInfo.alpha = info.alpha;
    renderInfo.time = Math.max(0, info.frame - 1 + info.alpha) * STEP;
    renderInfo.frame++;
    renderer.updateFrame(renderDt);
    this.timer?.begin();
    this.random.rendering = true;
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]!;
      if (!slot.alive || !slot.module.render || this.without?.has(slot.key)) continue;
      if (this.shot && slot.key === 'camera') {
        placeShotCamera(this.camera, this.shot, this.interpolated, this.ctx);
        continue;
      }
      this.enter(slot);
      const start = performance.now();
      try {
        slot.module.render(slot.ctx, renderInfo);
      } catch (error) {
        this.fault(slot.key, 'render', error);
      }
      slot.frameMs += performance.now() - start;
    }
    this.hideOthers();
    const lightSlot = this.lightSlot;
    this.enter(lightSlot);
    const start = performance.now();
    try {
      if (this.drawFailed || !lightSlot.alive) renderer.render(this.scene, this.camera);
      else {
        if (!this.settled && !location.search.includes('settled=off')) this.settled = new Settled(renderer, this.lookAtPlaces); // after the light has set up its own short cuts
        this.settled?.begin();
        this.modules.light.draw(lightSlot.ctx, renderInfo);
      }
    } catch (error) {
      this.drawFailed = true;
      this.fault('light', 'draw', error);
    } finally {
      if (this.settled) this.settled.drawing = false;
    }
    this.lists?.flush(); // now, not in the microtask behind: who reads the canvas in this task would find it black
    lightSlot.frameMs += performance.now() - start;
    this.unseenShift.set(0, 0, 0);
    this.enter(null);
    this.showOthers();
    this.random.rendering = false;
    if (this.timer) void this.timer.end().then((t) => { if (t) this.gpuMs.add(t.delta); });
    if (this.uploads) {
      this.uploads.picture(this.live && this.ready && !this.starting);
      this.assets.stream.others = Math.max(0, this.uploads.last - this.assets.stream.sent);
    }
    this.drawCalls = renderer.info.render.drawCalls;
    this.triangles = renderer.info.render.triangles;
  }

  shotSpec(name: string): ShotSpec {
    const spec = shots.get(name);
    if (!spec) throw new Error(`no shot "${name}". Known: ${[...shots.keys()].join(', ')}`);
    return spec;
  }

  isolate(modules: ReadonlyArray<string> | null): void {
    if (modules) {
      const known = new Set<string>(this.slots.map((s) => s.key));
      for (const name of modules) if (!known.has(name)) throw new Error(`isolate: no module "${name}". Known: ${[...known].join(', ')}`);
    }
    this.only = modules ? new Set([...modules, 'light']) : null;
  }
  private hideOthers(): void {
    const { only, without } = this;
    if (this.showAll) {
      this.scene.traverse((o) => {
        if (o.frustumCulled) { o.frustumCulled = false; this.uncovered.push(o); }
        if (!o.visible) { o.visible = true; this.woken.push(o); }
      });
    }
    if (this.shot?.empty) for (const slot of this.slots) if (slot.key === 'courier') this.hideRoot(slot.ctx.world);
    if (!only && !without) return;
    const isHidden = (key: string) => (only ? !only.has(key) : without!.has(key));
    const hide = (o: Object3D) => {
      if (!o.visible) return;
      o.visible = false;
      this.hidden.push(o);
    };
    for (const child of this.scene.children) {
      const module = child.userData['module'] as string | undefined;
      if (module && isHidden(module)) hide(child);
    }
    for (const slot of this.slots) if (isHidden(slot.key)) hide(slot.ctx.world);
  }
  private hideRoot(o: Object3D): void {
    if (!o.visible) return;
    o.visible = false;
    this.hidden.push(o);
  }
  private showOthers(): void {
    for (const o of this.hidden) o.visible = true;
    this.hidden.length = 0;
    if (!this.showAll) return;
    this.showAll = false;
    for (const o of this.uncovered) o.frustumCulled = true;
    for (const o of this.woken) o.visible = false;
    this.uncovered.length = this.woken.length = 0;
  }

  resize(): void {
    const { canvas } = this.options;
    const width = canvas.clientWidth || innerWidth;
    const height = canvas.clientHeight || innerHeight;
    const cap = { low: 1, medium: 1, high: 1.5, ultra: 2 }[this.options.quality];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, cap));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.settled?.reset();
    this.camera.updateProjectionMatrix();
  }

  /** Changes the tier between two frames. The last picture stays on screen while the shaders of the new tier are built. */
  changeQuality(quality: Quality): Promise<void> {
    return this.alone(async () => {
      if (quality === this.ctx.quality) return;
      const { starting } = this;
      this.starting = true;
      this.ready = false;
      this.draw();
      const { canvas } = this.options;
      const still = document.createElement('canvas');
      still.width = canvas.width;
      still.height = canvas.height;
      still.getContext('2d')!.drawImage(canvas, 0, 0);
      still.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
      canvas.after(still);
      try {
        const { shot } = this;
        this.applyQuality(quality);
        await this.chunks.rebuild(this.ctx.pieces, this.startLine);
        await this.compile(null);
        await this.warmUp();
        this.shot = shot;
        this.assets.setQuality(quality);
      } finally {
        this.starting = starting;
        this.ready = true;
        still.remove();
      }
    });
  }
  private applyQuality(quality: Quality): void {
    this.options.quality = quality;
    (this.ctx as Mutable<GameContext>).quality = quality;
    this.resize();
    this.beginFineness();
    for (const slot of this.slots) {
      if (!slot.alive) continue;
      this.enter(slot);
      try {
        slot.module.setQuality?.(quality);
      } catch (error) {
        this.fault(slot.key, 'setQuality', error);
      }
    }
    this.enter(null);
  }

  force(state: Partial<ForcedState>): void {
    Object.assign(this.forced, state);
  }

  // ---------- Faults and measurements ----------

  /** The module that is running now. */
  get running(): string {
    return this.calling?.key ?? 'core';
  }
  private enter(slot: Slot | null): void {
    this.calling = slot;
    this.events.owner = slot?.key ?? 'core';
  }

  /** Names the module, writes the error once per place, and switches a module off when it keeps failing. */
  private fault(key: ModuleKey | 'core', phase: string, error: unknown): void {
    const { owner, path } = key === 'core' ? { owner: 'O1', path: 'src/core' } : ownerOf(key);
    const message = describe(error);
    const known = this.faults.find((f) => f.module === key && f.phase === phase && f.message === message);
    if (known) known.count++;
    else {
      const stack = error instanceof Error ? (error.stack ?? '') : '';
      this.faults.push({ module: key, owner, path, phase, message, stack, count: 1 });
      console.error(`[${key}] failed in ${phase} (${path}, owner ${owner})\n${stack || message}`);
    }
    if (this.options.debug) showBadge(`${key} ${phase}`, `${key} (${owner}) failed in ${phase}: ${message}`);
    const slot = this.slots?.find((s) => s.key === key);
    if (slot?.alive && ++slot.faults >= FAULT_LIMIT) {
      slot.alive = false;
      console.error(`[${key}] switched off after ${FAULT_LIMIT} faults. Everything else keeps running.`);
    }
  }

  noteInterval(ms: number): void {
    this.intervalMs.add(ms);
    if (this.ready && !this.starting && !this.photo && !this.ctx.photo?.on) {
      if (this.fine) this.watchFineness(this.fine, ms);
      if (this.pace) this.watchPace(this.pace, ms);
    }
    if (ms <= HITCH_MS || !this.ready || this.starting) return;
    let worst = this.slots[0]!;
    for (const slot of this.slots) if (slot.frameMs > worst.frameMs) worst = slot;
    if (this.hitches.length < 200) {
      this.hitches.push({ frame: this.renderInfo.frame, time: this.clock.info.time, ms, cpuMs: this.slots.reduce((sum, x) => sum + x.frameMs, 0), worst: worst.key, worstMs: worst.frameMs });
    }
  }
  private askCard(): void {
    const start = performance.now();
    this.asking = true;
    void gpuDevice(this.renderer)?.queue.onSubmittedWorkDone().then(() => {
      this.cardBusy = performance.now() - start;
      this.asking = false;
    });
  }
  /** Goes down a tier when the first one was too much: between two runs, or at once if this is no game. It takes four seconds. */
  private watchPace(pace: Pace, ms: number): void {
    const said = pace.add(ms, Math.max(this.cardBusy, this.lastCpuMs), this.lastCpuMs);
    this.tooMuch ||= said !== null;
    this.lean ||= said === 'lean';
    if (!this.tooMuch || (said !== 'now' && this.ctx.run.phase === 'flying')) return;
    this.tooMuch = false;
    const next = this.lean ? 'low' : lower(this.ctx.quality);
    if (next === this.ctx.quality) this.pace = null;
    else this.changeQuality(next).then(() => { pace.clear(); this.onLowered?.(next); }, (error: unknown) => this.fault('core', 'changeQuality', error));
  }
  /** How finely the card may draw in this tier. A tier the game has chosen goes only part of the way: after that the next tier looks better. */
  private beginFineness(): void {
    const { fineness = 1, quality } = this.options;
    this.fine = null;
    if (typeof fineness === 'number') { this.setFineness(fineness); return; }
    const last = this.pace && quality !== 'low' ? 2 : FINE.length - 1;
    this.fine = new Fineness(this.cardMs ? Math.min(last, fineFor(quality, this.cardMs, innerWidth, innerHeight, devicePixelRatio)) : 0, last);
    this.setFineness(this.fine.share);
  }
  private setFineness(share: number): void {
    (this.ctx.light as Mutable<GameContext['light']>).fineness = share;
    this.settled?.reset();
  }
  private watchFineness(fine: Fineness, ms: number): void {
    const said = fine.add(ms, this.cardBusy, this.lastCpuMs, this.ctx.run.phase !== 'flying');
    if (!said) return;
    if (said === 'spent') { if (this.pace) this.tooMuch = true; return; }
    this.setFineness(fine.share);
    this.pace?.clear();
  }
  // ---------- The player's photograph ----------

  /** The picture that stands there, once more with every dot the tier has. The filter over time needs some pictures to settle. */
  photograph(): Promise<Blob> {
    if (this.photo) return this.photo.promise;
    const share = this.ctx.light.fineness ?? 1;
    let resolve!: (b: Blob) => void, reject!: (e: Error) => void;
    const promise = new Promise<Blob>((yes, no) => { resolve = yes; reject = no; });
    // In photo mode the aperture is laid together from many pictures (O2, src/render/aperture.ts).
    this.photo = { left: this.ctx.photo?.on ? 60 : 20, share, promise, resolve, reject };
    this.setFineness(1);
    return promise;
  }
  /** The canvas holds its picture only until the browser shows it, so it is copied in the task that drew it. */
  private deliverPhoto({ share, resolve, reject }: Photo): void {
    this.photo = null;
    this.setFineness(share);
    const { canvas } = this.options, plain = () => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty picture'))), 'image/png');
    // `toBlob` packs the picture only when the page has nothing to do. A game always has, and the player waited seven seconds.
    if (typeof OffscreenCanvas !== 'function' || typeof Worker !== 'function') { plain(); return; }
    createImageBitmap(canvas).then((picture) => {
      const worker = new Worker(new URL('./photo-worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<Blob | string>) => (typeof data === 'string' ? reject(new Error(data)) : resolve(data));
      worker.onerror = (e) => reject(new Error(e.message || 'the photograph could not be packed'));
      worker.postMessage(picture, [picture]);
    }).catch(reject);
  }
  measureGpu(on: boolean): void {
    this.timer = on ? new GPUTimer(this.renderer) : null;
  }

  /** A pipeline built after loading is a hitch waiting to happen. This records each one by name. */
  private watchPipelines(): void {
    const device = (this.renderer.backend as unknown as { device?: Record<string, unknown> }).device;
    if (!device) return;
    for (const method of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync']) {
      const original = device[method] as (d: { label?: string }) => unknown;
      device[method] = (descriptor: { label?: string }) => {
        const beside = method.endsWith('Async'), object = this.builder.name();
        if (this.ready && this.latePipelines.length < 200) this.latePipelines.push(`${descriptor.label ?? '?'}${object ? ` for ${object}` : ''} during ${this.calling?.key ?? 'core'} at ${this.clock.info.time.toFixed(2)} s${beside ? BESIDE : ''}`);
        return original.call(device, descriptor);
      };
    }
  }

  async gpuIdle(): Promise<void> {
    const backend = this.renderer.backend as unknown as { device?: GPUDevice; gl?: WebGL2RenderingContext };
    if (backend.device) await backend.device.queue.onSubmittedWorkDone();
    else if (backend.gl) {
      backend.gl.finish();
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  private addToHash(): void {
    const { courier: c, run } = this.ctx;
    const h = this.hash;
    h.add(c.position.x); h.add(c.position.y); h.add(c.position.z);
    h.add(c.velocity.x); h.add(c.velocity.y); h.add(c.velocity.z);
    h.add(c.orientation.x); h.add(c.orientation.w);
    h.add(c.speed); h.add(c.distance); h.add(c.altitude); h.add(c.grounded ? 1 : 0); h.add(c.modeTime); h.add(c.thrust); h.add(c.spool); h.add(c.wetness);
    h.add(run.score); h.add(run.tokens); h.add(run.deliveries); h.add(run.multiplier); h.add(run.timeScale); h.add(run.night); h.add(run.rain);
    h.add(this.events.count);
  }
  stateHash(): string {
    const h = new StateHash();
    h.addText(this.hash.toString());
    h.addText(this.ctx.courier.mode + this.ctx.run.phase);
    h.addText(JSON.stringify(this.events.log.filter((e) => !NOT_OF_THE_FLIGHT.has(e.type))));
    return h.toString();
  }
}

const mb = (bytes: number) => Math.ceil(bytes / 1048576);

/** Ask for more than the WebGPU minimum where the card has it: wide G-buffers and large particle buffers need it. */
async function wantedLimits(): Promise<Record<string, number>> {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) return {};
  const wanted: Record<string, number> = {
    maxColorAttachmentBytesPerSample: 64, maxStorageBuffersPerShaderStage: 10, maxStorageBufferBindingSize: 1 << 29,
    maxBufferSize: 1 << 29, maxSampledTexturesPerShaderStage: 32, maxStorageTexturesPerShaderStage: 8,
  };
  const limits = adapter.limits as unknown as Record<string, number>;
  return Object.fromEntries(Object.entries(wanted).map(([k, v]) => [k, Math.min(v, limits[k] ?? v)]));
}
