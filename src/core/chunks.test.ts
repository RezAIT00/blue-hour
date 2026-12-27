import { Group, Matrix4, Mesh, type Object3D } from 'three';
import { expect, test, vi } from 'vitest';
import type { StreetPiece } from '../contracts';
import { ChunkLifetime } from './chunks';
import type { Slot } from './modules';

const piece = (id: number, entry = new Matrix4(), hazards: unknown[] = []) => ({ id, seed: id * 7, block: 'canalGrand', crossing: null, startDistance: id * 40, length: 40, entry, hazards, deliveries: [], tokens: [], helpers: [] }) as unknown as StreetPiece;

/** One module that says what it is asked for, and a list of what shaders were built for. */
function world() {
  const said: string[] = [], built: number[] = [], faults: unknown[] = [], ground = new Group();
  const dresser = {
    prepare: async (spec: StreetPiece) => { said.push(`+${spec.id}`); const mesh = new Mesh(); mesh.userData['id'] = spec.id; return mesh; },
    release: (id: number) => { said.push(`-${id}`); },
  };
  const chunks = new ChunkLifetime([{ key: 'props', ctx: { world: ground }, dresser } as unknown as Slot],
    async (root) => { built.push(root.children[0]!.userData['id'] as number); }, (_slot, _phase, error) => faults.push(error));
  return { chunks, said, built, faults, standing: () => ground.children[0]!.children.map((c) => c.name) };
}

test('a change of the tier also builds the piece every run begins with, and takes it away again', async () => {
  const w = world(), road = [piece(3), piece(4)];
  w.chunks.sync(road, Infinity);
  await w.chunks.settled();
  w.said.length = w.built.length = 0;
  await w.chunks.rebuild(road, [piece(0)]);
  expect(w.built.sort()).toEqual([0, 3, 4]);
  expect(w.standing().sort()).toEqual(['chunk 3', 'chunk 4']);
  expect(w.said).toEqual(['-3', '-4', '+3', '+4', '+0', '-0']);
  expect(w.faults).toEqual([]);
});

test('a piece she still stands on is dressed once', async () => {
  const w = world(), road = [piece(0), piece(1)];
  await w.chunks.rebuild(road, [piece(0, new Matrix4().makeTranslation(0, 0, -400))]);
  expect(w.said).toEqual(['+0', '+1']);
  expect(w.standing()).toEqual(['chunk 0', 'chunk 1']);
});

test('a piece with other hazards is dressed again, the same one is not', async () => {
  const w = world(), hoist = { kind: 'hoist', at: 90, x: 0, y: 6, side: 'right', travel: 0.5, period: 6, phase: 0, size: 1, seed: 1 };
  w.chunks.sync([piece(2, undefined, [hoist])], Infinity);
  await w.chunks.settled();
  w.chunks.sync([piece(2, undefined, [{ ...hoist }])], Infinity);
  await w.chunks.settled();
  expect(w.said).toEqual(['+2']);
  w.chunks.sync([piece(2)], Infinity);
  await w.chunks.settled();
  expect(w.said).toEqual(['+2', '-2', '+2']);
});

test('a part that is never finished holds a restart for ten seconds after the last other one, and is named', async () => {
  vi.useFakeTimers();
  const slot = (key: string, prepare: (spec: StreetPiece) => Promise<Object3D>) => ({ key, ctx: { world: new Group() }, dresser: { prepare, release() {} } }) as unknown as Slot;
  const chunks = new ChunkLifetime([
    slot('props', ({ id }) => id === 1 ? new Promise(() => {}) : Promise.resolve(new Mesh())),
    slot('life', () => new Promise((done) => { setTimeout(() => done(new Mesh()), 8000); })), // slow, but it comes
  ], async () => {}, () => {});
  chunks.sync([piece(0), piece(1)], Infinity);
  let open: string[] | null = null;
  void chunks.settled(10_000).then((names) => { open = names; });
  await vi.advanceTimersByTimeAsync(17_000);
  expect(open).toBeNull();
  await vi.advanceTimersByTimeAsync(4_000);
  expect(open).toEqual(['props|1']);
  vi.useRealTimers();
});
