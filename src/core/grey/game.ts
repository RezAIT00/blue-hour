import { Matrix4, Quaternion, Vector3 } from 'three';
import type { BlockId, CourierMode, CrossingId, GameContext, GameRules, HazardSpec, StreetPiece } from '../../contracts';

const AHEAD = 260, BEHIND = 60, FALL = 15, PUSH = 27, TOP = 13;
type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** The least that can be flown: hold to rise, release to fall, boxes stop her. O5 throws this away. */
export const game = (): GameRules => {
  const courier = {
    position: new Vector3(), orientation: new Quaternion(), velocity: new Vector3(), speed: 0, distance: 0, altitude: 0, mode: 'ready' as CourierMode, modeTime: 0, burning: false,
    thrust: 0, spool: 0.35, grounded: true, surface: 'asphalt' as const, landsIn: null as number | null, hit: null as GameRules['courier']['hit'], wetness: 0,
  };
  const run: Mutable<GameRules['run']> = { phase: 'ready', score: 0, best: 0, tokens: 0, deliveries: 0, multiplier: 1, helper: null, shielded: false, timeScale: 1, night: 0, rain: 0, turbine: 0, finish: 0 };
  const pieces: Array<Mutable<StreetPiece>> = [], order: Array<[BlockId, CrossingId]> = [['canalGrand', 'grand'], ['broomeSpring', 'spring']];
  let next = 0, hazards = 0, started = false;
  const boxAt = [new Matrix4()], centre = new Vector3(), near = new Vector3();

  const lay = (ctx: GameContext, seed: number) => {
    const last = pieces[pieces.length - 1], first = ctx.forced.block === 'broomeSpring' ? 1 : 0;
    const [block, crossing] = order[((next >> 1) + first) % 2]!, isBlock = next % 2 === 0;
    const start = last ? last.startDistance + last.length : -20;
    const layout = isBlock ? ctx.layout.blocks[block] : ctx.layout.crossings[crossing];
    const before = last && (last.block ? ctx.layout.blocks[last.block] : ctx.layout.crossings[last.crossing!]);
    const entry = last ? last.entry.clone() : new Matrix4().makeTranslation(0, 0, 20);
    if (last && before) { entry.elements[13]! += before.rise; entry.elements[14]! -= last.length; }
    const list: HazardSpec[] = [], kinds = ['hoist', 'gondola', 'drone', 'tailLift'] as const;
    for (let at = Math.max(start + 8, 60); !ctx.forced.empty && at < start + layout.length - 6; at += 30) {
      const kind = ctx.forced.hazard && kinds.includes(ctx.forced.hazard as never) ? (ctx.forced.hazard as (typeof kinds)[number]) : kinds[Math.floor(ctx.random('grey') * kinds.length)]!;
      list.push({ id: hazards++, kind, at, x: 0, y: kind === 'tailLift' ? 1.5 : 2.5 + ctx.random('grey') * 6, side: 'left', travel: kind === 'tailLift' ? 0 : 1.6, period: 4 + ctx.random('grey') * 3, phase: ctx.random('grey'), size: 1, seed, anchor: null });
    }
    const tokens = isBlock && !ctx.forced.empty ? Array.from({ length: 6 }, (_, i) => ({ id: next * 100 + i, at: start + 20 + i * 2, y: 4 + Math.sin(i / 2), taken: false })) : [];
    pieces.push({ id: next, seed: seed + next, block: isBlock ? block : null, crossing: isBlock ? null : crossing, startDistance: start, length: layout.length, entry, hazards: list, deliveries: [], tokens, helpers: [] });
    next++;
  };
  const mode = (m: CourierMode) => { if (courier.mode !== m) { courier.mode = m; courier.modeTime = 0; } };

  return {
    name: 'game', courier, run, pieces, dispose() {},
    async init(ctx) {
      ctx.events.on('runReset', ({ seed }) => {
        pieces.length = next = hazards = 0;
        courier.position.set(0, 0, 0);
        courier.velocity.set(0, 0, 0);
        Object.assign(courier, { speed: 0, distance: 0, altitude: 0, mode: 'ready', modeTime: 0, burning: false, thrust: 0, spool: 0.35, grounded: true, landsIn: null, hit: null, wetness: 0 });
        Object.assign(run, { phase: 'ready', score: 0, tokens: 0, deliveries: 0, multiplier: 1, helper: null, night: 0, rain: 0 });
        started = false;
        while (pieces.length === 0 || pieces.at(-1)!.startDistance + pieces.at(-1)!.length < AHEAD) lay(ctx, seed);
      });
      ctx.events.on('runStarted', () => { started = true; });
    },
    simulate(ctx, f) {
      const { dt } = f, c = courier;
      c.modeTime += dt;
      if (started && run.phase === 'ready') { run.phase = 'flying'; mode('run'); }
      if (run.phase !== 'flying') {
        if (run.phase === 'over') c.velocity.multiplyScalar(Math.exp(-dt * 8));
        c.speed = -c.velocity.z;
        return;
      }
      const burn = ctx.input.burn && ctx.forced.altitude === null;
      if (burn !== c.burning) ctx.events.emit(burn ? 'burnStarted' : 'burnEnded', { position: c.position });
      c.burning = burn;
      c.thrust += ((burn ? 1 : 0) - c.thrust) * (1 - Math.exp(-dt * (burn ? 11 : 8)));
      c.spool += ((burn ? 1 : 0.35) - c.spool) * (1 - Math.exp(-dt * 3));
      c.speed = Math.min(18, 9 + c.distance / 220);
      const road = ctx.street.roadHeight(c.distance);
      let vy = c.velocity.y + (PUSH * c.thrust - FALL) * dt, y = c.position.y + vy * dt;
      if (ctx.forced.altitude !== null) { y = road + ctx.forced.altitude; vy = 0; }
      if (y <= road) {
        if (!c.grounded) ctx.events.emit('landed', { position: c.position, surface: 'asphalt', force: Math.min(1, -vy / 12) });
        y = road;
        vy = Math.max(0, vy);
      }
      if (y > road + TOP) { y = road + TOP; vy = Math.min(0, vy); }
      const grounded = y <= road + 0.001 && !burn;
      if (c.grounded && !grounded) ctx.events.emit('tookOff', { position: c.position, surface: 'asphalt' });
      c.grounded = grounded;
      c.velocity.set(0, vy, -c.speed);
      c.position.set(0, y, c.position.z - c.speed * dt);
      c.distance += c.speed * dt;
      c.altitude = y - road;
      c.landsIn = !grounded && vy < 0 ? (vy + Math.sqrt(vy * vy + 2 * FALL * c.altitude)) / FALL : null;
      mode(grounded ? 'run' : burn || vy > 0 ? 'fly' : 'fall');
      // Her capsules against the boxes, both where they are now.
      for (const p of pieces) for (const h of p.hazards) {
        if (Math.abs(h.at - c.distance) > 3) continue;
        const model = ctx.hazards.get(h.kind);
        if (!model) continue;
        model.pose(h, f.time, boxAt);
        for (const s of model.shapes) {
          centre.copy(s.a).applyMatrix4(boxAt[0]!).add({ x: h.x, y: road, z: c.position.z + c.distance - h.at });
          for (const b of ctx.courierVisual.body) {
            near.copy(b.a).sub(centre);
            near.set(near.x - clamp(near.x, s.b.x), near.y - clamp(near.y, s.b.y), near.z - clamp(near.z, s.b.z));
            if (near.lengthSq() > b.radius * b.radius || run.phase !== 'flying') continue;
            const normal = near.lengthSq() > 1e-9 ? near.clone().normalize() : new Vector3(0, 0, 1);
            c.hit = { hazard: h.id, point: b.a.clone(), normal, speed: c.speed, surface: s.surface, time: 0, forgiven: false };
            c.velocity.set(0, 0, 0);
            mode('down');
            run.phase = 'over';
            run.best = Math.max(run.best, c.distance);
            ctx.events.emit('hit', { hazard: h.id, kind: h.kind, part: b.part, position: b.a, normal, speed: c.speed, surface: s.surface, forgiven: false });
            ctx.events.emit('runOver', { distance: c.distance, score: run.score, tokens: run.tokens, deliveries: 0, best: false });
          }
        }
      }
      while (pieces.at(-1)!.startDistance + pieces.at(-1)!.length < c.distance + AHEAD) lay(ctx, pieces[0]!.seed);
      while (pieces[0]!.startDistance + pieces[0]!.length < c.distance - BEHIND) pieces.shift();
      run.score = Math.floor(c.distance);
    },
  };
};
const clamp = (v: number, h: number) => Math.max(-h, Math.min(h, v));
