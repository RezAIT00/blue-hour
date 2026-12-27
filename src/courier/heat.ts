// The mouths of the nozzles: black with soot inside, dull red to orange after a long burn, dark again two to three seconds after it. O4.
import * as TSL from 'three/tsl';
import type { Vector3 } from 'three';
import type { NodeMaterial } from 'three/webgpu';
import type { GameContext } from '../contracts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;
/** Seconds in which the metal warms and cools by two thirds. The same numbers as in src/fx/pulse.ts, whose heat is read when it is there. */
const WARMS = 0.66, COOLS = 0.78;
/** Light of the hottest place at full heat, 1 = 10,000 nits. */
const BRIGHT = 0.032;

export class Heat {
  private own = 0;
  private readonly heat = TSL.uniform(0).setGroup(TSL.renderGroup) as N;

  /** All three machines have their mouths on the same two joints (`joint`: the right one in the pose they were built in), so one shader does for all of them. */
  constructor(metal: NodeMaterial, joint: Vector3) {
    const { abs, float, mix, smoothstep, vec2, vec3 } = TSL as N, m = metal as N;
    const p = TSL.positionGeometry as N, n = TSL.normalGeometry as N;
    // Per corner: how far below the joint, and whether the face looks at the axis of the nozzle.
    const q = vec2(abs(p.x).sub(joint.x), p.z.sub(joint.z)), r = q.length().max(1e-4), down = float(joint.y).sub(p.y);
    const here = smoothstep(0.046, 0.043, r).mul(smoothstep(0.022, 0.036, down));
    const inwards = q.x.mul(n.x).mul(p.x.sign()).add(q.y.mul(n.z)).div(r).negate();
    const inside = TSL.varying(smoothstep(0.1, 0.4, inwards).mul(here) as N) as N, depth = TSL.varying(down as N) as N, near = TSL.varying(here as N) as N;
    const lip = near.mul(float(1).sub(inside)).mul(smoothstep(0.085, 0.132, depth)).toVar();
    const deep = smoothstep(0.128, 0.05, depth);
    // Soot: a grey rim, black further in. Outside the last two fingers are burnt darker.
    m.colorNode = (m.colorNode as N).mul(mix(float(1), mix(0.2, 0.035, deep), inside)).mul(lip.mul(-0.45).add(1));
    m.metalnessNode = (m.metalnessNode as N).mul(inside.oneMinus());
    m.roughnessNode = mix(m.roughnessNode, 0.96, inside);
    // Iron glows from the inside out: what is hotter is brighter and more yellow. The rim is cooled by the air that goes by.
    const t = this.heat.mul(inside.mul(mix(0.72, 1, deep)).add(lip.mul(0.25))).clamp(0, 1).toVar();
    const glow = mix(vec3(1, 0.035, 0.004), vec3(1, 0.27, 0.035), smoothstep(0.35, 1, t)).mul(t.pow(1.7)).mul(BRIGHT);
    m.emissiveNode = m.emissiveNode ? m.emissiveNode.add(glow) : glow;
  }

  step(thrust: number, dt: number): void { this.own += (thrust - this.own) * (1 - Math.exp(-dt / (thrust > this.own ? WARMS : COOLS))); }
  reset(): void { this.own = 0; }
  show(ctx: GameContext): void { this.heat.value = (ctx.air as { nozzleHeat?: number } | undefined)?.nozzleHeat ?? this.own; }
}
