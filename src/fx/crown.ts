import { Mesh, PlaneGeometry, type Texture } from 'three';
import { NodeMaterial, type Node } from 'three/webgpu';
import {
  cameraPosition, cos, cross, dFdx, dFdy, dot, float, Fn, hash, mix, normalize, positionGeometry, positionView, screenUV, sin, smoothstep, texture, varying, vec2, vec3, vec4,
} from 'three/tsl';
import type { GameContext } from '../contracts';
import { backlit, contact, type LegRoom } from './clearance';
import type { Air } from './air';
import { type Trail, wallTime } from './trail';

type V3 = Node<'vec3'>;

/** A strip around the upstream half of the hollow and down both banks.
 * Its far end lives on the patch of water she flew over 0.64 s ago.
 * Spatial breakup of the top is in the opacity, not in the triangle
 * winding. Even seen along a bank, the surface does not fold repeatedly.
 */
export function crown(ctx: GameContext, air: Air, trail: Trail, noise: Texture, legs: LegRoom) {
  const geo = new PlaneGeometry(2, 1, 192, 8).translate(0, 0.5, 0);
  const m = new NodeMaterial(), kit = ctx.light.kit;
  m.name = 'fx.crown';
  // Draw the inside of the lip. Outside, the thin spray at the foot
  // and the flying beads stay visible, without drawing the same shop
  // a second time through the inside of a second layer of spray.
  m.transparent = true;
  m.depthWrite = false;
  m.fog = false;
  const info = varying(vec4(0), 'bankState'), transmitted = varying(vec3(0), 'bankLight');
  const sky = varying(vec3(0), 'bankSky'), space = varying(vec3(0), 'bankSpace');
  const drift = varying(vec3(0), 'mistDrift');
  m.positionNode = Fn(() => {
    const u = positionGeometry.x, v = positionGeometry.y, s = u.abs();
    const a = u.mul(Math.PI / 0.68).clamp(-Math.PI / 2, Math.PI / 2);
    const dir = vec2(sin(a), cos(a).negate()).toVar();
    const tail = s.sub(0.34).max(0).div(0.66);
    const age = tail.mul(wallTime - 0.027).add(0.027);
    const { birth, pressure, speed } = trail.at(age, dir.x);
    const heat = smoothstep(0.54, 0.91, pressure);
    const force = heat.mul(smoothstep(0.10, 0.96, birth.w)).toVar();
    // The top of the sheet trails its foot. As it goes by, the side
    // banks run out to either kerb then run back into the hollow.
    const spread = smoothstep(0, 0.29, tail).mul(0.48).sub(smoothstep(0.18, 1, tail).mul(0.76));
    const fade = smoothstep(0.03, 1, tail).oneMinus();
    const bend = v.mul(0.45).add(v.pow2().mul(0.19));
    const width = float(0.38).add(spread).add(bend.mul(fade)).toVar();
    const away = dir.x.mul(0.16).add(1.11);
    const height = v.mul(1.19).mul(fade).mul(away);
    const forward = speed.mul(0.034).sub(v.mul(0.53).mul(fade)).mul(0.87);
    const spot = birth.xyz.add(vec3(dir.x.mul(width), height.add(0.003), dir.y.mul(width).sub(forward))).toVar();
    const eye = normalize(cameraPosition.sub(spot)).toVar();
    const shop = normalize(vec3(eye.x.negate(), 0.215, eye.z.negate().mul(0.68)));
    // The backlit rim is brightest when looking towards the far side
    // of the impact. Also ask the light field about real occluders.
    const forwardGlow = dot(normalize(eye.xz), dir).negate().mul(0.5).add(0.5);
    const light = kit ? (kit.radiance(spot, shop, float(0.34)) as V3).mul(0.69)
      .add((kit.scatter(spot, eye) as V3).mul(2.25)) : vec3(0.45);
    transmitted.assign(light.mul(forwardGlow.pow2().mul(1.08).add(0.34)));
    sky.assign(kit ? kit.sky(normalize(vec3(dir.x, 0.92, dir.y))) as V3 : vec3(0.41));
    // The attached lip responds immediately. Airborne water is mixed
    // by eddies from neighbouring parts of the wake, over about 1.7 m.
    // Widen only the source of the mist. The strands keep their time
    // of departure from the moving sheet.
    const lifted = (offset: number) => {
      const q = trail.at(age.add(offset).max(0.027), dir.x);
      return smoothstep(0.49, 0.94, q.pressure).mul(smoothstep(0.075, 0.91, q.birth.w));
    };
    const density = force.mul(0.28).add(lifted(-0.048).add(lifted(0.048)).mul(0.23))
      .add(lifted(-0.098).add(lifted(0.098)).mul(0.13));
    drift.assign(vec3(spot.z.sub(air.footprint.z), density, smoothstep(1.4, 5, speed)));
    info.assign(vec4(u, v, force, fade));
    space.assign(vec3(height, legs.at(spot), smoothstep(0.48, 0.92, eye.z)));
    return spot;
  })();
  m.fragmentNode = Fn(() => {
    const u = info.x, force = info.z, t = air.water.x;
    // The strip bounds a single surface, even as the pressure falls.
    // Cut away its height here to avoid folding triangles over the film.
    const v = info.y.div(force.pow(0.31).mul(info.w).max(0.04)).toVar();
    // For the bank the angular coordinate becomes travelled distance.
    // Flow in the middle is vertical. Farther back a crest stays on its
    // own stone as the camera passes.
    const along = u.mul(2.25).add(u.abs().sub(0.34).max(0).mul(u.sign()).mul(5.35));
    const sweep = along.sub(u.sign().mul(t).mul(0.42)).toVar();
    const rise = v.mul(0.57).sub(t.mul(1.68)).toVar();
    const bulk = texture(noise, vec2(along.mul(0.44).sub(t.mul(0.22)), rise.mul(0.42))).toVar();
    const finger = texture(noise, vec2(along.mul(1.66), rise.mul(0.78)).add(bulk.rg.mul(0.19))).toVar();
    const wrinkle = texture(noise, vec2(along.mul(4.1), rise.mul(2.32)).add(finger.bg.mul(0.14))).toVar();
    const spray = texture(noise, vec2(sweep.mul(6.3), rise.mul(6.7)).add(wrinkle.rg.mul(0.26))).toVar();
    // Only the bottom few centimetres hold together. Above that the
    // ribs neck down, snap and release irregular beads into the air.
    const root = texture(noise, vec2(along.mul(1.31), t.mul(0.49))).toVar();
    const body = root.r.mul(0.059).add(bulk.r.mul(0.054)).add(finger.g.mul(0.047)).sub(0.018);
    const above = v.sub(body).toVar();
    const group = smoothstep(0.36, 0.64, bulk.b.mul(0.56).add(root.g.mul(0.44)));
    const lean = v.mul(bulk.b.mul(8.4).add(3.7)).mul(smoothstep(-0.06, 0.06, u).mul(2).sub(1));
    const rows = along.mul(21.6).sub(lean).add(bulk.g.mul(2.53)).add(finger.r.mul(0.79)).add(wrinkle.r.mul(0.17)).add(spray.b.mul(0.32)).toVar();
    const id = rows.floor().add(8192).toUint();
    const rib = rows.fract().sub(0.5).add(hash(id).sub(0.5).mul(0.68)).toVar();
    const extent = hash(id.add(921)).pow2().mul(0.45).add(0.08).mul(group.mul(0.96).add(0.27));
    const lift = t.mul(3.15).add(hash(id.add(1998))).fract();
    const span = above.div(extent).saturate();
    const width = span.oneMinus().pow2().mul(0.093).add(0.046);
    const neck = smoothstep(0.02, 0.34, above).mul(lift);
    const pinch = sin(v.mul(68).sub(t.mul(79)).add(hash(id).mul(24))).mul(0.057);
    const side = width.add(pinch).sub(rib.abs()).sub(neck.mul(0.075));
    const strand = smoothstep(-0.065, 0.085, side)
      .mul(smoothstep(extent.mul(0.7), extent, above).oneMinus());
    const cap = vec2(rib.mul(0.04), above.sub(extent.mul(lift.add(0.69))));
    const head = smoothstep(0.002, 0.0084, cap.length()).oneMinus().mul(smoothstep(0.68, 1, lift).oneMinus());
    const opacity = smoothstep(-0.026, 0.008, above).oneMinus();
    const rim = smoothstep(0.002, 0.011, above.abs()).oneMinus();
    const tear = smoothstep(0.47, 0.67, finger.b.mul(0.33).add(wrinkle.b.mul(0.36)).add(spray.g.mul(0.31)));
    const envelope = smoothstep(0.79, 1, v).oneMinus().mul(info.w)
      .mul(smoothstep(0.02, 0.21, force)).mul(smoothstep(0, 0.035, v)).toVar();
    const emission = smoothstep(0.19, 0.63, hash(id.add(177)).add(group.mul(0.27)));
    // The short exposure resolves the tops of the threads as
    // separate drops. Keep their roots and the occasional detached
    // head, without a white line through the whole plume.
    const snap = smoothstep(0.006, 0.102, above.add(spray.g.sub(0.5).mul(0.112)));
    const neckLight = snap.mul(-0.763).add(0.775);
    const thread = strand.mul(neckLight).mul(tear.mul(0.78).add(0.22)).mul(smoothstep(-0.047, 0.005, above))
      .add(head.mul(0.41)).mul(emission).mul(group.mul(0.91).add(0.24)).saturate();
    // The lip and the low threads stay attached to the stone. Mist
    // higher up must clear the legs even when the camera looks along
    // the whole wake. Fade on the way down to other solid surfaces.
    const free = space.y.mul(contact(kit)).mul(smoothstep(0.37, 0.87, space.x).oneMinus()).toVar();
    const room = mix(float(1), free, smoothstep(0.095, 0.205, space.x)).toVar();
    const coverage = opacity.mul(0.62).max(thread.mul(0.71)).mul(envelope).mul(room);
    // Sparse jittered cells make fine warm glints above and downwind
    // of the ribs. The dots have a long axis along their path and a
    // continuous falloff in radius. No additional layer of billboards.
    // Use physical height for free spray. Dividing it by the height
    // of the lip packs more and more dots into the last few centimetres
    // of the jet, making a hard wall just where they should thin out.
    const airUV = vec2(along, space.x.mul(1.27)).sub(vec2(t.mul(0.64), t.mul(1.71)));
    const eddy = texture(noise, airUV.mul(vec2(0.22, 0.31))).toVar();
    const gust = texture(noise, airUV.mul(vec2(0.94, 1.38)).add(eddy.rb.mul(0.28))).toVar();
    const cells = vec2(along.mul(91).sub(info.y.mul(17.3)), info.y.mul(47).sub(t.mul(76)))
      .add(eddy.rg.mul(5.1)).add(gust.rg.mul(1.13)).toVar();
    const lanes = cells.x.floor().add(8192).toUint();
    cells.y.addAssign(hash(lanes).mul(33));
    const ix = cells.x.floor().add(4096).add(cells.y.floor().mul(1291)).toInt().toUint();
    const fine = hash(ix);
    const p = cells.fract().sub(0.5).add(vec2(hash(ix.add(13)), hash(ix.add(99))).sub(0.5).mul(0.74));
    const dotSize = fine.pow(6).mul(0.116).add(0.047).mul(space.y.mul(0.65).add(0.35));
    const pearl = smoothstep(dotSize.mul(0.25), dotSize.add(0.135), p.mul(vec2(1.19, 0.74)).length()).oneMinus();
    // Pressure raises one broad plume immediately behind the soles.
    // The banks feed it in patches. Keep the low-frequency envelope
    // independent of the ribs or each thread draws a shaft of light.
    const liftOff = u.sub(0.113).add(eddy.g.sub(0.5).mul(0.19)).sub(info.y.mul(0.082));
    const core = liftOff.pow2().mul(-13.2).exp2();
    const torn = eddy.b.sub(0.5).mul(1.31).add(gust.b.sub(0.5).mul(0.67)).toVar();
    const n = normalize(cross(dFdx(positionView), dFdy(positionView))).toVar();
    const angle = dot(n, normalize(positionView)).abs().saturate().toVar();
    // At grazing incidence the front of the arc rolls out of sight.
    // The change of density spans 93 cm along the run and extends
    // another half metre around the bend in the leading arc.
    const nose = smoothstep(-0.54, 0.39, drift.x.add(angle.mul(0.56)).add(torn.mul(0.39)).sub(space.x.mul(0.12)));
    const arc = smoothstep(0.16, 0.79, angle.add(torn.mul(0.19)));
    const feather = mix(arc, float(1), smoothstep(-0.34, 0.05, drift.x));
    const bank = mix(float(1), nose.mul(feather), drift.z).mul(drift.y).mul(info.w).toVar();
    const density = bank.mul(torn.mul(1.54).add(1).max(0)).toVar();
    const top = bank.sqrt().mul(0.58).add(0.18).add(torn.mul(0.38));
    const plume = smoothstep(top.sub(0.36), top.add(0.09), space.x).oneMinus();
    const veil = density.mul(core.mul(0.079).add(0.018)).mul(plume);
    // Lose whole flecks, not a row of equally faint specks. A handful
    // escape the broader roll and are still bright in the shop light.
    const outlier = hash(ix.add(7919)).pow(25);
    const chance = density.pow(0.75).mul(plume.mul(0.94).add(outlier.mul(1.9))).min(1);
    const take = smoothstep(-0.074, 0.074, chance.sub(hash(ix.add(415)))).mul(smoothstep(0, 0.096, chance));
    const sparks = pearl.mul(fine.mul(0.49).add(0.10)).mul(core.mul(0.58).add(0.82)).mul(take);
    const aerosol = sparks.mul(0.46).add(veil.mul(2.76)).mul(smoothstep(0.78, 1, info.y).oneMinus()).mul(info.w)
      .mul(smoothstep(0.018, 0.135, space.x));

    const sprayAlpha = aerosol.min(mix(float(0.39), float(0.14), space.z)).mul(free);
    // A thin sheet has two almost parallel surfaces. The ray leaving
    // it is displaced only slightly. Limit the displacement to 2.4%
    // of image height even at the strongest fold of the rim.
    const folds = finger.rg.add(bulk.gb).add(wrinkle.ba).sub(1.5).mul(0.73);
    const bend = folds.add(n.xy.mul(0.41)).toVar();
    const shift = bend.div(bend.length().max(1)).mul(vec2(0.0135, 0.024));
    const pane = kit?.behindLate ? kit.behindLate(screenUV.add(shift).clamp(0.001, 0.999)) as V3 : transmitted;
    const fresnel = angle.oneMinus().pow(5).mul(0.64).add(0.02);
    const clear = mix(pane, sky.mul(0.61), fresnel);
    const caustic = smoothstep(0.002, 0.035, wrinkle.b.sub(finger.a).abs()).oneMinus().mul(spray.g);
    const glints = caustic.mul(1.67).add(rim.mul(0.67)).add(thread.mul(1.2)).add(tear.mul(0.26));
    const water = clear.add(transmitted.mul(glints));
    const alpha = coverage.add(sprayAlpha).saturate();
    const soften = smoothstep(0.009, 0.32, angle);
    const droplets = backlit(transmitted, pane).mul(0.61);
    return vec4(mix(water, droplets, sprayAlpha.div(alpha.max(0.001))), alpha.mul(soften));
  })();
  const mesh = new Mesh(geo, m);
  mesh.name = m.name;
  mesh.renderOrder = 27;
  mesh.frustumCulled = false;
  if (kit) mesh.layers.set(kit.lateLayer);
  ctx.world.add(mesh);
  return mesh;
}
