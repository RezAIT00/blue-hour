/**
 * The few places where the engine reaches into three 0.188.0, all in one file. The version is pinned, and the self-test
 * (parts `stream` and `shaders`) fails when one of these stops working.
 */
import { type BufferGeometry, type Camera, Matrix4, Object3D, type Texture, type Vector3 } from 'three';
import { VelocityNode, type WebGPURenderer } from 'three/webgpu';

interface TextureState { version: number; generation: number }
export interface GpuTextureState { texture?: GPUTexture; textureDescriptorGPU?: unknown; format?: GPUTextureFormat; version?: number }
interface SamplerBinding { texture: Texture }
interface Counted { usedTimes: number }
interface RenderObject {
  object: Object3D; scene: object; camera: Camera; material: { name: string; type: string }; context: { id: number };
  getDrawParameters(): { vertexCount: number; instanceCount: number } | null;
  getIndirect(): object | null;
}
interface VertexData { version: number; isInterleavedBuffer?: boolean; isInstancedInterleavedBuffer?: boolean }
interface Shared { bindings: Array<{ isStorageBuffer?: boolean; store?: boolean; setVisibility(stages: number): void }> }
interface Inside {
  _bindings: { getSharedBindGroup(group: Shared, context?: unknown): unknown };
  _attributes: { get(a: object): { version?: number }; update(a: VertexData, type: number): void };
  _textures: { get(t: Texture): TextureState };
  _pipelines: { getForRender(o: RenderObject, promises?: unknown): unknown; _releasePipeline(p: unknown): void; _releaseProgram(p: unknown): void; caches: Map<string, unknown> };
  _nodes: { get(o: object): { nodeBuilderState?: Counted }; delete(o: object): unknown; nodeBuilderCache: Map<unknown, unknown>; nodeFrame: { time: number } };
  backend: { resolveTimestamps(): void; device?: GPUDevice; get(o: object): GpuTextureState; textureUtils?: { updateSampler(b: SamplerBinding): string }; draw(o: RenderObject, info: unknown): void };
  info: { updateTexture(t: Texture, size: { width: number; height: number; depth: number; levels: number }): void };
}
const inside = (renderer: WebGPURenderer) => renderer as unknown as Inside;

export const gpuDevice = (renderer: WebGPURenderer): GPUDevice | null => inside(renderer).backend.device ?? null;
export const gpuTexture = (renderer: WebGPURenderer, t: Texture): GpuTextureState => inside(renderer).backend.get(t);
/** three reads measured times back only when the next frame begins. After the last frame somebody has to ask. */
export const readTimers = (renderer: WebGPURenderer): void => inside(renderer).backend.resolveTimestamps();
export const setShaderTime = (renderer: WebGPURenderer, seconds: number): void => { inside(renderer)._nodes.nodeFrame.time = seconds; };

export interface BufferWrite { buffer: GPUBuffer; at: number; bytes: Uint8Array }
const VERTEX = 1, INDEX = 2; // AttributeType
/**
 * Makes room on the card for the corners of a geometry, as three does at its first picture, and gives back what still has to be written there.
 * Empty when three knows them already. Do not draw the geometry before everything is written.
 */
export function roomForGeometry(renderer: WebGPURenderer, geometry: BufferGeometry): BufferWrite[] {
  const { _attributes: attributes, backend: { device } } = inside(renderer), writes: BufferWrite[] = [];
  if (!device) return writes;
  const { queue } = device, write = queue.writeBuffer;
  queue.writeBuffer = ((buffer: GPUBuffer, at: number, data: ArrayBufferView | ArrayBuffer, from = 0, size?: number) => {
    const each = (data as Uint8Array).BYTES_PER_ELEMENT ?? 1, whole = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
    writes.push({ buffer, at, bytes: whole.subarray(from * each, size === undefined ? undefined : (from + size) * each).slice(0) });
  }) as typeof queue.writeBuffer;
  try {
    for (const a of Object.values(geometry.attributes)) if (attributes.get(a).version === undefined) attributes.update(a as unknown as VertexData, VERTEX);
    if (geometry.index && attributes.get(geometry.index).version === undefined) attributes.update(geometry.index as unknown as VertexData, INDEX);
  } finally {
    queue.writeBuffer = write;
  }
  return writes;
}

/** Makes every material that uses this texture bind it again, without uploading it again. */
export function rebind(renderer: WebGPURenderer, t: Texture): void {
  (t as { version: number }).version++; // needsUpdate would also mark the picture as changed
  const state = inside(renderer)._textures.get(t);
  state.version = state.generation = t.version;
  inside(renderer).backend.get(t).version = t.version;
}

/** Exchanges what two textures hold on the graphics card. */
export function swapGpu(renderer: WebGPURenderer, a: Texture, b: Texture): void {
  const x = gpuTexture(renderer, a), y = gpuTexture(renderer, b);
  if (!x.texture || !y.texture) throw new Error('texture is not on the graphics card');
  for (const key of ['texture', 'textureDescriptorGPU', 'format'] as const) {
    const kept = x[key];
    x[key] = y[key] as never;
    y[key] = kept as never;
  }
  for (const [t, state] of [[a, x], [b, y]] as const) {
    for (const key of Object.keys(state)) if (key.startsWith('view-')) delete (state as Record<string, unknown>)[key];
    const { width, height, mipLevelCount } = state.texture!;
    inside(renderer).info.updateTexture(t, { width, height, depth: 1, levels: mipLevelCount });
    rebind(renderer, t);
  }
}

/** Lets a texture hide its sharpest levels: `level(texture)` is the smallest mipmap that may be read, with fractions. */
export function clampSharpness(renderer: WebGPURenderer, level: (t: Texture) => number): void {
  const { device, textureUtils } = inside(renderer).backend;
  if (!device || !textureUtils) return;
  let now = 0;
  const update = textureUtils.updateSampler.bind(textureUtils);
  textureUtils.updateSampler = (binding) => {
    const { texture } = binding;
    now = level(texture);
    if (now === 0) return update(binding);
    // Samplers are shared by their settings. This gives each clamp a sampler of its own.
    const { anisotropy } = texture;
    texture.anisotropy = anisotropy + now / 100;
    try {
      return update(binding);
    } finally {
      texture.anisotropy = anisotropy;
      now = 0;
    }
  };
  const create = device.createSampler.bind(device);
  device.createSampler = (d) => create(d && now > 0 ? { ...d, lodMinClamp: now, maxAnisotropy: Math.floor(d.maxAnisotropy ?? 1) } : d);
}

/**
 * three forgets a shader when the last object that uses it leaves, and builds it again when the next one arrives, in the middle
 * of a run. The game has a limited number of materials, so it keeps them all.
 */
export function keepShaders(renderer: WebGPURenderer): void {
  const { _pipelines: pipelines, _nodes: nodes } = inside(renderer);
  pipelines._releasePipeline = () => {};
  pipelines._releaseProgram = () => {};
  const forget = nodes.delete.bind(nodes);
  nodes.delete = (object) => {
    const state = (object as { isRenderObject?: boolean }).isRenderObject ? nodes.get(object).nodeBuilderState : undefined;
    if (state?.usedTimes === 1) state.usedTimes = 2;
    return forget(object);
  };
}
/**
 * three uploads a whole vertex buffer again for every pass of every frame when its usage is `DynamicDrawUsage`, changed or not.
 * That was a quarter of the time it takes to draw. Now a buffer goes up when somebody sets `needsUpdate`, and once.
 * Left alone: the buffers `dynamicBufferAttribute()` makes by itself, because nobody can set `needsUpdate` on those.
 */
export function uploadOnlyChanges(renderer: WebGPURenderer): void {
  const attributes = inside(renderer)._attributes;
  const update = attributes.update.bind(attributes);
  attributes.update = (a, type) => {
    const { version } = attributes.get(a);
    if (version === undefined || version < a.version || (a.isInterleavedBuffer && !a.isInstancedInterleavedBuffer)) update(a, type);
  };
}
const back = new Matrix4();
/**
 * For motion vectors three remembers where every object was one picture ago. When the origin of the world moves, that place is
 * still told from the old origin. That is right for what moved along with the world, because the old camera is told from there too.
 * It is wrong for what did not: water whose shader works in world space, her bones, and everything drawn for the first time. They
 * would be smeared over the picture for one frame. `shift` is how far the origin has moved since the last picture.
 * What was hidden for a while comes back with the place where it was drawn last, however long ago and from whatever origin: an ivy
 * whose group of leaves had not been drawn since the shift was smeared for its first picture. Nothing goes that far in one picture.
 */
export function rememberAcrossShifts(shift: Vector3): void {
  const node = VelocityNode.prototype as unknown as { update(this: { previousModelWorldMatrix: { value: Matrix4 } }, frame: { object: Object3D }): void };
  const { update } = node;
  node.update = function (frame) {
    update.call(this, frame);
    const past = this.previousModelWorldMatrix.value, now = frame.object.matrixWorld;
    if ((shift.x !== 0 || shift.y !== 0 || shift.z !== 0) && !movedAlong(past, now, shift)) past.premultiply(back.makeTranslation(-shift.x, -shift.y, -shift.z));
    if (outOfDate(past, now, shift)) past.multiplyMatrices(back.makeTranslation(-shift.x, -shift.y, -shift.z), now);
  };
}
/** Metres that nothing goes by itself from one picture to the next. The origin moves by at least 40 (SHIFT_GRID). */
const LEAP = 20;
/** Is `past` not where it was a picture ago, but where it was drawn long ago? */
export function outOfDate(past: Matrix4, now: Matrix4, shift: Vector3): boolean {
  const a = past.elements, b = now.elements;
  const x = b[12]! - a[12]! - shift.x, y = b[13]! - a[13]! - shift.y, z = b[14]! - a[14]! - shift.z;
  return x * x + y * y + z * z > LEAP * LEAP;
}
/** Is the way from `past` to `now` nearer to the shift than to standing still? */
export function movedAlong(past: Matrix4, now: Matrix4, shift: Vector3): boolean {
  const a = past.elements, b = now.elements;
  const x = b[12]! - a[12]!, y = b[13]! - a[13]!, z = b[14]! - a[14]!;
  return x * shift.x + y * shift.y + z * shift.z > 0.5 * shift.lengthSq();
}

/**
 * three keeps one group of bindings for all materials that read the same shared things (time, light, wind). It knows the group by
 * what is in it, but not by who reads it: if the first material reads the lamps in the vertex stage only, the next one that reads
 * them in the fragment stage gets a group it may not use, and the whole picture is refused (R-A10-5). So every stage may read them.
 */
export function shareWithAllStages(renderer: WebGPURenderer): void {
  const bindings = inside(renderer)._bindings;
  const get = bindings.getSharedBindGroup.bind(bindings);
  const VERTEX_FRAGMENT_COMPUTE = 7;
  bindings.getSharedBindGroup = (group, context) => {
    for (const b of group.bindings) if (!b.isStorageBuffer && !b.store) b.setVisibility(VERTEX_FRAGMENT_COMPUTE);
    return get(group, context);
  };
}

/**
 * When something is given back that was never drawn, three asks it for its bindings first, and writes its whole shader in one go to get
 * them, up to 40 ms. What has none needs none taken away.
 */
export function giveBackOnlyWhatIsThere(renderer: WebGPURenderer): void {
  const bindings = (renderer as unknown as { _bindings: { deleteForRender(o: object): void } })._bindings, take = bindings.deleteForRender.bind(bindings);
  bindings.deleteForRender = (o) => { if ((o as { _bindings: unknown })._bindings) take(o); };
}

/**
 * The mirror may draw into the same kind of target as the picture and share its shaders, but not its entries: three would find the coarse
 * shapes of the one where the fine ones of the other were, and exchange them every picture.
 */
export function mirrorApart(renderer: WebGPURenderer): void {
  type Get = (target: unknown, outputs: unknown, depth?: number, camera?: Camera | null) => object;
  const contexts = (renderer as unknown as { _renderContexts: { get: Get } })._renderContexts, get = contexts.get.bind(contexts);
  contexts.get = (target, outputs, depth = 0, camera = null) => get(target, outputs, camera?.userData['mirror'] ? depth + 100 : depth, camera);
}

interface Was { parent: Object3D | null | undefined; n: Float64Array; still: boolean; walked: boolean }
type Kept = Object3D & { was?: Was };
const wasOf = (o: Kept): Was => (o.was ??= { parent: undefined, n: new Float64Array(16).fill(NaN), still: false, walked: false });
/** Nothing that hangs in `o` ever moves by itself, or is hung in later: as long as `o` rests, nobody looks into it any more. */
export function restsInside(o: Object3D): void { const was = wasOf(o); was.still = true; was.walked = false; }
/**
 * three makes the matrices of every object anew for every picture, because the scene counts as moved each time. Here only those are made
 * that have moved, hang on something that has moved, or hang somewhere else than before. What comes out is the same: an object
 * is compared with what it was, and one with a matrix of its own (`matrixAutoUpdate` off) by that matrix. Gives back what undoes it.
 */
export function onlyWhatMoved(): () => void {
  const proto = Object3D.prototype, plain = proto.updateMatrixWorld;
  proto.updateMatrixWorld = function (this: Kept, force?: boolean): void {
    const was = wasOf(this), { n } = was;
    let anew = force === true || was.parent !== this.parent;
    was.parent = this.parent;
    if (this.matrixAutoUpdate) {
      const { position: p, quaternion: q, scale: s } = this;
      if (p.x !== n[0] || p.y !== n[1] || p.z !== n[2] || q.x !== n[3] || q.y !== n[4] || q.z !== n[5] || q.w !== n[6] || s.x !== n[7] || s.y !== n[8] || s.z !== n[9] || (this as { pivot?: unknown }).pivot) {
        n[0] = p.x; n[1] = p.y; n[2] = p.z; n[3] = q.x; n[4] = q.y; n[5] = q.z; n[6] = q.w; n[7] = s.x; n[8] = s.y; n[9] = s.z;
        this.updateMatrix();
      }
    } else {
      const { elements } = this.matrix;
      for (let i = 0; i < 16; i++) if (elements[i] !== n[i]) { n.set(elements); anew = true; break; }
    }
    if (this.matrixWorldNeedsUpdate || anew) {
      if (this.matrixWorldAutoUpdate) {
        if (this.parent === null) this.matrixWorld.copy(this.matrix);
        else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      }
      this.matrixWorldNeedsUpdate = false;
      anew = true;
    }
    if (was.still && was.walked && !anew) return;
    was.walked = true;
    const { children } = this;
    for (let i = 0; i < children.length; i++) children[i]!.updateMatrixWorld(anew);
  };
  return () => { proto.updateMatrixWorld = plain; };
}

/** May this object be missing in the picture that is drawn now? */
export type Patient = (scene: object, object: Object3D) => boolean;
/** One pipeline, and the time the page stood still for it. `ahead`: built in the background, so it costs next to nothing here. */
export interface Build { name: string; material: string; ms: number; ahead: boolean }
/** `name`: what a shader is being built for right now. `idle` ends when none is on its way beside the game any more. */
export interface Builder { name(): string; idle(): Promise<void> }
/** Ends the name of a late shader that nothing waits for. */
export const BESIDE = ', beside the game';
/**
 * Tells which object a pipeline is being built for, as `parent / object`. Empty for compute and between draws.
 * `list` gets every pipeline that is built for an object.
 * While `patient(scene, object)` a pipeline nobody foresaw is built beside the game, and three leaves the object out until it is there, a few
 * pictures. Built inside the picture, a shadow shader held Chrome's graphics process for 45 ms. In play not for the passes that cover
 * the whole picture: without one of those the picture would be black.
 */
export function watchBuilds(renderer: WebGPURenderer, list: Build[], patient: Patient): Builder {
  const { _pipelines: pipelines } = inside(renderer);
  const get = pipelines.getForRender.bind(pipelines);
  let now: Object3D | null = null, waiting: Promise<unknown> = Promise.resolve();
  const name = () => (now ? [now.parent?.parent?.name, now.parent?.name, now.name || now.type].filter(Boolean).join(' / ') : '');
  pipelines.getForRender = (o, promises) => {
    now = o.object;
    const before = pipelines.caches.size, start = performance.now();
    const own: Array<Promise<unknown>> | null = !promises && patient(o.scene, o.object) ? [] : null, beside = promises ?? own; // three reports what goes wrong by itself, nobody has to wait for these
    try {
      return get(o, beside);
    } finally {
      if (own?.length) waiting = Promise.allSettled([waiting, ...own]);
      if (pipelines.caches.size !== before && list.length < 2000) list.push({ name: name(), material: o.material.name || o.material.type, ms: performance.now() - start, ahead: Boolean(beside) });
      now = null;
    }
  };
  const idle = async () => { for (let last; last !== waiting;) { last = waiting; await last; } };
  return { name, idle };
}

interface Item {
  object: Object3D & { geometry: { drawRange: unknown } }; material: Record<string, unknown>; side: unknown; scene: object; camera: Camera; lightsNode: object; group: unknown; clippingContext: object; renderContext: object;
  passId: string; precompilationState: { item: Item | null }; lent: unknown[] | null; source: object | null;
  /** What the object wore when it was asked for. The mirror puts coarse shapes on for the asking and takes them off again before the code is written (O2). */
  shape: { drawRange: unknown };
}
interface Built { usedTimes: number }
interface NodeBuilder {
  context: { position?: { isNode?: boolean } }; flowNodes: Record<string, Array<{ build(b: NodeBuilder): void }>>; objectSpecific: boolean;
  prebuild(): void; setBuildStage(stage: string | null): void; setShaderStage(stage: string | null): void;
  flowNodeFromShaderStage(stage: string, node: object): void; flowNode(node: object): void; buildCode(): void; buildUpdateNodes(): void;
}
interface Compiling {
  compileAsync(scene: Object3D, camera: Camera, targetScene?: object | null, onProgress?: unknown): Promise<void>;
  _createObjectPipeline(...of: unknown[]): void; _compilationPromises: Item[];
  _renderObjectDirect(object: Item['object'], material: Item['material'], scene: object, camera: Camera, lightsNode: object, group: unknown, clippingContext: object, passId: string): void;
  _currentRenderContext: object; _currentSourceMaterial: object | null; _currentRenderBundle: object | null; _getPrecompilationState(): Item['precompilationState']; backend: { get(o: object): { version: number } };
  _beginPreCompile(state: object): void; _finishPreCompile(): void;
  _objects: { get(...of: unknown[]): RenderObject & { drawRange: unknown; group: unknown }; createRenderObject(nodes: object, geometries: object, renderer: object, object: Object3D, material: object, scene: object, ...of: unknown[]): RenderObject & { drawRange: unknown; group: unknown } };
  _geometries: { updateForRender(o: object): void }; _bindings: { updateForRender(o: object): void }; _pipelines: { getForRender(o: object, promises: unknown): void; isReady(o: object): boolean };
  _nodes: {
    get(o: object): { nodeBuilderState?: Built }; getForRender(o: RenderObject): Built; nodeBuilderCache: Map<unknown, Built>; getForRenderCacheKey(o: object): unknown;
    _createNodeBuilder(o: object, material: object): NodeBuilder; _createNodeBuilderState(b: NodeBuilder): Built;
    updateBefore(o: object): void; updateForRender(o: object): void; updateAfter(o: object): void;
  };
}
const PARALLEL = 16; // pipelines the card's compiler works on at the same time, as many as three allows itself

/** A step that covers the whole picture (src/render/gpu.ts). */
export const isPass = (object: object): boolean => (object as { isQuadMesh?: boolean }).isQuadMesh === true;
/** `NodeBuilder.build()` of three, step by step. */
function* steps(b: NodeBuilder): Generator<void, void> {
  b.prebuild();
  yield;
  for (const stage of ['setup', 'analyze', 'generate']) {
    b.setBuildStage(stage);
    if (b.context.position?.isNode) b.flowNodeFromShaderStage('vertex', b.context.position);
    for (const shader of ['fragment', 'vertex', 'compute']) {
      b.setShaderStage(shader);
      for (const node of b.flowNodes[shader]!) {
        if (stage === 'generate') b.flowNode(node);
        else node.build(b);
        yield;
      }
    }
  }
  b.setBuildStage(null);
  b.setShaderStage(null);
  b.buildCode();
  b.buildUpdateNodes();
}

/** What three lends to the one shadow material for the object it is about to draw. */
const LENT = ['colorNode', 'depthNode', 'positionNode', 'side', '_alphaTest', 'alphaMap', 'displacementMap', 'displacementScale', 'displacementBias', 'transparent'] as const;
const NOT_WRITTEN = new Error('this shader is being written beside the game'), NO_ROOM = new Error('this picture has made enough new objects');
export interface Pieces {
  /** Ends when no shader is on its way any more. */
  idle(): Promise<void>;
  /** How often an object was left out of a picture because its shader was not there yet, and which ones since somebody last cleared this. */
  readonly skipped: number;
  readonly missing: Map<string, number>;
  /** Passes over the whole picture that were left out and have not been drawn since. */
  readonly owed: Set<string>;
  /** What writing shaders has cost the page's time: material and pass, how many different ones, milliseconds. */
  readonly wrote: Map<string, [number, number]>;
  /** Every shader in turn: page's clock, for whom, for which pictures. */
  readonly writes: Array<[at: number, name: string, into: string]>;
}

/**
 * Writing one shader takes three 35 to 50 ms of the page's time, and `compileAsync` hands the page back only between two of them. This one
 * also stops inside a shader. `pause` is asked after every step and answers with what to wait for, or null when there is time left.
 * While `patient(scene)`, an object whose shader nobody foresaw is left out of the picture and its shader is written the same way.
 * The same goes for an object that is drawn for the first time when there is no `room` for it in this picture any more.
 * What comes out is what three would have built, under the same keys. `told(1)` for each shader that is asked for, `told(-1)` when it is there.
 */
export function compileInPieces(renderer: WebGPURenderer, pause: () => Promise<void> | null, patient: Patient, room: () => boolean, told: (more: number) => void): Pieces {
  const r = renderer as unknown as Compiling, { _nodes: nodes } = r;
  const whole = r.compileAsync.bind(r), collect = r._createObjectPipeline.bind(r), draw = r._renderObjectDirect.bind(r), getForRender = nodes.getForRender.bind(nodes);
  const underWay = new Map<unknown, Promise<void>>(), hopeless = new Set<unknown>();
  const asked = new Map<object, Promise<void>>(), beside = new Set<Promise<unknown>>();
  const pieces = { skipped: 0, missing: new Map<string, number>(), owed: new Set<string>(), wrote: new Map<string, [number, number]>(), writes: [] as Array<[number, string, string]>, idle: async () => { while (asked.size || beside.size) await Promise.allSettled([...asked.values(), ...beside]); } };
  let list: Item[] | null = null, line: Promise<unknown> = Promise.resolve(), drawing = false;

  const lentTo = (material: Item['material']) => (material.isShadowPassMaterial ? LENT.map((k) => material[k]) : null);
  // three makes its list of objects before it waits for the first time. This takes the list out of its hands.
  r._createObjectPipeline = (...of) => {
    collect(...of);
    if (!list) return;
    const item = r._compilationPromises.pop()!;
    item.lent = lentTo(item.material);
    item.source = r._currentSourceMaterial;
    item.shape = item.object.geometry;
    list.push(item);
  };
  /**
   * Target, outputs and so on are set as they were when the object was asked for, and set back before anything else runs. three forgets
   * the object's own material here, and with it finds another entry than the shadow pass does later.
   */
  const within = <T>(item: Item, work: () => T): T => {
    const { material, lent, object } = item, worn = object.geometry, own = lent && LENT.map((k) => material[k]), { _currentSourceMaterial: source } = r;
    r._beginPreCompile(item.precompilationState);
    r._currentSourceMaterial = item.source;
    object.geometry = item.shape;
    if (lent) LENT.forEach((k, i) => { material[k] = lent[i]; });
    try {
      return work();
    } finally {
      object.geometry = worn;
      r._currentSourceMaterial = source;
      if (own) LENT.forEach((k, i) => { material[k] = own[i]; });
      r._finishPreCompile();
    }
  };
  const objectOf = (i: Item) => {
    const o = r._objects.get(i.object, i.material, i.scene, i.camera, i.lightsNode, i.renderContext, i.clippingContext, i.passId);
    o.drawRange = i.object.geometry.drawRange;
    o.group = i.group;
    return o;
  };
  const written = (o: object, key: unknown) => nodes.get(o).nodeBuilderState !== undefined || nodes.nodeBuilderCache.has(key) || hopeless.has(key);
  const write = async (item: Item, key: unknown): Promise<void> => {
    let ms = 0;
    const timed = <T>(work: () => T): T => { const t = performance.now(); try { return within(item, work); } finally { ms += performance.now() - t; } };
    try {
      if (within(item, () => written(objectOf(item), key))) return;
      const builder = timed(() => nodes._createNodeBuilder(objectOf(item), item.material)), work = steps(builder);
      while (!timed(() => work.next()).done) await pause();
      timed(() => {
        const built = nodes._createNodeBuilderState(builder);
        if (!builder.objectSpecific) nodes.nodeBuilderCache.set(key, built);
        else {
          built.usedTimes = 1;
          nodes.get(objectOf(item)).nodeBuilderState = built;
        }
      });
      const of = `${String((item.source as { name?: string } | null)?.name || item.material.name || item.material.type)}${item.material.isShadowPassMaterial ? ', shadow' : ''}`, sum = pieces.wrote.get(of) ?? [0, 0];
      pieces.wrote.set(of, [sum[0] + 1, sum[1] + ms]);
      pieces.writes.push([Math.round(performance.now()), of, String((item.renderContext as { buildKey?: string }).buildKey)]);
    } catch {
      hopeless.add(key); // three does it once more by itself, and tells what is wrong
    }
  };
  /** Code first, one shader at a time, then the card's compiler, many at a time. Ends when the code is handed over, `building` holds the rest. */
  const build = async (item: Item, building: Set<Promise<unknown>>): Promise<void> => {
    item.precompilationState.item = item;
    const key = within(item, () => nodes.getForRenderCacheKey(objectOf(item)));
    if (!within(item, () => written(objectOf(item), key))) {
      let work = underWay.get(key);
      if (!work) {
        work = line.then(() => write(item, key)).finally(() => underWay.delete(key));
        underWay.set(key, work);
        line = work;
      }
      await work;
      await pause();
    }
    const promises: Array<Promise<unknown>> = [];
    within(item, () => {
      const o = objectOf(item);
      nodes.updateBefore(o);
      r._geometries.updateForRender(o);
      nodes.updateForRender(o);
      r._bindings.updateForRender(o);
      r._pipelines.getForRender(o, promises);
      nodes.updateAfter(o);
    });
    if (promises.length) {
      const all = Promise.allSettled(promises).then(() => { building.delete(all); }); // three has told what went wrong
      building.add(all);
      while (building.size >= PARALLEL) await Promise.race(building);
    }
    await pause();
  };

  r.compileAsync = async (scene, camera, targetScene = null, onProgress = null) => {
    const items: Item[] = [], building = new Set<Promise<unknown>>();
    let rest: Promise<void>;
    list = items;
    try {
      rest = whole(scene, camera, targetScene, onProgress);
    } finally {
      list = null;
    }
    told(items.length);
    let left = items.length;
    try {
      for (const item of items) {
        await build(item, building);
        left--;
        told(-1);
      }
    } finally {
      told(-left);
    }
    await Promise.all([rest, ...building]);
  };

  // three asks for the code in other places too, for instance when WebGL has finished a program. Only a picture can leave something out.
  nodes.getForRender = (o) => {
    if (drawing && patient(o.scene, o.object) && !written(o, nodes.getForRenderCacheKey(o))) throw NOT_WRITTEN;
    return getForRender(o);
  };
  const make = r._objects.createRenderObject.bind(r._objects);
  r._objects.createRenderObject = (...of) => {
    if (drawing && !room() && patient(of[5], of[3])) throw NO_ROOM;
    return make(...of);
  };
  r._renderObjectDirect = (object, material, scene, camera, lightsNode, group, clippingContext, passId) => {
    const outer = drawing;
    drawing = true;
    try {
      draw(object, material, scene, camera, lightsNode, group, clippingContext, passId);
      // Written, but the card's compiler may still be at it: then three has left it out without a word.
      if (isPass(object) && patient(scene, object)) pieces.owed[r._pipelines.isReady(r._objects.get(object, material, scene, camera, lightsNode, r._currentRenderContext, clippingContext, passId)) ? 'delete' : 'add'](object.name);
    } catch (error) {
      if (error !== NOT_WRITTEN && error !== NO_ROOM) throw error;
      if (isPass(object)) pieces.owed.add(object.name);
      drawing = outer; // looking the object up below may ask for its code once more
      pieces.skipped++;
      const name = `${[object.parent?.parent?.name, object.parent?.name, object.name || object.type].filter(Boolean).join(' / ')}${material.isShadowPassMaterial ? ', shadow' : ''}`;
      if (pieces.missing.size < 500) pieces.missing.set(name, (pieces.missing.get(name) ?? 0) + 1);
      if (r._currentRenderBundle !== null) r.backend.get(r._currentRenderBundle).version = -1; // record it again with the next picture
      if (error === NO_ROOM) return;
      // Every object asks for itself: two with the same code can still need different pipelines.
      const o = r._objects.get(object, material, scene, camera, lightsNode, r._currentRenderContext, clippingContext, passId);
      if (asked.has(o)) return;
      const item: Item = { object, material, side: material.side, scene, camera, lightsNode, group, clippingContext, passId, renderContext: r._currentRenderContext, precompilationState: r._getPrecompilationState(), lent: lentTo(material), source: r._currentSourceMaterial, shape: object.geometry };
      told(1);
      asked.set(o, build(item, beside).catch(() => {}).finally(() => { asked.delete(o); told(-1); }));
    } finally {
      drawing = outer;
    }
  };
  return pieces;
}
export const shaderCount = (renderer: WebGPURenderer): { pipelines: number; programs: number } => ({
  pipelines: inside(renderer)._pipelines.caches.size, programs: inside(renderer)._nodes.nodeBuilderCache.size,
});

/** Calls `seen` for every draw, until the returned function is called. Draws whose size is decided on the card count as 0 triangles. */
export function watchDraws(renderer: WebGPURenderer, seen: (object: Object3D, material: string, camera: Camera, pass: number, triangles: number) => void): () => void {
  const { backend } = inside(renderer);
  const draw = backend.draw;
  backend.draw = (o, info) => {
    const p = o.getDrawParameters();
    if (p) seen(o.object, o.material.name || o.material.type, o.camera, o.context.id, o.getIndirect() ? 0 : (p.vertexCount / 3) * p.instanceCount);
    draw.call(backend, o, info);
  };
  return () => { backend.draw = draw; };
}
