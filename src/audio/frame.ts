import type { GameContext, LedgeSpot, PersonNear, Surface } from '../contracts';
import type { Source } from './listener';

const empty: readonly PersonNear[] = [];

// A block has up to a hundred ledges. Index their audible spans once,
// keeping overlaps in facade order for identical ties at the corners.
const spans = new WeakMap<readonly LedgeSpot[], LedgeSpot[][]>();
const none: readonly LedgeSpot[] = [];
function nearLedges(all: readonly LedgeSpot[], at: number) {
  let bins = spans.get(all);
  if (!bins) {
    bins = [];
    for (const ledge of all) {
      const reach = .5 * ledge.width + 5.5;
      const first = Math.max(0, Math.floor((ledge.at-reach)/6));
      const last = Math.floor((ledge.at+reach)/6);
      for (let i = first; i <= last; i++) (bins[i] ??= []).push(ledge);
    }
    spans.set(all, bins);
  }
  return bins[Math.floor(at/6)] ?? none;
}

// Reuse the same snapshot. World coordinates never cross the port.
export function newFrame() {
  return {
    sources: [] as Source[],
    people: empty,
    time: 0, seed: 1, distance: 0, speed: 0, altitude: 0, thrust: 0, spool: .35,
    valve: -1, nozzleHeat: -1, // -1 for a take without a measured value
    flying: false, stopping: false, running: false, surface: 'asphalt' as Surface,
    left: 9.15, right: 9.15, open: 0, shopL: 0, shopR: 0, crossing: 50,
    block: -1, at: 0, windowId: -1, windowLevel: 0, crossingSign: 0,
    awning: 0, landing: 0, cornice: 0, drainPeak: -1, drainSince: 0, drainLeft: 0, drainRain: 0,
    curbMic: 0, micBehind: 0, micPan: 0,
    wet: 0, wash: 0, water: 0, waterPan: 0, waterLeft: 0, waterRight: 0, rain: 0, wind: 0, night: 0, turbine: 0,
  };
}
export type Frame = ReturnType<typeof newFrame>;

// Film inserts can hold a low, sideways view while she flies away. Let
// the jets recede and keep the returning water at the camera. The usual
// chase camera and interactive runs stay with the courier throughout.
export function placeMic(frame: Frame, ctx: GameContext) {
  const { camera, interpolated: { position: p } } = ctx;
  const x = p.x - camera.position.x, z = p.z - camera.position.z;
  const high = camera.position.y - p.y + frame.altitude;
  const q = camera.quaternion;
  const right = x*(1 - 2*(q.y*q.y + q.z*q.z)) + z*2*(q.x*q.z - q.y*q.w);
  frame.curbMic = Math.max(0, Math.min(1, (Math.abs(x)-2.2)/1.1, (1.55-high)/.68));
  frame.micBehind = -z;
  frame.micPan = right / Math.sqrt(x*x + z*z + 1);
}

export function readFrame(a: Frame, ctx: GameContext, time: number) {
  const { interpolated, courier, air, run, light, pieces, layout } = ctx;
  const x = interpolated.position.x, distance = interpolated.distance;
  a.time = time;
  a.curbMic = a.micBehind = a.micPan = 0;
  a.distance = distance;
  a.speed = courier.speed;
  a.altitude = courier.altitude;
  a.thrust = courier.thrust;
  a.spool = courier.spool;
  a.valve = courier.burning ? 1 : 0;
  const heat = 'nozzleHeat' in air ? air.nozzleHeat : undefined;
  a.nozzleHeat = typeof heat === 'number' ? heat : -1;
  a.flying = run.phase === 'flying';
  a.stopping = run.phase === 'over';
  a.running = a.flying && courier.grounded && !courier.burning && courier.speed > 1;
  a.surface = courier.surface;
  a.wash = air.downwash.strength;
  a.wet = air.downwash.surface === 'puddle' || a.surface === 'puddle' ? 1 : light.wetness;
  a.wind = Math.hypot(air.wind.x, air.wind.z);
  a.rain = light.rain ?? run.rain;
  a.drainPeak = air.drains?.peak ?? -1;
  a.drainSince = air.drains?.since ?? 0;
  a.drainRain = air.drains?.rain ?? 0;
  a.drainLeft = air.drains?.left ?? 0;
  a.people = ctx.people ?? empty;
  a.night = run.night;
  a.turbine = run.turbine;
  const defaultFronts = layout.blocks.canalGrand.fronts;
  a.left = Math.max(1, x - defaultFronts.left);
  a.right = Math.max(1, defaultFronts.right - x);
  a.open = a.shopL = a.shopR = 0;
  a.block = a.windowId = -1;
  a.at = a.windowLevel = 0;
  a.awning = a.landing = a.cornice = 0;
  a.crossing = 50;
  a.crossingSign = 0;
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i], at = distance - piece.startDistance;
    // Sound escapes around the corner a few metres before the building line.
    if (piece.crossing) {
      const centre = at - piece.length * .5;
      if (Math.abs(centre) < Math.abs(a.crossing)) {
        a.crossing = centre;
        a.crossingSign = piece.seed & 1 ? 1 : -1;
      }
      const u = Math.max(0, Math.min(1, .5 + Math.min(at, piece.length - at) / 9));
      a.open = Math.max(a.open, u * u * (3 - 2 * u));
    }
    // A corner address is still audible from the crossing. Keep the room
    // with its own hatch until the blind falls, independently of shops.
    if (piece.deliveries && at > -13 && at < piece.length + 13) {
      for (let j = 0; j < piece.deliveries.length; j++) {
        const d = piece.deliveries[j], dz = d.at - distance;
        if (Math.abs(dz) >= 13 || d.state === 'missed') continue;
        const dy = d.hatch.y - courier.altitude - 1.25;
        const strength = (1 - dz * dz / 169) ** 2 / (1 + .09 * dy * dy);
        if (strength > Math.abs(a.windowLevel)) {
          a.windowId = d.id;
          a.windowLevel = d.hatch.side === 'left' ? -strength : strength;
        }
      }
    }
    if (at < 0 || at >= piece.length) continue;
    a.at = at;
    if (piece.block) a.block = piece.block === 'canalGrand' ? 0 : 1;
    const plan = piece.block ? layout.blocks[piece.block] : layout.crossings[piece.crossing!];
    a.left = Math.max(1, x - plan.fronts.left);
    a.right = Math.max(1, plan.fronts.right - x);
    // The same slipping edge as S4's drips. Only the loudest nearby
    // surface of each material crosses the audio port. Sign gives side.
    let awning = 0, landing = 0, cornice = 0;
    const ledges = plan.ledges && nearLedges(plan.ledges, at);
    if (ledges) for (let j = 0; j < ledges.length; j++) {
      const l = ledges[j], gap = Math.max(0, Math.abs(l.at - at) - .5 * l.width);
      if (gap >= 5.5 || (l.kind === 'awning' && l.out < .55)) continue;
      const dy = l.y - a.altitude - 1.25;
      const loss = l.kind === 'cornice' ? .003 : .056;
      const level = (1 - gap * gap / 30.25) ** 2 / (1 + loss * dy * dy);
      const signed = l.side === 'left' ? -level : level;
      if (l.kind === 'landing') {
        if (level > Math.abs(landing)) landing = signed;
      } else if (l.kind === 'awning') {
        if (level > Math.abs(awning)) awning = signed;
      } else if (level > Math.abs(cornice)) cornice = signed;
    }
    a.awning = awning;
    a.landing = landing;
    a.cornice = cornice;
    // An open delivery address may sit in a dark facade. Only an
    // explicitly lit shop has a room audible through its window.
    const lights=plan.lights;
    if (!lights) continue;
    const speed = Math.max(6, a.speed);
    for (let j = 0; j < lights.length; j++) {
      const spot = lights[j];
      if (spot.kind !== 'shop') continue;
      const dz = Math.abs(at - spot.at);
      if (dz >= .95 * speed) continue;
      const span = Math.max(.69 * speed, Math.min(.95 * speed, 4 + .46 * spot.width));
      if (dz >= span) continue;
      const t = 1 - dz/span, dy = courier.altitude + 1.4 - spot.y;
      const energy = t*t*(3 - 2*t) * Math.min(1, 7.62/Math.max(1, Math.abs(x-spot.x))) / (1+.088*dy*dy);
      if (spot.side === 'left') a.shopL = Math.max(a.shopL, energy);
      else a.shopR = Math.max(a.shopR, energy);
    }
  }
}
