import { Vector2, Vector3, Vector4 } from 'three';
import { cameraPosition, dot, float, max, renderGroup, sin, smoothstep, uniform, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { extraWater, Trail } from './trail';
import { runoff } from './runoff';
import { Pulse } from './pulse';
import { Drainage } from './drainage';
import type { AirState, GameContext, GroundHit, Surface } from '../contracts';

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** The two streams merge a few diameters below the mouths. Use their combined
 * momentum for distant cloth, signs and the water. Simulation never reads a
 * joint from the last *drawn* frame. O4 supplies the fixed-step nozzle pose. */
export class Air implements AirState {
  readonly pulse = new Pulse();
  get nozzleHeat() { return this.pulse.heat; }
  readonly trail = new Trail();
  readonly drains = new Drainage();
  readonly wind = new Vector3();
  readonly downwash = { centre: new Vector3(), strength: 0, radius: 0.5, surface: 'asphalt' as Surface };
  readonly ground: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'asphalt', wetness: 0, waterDepth: 0 };
  // xyz position of the footprint and its radius, interpolated for pictures.
  readonly footprint = uniform(new Vector4(0, 0, 0, 0.5)).setGroup(renderGroup);
  // Exposed pavement beneath the burst, in x,z, metres of radius and
  // fraction uncovered. The hole closes at the old impact after cutoff.
  readonly cavity = uniform(new Vector4(0, 0, 0.5, 0)).setGroup(renderGroup);
  // Time, pressure, available water, forward speed.
  readonly water = uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);
  // A low volume shared by mist and rain. When the turbine lifts
  // water the spray itself accounts for the drops behind this bank.
  private readonly bank = uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);
  available = 0;
  // Extra water caught in the left and right wheel tracks respectively.
  readonly tracks = uniform(new Vector2()).setGroup(renderGroup);
  private readonly sideHit: GroundHit = { ...this.ground, normal: new Vector3(0, 1, 0) };
  get wettest() {
    return this.available + Math.max(this.tracks.value.x, this.tracks.value.y);
  }
  private readonly left = new Vector3();
  private readonly right = new Vector3();
  private readonly axisL = new Vector3();
  private readonly axisR = new Vector3();
  private readonly breeze = uniform(this.wind).setGroup(renderGroup);
  private readonly impact = uniform(this.downwash.centre).setGroup(renderGroup);
  // Mouth Y, jet speed, peak wall speed, radius of that peak.
  private readonly flow = uniform(new Vector4(1, 0, 0, 0.5)).setGroup(renderGroup);
  // Horizontal travel per metre of descent.
  private readonly tilt = uniform(new Vector3()).setGroup(renderGroup);
  // Half the vector between the mouths, projected on the street.
  private readonly separation = uniform(new Vector3()).setGroup(renderGroup);
  // Centre of the chest and how much air the moving body entrains.
  private readonly wake = uniform(new Vector4()).setGroup(renderGroup);

  reset() {
    this.pulse.reset();
    this.trail.reset();
    this.drains.reset();
    this.wind.set(0, 0, 0);
    this.water.value.set(0, 0, 0, 0);
    this.bank.value.set(0, 0, 0, 0);
    this.available = 0;
    this.cavity.value.set(0, 0, 0.5, 0);
    this.footprint.value.set(0, 0, 0, 0.5);
    this.tracks.value.set(0, 0);
    this.downwash.centre.set(0, 0, 0);
    this.downwash.strength = 0;
    this.downwash.radius = 0.5;
    this.downwash.surface = 'asphalt';
    this.ground.height = this.ground.waterDepth = this.ground.wetness = 0;
    this.ground.normal.set(0, 1, 0);
    this.ground.surface = 'asphalt';
    this.flow.value.set(1, 0, 0, 0.5);
    this.tilt.value.set(0, 0, 0);
    this.separation.value.set(0, 0, 0);
    this.wake.value.set(0, 0, 0, 0);
  }

  shift(offset: Vector3) {
    this.downwash.centre.add(offset);
    this.ground.height += offset.y;
    this.flow.value.x += offset.y;
    this.cavity.value.x += offset.x;
    this.cavity.value.y += offset.z;
    const w = this.wake.value;
    w.set(w.x + offset.x, w.y + offset.y, w.z + offset.z, w.w);
  }

  step(ctx: GameContext, t: number, dt = 1 / 120) {
    const { courier: c, courierVisual, street } = ctx;
    this.drains.step(ctx.forced.rain ?? ctx.run?.rain ?? 0);
    const p = c.position, impact = this.downwash, centre = impact.centre, tilt = this.tilt.value;
    const burn = ctx.forced.empty ? 0 : clamp(c.thrust, 0, 1);
    this.pulse.step(c.burning && !ctx.forced.empty, burn, dt);
    const gust = 0.36 * Math.sin(0.87 * t + 0.38) + 0.21 * Math.sin(2.07 * t);
    this.wind.set(0.35 + 0.42 * Math.sin(0.56 * t) - gust * 0.31, 0.061 * Math.sin(1.23 * t), 0.98 + gust);
    this.wake.value.set(p.x, p.y + 1, p.z, ctx.forced.empty ? 0 : 0.26 * c.speed);

    // Intersect both gimballed axes with the plane at their mean height.
    // Limit the slope if the rig tips over during a collision.
    const l = this.left, r = this.right, dl = this.axisL, dr = this.axisR;
    courierVisual.nozzle('left', l, dl);
    courierVisual.nozzle('right', r, dr);
    dl.multiplyScalar(1 / Math.max(0.25, -dl.y));
    dr.multiplyScalar(1 / Math.max(0.25, -dr.y));
    dl.set(clamp(dl.x, -0.52, 0.52), 0, clamp(dl.z, -0.52, 0.86));
    dr.set(clamp(dr.x, -0.52, 0.52), 0, clamp(dr.z, -0.52, 0.86));
    const y = (l.y + r.y) * 0.5;
    l.addScaledVector(dl, l.y - y);
    r.addScaledVector(dr, r.y - y);
    this.separation.value.subVectors(r, l).multiplyScalar(0.5).setY(0);
    tilt.addVectors(dl, dr).multiplyScalar(0.5);
    const x = (l.x + r.x) * 0.5, z = (l.z + r.z) * 0.5;
    const road = p.y - c.altitude, fall = Math.max(0, y - road);
    centre.set(x + tilt.x * fall, road, z + tilt.z * fall);
    const hit = this.ground, found = street.ground(centre.x, centre.z, hit);
    if (!found) {
      hit.height = road;
      hit.normal.set(0, 1, 0);
      hit.surface = c.surface;
      hit.waterDepth = hit.wetness = 0;
    }
    centre.y = hit.height + hit.waterDepth;
    impact.surface = hit.surface;
    const surface = hit.surface;
    // Wet stone can be atomised even with no measurable puddle.
    const film = surface === 'block' ? 0.58 : surface === 'asphalt' ? 0.72 : surface === 'puddle' ? 1 : 0.45;
    const pool = clamp(hit.waterDepth / 0.005, 0, 1);
    this.available = Math.max(0, hit.wetness * film * (1 - pool) + pool);
    const h = Math.max(0, p.y - centre.y);
    impact.radius = 0.42 + 0.21 * h;
    // Dynamic pressure falls as the square of jet width. Beyond 5 m only
    // a little capillary motion remains. No wall jet over a void.
    impact.strength = found ? burn * clamp((8 - h) * 0.25, 0, 1) / (1 + 0.34 * h * h) : 0;
    // Same two landing points as the splash in S1's listener. Even a dry
    // crown can have standing water in just one of its wheel tracks.
    const extra = this.tracks.value.set(0, 0);
    if (impact.strength > 0.02 && this.available < 1) {
      const reach = impact.radius * 2.13, out = this.sideHit;
      if (street.ground(centre.x - reach, centre.z, out)) extra.x = (1 - this.available) * clamp(out.waterDepth / 0.005, 0, 1);
      if (street.ground(centre.x + reach, centre.z, out)) extra.y = (1 - this.available) * clamp(out.waterDepth / 0.005, 0, 1);
    }
    // The centre clears first. A little water remains among the stones.
    // Relax at the simulation rate so a cut leaves water running back in
    // behind the courier rather than dragging the opening along with her.
    const hole = this.cavity.value;
    const open = clamp((impact.strength - 0.08) * 1.37, 0, 1) * this.available;
    if (open > 0.02) {
      const follow = hole.w < 0.01 ? 1 : 0.29;
      hole.x += (centre.x - hole.x) * follow;
      hole.y += (centre.z - hole.y) * follow;
      hole.z = impact.radius * 0.87;
    }
    hole.w += (open - hole.w) * (open > hole.w ? 0.34 : 0.089);
    if (hole.w < 0.001) hole.w = 0;
    this.flow.value.set(y, 64 * Math.sqrt(burn), 25 * impact.strength, impact.radius);
  }

  draw(ctx: GameContext, time: number) {
    const { centre, radius, strength } = this.downwash;
    const p = ctx.interpolated.position, c = ctx.courier;
    this.footprint.value.set(centre.x + p.x - c.position.x, centre.y, centre.z + p.z - c.position.z, radius);
    this.water.value.set(time, strength, this.available, c.speed);
    const f = this.footprint.value;
    this.bank.value.set(f.x, f.y + 0.23, f.z + c.speed * 0.093,
      clamp((this.trail.crownUntil - time) * 6, 0, 1));
  }

  /** Closest point on the segment from a raindrop to the eye in
   * coordinates of the shallow spray volume. A near drop always
   * survives if the entire bank is behind it. Evaluated per vertex. */
  private obscured(spot: Node<'vec3'>, centre: Node<'vec3'>, scale: Node<'vec3'>) {
    const ray = cameraPosition.sub(spot).mul(scale);
    const d = spot.sub(centre).mul(scale);
    const t = dot(d, ray).negate().div(dot(ray, ray).max(0.0001)).saturate();
    const closest = d.add(ray.mul(t));
    return smoothstep(0.86, 2.23, dot(closest, closest)).oneMinus();
  }

  rainThrough(spot: Node<'vec3'>, falling = false) {
    const bank = this.obscured(spot, this.bank.xyz, vec3(0.85, 2.28, 0.54));
    const clear = bank.mul(this.bank.w).oneMinus();
    if (!falling) return clear;
    // The late heat pass bends the opaque picture. An undistorted
    // streak behind that column would shine straight through both
    // flames. Fade it where the light crosses the mixing region.
    const mouth = this.outlets().add(vec3(0,-0.29,0.077));
    const hot = this.obscured(spot, mouth, vec3(2.36,1.94,2.75));
    return clear.mul(hot.mul(smoothstep(13,46,this.flow.y)).oneMinus());
  }

  readonly runoff = (position: Node, normal: Node, onCourier = false): Node =>
    runoff(position, normal, this.water.x, onCourier ? this.water.w : undefined);

  /** Delayed pressure at the rail. The body entrains a wake in
   * coasting flight too. Offset each row of the cloth in time. */
  passing(spot: Node<'vec3'>, lag: Node<'float'>) {
    const d = spot.sub(this.wake.xyz);
    const along = d.z.sub(this.water.w.mul(lag));
    const pulse = this.wake.w.mul(0.16).add(this.flow.y.mul(0.008)).min(1.18);
    return pulse.div(along.pow2().mul(0.051).add(d.y.pow2().mul(0.24))
      .add(d.x.pow2().mul(0.012)).add(0.51));
  }

  /** Centre of the extra samples in the rain by the hot metal. */
  outlets() {
    const at = this.footprint.xz.sub(this.tilt.xz.mul(this.flow.x.sub(this.footprint.y)));
    return vec3(at.x, this.flow.x, at.y);
  }

  /** The fast central streams entrain and evaporate drops. Larger
   * drops clear the shear layer in a curved skirt. Use the same
   * gimbal, merge distance and spread as the air velocity field. */
  partRain(p: Node<'vec3'>, size: Node<'float'>) {
    const fall = this.flow.x.sub(p.y);
    const power = this.flow.y.mul(1 / 64);
    const h = p.y.sub(this.footprint.y).max(0);
    const d = p.xz.sub(this.footprint.xz).add(this.tilt.xz.mul(h));
    const split = this.separation.xz.mul(fall.mul(-0.85).add(1).saturate());
    const side = dot(split,d).mul(49).clamp(-1,1);
    const width = fall.clamp(0,2.3).mul(0.195).add(0.135);
    const radial = d.sub(split.mul(side)).div(width);
    const range = dot(radial,radial).toVar();
    const heat = power.mul(smoothstep(-0.13,0.094,fall)).mul(smoothstep(1.48,3.02,fall).oneMinus());
    const outward = heat.mul(smoothstep(0.55,5.42,range).oneMinus()).mul(size.mul(-0.22).add(1));
    const entrained = heat.mul(smoothstep(0.44,1.92,range).oneMinus()).saturate();
    const xz = radial.mul(width.mul(0.74)).add(this.tilt.xz.mul(0.056)).mul(outward);
    const movement = vec3(xz.x, outward.mul(-0.067), xz.y.add(outward.mul(0.047)));
    return { point:p.add(movement), drift:movement.mul(28), left:entrained.oneMinus() };
  }

  /** Fraction of the smooth film blown away. The front is short and
   * steep, rolling into a longer apron behind the impact (+Z). */
  readonly opening = (position: Node): Node => {
    const hole = this.cavity, t = this.water.x;
    const d = (position as Node<'vec3'>).xz.sub(hole.xy).div(hole.z);
    const p = vec2(d.x, d.y.mul(0.79));
    const edge = sin(p.x.mul(11).add(p.y.mul(7)).sub(t.mul(16))).mul(0.105)
      .add(sin(p.y.mul(17).sub(p.x.mul(6)).sub(t.mul(24))).mul(0.077));
    return smoothstep(0.29, 1.32, dot(p, p).add(edge)).oneMinus().mul(hole.w);
  };

  /** Advect capillary crests outwards. Two wave numbers and a ragged
   * front keep them from becoming concentric circles drawn on the road. */
  readonly ripple = (position: Node): Node => {
    const p = position as Node<'vec3'>, ground = this.footprint, water = this.water;
    const d = p.xz.sub(ground.xz), r = max(dot(d, d), 0.0001).sqrt(), u = r.div(ground.w);
    const q = r.add(d.y.mul(0.13)).add(sin(d.x.mul(7).add(d.y.mul(3))).mul(0.036));
    const edge = smoothstep(0.32, 0.97, u).mul(smoothstep(1.1, 3.9, u).oneMinus());
    const crest = sin(q.mul(31).sub(water.x.mul(20)));
    const fine = sin(q.mul(69).sub(water.x.mul(33)).add(sin(d.y.mul(16))));
    const side = d.x.div(r);
    const supply = water.z.add(extraWater(side, this.tracks));
    const amount = edge.mul(water.y.sqrt()).mul(supply).mul(crest.mul(0.064).add(fine.mul(0.028)));
    // Inside the first ring the two jets churn the water in different
    // directions. A smooth central disc would leave a window reflection
    // unbroken at the very point where the gas hits the road.
    const centre = smoothstep(0.45, 1.42, u).oneMinus().mul(water.y).mul(water.z);
    const shear = vec2(
      sin(d.x.mul(29).add(d.y.mul(17)).add(fine.mul(1.1)).sub(water.x.mul(24))),
      sin(d.y.mul(46).sub(d.x.mul(13)).add(crest.mul(1.7)).sub(water.x.mul(35))),
    );
    return d.mul(amount.div(r)).add(shear.mul(centre.mul(0.086))).add(this.trail.rings(d, water.w, p.xz));
  };

  velocityAt(x: number, y: number, z: number, out: Vector3): Vector3 {
    const centre = this.downwash.centre, f = this.flow.value, k = this.tilt.value;
    const dx = x - centre.x, dz = z - centre.z, h = Math.max(0, y - centre.y);
    const r2 = dx * dx + dz * dz;
    // Wall jet. Peak at r = f.w, then 1/r speed loss and vertical spreading.
    const layer = 0.14 + 0.27 * Math.sqrt(r2);
    const wall = (2 * f.z * f.w) / ((f.w * f.w + r2) * (1 + (h / layer) ** 2));
    // Free jet. Smooth bell profile across a growing section, velocity
    // tending to zero at the stagnation point and above the mouth.
    const s = f.x - y, width = 0.18 + 0.18 * Math.max(s, 0);
    const jetX = dx + k.x * h, jetZ = dz + k.z * h;
    // Two peaks just below the nozzles. As entrainment merges the jets,
    // normalise their overlap so speed does not double on the centreline.
    const spread = clamp(1 - s * 0.85, 0, 1), split = this.separation.value;
    const sx = spread * split.x, sz = spread * split.z, gap2 = sx * sx + sz * sz;
    const w2 = width * width / (1 + 22 * gap2);
    const a = 1 + ((jetX - sx) ** 2 + (jetZ - sz) ** 2) / w2;
    const b = 1 + ((jetX + sx) ** 2 + (jetZ + sz) ** 2) / w2;
    const overlap = 1 + 1 / (1 + 2 * gap2 / w2);
    const jet = f.y * (0.18 / width) * clamp(1 + s * 12, 0, 1) * clamp(h * 5, 0, 1) * (1 / (a * a) + 1 / (b * b)) / overlap;
    const w = this.wake.value;
    const draft = w.w / (1 + 1.6 * (x - w.x) ** 2 + (y - w.y) ** 2 + 0.74 * (z - w.z - 0.4) ** 2);
    return out.set(this.wind.x + wall * dx + k.x * jet, this.wind.y - jet, this.wind.z + wall * dz + k.z * jet - draft);
  }

  /** Same field as velocityAt. World space in all three stages. */
  readonly velocity = (position: Node): Node => {
    const p = position as Node<'vec3'>, f = this.flow, k = this.tilt;
    const d = p.sub(this.impact), h = max(0, d.y), r2 = dot(d.xz, d.xz);
    const layer = r2.sqrt().mul(0.27).add(0.14);
    const wall = f.z.mul(2).mul(f.w).div(f.w.mul(f.w).add(r2).mul(h.div(layer).pow2().add(1)));
    const s = f.x.sub(p.y), width = max(s, 0).mul(0.18).add(0.18);
    const radial = d.xz.add(k.xz.mul(h));
    const split = this.separation.xz.mul(s.mul(-0.85).add(1).saturate()), gap2 = dot(split, split);
    const w2 = width.mul(width).div(gap2.mul(22).add(1));
    const a = radial.sub(split), b = radial.add(split);
    const peakA = dot(a, a).div(w2).add(1).pow2().reciprocal();
    const peakB = dot(b, b).div(w2).add(1).pow2().reciprocal();
    const overlap = gap2.mul(2).div(w2).add(1).reciprocal().add(1);
    const jet = f.y.mul(float(0.18).div(width)).mul(s.mul(12).add(1).saturate()).mul(h.mul(5).saturate())
      .mul(peakA.add(peakB)).div(overlap);
    const offset = p.sub(this.wake.xyz).sub(vec3(0, 0, 0.4));
    const draft = this.wake.w.div(dot(offset.mul(offset), vec3(1.6, 1, 0.74)).add(1));
    return this.breeze.add(vec3(d.x.mul(wall), jet.negate(), d.z.mul(wall).sub(draft))).add(k.mul(jet));
  };
}
