// three walks through the whole scene for every pass: the mirrored picture, the picture, the late layer. Here the scene is walked once a picture,
// and every pass goes through the short list of what can be drawn.
import { type Camera, type Object3D, Vector4 } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { N } from '../materials/tsl';
import { NO_MIRROR } from './mirror';

export class Walk {
  private readonly things: N[] = [];
  private scene: Object3D | null = null;
  private readonly undo: () => void;
  on = true;
  /** What the mirrored picture does without. */
  left: ReadonlySet<Object3D> | null = null;
  /** How much each thing counts down there, and how many it may draw: every one costs 10 µs of the processor. */
  worth: ReadonlyMap<Object3D, number> | null = null;
  most = 104;
  private readonly seen: N[] = [];

  constructor(renderer: WebGPURenderer) {
    const pipeline = (renderer as N).drawingPipeline, { project } = pipeline;
    pipeline.project = (object: Object3D, camera: Camera, order: number, list: N, clipping: N) => {
      if (object !== this.scene) return project.call(pipeline, object, camera, order, list, clipping);
      this.push(pipeline, camera, order, list, clipping, renderer.sortObjects);
    };
    this.undo = () => { pipeline.project = project; };
  }
  /** From here to `end` nobody hides, shows, adds or moves anything in the scene. */
  begin(scene: Object3D): void {
    this.things.length = 0;
    this.scene = this.on && gather(scene, this.things) ? scene : null;
  }
  end(): void { this.scene = null; }
  dispose(): void { this.undo(); }

  /** What the mirror draws: all it sees, and if that is too much, without the least of it. */
  private below(pipeline: N, camera: Camera): N[] {
    const { seen, things, worth, most } = this;
    seen.length = 0;
    let n = 0;
    for (const o of things) {
      if (!o.layers.test(camera.layers)) continue;
      if (!o.isLight) {
        if (o.layers.isEnabled(NO_MIRROR) || (o.material as N)?.userData?.ground === true || this.left?.has(o) || pipeline.isCulled(o, camera)) continue; // the ground is the mirror
        n++;
      }
      seen.push(o);
    }
    for (; worth && n > most; n--) {
      let least = -1, w = Infinity;
      for (let i = 0; i < seen.length; i++) { const v = worth.get(seen[i]); if (v !== undefined && v < w) { w = v; least = i; } }
      if (least < 0) break;
      seen.splice(least, 1);
    }
    return seen;
  }

  /** The same as three does for each of them (`StandardDrawingPipeline.project`). */
  private push(pipeline: N, camera: Camera & N, order: number, list: N, clipping: N, sort: boolean): void {
    const below = camera.userData['mirror'] === true, things = below ? this.below(pipeline, camera) : this.things;
    for (let i = 0; i < things.length; i++) {
      const o = things[i];
      if (!o.layers.test(camera.layers)) continue;
      if (o.isLight) { list.pushLight(o); continue; }
      if (!below && pipeline.isCulled(o, camera)) continue;
      const { geometry, material } = o;
      if (sort) {
        if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
        at.copy(geometry.boundingSphere.center).applyMatrix4(o.matrixWorld).applyMatrix4(pipeline._projScreenMatrix);
      }
      if (Array.isArray(material)) {
        for (const group of geometry.groups) { const m = material[group.materialIndex]; if (m?.visible) pipeline.pushRenderItem(list, o, geometry, m, order, at.z, group, clipping); }
      } else if (material.visible) pipeline.pushRenderItem(list, o, geometry, material, order, at.z, null, clipping);
    }
  }
}
const at = new Vector4();

/** Everything visible that draws or shines. False when something is there that this short way does not know. */
export function gather(o: N, into: N[]): boolean {
  if (o.visible === false) return true;
  if (o.isLOD || o.isBundleGroup || o.isClippingGroup || o.isSprite || o.isLineLoop || (o.isGroup && o.renderOrder !== 0)) return false;
  if (o.isMesh || o.isLine || o.isPoints || o.isLight) into.push(o);
  const { children } = o;
  for (let i = 0; i < children.length; i++) if (!gather(children[i], into)) return false;
  return true;
}
