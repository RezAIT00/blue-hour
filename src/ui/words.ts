/** What the screens say, and when. No page needed, so that it can be tested. Owner: O5. */
import type { HazardKind } from '../contracts';
import type { HourName } from '../game/hours';

export type Device = 'keys' | 'mouse' | 'touch' | 'pad';
export const BUTTON: Readonly<Record<Device, string>> = { keys: 'the space bar', mouse: 'the mouse button', touch: 'the screen', pad: 'any button' };
export const HOLD: Readonly<Record<Device, string>> = { keys: 'Hold the space bar', mouse: 'Hold the mouse button', touch: 'Hold anywhere', pad: 'Hold any button' };

const STOPPED: Readonly<Record<HazardKind | 'street', string>> = {
  hoist: 'a hoist', gondola: 'a window cleaner\u2019s platform', scaffoldPole: 'a scaffold pole', tailLift: 'a truck', drone: 'a drone', trafficLight: 'a traffic light',
  hangingSign: 'a hanging sign', awning: 'an awning', steam: 'steam', pigeons: 'pigeons', street: 'the street',
};
export const stoppedBy = (kind: HazardKind | 'street'): string => `Stopped by ${STOPPED[kind]}`;

const FLOORS = ['', 'ground floor', 'second floor', 'third floor', 'fourth floor', 'fifth floor'];
/** "36 floor 2 window 6" as somebody writes it on a parcel. */
export function address(name: string): string {
  const m = /^(\S+) floor (\d+)/.exec(name);
  return m ? `No. ${m[1]!.split('-')[0]}, ${FLOORS[Number(m[2])] ?? `floor ${m[2]}`}` : name;
}
/** What the next five hundred metres are about. */
export const HOUR: Readonly<Record<HourName, string>> = {
  steam: 'Steam lifts you', gutter: 'Low under the signs', works: 'Scaffolding ahead', round: 'Every window has ordered',
  swarm: 'A flight of drones', storm: 'A load on every hoist', roofs: 'Up to the fourth floor', lorries: 'Trucks, one behind the other',
};
export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export interface Moment { readonly burning: boolean; readonly altitude: number; readonly climb: number; readonly time: number; /** Metres to the next open address, or Infinity. */ readonly address: number }
/** Seconds that a line of four words stays at least. */
const READ = 1.3;
/** The first metres teach the button. Each line stays until she has done it, not until a clock runs out. */
export class Lessons {
  private presses = 0;
  private held = 0;
  private was = false;
  private since = 0;
  /** Seconds that the button has been left alone. */
  private idle = 0;
  /** When the first line came up. It stays long enough to be read, also when she has understood at once. */
  private told = -1;
  /** She has thrown one already, on whatever lesson. */
  private threw = false;
  /** How many are learnt: 0 hold, 1 let go, 2 short presses, 3 the address, 4 all. */
  constructor(public learnt = 0) {}
  begin(): void { this.presses = this.held = this.since = this.idle = 0; this.told = -1; this.was = false; }
  private next(m: Moment): void { this.learnt++; this.since = m.time; this.presses = 0; }
  /** What to say now. */
  step(m: Moment, dt: number, device: Device): string {
    if (m.burning && !this.was) this.presses++;
    this.was = m.burning;
    if (m.burning) { this.held += dt; this.idle = 0; } else this.idle += dt;
    // The first window comes when it comes: from the moment she can rise, it goes before the rest.
    if (this.learnt > 0 && this.learnt < 4 && !this.threw && m.address < 45) return 'Fly level with the open window, she throws by herself';
    switch (this.learnt) {
      case 0:
        // The title has said it already. Only who waits is told again.
        if (this.told < 0 && this.idle > 0.6) this.told = m.time;
        if (this.held > 0.3 && m.altitude > 1 && (this.told < 0 || m.time - this.told > READ)) this.next(m);
        return this.told < 0 ? '' : `${HOLD[device]}: she rises`;
      case 1:
        if (!m.burning && m.climb < -1.5 && m.time - this.since > READ) this.next(m);
        return 'Let go: she falls';
      case 2:
        if (this.presses >= 4 || m.time - this.since > 7) this.next(m);
        return 'Short presses keep her level';
      case 3:
        if (this.threw) this.learnt = 4;
        return '';
      default: return '';
    }
  }
  delivered(): void { this.threw = true; if (this.learnt === 3) this.learnt = 4; }
}
