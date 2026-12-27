import { cameraPosition, dot, float, Fn, fract, fwidth, If, max, positionWorld, select, sin, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

type F = Node<'float'>;

/** Gradient of a cap of water in the surface's own coordinate system.
 * Return the perturbation to add to the normal. Work in metres and use the
 * projected pixel size so the smallest beads disappear before they alias.
 * No screen-space tracking, so a parked car keeps its own drops. */
export function runoff(position: Node, normal: Node, time: F, speed?: F) {
  const p = position as Node<'vec3'>, n = normal as Node<'vec3'>;
  return Fn(() => {
    const slope = vec3(0).toVar();
    const side = n.x.abs().greaterThan(n.z.abs());
    const across = select(side, p.z, p.x);
    // On the courier, positive local Z is aft. On top of the helmet
    // the slipstream takes the water back, on the sides it combines
    // with gravity. Only the running beads take this path. The small
    // stationary ones below remain pinned to the original surface.
    const crown = speed ? n.y.greaterThan(0.69) : null;
    const vertical = vec2(across, p.y.negate());
    const base = crown ? select(crown, p.xz, vertical) : vertical;
    const slopeZ = speed && crown ? select(side.and(crown.not()),
      smoothstep(0, 14, speed).mul(0.52), float(0)) : null;
    const pane = slopeZ ? vec2(base.x.sub(base.y.mul(slopeZ)), base.y).toVar() : base.toVar();
    const pixel = max(fwidth(pane).x, fwidth(pane).y).toVar();
    const eye = positionWorld.sub(cameraPosition);
    const exposed = speed ? smoothstep(-0.87, -0.31, n.y) : smoothstep(0.55, 0.91, n.y.abs()).oneMinus();
    const visibility = smoothstep(0.003, 0.011, pixel).oneMinus()
      .mul(exposed).mul(smoothstep(16, 64, dot(eye, eye)).oneMinus());
    If(visibility.greaterThan(0.001), () => {
      const width = max(0.0003, pixel).mul(0.68);
      // Drops pause at a defect, gather water and slip. Each lane has
      // its own rhythm. Wrap only in the empty space between two heads.
      const lane = pane.x.mul(11.3).floor();
      const bits = fract(sin(vec3(54.13, 9.31, 41.73).mul(lane.add(38.6))).mul(584.37)).toVar();
      const t = time.mul(bits.y.mul(0.27).add(0.14)).add(bits.x.mul(11)).toVar();
      const path = t.floor().add(smoothstep(0.24, 0.92, t.fract()));
      const y = pane.y.sub(path.add(bits.z).mul(0.39)).div(0.39).add(0.5).fract().sub(0.5).mul(0.39).toVar();
      const wiggle = sin(pane.y.mul(48).add(lane)).mul(0.0021).add(sin(pane.y.mul(157).add(bits.z.mul(41))).mul(0.00056));
      const x = pane.x.mul(11.3).fract().sub(bits.x.mul(0.62).add(0.19)).div(11.3).add(wiggle).toVar();
      const size = bits.z.mul(0.0021).add(0.00265);
      const head = vec2(x, y.mul(0.68)).toVar();
      const dome = smoothstep(size.sub(width), size.add(width), head.length()).oneMinus();
      const cap = head.div(size).mul(dome).mul(size.div(width).min(1));
      const track = smoothstep(-0.146, -0.015, y).mul(smoothstep(-0.006, 0, y).oneMinus());
      const thread = smoothstep(float(0.00135).sub(width), float(0.00135).add(width), x.abs()).oneMinus();
      const streak = x.mul(-180).mul(track).mul(thread).mul(float(0.00135).div(width).min(1));
      // The narrow tail clears the tiny motionless beads as it passes.
      const cell = base.div(vec2(0.021, 0.023));
      const scatter = fract(sin(vec3(91.17, 53.31, 2.79).mul(dot(cell.floor(), vec2(1, 23.37)))).mul(194.71));
      const delta = cell.fract().sub(scatter.xy.mul(0.67).add(0.165)).mul(vec2(0.021, 0.021));
      const r = scatter.z.pow2().mul(0.00123).add(0.00054);
      const speck = smoothstep(r.sub(width), r.add(width), delta.length()).oneMinus().mul(r.div(width).min(1).pow2());
      const clean = smoothstep(0.002, 0.009, x.abs()).oneMinus().mul(track);
      const still = delta.div(r).mul(speck).mul(clean.oneMinus()).mul(0.74);
      const moving = cap.mul(-1.19).add(vec2(streak, 0));
      const gradient = slopeZ ? vec2(moving.x, moving.y.sub(moving.x.mul(slopeZ))) : moving;
      const total = gradient.sub(still).mul(visibility);
      const upright = select(side, vec3(0, total.y.negate(), total.x), vec3(total.x, total.y.negate(), 0));
      slope.assign(crown ? select(crown, vec3(total.x, 0, total.y), upright) : upright);
    });
    return slope;
  })();
}
