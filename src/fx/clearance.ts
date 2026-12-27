import { Vector3 } from 'three';
import type { Node } from 'three/webgpu';
import { cameraPosition, dot, float, mix, normalize, positionView, renderGroup, screenUV, smoothstep, uniform, vec3 } from 'three/tsl';
import type { GameContext, LightKit } from '../contracts';

type V3 = Node<'vec3'>;
type F = Node<'float'>;

/** In the game camera the line to the courier can pass through several
 * metres of the wake. Keep a clear view even where scene depth alone
 * would say that the mist is well in front of her. Measure in metres
 * at the limb, so the same soft edge works in a long or a wide lens. */
export function legRoom(ctx: GameContext) {
  const joint = () => uniform(new Vector3()).setGroup(renderGroup);
  const pelvis = joint(), left = joint(), right = joint(), shoeL = joint(), shoeR = joint();
  return {
    pose() {
      const body = ctx.courierVisual;
      body.joint('pelvis', pelvis.value);
      body.joint('kneeLeft', left.value);
      body.joint('kneeRight', right.value);
      body.joint('footLeft', shoeL.value);
      body.joint('footRight', shoeR.value);
    },
    at(spot: V3) {
      const ray = normalize(spot.sub(cameraPosition)).toVar();
      function toRay(point: V3) {
        const delta = point.sub(cameraPosition);
        return delta.sub(ray.mul(dot(delta, ray))).toVar();
      }
      const hip = toRay(pelvis), l = toRay(left), r = toRay(right);
      function distance(a: V3, b: V3, radius: number) {
        const ab = b.sub(a).toVar();
        const t = dot(a, ab).negate().div(dot(ab, ab).max(0.000001)).saturate();
        return a.add(ab.mul(t)).length().sub(radius);
      }
      const thigh = distance(hip, l, 0.161).min(distance(hip, r, 0.161));
      const calf = distance(l, toRay(shoeL), 0.099).min(distance(r, toRay(shoeR), 0.099));
      return smoothstep(0, 0.135, thigh.min(calf)).toVar();
    },
  };
}

export type LegRoom = ReturnType<typeof legRoom>;

/** Positive view depth in the same lens as the late composite. */
export function contact(kit: (LightKit & { depthLate?(uv: Node): Node }) | undefined) {
  const depth = kit?.depthLate?.(screenUV) as F | undefined;
  return depth ? smoothstep(0.30, 0.80, depth.add(positionView.z)) : float(1);
}

/** A bead transmits a narrow cone from the window directly behind it.
 * Keep the colour of that source when the broad light probe averages
 * both shop and sky. Do not brighten the bead against a dark doorway. */
export function backlit(light: V3, behind: V3) {
  const source = behind.max(vec3(0)).toVar();
  const luma = dot(source, vec3(0.213, 0.715, 0.072)).toVar();
  const tint = source.div(luma.max(0.02)).clamp(0.31, 1.52);
  return light.mul(mix(vec3(1), tint, smoothstep(0.02, 0.23, luma).mul(0.83)));
}
