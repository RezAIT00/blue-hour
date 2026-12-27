import { Vector3, Vector4 } from 'three';
import type { Node } from 'three/webgpu';
import { dot, Fn, If, int, max, mix, renderGroup, sin, smoothstep, uniform, uniformArray, vec2, vec4 } from 'three/tsl';
import type { Air } from './air';

type F = Node<'float'>;
const slots = 64;
export const lifetime = 1.24;
export const wallTime = 0.64;

/** Share the angular falloff between standing waves, the spray surface
 * and droplets at their launch positions. X points right across the road. */
export function extraWater(dirX: Node<'float'>, tracks: Node<'vec2'>) {
  return max(0, dirX.negate()).pow2().mul(tracks.x).add(max(0, dirX).pow2().mul(tracks.y));
}

/** One sample of the impact at 40 Hz, never one per droplet. Positions
 * stay with their patch of road even if the world origin shifts. The
 * oldest useful sample is the wake slope, up to 1.5 s after ejection. */
export class Trail {
  private readonly history = Array.from({ length: slots }, () => new Vector4(0, 0, 0, 0));
  private readonly edges = Array.from({ length: slots }, () => new Vector4(0, 0, 0, 0));
  private readonly channels = uniformArray<'vec4'>(this.edges, 'vec4').setGroup(renderGroup);
  readonly samples = uniformArray<'vec4'>(this.history, 'vec4').setGroup(renderGroup);
  readonly origin = uniform(new Vector3()).setGroup(renderGroup);
  private readonly phase = uniform(0).setGroup(renderGroup);
  // x, z and age of the spring-back at peak pressure, then its strength.
  // Keep the launch point in the same unshifted space as the history.
  private readonly peak = new Vector4(0, 0, 0, 0);
  private readonly release = new Vector4(0, 0, 0, 0);
  readonly ring = uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup);
  private last = -100;
  until = -1;
  crownUntil = -1;
  reset() {
    for (const s of this.history) s.set(0, 0, 0, 0);
    for (const edge of this.edges) edge.set(0, 0, 0, 0);
    this.last = -100;
    this.peak.set(0, 0, 0, 0);
    this.release.set(0, 0, 0, 0);
    this.ring.value.set(0, 0, 0, 0);
    this.until = this.crownUntil = -1;
  }
  step(air: Air, offset: Vector3, frame: number, speed = 0) {
    if (frame % 3 !== 0) return;
    const { centre, strength } = air.downwash;
    this.last = frame / 3;
    if (strength * air.wettest > 0.045) {
      this.until = frame / 120 + lifetime;
      if (strength > 0.60) this.crownUntil = frame / 120 + wallTime;
    }
    const force = strength * air.available;
    if (this.peak.w >= 0 && force > 0.31 && force > this.peak.w) {
      this.peak.set(centre.x - offset.x, centre.z - offset.z, frame / 120, force);
    } else if (this.peak.w > 0 && force < this.peak.w - 0.046) {
      this.release.copy(this.peak);
      this.release.z = frame / 120;
      // Re-arm after the pressure has fallen. A steady burn produces
      // waves in the moving wake but does not chatter at the release.
      this.peak.w = -1;
    }
    if (this.peak.w < 0 && force < 0.22) this.peak.w = 0;
    const e = air.tracks.value;
    this.edges[this.last % slots]!.set(e.x * strength, e.y * strength, strength, speed);
    this.history[this.last % slots]!.set(centre.x - offset.x, centre.y - offset.y, centre.z - offset.z, strength * air.available);
  }
  draw(offset: Vector3, time: number) {
    this.origin.value.copy(offset);
    const p = this.release;
    this.ring.value.set(p.x + offset.x, p.y + offset.z, time - p.z, p.w);
    this.phase.value = this.last < 0 ? slots : this.last % slots + slots + Math.max(-1, Math.min(1, time * 40 - this.last));
  }
  /** Residual slopes in the wet road. Estimate when the jet passed each
   * point from along-road speed, then read the actual pressure at launch.
   * The banks run apart and inwards, followed by dispersing ripples. */
  rings(d: Node<'vec2'>, speed: F, position: Node<'vec2'>) {
    return Fn(() => {
      const age = d.y.div(speed.max(2)).toVar(), x = d.x.abs().toVar();
      const shade = vec2(0).toVar();
      If(age.greaterThan(0.025).and(age.lessThan(1.50)).and(x.lessThan(2.65)), () => {
        const i = this.phase.sub(age.mul(40)).toVar(), f = i.floor();
        const a = this.samples.element(int(f.mod(slots))).w;
        const b = this.samples.element(int(f.add(1).mod(slots))).w;
        const weight = mix(a, b, i.fract()).toVar();
        const activity = smoothstep(0.10, 0.79, weight).mul(smoothstep(0.03, 0.13, age))
          .mul(smoothstep(0.12, 1.50, age).oneMinus().pow2()).mul(smoothstep(1.28, 2.57, x).oneMinus());
        const side = smoothstep(0.025, 0.19, age).mul(0.52).add(0.38).sub(smoothstep(0.15, 0.75, age).mul(0.85));
        const shear = sin(d.y.mul(6).add(d.x.mul(7))).toVar();
        const q = x.sub(side).add(shear.mul(0.042));
        const pulse = sin(q.mul(20).sub(age.mul(7))).mul(smoothstep(0, 0.61, q.abs()).oneMinus());
        const overtone = sin(x.mul(45).sub(age.mul(44)).add(sin(q.mul(18)).mul(1.21)));
        const outward = pulse.mul(0.114).add(overtone.mul(0.033)).mul(d.x.sign());
        // A transverse crest breaks where the two spreading banks
        // meet, then reforms on a slightly different heading. Keep
        // the short reflected window streaks between these packets.
        const packet = sin(d.x.mul(12.4).sub(d.y.mul(4.7)).add(shear.mul(1.41)));
        const phase = age.mul(111).add(shear.mul(1.98)).add(packet.mul(1.27)).add(q.mul(4.7));
        const cross = sin(phase).mul(packet.mul(0.009).add(0.018));
        shade.assign(vec2(outward, cross).mul(activity));
      });
      // A packet of curved waves outlives the banks. A point on the
      // water receives a broad swell, then several shorter capillaries.
      const ring = this.ring, t = ring.z, rel = position.sub(ring.xy);
      const r2 = dot(rel, rel);
      If(t.lessThan(1.52).and(ring.w.greaterThan(0)).and(r2.lessThan(5.76)), () => {
        const r = r2.max(0.0001).sqrt().toVar();
        const q = r.sub(t.mul(0.93)).sub(0.34).add(sin(rel.x.mul(6).add(rel.y.mul(9))).mul(0.021));
        const amp = smoothstep(0, 0.16, t).mul(smoothstep(0.28, 1.52, t).oneMinus())
          .mul(smoothstep(0.065, 0.59, q.abs()).oneMinus()).mul(smoothstep(0.09, 0.26, r)).mul(ring.w);
        const ripple = sin(q.mul(24)).mul(0.152).add(sin(q.mul(43).sub(t.mul(8))).mul(0.067));
        shade.addAssign(rel.mul(amp.mul(ripple).div(r)));
      });
      return shade;
    })();
  }
  at(age: F, dirX: F) {
    const u = this.phase.sub(age.mul(40)).toVar(), f = u.floor();
    const a = int(f.mod(slots)), b = int(f.add(1).mod(slots));
    // Birth is at least one sample old before a drop becomes visible.
    const source = mix(this.samples.element(a), this.samples.element(b), u.fract()).toVar();
    const water = mix(this.channels.element(a), this.channels.element(b), u.fract()).toVar();
    const birth = vec4(source.xyz.add(this.origin), source.w.add(extraWater(dirX, water.xy))).toVar();
    return { birth, pressure: water.z, speed: water.w };
  }
}
