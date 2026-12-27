import { BoxGeometry, Material, Mesh, MeshBasicMaterial, PerspectiveCamera, Texture } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { beforeEach, describe, expect, it } from 'vitest';
import { Settled } from './settled';

/** As much of three's renderer as the short way touches. `own` is written to the card whenever `value` differs from what is there. */
function fake() {
  const objects = new Map<object, any>(), notes = new WeakMap<object, any>(), context = {}, lights = {}, sent: string[] = [];
  const texture = new Texture(), number = { value: 1 };
  const note = (o: object) => { if (!notes.has(o)) notes.set(o, {}); return notes.get(o); };
  const pass = { setPipeline() {}, setBindGroup() {}, setIndexBuffer() {}, setVertexBuffer() {}, drawIndexed: (n: number) => sent.push(`short ${n}`), draw() {} };
  Object.assign(note(context), { currentPass: pass, currentSets: { attributes: {}, bindingGroups: [], pipeline: null, index: null } });
  const built = { updateBeforeNodes: [], updateAfterNodes: [] };
  const r: any = {
    _currentRenderBundle: null, _currentSourceMaterial: null, _currentRenderContext: context,
    _nodes: { nodeFrame: { renderId: 0 }, needsRefresh: () => 2, updateBefore() {}, updateForRender() {}, updateAfter() {} },
    _textures: { updateTexture: (t: Texture & { place?: number }) => { sent.push('texture'); return t.place ?? 0; } },
    _geometries: { updateForRender: () => sent.push('buffers') },
    _bindings: { updateSharedForRender: () => sent.push('shared') }, _pipelines: { isReady: () => true },
    backend: { device: {}, get: note, draw: () => sent.push('long'), updateBinding() {}, updateBindings() {} },
    info: { update() {} },
    _renderObjectDirect(object: Mesh, material: Material) {
      let o = objects.get(object);
      if (!o) {
        const own = { groupNode: { shared: false }, was: NaN }, map = { isSampledTexture: true, texture, version: texture.version, generation: 0 };
        o = { object, material, version: material.version, attributes: {}, pipeline: {}, onDispose: null, own, map, getNodeBuilderState: () => built, getBindings: () => [{ bindings: [own, map] }], getVertexBuffers: () => Object.values(object.geometry.attributes), getIndex: () => object.geometry.index, getDrawParameters: () => ({ vertexCount: 36, firstVertex: 0, instanceCount: 1 }) };
        objects.set(object, o);
      }
      r._nodes.needsRefresh(o);
      o.version = material.version;
      const place = object.matrixWorld.elements[12]! * 1000 + number.value;
      if (o.own.was !== place) { o.own.was = place; r.backend.updateBinding(o.own); }
      const place_ = (texture as { place?: number }).place ?? 0;
      o.map.version = texture.version;
      if (o.map.generation !== place_) { o.map.generation = place_; r.backend.updateBindings({ bindings: [] }); }
      r.backend.draw(o);
    },
  };
  return { r, sent, lights, texture, number, objects };
}

describe('the short way for what stands still', () => {
  let f: ReturnType<typeof fake>, settled: Settled, thing: Mesh, other: Mesh;
  const camera = new PerspectiveCamera(), scene = {};
  /** One picture. What was sent for `thing`. */
  const picture = (...things: Mesh[]): string => {
    f.r._nodes.nodeFrame.renderId++;
    settled.begin();
    f.sent.length = 0;
    for (const t of things.length ? things : [thing]) f.r._renderObjectDirect(t, t.material, scene, camera, f.lights, null, null, null);
    settled.drawing = false;
    return f.sent.join(', ');
  };
  const rest = (pictures: number, ...things: Mesh[]) => { let last = ''; for (let i = 0; i < pictures; i++) last = picture(...things); return last; };
  /** Until the short way is taken. How many pictures that took. */
  const calm = () => { for (let i = 1; i < 200; i++) if (picture().includes('short')) return i; return Infinity; };
  beforeEach(() => {
    f = fake();
    settled = new Settled(f.r as WebGPURenderer);
    const material = new MeshBasicMaterial();
    thing = new Mesh(new BoxGeometry(), material);
    other = new Mesh(new BoxGeometry(), material);
  });

  it('is taken after some quiet pictures, writes the shared numbers once in a pass, and looks again now and then', () => {
    expect(picture()).toBe('long');
    expect(calm()).toBeLessThan(8);
    expect(picture()).toBe('shared, short 36');
    const seen = Array.from({ length: 32 }, () => picture());
    expect(seen.filter((s) => s === 'long')).toHaveLength(2);
    rest(8, thing, other);
    const both = Array.from({ length: 5 }, () => picture(thing, other));
    expect(both).toContain('shared, short 36, short 36');
  });
  it('is left in the very picture in which the thing moves, gets another shape, texture or material version', () => {
    const changes: Array<() => void> = [
      () => { thing.position.x += 1; thing.updateMatrixWorld(); },
      () => { thing.geometry = new BoxGeometry(2); },
      () => { f.texture.needsUpdate = true; (f.texture as { place?: number }).place = 1; },
      () => { (thing.material as Material).needsUpdate = true; },
      () => { settled.reset(); },
    ];
    for (const change of changes) {
      expect(calm()).toBeLessThan(20);
      while (!picture().includes('short'));
      change();
      expect(picture()).toContain('long');
    }
  });
  it('writes what has changed in a buffer and stays, for things whose places are new in every picture', () => {
    const places = thing.geometry.attributes['position']!;
    let looked = 0;
    settled = new Settled(f.r as WebGPURenderer, () => { looked++; });
    for (let i = 0; i < 12; i++) { places.needsUpdate = true; picture(); }
    const seen = Array.from({ length: 32 }, () => { places.needsUpdate = true; return picture(); });
    expect(seen.filter((s) => s === 'buffers, shared, short 36')).toHaveLength(30);
    expect(looked).toBeGreaterThanOrEqual(30);
    while (!picture().includes('short'));
    expect(['shared, short 36', 'long']).toContain(picture()); // at rest again: nothing to write
  });
  it('sends a texture that is written anew at the same place, and stays', () => {
    rest(12, thing, other);
    while (!picture(thing, other).includes('short 36, short'));
    f.texture.needsUpdate = true;
    expect(picture(thing, other)).toContain('texture');
    f.texture.needsUpdate = true;
    const seen = Array.from({ length: 20 }, () => { f.texture.needsUpdate = true; return picture(); });
    expect(seen.filter((s) => s.includes('short')).length).toBeGreaterThan(17);
  });
  it('notices a number that changes by itself, tells everything of that material, and gives it up in the end', () => {
    expect(rest(12, thing, other)).toContain('short');
    f.number.value++;
    let late = 0;
    while (f.objects.get(thing).own.was !== f.number.value && late < 20) { picture(thing, other); late++; }
    expect(late).toBeLessThanOrEqual(16);
    picture(thing, other);
    expect(f.objects.get(other).own.was).toBe(f.number.value);
    expect(settled.lively).toEqual(['MeshBasicMaterial 1']);
    for (let i = 0; i < 400; i++) { f.number.value += 0.01 * Number(i % 20 === 0); picture(thing); }
    expect(rest(40)).toBe('long');
  });
  it('is not for things that ask to stay out, nor for passes with a borrowed material', () => {
    thing.userData['lively'] = true;
    expect(rest(40)).toBe('long');
    f.r._currentSourceMaterial = {};
    expect(rest(40, other)).toBe('long');
  });
  it('forgets a thing that was released', () => {
    while (!picture().includes('short'));
    const o = f.objects.get(thing);
    o.onDispose();
    f.objects.delete(thing);
    expect(picture()).toBe('long');
    expect(calm()).toBeLessThan(10);
  });
});
