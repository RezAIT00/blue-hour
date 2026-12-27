import { expect, it } from 'vitest';
import { Matrix4, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { VelocityNode } from 'three/webgpu';
import { movedAlong, onlyWhatMoved, rememberAcrossShifts, restsInside } from './three-inside';

it('tells what moved with the origin from what stayed, also while it is moving by itself', () => {
  const at = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
  const shift = new Vector3(-80, 0, 320);
  expect(movedAlong(at(3, 1, -400), at(-77, 1, -80), shift)).toBe(true); // stone in the road
  expect(movedAlong(at(3, 1, -400), at(-76.8, 1.1, -80.3), shift)).toBe(true); // her, two steps further on
  expect(movedAlong(at(0, 0, 0), at(0, 0, 0), shift)).toBe(false); // water whose shader works in world space
  expect(movedAlong(at(-77, 1, -80), at(-77, 1, -80), shift)).toBe(false); // drawn for the first time
});

it('knows where a thing was a picture ago, also one that was hidden while the origin moved (the ivy on the pillars of road 371)', () => {
  const plain = VelocityNode.prototype.update, shift = new Vector3(), S = new Vector3(80, 0, 400);
  rememberAcrossShifts(shift);
  const node = new VelocityNode() as unknown as { update(f: object): void; previousModelWorldMatrix: { value: Matrix4 } }, camera = new PerspectiveCamera();
  const put = (x: number, y: number, z: number) => { const o = new Object3D(); o.matrixWorld.makeTranslation(x, y, z); return o; };
  const ivy = put(160, 0, 360), stone = put(160, 0, 360), her = put(-75, 0, -383), water = put(0, 0, 0), late = put(240, 0, 760);
  let frameId = 0;
  /** Where three takes the thing to have been one picture ago, told from the origin of that picture. */
  const past = (object: Object3D): number[] => { node.update({ frameId, camera, object }); const e = node.previousModelWorldMatrix.value.elements; return [e[12]!, e[13]!, e[14]!].map((v) => Math.round(v * 1000) / 1000); };
  const picture = (): void => { frameId++; };
  picture(); for (const o of [ivy, stone, her, water]) past(o);
  // The origin moves: all go along but the water, whose shader works in world space. The ivy is hidden from now on, another one is drawn for the first time.
  picture(); shift.copy(S);
  for (const o of [ivy, stone, her]) { o.matrixWorld.elements[12]! += S.x; o.matrixWorld.elements[14]! += S.z; }
  her.matrixWorld.elements[14]! -= 0.18;
  expect(past(stone)).toEqual([160, 0, 360]);
  expect(past(her)).toEqual([-75, 0, -383]);
  expect(past(water)).toEqual([-80, 0, -400]);
  expect(past(late)).toEqual([160, 0, 360]);
  for (let i = 0; i < 380; i++) { picture(); shift.set(0, 0, 0); her.matrixWorld.elements[14]! -= 0.18; past(her); past(stone); past(water); }
  picture(); her.matrixWorld.elements[14]! -= 0.18;
  expect(past(her)).toEqual([5, 0, -51.58]); // what moves by itself keeps its movement: 17 - 0.18 for each of 381 pictures
  expect(past(stone)).toEqual([240, 0, 760]);
  expect(past(ivy)).toEqual([240, 0, 760]); // it stood there all the time
  picture(); expect(past(ivy)).toEqual([240, 0, 760]);
  // It is hidden again, the origin moves once unseen, and moves again in the very picture in which it comes back.
  for (let i = 0; i < 2; i++) { picture(); shift.copy(S); for (const o of [ivy, stone]) { o.matrixWorld.elements[12]! += S.x; o.matrixWorld.elements[14]! += S.z; } past(stone); }
  expect(past(stone)).toEqual([320, 0, 1160]);
  expect(past(ivy)).toEqual([320, 0, 1160]);
  VelocityNode.prototype.update = plain;
});

it('gives every object the matrix three gives it, whatever moves, hangs somewhere else or has a matrix of its own', () => {
  let x = 7;
  const random = (n: number) => { x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff; return (x >> 8) % n; };
  const make = () => { const all = Array.from({ length: 60 }, () => new Object3D()); all.forEach((o, i) => { if (i) all[(i - 1) >> 1]!.add(o); }); return all; };
  const plain = make(), ours = make(), both = [plain, ours];
  const under = (o: Object3D, above: Object3D): boolean => o === above || (o.parent !== null && under(o.parent, above));
  let made = 0, multiplied = 0;
  const multiply = Matrix4.prototype.multiplyMatrices;
  for (let round = 0; round < 400; round++) {
    for (let n = random(5); n > 0; n--) {
      const i = 1 + random(59), j = random(60), what = random(7), a = random(100) / 10, b = random(100) / 10;
      for (const all of both) {
        const o = all[i]!, to = all[j]!;
        if (what === 0 && o.matrixAutoUpdate) o.position.set(a, b, 1);
        else if (what === 1 && o.matrixAutoUpdate) o.rotation.y = a;
        else if (what === 2 && o.matrixAutoUpdate) o.scale.setScalar(0.5 + b);
        else if (what === 3 && !under(to, o)) to.add(o);
        else if (what === 4) o.matrixAutoUpdate = !o.matrixAutoUpdate;
        else if (what === 5 && !o.matrixAutoUpdate) o.matrix.makeTranslation(a, b, 2); // without telling anybody
        else if (what === 6) o.updateWorldMatrix(true, false);
      }
    }
    plain[0]!.updateMatrixWorld();
    const undo = onlyWhatMoved();
    Matrix4.prototype.multiplyMatrices = function (p, q) { multiplied++; return multiply.call(this, p, q); };
    ours[0]!.updateMatrixWorld();
    Matrix4.prototype.multiplyMatrices = multiply;
    undo();
    made += 60;
    for (let i = 0; i < 60; i++) expect(ours[i]!.matrixWorld.elements, `object ${i} in round ${round}`).toEqual(plain[i]!.matrixWorld.elements);
  }
  expect(multiplied / made).toBeLessThan(0.5);
});

it('looks into a piece of road only when the piece itself has moved or hangs somewhere else', () => {
  const undo = onlyWhatMoved(), scene = new Object3D(), piece = new Object3D(), lamp = new Object3D();
  const looked = () => { const { updateMatrixWorld } = lamp; let n = 0; lamp.updateMatrixWorld = function (f) { n++; updateMatrixWorld.call(this, f); }; scene.updateMatrixWorld(); lamp.updateMatrixWorld = updateMatrixWorld; return n; };
  piece.add(lamp); lamp.position.x = 2; piece.position.z = -80;
  restsInside(piece);
  scene.add(piece);
  expect(looked()).toBe(1);
  expect(lamp.matrixWorld.elements.slice(12, 15)).toEqual([2, 0, -80]);
  expect(looked()).toBe(0);
  piece.position.z = 320; // the origin has moved
  expect(looked()).toBe(1);
  expect(lamp.matrixWorld.elements[14]).toBe(320);
  scene.position.y = 5;
  expect(looked()).toBe(1);
  expect(lamp.matrixWorld.elements[13]).toBe(5);
  const other = new Object3D(); other.position.x = 100; scene.add(other); other.add(piece);
  looked();
  expect(lamp.matrixWorld.elements[12]).toBe(102);
  undo();
});
