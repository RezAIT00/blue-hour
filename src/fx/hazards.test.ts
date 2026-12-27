import { Group, InstancedBufferGeometry, Matrix4, Mesh, Texture, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { GameContext, HazardKind, HazardSpec, StreetPiece } from '../contracts';
import { Air } from './air';
import { flockGeometry } from './flock';
import { createHazards, shopDirection } from './hazards';

it('reuses two draws across pieces, hiding releases before their slots are filled again', async () => {
  const world = new Group(), current = { distance: 95 };
  const ctx = {
    world, street: { roadHeight: () => 0 }, light: {},
    originOffset: new Vector3(), interpolated:current,
  } as unknown as GameContext;
  const noise = new Texture();
  const stage = createHazards(ctx, new Air(), noise);
  const piece = (id: number, startDistance: number, kinds: HazardKind[]) => ({
    id, startDistance, entry:new Matrix4().makeTranslation(0, 0, -startDistance),
    hazards: kinds.map((kind, i) => ({ kind, at:startDistance + 7 * i, x:0, y:2, size:1, phase:i, period:4, travel:0.1 })),
  }) as unknown as StreetPiece;
  const counts = () => {
    stage.render(3.5);
    return world.children.map(child => {
      const mesh = child as Mesh<InstancedBufferGeometry>;
      expect(mesh.geometry).toBeInstanceOf(InstancedBufferGeometry);
      expect(mesh.visible).toBe(mesh.geometry.instanceCount > 0);
      return mesh.geometry.instanceCount;
    });
  };
  expect(counts()).toEqual([0, 0]);
  await stage.prepare(piece(1, 90, ['steam', 'pigeons', 'steam']));
  await stage.prepare(piece(2, 139, ['pigeons', 'drone', 'steam']));
  expect(counts()).toEqual([3, 2]);
  current.distance = 135;
  expect(counts()).toEqual([1, 1]);
  stage.release(2);
  expect(counts()).toEqual([0, 0]);
  current.distance = 95;
  expect(counts()).toEqual([2, 1]);
  let disposed = 0;
  for (const child of world.children) {
    const material = (child as Mesh).material;
    if (!Array.isArray(material)) material.addEventListener('dispose', () => { disposed++; });
  }
  stage.dispose();
  expect(disposed).toBe(2);
  noise.dispose();
  expect(world.children.length).toBe(0);
});

it('takes the window beside the grate, even when the competing sill centre is closer', () => {
  const ctx = { layout: { blocks: { canalGrand: { lights: [
    {kind:'lamp',x:4,y:4,at:17,width:0},
    {kind:'shop',x:8,y:2,at:15,width:1},
    {kind:'shop',x:-8,y:2,at:21,width:9},
  ] } } } } as unknown as GameContext;
  const piece = { block:'canalGrand', startDistance:712 } as StreetPiece;
  const spec = { x:0, y:2, at:729 } as HazardSpec;
  expect(shopDirection(ctx,piece,spec).distanceTo(new Vector3(-1,0,0))).toBeLessThan(1e-6);
});

it('gives every member of the flock a distinct beat, a neck, wings and landing gear in the same geometry', () => {
  const geometry = flockGeometry();
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal');
  const hinge = geometry.getAttribute('hinge'), offset = geometry.getAttribute('roost');
  const index = geometry.getIndex()!;
  const roles = new Map<number,number>(), phases = new Set<number>();
  let across=0, along=0, least=1, highest=0;
  for (let i=0;i<index.count;i++) {
    const j=index.getX(i), id=hinge.getW(j);
    roles.set(id,(roles.get(id)??0) | (1 << hinge.getX(j)));
    phases.add(hinge.getZ(j));
    across=Math.max(across,Math.abs(offset.getX(j)+p.getX(j)));
    along=Math.max(along,Math.abs(offset.getZ(j)+p.getZ(j)));
    highest=Math.max(highest,Math.abs(offset.getY(j)+p.getY(j)));
    least=Math.min(least,Math.hypot(n.getX(j),n.getY(j),n.getZ(j)));
    if (hinge.getX(j)===1) {
      // Sweep over the entire wingbeat, then the full range of yaw
      // before passing. Bounding the two independently is conservative.
      const x=Math.abs(p.getX(j)), y=p.getY(j), z=Math.abs(p.getZ(j));
      const ox=Math.abs(offset.getX(j)), oy=Math.abs(offset.getY(j)), oz=Math.abs(offset.getZ(j));
      const span=Math.hypot(x-0.031,y-0.033);
      const dx=span+0.031, dz=z+0.019*hinge.getY(j);
      const lift=Math.min(Math.PI/2,0.78+Math.atan2(Math.abs(y-0.033),Math.abs(x-0.031)));
      const turn=Math.min(0.98,Math.atan2(dx,dz));
      across=Math.max(across,ox+0.145*(1-ox)+Math.hypot(dx,dz));
      highest=Math.max(highest,oy+0.013+0.033+span*Math.sin(lift)+z*0.157);
      along=Math.max(along,oz+0.019+dx*Math.sin(turn)+dz*Math.cos(turn));
    }
  }
  expect(roles.size).toBe(7);
  expect(phases.size).toBe(7);
  expect([...roles.values()].every(mask=>mask===15)).toBe(true);
  expect(least).toBeGreaterThan(0.99);
  expect(across).toBeLessThan(1.17);
  expect(along).toBeLessThan(0.67);
  expect(highest).toBeLessThan(0.42);
  expect(index.count / 3).toBeLessThan(10000);
  geometry.dispose();
});
