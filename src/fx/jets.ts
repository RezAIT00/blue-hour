import { CustomBlending, OneFactor, Object3D, type Texture, Vector3, Vector4 } from 'three';
import { NodeMaterial, type Node } from 'three/webgpu';
import { dot, float, Fn, instanceIndex, max, min, normalize, positionView, renderGroup, screenUV, select, smoothstep, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { GameContext, LightKit, MovingLamp, Side } from '../contracts';
import { compression, emission, plumeLength, type Pulse } from './pulse';
import { twin } from './twin';
import { createHaze } from './haze';

const up = new Vector3(0, 1, 0);
// The nozzles share a 90 mm deep exit cone. Inside that cone keep
// the light inside the metal even at a glancing angle.
const inset = 0.06, spread = 2.55;
const bores = [0.035, 0.04, 0.029];

// The colour in the throat is the hot core and blue shell seen
// separately. The spill mixes both. The night camera boosts blue
// by 2.17 and attenuates red. Balance for the actual cloth in
// the Broome shot (art/fx/relight.mjs), preserving a cool glint.
const spill = [1, 0.744, 0.472] as const;
const blueHourExposure = 1.65;

/** Front faces only. Integrate light along the ray inside the exhaust,
 * including from underneath where a crossed pair of planes would disappear. */
function flame(noise: Texture, state: Node<'vec4'>, response: Node<'vec3'>, radius: Node<'float'>, pair: ReturnType<typeof twin>, kit?: LightKit & { depthLate?(uv: Node): Node }) {
  const material = new NodeMaterial();
  material.name = 'fx.exhaust';
  material.transparent = true;
  // Add radiance without writing coverage into the late-layer composite.
  material.blending = CustomBlending;
  material.blendSrc = material.blendDst = OneFactor;
  material.depthWrite = false;
  material.fog = false;
  const side = varying(instanceIndex.toFloat());
  material.fragmentNode = Fn(() => {
    // Solve the ray's chord of the finite gas column. The projected
    // emissivity below is a function of impact parameter, rather than
    // seven equally spaced samples which would miss the narrow shocks.
    const p = pair.local, ray = normalize(p.sub(pair.eye)).toVar();
    const b = dot(p.xz, ray.xz), a = max(0.000001, dot(ray.xz, ray.xz));
    const far = b.mul(b).add(a.mul(dot(p.xz, p.xz).oneMinus())).max(0).sqrt().sub(b).div(a);
    const cap = select(ray.y.greaterThan(0), p.y.oneMinus(), p.y).div(ray.y.abs().max(0.000001));
    const path = min(far, cap).max(0).toVar();
    const depth = b.negate().div(a).clamp(path.mul(0.22),path.mul(0.78));
    const point = p.add(ray.mul(depth)).toVar();
    const metres = point.y.mul(state.z.add(inset)).sub(inset);
    const axial = metres.div(state.z).saturate();
    const opening = smoothstep(-inset,0.022,metres).mul(0.45).add(0.55);
    const time = state.x, thrust = state.w;
    const slope = state.z.add(inset).div(radius);
    const chord = ray.mul(vec3(1, slope, 1)).length().mul(path);
    // A cylinder's front face can lie in front of the lip even
    // when the luminous point is still inside the steel.
    const solid = kit?.depthLate?.(screenUV) as Node<'float'> | undefined;
    const advance = ray.mul(vec3(radius,state.z.add(inset),radius)).length().mul(depth);
    const viewZ = positionView.z.mul(advance.div(positionView.length().max(0.001)).add(1));
    const clear = solid ? smoothstep(-0.017,0.018,solid.add(viewZ)) : float(1);
    const reach = chord.mul(1.4).min(1.46).mul(clear);
    // Hold the compression cells on the nozzle. Only the cooling shear
    // layer is convected. Its fine streaks run parallel to the flow.
    const across = point.x.mul(0.77).add(point.z.mul(0.49)).add(side.mul(1.791));
    const uv = vec2(across, metres.mul(0.84).sub(time.mul(2.08)));
    const eddy = texture(noise, uv).level(float(0)).sub(0.5).toVar();
    const fine = texture(noise, uv.mul(vec2(3.9,1.82)).add(eddy.rg.mul(0.37))).level(float(0)).sub(0.5).toVar();
    const skirt = axial.mul(axial).mul(0.62).add(axial.mul(0.52));
    const d = point.xz.mul(spread).add(eddy.rg.mul(skirt.mul(1.58))).add(fine.ba.mul(skirt.mul(0.44)));
    const r = d.length().div(opening).toVar();
    const along = axial.add(eddy.b.mul(skirt.mul(0.28))).add(fine.a.mul(skirt.mul(0.16))).toVar();
    const pitch = thrust.mul(0.127).add(0.154);
    const phase = metres.div(pitch).mul(axial.mul(0.117).add(1)).add(0.026);
    const cell = phase.fract().sub(0.5).toVar();
    const shock = response.x.mul(smoothstep(0.39,1.01,axial).oneMinus());
    const waist = smoothstep(0,0.46,cell.abs()).oneMinus().mul(shock);
    const stem = axial.mul(response.z).exp2();
    const end = smoothstep(0.43,1,along).oneMinus().mul(smoothstep(0.91,1,axial).oneMinus());
    const width = float(0.58).add(stem.mul(0.26)).sub(waist.mul(0.082)).sub(axial.mul(0.24))
      .add(eddy.g.mul(axial.mul(0.5).add(0.07))).max(0.1);
    const core = smoothstep(width.mul(0.15),width.add(0.15),r).oneMinus();
    // The collapsing stream grows brightest on axis. The returning
    // wave lights the thin shear layer some way outside the throat.
    const offset = cell.add(eddy.b.mul(0.067)).sub(r.mul(0.079)).toVar();
    const knot = offset.mul(offset).mul(-41).sub(r.mul(r).mul(4.95)).exp2().mul(shock);
    const bounce = offset.abs().mul(2.61).sub(r).abs();
    const reflection = smoothstep(0,0.38,bounce).oneMinus().mul(shock);
    const skin = float(0.84).add(along.mul(0.32)).sub(waist.mul(0.138)).add(eddy.a.mul(skirt.mul(0.59)));
    const edge = smoothstep(0.01,axial.mul(0.43).add(0.27),r.sub(skin).abs()).oneMinus();
    const outer = smoothstep(skin.mul(0.13),skin.mul(1.52),r).oneMinus();
    const mixing = smoothstep(0.22,1.02,along).oneMinus().mul(fine.g.mul(0.91).add(eddy.b).add(1.0).max(0));
    const glow = vec3(0.35,0.37,0.77).mul(outer.mul(0.103).add(edge.mul(0.009))).mul(mixing);
    const stream = vec3(0.44,0.67,0.98).mul(core.mul(0.46).add(outer.mul(reflection.mul(0.14))))
      .mul(smoothstep(0.12,1.02,along).oneMinus());
    const white = vec3(1.16,1,0.87).mul(core.mul(stem.mul(5.1).add(waist.mul(0.49))).add(knot.mul(1.97)));
    // Night white balance favours blue. Keep the mantle translucent
    // between compression cells while preserving their hot centres.
    const gas = glow.add(stream).mul(response.y).add(white).mul(end).mul(reach).mul(eddy.a.mul(0.57).add(fine.r.mul(0.26)).add(1));
    return vec4(gas.mul(state.y).mul(kit ? 0.00305 : 0.92),0);
  })();
  return material;
}

export function createJets(ctx: GameContext, noise: Texture, pulse: Pulse) {
  const state = uniform(new Vector4(0, 0, 1, 0)).setGroup(renderGroup);
  const response = uniform(new Vector3()).setGroup(renderGroup);
  const pair = twin(16);
  const radius = uniform(bores[0]! * spread).setGroup(renderGroup);
  const throat = new Object3D();
  const material = flame(noise, state, response, radius, pair, ctx.light.kit);
  const flames = pair.make(material, ctx.light.kit?.lateLayer ?? 0, 23);
  ctx.world.add(flames);
  const create = (side: Side) => {
    const mesh = new Object3D();
    mesh.name = 'fx.exhaust.' + side;
    const source = new Object3D();
    // The lamp sits in the bright part of the plume. A broad forward
    // lobe reaches the calves and lower jacket, shielded behind the lip.
    source.rotation.x = Math.PI / 2;
    source.position.y = 0.126;
    mesh.add(source);
    ctx.world.add(mesh);
    const lamp: MovingLamp | undefined = ctx.light.kit?.addLamp(source, { candela: 0, radius: 3.8, color: spill, cone: 1.9 });
    return { mesh, side, lamp, direction: new Vector3() };
  };
  const jets = [create('left'), create('right')];
  const kit = ctx.light.kit;
  const haze = kit?.behindLate ? createHaze(noise, kit.lateLayer, kit.behindLate, kit) : null;
  if (haze) ctx.world.add(...haze.meshes);

  return {
    render(time: number) {
      const c = ctx.courier, burn = ctx.forced.empty ? 0 : c.thrust;
      const flicker = 1 + 0.014 * Math.sin(89 * time) + 0.019 * Math.sin(123.7 * time);
      const power = emission(c.burning, burn);
      const run = plumeLength(burn) * (1 + (flicker - 1) * 0.45);
      // The grade moves continuously from blue hour (0) through
      // sodium light (1) to first light (2). Protect that middle
      // exposure without dulling the flame against the morning sky.
      const night = Math.max(0,1 - Math.abs(ctx.light.night - 1));
      const meter = blueHourExposure / Math.max(blueHourExposure,ctx.light.exposure);
      response.value.set(compression(burn),1 - 0.4 * night,-16 - 12 * night);
      const gain = 1 - night * (1 - meter * 0.84);
      state.value.set(time, power * flicker * gain * (1 + 0.35 * pulse.ignition), run, burn);
      // The lip keeps its original position relative to the exit,
      // independent of where the main burner lamp travels.
      const lampPower = 8 * burn * flicker * Math.min(1, blueHourExposure / ctx.light.exposure);
      radius.value = (bores[ctx.run?.turbine] ?? bores[0]!) * spread;
      flames.visible = power > 0;
      flames.position.set(0, 0, 0);
      for (let i = 0; i < jets.length; i++) {
        const jet = jets[i]!;
        const { mesh, direction, side, lamp } = jet;
        mesh.visible = power > 0;
        if (lamp) lamp.candela = mesh.visible ? lampPower : 0;
        if (!mesh.visible && !haze) continue;
        ctx.courierVisual.nozzle(side, mesh.position, direction);
        if (direction.lengthSq() < 0.001) direction.set(0, -1, 0);
        mesh.quaternion.setFromUnitVectors(up, direction.normalize());
        throat.position.copy(mesh.position).addScaledVector(direction, -inset);
        throat.quaternion.copy(mesh.quaternion);
        pair.set(i, throat, radius.value, run + inset);
      }
      haze?.align(ctx, time, jets, pulse);
    },
    dispose() {
      haze?.dispose();
      for (const jet of jets) { jet.lamp?.remove(); jet.mesh.removeFromParent(); }
      material.dispose();
      flames.removeFromParent();
      flames.geometry.dispose();
    },
  };
}
