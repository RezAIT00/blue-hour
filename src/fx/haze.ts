import { CustomBlending, Object3D, OneFactor, type Texture, Vector3, Vector4 } from 'three';
import { NodeMaterial, type Node } from 'three/webgpu';
import { cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, float, Fn, If, instanceIndex, normalize, positionView, renderGroup, screenSize, screenUV, select, sin, smoothstep, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { emission, type Pulse } from './pulse';
import { contact } from './clearance';
import { twin } from './twin';
import type { GameContext, LightKit } from '../contracts';

const vertical = new Vector3(0, 1, 0);

/** Two volumes displace the already finished street image in the late pass.
 * In the diagnostic render, return only signed offsets in screen heights.
 * The air cools after cutoff with the shaft, slower than the flame. */
export function createHaze(noise: Texture, layer: number, behind?: (uv: Node) => Node, kit?: LightKit & { depthLate?(uv: Node): Node }) {
  // A shower needs three extra small volumes, sharing the heat
  // shader. The dry machine draws only the first two instances.
  const pair = twin(12, kit ? 5 : 2);
  const puff = new Object3D(), axis = new Vector3();
  const material = new NodeMaterial();
  material.name = 'fx.schlieren';
  material.fog = false;
  if (!behind) {
    material.blending = CustomBlending;
    material.blendSrc = material.blendDst = OneFactor;
  }
  material.transparent = true;
  material.depthWrite = false;
  const rays = uniform(4).setGroup(renderGroup);
  const flow = uniform(new Vector4()).setGroup(renderGroup);
  const gas = uniform(new Vector4()).setGroup(renderGroup);
  const haze = pair.make(material, layer, 20);
  const vapour = varying(vec4(0), 'condensation');
  const position = material.positionNode as Node<'vec3'>;
  if (kit) material.positionNode = Fn(() => {
    const eye = normalize(cameraPosition.sub(position));
    const scatter = kit.scatter(position,eye) as Node<'vec3'>;
    const sky = kit.irradiance(position,vec3(0,1,0)) as Node<'vec3'>;
    const mist = scatter.mul(5.6).add(sky.mul(0.42)).max(vec3(0));
    const energy = dot(mist,vec3(0.213,0.715,0.072));
    vapour.assign(vec4(mist.div(energy.mul(79).add(1)),instanceIndex.toFloat()));
    return position;
  })();
  material.fragmentNode = Fn(() => {
    // Point of closest approach of this ray to the axis. Cap the walk when
    // looking straight up the nozzle to avoid inflating the distortion.
    const p = pair.local;
    const eye = pair.eye;
    const ray = normalize(p.sub(eye)).toVar();
    const travel = dot(p.xz, ray.xz).negate().div(dot(ray.xz, ray.xz).max(0.001)).clamp(0, 1.5);
    // Looking down a trail, the closest point on the axis may be
    // past its end. Keep vapour samples between the two caps.
    const cap = select(ray.y.greaterThan(0), p.y.oneMinus(), p.y).div(ray.y.abs().max(0.001));
    const depth = travel.min(cap.mul(0.64)).max(
      smoothstep(0.04,0.79,ray.y.abs()).mul(cap.min(1)).mul(0.47));
    const sample = p.add(ray.mul(depth)).toVar();
    const t = gas.x, along = sample.y;
    // The visible width of condensed water is perpendicular to the
    // viewing ray. A fixed diagonal projection stretches into spikes
    // when the lens comes around the side of the pilot.
    const tangent = vec2(eye.z,eye.x.negate()).div(eye.xz.length().max(0.05));
    const aft = pair.aft.div(pair.aft.length().max(0.1));
    const heated = sample.xz.add(aft.mul(flow.w.mul(along)));
    const heatShear = vec2(dot(tangent,heated).mul(0.64).add(pair.mouth.x.mul(1.91)), along.mul(1.42));
    const steamShear = vec2(dot(tangent,sample.xz).mul(0.73).add(vapour.w.mul(1.49)),along.mul(1.35));
    const shear = kit ? select(vapour.w.greaterThan(1.5),steamShear,heatShear) : heatShear;
    const coarse = texture(noise, shear.sub(vec2(0, t.mul(1.73)))).level(float(0)).rg.sub(0.5);
    const fine = texture(noise, shear.mul(2.16).sub(vec2(t.mul(-0.15), t.mul(4.35))).add(coarse.mul(0.36))).level(float(0)).ba.sub(0.5);
    const radial = heated.length().div(along.mul(0.52).add(0.38).max(0.12));
    const rim = smoothstep(0.33, 0.97, radial).oneMinus().mul(smoothstep(0.79,1,sample.xz.length()).oneMinus());
    const hot = smoothstep(0.045, 0.24, along).mul(smoothstep(0.6, 1, along).oneMinus());
    // Project the same lateral displacement in metres in either lens.
    // The vertical size of the view at depth z is 2z / projection[1][1].
    const z = positionView.z.negate().max(1.1);
    const scale = cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(0.025).div(z);
    const distance = contact(kit);
    const shift = coarse.add(fine.mul(0.28)).mul(gas.y).mul(hot.mul(rim)).mul(scale).mul(distance);
    if (!behind) return vec4(shift, 0, 0);
    const coverage = smoothstep(0, 0.21, hot.mul(rim)).mul(smoothstep(0.01, 0.19, gas.y));
    const aspect = vec2(screenSize.y.div(screenSize.x),1);
    if (!kit) return vec4(behind(screenUV.add(shift.mul(aspect)).clamp(0.001,0.999)) as Node<'vec3'>,coverage);
    const result = vec4(0).toVar();
    If(vapour.w.greaterThan(1.5), () => {
      // Each splash starts at the shoulder of a hot casting. The
      // narrow vapour filaments mix out quickly in the slipstream.
      const phase = vapour.w.mul(2.77);
      const beat = sin(t.mul(13.4).add(phase).sub(along.mul(3.5)));
      const boil = coarse.x.mul(0.93).add(fine.y.mul(0.68)).add(beat.mul(0.19));
      const drift = coarse.mul(along.mul(0.62).add(0.31)).add(fine.mul(0.13));
      const d = sample.xz.sub(drift).length();
      const width = along.mul(0.47).add(boil.mul(0.14)).add(0.39).max(0.04);
      const tint = smoothstep(0.05, width.max(0.06), d).oneMinus();
      const length = smoothstep(0,0.087,along).mul(smoothstep(0.21,0.98,along).oneMinus());
      const torn = smoothstep(-0.53,0.62,boil).mul(smoothstep(0.54,0.98,sample.xz.length()).oneMinus());
      const fade = smoothstep(0.53,1.77,cameraPosition.sub(pair.mouth).length()).mul(0.54).add(0.46);
      // Brief steam from the wet case. Where its projected edge
      // crosses the jacket, fade into the cloth instead of cutting
      // a bright crescent across the belt.
      const area = select(vapour.w.greaterThan(3.5),0.10,0.035);
      const alpha = tint.mul(torn).mul(length).mul(gas.z).mul(gas.y).mul(fade)
        .mul(distance.mul(0.83).add(0.17)).mul(area);
      result.assign(vec4(vapour.rgb.mul(fine.x.mul(0.36).add(1)),alpha));
    }).Else(() => {
      // Integrate a small fan of rays through the hot column. The
      // footprint shrinks with the shift, so cold air stays sharp.
      // Reject each ray that lands on the courier, even when the
      // original pixel is clear. Missing weight shows the unbent image.
      const axis = shift.toVar();
      const cross = vec2(axis.y.negate(),axis.x);
      const mouthZ = cameraViewMatrix.mul(vec4(pair.mouth,1)).z.negate();
      const guard = mouthZ.add(0.85).max(z.add(0.48)).toVar();
      const tap = (alongRay:number, acrossRay:number) => {
        const offset = axis.mul(alongRay).add(cross.mul(acrossRay)).mul(aspect);
        const uv = screenUV.add(offset).clamp(0.001,0.999).toVar();
        const depth = kit.depthLate?.(uv) as Node<'float'> | undefined;
        const weight = depth ? smoothstep(0,0.55,depth.sub(guard)) : float(1);
        return vec4(behind(uv) as Node<'vec3'>,1).mul(weight);
      };
      // Both pairs have the same centroid. A change of quality adjusts
      // the blur width without making the background jump.
      const light = tap(0.34,-0.1).add(tap(0.92,0.1)).toVar();
      If(rays.greaterThan(2), () => {
        light.addAssign(tap(0.06,0.04).add(tap(1.20,-0.04)));
      });
      // In the same ray as the refraction, cooled exhaust condenses
      // below the core. The stream entrains air and is swept aft.
      // A pocket of unlit exhaust separates from the lip on cutoff.
      const cut = flow.z;
      const free = smoothstep(0.53,0.86,along).mul(gas.w).oneMinus();
      const stream = smoothstep(0.19,0.62,along).mul(flow.x).mul(free);
      const slug = smoothstep(0.03,0.28,along.sub(cut.mul(0.52)).sub(0.15).abs()).oneMinus().mul(flow.y);
      const roll = coarse.x.mul(0.79).add(fine.y.mul(0.55)).add(coarse.y.mul(0.6));
      const trail = sample.xz.sub(aft.mul(flow.w.mul(along).mul(0.79))).add(coarse.mul(0.31)).add(fine.mul(0.14));
      const width = along.mul(0.43).add(roll.mul(0.26)).add(0.27);
      const veil = smoothstep(0.035,width.max(0.05),trail.length()).oneMinus()
        .mul(smoothstep(-0.27,0.42,roll)).mul(smoothstep(0.69,0.99,along).oneMinus())
        .mul(smoothstep(0.66,0.97,sample.xz.length()).oneMinus());
      const amount = veil.mul(stream.mul(0.108).add(slug.mul(0.36))).mul(distance.mul(0.65).add(0.35));
      const transmission = coverage.mul(amount.oneMinus()).div(rays);
      const alpha = light.w.mul(transmission).add(amount);
      const mist = vapour.rgb.mul(fine.x.mul(0.49).add(1));
      const colour = light.rgb.mul(transmission).add(mist.mul(amount));
      result.assign(vec4(colour.div(alpha.max(0.001)),alpha));
    });
    return result;
  })();
  const meshes = [haze];
  return {
    meshes,
    align(ctx: GameContext, time: number, sources: ReadonlyArray<{ mesh: Object3D }>, pulse?: Pulse) {
      const { thrust, spool } = ctx.courier;
      rays.value = ctx.quality === 'low' ? 2 : 4;
      const heat = ctx.forced.empty ? 0 : 0.46 * thrust + 0.54 * Math.max(0, (spool - 0.35) / 0.65);
      const wet = kit ? ctx.light.rain : 0;
      const power = emission(ctx.courier.burning,thrust);
      const pocket = pulse?.puff ?? 0;
      const aft = Math.min(1, ctx.courier.speed / 13);
      flow.value.set(power,pocket,pulse?.release ?? 1,aft * 0.51);
      const aloft = Math.max(0,Math.min(1,(ctx.courier.altitude - 0.6) / 2));
      gas.value.set(time, Math.max(heat,0.52 * power), wet, aloft);
      haze.geometry.instanceCount = wet > 0.027 ? 5 : 2;
      haze.position.set(0, 0, 0);
      haze.visible = !ctx.forced.empty && (heat > 0.035 || pocket > 0 || power > 0);
      if (!haze.visible) return;
      // Entrained spray breaks up the last part of a low column.
      const free = 0.51 + Math.max(thrust,0.64 * heat,0.63 * pocket) * (1.1 + 0.33 * aloft);
      for (let i = 0; i < sources.length; i++) {
        const nozzle = sources[i]!.mesh;
        // Stop the column above the spray. The gas turns outwards
        // here and the water sheet takes over the refraction.
        const gap = nozzle.position.y - (ctx.air?.downwash.centre.y ?? -Infinity);
        axis.copy(vertical).applyQuaternion(nozzle.quaternion);
        const run = Math.min(free, Math.max(0.2,(gap - 0.34) / Math.max(0.18,-axis.y)));
        const radius = Math.min(0.1 + 0.135 * Math.max(heat,power,pocket),0.05 + run * 0.103);
        pair.set(i, nozzle, radius, run, flow.value.w * radius);
      }
      if (wet <= 0.027) return;
      // The inner lips and the centre housing follow both gimbals.
      // A standing machine steams straight up. At speed the fine
      // condensate is drawn back in the direction of the street.
      const trail = aft;
      for (let i = 0; i < 3; i++) {
        const side = i === 2 ? 0 : i * 2 - 1;
        const boiler = i === 2;
        if (boiler) {
          puff.position.lerpVectors(sources[0]!.mesh.position, sources[1]!.mesh.position, 0.5);
          puff.position.y += 0.265;
          puff.position.z += 0.084;
        } else {
          const nozzle = sources[i]!.mesh;
          puff.position.set(0,-0.057,0).applyQuaternion(nozzle.quaternion).add(nozzle.position);
          puff.position.z += 0.028;
        }
        axis.set(side * 0.13, 0.58 - 0.4 * trail, 0.16 + trail).normalize();
        puff.quaternion.setFromUnitVectors(vertical,axis);
        pair.set(i+2,puff,boiler ? 0.111 : 0.068,(boiler ? 0.32 : 0.19) + trail * 0.14);
      }
    },
    dispose() {
      for (const m of meshes) m.removeFromParent();
      material.dispose();
      haze.geometry.dispose();
    },
  };
}
