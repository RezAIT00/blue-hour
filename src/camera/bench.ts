/** The lens of the workshop: it comes in close to the machine on her back and goes slowly from one side to the other, under a lamp that follows the hand. Owner: O5. */
import { MathUtils, Matrix4, Object3D, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { GameContext, MovingLamp } from '../contracts';

/** Metres behind the machine, seconds to get there, how far it goes round to each side (radians) and in how many seconds. */
const AWAY = 1.42, TALL_AWAY = 2.5, SECONDS = 0.9, ROUND = 0.5, PERIOD = 17, MM = 30, WIDE = 16 / 9;
/** The lamp in the hand: candela, its warm bulb, metres from the machine towards the lens. */
const CANDELA = 9, BULB = [1, 0.72, 0.42] as const, REACH = 0.62;

export class Bench {
  /** The screen says so, while the workshop is open. */
  on = false;
  /** Where the hand holds the lamp, -1 left and below to 1 right and above. Nobody moves it: it wanders by itself. */
  readonly hand = { x: 0, y: 0, since: 99 };
  private readonly bulb = new Object3D();
  private lamp: MovingLamp | null = null;
  private lx = -0.5;
  private ly = 0.6;
  private near = 0;
  private time = 0;
  private readonly at = new Vector3();
  private readonly to = new Vector3();
  private readonly side = new Vector3();
  private readonly q = new Quaternion();
  private readonly m = new Matrix4();

  leave(): void { this.on = false; this.near = this.time = 0; if (this.lamp) this.lamp.candela = 0; }
  /** The picture of the game stands in `c`. Takes it part of the way over. */
  place(ctx: GameContext, c: PerspectiveCamera, dt: number): void {
    const wanted = this.on && ctx.run.phase === 'ready' ? 1 : 0;
    this.near = MathUtils.clamp(this.near + (wanted ? dt : -dt * 2) / SECONDS, 0, 1);
    if (this.near === 0) { this.time = 0; if (this.lamp) this.lamp.candela = 0; return; }
    this.time += dt;
    const { at, to, side, q, m } = this, k = this.near * this.near * (3 - 2 * this.near), tall = MathUtils.clamp((1.35 - c.aspect) / 0.7, 0, 1);
    // From behind and a little to the left, where the light of the lit shops runs along the pipes.
    const round = -0.5 + ROUND * Math.sin((this.time * 2 * Math.PI) / PERIOD), away = MathUtils.lerp(AWAY, TALL_AWAY, tall);
    to.copy(ctx.interpolated.position);
    to.y += 1.2;
    at.set(Math.sin(round) * away, 0.22, Math.cos(round) * away).add(to);
    // The words stand on the left, on an upright phone above and below: she goes to the right or stays in the middle.
    const half = 18 / MM, across = MathUtils.lerp(0.4, 0.12, tall) * half * (c.aspect / WIDE) * away;
    side.set(-Math.cos(round), 0, Math.sin(round));
    // The lamp hangs between lens and machine and runs along the pipes.
    if (!this.lamp && ctx.light.kit) { ctx.scene.add(this.bulb); this.lamp = ctx.light.kit.addLamp(this.bulb, { candela: 0, radius: 3, color: BULB }); }
    const { hand, bulb } = this, soft = 1 - Math.exp(-dt * 5), own = hand.since > 3;
    hand.since += dt;
    this.lx += ((own ? Math.sin(this.time * 0.7 + 3.6) : hand.x) - this.lx) * soft;
    this.ly += ((own ? 0.45 + 0.4 * Math.sin(this.time * 0.43) : hand.y) - this.ly) * soft;
    bulb.position.copy(to).addScaledVector(side, -this.lx * 0.75);
    bulb.position.y += 0.08 + this.ly * 0.55;
    bulb.position.x += Math.sin(round) * REACH;
    bulb.position.z += Math.cos(round) * REACH;
    if (this.lamp) this.lamp.candela = CANDELA * k;
    to.addScaledVector(side, across);
    q.setFromRotationMatrix(m.lookAt(at, to, UP));
    c.position.lerp(at, k);
    c.quaternion.slerp(q, k);
    const fov = 2 * Math.atan((half / WIDE) * MathUtils.lerp(1, 1.25, tall)) * MathUtils.RAD2DEG;
    c.fov = MathUtils.lerp(c.fov, fov, k);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }
}
const UP = new Vector3(0, 1, 0);
/** One lens. The screen opens and closes the bench, the camera places it. */
export const bench = new Bench();
