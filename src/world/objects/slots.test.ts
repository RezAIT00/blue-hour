import { BoxGeometry, Matrix4, MeshBasicMaterial } from 'three';
import { expect, it } from 'vitest';
import { Slots } from './slots';

it('keeps motion history with each visible object through collections, gaps and reordering',()=>{
  const geo=new BoxGeometry(),material=new MeshBasicMaterial();
  const batch=new Slots('row',geo,material,new Matrix4(),4);
  const node=batch.node, local=new Matrix4();
  const frame=(...ids:number[])=>{
    for(const id of ids)batch.put(local.makeTranslation(id+1,0,-25),id);
    batch.finish();
  };
  const snapshot=(i:number)=>Array.from(node.instanceMatrix.array.slice(i*16,(i+1)*16));
  frame(0,2,4,6);
  const first=snapshot(0),four=snapshot(2),six=snapshot(3);
  const version=node.instanceMatrix.version;
  frame(6,4,2,0);
  expect(node.instanceMatrix.version).toBe(version);
  frame(6,4,0);
  expect(node.count).toBe(4);
  expect(snapshot(1).slice(0,12)).toEqual(Array(12).fill(0));
  expect(snapshot(0)).toEqual(first);
  expect(snapshot(2)).toEqual(four);
  expect(snapshot(3)).toEqual(six);
  frame(4,6,8);
  expect(snapshot(0).slice(0,12)).toEqual(Array(12).fill(0));
  expect(snapshot(1)[12]).toEqual(9);
  expect(snapshot(2)).toEqual(four);
  expect(snapshot(3)).toEqual(six);
  frame(4);
  expect(node.count).toBe(3);
  expect(snapshot(2)).toEqual(four);
  frame();
  expect(node.count).toBe(0);
  expect(node.visible).toBe(false);
  frame(6);
  expect(snapshot(0)).toEqual(six);
  expect(node.count).toBe(1);
  expect(node.visible).toBe(true);
  node.dispose();
  material.dispose();
  geo.dispose();
});

