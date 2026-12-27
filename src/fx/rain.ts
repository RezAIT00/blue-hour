import { Vector4 } from 'three';
import type { Node } from 'three/webgpu';
import {
  cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraWorldMatrix, float, hash, If, instanceIndex, renderGroup, uniform,
  normalize, positionGeometry, screenSize, select, sin, smoothstep, vec2, vec3, vec4,
} from 'three/tsl';
import type { GameContext } from '../contracts';
import type { Air } from './air';

type V3 = Node<'vec3'>;
type V4 = Node<'vec4'>;

/** Spend a share of the same rain budget under the nearest lamp on
 * either side. These are sample positions, never extra lights. The
 * existing irradiance and radiance fields decide what the drops see. */
export function lampRain(ctx: GameContext) {
  const left = uniform(new Vector4()).setGroup(renderGroup);
  const right = uniform(new Vector4()).setGroup(renderGroup);
  const shopL = uniform(new Vector4()).setGroup(renderGroup);
  const shopR = uniform(new Vector4()).setGroup(renderGroup);
  // Width in cells, rows, nominal kerb and height of the centreline.
  const grid = uniform(new Vector4()).setGroup(renderGroup);
  const nearest = [left.value, right.value, shopL.value, shopR.value];
  const second = new Float32Array(4);
  return {
    left, right, shopL, shopR, grid,
    update() {
      const camera = ctx.camera.position;
      // At flying height the road under the camera is out of shot.
      // Put the centre of the detailed volume inside the view, including
      // when the lens looks back along the street during a photograph.
      const forward = ctx.camera.matrixWorld.elements[10]!;
      const aim = camera.z - 6.8 * forward * Math.min(1, Math.max(0, (camera.y - 3.1) * 0.5));
      left.value.w = right.value.w = shopL.value.w = shopR.value.w = 20;
      second.fill(24);
      grid.value.z = 4.2;
      grid.value.w = ctx.originOffset?.y ?? 0;
      for (const piece of ctx.pieces) {
        if (!piece.block) continue;
        const e = piece.entry.elements;
        if (e[14]! < aim - 20 || e[14]! - piece.length > aim + 20) continue;
        const row = ctx.layout.blocks[piece.block].lights;
        if (!row) continue;
        for (const lamp of row) {
          const i = (lamp.kind === 'lamp' ? 0 : 2) + (lamp.side === 'left' ? 0 : 1);
          const p = nearest[i]!;
          const z = e[14]! - lamp.at, range = Math.abs(aim - z);
          if (range < p.w) {
            second[i] = p.w;
            p.set(e[12]! + lamp.x, e[13]! + lamp.y, z, range);
          } else if (range < second[i]!) second[i] = range;
        }
      }
      // As two sources exchange places don't teleport a whole cloud
      // of drops from one to the next. Fade their local samples out
      // around the midpoint. The broad field is always continuous.
      for (let i = 0; i < 4; i++) {
        const p = nearest[i]!;
        p.w = Math.max(p.w, 16 - Math.max(0,second[i]! - p.w) * 3.4);
      }
    },
  };
}

/** The front glass holds a few large beads. A new one appears near
 * the edge of the image, clings, slides and drains. Its diameter never
 * exceeds 25 pixels at 1080p. The middle stays clear for flying. */
function onGlass(index: Node<'uint'>, air: Air, rain: Node<'float'>) {
  const t = air.water.x.mul(hash(index.add(946)).mul(0.21).add(0.26)).add(hash(index));
  const age = t.fract().toVar();
  const id = t.floor().toUint().mul(4096).add(index).toVar();
  const x = hash(id.add(7781)), y = hash(id.add(3429)), size = hash(id.add(4925));
  const side = x.lessThan(0.5).select(-1, 1).toFloat();
  const slide = smoothstep(0.21, 0.93, age);
  const trail = sin(slide.mul(11.1).add(x.mul(71))).mul(0.009);
  const edge = y.greaterThan(0.47);
  const across = select(edge, side.mul(x.mul(2).fract().mul(0.42).add(0.56)), x.mul(2).sub(1));
  const up = select(edge, y.sub(0.47).mul(3.45).sub(0.72), y.mul(0.62).add(0.74));
  const down = slide.mul(size.mul(0.32).add(0.071)).mul(select(edge,float(1),float(0.54)));
  const at = vec2(across.add(trail), up.sub(down));
  const fade = smoothstep(0, 0.047, age).mul(smoothstep(0.64, 1, age).oneMinus());
  const strength = smoothstep(0, 0.56, rain.sub(hash(id.add(427)).mul(0.44))).mul(fade);
  const radius = size.pow2().mul(0.0107).add(0.0069).mul(fade.sqrt());
  const footprint = vec2(radius, radius.mul(1.19).add(slide.mul(0.0054))).mul(screenSize.y.div(screenSize));
  const v = positionGeometry.xy;
  // The heavier end pulls away first. A slipping bead narrows on
  // its uphill side and rolls sideways on the imperfect glass.
  const neck = v.y.max(0).mul(slide).mul(0.46);
  const surface = vec2(v.x.mul(neck.oneMinus()).add(v.y.mul(x.sub(0.5)).mul(0.32)), v.y);
  const screen = at.add(surface.mul(footprint.mul(strength.min(1))));
  const f = vec2(cameraProjectionMatrix.mul(vec4(1,0,0,0)).x, cameraProjectionMatrix.mul(vec4(0,1,0,0)).y);
  const point = cameraWorldMatrix.mul(vec4(screen.div(f).mul(0.21), -0.21, 1)).xyz;
  return { point, strength };
}

/** Secondary droplets spring from the .23 m cells in the ground
 * material, on its clock. All positions are quantised in unshifted
 * world space. Only the band allocated around the camera scrolls.
 * Low and Medium cover smaller areas of the same wet street. */
function bounce(air: Air, weather: V4, grid: V4) {
  const index = instanceIndex.toFloat().sub(weather.w);
  const origin = air.trail.origin.xz;
  const look = cameraWorldMatrix.mul(vec4(0, 0, -1, 0)).xz;
  const centre = cameraPosition.xz.add(look.mul(grid.y.mul(0.054)));
  // Restrict the grid to the width of the road. Fading out the outer
  // cell on each edge leaves no crawling line as the camera travels.
  const side = grid.x.mul(0.115).sub(grid.z).min(0);
  const eye = vec2(centre.x.clamp(side, side.negate()), centre.y);
  const local = vec2(index.mod(grid.x), index.div(grid.x).floor()).sub(grid.xy.mul(0.5));
  const id = eye.sub(origin).div(0.23).add(1.7).floor().add(local).toVar();
  const h = sin(vec3(id.dot(vec2(127.1,311.7)), id.dot(vec2(269.5,183.3)),
    id.dot(vec2(419.2,371.9)))).mul(43758.5453).fract().toVar();
  const beat = air.water.x.mul(1.4).add(h.z.mul(7)).toVar();
  const threshold = sin(beat.floor().add(h.x.mul(91))).mul(4375.5).fract();
  const t = beat.fract().div(1.4).toVar();
  const speed = h.y.mul(1.04).add(0.76);
  const height = speed.sub(t.mul(4.905)).mul(t).max(0);
  const xz = id.add(h.xy.mul(0.4)).sub(1.4).mul(0.23).add(origin)
    .add(h.xy.sub(0.46).mul(t.mul(0.44))).toVar();
  const base = grid.w.sub(xz.x.div(grid.z).pow2().mul(0.09)).add(0.008);
  const point = vec3(xz.x, base.add(height), xz.y).toVar();
  const z = cameraViewMatrix.mul(vec4(point, 1)).z.negate().max(0.04);
  const pixel = z.mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(screenSize.y));
  // In the wake the wall jet has already picked up the surface film.
  // Hand the same volume to its own droplets instead of drawing both.
  const d0 = xz.sub(air.footprint.xz);
  const tail = d0.y.clamp(0, air.water.w.max(2).mul(0.28));
  const range = vec2(d0.x, d0.y.sub(tail)).length();
  const churn = smoothstep(1.31, 2.49, range).oneMinus().mul(smoothstep(0.047, 0.34, air.water.y));
  const opacity = smoothstep(0, 0.008, t).mul(churn.oneMinus()).mul(air.rainThrough(point))
    .mul(smoothstep(0, 0.07, speed.mul(2 / 9.81).sub(t)))
    .mul(smoothstep(0, 0.26, grid.z.sub(xz.x.abs()))).mul(smoothstep(0.61, 1.34, z))
    .mul(smoothstep(0, 0.68, grid.y.mul(0.115).sub(xz.y.sub(eye.y).abs())))
    .mul(smoothstep(0, 0.51, grid.x.mul(0.115).sub(xz.x.sub(eye.x).abs())))
    .mul(select(weather.z.greaterThanEqual(threshold), float(1), float(0))).toVar();
  const radius = vec2(t.mul(0.131).add(0.007), height.mul(0.113).add(0.004));
  const d = radius.min(vec2(12, 6).mul(pixel)).mul(positionGeometry.xy).mul(smoothstep(0, 0.024, opacity));
  const delta = cameraWorldMatrix.mul(vec4(d, 0, 0)).xyz;
  return { point: point.add(delta), strength: opacity, image: vec4(h.xy, -4, t) };
}

/** The same octagons that carry the spray, after its last instance.
 * World-space drops on a periodic length of street, feathered at both
 * ends and stable across origin shifts. A shutter smears a point only
 * along its projected velocity relative to the camera. */
function streaks(air: Air, motion: V3, weather: V4, lamps: ReturnType<typeof lampRain>) {
  const index = instanceIndex.toFloat().sub(weather.x);
  const seed = index.toUint().add(133815).toVar();
  const time = air.water.x;
  const a = hash(seed.add(17)), b = hash(seed.add(23)), c = hash(seed.add(47)), size = hash(seed.add(61));
  const speed = size.mul(3.55).add(5.9);
  const distance = c.mul(19).add(time.mul(0.86)).add(air.trail.origin.z)
    .sub(cameraPosition.z).add(15).div(19).fract().mul(19).sub(15).toVar();
  // Wrap in world space. Only the feathered edges of the volume move
  // with the camera. Each visible drop falls on its own trajectory.
  const swing = sin(time.mul(0.76).add(b.mul(11))).mul(0.54);
  const mid = cameraPosition.y.max(air.footprint.y.add(3.9));
  const y = b.mul(8.9).sub(time.mul(speed)).sub(mid).add(4.9).div(8.9).fract().mul(8.9).sub(4.9);
  const world = vec3(a.mul(14.6).sub(7.3).add(swing), y.add(mid), distance.add(cameraPosition.z));
  const broad = smoothstep(-15, -13, distance).mul(smoothstep(2.65, 4, distance).oneMinus())
    .mul(smoothstep(-4.9,-3.84,y)).mul(smoothstep(3.1,4,y).oneMinus());
  const group = seed.mod(20);
  const local = group.lessThan(6), shop = group.greaterThanEqual(16);
  const window = select(seed.mod(2).equal(0), lamps.shopL, lamps.shopR).toVar();
  const lamp = select(seed.mod(2).equal(0), lamps.left, lamps.right).toVar();
  const offset = vec3(a.mul(3.9).sub(1.95).add(swing),
    b.sub(time.mul(speed).div(5.7)).fract().mul(5.7).sub(4.15),
    c.add(time.mul(0.86 / 4.2)).fract().mul(4.2).sub(2.1));
  const axisDistance = offset.add(vec3(0,1.24,0)).mul(vec3(1.24,1,1.22)).length();
  const cone = smoothstep(1.37,2.64,axisDistance).oneMinus().mul(smoothstep(7,16,lamp.w).oneMinus());
  const face = vec3(a.mul(3.85).add(0.44).mul(window.x.sign().negate()).add(swing),
    b.sub(time.mul(speed).div(5.2)).fract().mul(5.2).sub(2.35),
    c.add(time.mul(0.86 / 8.8)).fract().mul(8.8).sub(4.4));
  const inFront = smoothstep(3.39,4.4,face.z.abs()).oneMinus().mul(smoothstep(7,16,window.w).oneMinus())
    .mul(smoothstep(1.91,2.85,face.y).oneMinus());
  // Use one twentieth of the field for the space close to the
  // turbines. Wrap the moving window in world coordinates so the
  // machine cuts across the trajectories as she climbs or turns.
  const pack = group.equal(15);
  const centre = air.outlets().add(vec3(0,-0.26,0.16));
  const span = vec3(2.26,2.74,2.12);
  const anchor = air.trail.origin.add(vec3(swing,speed.mul(time).negate(),time.mul(0.86)));
  const localRain = anchor.sub(centre).div(span).add(vec3(a,b,c)).fract().sub(0.5);
  const keep = smoothstep(0.049,0.204,localRain.dot(localRain)).oneMinus()
    .mul(smoothstep(-0.35,-0.05,localRain.y));
  const candidate = select(pack, centre.add(localRain.mul(span)),
    select(local, lamp.xyz.add(offset), select(shop, window.xyz.add(face), world)));
  const parted = air.partRain(candidate.toVar(), size);
  const p = parted.point.toVar();
  const visible = select(pack, keep, select(local, cone, select(shop, inFront, broad)))
    .mul(parted.left).mul(smoothstep(0,0.2,p.y.sub(air.footprint.y)));
  const eye = cameraViewMatrix.mul(vec4(p, 1)).xyz.toVar();
  const z = eye.z.negate().max(0.13);
  const sideways = sin(time.mul(0.76).add(b.mul(11)).add(Math.PI / 2)).mul(0.54 * 0.76);
  // Camera stabilisation cancels part of the tracking movement over
  // the short exposure, particularly as the lens rises and falls.
  const v = vec3(sideways, speed.negate(), 0.86).add(parted.drift).sub(motion.mul(vec3(0.71, 0.43, 0.6)));
  const cam = cameraViewMatrix.mul(vec4(v, 0)).xyz;
  const slide = cam.xy.add(eye.xy.mul(cam.z.div(z))).toVar();
  const run = slide.length().max(0.0001);
  const axis = slide.div(run), across = vec2(axis.y.negate(), axis.x);
  const pixel = z.mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(screenSize.y));
  const width = size.mul(0.00147).add(0.00068).div(pixel);
  // A courier in focus, passer-by water out of focus. Convolve the
  // projected drop with the lens circle before smearing it along the
  // velocity, and spread its energy over the resulting width.
  const blur = smoothstep(1.36, 5.27, z).oneMinus().mul(0.0056).div(pixel).min(3.8);
  const half = width.mul(1.11).pow2().add(blur.pow2()).sqrt().max(1.26).min(4.4);
  const shutter = run.mul(size.mul(0.0049).add(0.0068)).div(pixel).min(size.mul(16.5).add(18.5));
  const alpha = smoothstep(0, 0.066, weather.z.sub(hash(seed.add(73)).mul(0.934)))
    .mul(smoothstep(0.61, 1.82, z)).mul(smoothstep(12, 22, z).oneMinus())
    .mul(visible).mul(air.rainThrough(p,true)).mul(width.div(half).min(1).sqrt()).mul(size.mul(0.27).add(0.33))
    .div(blur.mul(0.31).add(1)).toVar();
  const streak = axis.mul(positionGeometry.x.mul(shutter)).add(across.mul(positionGeometry.y.mul(half)));
  const delta = cameraWorldMatrix.mul(vec4(streak.mul(pixel), 0, 0)).xyz;
  return { point: p.add(delta.mul(smoothstep(0, 0.019, alpha))), strength: alpha, image: vec4(axis, -3, size) };
}

export function falling(ctx: GameContext, air: Air, motion: V3, weather: V4, lamps: ReturnType<typeof lampRain>) {
  const kit = ctx.light.kit;
  const point = vec3(0).toVar(), image = vec4(0).toVar(), strength = float(0).toVar();
  const i = instanceIndex.toFloat();
  If(i.greaterThanEqual(weather.w), () => {
    const hit = bounce(air, weather, lamps.grid);
    point.assign(hit.point);
    strength.assign(hit.strength);
    image.assign(hit.image);
  }).ElseIf(i.lessThan(weather.x.add(weather.y)), () => {
    const glass = onGlass(i.sub(weather.x).toUint().add(133815), air, weather.z);
    point.assign(glass.point);
    strength.assign(glass.strength);
    image.assign(vec4(1,0,-2,0));
  }).Else(() => {
    const drop = streaks(air, motion, weather, lamps);
    point.assign(drop.point);
    strength.assign(drop.strength);
    image.assign(drop.image);
  });
  // A point only needs the field when it can actually reach the eye.
  const clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(point, 1)));
  const visible = clip.xy.abs().lessThanEqual(vec2(clip.w.mul(1.14))).all();
  const glint = vec4(0).toVar(), halo = float(0).toVar();
  If(visible.and(strength.greaterThan(0.0001)), () => {
    const eyeRay = normalize(cameraPosition.sub(point));
    const scatter = kit ? kit.scatter(point, eyeRay) as V3 : vec3(0.32);
    // Forward scattering is strongest when the source is just behind
    // the rain. Use the distance from the light to the *viewing ray*,
    // so crossing to the other side of the lamp takes the halo away.
    const back = select(point.x.lessThan(0), lamps.left, lamps.right);
    const ray = point.sub(back.xyz);
    const behind = ray.dot(eyeRay).max(0);
    const offset = ray.sub(eyeRay.mul(behind));
    const beam = float(1).div(offset.dot(offset).mul(1.94).add(behind.pow2().mul(0.11)).add(1))
      .mul(smoothstep(8, 16, back.w).oneMinus());
    const incident = scatter.mul(select(image.z.equal(-3), beam.mul(23.6).add(4.34), float(9.7))).max(vec3(0));
    // Limit narrow direct beams, retaining their spectral balance.
    const energy = incident.dot(vec3(0.213, 0.715, 0.072));
    const phase = select(image.z.equal(-3), beam.mul(0.43).add(0.87), float(1));
    // A hot jet or a headlamp can light a drop even against dark
    // brick. Preserve its colour, gating on actual incident radiance.
    halo.assign(smoothstep(0.067,0.44,beam).max(smoothstep(0.0011,0.0044,energy)));
    glint.assign(vec4(incident.div(energy.mul(123).add(1)), strength.mul(phase)));
  });
  return { point, glint, image, halo };
}
