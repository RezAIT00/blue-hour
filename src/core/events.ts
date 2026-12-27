import type { EventBus, GameEvents } from '../contracts';

type Type = keyof GameEvents;
type Handler = (e: never) => void;
export interface LoggedEvent { time: number; type: Type; data: unknown }

/** Plain copy of an event, so the log survives the emitter reusing its vectors. */
function plain(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  const v = value as Record<string, unknown>;
  if (v['isVector3'] === true) return { x: v['x'], y: v['y'], z: v['z'] };
  const out: Record<string, unknown> = {};
  for (const key in v) out[key] = plain(v[key]);
  return out;
}

/** What hangs on the player's saved things and not on the flight. The same flight must give the same hash with any savings (O4). */
export const NOT_OF_THE_FLIGHT: ReadonlySet<Type> = new Set<Type>(['jobDone']);

/** Synchronous. Handlers run in the order they subscribed, which is the module order. Emitting allocates only the log entry. */
export class Events implements EventBus {
  /** Everything that happened in this run, for tests and tools. A player's page keeps none of it: a long run would fill the memory. */
  readonly log: LoggedEvent[] = [];
  keepLog = true;
  /** How many events of the flight this run has had, kept or not. */
  count = 0;
  /** Set by the loop: simulated time, and where to send an exception thrown by a handler. */
  time = 0;
  onError: (owner: string, type: Type, error: unknown) => void = (_o, _t, e) => { throw e; };
  /** Name of the module that is being called right now, so a failing handler can be named. */
  owner = 'core';
  /** What each module took to go back to the start, at the last `runReset`, in milliseconds. */
  readonly resetMs: Record<string, number> = {};
  private readonly handlers = new Map<Type, Array<{ fn: Handler; owner: string }>>();

  on<K extends Type>(type: K, fn: (e: GameEvents[K]) => void): () => void {
    let list = this.handlers.get(type);
    if (!list) this.handlers.set(type, (list = []));
    const entry = { fn: fn as Handler, owner: this.owner };
    list.push(entry);
    return () => {
      const at = list.indexOf(entry);
      if (at >= 0) list.splice(at, 1);
    };
  }

  emit<K extends Type>(type: K, e: GameEvents[K]): void {
    if (!NOT_OF_THE_FLIGHT.has(type)) this.count++;
    if (this.keepLog) this.log.push({ time: this.time, type, data: plain(e) });
    const list = this.handlers.get(type);
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const { fn, owner } = list[i]!;
      const start = type === 'runReset' ? performance.now() : 0;
      try {
        (fn as (e: GameEvents[K]) => void)(e);
      } catch (error) {
        this.onError(owner, type, error);
      }
      if (type === 'runReset') this.resetMs[owner] = performance.now() - start;
    }
  }
}
