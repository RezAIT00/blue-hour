import { DoubleSide, InstancedBufferGeometry, Mesh, PlaneGeometry, type Texture, Vector4 } from 'three';
import { NodeMaterial, type Node } from 'three/webgpu';
import {
  cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, dot, float, Fn, fwidth, hash, If, instanceIndex, mix, normalize, positionGeometry,
  renderGroup, select, sin, smoothstep, texture, uniform, uniformArray, varying, vec2, vec3, vec4,
} from 'three/tsl';
import type { GameContext, Quality } from '../contracts';
import type { Air } from './air';
import { outlets, streamOpacity } from './drainage';
import { laundry, laundryPieces, linenColour } from './line';

type V3 = Node<'vec3'>;

/** Two adjacent blocks in one draw. The table is of architectural
 * features, built once. Each sill supplies its own stream of drips and
 * is a stable address for a little group of loose things at the kerb. */
export function gutters(ctx: GameContext, air: Air, noise: Texture) {
  const blocks = ctx.layout.blocks;
  const table: Vector4[] = [new Vector4(0, 0, 0, 0)];
  const range = { canalGrand: [0, 0], broomeSpring: [0, 0] };
  let span = 1;
  for (const id of ['canalGrand', 'broomeSpring'] as const) {
    const layout = blocks[id], start = table.length;
    for (const h of layout.hatches) {
      const sill = h.y - h.height / 2;
      table.push(new Vector4(h.x - Math.sign(h.x) * 0.19, sill, h.at, layout.kerb[h.side]));
    }
    for (const a of layout.anchors) {
      if (a.for.includes('awning')) table.push(new Vector4(a.x - Math.sign(a.x) * 0.29, a.y, a.at, layout.kerb[a.side]));
    }
    const n = table.length - start;
    range[id] = [start, n];
    span = Math.max(span, n);
  }
  const ledges = uniformArray<'vec4'>(table, 'vec4').setGroup(renderGroup);
  const entries = [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)];
  const origins = uniformArray<'vec4'>(entries, 'vec4').setGroup(renderGroup);
  const rain = uniform(0).setGroup(renderGroup);
  const trickle = uniform(1).setGroup(renderGroup);
  const surface = new PlaneGeometry(2, 2, 2, 3);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', surface.getAttribute('position'));
  geometry.setIndex(surface.getIndex());
  const drains = outlets(ctx, air), lines = laundry(ctx, air, rain);
  let tier = ctx.quality, first = 0;
  const quality = (q: Quality) => {
    tier = q;
    // First render the contact under each slip, then the slip above
    // it. Share the same seed, pressure history and moving footprint.
    first = laundryPieces + 2 * span * (1 + ({ low: 2, medium: 3, high: 4, ultra: 5 })[q]);
    geometry.instanceCount = first;
  };
  quality(ctx.quality);
  const mat = new NodeMaterial(), kit = ctx.light.kit;
  mat.name = 'fx.gutter';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.fog = false;
  mat.side = DoubleSide;
  mat.forceSinglePass = true;
  const dye = varying(vec4(0), 'gutterDye'), data = varying(vec4(0), 'gutterUV');
  function nearView(spot: V3) {
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(spot, 1)));
    return clip.xy.abs().lessThanEqual(vec2(clip.w.mul(1.16))).all();
  }
  function street() {
    const idx = instanceIndex.toFloat().sub(laundryPieces);
    const entry = origins.element(idx.mod(2).toInt());
    const local = idx.div(2).floor().mod(span);
    const row = idx.div(2 * span).floor(), contact = row.equal(0);
    const layer = select(contact, float(1), row.sub(1));
    const ledge = ledges.element(entry.z.add(local).min(table.length - 1).toInt());
    const seed = entry.z.add(local).add(layer.mul(877)).toUint();
    const a = hash(seed), b = hash(seed.add(23)), c = hash(seed.add(9043));
    const drip = layer.mod(3).equal(0), leaf = layer.greaterThan(1).or(c.lessThan(0.74));
    const time = air.water.x, vertex = positionGeometry.xy;
    const z = entry.x.sub(ledge.z).add(c.sub(0.5).mul(0.87));
    const sign = ledge.w.sign(), curb = ledge.w.abs();
    // The sag of the road is 90 mm between the middle and the gutter.
    const x = curb.sub(a.mul(0.68).add(0.16)).mul(sign);
    const road = (at: Node<'float'>) => entry.y.sub(at.div(curb.max(1)).pow2().mul(0.09));
    const floor = road(x).add(0.004);
    const place = vec3(x, floor, z).toVar();
    const wind = air.velocity(place.add(vec3(0, 0.037, 0))) as V3;
    // Keep a record of the gust until the paper comes back down.
    const age = z.sub(air.footprint.z).div(air.water.w.max(3));
    const sample = air.trail.at(age.clamp(0.026, 1.25), sign);
    const loose = smoothstep(0.37, 0.97, hash(seed.add(1724)));
    const kick = sample.pressure.mul(smoothstep(-0.12, 0.09, age))
      .mul(smoothstep(0.08, 0.79, age).oneMinus()).mul(loose);
    const swirl = age.mul(c.mul(13).add(7)).add(a.mul(6.28)).add(b.mul(4.51));
    const spin = b.mul(6.28).add(kick.mul(swirl));
    const roll = kick.mul(sin(swirl).mul(2.4)).add(wind.x.mul(0.008));
    const pitch = kick.mul(cos(swirl.mul(1.7)).mul(1.35));
    const raised = kick.mul(c.mul(0.21).add(0.088)).mul(sin(swirl).mul(0.21).add(1));
    const shift = vec3(kick.mul(0.11).mul(sign), raised, kick.mul(-0.61));
    const u = vertex.x.mul(select(leaf, b.mul(0.009).add(0.022), float(0.046)));
    const v = vertex.y.mul(select(leaf, c.mul(0.017).add(0.038), float(0.092)));
    const ridge = vertex.y.add(vertex.x.mul(0.174)).abs().toVar();
    const curl = vertex.x.abs().mul(b.mul(0.005).add(0.002)).add(ridge.pow2().mul(c).mul(0.009))
      .add(kick.mul(vertex.y.mul(0.016)).mul(sin(swirl.mul(2.41).add(vertex.x))));
    const flap = vec3(cos(spin).mul(u).mul(cos(pitch)).sub(sin(spin).mul(v).mul(cos(roll))),
      sin(roll).mul(v).add(curl).add(sin(pitch).mul(u)),
      sin(spin).mul(u).mul(cos(pitch)).add(cos(spin).mul(v).mul(cos(roll))));
    // A wet edge follows the camber instead of hovering at the
    // centre height of the slip across a sloping piece of road.
    const moved = place.add(shift).add(flap);
    // On the far kerb the slope difference between the two ends is
    // subpixel. Merging it into the centre height keeps the curled
    // edge from doubling back on itself at grazing incidence.
    const distance = place.sub(cameraPosition).length().toVar();
    const camber = road(moved.x).sub(road(x)).mul(smoothstep(4.2,8.2,distance).oneMinus());
    const litter = vec3(moved.x,moved.y.add(camber),moved.z);
    const footprint = place.xz.add(shift.xz).add(flap.xz.mul(1.26)).add(vec2(sign.mul(0.003),0.002));
    const under = vec3(footprint.x,road(footprint.x).add(0.0035),footprint.y);
    const lift = smoothstep(0.004,0.059,raised).oneMinus();
    // At a grazing angle the thin edge of shadow is under a pixel
    // by four metres. Avoid another layer behind the distant mist.
    const visibleEdge = smoothstep(2.65,4.2,distance).oneMinus();
    const stuck = select(leaf, float(0), lift.mul(0.74).mul(visibleEdge));
    const crease = vertex.x.mul(-0.34).add(sin(pitch)), turn = sin(roll).add(vertex.y.mul(0.29)).add(kick.mul(vertex.x).mul(0.19));
    const normal = normalize(vec3(turn.mul(sin(spin)).sub(crease.mul(cos(spin))),
      cos(roll).abs().add(0.05), turn.mul(cos(spin)).add(crease.mul(sin(spin))).negate()));
    const active = local.lessThan(entry.w).and(z.sub(cameraPosition.z).abs().lessThan(42));
    const ambient = vec3(0).toVar();
    If(active.and(drip.not()).and(contact.not()).and(nearView(litter)), () => {
      ambient.assign(kit ? (kit.irradiance(litter, normal) as V3).mul(1 / Math.PI) : vec3(0.37));
    });
    // Torn ochre and olive edges take the actual sill light. Keep
    // the centred rib a little paler on the wet, upturned sides.
    const stain = mix(vec3(0.18, 0.192, 0.052), vec3(0.49, 0.192, 0.036), b);
    const paper = ambient.mul(select(leaf, stain, vec3(0.33, 0.31, 0.27).mul(b.mul(0.44).add(0.54))));

    // A drop hangs for a moment then accelerates past the shop. Most
    // sills are quiet between showers, with a few still draining.
    const end = entry.y.add(0.127), height = ledge.y.sub(0.127).max(0.1);
    const fall = height.div(4.905).sqrt();
    const period = fall.add(a.mul(2.41).add(0.53));
    const elapsed = time.div(period).add(c).fract().mul(period);
    const t = elapsed.sub(0.081).clamp(0, fall);
    const source = vec3(ledge.x.sub(sign.mul(0.12)), height.add(end), z);
    const drop = source.add(vec3(sign.mul(-0.081).mul(t), t.pow2().mul(-4.905), t.pow2().mul(0.094)));
    const eye = normalize(cameraPosition.sub(drop)), across = normalize(cross(eye, vec3(0, 1, 0)));
    const halfWidth = b.mul(0.0019).add(0.0024);
    const length = t.mul(0.0981).min(0.057).add(halfWidth);
    const bead = drop.add(across.mul(vertex.x.mul(halfWidth))).add(vec3(0, vertex.y.mul(length), 0));
    const draining = smoothstep(0.39, 0.79, hash(seed.add(954)).add(rain.mul(0.74)));
    const wet = smoothstep(0, 0.076, elapsed).mul(smoothstep(fall, fall.add(0.089), elapsed).oneMinus())
      .mul(draining).mul(trickle);
    const rainLight = vec3(0).toVar();
    If(active.and(drip).and(wet.greaterThan(0.001)).and(nearView(drop)), () => {
      rainLight.assign(kit ? (kit.scatter(drop, eye) as V3).mul(6.9) : vec3(0.9));
    });
    const show = select(active, select(contact, stuck, select(drip, wet, float(1))), float(0));
    return {
      tint: vec4(select(drip, rainLight, paper), show),
      data: vec4(vertex, select(contact, float(6), select(drip, float(0), select(leaf, float(1), float(2)))), c),
      point: select(show.greaterThan(0.001), select(contact, under, select(drip, bead, litter)), vec3(0)),
    };
  }
  // The unresolved part of the rebounding spray lives close to the
  // kerb. A narrow vertical section takes a sample of the volume once,
  // even at grazing incidence. No stacks of translucent billboards.
  const mistStart = uniform(0).setGroup(renderGroup);
  const panels = 72;
  function curbMist() {
    const stripe = instanceIndex.toFloat().sub(mistStart);
    const side = stripe.mod(2).mul(2).sub(1);
    const p = positionGeometry.xy;
    const h = p.y.add(1).mul(0.5);
    const dz = stripe.div(2).floor().sub(panels / 2).add(p.x.add(1).mul(0.5)).mul(0.44);
    const z = cameraPosition.z.add(dz);
    const x = side.mul(3.64);
    const base = air.trail.origin.y.sub(0.075);
    const mid = vec3(x, base.add(0.072), z);
    const eye = cameraPosition.sub(mid);
    const far = smoothstep(11.2, 15.84, dz.abs()).oneMinus();
    const near = smoothstep(1.07, 2.83, eye.length());
    const angle = smoothstep(0.17, 0.58, eye.x.abs()).mul(smoothstep(0.07, 0.49, normalize(eye).y.abs()).oneMinus());
    const show = far.mul(near).mul(angle).mul(air.rainThrough(mid)).mul(rain.pow2());
    const height = h.mul(0.194).mul(smoothstep(0, 0.013, show));
    const place = vec3(x, base.add(height), z);
    const light = kit ? kit.scatter(place, normalize(eye)) as V3 : vec3(0.5);
    const gain = light.mul(8.7).max(vec3(0));
    const energy = dot(gain, vec3(0.213,0.715,0.072));
    const band = gain.div(energy.mul(144).add(1));
    return { point:place, tint:vec4(band, show),
      data:vec4(z.sub(air.trail.origin.z), h, 4, side) };
  }
  mat.positionNode = Fn(() => {
    const point = vec3(0).toVar(), tint = vec4(0).toVar(), info = vec4(0).toVar();
    If(instanceIndex.toFloat().lessThan(laundryPieces), () => {
      const item = lines.sample();
      point.assign(item.point);
      tint.assign(item.tint);
      info.assign(item.data);
    }).ElseIf(instanceIndex.toFloat().lessThan(drains.start), () => {
      const ground = street();
      point.assign(ground.point);
      tint.assign(ground.tint);
      info.assign(ground.data);
    }).ElseIf(instanceIndex.toFloat().greaterThanEqual(mistStart), () => {
      const mist = curbMist();
      point.assign(mist.point);
      tint.assign(mist.tint);
      info.assign(mist.data);
    }).Else(() => {
      const wet = drains.point();
      point.assign(wet.point);
      tint.assign(wet.tint);
      info.assign(wet.data);
    });
    dye.assign(tint);
    data.assign(info);
    return point;
  })();
  mat.fragmentNode = Fn(() => {
    const p = data.xy, x = p.x.abs();
    const drop = smoothstep(0.1, 1, dot(p, p)).oneMinus();
    const tip = p.y.mul(0.45).add(0.48);
    const side = p.x.sign().mul(data.w).mul(0.24);
    const edge = sin(tip.mul(51.4).add(side.mul(9))).mul(0.057);
    const lobe = sin(tip.mul(3.14)).mul(0.71).add(sin(tip.mul(18.85).add(side)).mul(0.173)).add(edge).max(0.056);
    const blade = smoothstep(lobe.sub(0.063), lobe, x).oneMinus();
    const ribs = sin(tip.mul(29).sub(x.mul(6.95)).add(side)).pow2().pow2().pow2().mul(0.26);
    const midrib = x.sub(0.049).abs();
    const spots = sin(p.x.mul(24.81).add(p.y.mul(11.6))).mul(sin(p.y.mul(37.2))).mul(0.117);
    const vein = smoothstep(0, 0.058, midrib).oneMinus().mul(0.27).add(smoothstep(0,0.031,x).mul(0.45))
      .add(p.x.mul(0.31)).add(0.37).add(spots).add(ribs);
    // A wet till slip. Unequal broken rows and a separate column of
    // amounts, fading to the average paper value beyond print scale.
    const coord = p.y.add(p.x.mul(0.017)).add(1).mul(10.3).toVar();
    const row = coord.floor().add(37).toUint();
    const column = p.x.add(1).mul(22.5).floor().toUint();
    const details = smoothstep(0.12, 0.86, fwidth(coord)).oneMinus();
    const blank = smoothstep(0.35, 0.46, hash(row)).mul(smoothstep(0.81, 0.91, p.y.abs()).oneMinus());
    const label = smoothstep(hash(row.add(31)).mul(0.75).sub(0.31), 0.49, p.x).oneMinus();
    const amount = smoothstep(0.51, 0.54, p.x);
    const letter = hash(row.mul(137).add(column)).mul(0.82).add(0.18);
    const line = smoothstep(0.13, 0.28, coord.fract().sub(0.5).abs()).oneMinus();
    const ink = line.mul(letter).mul(label.max(amount)).mul(blank).mul(smoothstep(0.76, 0.83, x).oneMinus());
    const scuff = sin(p.x.mul(5.3).add(p.y.mul(16.1))).mul(0.019);
    const fold = p.x.mul(0.17).add(p.y).add(0.31);
    const paper = smoothstep(0.0, 0.038, fold.abs()).mul(0.17).add(0.78)
      .add(smoothstep(0.004, 0.015, fold).mul(0.124)).add(scuff).sub(p.y.pow2().mul(0.16));
    const print = paper.mul(mix(float(0.95), ink.mul(-0.75).add(1), details));
    const value = select(data.z.greaterThan(1.5), print, select(data.z.greaterThan(0.5), vein, float(1)));
    const coverage = select(data.z.greaterThan(1.5), float(1), select(data.z.greaterThan(0.5), blade, drop));
    const stream = vec4(dye.rgb, streamOpacity(data, dye, air.water.x));
    const colour = select(data.z.greaterThan(2.5), stream, vec4(dye.rgb.mul(value), dye.w.mul(coverage))).toVar();
    If(data.z.greaterThan(5.5), () => {
      const width = smoothstep(0.53,0.995,x).oneMinus();
      const end = smoothstep(0.64,0.949,p.y.abs()).oneMinus();
      colour.assign(vec4(0,0,0,width.mul(end).mul(dye.w)));
    }).ElseIf(data.z.greaterThan(4.5), () => {
      colour.assign(linenColour(data,dye));
    }).ElseIf(data.z.greaterThan(3.5), () => {
      const t = air.water.x;
      const drift = p.x.sub(t.mul(0.73)).add(data.w.mul(2.84));
      const wisp = texture(noise, vec2(drift.mul(0.4), p.y.mul(0.13).sub(t.mul(0.49)))).level(float(0));
      const fine = texture(noise, vec2(drift.mul(2.34), p.y.mul(0.77).sub(t.mul(1.36)))).level(float(0));
      const dust = texture(noise, vec2(p.x.mul(8.16), p.y.mul(4.57).sub(t.mul(4.7)))).level(float(0));
      const top = wisp.r.mul(0.69).add(fine.g.mul(0.27)).add(0.11);
      const density = smoothstep(0, 0.095, p.y).mul(smoothstep(0, top, p.y).oneMinus());
      const spray = fine.r.mul(0.45).add(wisp.b.mul(0.4)).add(dust.g.mul(0.39));
      colour.assign(vec4(dye.rgb, density.mul(spray.pow2()).mul(dye.w).mul(0.48).saturate()));
    });
    return colour;
  })();
  const mesh = new Mesh(geometry, mat);
  mesh.name = mat.name;
  mesh.frustumCulled = false;
  mesh.renderOrder = 24;
  if (kit) mesh.layers.set(kit.lateLayer);
  ctx.world.add(mesh);
  return {
    render() {
      rain.value = ctx.light.rain;
      // Before the first shower the street is already wet. Once it
      // rains, the hatches follow the same drying clock as the roofs.
      trickle.value = air.drains.peak ? Math.min(1, air.drains.left * 2.34) : 1;
      mistStart.value = first + drains.update(first, tier);
      const grazing = ctx.camera.position.y - ctx.originOffset.y < 6.5;
      geometry.instanceCount = mistStart.value + (rain.value > 0.055 && grazing ? 2 * panels : 0);
      let count = 0;
      const d = ctx.interpolated.distance;
      for (const p of ctx.pieces) {
        if (!p.block || p.startDistance - d > 61 || p.startDistance + p.length - d < -35) continue;
        const values = range[p.block], matrix = p.entry.elements;
        lines.place(count,p);
        entries[count++]!.set(matrix[14]!, matrix[13]!, values[0]!, values[1]!);
        if (count === entries.length) break;
      }
      if (count < 2) { entries[1]!.w = 0; lines.clear(); }
      mesh.visible = count > 0 && !ctx.forced.empty;
      mesh.position.set(0, 0, 0);
    },
    setQuality: quality,
    dispose() { mesh.removeFromParent(); geometry.dispose(); mat.dispose(); },
  };
}
