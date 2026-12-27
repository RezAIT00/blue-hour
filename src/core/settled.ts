/**
 * The short way for what stands still. Before each draw three looks up the object, compares its shape, runs every node that writes a number,
 * compares the numbers with those on the card, and asks whether the pipeline is still the right one: 13 microseconds on a fast processor, for
 * every object, in every pass, in every picture. Nearly everything in a street stands still. What has not changed for some pictures goes to the
 * card at once from here on.
 *
 * Nobody has to say that a thing stands still. Before every draw its place, shape, buffers, textures and material are compared. What cannot be
 * seen from outside is a number of its own that somebody changes (a `uniform` that is not in `renderGroup`) or another texture in its shader: for that every thing takes the long
 * way once in `LOOK` pictures, and if a number has changed, everything of that material takes the long way until it is quiet again.
 *
 * Instanced things whose places are written anew (loads on their cranes, lamps, tags) keep everything else: their buffers go to the card, and the
 * draw takes the short way all the same.
 * `userData.lively = true` on an object or a material keeps it on the long way for good.
 */
import { type BufferAttribute, type BufferGeometry, type Camera, CustomBlending, type Material, type Mesh, Object3D } from 'three';
import type { WebGPURenderer } from 'three/webgpu';

const QUIET = 4; // pictures without a change before the short way. Motion vectors need two
const LOOK = 16;
/** What has changed since the thing was drawn last: nothing, only what stands in its buffers, or something else. */
const NOTHING = 0, BUFFERS = 1, MORE = 2;
const STRIKES = 4; // after so many surprises a material stays on the long way

interface Texture { version: number }
interface Bound { name?: string; isSampledTexture?: boolean; isSampler?: boolean; isStorageBuffer?: boolean; attribute?: { version: number }; texture: Texture; version: number; generation?: number | null; groupNode?: { shared?: boolean } }
interface BindGroup { bindings: Bound[] }
interface UpdateNode { getUpdateBeforeType(): string; getUpdateAfterType(): string }
interface Built { updateBeforeNodes: UpdateNode[]; updateAfterNodes: UpdateNode[] }
interface DrawParameters { vertexCount: number; firstVertex: number; instanceCount: number }
interface Drawn {
  object: Object3D; material: Material; camera: Camera; drawRange: unknown; version: number; attributes: object | null; pipeline: object; onDispose: (() => void) | null;
  getNodeBuilderState(): Built; getBindings(): BindGroup[]; getVertexBuffers(): Array<{ version: number }>; getIndex(): BufferAttribute | null; getDrawParameters(): DrawParameters | null;
}
interface Pass { currentPass?: GPURenderPassEncoder; currentSets: { pipeline: unknown; bindingGroups: unknown[]; index: unknown; attributes: Record<number, unknown> } }
interface OnCard { buffer?: GPUBuffer; group?: GPUBindGroup; pipeline?: GPURenderPipeline }
type Draw = (object: Object3D, material: Material, scene: object, camera: Camera, lights: object, group: unknown, clipping: unknown, passId?: string | null) => void;
interface Inside {
  _renderObjectDirect: Draw; _currentRenderBundle: object | null; _currentSourceMaterial: object | null; _currentRenderContext: object;
  _nodes: { nodeFrame: { renderId: number }; needsRefresh(o: Drawn): number; updateBefore(o: Drawn): void; updateForRender(o: Drawn): void; updateAfter(o: Drawn): void };
  _textures: { updateTexture(t: Texture): number };
  _geometries: { updateForRender(o: Drawn): void };
  _bindings: { updateSharedForRender(o: Drawn): void }; _pipelines: { isReady(o: Drawn): boolean };
  backend: { device?: GPUDevice; get(o: object): object; draw(o: Drawn, info: object): void; updateBinding(b: Bound): void; updateBindings(g: BindGroup, ...rest: unknown[]): void };
  info: { update(o: Object3D, count: number, instances: number): void };
}

/** All things of one material are surprised together. */
interface Mark { stirred: number; strikes: number; name: string }
/** What all things of one shader share: when its numbers were written last, and whether it has work to do before or after a pass. */
interface Shared { render: number; before: boolean; after: boolean }
interface Kept {
  o: Drawn; context: object; material: Material; side: string | null; lights: object; never: boolean; gone: boolean; quiet: number; last: string; turn: number; stirred: number; epoch: number; mark: Mark;
  shared: Shared;
  /** After it three copies all its places, for the motion vectors of the next picture. */
  copied: boolean;
  places: BufferAttribute | undefined;
  geometry: BufferGeometry; index: BufferAttribute | null; attributes: object | null; version: number; matrix: Float64Array; count: number | undefined;
  buffers: Array<{ version: number }>; versions: number; textures: Bound[]; stores: Array<{ version: number }>; stored: number;
  pass: Pass; pipeline: OnCard; groups: OnCard[]; vertex: OnCard[]; indexOnCard: OnCard | null; format: GPUIndexFormat;
}

const before = Object3D.prototype.onBeforeRender, after = Object3D.prototype.onAfterRender;

export class Settled {
  /** Set by the engine around the light's `draw`. */
  drawing = false;
  on = true;
  /** Draws of the last picture: the short way, of them first of their shader in a pass, the long way. */
  readonly last = { short: 0, first: 0, long: 0 };
  private readonly now = { short: 0, first: 0, long: 0 };
  private readonly kept = new WeakMap<Object3D, Kept[]>();
  private readonly marks = new Map<Material, Mark>();
  private readonly shaders = new WeakMap<object, Shared>();
  private readonly textures: Inside['_textures'];
  /** A tool puts a map here and gets every reason for the long way, with how often it was taken for it. */
  why: Map<string, number> | null = null;
  private culprit = '';
  private readonly wasIn = new WeakMap<object, Float32Array>();
  private picture = 0;
  private turns = 0;
  private epoch = 0;
  private changed = false;
  private seen: Drawn | null = null;

  /** `look`: what has to be done with the places of an instanced thing before they go to the card (`keepPlaces`). */
  constructor(renderer: WebGPURenderer, look?: (object: Object3D, camera: Camera) => void) {
    const r = renderer as unknown as Inside, { _nodes: nodes, _bindings: bindings, backend, info } = r;
    this.textures = r._textures;
    const long = r._renderObjectDirect.bind(r) as Draw, { draw } = backend, onCard = Boolean(backend.device);
    const needsRefresh = nodes.needsRefresh.bind(nodes), updateBinding = backend.updateBinding.bind(backend), updateBindings = backend.updateBindings.bind(backend);
    nodes.needsRefresh = (o) => { this.seen = o; return needsRefresh(o); };
    backend.updateBinding = (b) => { if (b.groupNode?.shared !== true) { this.changed = true; if (this.why) this.blame(b); } updateBinding(b); };
    backend.updateBindings = (g, ...rest) => { this.changed = true; this.culprit = 'another texture or buffer'; updateBindings(g, ...rest); };

    r._renderObjectDirect = (object, material, scene, camera, lights, group, clipping, passId) => {
      if (!this.drawing || !this.on || group || r._currentRenderBundle !== null || r._currentSourceMaterial !== null) { long(object, material, scene, camera, lights, group, clipping, passId); return; }
      const context = r._currentRenderContext, id = nodes.nodeFrame.renderId;
      const side = passId ?? null; // see-through things with two sides are drawn twice
      let k = this.find(object, material, context, side);
      const now = k !== null && k.quiet >= QUIET && (this.picture + k.turn) % LOOK !== 0 && k.lights === lights ? this.changedIn(k, object) : MORE;
      if (k !== null && now !== MORE) {
        const { o } = k;
        o.camera = camera;
        o.drawRange = k.geometry.drawRange;
        this.now.short++;
        if (now === BUFFERS) {
          look?.(object, camera);
          r._geometries.updateForRender(o);
          if (k.copied) nodes.updateAfter(o); // what goes to the card has been taken over already
          this.note(k, object);
        }
        if (k.shared.render !== id) {
          k.shared.render = id;
          this.now.first++;
          if (k.shared.before) nodes.updateBefore(o);
          nodes.updateForRender(o);
          bindings.updateSharedForRender(o);
          if (k.shared.after) nodes.updateAfter(o);
        }
        // A tool that counts the draws hangs itself onto `draw`. WebGL has no lists of its own.
        if (onCard && backend.draw === draw && k.pass.currentPass) send(k, info);
        else backend.draw(o, info);
        return;
      }
      if (this.why) this.tell(k, object, material, lights);
      if (k?.never) { this.now.long++; long(object, material, scene, camera, lights, group, clipping, passId); return; }
      this.changed = false;
      this.seen = null;
      long(object, material, scene, camera, lights, group, clipping, passId);
      this.now.long++;
      const o = this.seen as Drawn | null;
      if (o === null || o.object !== object || !r._pipelines.isReady(o)) return;
      if (k === null || k.o !== o || k.gone || k.epoch !== this.epoch || k.lights !== lights) k = this.keep(r, o, object, material, context, lights, side);
      if (k.never) return;
      k.shared.render = id;
      const then = this.changedIn(k, object);
      if (then === BUFFERS) this.note(k, object);
      if (then === MORE) { this.remember(r, k, object); k.quiet = 0; }
      else if (this.changed) {
        if (k.quiet >= QUIET) { k.mark.strikes++; k.stirred = ++k.mark.stirred; if (k.mark.strikes >= STRIKES) k.never = true; }
        k.quiet = 0;
      } else k.quiet++;
      if (this.why && this.changed) k.last = this.culprit;
    };
  }

  /** Before the first pass of a picture. */
  begin(): void {
    this.picture++;
    Object.assign(this.last, this.now);
    this.now.short = this.now.first = this.now.long = 0;
    this.drawing = true;
  }
  /** Everything takes the long way again for some pictures: new size, new tier. */
  reset(): void { this.epoch++; }
  /** Materials whose own numbers change though the things stand still. Their `uniform` belongs into `renderGroup`. */
  get lively(): string[] { return [...this.marks.values()].filter((m) => m.strikes > 0).map((m) => `${m.name} ${m.strikes}`); }

  private tell(k: Kept | null, o: Object3D, m: Material, lights: object): void {
    const at = k && k.o.object.matrixWorld.elements, moved = k && at!.some((v, i) => v !== k.matrix[i]);
    const reason = !k ? 'new' : k.never ? (k.mark.strikes >= STRIKES ? 'too many surprises' : `never: ${unable(o, m, k.o.getNodeBuilderState())}`) : moved ? 'moves' : k.lights !== lights ? 'other lights' : this.changedIn(k, o) === MORE ? `other ${this.differs(k, o)}`
      : (this.picture + k.turn) % LOOK === 0 ? 'its turn' : `not quiet yet, last: ${k.last || 'nothing'}`;
    const key = `${m.name || o.name || o.type}: ${reason}`;
    this.why!.set(key, (this.why!.get(key) ?? 0) + 1);
  }
  private differs(k: Kept, o: Object3D): string {
    const thing = o as Mesh, off = k.textures.find((b) => b.version !== b.texture.version);
    return k.gone ? 'object on the card' : k.epoch !== this.epoch ? 'size' : k.stirred !== k.mark.stirred ? 'surprise of its material' : thing.geometry !== k.geometry || thing.geometry.index !== k.index ? 'shape' : k.o.attributes !== k.attributes ? 'attributes'
      : k.version !== k.material.version || k.o.version !== k.version ? 'material version' : off ? `texture ${(off.texture as Texture & { name?: string }).name || off.name} ${off.generation} ${this.textures.updateTexture(off.texture)}` : `buffer ${thing.geometry.name} ${k.buffers.length} ${k.stores.length}`;
  }
  /** Which number has changed? */
  private blame(b: Bound & { buffer?: Float32Array; uniforms?: Array<{ offset: number; itemSize: number; nodeUniform?: { node?: { name?: string; type?: string } }; name?: string }> }): void {
    const { buffer, uniforms } = b;
    this.culprit = b.name ?? 'buffer';
    if (!buffer || !uniforms) return;
    const was = this.wasIn.get(b);
    if (was) this.culprit = uniforms.filter((u) => { for (let i = u.offset; i < u.offset + u.itemSize; i++) if (buffer[i] !== was[i]) return true; return false; }).map((u) => `${u.name ?? ''} ${u.nodeUniform?.node?.name ?? ''} ${u.nodeUniform?.node?.type ?? ''} ${Array.from(was.slice(u.offset, u.offset + u.itemSize), (v) => v.toFixed(3)).join(' ').slice(0, 80)} -> ${Array.from(buffer.slice(u.offset, u.offset + u.itemSize), (v) => v.toFixed(3)).join(' ').slice(0, 80)}`.trim()).join(' + ') || 'the same again';
    this.wasIn.set(b, buffer.slice(0));
  }

  private find(object: Object3D, material: Material, context: object, side: string | null): Kept | null {
    const list = this.kept.get(object);
    if (list !== undefined) for (let i = 0; i < list.length; i++) { const k = list[i]!; if (k.context === context && k.material === material && k.side === side) return k; }
    return null;
  }

  private keep(r: Inside, o: Drawn, object: Object3D, material: Material, context: object, lights: object, side: string | null): Kept {
    let mark = this.marks.get(material);
    if (!mark) {
      this.marks.set(material, mark = { stirred: 0, strikes: 0, name: material.name || material.type });
      material.addEventListener('dispose', () => this.marks.delete(material));
    }
    const built = o.getNodeBuilderState();
    let shared = this.shaders.get(built);
    if (!shared) this.shaders.set(built, shared = { render: -1, before: built.updateBeforeNodes.some((n) => n.getUpdateBeforeType() !== 'object'), after: built.updateAfterNodes.some((n) => n.getUpdateAfterType() !== 'object') });
    const k: Kept = {
      o, context, material, side, lights, mark, shared, never: unable(object, material, built) !== '' || mark.strikes >= STRIKES, copied: built.updateAfterNodes.some((n) => n.getUpdateAfterType() === 'object'), places: undefined, gone: false, quiet: 0, last: '', turn: this.turns++, stirred: 0, epoch: this.epoch,
      geometry: (object as Mesh).geometry, index: null, attributes: null, version: 0, matrix: new Float64Array(16), count: 0, buffers: [], versions: 0, textures: [], stores: [], stored: 0,
      pass: r.backend.get(context) as Pass, pipeline: {}, groups: [], vertex: [], indexOnCard: null, format: 'uint16',
    };
    const { onDispose } = o;
    o.onDispose = () => { k.gone = true; onDispose?.(); };
    if (!k.never) this.remember(r, k, object);
    const list = (this.kept.get(object) ?? []).filter((other) => !other.gone && other.o !== o && !(other.context === context && other.material === material && other.side === side));
    list.push(k);
    this.kept.set(object, list);
    return k;
  }

  /** What has changed that can be seen from outside? */
  private changedIn(k: Kept, object: Object3D): number {
    const { o, geometry, matrix, buffers, textures, stores } = k, thing = object as Mesh & { count?: number; instanceMatrix?: BufferAttribute };
    if (k.gone || k.epoch !== this.epoch || k.stirred !== k.mark.stirred || thing.geometry !== geometry || geometry.index !== k.index || thing.instanceMatrix !== k.places || o.attributes !== k.attributes || k.version !== k.material.version || o.version !== k.version) return MORE;
    const { elements } = object.matrixWorld;
    for (let i = 0; i < 16; i++) if (elements[i] !== matrix[i]) return MORE;
    let sum = 0;
    for (let i = 0; i < stores.length; i++) sum += stores[i]!.version;
    if (sum !== k.stored) return MORE;
    for (let i = 0; i < textures.length; i++) {
      const b = textures[i]!;
      // Not asked: does the shader's node point to this texture? Things with one shader share the node, and it points to the one drawn last.
      if (b.version === b.texture.version) continue;
      // A picture that is written anew (the table of the lamps, every time) keeps its place on the card, and then nothing has to be bound again.
      if (this.textures.updateTexture(b.texture) !== b.generation) return MORE;
      b.version = b.texture.version;
    }
    sum = 0;
    for (let i = 0; i < buffers.length; i++) sum += buffers[i]!.version;
    return sum !== k.versions || thing.count !== k.count ? BUFFERS : NOTHING;
  }
  /** What stands in the buffers of `k` is on the card now. */
  private note(k: Kept, object: Object3D): void {
    let sum = 0;
    for (const b of k.buffers) sum += b.version;
    k.versions = sum;
    k.count = (object as Mesh & { count?: number }).count;
  }

  private remember(r: Inside, k: Kept, object: Object3D): void {
    const { o } = k, { backend } = r, thing = object as Mesh & { instanceMatrix?: BufferAttribute };
    k.geometry = thing.geometry;
    k.index = thing.geometry.index;
    k.version = k.material.version;
    k.epoch = this.epoch;
    k.stirred = k.mark.stirred;
    k.matrix.set(object.matrixWorld.elements);
    k.places = thing.instanceMatrix;
    const groups = o.getBindings(), all = groups.flatMap((g) => g.bindings);
    k.buffers = o.getVertexBuffers();
    k.attributes = o.attributes;
    this.note(k, object);
    k.textures = all.filter((b) => b.isSampledTexture);
    k.stores = all.filter((b) => b.isStorageBuffer).map((b) => b.attribute!);
    k.stored = k.stores.reduce((sum, a) => sum + a.version, 0);
    // three's own notes, not what stands in them: a group of bindings may be made anew while its note stays the same.
    k.pipeline = backend.get(o.pipeline) as OnCard;
    k.groups = groups.map((g) => backend.get(g) as OnCard);
    k.vertex = k.buffers.map((b) => backend.get(b) as OnCard);
    const index = o.getIndex();
    k.indexOnCard = index && (backend.get(index) as OnCard);
    k.format = index?.array instanceof Uint16Array ? 'uint16' : 'uint32';
  }
}

/** `_draw` of three's WebGPU backend for a mesh without anything special. `currentSets` is shared with it. */
function send(k: Kept, info: Inside['info']): void {
  const p = k.o.getDrawParameters();
  if (p === null) return;
  const { groups, vertex, buffers } = k, pass = k.pass.currentPass!, sets = k.pass.currentSets, pipeline = k.pipeline.pipeline!;
  if (sets.pipeline !== pipeline) { pass.setPipeline(pipeline); sets.pipeline = pipeline; }
  for (let i = 0; i < groups.length; i++) {
    const { group } = groups[i]!;
    if (sets.bindingGroups[i] !== group) { pass.setBindGroup(i, group!); sets.bindingGroups[i] = group; }
  }
  if (k.indexOnCard !== null && sets.index !== k.index) { pass.setIndexBuffer(k.indexOnCard.buffer!, k.format); sets.index = k.index; }
  for (let i = 0; i < vertex.length; i++) {
    if (sets.attributes[i] !== buffers[i]) { pass.setVertexBuffer(i, vertex[i]!.buffer!); sets.attributes[i] = buffers[i]; }
  }
  if (k.indexOnCard !== null) pass.drawIndexed(p.vertexCount, p.instanceCount, p.firstVertex, 0, 0);
  else pass.draw(p.vertexCount, p.instanceCount, p.firstVertex, 0);
  info.update(k.o.object, p.vertexCount, p.instanceCount);
}

/** Empty when it may take the short way. */
function unable(o: Object3D, m: Material, built: Built): string {
  const thing = o as Mesh & { isSkinnedMesh?: boolean; isBatchedMesh?: boolean; isQuadMesh?: boolean; occlusionTest?: boolean };
  if (thing.isMesh !== true || thing.isSkinnedMesh || thing.isBatchedMesh || thing.isQuadMesh || thing.occlusionTest || thing.morphTargetInfluences?.length) return 'kind of object';
  if ((thing.geometry as BufferGeometry & { indirect?: unknown }).indirect) return 'counted on the card';
  // Only a blend with a constant colour needs one more word to the card.
  if (m.stencilWrite || (m.blending === CustomBlending && [m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha].some((f) => f !== null && f >= 211)) || (m as { wireframe?: boolean }).wireframe) return 'blending';
  if (o.onBeforeRender !== before || o.onAfterRender !== after) return 'onBeforeRender';
  if (o.userData['lively'] === true || m.userData['lively'] === true) return 'lively';
  // After each instanced thing three copies all its places, for the motion vectors of the next picture. They are the same while `instanceMatrix` rests.
  const rest = (o as { isInstancedMesh?: boolean }).isInstancedMesh === true ? 1 : 0;
  if (built.updateBeforeNodes.some((n) => n.getUpdateBeforeType() === 'object') || built.updateAfterNodes.filter((n) => n.getUpdateAfterType() === 'object').length > rest) return 'a node that works before or after each object';
  return '';
}
