/** The camera of the game. rigs.ts says where the lens is, clear.ts keeps it out of things. Owner: O5. */
import { type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { CameraModule as Contract, GameContext } from '../contracts';
import { MIDDLE, SHOWN, THROW } from '../game/planner';
import { bench } from './bench';
import { Clear } from './clear';
import { photo } from './photo';
import { LOWEST, ramp, Rig, type RigName, type She } from './rigs';

/** The one the game uses. */
export const CHOSEN: RigName = 'shoulder';

/** Radians, and the seconds in which it goes away after the first press. */
const POSTER = 0.11, AWAY = 1.4;

export interface CameraModule extends Contract {
  /** For tools that compare: the other way to look. */
  use(name: RigName): void;
}

export function create(): CameraModule {
  const rigs: Record<RigName, Rig> = { shoulder: new Rig('shoulder'), kerb: new Rig('kerb') }, clear = new Clear();
  const she: She = { s: 0, x: 0, h: 0, v: 0, speed: 0, thrust: 0, grounded: true }, up = new Vector3(0, 1, 0), right = new Vector3(1, 0, 0), ahead = new Vector3(0, 0, 1), q = new Quaternion();
  /** Before the first press the name of the game stands on the stones of an upright phone: the lens looks down a little more, so that she stands above it. 1 to 0. */
  let rig = rigs[CHOSEN], waits = true, poster = 1;

  /** How much the next address asks for the picture: from a good second before she can throw until the parcel lies there. */
  const address = (ctx: GameContext): number => {
    let most = 0;
    for (const p of ctx.pieces) for (const a of p.deliveries) {
      const left = a.at - she.s, first = SHOWN + THROW * Math.max(she.speed, 6);
      if (a.state === 'missed' || a.hatch.side !== 'right' || left < SHOWN - 2.2 || left > first + 1.4 * she.speed) continue;
      most = Math.max(most, 1 - ramp(Math.abs(a.hatch.y - she.h - MIDDLE), 2.2, 4.2));
    }
    return most;
  };
  const place = (ctx: GameContext, time: number, dt: number) => {
    const { position: p, distance } = ctx.interpolated, c = ctx.camera as PerspectiveCamera, v = ctx.courier;
    she.s = distance; she.x = p.x; she.h = p.y - ctx.street.roadHeight(distance); she.v = v.velocity.y; she.speed = v.speed; she.thrust = v.thrust; she.grounded = v.grounded;
    const { eye } = rig, { push } = rig;
    poster = waits ? (rig.fresh ? 1 : Math.min(1, poster + dt / AWAY)) : rig.fresh ? 0 : Math.max(0, poster - dt / AWAY);
    if (rig.fresh) rig.update(she, 0, c.aspect), rig.snap = true;
    // Looked at from where the row of cars lets it hang, not from where it would like to.
    const at = Math.max(rig.bare.x, rig.least), want = clear.look(ctx, eye, at, rig.bare.h + rig.bare.climb * 0.12, time);
    push.x = at - rig.bare.x + want.x;
    push.h = want.h;
    clear.see(ctx, eye, rig.bare.climb, rig.must);
    const way = clear.ahead(ctx, eye, rig, rig.bare.h, rig.bare.climb, LOWEST, she.speed);
    rig.least = way.x;
    rig.hold = way.h;
    rig.lean = address(ctx);
    rig.update(she, dt, c.aspect);
    c.position.set(eye.x, ctx.street.roadHeight(eye.s) + eye.h, p.z + distance - eye.s);
    c.quaternion.setFromAxisAngle(up, -eye.yaw).multiply(q.setFromAxisAngle(right, eye.pitch - POSTER * poster * poster * (3 - 2 * poster) * (1 - ramp(c.aspect, 0.65, 1.35)))).multiply(q.setFromAxisAngle(ahead, eye.roll));
    if (c.view?.enabled) c.clearViewOffset();
    const fov = (2 * Math.atan(18 / eye.mm / c.aspect) * 180) / Math.PI;
    if (Math.abs(c.fov - fov) > 1e-4) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
    c.updateMatrixWorld();
  };
  return {
    name: 'camera',
    photo,
    use(name) { rig = rigs[name]; rig.reset(); },
    async init(ctx) {
      ctx.events.on('runReset', () => { photo.leave(); bench.leave(); rig.reset(); clear.reset(); waits = true; });
      ctx.events.on('runStarted', () => { waits = false; });
    },
    render(ctx, f) {
      if (photo.on) photo.place(ctx, ctx.camera as PerspectiveCamera, f.time);
      else {
        place(ctx, f.time, f.renderDt);
        bench.place(ctx, ctx.camera as PerspectiveCamera, f.renderDt);
      }
    },
    dispose() {},
  };
}
