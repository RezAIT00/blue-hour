/**
 * The rules of a run: she flies, meets things, delivers, collects, and is stopped. Owner: O5.
 * flight.ts how she flies, planner.ts what stands in the street, meet.ts what touches her, parcel.ts what she throws, pilot.ts plays.
 */
import { Quaternion, Vector3 } from 'three';
import type { CourierMode, CourierState, GameContext, GameRules, GroundHit, HazardSpec, HelperKind, RunState, SolidShape, Surface, TokenSpec } from '../contracts';
import { landsIn, liftFlight, newFlight, paceAt, stepFlight, TOP, TURBINES } from './flight';
import { type Contact, Meet } from './meet';
import { Pilot } from './pilot';
import { Parcel, trayOf } from './parcel';
import { BRIDGE, MIDDLE, type Mutable, type Piece, Planner, SHOWN, THROW } from './planner';
import { kept, load, offer, save } from './kept';
import { now } from './hours';
import { NEVER } from './shapes';
import { strike, unstruck } from './struck';
import { type Job, most, openJobs, settle, type Tally, tally, wearOwn, worn } from './workshop';

const AHEAD = 280, BEHIND = 62;
const LAUNCH = 0.3, LANDING = 0.25, FEET = 0.24; // seconds
const TOKEN = 0.85, COIL = 7;                    // metres from her middle: where a token is hers, and how far the Coil reaches
const HATCH_SPARE = 0.75;                        // metres that a throw forgives above and below the opening
const LATEST = 5;                                // metres before a window where she can throw no more
const NEAR = 0.6, WARN = 1.5;
const FORGIVEN = 1.1;                            // seconds in which nothing can hit her again
const HELP: Readonly<Record<HelperKind, number>> = { longExposure: 4.5, secondSkin: 30, coil: 9 };
const SLOW_TIME = 0.55;
const REST_SPEED = 0.25, REST_TIME = 0.35, LONGEST_FALL = 3.2;
/** For so many seconds after something bore her she sinks no faster than this, m/s. */
const SETTLES = 0.25, SETTLING = 0.9;

type Courier = Mutable<CourierState> & { hit: Mutable<NonNullable<CourierState['hit']>> | null };

export function create(): GameRules {
  const flight = newFlight(), meet = new Meet(), pilot = new Pilot(), parcel = new Parcel();
  const courier: Courier = {
    position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3(), speed: 0, distance: 0, altitude: 0, mode: 'ready', modeTime: 0, burning: false,
    thrust: 0, spool: 0.35, grounded: true, surface: 'asphalt', landsIn: null, hit: null, wetness: 0,
  };
  const run: Mutable<RunState> = { phase: 'ready', score: 0, best: 0, tokens: 0, deliveries: 0, multiplier: 1, helper: null, shielded: false, timeScale: 1, night: 0, rain: 0, turbine: 0, finish: 0 };
  const pieces: Piece[] = [];
  const hit = { hazard: -1, point: new Vector3(), normal: new Vector3(0, 0, 1), speed: 0, surface: 'asphalt' as Surface, time: 0, forgiven: false };
  const helper = { kind: 'coil' as HelperKind, left: 0, length: 0 };
  const ground: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'asphalt', wetness: 1, waterDepth: 0 };
  const move = new Vector3(), none = new Vector3(), shifted = new Vector3(), at = new Vector3(), aside = new Vector3(), pitch = new Vector3(1, 0, 0);
  let planner: Planner | null = null, started = false, streak = 0, tokenStreak = 0, warned = -1, inPiece = -1, sinceLanded = 9, sinceLaunch = 9, still = 0, afterHit = 0, bonus = 0, seed = 0, moved = false, lifted = -1, grazed = -1, reached = 0;
  let done: Tally = tally(), open: Job[] = [], record = false;

  const mode = (m: CourierMode) => {
    if (courier.mode === m) return;
    courier.mode = m;
    courier.modeTime = 0;
  };
  /** Jobs are paid the moment they are done, so that she can be told while she flies. */
  const jobs = (ctx: GameContext) => { for (const j of settle(open, done)) ctx.events.emit('jobDone', { job: j.id }); };
  const count = (ctx: GameContext, metres: number, dt: number) => {
    done.metres = flight.distance;
    done.tokens = run.tokens;
    done.deliveries = run.deliveries;
    done.row = streak;
    if (flight.grounded) { done.run += metres; done.flown = done.aloft = 0; } else {
      done.flown += metres;
      if (flight.y < 0.5) done.skim += dt;
    }
    if (open.length) jobs(ctx);
  };
  /** What she has on, or what a tool wants to see. */
  const wear = ({ forced }: GameContext) => {
    run.turbine = forced.turbine ?? worn.turbine;
    run.finish = forced.finish ?? worn.finish;
    run.jacket = forced.jacket ?? worn.jacket;
  };
  const help = (kind: HelperKind) => {
    helper.kind = kind;
    helper.left = helper.length = HELP[kind];
    run.helper = helper;
    run.shielded = kind === 'secondSkin';
  };
  /** How many flights are behind her: the first ones have a kinder street. A tool also begins with an empty book and wants everybody's, unless it asks: `forced.runs`, or `?runs=0` in the address. */
  const behind = ({ forced }: GameContext): number => {
    const asked = (forced as { readonly runs?: number | null }).runs;
    if (asked != null) return asked;
    if (typeof location === 'undefined') return BRIDGE;
    const wants = new URLSearchParams(location.search), runs = wants.get('runs');
    if (runs !== null) return Number(runs) + flown;
    return wants.has('harness') || wants.has('seed') ? BRIDGE : kept.runs;
  };
  /** Metres and claim checks go into the book the moment she is stopped, or when she gives up: whoever starts again at once loses nothing. */
  let flown = 0;
  const close = () => {
    record = offer(reached);
    run.best = kept.metres;
    kept.checks += run.tokens;
    // Whoever gives up in the first half-minute has not had it yet.
    if (run.phase === 'over' || reached > 300) { kept.runs++; flown++; }
    save();
  };
  const last = () => pieces[pieces.length - 1]!;
  const lay = (ctx: GameContext) => {
    while (pieces.length === 0 || last().startDistance + last().length < flight.distance + AHEAD) {
      const piece = planner!.next(pieces.length ? last() : null);
      pieces.push(piece);
      meet.learn(ctx, piece);
    }
    while (pieces[0]!.startDistance + pieces[0]!.length < flight.distance - BEHIND) meet.forget(pieces.shift()!);
  };
  /** What she stands on, or what lies straight below her. */
  const feel = (ctx: GameContext) => { courier.surface = ctx.street.ground(courier.position.x, courier.position.z, ground) ? ground.surface : 'asphalt'; };
  const night = (ctx: GameContext) => {
    const d = flight.distance, { forced } = ctx, ramp = (a: number, b: number) => { const t = Math.max(0, Math.min(1, (d - a) / (b - a))); return t * t * (3 - 2 * t); };
    // After first light the weather comes back, and with it the dark: for a kilometre and a quarter, and again every 2600 metres.
    const round = d < 3000 ? 0 : 3000 + Math.floor((d - 3000) / 2600) * 2600, storm = round ? ramp(round, round + 260) * (1 - ramp(round + 1150, round + 1450)) : 0;
    run.night = forced.night ?? ramp(450, 680) + ramp(1750, 2050) - 0.6 * storm;
    run.rain = forced.rain ?? Math.max(ramp(760, 880) * (1 - ramp(1500, 1700)), storm);
  };

  /** Copies the flight to what everybody reads. */
  const show = (ctx: GameContext) => {
    const c = courier, road = ctx.street.roadHeight(flight.distance);
    c.distance = flight.distance;
    c.altitude = flight.y;
    c.position.y = road + flight.y;
    c.velocity.set(0, flight.v, -flight.speed);
    c.speed = flight.speed;
    c.thrust = flight.thrust;
    c.spool = flight.spool;
    c.grounded = flight.grounded;
    c.landsIn = landsIn(flight);
    c.orientation.setFromAxisAngle(pitch, Math.max(-0.12, Math.min(0.12, flight.v * 0.011)) - (flight.grounded ? 0.02 : 0.05 * flight.thrust));
  };

  /** The Coil: what is near comes to her, slowly at first, and what she has already passed runs after her. */
  const pull = (t: Mutable<TokenSpec>, d: number, middle: number, dt: number) => {
    const x = t.at - d, y = t.y - middle, away = Math.hypot(x, y);
    if (away > COIL || away < 0.05) return;
    const go = Math.min(away, (5 + 17 * (1 - away / COIL)) * dt), behind = Math.max(0, Math.min(1, (1.5 - x) / 2));
    t.at += flight.speed * dt * behind - (x / away) * go;
    t.y -= (y / away) * go;
  };
  const collect = (ctx: GameContext, from: number, dt: number) => {
    const { events } = ctx, c = courier, d = flight.distance, middle = flight.y + MIDDLE, road = c.position.y - flight.y;
    const coil = run.helper?.kind === 'coil';
    for (const p of pieces) {
      if (p.startDistance > d + 24 || p.startDistance + p.length < from - 1) continue;
      for (const t of p.tokens) {
        if (coil && !t.taken) pull(t, d, middle, dt);
        if (t.taken || t.at > d + TOKEN * 0.7 || t.at < from - 0.8) continue;
        if (Math.hypot(t.at - d, t.y - middle) > TOKEN) {
          if (t.at < d - 0.7) tokenStreak = 0;
          continue;
        }
        t.taken = true;
        run.tokens++;
        tokenStreak++;
        bonus += 2 * run.multiplier;
        events.emit('tokenTaken', { token: t.id, position: at.set(0, road + t.y, c.position.z + d - t.at), streak: tokenStreak });
      }
      for (const h of p.helpers) {
        if (h.taken || h.at > d + 0.8 || h.at < from - 0.8 || Math.abs(h.y - middle) > 1.1) continue;
        h.taken = true;
        if (run.helper) events.emit('helperEnded', { helper: run.helper.kind });
        done.helpers++;
        help(h.kind);
        events.emit('helperTaken', { helper: h.kind, position: at.set(0, road + h.y, c.position.z + d - h.at) });
      }
      for (const a of p.deliveries) {
        if (a.state !== 'open' || a === parcel.to) continue;
        const left = a.at - d, v = Math.max(flight.speed, 6);
        if (left > SHOWN + v * THROW) continue;
        if (left > LATEST && !parcel.to) {
          // The first moment in which she is level enough.
          if (Math.abs(middle - a.hatch.y) > a.hatch.height / 2 + HATCH_SPARE) continue;
          const seconds = parcel.throw(a, left, v);
          trayOf(a.hatch, aside);
          aside.y += road;
          aside.z = c.position.z - left;
          events.emit('parcelThrown', { delivery: a.id, from: at.set(0, c.position.y + MIDDLE, c.position.z), to: aside, seconds });
        } else if (left <= 0) {
          a.state = 'missed';
          streak = 0;
          run.multiplier = 1;
          trayOf(a.hatch, aside);
          aside.y += road;
          aside.z = c.position.z - left;
          events.emit('deliveryMissed', { delivery: a.id, position: aside });
        }
      }
    }
  };
  /** The parcel lies in the tray. Also when she has met something after the throw: thrown is thrown. */
  const arrive = (ctx: GameContext) => {
    const a = parcel.to!, c = courier;
    parcel.to = null;
    a.state = 'done';
    streak++;
    done.aloft++;
    run.deliveries++;
    run.tokens += TURBINES[run.turbine]!.tips;
    run.multiplier = Math.min(8, 1 + streak);
    bonus += 50 * run.multiplier;
    run.score = Math.floor(flight.distance) + bonus;
    trayOf(a.hatch, aside);
    aside.y += ctx.street.roadHeight(a.at);
    aside.z = c.position.z + c.distance - a.at;
    ctx.events.emit('delivered', { delivery: a.id, position: aside, streak });
  };
  const warn = (ctx: GameContext) => {
    for (const p of pieces) for (const h of p.hazards) {
      if (h.id <= warned) continue;
      const away = (h.at - flight.distance) / Math.max(flight.speed, 1);
      if (away > WARN) return;
      warned = h.id;
      if (away > 0) ctx.events.emit('hazardAhead', { hazard: h.id, kind: h.kind, position: at.set(h.x, ctx.street.roadHeight(h.at) + h.y, courier.position.z + flight.distance - h.at), inSeconds: away });
    }
  };
  const passed = (ctx: GameContext) => {
    for (const p of meet.passes) {
      if (p.id === -1 || flight.distance < p.until) continue;
      if (p.kind === 'hoist') done.hoists++;
      if (p.least < NEAR && p.least > 0 && ctx.hazards.get(p.kind)?.effect === 'solid') {
        done.near++;
        bonus += Math.round(10 * run.multiplier);
        ctx.events.emit('nearMiss', { hazard: p.id, kind: p.kind, position: p.point, missedBy: p.least });
      }
      p.id = -1;
    }
  };

  /** She has met something solid after `t` of this step. */
  const stop = (ctx: GameContext, forgiven: boolean, time: number) => {
    const c = courier, s = meet.solid, { events } = ctx, part = ctx.courierVisual.body[s.body]!.part;
    hit.hazard = s.hazard;
    hit.point.copy(s.point);
    hit.normal.copy(s.normal);
    hit.speed = Math.max(0, -(c.velocity.x * s.normal.x + c.velocity.y * s.normal.y + c.velocity.z * s.normal.z));
    hit.surface = s.shape?.surface ?? 'steel';
    hit.time = 0;
    hit.forgiven = forgiven;
    c.hit = hit;
    events.emit('hit', { hazard: s.hazard, kind: s.kind, part, position: hit.point, normal: hit.normal, speed: hit.speed, surface: hit.surface, forgiven });
    for (const p of ctx.pieces) for (const h of p.hazards) if (h.id === s.hazard) strike(ctx.hazards.get(h.kind)!, h, time, s.point.y - ctx.street.roadHeight(h.at), hit.speed * Math.max(0, s.normal.z), -c.velocity.z, forgiven);
    if (s.kind === 'drone') events.emit('broke', { what: 'drone', hazard: s.hazard, position: hit.point, velocity: at.copy(c.velocity).multiplyScalar(0.4) });
    if (forgiven) return;
    // The way into the surface ends here. A little comes back, along it she loses half.
    const into = c.velocity.dot(hit.normal);
    c.velocity.addScaledVector(hit.normal, -into * 1.12);
    at.copy(hit.normal).multiplyScalar(c.velocity.dot(hit.normal));
    c.velocity.sub(at).multiplyScalar(0.45).add(at);
    c.velocity.x = Math.max(-1.5, Math.min(1.5, c.velocity.x));
    if (c.burning) events.emit('burnEnded', { position: c.position });
    c.burning = false;
    still = afterHit = 0;
    slip.time = under.time = under.borne = -1;
    under.hazard = -1;
    reached = c.distance;
    run.phase = 'over';
    close();
    run.timeScale = 1;
    run.helper = null;
    mode('hit');
  };
  /** What she lies on: a load on its rope or a tail lift goes on moving, and takes her with it. */
  const under: { hazard: number; shape: SolidShape | null; time: number; borne: number } = { hazard: -1, shape: null, time: 0, borne: -1 };
  /** Nobody comes to rest on a pole, a sign or a drone: she goes over the side she hangs on. */
  const slip = { time: -1, way: 0 };
  const lie = (s: Contact, part: string, time: number) => {
    if (s.normal.y > 0 && (s.kind === 'drone' || s.kind === 'scaffoldPole' || s.kind === 'hangingSign')) {
      slip.time = time;
      slip.way = s.normal.z > 0.25 ? 1 : -1;
    }
    if (s.normal.y < 0.5) return;
    under.hazard = s.hazard;
    under.shape = s.shape;
    under.time = time;
    if (!/Arm|hand/.test(part)) under.borne = time; // an arm alone does not bear her
  };
  /** Seconds of the run that the blow lasts, and how fast the clock runs in it. */
  const BLOW = 0.035, HEAVY = 0.2;
  const before = new Vector3(), pushed = new Vector3();
  /** Metres of air between her and what stops her, in the picture of the blow. */
  const SHORT = 0.04;
  /** Farther than this she is not pushed in one step: the eye would see a jump. The rest comes with the next ones. */
  const POP = 0.16;
  /** Ways out, the short ones first: along the street, up, to the side, and what lies between. */
  const WAYS = [0.05, 0.1, POP].flatMap((r) => [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, 0.7, 0.7], [0, 0.7, -0.7], [1, 0, 0], [-1, 0, 0], [0, -1, 0], [0, -0.7, 0.7], [0, -0.7, -0.7]].map(([x, y, z]) => new Vector3(x, y, z).multiplyScalar(r)));
  const shift = (by: Vector3) => {
    courier.position.add(by);
    aside.add(by);
    courier.distance = flight.distance -= by.z;
  };
  /** Out of the deepest, then out of what that pushed her into. `aside` is where she is against the pose she was in, `room` the air she keeps. */
  const out = (ctx: GameContext, dt: number, time: number, most: number, room = 0) => {
    const c = courier, { velocity: v, position: p } = c, { body } = ctx.courierVisual;
    pushed.set(0, 0, 0);
    for (let i = 0; i < 6; i++) {
      const s = meet.deepest(ctx, body, aside, p, flight.distance, time);
      if (s.gap >= room) break;
      // A limb on either side of a pole pushes her both ways: she is drawn off it along the street, to the side where most of her is.
      if (i > 0 && s.gap < -0.01 && s.normal.dot(before) < -0.2) {
        const way = p.z + (ctx.courierVisual.body[0]!.a.z - p.z) * 0.5 > s.point.z ? 1 : -1;
        s.normal.set(0, 0, way);
        slip.time = time;
        slip.way = way;
      }
      before.copy(s.normal);
      lie(s, body[s.body]!.part, time);
      // Pressed against the road there is no way down: she goes back where she came from.
      if (s.normal.y < -0.3 && p.y <= ctx.street.roadHeight(flight.distance) + 0.02) {
        s.normal.set(0, 0, 1);
        if (v.z < 0) v.z = 0;
      }
      const far = Math.min(most, (room - s.gap) * 1.4 + 0.001), into = v.dot(s.normal);
      p.addScaledVector(s.normal, far);
      c.distance = flight.distance -= s.normal.z * far;
      aside.addScaledVector(s.normal, far);
      pushed.addScaledVector(s.normal, far);
      if (into < 0) {
        v.addScaledVector(s.normal, -into * 1.05);
        v.multiplyScalar(Math.exp(-dt * 5));
      }
    }
    const way = pushed.length();
    if (way > POP) {
      shift(at.copy(pushed).multiplyScalar(POP / way - 1));
      pushed.setLength(POP);
    }
    // Between two edges one push undoes the other. Then all ways out of where she was are tried, and the one that leaves the least of her in anything is taken.
    if (most < 0.05 || hit.time > 4) return;
    let least = meet.deepest(ctx, body, aside, p, flight.distance, time).gap, best = -1;
    if (least > -0.015) return;
    shift(pushed.negate());
    for (let i = 0; i < WAYS.length; i++) {
      const to = WAYS[i]!;
      if (Math.abs(p.x + to.x) > 1.2 || p.y + to.y < ctx.street.roadHeight(flight.distance)) continue;
      shift(to);
      const { gap } = meet.deepest(ctx, body, aside, p, flight.distance, time);
      shift(at.copy(to).negate());
      if (gap > least + 0.004) { least = gap; best = i; if (gap >= 0) break; }
    }
    shift(best < 0 ? pushed.negate() : WAYS[best]!);
    if (best >= 0) v.multiplyScalar(0.6);
  };
  /** After the hit: she falls, slides off whatever she touches and comes to rest. Nothing of her goes into anything. */
  const tumble = (ctx: GameContext, dt: number, time: number) => {
    const c = courier, { velocity: v, position: p } = c, { body } = ctx.courierVisual;
    hit.time += dt;
    // The blow has weight: for a sixth of a second hardly anything moves, half a second later the clock runs as always.
    run.timeScale = c.mode === 'down' ? 1 : hit.time < BLOW ? HEAVY : 1 - (1 - HEAVY) * Math.exp((BLOW - hit.time) / 0.12);
    flight.thrust *= Math.exp(-dt / 0.12);
    flight.spool *= Math.exp(-dt / 1.6);
    c.thrust = flight.thrust;
    c.spool = flight.spool;
    c.landsIn = null;
    if (c.mode === 'down') {
      const { x, z } = p;
      if (under.shape && under.hazard >= 0) meet.carry(ctx, under.hazard, under.shape, time - dt, time, move);
      else move.set(0, 0, 0);
      p.add(move);
      c.distance = flight.distance -= p.z - z;
      aside.copy(shifted).add(move);
      out(ctx, dt, time, 0.008);
      if (Math.abs(p.x) > 2) p.x = x;
      p.y = Math.max(p.y, ctx.street.roadHeight(flight.distance));
      c.altitude = p.y - ctx.street.roadHeight(flight.distance);
      v.set(0, 0, 0);
      return;
    }
    afterHit += dt;
    v.y -= 18 * dt;
    // Whoever lies on something settles with it and does not drop anew each time a limb gives way: a tail lift goes down below her.
    if (under.borne >= 0 && time - under.borne < SETTLES && v.y < -SETTLING) v.y = -SETTLING;
    if (time - slip.time < 0.05) v.z += slip.way * 9 * dt;
    move.copy(v).multiplyScalar(dt);
    if (p.x + move.x < -1.2 || p.x + move.x > 1.2) move.x = v.x = 0;
    // Swept like the flight: a tail plate is 6 cm thick and she falls 12 cm in a step. What is left of the step slides along the surface.
    meet.look(ctx, body, shifted, p, move, flight.distance, time - dt, time);
    const { solid } = meet, against = solid.t < 1 ? move.dot(solid.normal) : 0;
    if (against < 0) {
      lie(solid, body[solid.body]!.part, time);
      const share = Math.max(0, solid.t - 0.01), into = v.dot(solid.normal);
      move.addScaledVector(solid.normal, -against * (1 - share));
      if (into < 0) {
        v.addScaledVector(solid.normal, -into * 1.05);
        v.multiplyScalar(Math.exp(-dt * 5));
      }
    }
    // Her metre of the street goes with her, also backwards: everything around her is placed by it.
    const z = p.z;
    aside.copy(shifted).add(move);
    p.add(move);
    c.distance = flight.distance -= p.z - z;
    out(ctx, dt, time, 0.06, hit.time < 0.6 ? 0.015 : 0); // her limbs are thrown about: in one step a hand gets farther than that
    const road = ctx.street.roadHeight(flight.distance);
    if (p.y <= road) {
      if (!c.grounded) {
        c.grounded = true;
        feel(ctx);
        ctx.events.emit('landed', { position: p, surface: c.surface, force: Math.min(1, -v.y / 12) });
      }
      p.y = road;
      v.y = 0;
      const drag = Math.exp(-dt * 7);
      v.x *= drag;
      v.z *= drag;
    } else if (p.y > road + 0.02) c.grounded = false; // a tail lift has raised her: what holds her now is not the road
    c.altitude = p.y - road;
    c.speed = Math.max(0, -v.z);
    still = v.length() < REST_SPEED ? still + dt : 0;
    if (still > REST_TIME || afterHit > LONGEST_FALL) {
      v.set(0, 0, 0);
      c.speed = 0;
      if (time - under.time > 0.25) under.hazard = -1;
      mode('down');
      ctx.events.emit('runOver', { distance: reached, score: run.score, tokens: run.tokens, deliveries: run.deliveries, best: record });
    }
  };

  const notice = (h: HazardSpec) => heeds >= 1 || ((((h.id + 1) * 2654435761 + seed * 40503) >>> 0) % 1000) / 1000 < heeds;
  let heeds = 1;

  const rules: GameRules & { pilot: { careful: boolean; space: number; ease: number } } = {
    name: 'game', courier, run, pieces,
    pilot: {
      /** Only through, as safely as it can: for the checker of the streets. */
      get careful() { return pilot.careful; },
      set careful(on: boolean) { pilot.careful = on; },
      get space() { return pilot.space; },
      set space(metres: number) { pilot.space = metres; },
      get ease() { return pilot.ease; },
      set ease(metres: number) { pilot.ease = metres; },
      sample(ctx: GameContext, time: number, skill: number) {
        heeds = skill;
        if (run.phase !== 'flying') return false;
        return pilot.sample(ctx, flight, time, notice, TURBINES[run.turbine]);
      },
    },
    async init(ctx) {
      run.best = load().metres;
      parcel.init(ctx);
      ctx.events.on('originShifted', ({ offset }) => { shifted.copy(offset); moved = true; });
      const own = () => {
        wearOwn();
        wear(ctx);
      };
      ctx.events.on('runStarted', own);
      ctx.events.on('runReset', (e) => {
        own();
        if (run.phase === 'flying') {
          reached = flight.distance;
          close();
        }
        seed = e.seed;
        planner = new Planner(seed, ctx.layout, ctx.hazards, ctx.forced, behind(ctx));
        now.hour = null;
        pieces.length = 0;
        meet.reset();
        unstruck();
        pilot.reset();
        parcel.reset();
        Object.assign(flight, newFlight());
        courier.position.set(0, 0, 0);
        courier.velocity.set(0, 0, 0);
        courier.orientation.identity();
        Object.assign(courier, { speed: 0, distance: 0, altitude: 0, mode: 'ready', modeTime: 0, burning: false, thrust: 0, spool: 0.35, grounded: true, landsIn: null, hit: null, wetness: 0.25 });
        Object.assign(run, { phase: 'ready', score: 0, best: kept.metres, tokens: 0, deliveries: 0, multiplier: 1, helper: null, shielded: false, timeScale: 1 });
        started = moved = false;
        done = tally();
        most.fill(0);
        open = openJobs();
        streak = tokenStreak = bonus = still = afterHit = 0;
        warned = inPiece = lifted = grazed = -1;
        sinceLanded = sinceLaunch = 9;
        shifted.set(0, 0, 0);
        lay(ctx);
        night(ctx);
        courier.position.y = ctx.street.roadHeight(0);
      });
      ctx.events.on('runStarted', () => { started = true; });
    },

    simulate(ctx, f) {
      const { dt, time } = f, { events, forced } = ctx, c = courier;
      // Her body stands where the courier has put it at the end of the last step. When the origin has moved since, it may or may not have moved along.
      if (moved) {
        const { body } = ctx.courierVisual;
        if (body.length && Math.abs(body[0]!.a.z - c.position.z) < 20) shifted.set(0, 0, 0);
        moved = false;
      } else shifted.set(0, 0, 0);
      meet.follow(ctx.courierVisual.body, shifted, c.position);
      c.modeTime += dt;
      if (parcel.step(dt)) arrive(ctx);
      if (run.phase === 'over') return tumble(ctx, dt, time);
      if (started && run.phase === 'ready') {
        run.phase = 'flying';
        mode('run');
        if (forced.helper) help(forced.helper);
      }
      if (run.phase !== 'flying') return;

      const pinned = forced.altitude !== null || forced.mode !== null;
      const burn = pinned ? forced.mode !== 'run' && forced.mode !== 'fall' && forced.mode !== 'ready' && forced.mode !== 'land' && (forced.altitude ?? 1) > 0 : ctx.input.burn;
      if (burn !== c.burning) events.emit(burn ? 'burnStarted' : 'burnEnded', { position: c.position });
      c.burning = burn;
      const from = flight.distance, was = c.position.y, wasGrounded = flight.grounded;
      stepFlight(flight, burn, dt, TURBINES[run.turbine]!);
      if (pinned) hold(forced.altitude, forced.mode);
      feel(ctx);
      show(ctx);
      move.set(0, c.position.y - was, -(flight.distance - from));
      at.set(c.position.x, was, c.position.z);
      if (c.hit) {
        hit.time += dt;
        if (hit.time > FORGIVEN) { c.hit = null; meet.ignore = -1; }
      }
      meet.look(ctx, ctx.courierVisual.body, shifted, at, move, from, time - dt, time);
      const { solid, soft } = meet;
      if (solid.t !== NEVER && !pinned) {
        if (run.shielded || c.hit) {
          if (!c.hit) {
            stop(ctx, true, time);
            meet.ignore = solid.hazard;
            run.shielded = false;
            events.emit('helperEnded', { helper: 'secondSkin' });
            run.helper = null;
            flight.speed *= 0.7;
            flight.v = Math.max(flight.v * 0.3, -1);
          }
        } else {
          // Up to the surface and no further.
          // A hand short of it: with the blow her arms swing forward into this room, and not into the steel.
          const share = Math.max(0, solid.t - SHORT / Math.max(SHORT, move.length()));
          c.position.set(0, was + move.y * share, c.position.z + move.z * share);
          flight.distance = c.distance = from + (flight.distance - from) * share;
          flight.y = c.altitude = c.position.y - ctx.street.roadHeight(c.distance);
          c.grounded = c.altitude <= 0.001;
          stop(ctx, false, time);
          return;
        }
      }
      if (soft.t !== NEVER && !pinned) {
        if (ctx.hazards.get(soft.kind as HazardSpec['kind'])?.effect === 'lift') {
          liftFlight(flight, dt);
          if (lifted !== soft.hazard) events.emit('lifted', { hazard: soft.hazard, position: c.position });
          lifted = soft.hazard;
        } else {
          flight.speed = Math.max(7, flight.speed - 16 * dt);
          flight.v *= Math.exp(-dt * 2.5);
          if (grazed !== soft.hazard) events.emit('touched', { part: ctx.courierVisual.body[soft.body]!.part, position: soft.point, normal: soft.normal, surface: soft.shape?.surface ?? 'cloth', speed: flight.speed });
          grazed = soft.hazard;
        }
      }
      c.position.z += move.z;
      sinceLanded += dt;
      sinceLaunch += dt;
      if (flight.left) {
        sinceLaunch = 0;
        events.emit('tookOff', { position: c.position, surface: c.surface });
      }
      if (flight.landed && !wasGrounded) {
        sinceLanded = 0;
        events.emit('landed', { position: c.position, surface: c.surface, force: Math.min(1, flight.landed / 13) });
      }
      if (forced.mode && forced.mode !== 'hit') mode(forced.mode);
      else if (flight.grounded) mode(sinceLanded < FEET ? 'land' : 'run');
      else if (sinceLaunch < LAUNCH) mode('launch');
      else if (c.landsIn !== null && c.landsIn < LANDING && !burn) mode('land');
      else mode(burn || flight.v > 0 ? 'fly' : 'fall');

      // Spray wets her: near the road, and in the rain.
      const wet = Math.max(run.rain, flight.y < 1.2 ? 0.7 * flight.thrust + 0.2 : 0);
      c.wetness += (Math.max(0.2, wet) - c.wetness) * (1 - Math.exp(-dt / (wet > c.wetness ? 2.5 : 14)));

      collect(ctx, from, dt);
      count(ctx, flight.distance - from, dt);
      warn(ctx);
      passed(ctx);
      if (run.helper) {
        helper.left -= dt;
        if (helper.left <= 0) {
          events.emit('helperEnded', { helper: helper.kind });
          run.helper = null;
          run.shielded = false;
        }
      }
      run.timeScale += ((run.helper?.kind === 'longExposure' && helper.left > 0.4 ? SLOW_TIME : 1) - run.timeScale) * (1 - Math.exp(-dt / 0.18));
      if (Math.abs(run.timeScale - 1) < 0.002) run.timeScale = 1;
      run.score = Math.floor(flight.distance) + bonus;
      night(ctx);
      lay(ctx);
      now.hour = planner!.hourAt(flight.distance);
      for (const p of pieces) if (p.id > inPiece && p.startDistance <= flight.distance && flight.distance < p.startDistance + p.length) {
        inPiece = p.id;
        events.emit('pieceEntered', { piece: p.id, block: p.block, crossing: p.crossing });
      }
    },
    render(ctx, f) {
      // What is chosen in the workshop is on her at once. In a run nothing changes.
      if (run.phase === 'ready') wear(ctx);
      parcel.render(ctx, f);
    },
    dispose() {},
  };
  return rules;

  /** Tools want to see her at one height or in one mode. */
  function hold(altitude: number | null, wanted: CourierMode | null): void {
    const low = wanted === 'run' || wanted === 'ready';
    const y = low ? 0 : (altitude ?? Math.max(flight.y, 0.6));
    if (altitude !== null || low) {
      flight.y = y;
      flight.v = 0;
      flight.landed = 0;
      flight.grounded = y <= 0;
      flight.left = false;
    } else if (flight.y < 0.6) {
      flight.y = 0.6;
      flight.v = 0;
      flight.landed = 0;
      flight.grounded = false;
    }
    if (flight.y > TOP) flight.y = TOP;
    if (y > 0 && wanted !== 'fall' && wanted !== 'land') { flight.thrust = 1; flight.spool = 1; }
    flight.speed = Math.max(flight.speed, paceAt(flight.distance) * 0.9);
  }
}
