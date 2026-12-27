import { Group, InstancedBufferGeometry, Matrix4, type Mesh, type Texture, Vector3 } from 'three';
import { instanceIndex, renderGroup, uniformArray } from 'three/tsl';
import type { GameContext, HazardModel, HazardSpec, StreetPiece } from '../contracts';
import type { Air } from './air';
import { flockMesh } from './flock';
import { pigeons, steam } from './models';
import { steamMesh } from './steam';

const capacity = 16;

function poses() {
  const matrices = Array.from({length:capacity}, () => new Matrix4());
  const pose = uniformArray<'mat4'>(matrices, 'mat4').setGroup(renderGroup).element(instanceIndex);
  return { matrices, pose };
}

/** All columns share a draw, including the iron at their feet. The
 * other draw is for the birds. Nothing to allocate when a piece moves. */
function batch(ctx: GameContext, mesh: Mesh, block: ReturnType<typeof poses>) {
  const source = mesh.geometry;
  const geometry = new InstancedBufferGeometry();
  for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.getAttribute(name));
  geometry.setIndex(source.getIndex());
  geometry.instanceCount = 0;
  mesh.geometry = geometry;
  mesh.frustumCulled = false;
  mesh.visible = false;
  if (ctx.light.kit) mesh.layers.set(ctx.light.kit.lateLayer);
  ctx.world.add(mesh);
  return {
    ...block, mesh, count: 0,
    publish() {
      geometry.instanceCount = this.count;
      mesh.visible = this.count > 0;
      mesh.position.set(0, 0, 0);
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      if (!Array.isArray(mesh.material)) mesh.material.dispose();
    },
  };
}

/** The opening nearest the grate, measured to its lit extent. Keep
 * the direction local to the piece so rebasing leaves it unchanged. */
export function shopDirection(ctx: GameContext, piece: StreetPiece, spec: HazardSpec) {
  const lights = piece.block ? ctx.layout.blocks[piece.block].lights : undefined;
  const result = new Vector3(spec.x < 0 ? -1 : 1, 0.21, 0);
  let nearest = Infinity;
  if (lights) for (const lamp of lights) {
    if (lamp.kind !== 'shop') continue;
    const along = spec.at - piece.startDistance - lamp.at;
    const z = Math.sign(along) * Math.max(0, Math.abs(along) - lamp.width * 0.5);
    const x = lamp.x - spec.x, y = lamp.y - spec.y;
    const d = x*x + z*z + y*y;
    if (d >= nearest) continue;
    nearest = d;
    result.set(x, y, z);
  }
  return result.normalize();
}

interface Showing {
  piece: StreetPiece;
  spec: HazardSpec;
  model: HazardModel;
  batch: ReturnType<typeof batch>;
  source?: Vector3;
  base: number;
  z: number;
}

export function createHazards(ctx: GameContext, air: Air, noise: Texture) {
  const column = poses(), flock = poses();
  const sources = Array.from({length:capacity}, () => new Vector3());
  const source = uniformArray<'vec3'>(sources, 'vec3').setGroup(renderGroup).element(instanceIndex);
  const vapour = batch(ctx, steamMesh(ctx, air, noise, column.pose, source), column);
  const birds = batch(ctx, flockMesh(ctx, air, flock.pose), flock);
  const active: Showing[] = [];
  const matrices = [new Matrix4()];
  return {
    async prepare(piece: StreetPiece) {
      for (const spec of piece.hazards) {
        if (spec.kind !== 'steam' && spec.kind !== 'pigeons') continue;
        const model = spec.kind === 'steam' ? steam : pigeons;
        const z = piece.startDistance - spec.at;
        const base = ctx.street.roadHeight(spec.at) - piece.entry.elements[13]!;
        const source = model === steam ? shopDirection(ctx, piece, spec) : undefined;
        active.push({ piece, spec, model, batch: model === steam ? vapour : birds, base, z, source });
      }
      return new Group();
    },
    release(id: number) {
      for (let i = active.length - 1; i >= 0; i--) if (active[i]!.piece.id === id) active.splice(i, 1);
    },
    render(time: number) {
      vapour.count = birds.count = 0;
      for (const item of active) {
        const { spec, batch, model, base, z, piece } = item;
        const d = spec.at - ctx.interpolated.distance;
        if (d > 90 || d < -26 || batch.count >= capacity) continue;
        if (item.source) sources[batch.count]!.copy(item.source);
        const m = batch.matrices[batch.count++]!;
        matrices[0] = m;
        model.pose(spec, time, matrices);
        m.elements[12]! += spec.x;
        m.elements[13]! += base;
        m.elements[14]! += z;
        m.premultiply(piece.entry);
      }
      vapour.publish();
      birds.publish();
    },
    dispose() {
      active.length = 0;
      birds.dispose();
      vapour.dispose();
    },
  };
}
