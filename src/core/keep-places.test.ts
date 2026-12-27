import { expect, it } from 'vitest';
import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
import { copiesOf, findPlaces, rememberCopies } from './keep-places';

const none = new Vector3();
/** A row of things on the road, packed anew every picture, and what three does with it after each. */
function row(): { mesh: InstancedMesh; put: (z: number[], y?: number) => void; past: () => number[]; drawn: () => void } {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 8), m = new Matrix4(), undo = rememberCopies(), copy = mesh.instanceMatrix.clone();
  undo();
  return {
    mesh,
    put: (z, y = 1) => { z.forEach((v, i) => mesh.setMatrixAt(i, m.makeTranslation(0, y, v))); mesh.count = z.length; mesh.instanceMatrix.needsUpdate = true; },
    past: () => Array.from({ length: mesh.count }, (_, i) => Math.round(copy.array[i * 16 + 14]! * 100) / 100),
    drawn: () => { findPlaces(mesh, none); copy.array.set(mesh.instanceMatrix.array); copy.version = mesh.instanceMatrix.version; },
  };
}

it('finds every thing at its own place again when the first of the row has been taken', () => {
  const { mesh, put, past, drawn } = row();
  put([-2, -3, -4, -5]); drawn();
  put([-2.9, -3.9, -4.9]);
  expect(findPlaces(mesh, none)).toBe(3);
  expect(past()).toEqual([-3, -4, -5]);
  drawn();
  put([-2.8, -3.8, -4.8]);
  expect(findPlaces(mesh, none)).toBe(0); // nobody has changed the number, nothing to do
  expect(past()).toEqual([-2.9, -3.9, -4.9]);
});

it('lets what is new stand still, also where something else stood long ago', () => {
  const { mesh, put, past, drawn } = row();
  put([-2, -3, -4]); drawn();
  put([-2]); findPlaces(mesh, none); drawn();
  put([-2, -30]);
  findPlaces(mesh, none);
  expect(past()).toEqual([-2, -30]);
});

it('tells the last picture from the new origin for what is placed in the world itself, and leaves the others alone', () => {
  const { mesh, put, past, drawn } = row(), shift = new Vector3(0, 0, 400);
  put([-402, -403, -404]); drawn();
  put([-1.8, -2.8, -3.8]);
  findPlaces(mesh, shift);
  expect(past()).toEqual([-2, -3, -4]);
  drawn();
  const other = row();
  other.put([5, 6]); other.drawn();
  other.put([5.1, 6.1]);
  expect(findPlaces(other.mesh, shift)).toBe(0);
  expect(other.past()).toEqual([5, 6]);
});

it('asks the card for the changed places once more, and never for newer ones than there are', () => {
  const { mesh, put, drawn } = row();
  const undo = rememberCopies(), copy = mesh.instanceMatrix.clone();
  undo();
  put([-2, -3]); drawn(); copy.array.set(mesh.instanceMatrix.array); copy.version = mesh.instanceMatrix.version;
  const seen = copy.version;
  put([-3]);
  findPlaces(mesh, none);
  expect(copy.version).toBeGreaterThan(seen);
  expect(copy.version).toBeLessThan(mesh.instanceMatrix.version);
});

it('lets go of a copy that three has thrown away, and goes on with the one in use', () => {
  const { mesh, put, past, drawn } = row(), undo = rememberCopies();
  for (let i = 0; i < 100; i++) mesh.instanceMatrix.clone().dispose(); // the same thing on the road a hundred times
  undo();
  expect(copiesOf(mesh.instanceMatrix)).toBe(1);
  put([-2, -3, -4]); drawn();
  put([-2.9, -3.9]);
  expect(findPlaces(mesh, none)).toBe(2);
  expect(past()).toEqual([-3, -4]);
});

it('holds a copy again when three goes on writing to it after the mesh has been away', () => {
  const { mesh } = row(), undo = rememberCopies(), copy = mesh.instanceMatrix.clone();
  undo();
  for (let round = 0; round < 3; round++) {
    copy.dispose();
    expect(copiesOf(mesh.instanceMatrix)).toBe(1);
    copy.version = 7 + round;
    copy.version = 8 + round;
    expect(copy.version).toBe(8 + round);
    expect(copiesOf(mesh.instanceMatrix)).toBe(2);
  }
});
