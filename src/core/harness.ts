import type { ForcedState, Quality, ShotSpec, TestHarness } from '../contracts';
import type { Engine } from './engine';
import { shots } from './shots';
import { shaderCount } from './three-inside';
import type { Found } from './what';

const FRAME = 1 / 60;
const PREROLL = 1.5; // seconds of real frames before a still, so temporal effects have settled

/** The contract's harness, plus what the tools need. */
export interface DevHarness extends TestHarness {
  /** Adds or replaces fixed cameras for this page. */
  addShots(list: ReadonlyArray<ShotSpec>): void;
  /** Like `load`, but she stands at the starting line, phase `ready`, as behind the title. `go` lets her run. */
  wait(seed: number): Promise<void>;
  /**
   * What a player's confirmation does: with the next step she runs, and nothing begins again. `inputs` count from that step.
   * `inputLog` then holds the waiting too, with a `C` where she started, and `load` with that log waits as long.
   */
  go(inputs?: string): void;
  /** Simulates without drawing. */
  skip(seconds: number): Promise<void>;
  /** Same seed, inputs and number of steps give the same text. */
  stateHash(): string;
  /** The current run as text for `load({ inputs })`. */
  inputLog(): string;
  /** Moves on one displayed frame and returns exactly that picture, without HUD. */
  capture(type: 'image/png' | 'image/jpeg', quality?: number, seconds?: number): Promise<Blob>;
  /** Hands the clock back to the display. `step`, `load` and `shot` take it away. */
  play(): void;
  /** Share of hazards the bot reacts to. 1 is careful, 0 runs into everything. */
  botSkill(share: number): void;
  restart(): Promise<void>;
  info(): Promise<Record<string, unknown>>;
  perf(reset?: boolean): Record<string, unknown>;
  /** Everything streamed, uploaded and faded in. `load` and `shot` wait for it by themselves. */
  streamed(): Promise<void>;
  /** What stands at points of the picture (0 to 1, from the upper left) and whose it is. See `npm run what`. */
  what(points: ReadonlyArray<readonly [number, number]>, most?: number): Promise<Found[][]>;
  readonly engine: Engine;
}

export function createHarness(engine: Engine, ready: Promise<void>, driver: { manual: boolean }): DevHarness {
  const r1 = (n: number) => Math.round(n * 10) / 10;

  const prepare = async (quality?: Quality, forced: Partial<ForcedState> = {}) => {
    driver.manual = true;
    engine.shot = null;
    engine.timeScale = 1;
    engine.force({ night: null, rain: null, mode: null, block: null, hazard: null, altitude: null, empty: false, turbine: null, finish: null, jacket: null, helper: null, ...engine.options.forced, ...forced });
    if (quality) await engine.changeQuality(quality);
    await engine.assets.settled(); // stills and film show the best version
  };

  const harness: DevHarness = {
    engine,
    ready,

    async load({ seed, quality, inputs, forced }) {
      await prepare(quality, forced);
      await engine.startRun(seed, false, inputs);
    },

    async wait(seed) {
      await prepare();
      await engine.startRun(seed, true);
    },
    go(inputs) {
      engine.go(inputs);
    },
    async step(frames) {
      driver.manual = true;
      for (let i = 0; i < frames; i++) {
        engine.frame(FRAME);
        await engine.chunks.settled();
        await engine.gpuIdle();
      }
    },

    async skip(seconds) {
      driver.manual = true;
      engine.skip(Math.round(seconds * 120));
      await engine.chunks.settled();
    },

    async shot(name) {
      const spec = engine.shotSpec(name);
      const wasBot = engine.bot.enabled;
      const skill = engine.bot.skill;
      const forced: Partial<ForcedState> = {
        night: spec.night ?? null, rain: spec.rain ?? null, altitude: spec.altitude ?? null, hazard: spec.hazard ?? null, block: spec.block ?? null, empty: spec.empty ?? false,
      };
      await harness.load({ seed: engine.seed, forced });
      engine.bot.enabled = true;
      engine.bot.skill = 1;
      const preroll = Math.min(PREROLL, spec.time);
      await harness.skip(spec.time - preroll);
      engine.shot = spec;
      engine.force({ mode: spec.mode ?? null });
      await harness.step(Math.max(2, Math.round(preroll / FRAME)));
      engine.bot.enabled = wasBot;
      engine.bot.skill = skill;
    },

    bot(enabled) {
      engine.bot.enabled = enabled;
    },
    botSkill(share) {
      engine.bot.skill = share;
    },
    isolate(modules) {
      engine.isolate(modules);
    },
    timeScale(scale) {
      engine.timeScale = scale;
    },
    eventLog: () => engine.events.log,
    stateHash: () => engine.stateHash(),
    inputLog: () => engine.recorder.toString(),
    addShots(list) {
      for (const s of list) shots.set(s.name, s);
    },

    streamed: () => engine.assets.settled(),
    what: async (points, most) => (await import('./what')).whatIsAt(engine, points, most),

    capture(type, quality, seconds = FRAME) {
      // The canvas holds its picture only until the browser presents it, so drawing and copying share one task.
      driver.manual = true;
      engine.frame(seconds);
      return new Promise((resolve, reject) => {
        engine.options.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty picture'))), type, quality);
      });
    },

    play() {
      driver.manual = false;
      engine.shot = null;
    },
    async restart() {
      const next = (engine.seed + 1) >>> 0;
      await (driver.manual ? engine.startRun(next) : engine.watchedRun(next));
    },

    stats() {
      const interval = engine.intervalMs.count ? engine.intervalMs : engine.cpuMs;
      return {
        fps: r1(1000 / Math.max(interval.mean(), 0.001)),
        frameP95Ms: r1(interval.percentile(0.95)),
        drawCalls: engine.drawCalls,
        triangles: Math.round(engine.triangles),
        textureMB: r1((engine.renderer.info.memory as unknown as { texturesSize: number }).texturesSize / 1048576),
        footSlipCm: engine.ctx.courierVisual.footSlipCm,
        distance: engine.ctx.courier.distance,
        uploadMaxMB: Math.round((engine.uploads?.maxMB ?? 0) * 100) / 100, uploadMeanKB: r1(engine.uploads?.meanKB ?? 0),
      };
    },

    perf(reset = false) {
      const { intervalMs, cpuMs, gpuMs } = engine;
      const row = (m: typeof cpuMs) => ({ frames: m.count, mean: r1(m.mean()), p50: r1(m.percentile(0.5)), p95: r1(m.percentile(0.95)), p99: r1(m.percentile(0.99)), max: r1(m.percentile(1)) });
      const out = {
        intervalMs: row(intervalMs), cpuMs: row(cpuMs), gpuMs: row(gpuMs),
        hitches: engine.hitches.slice(0, 20), hitchCount: engine.hitches.length,
        latePipelines: engine.latePipelines.slice(0, 20), latePipelineCount: engine.latePipelines.length,
        restartMs: engine.restartMs.map(r1), restartWorst: engine.restartWorst, restartParts: { ...engine.restartParts, resetBy: engine.events.resetMs },
        /** CPU per module and drawn frame: mean and worst, in milliseconds. */
        modulesMs: Object.fromEntries(engine.slots.map((s) => [s.key, { mean: Math.round(s.cpuMs.mean() * 100) / 100, max: r1(s.cpuMs.percentile(1)) }])),
        uploads: { maxMB: engine.uploads?.maxMB ?? 0, meanKB: engine.uploads?.meanKB ?? 0, overLimit: engine.uploads?.large.slice(0, 20) ?? [] },
        streaming: engine.assets.busy, uploadWorstMs: r1(engine.assets.stream.worstMs), shaders: shaderCount(engine.renderer), fineness: engine.ctx.light.fineness ?? 1, settled: engine.settled ? { ...engine.settled.last, lively: engine.settled.lively } : null, dressing: { ...engine.chunks.standstill },
      };
      if (reset) {
        intervalMs.reset(); cpuMs.reset(); gpuMs.reset();
        for (const s of engine.slots) s.cpuMs.reset();
        engine.assets.stream.worstMs = 0;
        for (const key of Object.keys(engine.chunks.standstill)) delete engine.chunks.standstill[key];
        engine.uploads?.reset();
        engine.hitches.length = engine.latePipelines.length = engine.restartMs.length = 0;
        engine.restartWorst = { took: 0, reset: 0, chunks: 0, picture: 0, waited: 0 };
      }
      return out;
    },

    async info() {
      const backend = engine.renderer.backend as unknown as { isWebGPUBackend?: boolean; gl?: WebGL2RenderingContext };
      const adapter = backend.isWebGPUBackend ? await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }) : null;
      const gl = backend.gl ?? document.createElement('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const card = gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
      const a = adapter?.info;
      const text = a ? `${a.vendor} ${a.architecture} ${a.device} ${a.description}`.replace(/\s+/g, ' ').trim() : '';
      return {
        backend: backend.isWebGPUBackend ? 'webgpu' : 'webgl2',
        adapter: text || card,
        card,
        software: /swiftshader|llvmpipe|software|basic render|warp/i.test(`${text} ${card}`) || a?.isFallbackAdapter === true,
        quality: engine.ctx.quality,
        faults: engine.faults,
        modules: Object.fromEntries(engine.slots.map((s) => [s.key, { owner: s.owner, alive: s.alive, standIn: s.standIn, initMs: r1(s.initMs) }])),
        bootMs: engine.bootMs,
        downloads: { first: engine.downloads.total('first'), stream: engine.downloads.total('stream') },
        shots: [...shots.keys()],
      };
    },
  };
  return harness;
}
