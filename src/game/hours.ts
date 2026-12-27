/** The long run: what every five hundred metres of the night are about. Taken up by planner.ts, named on the screen by src/ui. Owner: O5. */
import type { HazardKind } from '../contracts';
import type { Bar } from './planner';

/**
 * From `LONG` on the street has hours. Each is `HOUR` metres of the night with a thought of its own: what stands there, how close, how high she flies and what lies in the gaps.
 * The first ones come in this order for everybody, with the weather and the light of index.ts. After them the seed draws, never one of the last three.
 */
export type HourName = 'steam' | 'gutter' | 'works' | 'round' | 'swarm' | 'storm' | 'roofs' | 'lorries';
export interface Hour {
  readonly name: HourName;
  /** Its own phrases. Two of three in this hour are among them, the first always. */
  readonly bars: ReadonlyArray<ReadonlyArray<Bar>>;
  /** Longer or shorter between two bars, and more or less air: 1 and 0 are what the metre gives. */
  readonly beat: number; readonly air: number;
  /** Seen so many times as often as usual, where a phrase leaves it open. */
  /** Checks lead from one gap to the next without a break: they say how high this hour is flown. */
  readonly rows?: true;
  readonly often: Readonly<Partial<Record<HazardKind, number>>>;
}
export const LONG = 600, HOUR = 500;
export const HOURS: ReadonlyArray<Hour> = [
  // Columns stand one behind the other and carry her up to what hangs above them.
  { name: 'steam', beat: 1, air: 0, often: { steam: 2.5, gondola: 1.5, hoist: 1.5 }, bars: [
    [{ way: 'over', height: 0.35, time: 1.1, first: ['steam'] }, { way: 'over', height: 0.55, time: 0.95, first: ['steam'] }, { way: 'gate', height: 0.5, time: 1.1, first: ['steam'], second: ['gondola', 'hoist', 'drone'] }, { way: 'under', height: 0.05, time: 1.25 }],
    [{ way: 'gate', height: 0.42, time: 1.1, first: ['steam'], second: ['hoist', 'gondola', 'drone'] }, { way: 'under', height: 0.05, time: 1.1 }, { way: 'over', height: 0.5, time: 1.15, first: ['steam'] }],
  ] },
  // Rain, and she flies in the spray, under everything that hangs over the shops.
  { name: 'gutter', beat: 0.95, air: 0.05, rows: true, often: { hangingSign: 3, awning: 3, trafficLight: 2, tailLift: 2, pigeons: 1.5, drone: 0.4, steam: 0.7 }, bars: [
    [{ way: 'under', height: 0.02, time: 1, first: ['hangingSign', 'awning'] }, { way: 'over', height: 0.3, time: 1, first: ['tailLift', 'steam'] }, { way: 'under', height: 0, time: 1, first: ['awning', 'hangingSign'] }, { way: 'over', height: 0.34, time: 1, first: ['steam', 'tailLift'] }, { way: 'under', height: 0, time: 1.05, first: ['hangingSign', 'awning'] }],
    [{ way: 'under', height: 0, time: 1, first: ['awning', 'hangingSign'] }, { way: 'gate', height: 0.31, time: 1.05, first: ['tailLift', 'steam'], second: ['hangingSign', 'trafficLight', 'drone'] }, { way: 'under', height: 0, time: 1.05, first: ['hangingSign', 'awning'] }, { way: 'over', height: 0.35, time: 1, first: ['pigeons', 'steam'] }],
  ] },
  // The houses are being done up: tubes to climb over like rungs, and platforms above them.
  { name: 'works', beat: 1, air: 0, often: { scaffoldPole: 3.5, gondola: 2, hoist: 1.5, tailLift: 1.6, drone: 0.3 }, bars: [
    [{ way: 'gate', height: 0.33, time: 1.1, first: ['tailLift', 'steam'], second: ['scaffoldPole'] }, { way: 'gate', height: 0.52, time: 1, first: ['steam', 'tailLift'], second: ['scaffoldPole'] }, { way: 'over', height: 0.7, time: 0.95, first: ['scaffoldPole'] }, { way: 'under', height: 0.05, time: 1.2, first: ['scaffoldPole', 'hoist'] }],
    [{ way: 'over', height: 0.32, time: 1.05, first: ['tailLift', 'steam'] }, { way: 'gate', height: 0.55, time: 1.05, first: ['scaffoldPole'], second: ['gondola', 'hoist', 'drone'] }, { way: 'under', height: 0.05, time: 1.15, first: ['scaffoldPole'] }, { way: 'gate', height: 0.4, time: 1.1, first: ['steam', 'tailLift'], second: ['scaffoldPole', 'gondola'] }],
  ] },
  // First light, and everybody wants something: few hazards, wide apart, and an order in nearly every window.
  { name: 'round', beat: 1.5, air: 0.4, often: { drone: 0.5, tailLift: 1.5 }, bars: [
    [{ way: 'under', height: 0.1, time: 1 }, { way: 'over', height: 0.42, time: 1, first: ['tailLift', 'steam'] }, { way: 'under', height: 0.25, time: 1 }],
    [{ way: 'over', height: 0.4, time: 1, first: ['steam', 'gondola'] }, { way: 'under', height: 0.05, time: 1 }, { way: 'over', height: 0.55, time: 1, first: ['gondola', 'tailLift'] }],
  ] },
  // Parcel drones on their own round, a whole flight of them. Small ones, quickly one after the other, with more air.
  { name: 'swarm', beat: 0.93, air: 0.3, often: { drone: 6, steam: 0.3, gondola: 0.5 }, bars: [
    [{ way: 'gate', height: 0.35, time: 1.1, first: ['drone'], second: ['drone'] }, { way: 'gate', height: 0.55, time: 1, first: ['drone'], second: ['drone'] }, { way: 'gate', height: 0.36, time: 1, first: ['drone'], second: ['drone'] }, { way: 'under', height: 0.05, time: 1.05, first: ['drone'] }],
    [{ way: 'over', height: 0.45, time: 1, first: ['drone'] }, { way: 'under', height: 0.25, time: 0.95, first: ['drone'] }, { way: 'over', height: 0.62, time: 1, first: ['drone'] }, { way: 'gate', height: 0.42, time: 1.05, first: ['drone'], second: ['drone'] }],
  ] },
  // It has grown dark again. Everything that swings on a rope, over steam.
  { name: 'storm', beat: 1, air: 0, often: { hoist: 3, gondola: 2.5, trafficLight: 2, hangingSign: 1.5, steam: 1.5, drone: 0.5 }, bars: [
    [{ way: 'under', height: 0.35, time: 1.05, first: ['hoist', 'gondola'] }, { way: 'over', height: 0.45, time: 1.05, first: ['steam', 'tailLift'] }, { way: 'under', height: 0.05, time: 1.1, first: ['hangingSign', 'trafficLight', 'hoist'] }],
    [{ way: 'gate', height: 0.36, time: 1.1, first: ['tailLift'], second: ['hoist', 'gondola'] }, { way: 'under', height: 0.05, time: 1 }, { way: 'gate', height: 0.45, time: 1.15, first: ['steam'], second: ['gondola', 'hoist'] }],
  ] },
  // Up at the fourth floor, over what shuts the street below, and once all the way down.
  { name: 'roofs', beat: 1.02, air: 0.05, rows: true, often: { gondola: 3, drone: 1.6, tailLift: 1.5, hoist: 0.4, awning: 0.3, hangingSign: 0.4 }, bars: [
    [{ way: 'over', height: 0.7, time: 1.3, first: ['tailLift'], queue: true }, { way: 'over', height: 0.86, time: 0.95, first: ['scaffoldPole', 'gondola', 'drone'] }, { way: 'gate', height: 0.62, time: 1, first: ['drone', 'gondola'], second: ['drone', 'gondola'] }, { way: 'over', height: 0.8, time: 1.05, first: ['tailLift'], queue: true }],
    [{ way: 'gate', height: 0.55, time: 1.2, first: ['tailLift'], second: ['gondola', 'drone'], queue: true }, { way: 'over', height: 0.84, time: 1.05, first: ['gondola', 'drone', 'scaffoldPole'] }, { way: 'over', height: 0.72, time: 1, first: ['tailLift'], queue: true }, { way: 'under', height: 0, time: 1.75 }, { way: 'over', height: 0.66, time: 1.5, first: ['tailLift'], queue: true }],
  ] },
  // The market is on its way: one lorry behind the other, their loads on the hoists above them, and the pigeons that live on what falls off.
  { name: 'lorries', beat: 0.95, air: 0.05, often: { tailLift: 5, hoist: 2.5, pigeons: 3, drone: 0.5, steam: 0.4 }, bars: [
    [{ way: 'over', height: 0.32, time: 1.05, first: ['tailLift'] }, { way: 'gate', height: 0.36, time: 1.05, first: ['tailLift'], second: ['hoist', 'gondola', 'scaffoldPole'] }, { way: 'over', height: 0.32, time: 1, first: ['tailLift'] }, { way: 'under', height: 0, time: 1 }],
    [{ way: 'over', height: 0.3, time: 1, first: ['pigeons', 'tailLift'] }, { way: 'over', height: 0.4, time: 1, first: ['tailLift'] }, { way: 'under', height: 0.02, time: 1.05, first: ['hoist', 'trafficLight', 'gondola'] }, { way: 'over', height: 0.55, time: 1.15, first: ['tailLift', 'drone'] }],
  ] },
];

/** The hour she is flying in, for the screen. */
export const now: { hour: HourName | null } = { hour: null };
