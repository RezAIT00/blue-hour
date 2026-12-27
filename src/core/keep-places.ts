import { InstancedBufferAttribute, type InstancedMesh, type Camera, type Object3D, type Vector3 } from 'three';
import type { WebGPURenderer } from 'three/webgpu';

/**
 * For motion vectors three remembers where the instance with number i was a picture ago. Whoever packs a list anew for every picture (tags, parked
 * cars near and far, lamps) gives the same number to another thing as soon as one drops out: all that come after it seem to have jumped to where
 * their neighbour stood, and the temporal filter and the motion blur smear every one of them, for one picture, again and again in a run.
 * So before a mesh is drawn each instance looks for its own place in the last picture. What finds none is new and has not moved.
 */

/** Metres that nothing goes in one picture: 18 m/s at 30 pictures a second. Tags hang 1 m apart. */
const REACH = 0.6;
/** What three has copied of the matrices, to remember them. Two copies when a mesh is drawn by two kinds of shader. */
const copies = new WeakMap<object, InstancedBufferAttribute[]>();
const counts = new WeakMap<object, number>();
let before = new Float32Array(0);

/** How many copies of these matrices are held. */
export const copiesOf = (matrices: object): number => copies.get(matrices)?.length ?? 0;

/**
 * Holds a copy for as long as three uses it. Things that come round again share the matrices of the first, and those stay for good: what is not
 * let go here piles up with every block. three throws a copy away with `dispose`, but where a mesh has too many buffers it writes to the same copy
 * again when the mesh comes back. Then it is held again.
 */
function hold(matrices: object, copy: InstancedBufferAttribute): void {
  const all = copies.get(matrices) ?? [];
  copies.set(matrices, all);
  all.push(copy);
  const gone = (): void => {
    copy.removeEventListener('dispose', gone);
    all.splice(all.indexOf(copy), 1);
    const plain = (value: number) => Object.defineProperty(copy, 'version', { value, writable: true, enumerable: true, configurable: true }), { version } = copy;
    Object.defineProperty(copy, 'version', { get: () => version, set: (v: number) => { plain(v); hold(matrices, copy); }, enumerable: true, configurable: true });
  };
  copy.addEventListener('dispose', gone);
}

/** three makes its copy with `clone` when it builds the shader. Nobody else in this game clones the matrices of a mesh. */
export function rememberCopies(): () => void {
  const proto = InstancedBufferAttribute.prototype, { clone } = proto;
  proto.clone = function (this: InstancedBufferAttribute) {
    const copy = clone.call(this) as InstancedBufferAttribute;
    if (this.itemSize === 16) hold(this, copy);
    return copy as never;
  };
  return () => { proto.clone = clone; };
}

/** `shift`: how far the origin has moved since the last picture. Gives back how many instances had another number, or are new. */
export function findPlaces(mesh: Pick<InstancedMesh, 'instanceMatrix' | 'count'>, shift: Vector3): number {
  const now = mesh.instanceMatrix, all = copies.get(now), { count } = mesh, had = Math.max(count, counts.get(now) ?? count);
  counts.set(now, count);
  if (!all) return 0;
  const a = now.array, far = shift.x !== 0 || shift.y !== 0 || shift.z !== 0;
  let changed = 0;
  for (const past of all) {
    if (past.version === now.version || past.count !== now.count) continue; // nothing was written since
    const b = past.array, near = (i: number, from: ArrayLike<number>, j: number, x: number, y: number, z: number): number => {
      const dx = a[i + 12]! - from[j + 12]! - x, dy = a[i + 13]! - from[j + 13]! - y, dz = a[i + 14]! - from[j + 14]! - z;
      return dx * dx + dy * dy + dz * dz;
    };
    let first = 0;
    while (first < count && near(first * 16, b, first * 16, 0, 0, 0) < REACH * REACH) first++;
    if (first === count) continue;
    const size = had * 16;
    if (before.length < size) before = new Float32Array(size);
    for (let k = 0; k < size; k++) before[k] = b[k]!;
    for (let i = first * 16; i < count * 16; i += 16) {
      let best = REACH * REACH, from = -1, along = false;
      for (let j = 0; j < size; j += 16) {
        const stayed = near(i, before, j, 0, 0, 0);
        if (stayed < best) { best = stayed; from = j; along = false; }
        // Told in the world itself: the origin has moved under it, and what is told of the last picture has to follow.
        const moved = far ? near(i, before, j, shift.x, shift.y, shift.z) : best;
        if (moved < best) { best = moved; from = j; along = true; }
      }
      if (from !== i || along) changed++;
      for (let k = 0; k < 16; k++) b[i + k] = from < 0 ? a[i + k]! : before[from + k]!;
      if (along) { b[i + 12]! += shift.x; b[i + 13]! += shift.y; b[i + 14]! += shift.z; }
    }
    past.version += 0.5; // to the card once more, and still older than the matrices of now
  }
  return changed;
}

type Draw = (object: Object3D, material: unknown, scene: object, camera: Camera, ...rest: unknown[]) => void;
/**
 * `found`: for how many pictures of whom it was needed. `look` does it for one thing, for those who draw without three's own way (`settled.ts`).
 */
export function keepPlaces(renderer: WebGPURenderer, shift: Vector3): { found: Map<string, number>; look(object: Object3D, camera: Camera): void } {
  const found = new Map<string, number>();
  rememberCopies();
  const r = renderer as unknown as { _renderObjectDirect: Draw; _nodes: { updateAfter(o: { camera: Camera }): void } }, draw = r._renderObjectDirect, { _nodes: nodes } = r, after = nodes.updateAfter.bind(nodes);
  const look = (object: Object3D, camera: Camera): void => {
    if ((object as InstancedMesh).isInstancedMesh && !camera.userData['mirror'] && findPlaces(object as InstancedMesh, shift)) found.set(object.name, (found.get(object.name) ?? 0) + 1);
  };
  r._renderObjectDirect = (object, material, scene, camera, ...rest) => {
    look(object, camera);
    draw.call(r, object, material, scene, camera, ...rest);
  };
  // The mirror is drawn first. If it told three "this picture is done", everything would stand still in the real one.
  nodes.updateAfter = (o) => { if (!o.camera.userData['mirror']) after(o); };
  return { found, look };
}
