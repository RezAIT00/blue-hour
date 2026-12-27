import {
  BufferAttribute, DoubleSide, InstancedBufferGeometry, Mesh, RingGeometry, type Texture, Vector3, Vector4,
} from 'three';
import { NodeMaterial, type Node } from 'three/webgpu';
import {
  atan, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, cos, dot, float, Fn, hash, If, instanceIndex, max,
  mix, normalize, positionGeometry, renderGroup, screenSize, screenUV, select, sin, smoothstep, texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import type { GameContext, Quality } from '../contracts';
import { extraWater, lifetime, type Trail } from './trail';
import { crown } from './crown';
import { backlit, contact, legRoom, type LegRoom } from './clearance';
import { falling, lampRain } from './rain';
import type { Air } from './air';

type V3 = Node<'vec3'>;
type F = Node<'float'>;
const tau = Math.PI * 2;
const count = { low: 620, medium: 1280, high: 2190, ultra: 3400 };
const rates = {
  low:    { lens: 11, rain: 1190, columns: 20, rows: 24 },
  medium: { lens: 18, rain: 2860, columns: 28, rows: 40 },
  high:   { lens: 29, rain: 5800, columns: 38, rows: 52 },
  ultra:  { lens: 42, rain: 7900, columns: 38, rows: 68 },
};

function mist(ctx: GameContext, spot: V3, side: F) {
  const kit = ctx.light.kit;
  if (!kit) return mix(vec3(0.51, 0.69, 1.0), vec3(1, 0.65, 0.28), side);
  const scattered = kit.scatter(spot, normalize(cameraPosition.sub(spot))) as V3;
  const reflected = kit.radiance(spot, normalize(vec3(side.mul(2).sub(1), side.oneMinus().mul(0.97).add(0.18), 0.23)), float(0.28)) as V3;
  return scattered.mul(1.62).add(reflected.mul(0.54));
}

function sprayMesh(ctx: GameContext, geometry: RingGeometry | InstancedBufferGeometry, material: NodeMaterial, name: string) {
  material.name = 'fx.' + name;
  material.transparent = true;
  material.fog = false;
  material.depthWrite = false;
  const mesh = new Mesh(geometry, material);
  mesh.name = material.name;
  mesh.renderOrder = name === 'sheet' ? 26 : 27;
  mesh.frustumCulled = false;
  if (ctx.light.kit) mesh.layers.set(ctx.light.kit.lateLayer);
  ctx.world.add(mesh);
  return mesh;
}

/** An extremely thin annular sheet. Instead of many soft sprites, one
 * surface represents the unresolved droplets between the larger beads.
 * Surface coordinates follow the radial flow, stretching into the wake. */
function sheet(ctx: GameContext, air: Air, noise: Texture) {
  const geometry = new RingGeometry(0.001, 1, 128, 12).rotateX(-Math.PI / 2);
  const material = new NodeMaterial();
  material.side = DoubleSide;
  material.forceSinglePass = true;
  const light = varying(vec3(0), 'sheetLight'), uv = varying(vec3(0), 'sheetCoords');
  const normal = uniform(air.ground.normal).setGroup(renderGroup);
  const water = air.water, centre = air.footprint;
  material.positionNode = Fn(() => {
    const d = positionGeometry.xz, u = d.length().toVar(), dir = d.div(u).toVar();
    const power = smoothstep(0.045, 0.71, water.y).toVar();
    const reach = centre.w.mul(0.45).add(0.79).mul(power.mul(0.76).add(0.7));
    const r = centre.w.mul(0.49).add(reach.mul(u));
    const wind = u.mul(water.w.min(12)).mul(0.023);
    const place = dir.mul(r).add(vec2(0, wind)).toVar();
    const slope = dot(place, normal.xz).negate().div(max(0.25, normal.y));
    // Unresolved mist is attached to the ground, unlike the ballistic drops.
    // Keep it shallow and smooth so it cannot fold at grazing view angles.
    // Water piles up where the wall jet slows. The thicker lip tears
    // into separate fingers before becoming ballistic drops.
    const lift = water.z.mul(0.046).add(0.032);
    const height = u.mul(power).mul(lift).add(0.005).add(slope);
    const spot = centre.xyz.add(vec3(place.x, height, place.y)).toVar();
    light.assign(mist(ctx, spot, dir.x.mul(0.5).add(0.5)));
    uv.assign(vec3(dir, u));
    return spot;
  })();
  material.fragmentNode = Fn(() => {
    const dir = uv.xy, u = uv.z, t = water.x;
    const grazing = dot(normalize(cameraPosition.sub(centre.xyz)), normal).abs();
    const fold = texture(noise, dir.mul(0.63).add(vec2(t.mul(0.24), u.mul(0.36)))).toVar();
    // Advect in polar coordinates. A quadratic time of flight slows the
    // sheet away from the strike. Integer windings close the texture seam.
    const a = atan(dir.y, dir.x).div(tau).toVar();
    const travel = u.mul(u.mul(1.7).add(2.6)).sub(t.mul(8.6)).toVar();
    const fingers = texture(noise, vec2(a.mul(9), travel.mul(0.13).add(dir.x.mul(0.15)))).toVar();
    const flecks = texture(noise, vec2(a.mul(31), travel.mul(0.69).add(dir.y.mul(0.4)))).toVar();
    const grain = texture(noise, vec2(a.mul(24), travel.add(fold.r.mul(0.15)))).toVar();
    const ray = fingers.r.mul(0.28).add(fold.g.mul(0.34)).add(grain.g.mul(0.38)).add(flecks.b.sub(0.5).mul(0.24));
    const crown = u.sub(fold.r.mul(0.31)).add(fingers.g.mul(0.096)).toVar();
    const gap = smoothstep(-0.022, 0.10, crown).mul(smoothstep(0.43, 0.85, crown).oneMinus());
    const ragged = smoothstep(0.26, 0.73, ray.sub(u.mul(0.21)));
    const thick = smoothstep(0, 0.13, crown.sub(0.093).abs()).oneMinus().mul(fingers.r);
    const torn = smoothstep(0.34, 0.72, grain.r.mul(0.71).add(flecks.g.mul(0.29)).add(grain.a.sub(0.5).mul(0.71)));
    // A low crest sheds more fine mist into the slipstream than upwind.
    const mist = smoothstep(0.08, 0.43, crown).mul(smoothstep(0.31, 0.78, fold.b))
      .mul(dir.y.mul(0.12).add(0.19)).mul(flecks.g.mul(0.78).add(0.61));
    const threads = smoothstep(0.49, 0.73, grain.g.mul(0.73).add(flecks.r.mul(0.27)));
    const mass = ragged.mul(torn.mul(0.66).add(0.34)).add(thick.mul(torn).mul(0.8)).add(mist)
      .add(threads.mul(ragged).mul(fold.b).mul(1.4));
    // Lamellae tear together. Keep some broad gaps where the road
    // shows through between the fingers of the illuminated sheet.
    const gaps = smoothstep(0.24,0.76,fold.a.mul(0.76).add(fingers.b.mul(0.24)));
    const alpha = mass.mul(gaps.mul(0.63).add(0.42)).mul(gap).mul(smoothstep(0, 0.08, u)).mul(smoothstep(0.81, 1, u).oneMinus())
      .mul(water.z.add(extraWater(dir.x, air.tracks))).mul(smoothstep(0.045, 0.82, water.y).sqrt()).mul(smoothstep(0.008, 0.13, grazing).sqrt()).saturate();
    // See the broken mirror through the unbroken parts of the sheet.
    // The late image is already resident for the exhaust. No scene copy.
    // The tightly packed drops shadow each other at the crest.
    // Retain isolated glints while the direct burner light is strong.
    const lit = light.mul(grain.a.add(1.13)).mul(threads.mul(1.38).add(0.82));
    const sheen = ctx.light.kit ? lit.div(dot(lit, vec3(0.213,0.715,0.072)).mul(135).add(1)) : lit;
    const behind = ctx.light.kit?.behindLate;
    if (!behind) return vec4(sheen, alpha);
    const warp = grain.rg.add(flecks.ba.mul(0.7)).sub(0.85).mul(vec2(0.016, 0.055));
    const street = behind(screenUV.add(warp).clamp(0.001, 0.999)) as V3;
    const film = thick.mul(0.47).add(ragged.mul(0.34));
    return vec4(sheen.add(street.mul(film).mul(1.4)), alpha);
  })();
  return sprayMesh(ctx, geometry, material, 'sheet');
}

/** Let a single instance fly and then become its own expanding ring.
 * Position is ballistic in height. Along the surface the gas entrains
 * the water, which promptly loses momentum to drag. */
function droplets(ctx: GameContext, air: Air, trail: Trail, motion: V3, legs: LegRoom) {
  const geometry = new InstancedBufferGeometry();
  // Circumscribe the in-focus disk instead of rasterising the empty
  // corners of a stretched quad. Use the same octagon for its ring.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([
    -1,-0.32,0, -0.32,-1,0, 0.32,-1,0, 1,-0.32,0,
    1,0.32,0, 0.32,1,0, -0.32,1,0, -1,0.32,0,
  ]), 3));
  geometry.setIndex([0,1,7, 7,1,6, 1,2,6, 6,2,5, 5,2,4, 4,2,3]);
  let quality = ctx.quality;
  // x is the first rain index, y the number of wet spots on the lens.
  // Exclude them altogether while dry, keeping the same pipeline.
  const weather = uniform(new Vector4(count[quality], 0, 0, 0)).setGroup(renderGroup);
  const lamps = lampRain(ctx);
  geometry.instanceCount = count[quality];
  const material = new NodeMaterial(), kit = ctx.light.kit;
  const glint = varying(vec4(0), 'sprayGlint'), uv = varying(vec2(0), 'sprayUV');
  const image = varying(vec4(0), 'sprayImage'), lofted = varying(float(0), 'lofted');
  material.positionNode = Fn(() => {
    // All varying writes must dominate the branch in TSL. A varying
    // first assigned inside If is initialized again after the join.
    const point = vec3(0).toVar(), lightOut = vec4(0).toVar(), imageOut = vec4(0).toVar();
    uv.assign(positionGeometry.xy);
    const altitude = float(0).toVar();
    If(instanceIndex.toFloat().greaterThanEqual(weather.x), () => {
      const rain = falling(ctx, air, motion, weather, lamps);
      point.assign(rain.point);
      lightOut.assign(rain.glint);
      imageOut.assign(rain.image);
      altitude.assign(rain.halo);
    }).Else(() => {
      // The fine population is turned over at a higher rate. A few dense
      // drops get enough time to reach a high apex and come back to rest.
      const light = hash(instanceIndex.add(2887)).greaterThan(0.275);
      const high = light.or(hash(instanceIndex.add(264288)).greaterThan(0.31));
      const life = select(high, float(lifetime), float(0.48));
      const cycle = air.water.x.div(life).add(hash(instanceIndex)).toVar();
      const age = cycle.fract().mul(life).toVar();
      const seed = instanceIndex.add(cycle.floor().toUint().mul(4096)).toVar();
      const bearing = hash(seed.add(98179)).mul(tau);
      const angle = select(light, bearing.add(sin(bearing.add(Math.PI / 2)).mul(-0.51)), bearing);
      const dir = vec2(cos(angle), sin(angle)).toVar();
      const { birth, pressure, speed } = trail.at(age, dir.x);
      const fine = hash(seed.add(34871)), mass = hash(seed.add(17831));
      const hot = smoothstep(0.46, 0.87, pressure).mul(smoothstep(0.11, 0.70, birth.w)).sqrt().toVar();
      const power = birth.w.max(0).sqrt();
      const flier = smoothstep(0.936, 1, mass);
      const loft = select(high,
        hash(seed.add(72547)).mul(2.21).add(2.67).mul(hot),
        hash(seed.add(31987)).mul(1.27).add(0.42).mul(power)).toVar();
      const flight = loft.mul(2 / 9.81).toVar();
      const hit = age.greaterThan(flight);
      const t = age.min(flight), y = loft.sub(t.mul(4.905)).mul(t).max(0);
      const drag = select(high, fine.mul(3.5).add(4.8), fine.mul(7.2).add(7.5)).toVar();
      const end = drag.mul(t).negate().exp().toVar();
      const dt = end.oneMinus().div(drag);
      const radial = select(high, mass.mul(4.9).add(5.1).add(flier.mul(12)), mass.mul(10).add(8)).mul(power);
      const push = dir.mul(radial.mul(select(light, float(0.82), float(1))))
        .sub(vec2(0, speed.mul(select(light, float(0.73), float(0.47))))).toVar();
      const xz = dir.mul(hash(seed.add(15257)).mul(0.19).add(0.32)).add(push.mul(dt));
      const born = birth.xyz.add(vec3(xz.x, 0, xz.y));
      const spot = born.add(vec3(0, y.add(0.005), 0)).toVar();
      const v = vec3(push.x.mul(end), loft.sub(t.mul(9.81)), push.y.mul(end)).sub(motion);
      const eye = cameraViewMatrix.mul(vec4(spot, 1)).xyz.toVar();
      const velocity = cameraViewMatrix.mul(vec4(v, 0)).xyz;
      const depth = eye.z.negate().max(0.01).toVar();
      const slide = velocity.xy.add(eye.xy.mul(velocity.z.div(depth))).toVar();
      const run = slide.length().max(0.00001);
      const axis = slide.div(run), across = vec2(axis.y.negate(), axis.x);
      const pixel = depth.mul(2).div(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y.mul(screenSize.y)).toVar();
      const heavy = mass.pow2().mul(0.0015).add(0.00082).add(select(high,
        flier.mul(0.0051).add(fine.pow2().mul(0.0039)).add(0.0024), float(0)));
      const size = select(light, mass.pow2().mul(0.0019).add(0.00088), heavy);
      altitude.assign(smoothstep(0.09, 0.20, y));
      const room = mix(float(1), legs.at(spot), smoothstep(0.055, 0.145, y)).toVar();
      const area = size.div(pixel).toVar();
      const defocus = smoothstep(1.15, 3.8, depth).oneMinus().mul(0.0043).div(pixel).add(0.87).min(select(light, float(1.2), float(7)));
      const half = area.pow2().add(defocus.pow2()).sqrt().max(0.5).min(select(light, float(1.07), float(6.95))).toVar();
      // Resolve the airborne drops over 3.6 ms, even at night. The
      // trajectory and the tick where the ring starts stay the same.
      const shutter = run.mul(0.0036).div(pixel).min(select(light, float(1.944), float(5.04))).toVar();
      const length = shutter.add(half);
      const start = smoothstep(0.025, 0.048, age).mul(smoothstep(0.045, 0.42, birth.w))
        .mul(smoothstep(0.31, 0.94, depth)).mul(smoothstep(8, 15, depth).oneMinus())
        .mul(select(high, hot, float(1))).mul(room.mul(0.95).add(0.05)).toVar();
      const footprint = area.div(half).min(1).mul(area.div(shutter.mul(0.43).add(area)).sqrt()).mul(start);
      const after = age.sub(flight).max(0).toVar();
      const decay = smoothstep(0.015, select(high, float(0.226), float(0.116)), after).oneMinus();
      const ring = after.mul(0.13).add(0.005);
      const show = select(hit, start.mul(decay).mul(smoothstep(0.0028, 0.004, size)), footprint);
      const view = normalize(cameraPosition.sub(spot)).toVar();
      const back = normalize(vec3(view.x.negate(), 0.18, view.z.negate().mul(0.65)));
      const reflected = kit ? kit.radiance(spot, back, float(0.22)) as V3 : vec3(0.8);
      const cloud = kit ? kit.scatter(spot, view) as V3 : vec3(0.1);
      const tint = reflected.mul(0.91).add(cloud.mul(2.35));
      lightOut.assign(vec4(tint.mul(select(hit, float(1), float(0.49))), show));
      imageOut.assign(vec4(axis, select(hit, float(-1), defocus.div(half)), select(hit, after, shutter.div(length))));
      const offset = axis.mul(positionGeometry.x.mul(length)).add(across.mul(positionGeometry.y.mul(half)));
      const streak = cameraWorldMatrix.mul(vec4(offset.mul(pixel).mul(room.mul(0.81).add(0.19)), 0, 0)).xyz;
      const ripple = vec3(positionGeometry.x, 0, positionGeometry.y).mul(ring);
      point.assign(spot.add(select(hit, ripple, streak).mul(smoothstep(0.0, 0.085, show))));
    });
    lofted.assign(altitude);
    glint.assign(lightOut);
    image.assign(imageOut);
    return point;
  })();
  material.fragmentNode = Fn(() => {
    const ring = image.z.lessThan(0), q = dot(uv, uv);
    // A tight footprint can be narrower than the circle of confusion.
    // Keep the blend convex even for a subpixel drop over a hot window.
    const soft = image.z.saturate();
    // Refract what is immediately behind the drop. The rim gets the
    // shop light from the probe in the direction of the camera ray.
    const bent = image.xy.mul(uv.x).add(vec2(image.y.negate(), image.x).mul(uv.y));
    const refraction = select(image.z.lessThan(-2.5), vec2(0.0016, 0.0029), vec2(0.0135, 0.024));
    const where = screenUV.sub(vec2(bent.x, bent.y.negate()).mul(refraction));
    const pane = kit?.behindLate ? kit.behindLate(where.clamp(0.001, 0.999)) as V3 : glint.rgb;
    const clear = smoothstep(0.12, 0.50, q).oneMinus();
    const bright = smoothstep(0.03, 0.185, bent.sub(vec2(-0.04, 0.33)).length()).oneMinus();
    const sharp = glint.rgb.mul(clear.mul(1.78).add(0.17).add(bright.mul(4.6))).add(pane.mul(0.79));
    const near = mix(sharp, glint.rgb.mul(0.78), soft);
    const shade = smoothstep(0.0, 1, q).oneMinus();
    const inFocus = smoothstep(0.38, 1, q).oneMinus();
    // A glint crosses the lens in a small part of the exposure.
    const centre = smoothstep(0.0, 0.29, uv.x.abs()).oneMinus();
    const exposure = mix(float(1), centre.mul(1.84).add(0.32), image.w);
    const opacity = mix(inFocus, shade, soft).mul(glint.w).mul(exposure).saturate();
    const circle = q.sqrt().sub(0.75).toVar();
    const crest = smoothstep(0.004, 0.115, circle.abs()).oneMinus();
    const trough = smoothstep(0, 0.16, circle.add(0.096).abs()).oneMinus();
    const returnLight = pane.mul(0.61).add(glint.rgb.mul(crest.mul(1.16).add(0.08)));
    const film = vec4(returnLight, crest.add(trough).mul(glint.w).mul(0.42));
    const bead = vec4(mix(near, backlit(near, pane), lofted), opacity.mul(mix(float(1), contact(kit), lofted)));
    // A convex lens bead compresses the shop across its body. Only
    // the outer rim and one curved glint catch light directly.
    const lower = smoothstep(-0.16, 0.7, uv.x.mul(0.39).sub(uv.y));
    const rim = smoothstep(0.06, 0.31, circle.abs()).oneMinus().mul(lower.pow2());
    const glass = vec4(pane.mul(0.88).add(glint.rgb.mul(rim.mul(0.14).add(bright.mul(0.63)))),
      shade.sqrt().mul(glint.w).mul(0.69));
    const colour = select(image.z.lessThan(-1.5), glass, select(ring, film, bead)).toVar();
    If(image.z.lessThan(-2.5), () => {
      const hit = image.z.lessThan(-3.5);
      // The fan leaves the ground in several directions at once.
      // Spread the glints apart as the packet travels.
      const x = uv.x.mul(image.y.mul(2.1).add(1.7)).add(image.x.mul(9));
      const which = x.floor().add(8).add(image.y.mul(7493)).toUint();
      const tilt = image.x.sub(0.5).mul(0.79);
      const v = uv.y.add(0.19).sub(uv.x.mul(tilt)).sub(uv.x.abs().mul(0.3))
        .sub(hash(which).sub(0.5).mul(1.22));
      const d = vec2(x.fract().sub(0.5).sub(hash(which.add(7)).sub(0.5).mul(0.51)), v);
      const spots = smoothstep(0.015, 0.37, d.mul(vec2(1.14, 0.92)).length()).oneMinus()
        .mul(hash(which.add(83)).pow2().add(0.053)).add(0.008);
      const line = uv.y.pow2().mul(-3.26).exp().mul(smoothstep(0.52, 1, uv.y.abs()).oneMinus())
        .mul(smoothstep(0.22, 1, uv.x.abs()).oneMinus()).mul(image.w.mul(0.28).add(0.84));
      const shine = pane.max(vec3(0));
      const direct = shine.div(shine.mul(135).add(1));
      const wet = glint.rgb.mul(select(hit, float(2.08), float(1.37))).add(direct.mul(2.61));
      // Where neither a window nor a direct beam lines up behind
      // the falling water, only a trace of it survives the exposure.
      // The same varying carries height for the turbine spray and
      // the highlight of a light source for a falling drop.
      const meter = vec3(0.213,0.715,0.072);
      const lit = smoothstep(0.000042, 0.00031, dot(shine,meter)).max(lofted);
      const weight = select(hit, spots.mul(shade), line.mul(inFocus).mul(lit.mul(0.972).add(0.028)));
      const compressed = wet.div(dot(wet,meter).mul(88).add(1));
      colour.assign(vec4(select(hit, wet, compressed), weight.mul(glint.w).saturate()));
    });
    return colour;
  })();
  const mesh = sprayMesh(ctx, geometry, material, 'beads');
  mesh.renderOrder = 28;
  return {
    mesh,
    setQuality(q: Quality) { quality = q; },
    render(spray: boolean) {
      const rain = ctx.light.rain;
      const wet = rain > 0.016 && !ctx.forced.empty;
      if (wet) lamps.update();
      const rate = rates[quality];
      const lens = wet ? rate.lens : 0;
      const shower = wet ? rate.rain : 0;
      const grid = lamps.grid.value;
      grid.x = rate.columns;
      grid.y = rate.rows;
      const splash = spray ? count[quality] : 0;
      weather.value.set(splash, lens, rain, splash + lens + shower);
      geometry.instanceCount = weather.value.w + (wet ? grid.x * grid.y : 0);
      mesh.visible = geometry.instanceCount > 0;
    },
  };
}

export function createSpray(ctx: GameContext, air: Air, noise: Texture) {
  const trail = air.trail, legs = legRoom(ctx);
  const motion = uniform(new Vector3()).setGroup(renderGroup);
  const last = new Vector3(), eye = new Vector3();
  let previous = -1;
  const veil = sheet(ctx, air, noise), drops = droplets(ctx, air, trail, motion, legs);
  const wall = crown(ctx, air, trail, noise, legs);
  return {
    trail,
    render(time: number) {
      // In a tracking view the streaks sweep backwards. With the lens
      // stopped above the puddle it is only the water that moves.
      eye.subVectors(ctx.camera.position, ctx.originOffset);
      const dt = time - previous;
      if (dt > 0 && dt < 0.14) {
        motion.value.subVectors(eye, last).multiplyScalar(1 / dt);
        if (motion.value.lengthSq() > 32 * 32) motion.value.set(0, 0, 0);
      } else if (dt !== 0) motion.value.set(0, 0, 0);
      if (dt !== 0) {
        previous = time;
        last.copy(eye);
      }
      veil.visible = !ctx.forced.empty && air.water.value.y > 0.045 && air.wettest > 0;
      drops.render(!ctx.forced.empty && time <= trail.until);
      wall.visible = !ctx.forced.empty && time <= trail.crownUntil;
      if (time <= trail.until || wall.visible) legs.pose();
      trail.draw(ctx.originOffset, time);
      wall.position.set(0, 0, 0);
      // The shader supplies world positions even across an origin shift.
      veil.position.set(0, 0, 0);
      drops.mesh.position.set(0, 0, 0);
    },
    setQuality: drops.setQuality,
    dispose() {
      for (const mesh of [veil, wall, drops.mesh]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
