// Answers the two questions three asks for every lit surface: how much light falls on it, and what stands in its mirror. All light of the game comes through here.
import { Node, Vector3 } from 'three/webgpu';
import { type N, t } from '../materials/tsl';
import type { Contacts } from './contacts';
import type { Field } from './field';
import { morning } from './sky';

const { vec2, vec3, float, Fn, mix, cameraPosition, texture, uv, positionWorld, normalWorld, normalWorldGeometry, positionViewDirection, normalView } = t;
const positionViewWorld: N = cameraPosition.sub(positionWorld).normalize();
const luma = (c: N): N => c.dot(vec3(0.2126, 0.7152, 0.0722));

/** Baked light on this piece of the street: both layers in their weights of the moment. Light maps hold lux / 10,000 / `SCALE`. */
export const LIGHT_SCALE = 1;

/** How much more light she gets than the things round her: 0 none, 1 as below. */
export const HERS: N = t['uniform'](1);
/** What the lit clouds throw on what of her looks up, lux / 10,000: only at night, where the strip of sky over the street is brighter than the dark front behind her (`top` in sky.ts). */
export const TOP: N = t['uniform'](new Vector3());
/** Her light by its direction. x: how much stronger the side towards it is against the one that looks away (1 as baked), y: the bright edge that the sky and the street behind her draw on cloth, y of 0 none, z: the street lamps she passes. */
export const RIM: N = t['uniform'](new Vector3(1.5, 0.45, 1));

export class Ambient {
  constructor(readonly field: Field, readonly contacts: Contacts) {}

  /** What the light maps say, on the plain surface. */
  baked(maps: { sky: N; lamps: N }): N {
    const at = uv(1);
    return texture(maps.sky, at).rgb.mul(this.field.sky.shade).mul(morning(positionWorld.y.sub(this.field.probes.place.y), normalWorldGeometry)).add(texture(maps.lamps, at).rgb.mul(this.field.lit(positionWorld))).mul(LIGHT_SCALE);
  }
  /** 0 where a shape has no place in its light map (`uv1` 0, 0): the coarse shape of a front, laid out otherwise than the fine one the map was baked for. It takes the light of the grid. */
  private readonly known = (material: N): N => (material.userData.ground === true ? float(1) : t['step'](1e-5, uv(1).x.add(uv(1).y)));
  /** Light on the surface that is being drawn, lux / 10,000. */
  onto(material: N, normal: N): N {
    const { field, contacts } = this, maps = material.userData.baked, hers = material.userData.hers === true;
    return Fn(() => {
      const light = vec3(0).toVar();
      if (maps) {
        // The map knows the plain wall. Which way a joint or a screw leans is told by the light round it.
        const round = field.probes.find(positionWorld, normalWorldGeometry), plain = round.onto(normalWorldGeometry).toVar(), lean = round.onto(normal).toVar();
        light.assign(mix(lean, this.baked(maps).mul(lean.add(1e-6).div(plain.add(1e-6)).clamp(0.45, 1.9)), this.known(material)));
      } else {
        const round = field.probes.find(positionWorld, normalWorldGeometry, true);
        light.assign(round.onto(normal));
        if (hers) {
          // Two numbers a place make light softer than it is: from the side she was one even grey before a grey front.
          const mean = light.add(round.onto(normal.negate())).mul(0.5).toVar();
          light.assign(mean.add(light.sub(mean).mul(RIM.x)).max(mean.mul(0.12)));
          light.addAssign(field.posts.tint.mul(field.posts.onto(positionWorld, normal, positionViewWorld).x).mul(field.burning.weight).mul(RIM.z));
        }
      }
      light.addAssign(hers ? field.lamps.onHer(positionWorld, normal) : field.lamps.irradiance(positionWorld, normal));
      if (!hers) light.mulAssign(contacts.open(positionWorld).mul(normalWorldGeometry.y.clamp(0, 1)).add(normalWorldGeometry.y.clamp(0, 1).oneMinus()));
      // She is what the eye has to find, and mostly before something dark: what falls on her from the open sky and from the windows over there counts for more.
      if (hers) light.addAssign(TOP.mul(t['smoothstep'](0.1, 0.95, normal.y)));
      if (hers) light.mulAssign(normal.y.max(0).mul(0.55).add(0.35).mul(HERS).add(1));
      return light;
    })();
  }
  /**
   * The nap of cloth, and dust and drops on leather and metal, send on what comes from behind at a flat angle: along her shoulders and her helmet the strip of sky
   * over the street, along her side the windows and lamps she flies towards. Only what light is there: before a dark front under a dark sky there is none.
   */
  rim(strength: number): N {
    const { field } = this;
    return Fn(() => {
      // By the shape of her, not by its relief: with that, every crease of the cloth had a white line of its own and canvas looked like marbled leather (O4).
      const view = positionViewWorld, normal = mix(normalWorldGeometry, normalWorld, 0.25).normalize().toVar(), edge = normal.dot(view).clamp(0, 1).oneMinus().pow(4).mul(normal.y.mul(0.6).add(0.6).clamp(0.12, 1)).toVar(); // what comes from above lies on what looks up
      const cloth = t['diffuseColor'].rgb, own = mix(vec3(1), cloth.div(cloth.r.max(cloth.g).max(cloth.b).max(0.01)), 0.55); // red cloth sends on red light
      const from = normal.mul(0.6).sub(view.mul(0.45)).add(vec3(0, 0.45, 0)).normalize().toVar();
      const light = field.probes.find(positionWorld, normalWorldGeometry, true).onto(from).div(Math.PI).mul(2.2).toVar();
      light.addAssign(field.posts.tint.mul(field.posts.onto(positionWorld, normal, view).y).mul(field.burning.weight).mul(RIM.z));
      return light.mul(own).mul(edge).mul(RIM.y).mul(strength);
    })();
  }
  /** How much of its surroundings this place really sees, told by how much light the bake found here. */
  private closed(material: N): N {
    const maps = material.userData.baked;
    const grid = (): N => this.field.probes.open(positionWorld, normalWorldGeometry).clamp(0.08, 1);
    if (!maps) return grid();
    const own = luma(this.baked(maps)).add(1e-6).div(luma(this.field.around(positionWorld, normalWorldGeometry)).add(1e-6)).mul(1.25).clamp(0.08, 1);
    return material.userData.ground === true ? own : mix(grid(), own, this.known(material));
  }
  mirrored(material: N, direction: N, rough: N): N {
    if (material.userData.ownMirror === true) return vec3(0); // it works out its own (src/materials/ground.ts)
    const { field, contacts } = this;
    return Fn(() => {
      const seen = field.radiance(positionWorld, direction, rough).toVar();
      if (material.userData.hers !== true) seen.addAssign(field.lamps.flames(positionWorld, direction, rough));
      const open = this.closed(material).toVar(), facing = normalView.dot(positionViewDirection).clamp(0, 1);
      seen.mulAssign(facing.add(open).pow(rough.mul(-16).sub(1).exp2()).sub(1).add(open).clamp(0, 1)); // after Lagarde 2014
      if (material.userData.hers === true) seen.mulAssign(facing.oneMinus().pow(3).mul(1.4).add(0.25).mul(HERS).add(1)); // her edges most of all
      if (material.userData.hers !== true) seen.mulAssign(contacts.open(positionWorld).max(normalWorldGeometry.y.oneMinus().clamp(0, 1)));
      return seen;
    })();
  }
  node(): N { return new Answer(this) as unknown as N; }
}

class Answer extends (Node as N) {
  constructor(private readonly ambient: Ambient) { super('vec3'); }
  setup(builder: N): N {
    const { getUV, getTextureLevel } = builder.context, { material } = builder;
    const direction = getUV(this, builder), level = getTextureLevel(this);
    // three asks for irradiance with the constant 1, and multiplies the answer with pi.
    if ((level as N).isConstNode === true) return this.ambient.onto(material, normalWorld).div(Math.PI);
    return this.ambient.mirrored(material, direction, float(level).toVar());
  }
}
void vec2;
