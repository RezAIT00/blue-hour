// Long Exposure: every lamp of the street draws its way through the picture, without a gap however fast she flies. Each picture adds the piece from
// where the lamp was to where it is now; what was there before goes on glowing and fades (image.ts, `trail`).
import { BufferAttribute, CustomBlending, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, MaxEquation, Mesh, OneFactor, OrthographicCamera, type PerspectiveCamera, Vector2, Vector3 } from 'three';
import { NodeMaterial, type RenderTarget, type WebGPURenderer } from 'three/webgpu';
import type { StreetLayout, StreetPiece } from '../contracts';
import { type N, t } from '../materials/tsl';

const { vec2, vec4, attribute, uniform, varying, Fn } = t;
const MOST = 160;
/** How bright a line is: 1 is white in the finished picture. */
const BRIGHT = 4.5;
/** Half as wide as the globe of a street lamp and as a pendant in a shop, metres. The pendants hang so far behind the front and so far apart. */
const GLOBE = 0.1, PENDANT = { half: 0.04, in: 1.6, up: 1.25, apart: 2.6, light: 0.5 };
/** A lamp leaves the more light on the film the longer it stands on one place: a far one draws a bright thread, a near one flies past as a veil one sees through. Seconds that make it white. */
const DWELL = 1 / 110;
/** 3,000 K at luminance 1, a little deeper than the lamp itself: a line was bright only for a moment. */
const TINT = [1.85, 0.87, 0.31] as const;
/** A light that moves: a warning lamp on a load, a headlight. */
export interface Moving { readonly source: object; readonly at: { x: number; y: number; z: number }; readonly color: readonly [number, number, number]; readonly level: number }

/** What shines in the street now. `burns`: see Burning. */
export interface Lit { readonly pieces: ReadonlyArray<StreetPiece>; readonly layout: StreetLayout; readonly burns: ReadonlyMap<string, number>; readonly moving: ReadonlyArray<Moving> }
interface Way { x: number; y: number; w: number; turn: number }

export class Trails {
  private readonly from = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly to = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly tint = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
  private readonly mesh: Mesh;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly size: N = uniform(new Vector2(1, 1));
  private readonly level: N = uniform(1);
  private readonly ways = new Map<unknown, Way>();
  private turn = 0;

  constructor() {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.from.setUsage(DynamicDrawUsage);
    this.to.setUsage(DynamicDrawUsage);
    this.tint.setUsage(DynamicDrawUsage);
    g.setAttribute('trailFrom', this.from);
    g.setAttribute('trailTo', this.to);
    g.setAttribute('trailTint', this.tint);
    g.instanceCount = 0;
    const m = new NodeMaterial();
    m.name = 'light trails, lamps';
    m.depthTest = m.depthWrite = m.fog = false;
    m.transparent = true;
    m.blending = CustomBlending;
    m.blendEquation = m.blendEquationAlpha = MaxEquation;
    m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = OneFactor;
    // Both ends in pixels of the target, x right, y up. z is the half width there, w how bright.
    const a = attribute('trailFrom', 'vec4') as N, b = attribute('trailTo', 'vec4') as N, corner = attribute('position', 'vec3') as N;
    const place = Fn(() => {
      const way = b.xy.sub(a.xy).toVar(), long = way.length().toVar(), along = t['select'](long.greaterThan(1e-3), way.div(long.max(1e-3)), vec2(1, 0)).toVar(), wide = a.z.max(b.z).add(1.5).toVar();
      return t['select'](corner.x.greaterThan(0), b.xy, a.xy).add(along.mul(corner.x.mul(wide))).add(vec2(along.y.negate(), along.x).mul(corner.y.mul(wide)));
    })().toVar();
    const here = varying(place) as N;
    m.vertexNode = vec4(place.div(this.size).mul(2).sub(1), 0, 1);
    const ends = varying(vec4(a.xy, b.xy)) as N, form = varying(vec4(a.zw, b.zw)) as N, tint = varying(attribute('trailTint', 'vec3')) as N;
    m.fragmentNode = Fn(() => {
      const way = ends.zw.sub(ends.xy).toVar(), k = here.sub(ends.xy).dot(way).div(way.dot(way).max(1e-4)).clamp(0, 1).toVar();
      const off = here.sub(ends.xy.add(way.mul(k))).length(), half = t['mix'](form.x, form.z, k).toVar(), light = t['mix'](form.y, form.w, k);
      // White in its middle, amber towards its edge, and never a step between two pixels.
      const share = off.sub(half).negate().add(0.5).clamp(0, 1).toVar(), core = off.div(half.add(0.5)).clamp(0, 1).pow2().mul(-2.6).exp();
      return vec4(tint.mul(share.mul(core).mul(light).mul(this.level)), 1);
    })();
    this.mesh = new Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'light trails, lamps';
  }

  /** Adds what the lamps did since the last picture. `cut`: nobody knows where they were. */
  draw(renderer: WebGPURenderer, target: RenderTarget, camera: PerspectiveCamera, lens: ArrayLike<number>, { pieces, layout, burns, moving }: Lit, exposure: number, cut: boolean, seconds: number): void {
    const { ways, from, to, tint } = this, { width, height } = target, m = camera.matrixWorldInverse.elements, turn = ++this.turn;
    if (cut) ways.clear();
    let n = 0;
    const one = (key: unknown, { x, y, z }: { x: number; y: number; z: number }, size: number, light: number, color: readonly [number, number, number]): void => {
      // Into the space of the lens, then onto the film.
      const u = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, v = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, w = -(m[2]! * x + m[6]! * y + m[10]! * z + m[14]!);
      if (w < 0.4 || w > 150) return;
      const was = ways.get(key), px = ((lens[0]! * u) / w - lens[8]! + 1) * 0.5 * width, py = ((lens[5]! * v) / w - lens[9]! + 1) * 0.5 * height;
      if (was && was.turn === turn - 1 && n < MOST && Math.abs(px - was.x) + Math.abs(py - was.y) < width * 2) {
        const speed = Math.hypot(px - was.x, py - was.y) / Math.max(seconds, 1e-3);
        for (const [end, a, b, away] of [[from, was.x, was.y, was.w], [to, px, py, w]] as const) {
          const half = (size * lens[5]! * height) / 2 / away, thin = Math.max(0.55, Math.min(half, 5)), stays = Math.min(1, (2 * thin) / Math.max(speed, 1) / DWELL); // thinner than a pixel is fainter, not narrower
          end.setXYZW(n, a, b, thin, light * Math.min(1, half / thin) * stays);
        }
        tint.setXYZ(n, color[0], color[1], color[2]);
        n++;
      }
      const now = was ?? { x: 0, y: 0, w: 0, turn: 0 };
      now.x = px; now.y = py; now.w = w; now.turn = turn;
      if (!was) ways.set(key, now);
    };
    for (const p of pieces) {
      const name = p.block ?? p.crossing!, its = p.block ? layout.blocks[p.block] : layout.crossings[p.crossing!];
      for (const l of its.lights ?? []) {
        const light = burns.get(`${name} ${l.name}`) ?? 1;
        if (light < 0.02) continue;
        if (l.kind === 'lamp') { one(`${p.id} ${l.name}`, spot.set(l.x, l.y, -l.at).applyMatrix4(p.entry), GLOBE, light, TINT); continue; }
        const many = Math.max(1, Math.round(l.width / PENDANT.apart));
        for (let i = 0; i < many; i++) one(`${p.id} ${l.name} ${i}`, spot.set(l.x + Math.sign(l.x) * PENDANT.in, l.y + PENDANT.up, -(l.at + ((i + 0.5) / many - 0.5) * l.width)).applyMatrix4(p.entry), PENDANT.half, light * PENDANT.light, TINT);
      }
    }
    for (const l of moving) one(l.source, l.at, 0.05, l.level, l.color);
    for (const [key, w] of ways) if (w.turn < turn - 1) ways.delete(key);
    if (!n) return;
    (this.mesh.geometry as InstancedBufferGeometry).instanceCount = n;
    from.needsUpdate = to.needsUpdate = tint.needsUpdate = true;
    this.size.value.set(width, height);
    this.level.value = BRIGHT / exposure;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(this.mesh as N, this.flat);
    renderer.autoClear = auto;
  }

  /** Built while loading, as everything else. */
  compile(renderer: WebGPURenderer, target: RenderTarget): Promise<unknown> {
    renderer.setRenderTarget(target);
    return renderer.compileAsync(this.mesh as N, this.flat);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as NodeMaterial).dispose();
  }
}
const spot = new Vector3();
