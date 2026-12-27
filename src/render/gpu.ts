// Small helpers for drawing full-screen steps.
import { HalfFloatType, LinearFilter, NearestFilter, type Texture } from 'three';
import { NodeMaterial, QuadMesh, RenderTarget, type WebGPURenderer } from 'three/webgpu';
import { type N, t } from '../materials/tsl';

const { Fn } = t;

/** A colour target without depth. */
export function plate(name: string, width: number, height: number, options: { nearest?: boolean; type?: number; format?: number } = {}): RenderTarget {
  const filter = options.nearest ? NearestFilter : LinearFilter;
  const target = new RenderTarget(Math.max(1, width), Math.max(1, height), {
    depthBuffer: false, generateMipmaps: false, minFilter: filter, magFilter: filter,
    type: (options.type ?? HalfFloatType) as typeof HalfFloatType, ...(options.format ? { format: options.format as never } : {}),
  });
  target.texture.name = name;
  return target;
}

/** One full-screen step: a shader that writes a target (null is the canvas). */
export class Step {
  readonly quad: QuadMesh;
  constructor(readonly name: string, output: N) {
    const material = new NodeMaterial();
    material.name = name;
    material.fragmentNode = output;
    material.depthTest = false;
    material.depthWrite = false;
    material.fog = false;
    this.quad = new QuadMesh(material);
    this.quad.name = name;
  }
  draw(renderer: WebGPURenderer, target: RenderTarget | null): void {
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
  dispose(): void {
    (this.quad.material as NodeMaterial).dispose();
  }
}

/** Reads one texel, no filter. */
export const fetch = (map: Texture | N, at: N): N => t['textureLoad'](map, at);

/** Interleaved gradient noise that changes every frame. 0..1, good under a temporal filter. */
export const grain = (pixel: N, frame: N, shift = 0): N =>
  t['fract'](t['fract'](pixel.xy.add(frame.mod(64).mul(5.588238).add(shift)).dot(t['vec2'](0.06711056, 0.00583715))).mul(52.9829189));

/** Three even random numbers for a pixel and a frame, without the stripes that a sine makes (Jarzynski and Olano 2020). */
export const dice = Fn(([pixel, turn]: [N, N]) => {
  const v = t['uvec3'](t['uint'](pixel.x), t['uint'](pixel.y), t['uint'](turn)).mul(t['uint'](1664525)).add(t['uint'](1013904223)).toVar();
  const stir = () => { v.x.addAssign(v.y.mul(v.z)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y)); };
  stir();
  v.assign(v.bitXor(v.shiftRight(t['uvec3'](16, 16, 16))));
  stir();
  return t['vec3'](v.shiftRight(t['uvec3'](8, 8, 8))).div(16777216);
});

/** Point `i` of `n` on a disc, evenly spread, turned by `turn` (radians). */
export function disc(i: number, n: number, turn: N): N {
  const r = Math.sqrt((i + 0.5) / n), a = i * 2.399963;
  const c = r * Math.cos(a), s = r * Math.sin(a);
  const cos = t['cos'](turn), sin = t['sin'](turn);
  return t['vec2'](cos.mul(c).sub(sin.mul(s)), cos.mul(s).add(sin.mul(c)));
}
