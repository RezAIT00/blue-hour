import type { HazardKind, PersonNear, Surface } from '../contracts';
import type { Frame } from './frame';
import type { Source } from './listener';

// A plain packet has dozens of keys and up to twelve moving objects to
// structured-clone every picture. Keep the same double precision, and let
// MessagePort copy one contiguous buffer. Events still travel individually.
const hazards: HazardKind[] = ['hoist', 'gondola', 'scaffoldPole', 'tailLift', 'drone',
  'trafficLight', 'hangingSign', 'awning', 'steam', 'pigeons'];
const surfaces: Surface[] = ['asphalt', 'block', 'pavement', 'ironPlate', 'vaultGlass', 'puddle',
  'castIron', 'steel', 'timber', 'cloth', 'cardboard', 'glass', 'brick', 'rubber', 'body'];
type NumericKey = { [K in keyof Frame]: Frame[K] extends number ? K : never }[keyof Frame];
const keys = [
  'time', 'seed', 'distance', 'speed', 'altitude', 'thrust', 'spool', 'valve', 'nozzleHeat',
  'left', 'right', 'open', 'shopL', 'shopR', 'crossing', 'block', 'at',
  'windowId', 'windowLevel', 'crossingSign', 'awning', 'landing', 'cornice',
  'drainPeak', 'drainSince', 'drainLeft', 'drainRain', 'curbMic', 'micBehind', 'micPan',
  'wet', 'wash', 'water', 'waterPan', 'waterLeft', 'waterRight', 'rain', 'wind', 'night', 'turbine',
] satisfies NumericKey[];

const machines = 8, walkers = 4;
export const packet = () => new Float64Array(keys.length + 4 + machines * 7 + walkers * 7);

export function pack(f: Frame, out: Float64Array) {
  // Keep direct reads on the game thread. Looping over all 40 property
  // names erases the fixed shape of the frame. The receiver uses keys
  // above, so the round-trip test also guards this field order.
  let j = 0;
  out[j++] = f.time; out[j++] = f.seed; out[j++] = f.distance; out[j++] = f.speed;
  out[j++] = f.altitude; out[j++] = f.thrust; out[j++] = f.spool; out[j++] = f.valve;
  out[j++] = f.nozzleHeat; out[j++] = f.left; out[j++] = f.right; out[j++] = f.open;
  out[j++] = f.shopL; out[j++] = f.shopR; out[j++] = f.crossing; out[j++] = f.block;
  out[j++] = f.at; out[j++] = f.windowId; out[j++] = f.windowLevel; out[j++] = f.crossingSign;
  out[j++] = f.awning; out[j++] = f.landing; out[j++] = f.cornice; out[j++] = f.drainPeak;
  out[j++] = f.drainSince; out[j++] = f.drainLeft; out[j++] = f.drainRain; out[j++] = f.curbMic;
  out[j++] = f.micBehind; out[j++] = f.micPan; out[j++] = f.wet; out[j++] = f.wash;
  out[j++] = f.water; out[j++] = f.waterPan; out[j++] = f.waterLeft; out[j++] = f.waterRight;
  out[j++] = f.rain; out[j++] = f.wind; out[j++] = f.night; out[j++] = f.turbine;
  out[j++] = +f.flying | (+f.stopping << 1) | (+f.running << 2);
  out[j++] = surfaces.indexOf(f.surface);
  const n = Math.min(machines, f.sources.length);
  out[j++] = n;
  for (let i = 0; i < n; i++) {
    const v = f.sources[i];
    out[j++] = v.id; out[j++] = hazards.indexOf(v.kind);
    out[j++] = v.x; out[j++] = v.y; out[j++] = v.ahead; out[j++] = v.height; out[j++] = v.size;
  }
  const m = Math.min(walkers, f.people.length);
  out[j++] = m;
  for (let i = 0; i < m; i++) {
    const v = f.people[i];
    out[j++] = v.id; out[j++] = v.x; out[j++] = v.ahead; out[j++] = v.gait;
    out[j++] = v.shoe; out[j++] = +v.umbrella; out[j++] = v.glance;
  }
  return out;
}

// Keep every pose allocated, including those currently out of earshot.
// The film printer bypasses this path and retains its diagnostic edge field.
export function receiver(f: Frame) {
  const sources = Array.from({ length: machines }, (): Source =>
    ({ id: 0, kind: 'hoist', x: 0, y: 0, ahead: 0, height: 0, size: 0 }));
  const people = Array.from({ length: walkers }, () =>
    ({ id: 0, x: 0, ahead: 0, gait: 0, shoe: 0 as PersonNear['shoe'], umbrella: false, glance: 0 }));
  const near: PersonNear[] = [];
  f.people = near;
  return (data: Float64Array) => {
    let j = 0;
    for (; j < keys.length; j++) f[keys[j]] = data[j];
    const flags = data[j++];
    f.flying = !!(flags & 1); f.stopping = !!(flags & 2); f.running = !!(flags & 4);
    f.surface = surfaces[data[j++]];
    const n = data[j++];
    for (let i = 0; i < n; i++) {
      const v = sources[i];
      v.id = data[j++]; v.kind = hazards[data[j++]];
      v.x = data[j++]; v.y = data[j++]; v.ahead = data[j++]; v.height = data[j++]; v.size = data[j++];
      f.sources[i] = v;
    }
    f.sources.length = n;
    const m = data[j++];
    for (let i = 0; i < m; i++) {
      const v = people[i];
      v.id = data[j++]; v.x = data[j++]; v.ahead = data[j++]; v.gait = data[j++];
      v.shoe = data[j++] as PersonNear['shoe']; v.umbrella = !!data[j++]; v.glance = data[j++];
      near[i] = v;
    }
    near.length = m;
    return f;
  };
}
