import { type Object3D, Raycaster, Vector2 } from 'three';
import type { Engine } from './engine';

export interface Found { x: number; y: number; module: string; object: string; material: string; metres: number; at: [number, number, number]; along: number; beside: number }

const visible = (o: Object3D | null): boolean => !o || (o.visible && visible(o.parent));

/**
 * What stands at these points of the picture, x and y from 0 to 1 from the upper left corner, and whose it is: the nearest things
 * a ray meets, first one first. Things whose corners are placed by a shader are not where the ray looks for them.
 */
export function whatIsAt(engine: Engine, points: ReadonlyArray<readonly [number, number]>, most = 2): Found[][] {
  const ray = new Raycaster(), { camera, scene, ctx } = engine;
  ray.layers.enableAll();
  camera.updateMatrixWorld();
  return points.map(([x, y]) => {
    ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
    const seen = new Set<Object3D>(), found: Found[] = [];
    for (const hit of ray.intersectObjects(scene.children, true)) {
      if (seen.has(hit.object) || !visible(hit.object)) continue;
      seen.add(hit.object);
      const names: string[] = [];
      let module = 'core';
      for (let o: Object3D | null = hit.object; o && o !== scene; o = o.parent) {
        if (o.name) names.unshift(o.name);
        if (o.userData['module']) module = String(o.userData['module']);
        const slot = engine.slots.find((s) => s.ctx.world === o);
        if (slot) module = slot.key;
      }
      const material = (hit.object as unknown as { material?: { name?: string; type: string } | Array<{ name?: string; type: string }> }).material;
      const first = Array.isArray(material) ? material[hit.face?.materialIndex ?? 0] : material;
      found.push({
        x, y, module, object: names.join(' / ') || hit.object.type, material: first?.name || first?.type || '', metres: +hit.distance.toFixed(2),
        at: [hit.point.x, hit.point.y, hit.point.z].map((v) => +v.toFixed(2)) as [number, number, number], along: +(ctx.courier.distance + ctx.courier.position.z - hit.point.z).toFixed(2), beside: +hit.point.x.toFixed(2),
      });
      if (found.length >= most) break;
    }
    return found;
  });
}
