import { BoxGeometry, Group, Matrix4, Mesh, Vector3 } from 'three';
import type { GameContext, HazardModel, HazardSpec, SolidShape, WorldModule } from '../../contracts';

const wave = (h: HazardSpec, t: number) => Math.sin(2 * Math.PI * (h.period ? t / h.period + h.phase : h.phase));
const box = (part: number, a: [number, number, number], b: [number, number, number]): SolidShape => ({ kind: 'box', part, a: new Vector3(...a), b: new Vector3(...b), radius: 0, surface: 'timber' });
/** `y` metres up, moving up and down by `travel`. */
const simple = (kind: HazardModel['kind'], half: [number, number, number], swings: boolean): HazardModel => ({
  kind, parts: ['body'], shapes: [box(0, [0, 0, 0], half)], effect: 'solid',
  pose: (h, t, out) => { const w = wave(h, t) * h.travel; out[0]!.makeTranslation(swings ? w : 0, h.y + (swings ? 0 : w), 0); },
  closed: (h, t, out) => { const w = swings ? 0 : wave(h, t) * h.travel; out.low = h.y + w - half[1]; out.high = h.y + w + half[1]; },
});
const models = [simple('hoist', [1.1, 0.8, 0.9], true), simple('gondola', [2.6, 0.7, 0.5], false), simple('drone', [0.7, 0.3, 0.7], false), simple('tailLift', [1.2, 1.5, 0.8], false)];

/** Boxes that move as the real ones will. */
export const machines = (): WorldModule => {
  const byKind = new Map(models.map((m) => [m.kind, m]));
  const live = new Map<number, Array<{ spec: HazardSpec; mesh: Mesh }>>(), out = [new Matrix4()];
  let ctx: GameContext;
  return {
    name: 'machines', hazards: models, dispose() {},
    async init(c) { ctx = c; },
    async prepare(p) {
      const g = new Group(), list: Array<{ spec: HazardSpec; mesh: Mesh }> = [];
      for (const spec of p.hazards) {
        const model = byKind.get(spec.kind);
        if (!model) continue;
        const half = model.shapes[0]!.b, mesh = new Mesh(new BoxGeometry(half.x * 2, half.y * 2, half.z * 2), ctx.materials.get({ key: 'grey.hazard', id: 'timber', params: { color: 0xc98a2c } }));
        const hold = new Group();
        hold.position.set(spec.x, 0, -(spec.at - p.startDistance));
        hold.add(mesh);
        g.add(hold);
        list.push({ spec, mesh });
      }
      live.set(p.id, list);
      return g;
    },
    release(id) { live.delete(id); },
    render(_ctx, f) {
      for (const list of live.values()) for (const { spec, mesh } of list) {
        byKind.get(spec.kind)!.pose(spec, f.time, out);
        mesh.position.setFromMatrixPosition(out[0]!);
      }
    },
  };
};
