import {
  BufferGeometry, Group, Matrix4, type Material,
} from 'three';
import type { GameContext, WorldModule } from '../../contracts';
import { fixed } from './fixed';
import { hanging } from './hanging';
import { shops } from './shop';
import { pickups } from './pickups';

import { Slots as Batch } from './slots';

/** Moving parts share world-space batches. Static piece-local batches and the
 * sockets that anchor their contacts are kept in fixed.ts. */
export function create(): WorldModule {
  const pool = new Group(), batches: Batch[] = [];
  let sidewalk: ReturnType<typeof fixed>;
  let fronts: ReturnType<typeof shops<Batch>>;
  let marks: ReturnType<typeof pickups<Batch>>;

  function batch(name: string, geo: BufferGeometry, material: Material, decode: Matrix4, count: number): Batch {
    const result=new Batch(name,geo,material,decode,count);
    batches.push(result);
    pool.add(result.node);
    return result;
  }
  function put(b:Batch,matrix:Matrix4,key:number) { b.put(matrix,key); }
  return {
    name: 'objects', hazards: hanging,
    async init(c) {
      pool.name = 'moving street objects';
      c.world.add(pool);
      fronts = shops(c,batch,put);
      marks = pickups(c,batch,put);
      sidewalk = fixed(c);
      await sidewalk.init();
    },
    async prepare(piece) {
      const group = sidewalk.prepare(piece);
      fronts.prepare(piece,group);
      return group;
    },
    release(id) {
      fronts.release(id);
      sidewalk.release(id);
    },
    render(_c, f) {
      // moveWorld translates the children of ctx.world, but the instance
      // matrices below already use the new world coordinates.
      pool.position.set(0,0,0);
      sidewalk.render();
      fronts.render(f.time);
      marks(f.time);
      for (let i=0;i<batches.length;i++)batches[i].finish();
    },
    dispose() {
      marks?.dispose();
      sidewalk?.dispose();
      for (const { node } of batches) {
        node.geometry.userData['coarse']?.dispose();
        node.geometry.dispose();
        node.dispose();
      }
      batches.length = 0;
      pool.removeFromParent();
      pool.clear();
    },
  };
}
