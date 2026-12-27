// The true mirrored picture for wet ground. The street is drawn once more by a camera that stands as far below the road as ours stands above it.
// It sees what a puddle sees. The ground asks it where its ray ends, for every ray it needs: straight ones in the puddles, a tall narrow bundle on
// rough stone, because a rough floor seen at a low angle smears a lamp towards the eye and hardly sideways.
import { Box3, type BufferGeometry, DepthTexture, FloatType, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, type Mesh, MultiplyBlending, NearestFilter, type Object3D, PerspectiveCamera, type Scene, type Texture, Vector2, Vector3, Vector4 } from 'three';
import { RenderTarget, type WebGPURenderer } from 'three/webgpu';
import { type N, t } from '../materials/tsl';
import { PASSED, PASSER } from './contacts';
import { dice, fetch } from './gpu';
import { LATE } from './image';

const { vec2, vec3, vec4, float, ivec2, uniform, Fn, texture, renderGroup, screenCoordinate, smoothstep, select, If } = t;
/** Objects on this layer are left out. */
export const NO_MIRROR = 11;


/** Square metres of surface over the square of the distance. Below this a thing is left out: 0.004 is a square of 30 dots seen from the front, and houses are seen from the side. */
const LEAST = 0.004;
/** Never in the mirror: the felt under tyres, and ropes and wires (S3), which at half the size were a row of single dots across a puddle. */
const THIN = /contact$|^machines\.rope_/;
const first4 = new Matrix4(), size4 = new Matrix4(), none = new Vector3();
const areas = new WeakMap<BufferGeometry, number>(), box = new Box3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
function area(g: BufferGeometry): number {
  const known = areas.get(g), at = g.getAttribute('position'), { index } = g;
  if (known !== undefined || !at) return known ?? 0;
  let sum = 0;
  const n = index ? index.count : at.count, i = (k: number) => (index ? index.getX(k) : k);
  for (let k = 0; k + 2 < n; k += 3) { a.fromBufferAttribute(at, i(k)); b.fromBufferAttribute(at, i(k + 1)).sub(a); c.fromBufferAttribute(at, i(k + 2)).sub(a); sum += b.cross(c).length() / 2; }
  areas.set(g, sum);
  return sum;
}
const coarseOf = (m: Mesh): BufferGeometry | undefined => [m.userData['coarse'], m.geometry?.userData['coarse']].find((g) => (g as BufferGeometry | undefined)?.isBufferGeometry === true) as BufferGeometry | undefined;
export class Mirror {
  /** Colour and movement, the same kind of target as the picture's, so that both use the same shaders. Nobody reads the movement. */
  readonly target: RenderTarget;
  /** The same colour and depth alone, for the late things: their shaders know no movement. */
  readonly over: RenderTarget;
  readonly camera = new PerspectiveCamera();
  private readonly map: N;
  private readonly depth: DepthTexture;
  private readonly view: N = uniform(new Matrix4()).setGroup(renderGroup);
  private readonly eye: N = uniform(new Vector4()).setGroup(renderGroup); // where it stands, near
  private readonly ahead: N = uniform(new Vector4()).setGroup(renderGroup); // where it looks, far
  private readonly size: N = uniform(new Vector4(1, 1, 1, 0)).setGroup(renderGroup); // width, height, pixels per radian, how much it counts
  readonly frame: N = uniform(0).setGroup(renderGroup);
  /** For what moves in the mirror: its camera without the jitter, now and one picture ago, told from today's origin. */
  private readonly plain: N = uniform(new Matrix4()).setGroup(renderGroup);
  private readonly before: N = uniform(new Matrix4()).setGroup(renderGroup);
  private readonly level: N = uniform(new Vector4()).setGroup(renderGroup); // height of the floor now, then, height of our eye then
  private readonly her: N = uniform(new Vector4()).setGroup(renderGroup); // her middle, and how far it reaches
  private readonly step: N = uniform(new Vector3()).setGroup(renderGroup); // how far she went since then
  /** 0: water moves as the ground does, for comparisons. */
  readonly steady: N = uniform(1).setGroup(renderGroup);
  private readonly was = { matrix: new Matrix4(), offset: new Vector3(), her: new Vector3(), floor: 0, eye: 0 };
  private readonly jitter = new Vector2();
  on = true;

  /** `share`: of the picture's height. `taps`: looks for one rough pixel. */
  constructor(private share: number, private taps: number) {
    const depth = new DepthTexture(1, 1, FloatType);
    depth.name = 'mirror depth';
    depth.minFilter = depth.magFilter = NearestFilter;
    this.target = new RenderTarget(1, 1, { count: 2, type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthTexture: depth });
    const [seen, moved] = this.target.textures as [Texture, Texture];
    seen.name = 'output';
    Object.assign(moved, { name: 'velocity', generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter });
    this.over = new RenderTarget(1, 1, { type: HalfFloatType, depthTexture: depth }); // depth stays the target's own
    this.over.textures[0] = seen;
    this.map = texture(this.target.texture);
    this.depth = depth;
    this.camera.matrixAutoUpdate = this.camera.matrixWorldAutoUpdate = false;
    this.camera.userData['mirror'] = true;
  }
  /** Colour alone, for machines on which movement is drawn afterwards (follow.ts). */
  alone(): void { this.target.textures.length = 1; }
  setTier(share: number, taps: number): void { this.share = share; this.taps = taps; }
  resize(width: number, height: number): void {
    const w = Math.max(8, Math.round(width * this.share)), h = Math.max(8, Math.round(height * this.share));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
  }

  /** `floor`: height of the ground in the world. Leaves the picture on the card for the materials. `offset`: where the origin of the world is, `her`: her middle. */
  place(eye: PerspectiveCamera, floor: number, frame: number, offset = none, her = none): void {
    const c = this.camera, { width, height } = this.target, m = eye.matrixWorld.elements;
    // Our camera turned over at the floor, and then its own up turned round again so that left and right stay what they are.
    const e = c.matrixWorld.elements;
    for (let i = 0; i < 16; i++) e[i] = m[i]!;
    e[1] = -m[1]!; e[9] = -m[9]!; // right, back
    e[4] = -m[4]!; e[6] = -m[6]!; // up: x and z change sign, y changes twice
    e[13] = 2 * floor - m[13]!;
    c.matrix.copy(c.matrixWorld);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    Object.assign(c, { near: eye.near, far: eye.far, fov: eye.fov, aspect: eye.aspect, coordinateSystem: eye.coordinateSystem });
    (c as N)._reversedDepth = (eye as N)._reversedDepth;
    c.position.setFromMatrixPosition(c.matrixWorld);
    const p = c.projectionMatrix.copy(eye.projectionMatrix).elements;
    // Half a pixel hither and thither, so that the temporal filter smooths the mirrored edges too.
    const n = (frame % 8) + 1;
    this.jitter.set(((n * 0.7548776662) % 1) - 0.5, ((n * 0.5698402910) % 1) - 0.5);
    p[9] = -p[9]!; // a lens that was moved up looks down in here
    if (offset !== none) this.remember(floor, frame, offset, her); // not when only shaders are built
    p[8] = p[8]! + (this.jitter.x * 2) / width;
    p[9] = p[9]! + (this.jitter.y * 2) / height;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    (this.view.value as Matrix4).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    (this.eye.value as Vector4).set(e[12]!, e[13]!, e[14]!, eye.near);
    (this.ahead.value as Vector4).set(-e[8]!, -e[9]!, -e[10]!, eye.far);
    (this.size.value as Vector4).set(width, height, (height / 2) * p[5]!, this.on && e[13]! < floor ? 1 : 0);
    this.frame.value = frame % 1024;
  }
  private remember(floor: number, frame: number, offset: Vector3, her: Vector3): void {
    const { was, camera: c } = this, plain = (this.plain.value as Matrix4).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), high = 2 * floor - c.matrixWorld.elements[13]!;
    if (frame === 0) { was.matrix.copy(plain); was.offset.copy(offset); was.her.copy(her); was.floor = floor; was.eye = high; }
    // What stands at x today stood at x less the shift of the origin in the numbers of the last picture.
    a.subVectors(offset, was.offset);
    (this.before.value as Matrix4).multiplyMatrices(was.matrix, first4.makeTranslation(-a.x, -a.y, -a.z));
    (this.level.value as Vector4).set(floor, was.floor + a.y, was.eye + a.y, 0);
    (this.step.value as Vector3).subVectors(her, was.her).sub(a);
    (this.her.value as Vector4).set(her.x, her.y, her.z, 1.5);
    was.matrix.copy(plain); was.offset.copy(offset); was.her.copy(her); was.floor = floor; was.eye = high;
  }
  /** `motion`: what a material writes into the picture. `late`: whether anything is on the late layer; jets and spray stand in the puddles too. */
  draw(renderer: WebGPURenderer, scene: Scene, motion: N, late: boolean): void {
    if ((this.size.value as Vector4).w === 0) return;
    const back = this.coarsen(this.simple), seen = this.target.texture as Texture & N, { autoClear } = renderer;
    this.passes(renderer, motion, late, (last) => {
      seen.mipmapsAutoUpdate = last; // the smaller pictures once, when all is in it
      renderer.render(scene, this.camera);
      renderer.autoClear = false;
    });
    renderer.autoClear = autoClear;
    back();
  }
  /** Solid things and panes first, then the late ones over them. For drawing as for building the shaders. */
  passes(renderer: WebGPURenderer, motion: N, late: boolean, work: (last: boolean) => void): void {
    const r = renderer as WebGPURenderer & N, { target, over, camera: { layers } } = this, two = target.textures.length > 1;
    layers.set(0);
    if (!two) layers.enable(LATE);
    r.setMRT(two ? motion : null);
    r.setRenderTarget(target);
    work(!two || !late);
    r.setMRT(null);
    if (!two || !late) return;
    layers.set(LATE);
    shareTarget(renderer, target, over);
    r.setRenderTarget(over);
    work(true);
  }
  /**
   * Things that brought a coarse version of themselves: `geometry.userData.coarse`, or `userData.coarse` of a mesh that is never cloned.
   * three copies the userData of a mesh through JSON, and a shape does not survive that; the geometry is shared by all clones.
   */
  private simple: Mesh[] = [];
  gather(scene: Object3D, eye: Vector3): void { if (!this.on) return; this.left.clear(); this.worth.clear(); this.simple = this.sorted(scene, eye, this.left, this.worth); }
  /** How large each thing stands in the mirror, for when there are more of them than it may draw (walk.ts). What is not in here is always drawn. */
  readonly worth = new Map<Object3D, number>();
  /** Those with a coarse version. `left` gets what the mirror does without. */
  sorted(scene: Object3D, eye: Vector3, left = new Set<Object3D>(), worth = new Map<Object3D, number>()): Mesh[] {
    const found: Mesh[] = [];
    const walk = (o: Object3D): void => {
      const m = o as Mesh;
      if (m.isMesh && m.geometry) {
        const coarse = coarseOf(m), g = coarse ?? m.geometry, material = m.material as N, hers = material.userData?.hers === true; // she is always in it: by a name she had once, half of her was missing in the water
        if (coarse) found.push(m);
        const alone = (m as N).isInstancedMesh !== true;
        if (alone) size4.copy(m.matrixWorld); else size4.multiplyMatrices(m.matrixWorld, (m as N).getMatrixAt(0, first4) ?? first4);
        const drawn = area(g) * Math.cbrt(size4.determinant() ** 2); // always asked, so that nothing is counted in play
        if (material.userData?.id === 'shopGlass' || material.userData?.ground === true || THIN.test(m.name) || material.blending === MultiplyBlending) left.add(o);
        else if (!hers && !m.layers.isEnabled(LATE) && m.frustumCulled !== false && drawn > 0) {
          // Instances may stand close by, so of those only the small ones go. A piece of the street stands where it stands.
          let away = 11;
          if (alone) {
            if (g.boundingBox === null) g.computeBoundingBox();
            away = Math.max(8, box.copy(g.boundingBox!).applyMatrix4(m.matrixWorld).distanceToPoint(eye));
          }
          if (drawn / (away * away) < (away > 180 ? 12 : 1) * LEAST) left.add(o);
          // A dark pane mirrored in the water is a dark hole with a little sky in it: the first to go.
          else worth.set(o, (drawn / (away * away)) * (/glass/i.test(String(material.userData?.id)) ? 0.25 : 1));
        }
      }
      for (const c of o.children) walk(c);
    };
    walk(scene);
    return found;
  }
  /** What the mirror leaves out: clear panes, the felt under tyres, and all that would be only a few dots down there. */
  readonly left = new Set<Object3D>();
  /** Puts them in place of the fine ones. Gives back what puts it right again. */
  coarsen(list: readonly Mesh[]): () => void {
    const fine = list.map((m) => m.geometry);
    for (const m of list) m.geometry = coarseOf(m) ?? m.geometry;
    return () => list.forEach((m, i) => { m.geometry = fine[i]!; });
  }

  /** How far along `ray` from the ground she stands, 0 when it passes her by. `reach`: how far it is to what the picture shows at a place, `spot`: where a point lies in the picture. */
  private meets(position: N, ray: N, start: N, reach: (uv: N) => N, spot: (p: N) => N): N {
    const { eye, ahead, her } = this, middle = her.xyz.sub(eye.xyz).dot(ahead.xyz).sub(start).div(ray.dot(ahead.xyz).max(0.05)).toVar();
    const there = reach(spot(position.add(ray.mul(middle)))).toVar();
    return select(middle.greaterThan(0).and(there.sub(middle).abs().lessThan(0.8)), there, 0);
  }
  /**
   * What the ground mirrors, and how sure that is (0 beside the picture). `position` on the ground, `water` the leaning normal of the film of water,
   * `stone` that of the wet stone, `rough` its roughness. Call it inside a `Fn`.
   */
  look(position: N, water: N, stone: N, rough: N): { wet: N; dull: N; sure: N; sureDull: N; dist: N } {
    const { map, view, eye, ahead, size } = this;
    const from = position.sub(eye.xyz).toVar(), way = from.length().toVar(), start = from.dot(ahead.xyz).toVar();
    const project = (q: N): N => { const c = view.mul(vec4(q, 1)).toVar(); return vec3(c.x.div(c.w).mul(0.5).add(0.5), c.y.div(c.w).mul(-0.5).add(0.5), c.w); };
    // Water at the edge of the picture looks a little past it: there the last pixel is far better than the coarse round picture.
    const inside = (uv: N, past: number): N => { const e = uv.sub(0.5).abs(); return smoothstep(0.5 + past, 0.47 + past, e.x.max(e.y)); };
    // How far is it from the ground along `ray` to what the picture shows at `uv`?
    const reach = (uv: N, ray: N): N => {
      const raw = fetch(this.depth, ivec2(uv.clamp(0.001, 0.999).mul(size.xy))).r;
      return eye.w.div(raw.add(eye.w.div(ahead.w))).min(400).sub(start).div(ray.dot(ahead.xyz).max(0.05)).clamp(0.03, 200);
    };
    // Our own ray, going down. Not the picture's turned over: that is right only at the height the picture was made for, and beside the crown the road lies a hand
    // lower. There her mirrored boots stood behind her own, and she had none.
    const seen = position.sub(vec3(eye.x, this.level.x.mul(2).sub(eye.y), eye.z)).normalize().toVar();
    const bounce = (n: N): N => { const r = seen.sub(n.mul(seen.dot(n).mul(2))).toVar(); return vec3(r.x, r.y.abs().max(0.004), r.z).normalize(); };
    const base = project(position).toVar(), dist = reach(base.xy, vec3(seen.x, seen.y.abs(), seen.z)).toVar();
    const h = dice(screenCoordinate, this.frame.add(11)).toVar();
    const flat = vec3(seen.x, 0, seen.z).normalize().toVar();

    // The film of water: nearly a clean mirror.
    const wet = vec3(0).toVar(), sure = float(0).toVar();
    {
      const r = bounce(water).toVar(), again = reach(base.xy, r).toVar(), q = project(position.add(r.mul(again))).toVar();
      for (let i = 0; i < 2; i++) { again.assign(reach(q.xy, r)); q.assign(project(position.add(r.mul(again)))); } // the ray may end somewhere else, look again there
      // Between her and the houses behind her that swings to and fro, and her edge was torn. So ask straight: does the ray meet her?
      const met = this.meets(position, r, start, (uv) => reach(uv, r), (p) => project(p).xy).toVar();
      If(met.greaterThan(0), () => { again.assign(met); q.assign(project(position.add(r.mul(met)))); });
      const lod = again.div(again.add(way)).mul(size.z).mul(0.0014).max(1).log2();
      sure.assign(inside(q.xy, 0.08).mul(size.w));
      wet.assign(map.sample(q.xy.clamp(0.002, 0.998)).level(lod).rgb.min(vec3(4)));
    }
    // Rough wet stone: many small mirrors that lean to and fro. Seen at a low angle that is a tall narrow smear.
    const dull = vec3(0).toVar(), sureDull = float(0).toVar();
    const a = rough.mul(rough).toVar(), n = this.taps;
    const across = a.mul(1.1).mul(dist).div(dist.add(way)).mul(size.z).mul(seen.y.negate().max(0.03)).toVar(); // pixels to the side
    for (let i = 0; i < n; i++) {
      const u = float(i).add(h.x).div(n).mul(0.94).toVar(), lean = a.mul(u.div(u.oneMinus()).sqrt()).min(1.2);
      const s = i % 2 ? 1 : -1, tilt = stone.add(flat.mul(lean.mul(s))).normalize();
      const r = bounce(tilt).toVar(), q = project(position.add(r.mul(dist.max(0.4)))).toVar();
      const span = lean.mul(2.2 / n).mul(dist).div(dist.add(way)).mul(size.z).max(across).max(1);
      const w = inside(q.xy, 0.03).mul(size.w).toVar();
      dull.addAssign(map.sample(q.xy.clamp(0.002, 0.998)).level(span.log2().min(6.5)).rgb.min(vec3(2)).mul(w));
      sureDull.addAssign(w);
    }
    dull.divAssign(sureDull.max(1e-3));
    sureDull.divAssign(n);
    return { wet, dull, sure, sureDull: smoothstep(0.1, 0.6, sureDull), dist };
  }
  /**
   * How far the picture in a puddle moved since the last one, as `velocity` and `velocityViewZ` say it of things. Not the water moves there but what stands in it: a lit
   * window two streets off hardly at all, and she keeps her place in our eye while the road flies past. Told by the water's own movement, the filter smeared both away.
   */
  readonly moved = Fn(([position]: [N]) => {
    const { eye, ahead, size } = this, from = position.sub(eye.xyz).toVar(), way = from.length().toVar(), start = from.dot(ahead.xyz).toVar();
    const down = position.sub(vec3(eye.x, this.level.x.mul(2).sub(eye.y), eye.z)).normalize().toVar(), ray = vec3(down.x, down.y.abs(), down.z).toVar(), seen = position.toVar(), dist = float(0).toVar();
    for (let i = 0; i < 2; i++) { // as in `look`, on level water
      const c = this.view.mul(vec4(seen, 1)).toVar(), uv = vec2(c.x.div(c.w).mul(0.5).add(0.5), c.y.div(c.w).mul(-0.5).add(0.5));
      dist.assign(eye.w.div(fetch(this.depth, ivec2(uv.clamp(0.001, 0.999).mul(size.xy))).r.add(eye.w.div(ahead.w))).min(400).sub(start).div(ray.dot(ahead.xyz).max(0.05)).clamp(0.03, 200));
      seen.assign(position.add(ray.mul(dist)));
    }
    const spot = (p: N): N => { const c = this.view.mul(vec4(p, 1)).toVar(); return vec2(c.x.div(c.w).mul(0.5).add(0.5), c.y.div(c.w).mul(-0.5).add(0.5)); };
    const met = this.meets(position, ray, start, (uv) => eye.w.div(fetch(this.depth, ivec2(uv.clamp(0.001, 0.999).mul(size.xy))).r.add(eye.w.div(ahead.w))).min(400).sub(start).div(ray.dot(ahead.xyz).max(0.05)).clamp(0.03, 200), spot).toVar();
    If(met.greaterThan(0), () => { dist.assign(met); seen.assign(position.add(ray.mul(met))); });
    const far = way.add(dist).toVar();
    const car = seen.sub(PASSER.xyz).toVar(), then = seen.sub(this.step.mul(t['step'](seen.sub(this.her.xyz).length(), this.her.w))).sub(PASSED.mul(t['step'](car.length(), 2.75).mul(PASSER.w))).toVar();
    const now = this.plain.mul(vec4(seen, 1)).toVar(), past = this.before.mul(vec4(then, 1)).toVar(), high = this.level.z.sub(this.level.y).toVar();
    const step = now.xy.div(now.w).sub(past.xy.div(past.w)).toVar();
    // It is upside down in ours. The depth is that of the water, now and there where the ray went through it then.
    return vec3(step.x, step.y.negate(), past.w.mul(high.div(high.add(then.y).sub(this.level.y).max(0.01))).sub(now.w.mul(way.div(far))));
  });
  dispose(): void { this.target.dispose(); }
}
/**
 * Two targets with one texture. three takes a target it has not seen in this size for a new one and makes its textures anew, which would throw away
 * what the first has just drawn. So the second is told that it has this size already.
 */
function shareTarget(renderer: WebGPURenderer, from: RenderTarget, to: RenderTarget): void {
  const { width, height } = from;
  const { _textures: textures, backend } = renderer as N, { texture } = backend.get(from.texture), known = backend.get(to);
  Object.assign(textures.get(to), { width, height, sampleCount: 1 });
  // After High, Low and High again the size is the old one, but the picture is another: what three had noted for the second still names the one thrown away.
  if (known.from !== texture) Object.assign(known, { from: texture, descriptors: undefined });
  if (to.width === width && to.height === height) return;
  Object.assign(to, { width, height }); // not setSize: that gives the textures back
  to.viewport.set(0, 0, width, height);
  to.scissor.set(0, 0, width, height);
}
