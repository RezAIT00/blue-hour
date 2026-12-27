import type { GameContext, GameModule, PeopleModule, PieceDresser, WorldModule } from '../contracts';
import * as grey from './grey';
import { Meter } from './meter';

/** For a folder that may not be there yet: null then, and the game runs with the grey stand-in. */
const ifThere = async (found: Record<string, () => Promise<unknown>>): Promise<unknown> => (await Object.values(found)[0]?.()) ?? null;

/** Every module of the game. This is the order of init, simulate and render. */
const table = {
  light: { owner: 'O2', path: 'src/render', load: () => ifThere(import.meta.glob('../render/index.ts')), fallback: grey.light },
  input: { owner: 'O5', path: 'src/game/input', load: () => ifThere(import.meta.glob('../game/input/index.ts')), fallback: grey.input },
  game: { owner: 'O5', path: 'src/game', load: () => ifThere(import.meta.glob('../game/index.ts')), fallback: grey.game },
  courier: { owner: 'O4', path: 'src/courier', load: () => ifThere(import.meta.glob('../courier/index.ts')), fallback: grey.courier },
  street: { owner: 'O3', path: 'src/world/street', load: () => ifThere(import.meta.glob('../world/street/index.ts')), fallback: grey.street },
  objects: { owner: 'S2', path: 'src/world/objects', load: () => ifThere(import.meta.glob('../world/objects/index.ts')), fallback: () => grey.world('objects') },
  machines: { owner: 'S3', path: 'src/world/machines', load: () => ifThere(import.meta.glob('../world/machines/index.ts')), fallback: grey.machines },
  people: { owner: 'O4', path: 'src/people', load: () => ifThere(import.meta.glob('../people/index.ts')), fallback: (): PeopleModule => grey.world('people') },
  fx: { owner: 'S4', path: 'src/fx', load: () => ifThere(import.meta.glob('../fx/index.ts')), fallback: grey.fx },
  camera: { owner: 'O5', path: 'src/camera', load: () => ifThere(import.meta.glob('../camera/index.ts')), fallback: grey.camera },
  ui: { owner: 'O5', path: 'src/ui', load: () => ifThere(import.meta.glob('../ui/index.ts')), fallback: grey.ui },
  audio: { owner: 'S1', path: 'src/audio', load: () => ifThere(import.meta.glob('../audio/index.ts')), fallback: () => grey.plain('audio') },
} as const;

export type ModuleKey = keyof typeof table;
export type ModuleOf<K extends ModuleKey> = ReturnType<(typeof table)[K]['fallback']>;
export type Modules = { [K in ModuleKey]: ModuleOf<K> };
export const moduleKeys = Object.keys(table) as ModuleKey[];
export const dresserKeys = ['street', 'objects', 'machines', 'people', 'fx'] as const satisfies ReadonlyArray<ModuleKey>;

/** Modules named here are not loaded at all, the grey stand-in runs instead. A line here takes one out of the game, `?without=fx,audio` out of one visit. */
export const switchedOff = new Set<ModuleKey>([]);

export interface Fault { module: string; owner: string; path: string; phase: string; message: string; stack: string; count: number }

export interface Slot {
  readonly key: ModuleKey;
  readonly owner: string;
  readonly path: string;
  readonly module: GameModule;
  readonly dresser: PieceDresser | null;
  /** The folder is empty or broken, and the grey one runs. */
  readonly standIn: boolean;
  ctx: GameContext;
  /** False once it has failed too often. Its published state stays readable. */
  alive: boolean;
  faults: number;
  initMs: number;
  /** CPU time in the current frame, for naming the cause of a hitch. */
  frameMs: number;
  readonly cpuMs: Meter;
}

/** Imports and creates every module. One that cannot be created is replaced by its stand-in and reported. */
export async function createModules(report: (key: ModuleKey, phase: string, error: unknown) => void): Promise<{ modules: Modules; slots: Slot[] }> {
  const made = await Promise.all(moduleKeys.map(async (key) => {
    const entry = table[key];
    let module: GameModule;
    let standIn = false;
    try {
      const code = (switchedOff.has(key) ? null : await entry.load()) as { create?: () => GameModule } | null;
      if (code && typeof code.create !== 'function') throw new Error(`${entry.path}/index.ts does not export create()`);
      module = code ? code.create!() : entry.fallback();
      standIn = code === null;
    } catch (error) {
      report(key, 'create', error);
      module = entry.fallback();
      standIn = true;
    }
    const isDresser = (dresserKeys as ReadonlyArray<string>).includes(key);
    const slot: Slot = {
      key, owner: entry.owner, path: entry.path, module, dresser: isDresser ? (module as WorldModule) : null, standIn,
      ctx: null as unknown as GameContext, alive: true, faults: 0, initMs: 0, frameMs: 0, cpuMs: new Meter(),
    };
    return slot;
  }));
  const modules = Object.fromEntries(made.map((s) => [s.key, s.module])) as unknown as Modules;
  return { modules, slots: made };
}

export const ownerOf = (key: ModuleKey) => table[key];
