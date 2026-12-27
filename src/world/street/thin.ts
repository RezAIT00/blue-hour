/**
 * The street with half the draws, for weak processors: on Low only (O1, 27 Dec 06:51). High and Medium draw it as before. Owner: O3.
 * 1. All far stretches ahead are one thing per material (`rest`). It shares its corners with the stretches, only the range that is drawn differs.
 * 2. A modelled front far off is one thing and its glass.
 * 3. What lies wholly beside or behind the lens is left out by its box. three asks a ball around it, and the ball of a stretch reaches 20 m past its end.
 * Everything is laid out at the start or while the quality changes, nothing in flight.
 */
import { Box3, BufferAttribute, BufferGeometry, Color, Frustum, Group, Matrix4, Mesh, type Camera, type Object3D, Sphere, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARTS } from './house';

/** One material of the far stretches: `starts[i]` is where stretch i begins in the index, `balls[i]` holds stretches i and later. */
interface Row { readonly all: BufferGeometry; readonly starts: readonly number[]; readonly balls: readonly Sphere[] }
/** Boxes grow by this much, metres: the camera of the last picture is asked, and the full models stand out further than the coarse ones. */
const ROOM = 3;

const view = (all: BufferGeometry, from: number, to: number, ball: Sphere): BufferGeometry => {
  const g = new BufferGeometry();
  g.index = all.index; g.attributes = all.attributes; g.boundingSphere = ball;
  g.setDrawRange(from, to - from);
  return g;
};

/** Old brass by its colour alone, in plain steps. */
const BRASS = [0.3, 0.2, 0.08], ONE = [1, 1, 1];
/** The packed corners of a model as plain numbers, its colours times `dye`. */
const plain = (from: BufferGeometry, dye: readonly number[]): BufferGeometry => {
  const g = new BufferGeometry();
  for (const [name, a] of Object.entries(from.attributes)) {
    const n = a.itemSize, to = new Float32Array(n * a.count);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) to[n * i + c] = name === 'color' ? Math.min(1, a.getComponent(i, c) * dye[c]!) : a.getComponent(i, c);
    g.setAttribute(name, new BufferAttribute(to, n));
  }
  return g.setIndex(from.index);
};

export class Thin {
  private readonly rows = new Map<string, Map<string, Row>>();
  private readonly wholes = new Map<string, BufferGeometry>();
  private readonly boxes = new Map<string, Map<string, Box3>>();
  private readonly frustum = new Frustum();
  private readonly m = new Matrix4();
  private readonly box = new Box3();

  /** Gives a block or a crossing, or a copy of one, what Low draws. The first of a name is measured, it has to lie at the origin. `models`: the modelled fronts, with the paint their iron is multiplied by. */
  lay(o: Object3D, models: ReadonlyMap<string, Color>): void {
    const { name } = o;
    // The parts of a model have only their matrix, nobody has asked for their place in the world yet.
    if (!this.boxes.has(name)) o.updateMatrixWorld(true);
    if (!this.boxes.has(name)) this.boxes.set(name, new Map(o.children.map((c) => [c.name, new Box3().setFromObject(c).expandByScalar(ROOM)])));
    if (o.getObjectByName('part 0 far') && !o.getObjectByName('rest')) this.layRest(o);
    for (const [file, paint] of models) { const far = o.getObjectByName(`${file} far`); if (far && !far.getObjectByName('whole')) this.layWhole(far as Group, file, paint); }
  }

  private layRest(o: Object3D): void {
    const parts = Array.from({ length: PARTS }, (_, i) => o.getObjectByName(`part ${i} far`)!), rest = new Group(), looks = new Map<string, Mesh>();
    for (const p of parts) for (const m of p.children as Mesh[]) if (!looks.has(m.name)) looks.set(m.name, m);
    let rows = this.rows.get(o.name);
    if (!rows) {
      this.rows.set(o.name, (rows = new Map()));
      for (const name of looks.keys()) {
        const shapes = parts.map((p) => (p.getObjectByName(name) as Mesh | undefined)?.geometry), there = shapes.filter((g) => g !== undefined), starts = [0], balls: Sphere[] = [], box = new Box3();
        for (const g of shapes) { starts.push(starts.at(-1)! + (g?.index?.count ?? 0)); g?.computeBoundingBox(); }
        for (let i = PARTS - 1; i >= 0; i--) { const b = shapes[i]?.boundingBox; if (b) box.union(b); balls[i] = box.getBoundingSphere(new Sphere()); }
        rows.set(name, { all: mergeGeometries(there), starts, balls });
      }
    }
    rest.name = 'rest'; rest.visible = false;
    for (const [name, like] of looks) {
      const { all, starts, balls } = rows.get(name)!, m = new Mesh(view(all, 0, starts[PARTS]!, balls[0]!), like.material);
      m.name = name; m.castShadow = like.castShadow; m.receiveShadow = like.receiveShadow; m.matrixAutoUpdate = false;
      rest.add(m);
    }
    o.add(rest);
  }

  /** Sashes, slate, brass and steel in the paint of the iron: from 40 m on nobody sees of what they are, only their colour. */
  private layWhole(far: Group, file: string, paint: Color): void {
    const iron = far.getObjectByName('iron') as Mesh | undefined, others = far.children.filter((m) => m !== iron && m.name !== 'glass') as Mesh[];
    if (!iron || !others.length || others.some((m) => !m.matrix.equals(iron.matrix))) return;
    let g = this.wholes.get(file);
    if (!g) this.wholes.set(file, (g = mergeGeometries([iron, ...others].map((m) => plain(m.geometry, m === iron ? ONE : [0, 1, 2].map((c) => (m.name === 'brass' ? BRASS[c]! : 1) / paint.toArray()[c]!))))));
    const m = new Mesh(g, iron.material);
    m.name = 'whole'; m.castShadow = iron.castShadow; m.receiveShadow = true; m.matrixAutoUpdate = false; m.matrix.copy(iron.matrix); m.visible = false;
    far.add(m);
  }

  /** A fresh copy gets ranges of its own: the same block can stand twice in the street. */
  part(o: Object3D): void {
    for (const m of (o.getObjectByName('rest')?.children ?? []) as Mesh[]) { const { all, starts, balls } = this.rows.get(o.name)!.get(m.name)!; m.geometry = view(all, 0, starts[PARTS]!, balls[0]!); }
  }

  /** The stretches from `first` on are drawn as one. */
  show(rest: Object3D, block: string, first: number): void {
    const rows = this.rows.get(block)!;
    rest.visible = first < PARTS;
    if (!rest.visible) return;
    for (const m of rest.children as Mesh[]) {
      const { starts, balls } = rows.get(m.name)!, from = starts[first]!, count = starts[PARTS]! - from;
      m.visible = count > 0;
      if (m.geometry.drawRange.start !== from) { m.geometry.setDrawRange(from, count); m.geometry.boundingSphere = balls[first]!; }
    }
  }

  look(camera: Camera): void {
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  }
  /** Is anything of this child of a block or crossing before the lens? */
  seen(block: string, child: string, at: Vector3): boolean {
    const own = this.boxes.get(block)?.get(child);
    return !own || this.frustum.intersectsBox(this.box.copy(own).translate(at));
  }
  dispose(): void {
    for (const rows of this.rows.values()) for (const r of rows.values()) r.all.dispose();
    for (const g of this.wholes.values()) g.dispose();
  }
}
