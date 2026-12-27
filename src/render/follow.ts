// How far every pixel moved, drawn after the colour and not beside it. Only for WebGL2.
// Direct3D 11, which carries WebGL2 on Windows, first builds a shader for a single target. If the picture has two, the whole shader is built
// a second time at its first draw, while the page stands still: 0.6 to 0.8 s for each big material, 0.0 s with one target. So here the big
// shaders write colour only. What stands still gets its movement from its distance, and what moves by itself is drawn once more with a
// shader of a few lines.
import { type BufferGeometry, type Camera, type DepthTexture, DoubleSide, type InstancedMesh, Matrix4, type Object3D, type PerspectiveCamera, type RenderTarget, type Scene, Vector3 } from 'three';
import { NodeMaterial, type WebGPURenderer } from 'three/webgpu';
import { type N, t } from '../materials/tsl';
import { fetch, plate, Step } from './gpu';

const { vec2, vec3, vec4, ivec2, Fn, uniform, screenCoordinate, positionView, positionPrevious, mrt, Discard } = t;

/** What is hers carries this much more in the z of its movement: metres that nothing moves in one picture. The blur reads it, everybody else takes it off again. */
export const MARK = 32;
export const hers = (material: { name: string; userData?: Record<string, unknown> } | undefined): boolean => material?.userData?.['hers'] === true || (material?.name ?? '').startsWith('courier.');
/** Ground that lies in her shadow carries as much less. At ten metres a second a spot is dark for two pictures, and the filter, which looks back over a dozen, had wiped it away: she ran on nothing. */
export const shadowed = (z: N): N => t['step'](z, -MARK / 2);
export const unmarked = (z: N): N => z.sub(t['step'](MARK / 2, z).mul(MARK)).add(shadowed(z).mul(MARK));

/** Where a thing is and was, told from the start of the run, so that a new origin of the world is no movement. */
interface Seen { at: Float64Array; was: Float64Array; version: number; count: number; rest: number }

export class Follow {
  readonly target: RenderTarget;
  private readonly still: Step;
  private readonly material = new NodeMaterial();
  private readonly output: N;
  /** From the camera of now to the last picture. */
  private readonly back: N = uniform(new Matrix4());
  /** The world of now to the last picture, and where the thing being drawn stood then. */
  private readonly past: N = uniform(new Matrix4());
  private readonly stood: N;
  /** MARK for what is hers, 0 for the rest. */
  private readonly mark: N = uniform(0).onObjectUpdate(({ object }: { object: Object3D & N }) => (hers([object.material].flat()[0]) ? MARK : 0));
  private readonly seen = new WeakMap<Object3D, Seen>();
  private readonly origin = new Vector3();
  private count = 0;

  constructor(depth: DepthTexture, distance: (raw: N) => N, jitter: N, size: N, lens: N) {
    this.target = plate('movement', 1, 1, { nearest: true });
    this.still = new Step('movement of the camera', Fn(() => {
      const texel = ivec2(screenCoordinate.xy).toVar(), z = distance(fetch(depth, texel).r).toVar();
      const uv = screenCoordinate.xy.floor().add(0.5).add(jitter).div(size).toVar();
      const now = vec2(uv.x.mul(2).sub(1), uv.y.mul(-2).add(1)).toVar();
      const was = this.back.mul(vec4(vec3(now.mul(lens.zw), -1).mul(z), 1)).toVar();
      return vec4(now.sub(was.xy.div(was.w)), was.w.sub(z), 1);
    })());
    const matrix = new Matrix4();
    this.stood = uniform(matrix).onObjectUpdate(({ object }: { object: Object3D }) => {
      const e = matrix.elements, was = this.seen.get(object)?.was ?? object.matrixWorld.elements, { x, y, z } = this.origin;
      for (let i = 0; i < 16; i++) e[i] = was[i]!;
      if (this.seen.has(object)) { e[12]! += x; e[13]! += y; e[14]! += z; }
      return matrix;
    });
    this.material.name = 'movement';
    this.material.fog = false;
    this.material.side = DoubleSide;
    this.output = mrt({
      velocity: Fn(() => {
        // The picture's own depth decides what is in front, so holes in leaves and hair need no care here.
        const z = positionView.z.negate().toVar(), there = distance(fetch(depth, ivec2(screenCoordinate.xy)).r);
        Discard(z.sub(there).abs().greaterThan(z.mul(0.004).add(0.01)));
        const now = positionView.xy.div(z).div(lens.zw);
        const was = this.past.mul(this.stood).mul(vec4(positionPrevious, 1)).toVar();
        return vec4(now.sub(was.xy.div(was.w)), was.w.sub(z).add(this.mark), 1);
      })(),
    });
  }

  draw(renderer: WebGPURenderer, scene: Scene, camera: PerspectiveCamera, past: Matrix4, origin: Vector3, all: boolean): void {
    const r = renderer as WebGPURenderer & N, s = scene as Scene & N;
    this.count++;
    this.origin.copy(origin);
    (this.past.value as Matrix4).copy(past);
    (this.back.value as Matrix4).multiplyMatrices(past, camera.matrixWorld);
    this.still.draw(renderer, this.target);
    const auto = r.autoClear, plain = r.getRenderObjectFunction();
    const { overrideMaterial, fogNode, environmentNode } = s;
    r.autoClear = false;
    s.overrideMaterial = this.material;
    s.fogNode = s.environmentNode = null;
    r.setMRT(this.output);
    r.setRenderObjectFunction((object: Object3D, where: Scene, eye: Camera, shape: BufferGeometry, material: N, ...rest: unknown[]) => {
      if (material.transparent || material.depthWrite === false || material.vertexNode || material.mrtNode) return;
      if (this.moves(object, material) || all) r.renderObject(object, where, eye, shape, material, ...rest); // it puts my material in place of this one
    });
    r.render(scene, camera);
    r.setRenderObjectFunction(plain);
    r.setMRT(null);
    r.autoClear = auto;
    Object.assign(s, { overrideMaterial, fogNode, environmentNode });
  }

  /** Whether a thing moves by itself. */
  private moves(object: Object3D, material: N): boolean {
    const o = object as InstancedMesh & N, e = object.matrixWorld.elements, { origin, count } = this;
    const version = o.isInstancedMesh ? o.instanceMatrix.version : 0;
    let s = this.seen.get(object);
    if (!s) this.seen.set(object, (s = { at: new Float64Array(16), was: new Float64Array(16), version, count: -1, rest: 2 }));
    if (s.count !== count) { // a thing with two materials comes twice
      const known = s.count === count - 1;
      let same = !known || version === s.version;
      for (let i = 0; i < 16; i++) {
        const v = i === 12 ? e[12]! - origin.x : i === 13 ? e[13]! - origin.y : i === 14 ? e[14]! - origin.z : e[i]!;
        s.was[i] = known ? s.at[i]! : v;
        if (Math.abs(v - s.was[i]!) > 1e-5) same = false;
        s.at[i] = v;
      }
      s.version = version;
      s.count = count;
      s.rest = same ? s.rest + 1 : 0; // three learns only by drawing where instances came to rest, so one picture more
    }
    return o.isSkinnedMesh === true || o.morphTargetInfluences !== undefined || Boolean(material.positionNode) || s.rest < 2;
  }

  dispose(): void {
    this.still.dispose();
    this.material.dispose();
    this.target.dispose();
  }
}
