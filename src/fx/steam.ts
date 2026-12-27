import { CylinderGeometry, Mesh, type Texture } from 'three';
import {
  cameraPosition, dot, float, Fn, fwidth, max, mix, normalize, positionGeometry, renderGroup, select, sin, smoothstep,
  texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { NodeMaterial, type Node } from 'three/webgpu';
import type { GameContext } from '../contracts';
import type { Air } from './air';

type V3 = Node<'vec3'>;

/** One closed proxy per plume. Intersect the sightline with the
 * cylinder, choose its section through the vapour, then intersect it
 * with the horizontal grate below. No additive light under the iron. */
export function steamMesh(ctx: GameContext, air: Air, noise: Texture, pose: Node<'mat4'>, toWindow: V3) {
  const geo = new CylinderGeometry(1, 1, 1.014, 22, 14);
  const mat = new NodeMaterial(), kit = ctx.light.kit;
  mat.name = 'fx.steam';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.fog = false;
  const light = varying(vec3(0), 'steamLight'), drift = varying(vec3(0), 'steamDrift');
  const shape = varying(vec4(0), 'steamShape'), camera = varying(vec3(0), 'steamEye');
  const iron = varying(vec3(0), 'steamIron');
  const key = varying(vec3(0), 'steamKey'), source = varying(vec3(0), 'steamWindow');
  const offset = uniform(ctx.originOffset).setGroup(renderGroup);
  mat.positionNode = Fn(() => {
    const p = pose.mul(vec4(positionGeometry, 1)).xyz;
    const middle = pose.mul(vec4(0, 0, 0, 1)).xyz;
    const scale = pose.mul(vec4(1, 1, 1, 0)).xyz;
    const wind = air.velocity(p) as V3, eye = normalize(cameraPosition.sub(p));
    // Vapour is lit from two different solid angles. The dark side
    // still sees the strip of sky between the roofs. Sample both on
    // the hull and let each fold occlude the window in the fragment.
    const side = kit ? kit.irradiance(p, toWindow) as V3 : vec3(0.19,0.145,0.1);
    const scatter = kit ? kit.scatter(p, eye) as V3 : vec3(0.12);
    const sky = kit ? kit.sky(vec3(0,1,0)) as V3 : vec3(0.13,0.19,0.28);
    // The diffuse probe includes the sky. The excess in the long
    // wavelengths comes from lamps and bounce off the warm masonry.
    const direct = side.r.sub(side.b.mul(0.42)).max(0);
    key.assign(vec3(direct,direct.mul(0.64).min(side.g),direct.mul(0.24).min(side.b)).mul(0.67));
    source.assign(vec3(toWindow.xz, scale.y));
    light.assign(sky.mul(0.44).add(scatter.mul(0.72)));
    const foot = middle.sub(vec3(0, scale.y.mul(0.5), 0));
    const reflected = kit ? kit.radiance(foot, vec3(eye.x.negate(), eye.y.abs(), eye.z.negate()), float(0.29)) as V3 : side;
    iron.assign(reflected.mul(0.14).add(side.mul(0.052)));
    camera.assign(cameraPosition.sub(middle).div(scale.max(vec3(0.001))));
    shape.assign(vec4(positionGeometry, middle.z.sub(offset.z)));
    drift.assign(wind.mul(0.14).clamp(-0.43, 0.43));
    return p;
  })();
  mat.fragmentNode = Fn(() => {
    const local = shape.xyz, way = normalize(local.sub(camera));
    const axial = dot(local.xz, way.xz).negate().div(max(0.001, dot(way.xz, way.xz))).clamp(0, 1.28);
    const cap = select(way.y.greaterThan(0), float(0.5).sub(local.y), local.y.add(0.5))
      .div(way.y.abs().max(0.001)).max(0);
    const centre = local.add(way.mul(axial.min(cap))).toVar(), h = centre.y.add(0.5);
    const dir = way.xz.div(max(0.001, way.xz.length())), tangent = vec2(dir.y.negate(), dir.x);
    const height = h.mul(source.z), t = air.water.x;
    // Fast at the slots, slowing as it entrains the air. Above two
    // metres the broad ascending eddies pull apart in a crosswind.
    const torn = smoothstep(1.64,2.57,height);
    const at = centre.xz.sub(drift.xz.mul(height.mul(0.51))).toVar();
    const u = dot(at,tangent);
    const rise = height.mul(height.mul(0.061).add(0.195)).sub(t.mul(0.47)).sub(drift.y.mul(0.16));
    const fold = texture(noise, vec2(u.mul(0.174).add(shape.w.mul(0.014)), rise.mul(0.53))).toVar();
    const tear = texture(noise, vec2(u.mul(0.36), rise.mul(1.37).add(t.mul(0.092))).add(fold.rg.mul(0.19))).toVar();
    const wisps = texture(noise, vec2(u.mul(1.61), rise.mul(4.71)).add(tear.rg.mul(0.23))).toVar();
    const curl = fold.g.sub(0.5).mul(0.74).add(tear.r.sub(0.5).mul(0.28)).add(wisps.g.sub(0.5).mul(0.096));
    const spread = smoothstep(0.19,1.21,height);
    const radius = u.add(curl.mul(spread.mul(0.77).add(0.23)));
    // Three separate leaks along the iron rim. Project each point on
    // the actual view, then merge the streams into the rising column.
    const jet = (x:number,z:number,phase:number) => {
      // Intersect each stream separately. From above, the far leak
      // starts higher in the picture than the leak at the near lip.
      const from = local.xz.sub(vec2(x,z));
      const travel = dot(from, way.xz).negate().div(max(0.001,dot(way.xz,way.xz))).clamp(0,1.32);
      const along = local.y.add(way.y.mul(travel)).add(0.5).mul(source.z).max(0);
      const cross = from.add(way.xz.mul(travel)).sub(drift.xz.mul(along.mul(0.88)));
      const radius = dot(cross,tangent).add(curl.mul(0.27)).sub(along.mul(Math.sin(phase)*0.154));
      const loop = sin(along.mul(12).sub(t.mul(5.3)).add(phase)).mul(along.min(0.26)).mul(0.145);
      const v = radius.add(loop).abs();
      const width = along.mul(0.171).add(0.036).add(tear.g.mul(0.067));
      const flow = smoothstep(0.001,0.039,along).mul(smoothstep(0.38,1.42,along).oneMinus());
      return smoothstep(0.005,width,v).oneMinus().mul(flow);
    };
    const roots = jet(-0.23,0.117,1.1).add(jet(-0.129,-0.212,3.1)).add(jet(0.214,0.143,5.1)).min(1.23);
    const width = fold.b.mul(0.3).add(tear.r.mul(0.2)).add(0.179).add(h.mul(0.44));
    const branch = radius.abs().add(tear.b.sub(0.5).mul(0.19)).add(wisps.g.sub(0.5).mul(0.084));
    const core = smoothstep(width.mul(0.116),width,branch).oneMinus();
    // The line of sight can only cut a thin chord near a tangent,
    // including on oblique views through the upper cap.
    const rim = smoothstep(0.46,0.977,centre.xz.length()).oneMinus();
    const tuft = h.add(fold.r.sub(0.5).mul(0.41)).add(tear.g.sub(0.5).mul(0.17));
    const top = smoothstep(0.47,1.04,tuft).oneMinus().mul(smoothstep(0.73,1,h).oneMinus());
    const strand = fold.a.mul(0.45).add(tear.g.mul(0.325)).add(wisps.b.mul(0.225));
    const pockets = smoothstep(torn.mul(0.218).add(0.134),0.729,strand);
    const mass = mix(roots,core,spread).mul(top).mul(rim)
      .mul(pockets.add(spread.oneMinus().mul(0.11))).mul(torn.mul(-0.23).add(1));
    const steam = float(1).sub(mass.mul(-2.18).exp()).mul(0.87);
    const ridge = u.mul(dot(tangent,source.xy)).add(tear.r.sub(0.5).mul(0.49));
    const near = smoothstep(-0.32,0.29,ridge);
    const hot = light.mul(near.mul(-0.51).add(1)).add(key.mul(near.mul(1.17).add(0.064)))
      .mul(tear.r.mul(0.56).add(0.73)).mul(wisps.r.mul(0.24).add(0.91));
    // Radial rings and wet slats. View through the same plume to the
    // metal. The dark gaps remain gaps even with the shop lights off.
    const reach = camera.y.add(0.5).div(way.y.negate().max(0.001));
    const plane = camera.xz.add(way.xz.mul(reach)), r = plane.length();
    const mask = smoothstep(0.365, 0.38, r).oneMinus().mul(smoothstep(0.001, 0.017, way.y.negate()));
    const band = smoothstep(0.002, 0.015, r.sub(0.356).abs()).oneMinus()
      .add(smoothstep(0.002, 0.009, r.sub(0.293).abs()).oneMinus());
    // A drainage slot has round ends, transverse supports and a
    // glancing highlight on one edge. Tiny slots merge in the distance.
    const scale = fwidth(plane.x).max(fwidth(plane.y));
    const tooth = plane.x.mul(24).add(0.5).fract().sub(0.5).abs().div(24);
    const cross = plane.y.abs().sub(0.128).abs();
    const relief = tooth.sub(0.0094).min(cross.sub(0.012)).min(float(0.281).sub(r));
    const slots = smoothstep(-0.0009, 0.0018, relief);
    const bevel = smoothstep(0, 0.0027, relief.add(0.0014).abs()).oneMinus();
    const rust = texture(noise, plane.mul(2.86)).toVar();
    const filings = texture(noise, plane.mul(13.4)).toVar();
    const worn = rust.r.mul(0.48).add(filings.g.mul(0.36)).add(0.55);
    const edgeLight = rust.b.mul(filings.r).mul(3.6);
    const teeth = slots.mul(-0.75).add(0.82).add(bevel.mul(edgeLight));
    const casting = mix(teeth, mix(float(0.46), float(0.79), smoothstep(0.276, 0.291, r)),
      smoothstep(0.005, 0.032, scale));
    const socket = plane.abs().sub(vec2(0.228, 0.228)).length();
    const bore = smoothstep(0.012, 0.015, socket);
    const bolt = smoothstep(0.006, 0.009, socket).oneMinus().mul(0.72);
    const seam = smoothstep(0.002, 0.007, r.sub(0.368).abs());
    const grate = iron.mul(casting.add(band.mul(1.18)).mul(bore).add(bolt).mul(worn).mul(seam));
    const alpha = steam.add(mask.mul(steam.oneMinus()));
    return vec4(mix(grate, hot, steam.div(alpha.max(0.00001))), alpha);
  })();
  const mesh = new Mesh(geo, mat);
  mesh.name = mat.name;
  mesh.renderOrder = 22;
  return mesh;
}
