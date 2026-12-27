// How she moves. Fixed step, no allocation, nothing but the state of the game goes in. Flight is a space of poses with a spring on every joint, the run comes from
// motion capture (gait.json, see art/courier/capture) and stands on planted feet.
import type { BodyPart, CourierState, GameContext, GroundHit, Side } from '../contracts';
import { Vector3 } from 'three';
import gait from './gait.json';
import { A, ANGLES, ANKLE_HEIGHT, B, BALL, BALL_HEIGHT, HIP_HEIGHT, M, OFF, PER, Pose, S, X, at, mul, mulInverse, reach, turn, zxy } from './rig';
import { Shapes } from './shapes';

type Key = keyof typeof gait;
const curve = (k: string) => { const v = Float64Array.from(gait[k as Key]); return v; };
const G = { PR: curve('PR'), PP: curve('PP'), PW: curve('PW'), SR: curve('SR'), SP: curve('SP'), SW: curve('SW'), HR: curve('HR'), HP: curve('HP'), HW: curve('HW') };
const LIMB = (['AA', 'AF', 'AT', 'EL', 'TA', 'TF', 'TT', 'KN', 'FP'] as const).map((k) => ({ k: S[k], leg: k === 'TA' || k === 'TF' || k === 'TT' || k === 'KN' || k === 'FP', v: [curve(k + 'L'), curve(k + 'R')] as const }));
/** Smooth curve through the 48 samples of one stride. */
const sample = (v: Float64Array, u: number): number => {
  const n = v.length, x = (u - Math.floor(u)) * n, i = Math.floor(x), t = x - i, a = v[(i + n - 1) % n]!, b = v[i % n]!, c = v[(i + 1) % n]!, d = v[(i + 2) % n]!;
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
};
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (v: number) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const frac = (v: number) => v - Math.floor(v);

type Name = keyof typeof A | keyof typeof S;
/** `l` and `r` are the sides, the rest the trunk. */
const pose = (trunk: Partial<Record<keyof typeof A, number>>, l: Partial<Record<keyof typeof S, number>>, r: Partial<Record<keyof typeof S, number>>): Float64Array => {
  const d = new Float64Array(ANGLES);
  for (const k in trunk) d[A[k as keyof typeof A]] = trunk[k as keyof typeof A]!;
  for (const k in l) d[S[k as keyof typeof S]] = l[k as keyof typeof S]!;
  for (const k in r) d[S[k as keyof typeof S] + PER] = r[k as keyof typeof S]!;
  return d;
};
const HOLD = { GR: 1, PN: 0.15, WF: 0.12, AT: -0.3 } as const, OPEN = { GR: 0.52, AT: -0.2 } as const;
// The pack lifts her at hips and seat, so she hangs from the pelvis: trunk ahead of it, legs behind it. The right hand holds the throttle, the left is free.
const COAST = pose({ PP: -0.44, SP: -0.12, HP: 0.40 }, { ...OPEN, TA: 0.07, TF: 0.27, TT: 0.05, KN: 0.56, FP: -0.46, AA: 0.44, AF: -0.12, EL: 0.75 }, { ...HOLD, TA: 0.05, TF: 0.05, TT: 0.05, KN: 0.42, FP: -0.56, AA: 0.27, AF: 0.10, EL: 1.18 });
const BURN = pose({ PP: -0.60, SP: -0.17, HP: 0.56 }, { ...OPEN, TA: 0.05, TF: 0.13, TT: 0.05, KN: 0.42, FP: -0.62, AA: 0.33, AF: -0.34, EL: 0.55 }, { ...HOLD, TA: 0.04, TF: -0.07, TT: 0.05, KN: 0.30, FP: -0.70, AA: 0.24, AF: 0.0, EL: 1.24, WF: 0.2 });
const FALL = pose({ PP: -0.22, SP: -0.10, HP: 0.10 }, { ...OPEN, TA: 0.12, TF: 0.56, TT: 0.08, KN: 0.80, FP: -0.22, AA: 1.02, AF: 0.10, EL: 0.65, CU: 0.10, GR: 0.42 }, { ...HOLD, TA: 0.09, TF: 0.32, TT: 0.06, KN: 0.86, FP: -0.32, AA: 0.56, AF: 0.12, EL: 1.10, CU: 0.05 });
const REACH_L = pose({ PP: -0.08, SP: -0.16, HP: -0.04 }, { ...OPEN, TA: 0.05, TF: 0.80, KN: 0.40, FP: 0.10, AA: 0.95, AF: -0.35, EL: 0.55, GR: 0.38 }, { ...HOLD, TA: 0.05, TF: 0.18, KN: 1.0, FP: -0.25, AA: 0.40, AF: 0.22, EL: 1.15 });
const REACH_R = pose({ PP: -0.08, SP: -0.16, HP: -0.04 }, { ...OPEN, TA: 0.05, TF: 0.18, KN: 1.0, FP: -0.25, AA: 0.95, AF: 0.35, EL: 0.60, GR: 0.38 }, { ...HOLD, TA: 0.05, TF: 0.80, KN: 0.40, FP: 0.10, AA: 0.40, AF: -0.12, EL: 1.15 });
const LEAP = pose({ PP: -0.34, SP: -0.04, HP: 0.32 }, { ...OPEN, TA: 0.04, TF: 0.10, KN: 0.22, FP: -0.75, AA: 0.40, AF: -0.45, EL: 0.45 }, { ...HOLD, TA: 0.04, TF: -0.16, KN: 0.20, FP: -0.80, AA: 0.27, AF: -0.08, EL: 1.10 });
const STAND = pose({ PY: -0.012, PP: -0.03, SP: -0.05, HP: 0.03, PR: 0.02, PX: -0.02 }, { ...OPEN, TT: 0.12, AA: 0.22, AF: 0.02, EL: 0.32 }, { ...HOLD, TT: 0.16, AA: 0.22, AF: 0.05, EL: 1.05 });
/** Cold fingers while she waits: the free hand comes up before her chest, she looks at it and works the glove. */
const COLD = pose({ PY: -0.012, PP: -0.03, SP: -0.10, HP: -0.30, HW: 0.20, PR: 0.02, PX: -0.02 }, { TT: 0.12, AA: 0.24, AF: 0.42, AT: -0.55, EL: 1.72, WF: 0.18, GR: 0.4 }, { ...HOLD, TT: 0.16, AA: 0.22, AF: 0.05, EL: 1.05 });
/** Falls after a hit: arms and knees come forward to meet the ground. */
const THROWN = pose({ PP: -0.12, SP: -0.22, HP: -0.12 }, { TA: 0.20, TF: 0.62, KN: 0.92, FP: -0.25, AA: 0.62, AF: 0.70, EL: 0.70, WF: -0.35, GR: 0.35 }, { TA: 0.16, TF: 0.38, KN: 1.02, FP: -0.35, AA: 0.50, AF: 0.55, EL: 0.90, WF: -0.3, GR: 0.4 });
/** How she lies in the end. Tipped over forward: on hands and knees, head low. Tipped back: she sits, one knee up, a hand behind her. */
const FOURS = pose({ PP: -1.02, SP: -0.30, HP: -0.10, PR: 0.05, HW: 0.12 }, { TA: 0.12, TF: 1.10, KN: 1.62, FP: -1.0, AA: 0.24, AF: 1.42, EL: 0.12, WF: -1.05, GR: 0.12 }, { TA: 0.14, TF: 0.86, KN: 1.42, FP: -0.95, AA: 0.22, AF: 1.22, EL: 0.42, WF: -1.0, GR: 0.3 });
const SEAT = pose({ PP: 0.30, SP: -0.52, HP: -0.36, PR: 0.04, HW: 0.15 }, { TA: 0.14, TF: 1.88, KN: 1.52, FP: 0.02, AA: 0.24, AF: 1.02, EL: 0.62, WF: 0.1, GR: 0.4 }, { TA: 0.26, TF: 1.24, KN: 0.24, FP: -0.12, AA: 0.40, AF: -0.42, EL: 0.10, WF: -0.95, GR: 0.12 });
// Run into something: the chest stops, head and arms go on. Then she sinks onto her knees behind it, upright, so that nothing of her leans into it.
const RECOIL = pose({ PY: -0.09, PZ: 0.16, PP: 0.12, SP: 0.18, HP: -0.42 }, { TA: 0.12, TF: 0.42, KN: 0.86, FP: 0.10, AA: 0.42, AF: 0.55, EL: 1.05, GR: 0.3 }, { TA: 0.12, TF: 0.12, KN: 0.72, FP: -0.05, AA: 0.36, AF: 0.40, EL: 1.25, GR: 0.6 });
const KNEEL = pose({ PY: -0.487, PZ: 0.16, PP: -0.05, SP: -0.12, HP: -0.42, PR: 0.03 }, { TA: 0.16, TF: 0.66, KN: 2.12, FP: -1.05, AA: 0.20, AF: 0.10, EL: 0.60, GR: 0.4 }, { TA: 0.14, TF: 0.66, KN: 2.12, FP: -1.05, AA: 0.26, AF: 0.62, EL: 1.55, GR: 0.35 });

/** The throw, right arm and trunk (art/courier/keys.ts finds the angles): hand at the parcel on her left hip, parcel beside the shoulder with the elbow up, out of the hand, and after it. */
const TOSS = [A.SP, A.SW, A.HP, A.HW, PER + S.CU, PER + S.CF, PER + S.AA, PER + S.AF, PER + S.AT, PER + S.EL, PER + S.WF, PER + S.GR] as const;
const KEYS = [
  [-0.22, 0.42, 0.30, -0.80, 0.12, 0.37, 0.30, 0.41, -0.87, 1.62, 0.25, 0.55],
  [-0.05, -0.42, 0.25, -0.38, 0.13, -0.15, 1.16, -0.12, 1.30, 1.51, -0.45, 0.60],
  [-0.26, 0.12, 0.42, -0.45, 0.16, 0.20, 1.75, -0.70, 0.71, 1.18, 0.35, 0.10],
  [-0.30, 0.30, 0.46, -0.50, 0.16, -0.15, 0.73, 0.50, 0.68, 1.48, 0.30, 0.25],
] as const;
/** Seconds from the call to the open hand (O5's LET_GO), and what the game asks of a throw: planner.ts. */
const LET_GO = 0.14, SHOWN = 4.5, FLIGHT = 0.85, LATEST = 5, MIDDLE = 0.95;

/** What a glance or a start moves, on top of flight and run: head and trunk, and on both sides shoulder, arm and leg. */
const STARTLED = [A.HP, A.HW, A.SP, A.SW, A.PR, ...[0, PER].flatMap((o) => [o + S.CU, o + S.AA, o + S.EL, o + S.TF, o + S.KN])] as const;

/** Turns per second and damping of the spring on each joint: heavy legs swing slowly, the head is held. */
const SPRING = new Float64Array(ANGLES), DAMP = new Float64Array(ANGLES);
const tune = (hz: number, z: number, ...k: Name[]) => {
  for (const n of k) {
    const i = n in A ? [A[n as keyof typeof A]] : [S[n as keyof typeof S], S[n as keyof typeof S] + PER];
    for (const j of i) { SPRING[j] = hz * 2 * Math.PI; DAMP[j] = z; }
  }
};
tune(2.4, 0.95, 'PX', 'PY', 'PZ'); tune(1.7, 0.72, 'PP', 'PR', 'PW'); tune(2.1, 0.75, 'SP', 'SR', 'SW'); tune(2.8, 0.9, 'HP', 'HR', 'HW');
tune(2.6, 0.8, 'CU', 'CF'); tune(2.3, 0.55, 'AA', 'AF', 'AT'); tune(2.6, 0.6, 'EL', 'PN'); tune(3, 0.6, 'WF', 'WA', 'GR');
tune(1.75, 0.46, 'TA', 'TF', 'TT'); tune(1.95, 0.42, 'KN'); tune(2.2, 0.5, 'FP', 'FR', 'FY', 'TO');

export interface Foot {
  /** Planted: metres of the run and right of the middle where the ball of the foot stands, and its height in the world. */
  down: boolean; along: number; side: number; height: number;
  /** It came down from this much higher and with this pitch: gone after 30 ms. */
  above: number; pitch: number;
  /** Leaves the ground: what the joints had, against the curve, dies away, place and speed. `was` is the curve one step ago. */
  readonly left: Float64Array; readonly leftV: Float64Array; readonly was: Float64Array; since: number; lasts: number;
  /** Pitch while planted, and seconds since she took off from it. */
  heel: number; off: number;
  slip: number;
}
export interface Told { contact(foot: Side, position: Vector3, normal: Vector3, surface: GroundHit['surface'], force: number): void; lift(foot: Side, position: Vector3): void; touch?(part: BodyPart, position: Vector3, normal: Vector3, surface: GroundHit['surface'], speed: number): void }
const LEG = [S.TA, S.TF, S.TT, S.KN, S.FP, S.FR, S.TO, S.FY] as const;
/** Sole under heel, ball and toe tip, in foot and toe. */
const HEEL = [0, -ANKLE_HEIGHT, 0.062] as const, TIP = [0, -BALL_HEIGHT, -0.075] as const;

export class Motion {
  readonly d = new Float64Array(ANGLES);
  readonly before = new Float64Array(ANGLES);
  /** Speed of every joint in the step before this one. */
  private readonly speeds = new Float64Array(ANGLES);
  readonly pose = new Pose();
  readonly feet: readonly [Foot, Foot] = [this.foot(), this.foot()];
  /** 1 on her feet, 0 in the air. */
  run = 0;
  phase = 0;
  readonly slips = new Float64Array(10);
  slipCount = 0;
  /** Arms pushed out by what they would touch. */
  readonly push = new Float64Array(2);
  private readonly x = new Float64Array(ANGLES);
  private readonly v = new Float64Array(ANGLES);
  private readonly t = new Float64Array(ANGLES);
  private readonly drift = new Float64Array(40);
  private readonly q = new Float64Array(8);
  private readonly turned = new Float64Array(4);
  private readonly w = new Float64Array(3);
  private readonly hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'asphalt', wetness: 0, waterDepth: 0 };
  private readonly spot = new Vector3();
  private time = 0;
  private lead = 0;
  private aiming = false;
  private dip = 0;
  private dipV = 0;
  private vyWas = 0;
  private pitchV = 0;
  private wasGrounded = true;
  /** Hit while on her feet. */
  private stood = false;
  /** After a hit in the air: something carries her, since when, how high it is over the root, how she will lie, and mirrored or not. */
  private lies = false;
  private rests = 0;
  private floor = 0;
  private readonly end = new Float64Array(ANGLES);
  /** What of her has met the ground already. */
  private readonly met = new Set<BodyPart>();
  /** Her speed in the step before, and the part that was hit. */
  private readonly went = new Vector3();
  part: BodyPart = 'chest';
  private wasBeaten = false;
  private wasSpared = false;
  private first = true;

  /** 0 nothing, 1 reaches for the parcel, 2 has it beside her shoulder, 3 throws, 4 follows through, 5 puts it back. */
  private toss = 0;
  private tossTime = 0;
  /** How far she has let the throw have her arm, and between which key poses (0 .. 3) she is. */
  private given = 0;
  private key = 0;
  private keyFrom = 0;
  private readonly off = new Float64Array(TOSS.length);
  private readonly offV = new Float64Array(TOSS.length);
  /** The parcel: 0 on its hook, 1 in her right hand. And whether there is one to see: after a throw the next comes out of the bag. */
  held = 0;
  seen = 1;
  private called = false;
  /** Something behind her or beside her that she looks at: where, for how long, since when. And how much it made her start (0 not at all). */
  private readonly sight = new Vector3();
  private sightLasts = 0;
  private sightTime = 99;
  private start = 0;
  private calmFor = 99;
  private readonly wants = new Float64Array(STARTLED.length);
  private readonly moved = new Float64Array(STARTLED.length);
  private readonly movedV = new Float64Array(STARTLED.length);
  /** Seconds she has been standing, and when her fingers get cold. */
  private stands = 0;
  private coldAt = 6;
  private random: () => number = () => 0.5;
  /** Where she looks, up and to the left, radians. */
  private gazeUp = 0;

  private readonly shapes: Shapes;
  constructor(shapes = new Shapes()) { this.shapes = shapes; }
  private foot(): Foot { return { down: false, along: 0, side: 0, height: 0, above: 0, pitch: 0, left: new Float64Array(LEG.length), leftV: new Float64Array(LEG.length), was: new Float64Array(LEG.length), lasts: 0.15, heel: 0, off: 0, since: 9, slip: 0 }; }

  reset(random: () => number): void {
    for (let i = 0; i < this.drift.length; i++) this.drift[i] = random() * 100;
    this.d.set(STAND); this.before.set(STAND); this.x.set(STAND); this.v.fill(0); this.speeds.fill(0); this.push.fill(0); this.slips.fill(0);
    for (const f of this.feet) { f.down = false; f.left.fill(0); f.leftV.fill(0); f.was.fill(0); f.since = 9; f.slip = 0; }
    this.run = this.phase = this.slipCount = this.time = this.lead = this.dip = this.dipV = this.vyWas = this.pitchV = 0;
    this.aiming = false;
    this.wasGrounded = this.first = true;
    this.wasBeaten = this.stood = this.called = this.lies = this.wasSpared = false;
    this.rests = this.floor = 0; this.met.clear(); this.went.set(0, 0, 0); this.part = 'chest';
    this.random = random; this.stands = this.start = this.sightLasts = 0; this.sightTime = this.calmFor = 99; this.coldAt = 5 + 4 * random(); this.wants.fill(0); this.moved.fill(0); this.movedV.fill(0);
    this.toss = this.tossTime = this.given = this.key = this.keyFrom = this.held = this.gazeUp = 0; this.seen = 1; this.off.fill(0); this.offV.fill(0);
  }

  /** The game lets her throw now. */
  letGo(): void { this.called = true; }

  /** The parcel is in: now and then she looks back whether it lies well. */
  delivered(place: Vector3): void { if (this.random() < 0.55) this.lookAt(place, 0.95, 0); }
  /** That was close. Small, and not every time. */
  missed(place: Vector3, by: number): void { if (by < 0.45 && this.calmFor > 5) { this.lookAt(place, 0.6, clamp(1.25 - by * 1.6, 0.5, 1)); this.calmFor = 0; } }
  /** The world has been moved back: so has what she looks at. */
  shifted(by: Vector3): void { this.sight.add(by); }
  private lookAt(place: Vector3, lasts: number, start: number): void { this.sight.copy(place); this.sightLasts = lasts; this.sightTime = 0; this.start = start; }

  /** Turns her head after what she looks at, and for a start pulls in what was near it. */
  private glance(c: CourierState, dt: number, quiet: boolean, onFeet: boolean): void {
    const { d, wants: w, moved, movedV, sight } = this, u = (this.sightTime += dt); this.calmFor += dt;
    w.fill(0);
    if (u < this.sightLasts + 0.4 && !quiet) {
      const x = sight.x - c.position.x, y = sight.y - c.position.y - 1.1, z = sight.z - c.position.z, on = smooth(u / 0.1) * (1 - smooth((u - this.sightLasts) / 0.4)) * (1 - smooth(this.given));
      // Behind her there is a left and a right way round: she takes the side it is on, and never turns farther than a neck can.
      const yaw = clamp(Math.atan2(-x, -z), -1.75, 1.75), up = clamp(Math.atan2(y, Math.hypot(x, z)), -0.6, 0.5), jump = this.start * (1 - smooth((u - 0.12) / 0.45));
      w[0] = on * 0.5 * up; w[1] = on * 0.62 * yaw; w[3] = on * 0.24 * yaw;
      if (jump > 0) {
        const side = x < 0 ? 0 : 1, near = clamp(Math.abs(x) * 2, 0, 1), low = smooth((-0.35 - y) / 0.5), high = smooth((y - 0.2) / 0.4);
        w[0] = w[0]! - 0.32 * high * jump; w[2] = -0.14 * jump; w[4] = (x < 0 ? -0.13 : 0.13) * near * jump;
        for (let q = 0; q < 2; q++) {
          const i = 5 + q * 5;
          w[i] = 0.16 * jump; w[i + 1] = (q === side ? -0.18 : 0.10) * near * jump; w[i + 2] = 0.28 * jump * (q === side ? 1 : 0.4);
          if (!onFeet) { w[i + 3] = 0.34 * low * jump; w[i + 4] = 0.55 * low * jump; }
        }
      }
    }
    const k = (this.start > 0 && u < 0.3 ? 6 : 3.2) * 2 * Math.PI;
    for (let i = 0; i < w.length; i++) {
      movedV[i] = movedV[i]! + (k * k * (w[i]! - moved[i]!) - 1.7 * k * movedV[i]!) * dt; moved[i] = moved[i]! + movedV[i]! * dt;
      const j = STARTLED[i]!; d[j] = d[j]! + moved[i]!;
    }
  }

  /** The address ahead: seconds until the game will call for the throw, or a large number when there is none she can still hit. Also turns her eyes up or down. */
  private ahead(ctx: GameContext, c: CourierState): number {
    const v = Math.max(c.speed, 6), middle = c.altitude + MIDDLE; let soon = 99;
    this.gazeUp = clamp(0.55 * Math.atan2(c.velocity.y, Math.max(c.speed, 5)), -0.35, 0.3);
    for (let i = 0; i < ctx.pieces.length; i++) {
      const list = ctx.pieces[i]!.deliveries;
      for (let k = 0; k < list.length; k++) {
        const a = list[k]!, left = a.at - c.distance;
        if (a.state !== 'open' || left < LATEST || left > 60) continue;
        const lead = (left - SHOWN - v * FLIGHT) / v;
        if (lead < 1.6) this.gazeUp = clamp(Math.atan2(a.hatch.y - middle - 0.6, Math.hypot(left, a.hatch.x)), -0.4, 0.4);
        if (lead < soon && Math.abs(middle - a.hatch.y) < a.hatch.height / 2 + 1.6) soon = lead;
      }
    }
    return soon;
  }

  /** Right arm and trunk for the throw, on top of whatever flight or run want of them. */
  private throwing(ctx: GameContext, c: CourierState, dt: number, beaten: boolean, still: boolean): void {
    const { d, off, offV } = this, lead = beaten || still ? 99 : this.ahead(ctx, c), go = (n: number) => { this.toss = n; this.tossTime = 0; this.keyFrom = this.key; };
    this.tossTime += dt;
    if (beaten && this.toss) { this.toss = 0; this.held = 0; }
    if (this.called) { this.called = false; if (!beaten) go(3); }
    const t = this.tossTime, wants = lead < 0.66;
    if (this.toss === 0) { this.given = Math.max(0, this.given - dt / 0.5); if (this.given === 0) this.key = 0; if (wants && this.seen === 1 && this.given < 0.4) go(1); }
    else if (this.toss === 1) { this.given = Math.min(1, this.given + dt / 0.24); this.key = this.keyFrom * (1 - smooth(t / 0.2)); if (!wants) go(5); else if (t > 0.27) go(2); }
    else if (this.toss === 2) { this.held = smooth(t / 0.05); this.key = mix(this.keyFrom, 1, smooth(t / 0.27)); if (!wants && t > 0.1) go(5); }
    else if (this.toss === 3) { this.held = Math.max(this.held, smooth(t / 0.07)); this.given = Math.min(1, this.given + dt / 0.09); const u = Math.min(1, t / LET_GO); this.key = mix(this.keyFrom, 2, u * u * (1.6 - 0.6 * u)); if (t >= LET_GO - 1e-6) { this.held = 0; this.seen = 0; go(4); } }
    else if (this.toss === 4) { this.key = mix(2, 3, 1 - (1 - clamp(t / 0.30, 0, 1)) ** 2); if (t > 0.34) this.given = Math.max(0, this.given - dt / 0.5); if (t > 0.6) this.seen = Math.min(1, this.seen + dt / 0.12); if (this.given === 0 && this.seen === 1) go(0); }
    else { this.key = this.keyFrom * (1 - smooth(t / 0.26)); if (t > 0.26) { this.held = 0; go(0); } }
    // Follows the key poses a little late and round, never with a kink.
    const a = Math.min(2, Math.floor(this.key)), f = this.key - a, w = smooth(this.given), hz = this.toss === 3 || this.toss === 4 ? 9 : 5, k = hz * 2 * Math.PI;
    for (let i = 0; i < off.length; i++) {
      const j = TOSS[i]!, aim = w * (mix(KEYS[a]![i]!, KEYS[a + 1]![i]!, f) - d[j]!);
      offV[i] = offV[i]! + (k * k * (aim - off[i]!) - 2 * 0.9 * k * offV[i]!) * dt;
      off[i] = off[i]! + offV[i]! * dt;
      d[j] = d[j]! + off[i]!;
    }
  }

  get slipCm(): number { let s = 0; const n = Math.min(10, this.slipCount); for (let i = 0; i < n; i++) s += this.slips[i]!; return n ? (s / n) * 100 : 0; }

  /** Slow and never the same: two waves that do not fit each other. */
  private wander(i: number, hz: number): number {
    const p = this.drift[i % 40]!, t = this.time * hz * 6.2832;
    return 0.6 * Math.sin(t + p) + 0.4 * Math.sin(t * 1.63 + p * 1.7);
  }

  /** Where the flight wants every joint. */
  private aim(c: CourierState): void {
    const { t } = this, vy = c.velocity.y, th = c.thrust, falling = Math.max(smooth((0.6 - vy) / 4.6), c.mode === 'fall' ? 0.45 : 0) * (1 - smooth(th * 1.5)), near = c.landsIn === null ? 0 : smooth((0.85 - c.landsIn) / 0.5) * (1 - smooth(th * 1.6));
    const reachFor = this.lead === 0 ? REACH_L : REACH_R, leap = c.mode === 'launch' ? 1 - smooth((c.modeTime - 0.08) / 0.24) : 0, pace = clamp((c.speed - 9) / 9, 0, 1);
    for (let i = 0; i < X; i++) {
      let v = mix(COAST[i]!, BURN[i]!, smooth(th));
      v = mix(v, FALL[i]!, falling);
      v = mix(v, LEAP[i]!, leap);
      t[i] = mix(v, reachFor[i]!, near);
    }
    const calm = 1 - near, L = 0, R = PER;
    // Faster is flatter, and the air presses the legs back.
    t[A.PP] = t[A.PP]! - 0.10 * pace * calm; t[A.HP] = t[A.HP]! + 0.08 * pace * calm;
    // Rising stretches the legs, sinking lifts them.
    const sink = clamp(-vy / 8, -1, 1) * calm * (1 - falling);
    for (const o of [L, R] as const) { t[o + S.KN] = Math.max(0.12, t[o + S.KN]! + 0.16 * sink); t[o + S.TF] = t[o + S.TF]! + 0.10 * sink; }
    // Small corrections: she balances on two jets. Trunk one way, legs and free arm the other.
    // One leg against the other, slowly, as a swimmer who stands in the water.
    const kick = this.wander(19, 0.56) * 0.13, roll = this.wander(0, 0.46) * 0.070 * calm, yaw = this.wander(1, 0.34) * 0.075 * calm, nod = this.wander(2, 0.55) * 0.045 * calm;
    t[A.PR] = roll; t[A.PW] = yaw; t[A.PP] = t[A.PP]! + nod; t[A.SR] = -roll * 0.8; t[A.SW] = -yaw * 0.7; t[A.HR] = -roll * 0.5 + this.wander(3, 0.2) * 0.02; t[A.HW] = -yaw * 0.5 + this.wander(4, 0.17) * 0.07;
    // She looks where she goes.
    t[A.HP] = clamp(t[A.HP]! + this.gazeUp, -0.3, 0.75);
    t[L + S.TA] = t[L + S.TA]! + 1.3 * roll + this.wander(5, 0.5) * 0.05; t[R + S.TA] = t[R + S.TA]! - 1.3 * roll + this.wander(6, 0.47) * 0.05;
    t[L + S.TF] = t[L + S.TF]! + (kick + this.wander(7, 0.38) * 0.09 - 1.2 * nod) * calm; t[R + S.TF] = t[R + S.TF]! + (-kick + this.wander(8, 0.35) * 0.09 - 1.2 * nod) * calm;
    t[L + S.KN] = t[L + S.KN]! + (this.wander(9, 0.52) * 0.17 - 0.5 * kick) * calm; t[R + S.KN] = t[R + S.KN]! + (this.wander(10, 0.49) * 0.17 + 0.5 * kick) * calm;
    t[L + S.FP] = t[L + S.FP]! + this.wander(11, 0.6) * 0.09 * calm; t[R + S.FP] = t[R + S.FP]! + this.wander(12, 0.57) * 0.09 * calm;
    t[L + S.AA] = t[L + S.AA]! - 1.5 * roll + this.wander(13, 0.36) * 0.08; t[L + S.AF] = t[L + S.AF]! + this.wander(14, 0.41) * 0.11; t[L + S.EL] = t[L + S.EL]! + this.wander(15, 0.41) * 0.11;
    t[R + S.EL] = t[R + S.EL]! + this.wander(16, 0.39) * 0.025; t[L + S.WF] = this.wander(17, 0.6) * 0.10;
  }

  /** Joints of the run at this moment of the stride, without the planted feet. `s` is the share of the stride on one foot. */
  private stride(out: Float64Array, speed: number, s: number): void {
    const p = this.phase, k = mix(0.92, 1.08, clamp((speed - 9) / 9, 0, 1));
    out.fill(0);
    out[A.PR] = sample(G.PR, p) * 0.8; out[A.PP] = -0.15 - 0.008 * (speed - 9) + sample(G.PP, p); out[A.PW] = sample(G.PW, p) * 1.1;
    out[A.SR] = sample(G.SR, p) * 0.8; out[A.SP] = -0.16 + sample(G.SP, p); out[A.SW] = sample(G.SW, p) * 1.15;
    out[A.HR] = sample(G.HR, p) * 0.5; out[A.HP] = 0.17 + 0.006 * (speed - 9) + sample(G.HP, p) * 0.5; out[A.HW] = sample(G.HW, p) * 0.8;
    // Lowest in the middle of each step on the ground.
    const step = frac(p * 2) - s;
    out[A.PY] = -0.062 - 0.026 * Math.cos(step * 2 * Math.PI);
    for (const { k: i, leg, v } of LIMB) for (let q = 0; q < 2; q++) {
      const own = frac(p + q * 0.5), n = own / s, u = leg ? (own < s ? n * n * (3 - 2 * n) * 0.4 + (n * (1 - n) * (1 - 2 * n) * 0.6 * s) / (1 - s) : 0.4 + (0.6 * (own - s)) / (1 - s)) : own;
      out[at(q, i)] = sample(v[q]!, u + q * 0.5);
    }
    for (let q = 0; q < 2; q++) { out[at(q, S.TF)] = mix(0.35, out[at(q, S.TF)]!, k); out[at(q, S.KN)] = Math.max(0.1, out[at(q, S.KN)]! * k); }
    out[S.AA] = out[S.AA]! + 0.13; out[S.GR] = 0.55; out[PER + S.GR] = 1;
    out[PER + S.AF] = out[PER + S.AF]! * 0.75; out[PER + S.EL] = mix(out[PER + S.EL]!, 1.45, 0.5);
  }

  step(ctx: GameContext, dt: number, told: Told): void {
    const c = ctx.courier, { d, x, v, t, feet, pose } = this, root = c.position, vy = c.velocity.y;
    this.time += dt;
    for (let i = 0; i < ANGLES; i++) this.speeds[i] = (d[i]! - this.before[i]!) / dt;
    this.before.set(d);
    const onFeet = c.mode === 'run' || (c.mode === 'land' && c.grounded), still = c.mode === 'ready', beaten = c.mode === 'hit' || c.mode === 'down';
    const speed = Math.max(c.speed, 3), often = 1.6 + 0.05 * speed, ahead = 0.32, behind = 0.46, s = clamp(((ahead + behind) / speed) * often, 0.05, 0.42);

    // --- Which foot comes down, and when.
    let want = 0;
    if (onFeet) want = 1;
    else if (!still && !beaten && c.landsIn !== null) {
      if (!this.aiming && c.landsIn < 0.8) { this.aiming = true; this.lead = d[S.TF]! >= d[PER + S.TF]! ? 0 : 1; }
      if (this.aiming) {
        this.phase = frac((this.lead ? 0.5 : 0) - c.landsIn * often + 1);
        want = smooth((0.125 - c.landsIn) / 0.115) * (1 - smooth(c.thrust * 1.6));
      }
    } else if (c.landsIn === null) this.aiming = false;
    if (c.grounded && !this.wasGrounded && !beaten) {
      this.phase = this.lead ? 0.5 : 0;
      this.first = true;
      this.dipV -= clamp(-this.vyWas, 0, 14) * 0.17;
      v[A.SP] = v[A.SP]! - clamp(-this.vyWas, 0, 14) * 0.12;
    } else if (onFeet) this.phase = frac(this.phase + often * dt);
    if (!c.grounded) this.vyWas = vy;
    if (want < this.run) {
      // Off the ground: the springs take over with the way everything was moving.
      if (this.run > 0.5) {
        for (let i = 0; i < X; i++) { x[i] = d[i]!; v[i] = clamp(this.speeds[i]!, -SNAP, SNAP); }
        for (const f of feet) if (!f.down) f.since = 9;
        this.run = 0;
      } else this.run = Math.max(want, this.run - dt / 0.02);
    } else this.run = onFeet ? Math.min(1, this.run + dt / (this.first && this.time > 0.3 ? 0.05 : 0.16)) : Math.max(this.run, Math.min(want, this.run + dt / 0.09));

    // Second Skin took a hit: she staggers and flies on.
    const spared = c.hit?.forgiven === true && !beaten;
    if (spared && !this.wasSpared) { this.stood = false; this.struck(c, 0.6); }
    this.wasSpared = spared;
    // --- Flight, standing and lying: springs.
    if (beaten) {
      if (!this.wasBeaten) { this.stood = this.wasGrounded; this.struck(c); }
      if (!this.stood) this.fallen(c, dt);
      if (this.stood) t.set((c.hit?.time ?? 9) < 0.22 ? RECOIL : KNEEL);
      else t.set(this.lies ? this.end : THROWN);
    }
    else if (still) {
      t.set(STAND); this.stands += dt;
      const u = this.stands - this.coldAt;
      if (u > 0) {
        const w = smooth(u / 0.7) * (1 - smooth((u - 3.1) / 0.8));
        for (let i = 0; i < X; i++) t[i] = mix(t[i]!, COLD[i]!, w);
        t[S.GR] = t[S.GR]! + 0.42 * w * Math.sin(u * 2 * Math.PI * 1.35); t[S.WF] = t[S.WF]! + 0.12 * w * Math.sin(u * 2 * Math.PI * 0.67);
        if (u > 4) this.coldAt = this.stands + 9 + 9 * this.random();
      }
      t[A.HW] = t[A.HW]! + this.wander(4, 0.11) * 0.16; t[A.PX] = -0.018 + this.wander(5, 0.09) * 0.012; t[A.PR] = 0.015 + this.wander(6, 0.09) * 0.01; } else this.aim(c);
    const was = v[A.PP]!, falls = beaten && !this.stood, limp = falls && !this.lies ? smooth((c.hit?.time ?? 9) / 0.5) : 1;
    for (let i = 0; i < X; i++) {
      if (falls && this.lies && i === A.PY) { v[i] = v[i]! - 14 * dt; x[i] = x[i]! + v[i]! * dt; continue; }
      // In the air nothing holds her upright but the air, and the limbs go on until she gathers them.
      const free = falls && !this.lies && (i === A.PP || i === A.PR || i === A.PW), w = SPRING[i]! * (still ? 0.8 : free ? 0.42 : beaten ? mix(0.55, 1.3, limp) : 1), z = free ? 0.45 : beaten ? 0.9 : DAMP[i]!;
      v[i] = v[i]! + (w * w * (t[i]! - x[i]!) - 2 * z * w * v[i]!) * dt;
      x[i] = x[i]! + v[i]! * dt;
    }
    // The legs are heavy: they stay where they are when the trunk swings.
    const swing = (v[A.PP]! - was) * 0.55;
    if (!still && !falls) for (let q = 0; q < 2; q++) { v[at(q, S.TF)] = v[at(q, S.TF)]! - swing; const n = at(q, S.KN); v[n] = Math.max(v[n]!, STOP * (0.04 - x[n]!)); }

    // --- The run on top of it.
    this.dipV += (-this.dip * 190 - this.dipV * 19) * dt;
    this.dip += this.dipV * dt;
    if (this.run > 0) {
      this.stride(t, speed, s);
      for (let i = 0; i < X; i++) d[i] = mix(x[i]!, t[i]!, this.run);
      d[A.PY] = d[A.PY]! + Math.max(this.dip, -0.15);
      d[A.SP] = d[A.SP]! + this.dip * 1.4; d[A.HP] = d[A.HP]! - this.dip * 1.2;
    } else for (let i = 0; i < X; i++) d[i] = x[i]!;
    // Breathing: chest and shoulders, faster on her feet.
    const breath = Math.sin(this.time * 2 * Math.PI * (onFeet ? 0.62 : 0.38));
    d[A.SP] = d[A.SP]! + breath * 0.010; d[A.HP] = d[A.HP]! - breath * 0.007; d[S.CU] = d[S.CU]! + 0.012 * breath; d[PER + S.CU] = d[PER + S.CU]! + 0.012 * breath;
    this.throwing(ctx, c, dt, beaten, still);
    this.glance(c, dt, beaten || still, onFeet);
    for (let q = 0; q < 2; q++) d[at(q, S.AA)] = d[at(q, S.AA)]! + this.push[q]! * (q ? 1 - smooth(this.given) : 1);

    // --- Machine and parcel.
    const pack = d[A.PP]! + d[A.SP]!, jet = beaten ? pack : -(0.16 + 0.12 * c.thrust), servo = 1 - Math.exp(-dt / 0.07);
    for (let q = 0; q < 2; q++) {
      d[M.NX + q] = d[M.NX + q]! + (clamp(jet - pack, -0.45, 0.45) - d[M.NX + q]!) * servo;
      d[M.NZ + q] = d[M.NZ + q]! + (clamp(-(d[A.PR]! + d[A.SR]!) * 1.6, -0.2, 0.2) - d[M.NZ + q]!) * servo;
    }
    d[M.NEEDLE] = 2.35 - 4.7 * c.spool + this.wander(18, 6) * 0.012;
    const hangs = clamp(-d[A.PP]! * 0.45, -0.1, 0.4), jolt = clamp((vy - this.pitchV) / dt, -60, 60);
    this.pitchV = vy;
    v[M.BX] = v[M.BX]! + ((hangs - d[M.BX]!) * 260 - v[M.BX]! * 7 - jolt * 0.12 - swing * 60) * dt;
    v[M.BZ] = v[M.BZ]! + ((-0.03 - d[M.BZ]!) * 300 - v[M.BZ]! * 8 - jolt * 0.10) * dt;
    d[M.BX] = clamp(d[M.BX]! + v[M.BX]! * dt, -0.25, 0.5); d[M.BZ] = clamp(d[M.BZ]! + v[M.BZ]! * dt, -0.30, 0.0);

    const r = c.orientation, { turned } = this;
    turned[0] = r.x; turned[1] = r.y; turned[2] = r.z; turned[3] = r.w;
    pose.set(d);
    pose.solve(root.x, root.y, root.z, turned);

    // --- Feet.
    const legs = still || this.run > 0 || feet[0].down || feet[1].down;
    if (legs) for (let q = 0; q < 2; q++) this.stand(ctx, q, s, often, ahead, behind, onFeet, still, told);
    if (!falls) for (let q = 0; q < 2; q++) this.clear(ctx, q, c);
    pose.set(d);
    pose.solve(root.x, root.y, root.z, turned);
    if (beaten && this.stood && c.grounded) {
      // Her legs give way: whatever is lowest, soles or knees, stays on the road and the hips come down with it.
      const low = this.shapes.low(pose) - root.y;
      if (low > 0.002 || low < 0) { d[A.PY] = d[A.PY]! - low; x[A.PY] = x[A.PY]! - low; v[A.PY] = low > 0 ? Math.min(v[A.PY]!, 0) : Math.max(v[A.PY]!, 0); pose.set(d); pose.solve(root.x, root.y, root.z, turned); }
    }
    if (falls && this.lies) this.settle(ctx, c, told);
    this.went.copy(c.velocity);
    if (this.run > 0.5 || still) for (let i = 0; i < X; i++) v[i] = (d[i]! - this.before[i]!) / dt;
    for (let q = 0; q < 2; q++) {
      const f = feet[q]!, b = B.toe[q]! * 3;
      if (f.down && !still) f.slip = Math.max(f.slip, Math.hypot(c.distance + root.z - pose.p[b + 2]! - f.along, pose.p[b]! - f.side));
    }
    this.wasGrounded = c.grounded;
    this.wasBeaten = beaten;
  }

  /** The touch: where and from which side it came turns her, what was not touched goes on for a moment. */
  private struck(c: CourierState, much = 1): void {
    const { v, pose, went, part } = this, h = c.hit;
    this.lies = false; this.rests = 0; this.met.clear();
    if (!h || this.stood) return;
    const i = B.pelvis * 3, { p } = pose, n = h.normal, k = clamp(h.speed ?? 8, 3, 13) * much, stop = much < 1 ? k * 0.5 : clamp(c.velocity.z - went.z, 0, 12);
    const x = clamp((h.point?.x ?? 0) - p[i]!, -0.5, 0.5), y = clamp((h.point?.y ?? 9) - p[i + 1]! - 0.1, -0.7, 0.7), z = clamp((h.point?.z ?? 0) - p[i + 2]!, -0.6, 0.6);
    const add = (a: number, by: number, most: number) => { v[a] = clamp(v[a]! + by, -most, most); };
    add(A.PP, k * (y * n.z - z * n.y), 6); add(A.PW, k * (z * n.x - x * n.z) * 1.2, 5); add(A.PR, k * (x * n.y - y * n.x), 5);
    add(A.HP, -stop * 0.55, 8); add(A.SP, -stop * 0.35, 6);
    for (let q = 0; q < 2; q++) {
      const own = part.endsWith(q ? 'Right' : 'Left'), arm = own && /Arm|hand/.test(part), leg = own && /thigh|shin|foot/.test(part);
      add(at(q, S.AF), arm ? -k : stop * 0.9, 12); add(at(q, S.AA), arm ? k * 0.5 : stop * 0.2, 8); add(at(q, S.EL), arm ? k * 0.8 : -stop * 0.35, 9);
      add(at(q, S.TF), leg ? -k * 0.6 : stop * 0.5, 9); add(at(q, S.KN), leg ? k * 0.7 : -stop * 0.25, 9);
    }
  }
  /** Is there something under her that holds her? Then she lies down on it the way she was tipped. */
  private fallen(c: CourierState, dt: number): void {
    const { x, v, end } = this, root = c.position.y - c.velocity.y * dt, low = c.altitude < 0.5 ? this.shapes.low(this.pose) - root : 0, road = c.grounded || (c.altitude < 0.5 && low <= -c.altitude), held = road || c.mode === 'down', since = c.hit?.time ?? 9;
    this.rests = Math.abs(c.velocity.y) < 0.3 && since > 0.1 ? this.rests + dt : 0;
    if (this.lies) { if (road || c.altitude < 0.3) this.floor = -c.altitude; else if (!held && c.velocity.y < -1) this.lies = false; return; }
    if (!held && this.rests < 0.06) return;
    this.lies = true;
    this.floor = road ? -c.altitude : this.shapes.low(this.pose) - root;
    const back = x[A.PP]! + 0.12 * v[A.PP]! > 0.06, side = x[A.PR]! + 0.1 * v[A.PR]! + 0.3 * x[A.PW]! < 0 ? 1 : 0, from = back ? SEAT : FOURS;
    end.set(from);
    // The same pose for the other side: what the left does, the right does, and every roll and yaw turns round.
    if (side) { for (let i = 0; i < PER; i++) { end[12 + i] = from[12 + PER + i]!; end[12 + PER + i] = from[12 + i]!; } for (const i of [A.PX, A.PR, A.PW, A.SR, A.SW, A.HR, A.HW]) end[i] = -from[i]!; }
    end[A.PW] = clamp(x[A.PW]! + 0.15 * v[A.PW]!, -0.6, 0.6); end[A.PR] = end[A.PR]! + clamp(x[A.PR]! * 0.3, -0.12, 0.12);
    // The legs give way as fast as she comes down.
    const down = clamp(-this.went.y, 0, 9);
    v[A.PY] = -down;
    for (let q = 0; q < 2; q++) { v[at(q, S.KN)] = v[at(q, S.KN)]! + down * 1.3; v[at(q, S.TF)] = v[at(q, S.TF)]! + down * 0.8; }
    v[A.SP] = v[A.SP]! - down * 0.25; v[A.HP] = v[A.HP]! - down * 0.35;
  }
  /** She rests on whatever of her is lowest, never in it and never above it. */
  private settle(ctx: GameContext, c: CourierState, told: Told): void {
    const { shapes, pose, d, x, v, met, spot, hit } = this, floor = c.position.y + this.floor, low = shapes.low(pose) - floor;
    if (low < 0) { d[A.PY] = d[A.PY]! - low; x[A.PY] = x[A.PY]! - low; v[A.PY] = Math.max(v[A.PY]!, 0); this.whole(c); shapes.place(pose); }
    if (!told.touch) return;
    for (const b of shapes.body) {
      const y = Math.min(b.a.y, b.b.y) - b.radius - floor;
      if (y > 0.012 || met.has(b.part)) continue;
      met.add(b.part);
      spot.copy(b.a.y < b.b.y ? b.a : b.b); spot.y -= b.radius;
      ctx.street.ground(spot.x, spot.z, hit);
      told.touch(b.part, spot, hit.normal, c.grounded ? hit.surface : c.hit?.surface ?? 'steel', Math.abs(this.went.y));
    }
  }

  /** Turns the leg so that the ball of the foot is at (x, y, z) with the foot pitched by `pitch` (heel up is negative) and the toes flat. */
  private place(q: number, x: number, y: number, z: number, pitch: number, yaw: number, weight: number): number {
    const { d, pose, q: r, w } = this, k = q * PER, i = B.toe[q]! * 3;
    zxy(r, 0, 0, pitch, 0);
    zxy(r, 4, 0, 0, yaw);
    mul(r, 0, r, 4, r, 0);
    turn(w, 0, r, 0, OFF[i]!, OFF[i + 1]!, OFF[i + 2]!);
    for (let j = 0; j < 5; j++) keep[j] = d[k + LEG[j]!]!;
    const short = reach(pose, d, q, x - w[0]!, y - w[1]!, z - w[2]!);
    pose.set(d);
    for (const b of [B.thigh[q]!, B.calf[q]!]) mul(pose.g, b * 4, pose.g, (b === B.calf[q] ? B.thigh[q]! : B.pelvis) * 4, pose.q, b * 4);
    mulInverse(r, 4, pose.g, B.calf[q]! * 4, r, 0);
    const a = r[4]!, b = r[5]!, c = r[6]!, e = r[7]!;
    d[k + S.FP] = Math.asin(clamp(2 * (b * c + a * e), -1, 1));
    d[k + S.FR] = Math.atan2(-2 * (a * b - c * e), 1 - 2 * (a * a + c * c));
    d[k + S.FY] = Math.atan2(-2 * (a * c - b * e), 1 - 2 * (a * a + b * b));
    d[k + S.TO] = Math.max(0, -pitch);
    if (weight < 1) for (let j = 0; j < 5; j++) d[k + LEG[j]!] = mix(keep[j]!, d[k + LEG[j]!]!, weight);
    if (weight < 1) { d[k + S.FR] = d[k + S.FR]! * weight; d[k + S.FY] = d[k + S.FY]! * weight; d[k + S.TO] = d[k + S.TO]! * weight; }
    return short;
  }

  private stand(ctx: GameContext, q: number, s: number, often: number, ahead: number, behind: number, onFeet: boolean, still: boolean, told: Told): void {
    const c = ctx.courier, root = c.position, f = this.feet[q]!, { d, pose, spot, hit } = this, o = q ? 1 : -1, own = frac(this.phase + q * 0.5), name: Side = q ? 'right' : 'left', k = q * PER;
    if (still) {
      // Standing: soles flat, a little apart, one half a foot ahead.
      ctx.street.ground(root.x + o * 0.115, root.z, hit);
      this.place(q, root.x + o * 0.115, hit.height + BALL_HEIGHT, root.z - BALL.ahead + 0.055 + o * 0.045, 0, -o * 0.16, 1);
      f.down = false;
      return;
    }
    if (f.down) {
      const u = own < 0.75 ? own / s : 0, gone = !onFeet;
      if (gone) f.off += 1 / 120; else f.heel = u < 0.3 ? 0 : -0.98 * smooth((u - 0.3) / 0.85);
      const heel = gone ? mix(f.heel, -0.98, smooth(f.off / 0.18)) : f.heel;
      f.since += 1 / 120;
      const fresh = 1 - smooth(f.since / 0.03);
      for (let i = 0; i < LEG.length; i++) { curve0[i] = d[k + LEG[i]!]!; curveV[i] = (curve0[i]! - f.was[i]!) * 120; f.was[i] = curve0[i]!; }
      const short = this.place(q, f.side, f.height + f.above * fresh, c.distance + root.z - f.along, mix(heel, f.pitch, fresh), 0, 1);
      // A leg that is nearly straight cannot follow the road any more: the toe comes off before the knee has to snap.
      const opens = (this.before[k + S.KN]! - d[k + S.KN]!) * 120 > Math.min(SNAP, STOP * (d[k + S.KN]! - 0.04));
      if (this.run === 0) {
        // Pushes off: the springs of the flight learn from the leg, so that they can take it over at any moment.
        const off = short > 0.0015 || f.since > 0.22 || opens;
        for (let i = 0; i < LEG.length; i++) {
          const j = k + LEG[i]!, speed = clamp(off ? this.speeds[j]! : (d[j]! - this.before[j]!) * 120, -SNAP, SNAP);
          if (off) d[j] = this.before[j]! + speed / 120;
          this.x[j] = d[j]!; this.v[j] = speed;
        }
        if (off) { f.down = false; f.since = 9; this.slips[this.slipCount++ % 10] = f.slip; told.lift(name, spot.set(f.side, f.height - BALL_HEIGHT, c.distance + root.z - f.along)); }
        return;
      }
      const snap = (u > 0.55 || gone) && opens;
      if (u >= 1 || short > 0.0015 || snap || (gone && f.since > 0.22)) {
        // Off: remember how far the joints are from the curve.
        f.down = false;
        for (let i = 0; i < LEG.length; i++) {
          f.leftV[i] = clamp(this.speeds[k + LEG[i]!]! - curveV[i]!, -SNAP, SNAP);
          f.left[i] = this.before[k + LEG[i]!]! + this.speeds[k + LEG[i]!]! / 120 - curve0[i]!;
        }
        f.since = 0; f.lasts = onFeet ? 0.42 * (1 - s) / often : 0.28;
        this.slips[this.slipCount++ % 10] = f.slip;
        for (let i = 0; i < LEG.length; i++) d[k + LEG[i]!] = curve0[i]! + f.left[i]!;
        told.lift(name, spot.set(f.side, f.height - BALL_HEIGHT, c.distance + root.z - f.along));
      }
      return;
    }
    f.since += 1 / 120;
    for (let i = 0; i < LEG.length; i++) f.was[i] = d[k + LEG[i]!]!;
    const { lasts } = f, fade = 1 - smooth(f.since / lasts), h = clamp(f.since / lasts, 0, 1), drive = h * (1 - h) * (1 - h) * lasts;
    if (fade > 0) for (let i = 0; i < LEG.length; i++) d[k + LEG[i]!] = d[k + LEG[i]!]! + f.left[i]! * fade + f.leftV[i]! * drive;
    if (fade > 0) d[k + S.KN] = Math.max(d[k + S.KN]!, 0.04);
    // The last part of the swing goes to where the foot will come down, and pulls back as it does.
    const left = (1 - own) / often, near = own > 0.5 ? smooth(1 - left / 0.13) : 0, x = root.x + o * 0.062;
    const land = own < s * 0.5 && this.run > 0.3 && onFeet;
    if (near > 0 || land) {
      // It is already as fast as the road when it meets it: no jolt in the knee.
      const l = land ? 0 : left, e = smooth(l / 0.075), pull = Math.max(0, 1 - l / 0.10), z = root.z - (ahead + 0.5 * Math.max(c.speed, 3) * l * pull * pull);
      ctx.street.ground(x, z, hit);
      const ground = c.grounded ? hit.height : root.y;
      this.place(q, x, ground + BALL_HEIGHT + 0.10 * e, z, 0.03 + 0.10 * e, 0, (land ? 1 : near) * smooth(this.run * 1.25));
      if (!land) return;
    }
    if (!land) return;
    // Down. Where the ball of the foot is now, there it stays.
    const { g, p } = this.whole(c), i = B.toe[q]! * 3, j = B.foot[q]! * 4, z = clamp(p[i + 2]!, root.z - ahead - 0.1, root.z + 0.05), at0 = clamp(p[i]!, root.x + o * 0.09 - 0.07, root.x + o * 0.09 + 0.07);
    ctx.street.ground(at0, z, hit);
    f.down = true; f.side = at0; f.along = c.distance + root.z - z; f.height = hit.height + BALL_HEIGHT; f.slip = f.off = f.heel = 0; f.since = 0;
    f.above = clamp(p[i + 1]! - f.height, 0, 0.2);
    f.pitch = clamp(Math.asin(clamp(2 * (g[j + 1]! * g[j + 2]! + g[j]! * g[j + 3]!), -1, 1)), -0.9, f.above * 4);
    this.place(q, f.side, f.height + f.above, z, f.pitch, 0, 1);
    pose.set(d);
    told.contact(name, spot.set(at0, hit.height, z), hit.normal, hit.surface, this.first ? clamp(0.25 + -this.vyWas / 12, 0.4, 1) : 0.34 + 0.012 * c.speed);
    this.first = false;
  }

  private whole(c: CourierState): Pose { this.pose.set(this.d); this.pose.solve(c.position.x, c.position.y, c.position.z, this.turned); return this.pose; }

  /** Nothing of the sole goes under the ground. */
  private clear(ctx: GameContext, q: number, c: CourierState): void {
    if (c.altitude > 0.5 || this.feet[q]!.down) return;
    const { w, hit, d } = this, pose = this.whole(c), a = B.foot[q]! * 3, t = B.toe[q]! * 3, g = pose.g, p = pose.p;
    let low = Infinity;
    turn(w, 0, g, B.foot[q]! * 4, HEEL[0], HEEL[1], HEEL[2]); low = Math.min(low, p[a + 1]! + w[1]!);
    low = Math.min(low, p[t + 1]! - BALL_HEIGHT);
    turn(w, 0, g, B.toe[q]! * 4, TIP[0], TIP[1], TIP[2]); low = Math.min(low, p[t + 1]! + w[1]!);
    if (!ctx.street.ground(p[t]!, p[t + 2]!, hit)) return;
    const deep = hit.height + 0.002 - low;
    if (deep <= 0) return;
    const k = q * PER, was = d[k + S.TF]! - d[k + S.KN]!;
    reach(pose, d, q, p[a]!, p[a + 1]! + deep, p[a + 2]!);
    d[k + S.FP] = d[k + S.FP]! + was - (d[k + S.TF]! - d[k + S.KN]!);
    // In the air the springs learn that the road is in the way: the leg opens in its own time when she rises, it does not press after the road.
    if (this.run === 0 && !this.wasBeaten) for (const n of LEG) { const j = k + n; this.x[j] = d[j]!; this.v[j] = clamp((d[j]! - this.before[j]!) * 120, -6, 6); }
  }
}
const keep = new Float64Array(5), curve0 = new Float64Array(LEG.length), curveV = new Float64Array(LEG.length);
/** Fastest a knee may open while the toe is still on the road, rad/s. */
const SNAP = 16;
/** It slows down before it is straight: so many times the angle left, per second. */
const STOP = 16;
export { HIP_HEIGHT };
