// From the drawn scene to the finished picture: temporal filter, motion blur, late sprays, the lens, exposure, tone curve, grain.
import { DepthTexture, FloatType, HalfFloatType, Matrix4, NearestFilter, PerspectiveCamera, type Scene, type Texture, Vector2, Vector3, Vector4 } from 'three';
import { BlendMode, NodeMaterial, RenderTarget, type WebGPURenderer } from 'three/webgpu';
import { type N, t } from '../materials/tsl';
import { Follow, hers, MARK, shadowed, unmarked } from './follow';
import { dice, fetch, grain, plate, Step } from './gpu';
import { type Lit, Trails } from './trails';

const { vec2, vec3, vec4, float, ivec2, Fn, uniform, texture, mix, screenCoordinate, Loop, If, int, velocity, velocityViewZ, output, mrt } = t;

/** Rows of the picture the materials are drawn into, the same number in every pass. */
export const pictureHeight: N = uniform(1080).setGroup(t['renderGroup']);
export const LATE = 12;
/** Side of the squares in which the motion blur looks for the fastest thing: as far as the longest smear reaches to one side. */
const TILE = 24;

/** Scene light to picture: 1 is white. The street at blue hour has some 3 cd/m2, so this is a large number. */
export const exposure: N = uniform(600).setGroup(t['renderGroup']);
/** What the camera takes for white, linear sRGB, luminance 1. Each time of the night has its own (TIMES in sky.ts). */
export const WHITE: N = uniform(new Vector3(0.734, 1.052, 1.623)).setGroup(t['renderGroup']);
const luma = (c: N): N => c.dot(vec3(0.2126, 0.7152, 0.0722));
/** Bright pixels must not outvote their neighbours while filtering. */
/** How far the past may stray from what lies round a pixel now, as a share of a middle grey. It was a fixed 0.0001, which at our exposure is a seventh of a bright sky: a rope at first light drew its last dozen places behind it, and on a dark road nothing was ever refused. */
export const STRAY: N = uniform(0.004);
/** 0: the shutter opens and closes at once, 1: softly. A hard one leaves regular rows of stones as bands across the smear, and with the threads of single bright points the road looked like woven cloth (O1). */
export const SOFT: N = uniform(1);
const tame = (c: N): N => c.div(luma(c).mul(exposure).mul(1.6).add(1));
const wild = (c: N): N => c.div(luma(c).mul(exposure).mul(1.6).oneMinus().max(0.004));
const toYcc = (c: N): N => vec3(c.dot(vec3(0.25, 0.5, 0.25)), c.dot(vec3(0.5, 0, -0.5)), c.dot(vec3(-0.25, 0.5, -0.25)));
const fromYcc = (c: N): N => vec3(c.x.add(c.y).sub(c.z), c.x.add(c.z), c.x.sub(c.y).sub(c.z));
const halton = (i: number, base: number) => {
  let f = 1, r = 0;
  for (let n = i; n > 0; n = Math.floor(n / base)) { f /= base; r += f * (n % base); }
  return r;
};

/**
 * What every material writes besides its colour: how far it moved since the last frame (xy in halves of the picture, z in metres of depth).
 * What is hers carries a mark in z (follow.ts). Things that blend leave it alone, so what is behind them keeps its own movement;
 * but what stands in the depth picture must say how it moved, blended or not: the hoist's rope counted as standing still and had steps along its edge.
 */
export function motionOutput(): N {
  const moved = Fn((_: N, builder: N) => {
    const solid = builder.material.transparent !== true || builder.material.depthWrite === true, water = (builder.material.userData['moved'] as (() => { move: N; share: N; fleeting: N } | null) | undefined)?.();
    if (solid && water) { const { move, share, fleeting } = water; return vec4(mix(vec3(velocity.xy, velocityViewZ), move, share).sub(vec3(0, 0, fleeting.mul(MARK))), 1); }
    return solid ? vec4(velocity.xy, hers(builder.material) ? velocityViewZ.add(MARK) : velocityViewZ, 1) : vec4(0);
  })();
  const node = mrt({ output, velocity: moved });
  node.setBlendMode('velocity', new (BlendMode as N)());
  node.setClearColor('velocity', 0x000000, 0);
  return node;
}

/** Colour alone, for machines on which movement is drawn afterwards (follow.ts). */
const colourOutput = (): N => mrt({ output });

export interface Look {
  /** Share of the picture's size that the scene is drawn at. */
  scale: number;
  blurTaps: number;
}

export class Image {
  readonly scene: RenderTarget;
  readonly depth: DepthTexture;
  /** What a material writes into the picture. */
  readonly motion: N;
  /** How far every pixel moved. Beside the colour, or drawn after it. */
  readonly moved: Texture;
  readonly follow: Follow | null;
  /** The picture of now, and a copy of the one before. They keep their places: whatever reads another texture each frame can never rest (quiet.ts). */
  private readonly history: [RenderTarget, RenderTarget];
  private readonly tiles: RenderTarget;
  private readonly around: RenderTarget;
  /** For every pixel the movement and the distance of the nearest thing that has a part in its colour. */
  private readonly rim: RenderTarget;
  private readonly moving: RenderTarget;
  /** Light that the glass of the lens scatters, from half the size of the picture down to a 64th. */
  private readonly halo: RenderTarget[] = [];
  private readonly haloDown: Step[] = [];
  private readonly haloUp: Step[] = [];
  readonly late: RenderTarget;

  private readonly steps: Record<'filter' | 'expose' | 'trail' | 'rim' | 'tile' | 'around' | 'blur' | 'finish' | 'depth', Step>;
  private readonly pastMap: N;
  private readonly lastMap: N;
  private readonly blurSource: N;

  readonly jitter = new Vector2();
  // These two are read by the ground too (what the mirror shows, by the depth of the picture). As numbers of its own they would keep it from ever coming to rest.
  private readonly jitterNode: N = uniform(new Vector2()).setGroup(t['renderGroup']);
  private readonly inSize: N = uniform(new Vector2(1, 1));
  private readonly outSize: N = uniform(new Vector2(1, 1));
  private readonly frame: N = uniform(0);
  private readonly fresh: N = uniform(1);
  // Numbers and not constants: Direct3D's compiler rolls a loop of known length out, and took half a minute over the meter's 2,304 rounds.
  private readonly tileLooks: N = uniform(64);
  private readonly shutter: N = uniform(0.5);
  /** Long Exposure: what every light has drawn on its way through the picture, now and before. x how much of it is seen, y what is left of it since the last picture. */
  private readonly trails: [RenderTarget, RenderTarget];
  private readonly drawn: N = uniform(new Vector2(0, 0));
  private readonly lines = new Trails();
  /** Share of the picture of now while the player takes a photograph. */
  private readonly part: N = uniform(1);
  /** Pixels a point is smeared for each 1/metre it lies out of focus, and 1 / distance in focus. */
  private readonly soft: N = uniform(new Vector2(0, 0));
  /** Turns a far pixel into where it was a frame ago. */
  private readonly back: N = uniform(new Matrix4());
  private readonly lens: N = uniform(new Vector4(0.05, 20000, 1, 1)).setGroup(t['renderGroup']);
  private readonly lensStrength: N = uniform(0);
  private readonly lensMap: N;
  private readonly before = { matrix: new Matrix4(), set: false };
  private readonly plain = new Matrix4();
  private readonly lateCamera = new PerspectiveCamera();
  /** Whether anything is on the late layer. */
  hasLate = false;
  /** Set by the lab: times a step, or shows something else than the finished picture. */
  watch: ((name: string, work: () => void) => void) | null = null;
  view: 'motion' | 'raw' | 'depth' | null = null;
  private readonly views = new Map<string, Step>();

  /** `apart`: colour first, movement after it. See follow.ts. */
  constructor(private readonly renderer: WebGPURenderer, private look: Look, black: Texture, apart = false) {
    this.depth = new DepthTexture(1, 1, FloatType);
    this.depth.name = 'depth';
    this.depth.minFilter = this.depth.magFilter = NearestFilter;
    this.scene = new RenderTarget(1, 1, { count: apart ? 1 : 2, type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthTexture: this.depth });
    this.scene.textures[0]!.name = 'output';
    this.motion = apart ? colourOutput() : motionOutput();
    this.follow = apart ? new Follow(this.depth, (raw) => this.distance(raw), this.jitterNode, this.inSize, this.lens) : null;
    this.moved = this.follow ? this.follow.target.texture : this.scene.textures[1]!;
    this.moved.name = 'velocity';
    const pair = (name: string, w: number, h: number): [RenderTarget, RenderTarget] => [plate(`${name} a`, w, h), plate(`${name} b`, w, h)];
    this.history = pair('history', 1, 1);
    this.tiles = plate('motion tiles', 1, 1, { nearest: true });
    this.around = plate('motion around', 1, 1, { nearest: true });
    this.rim = plate('motion rim', 1, 1, { nearest: true });
    this.moving = plate('motion blur', 1, 1);
    this.trails = pair('light trails', 1, 1);
    for (let i = 0; i < HALO; i++) this.halo.push(plate(`halo ${i}`, 1, 1));
    this.late = new RenderTarget(1, 1, { type: HalfFloatType, depthTexture: new DepthTexture(1, 1, FloatType) });
    this.late.texture.name = 'output';
    this.lateCamera.layers.set(LATE);

    this.pastMap = texture(this.history[1].texture);
    this.lastMap = texture(this.history[0].texture);
    this.blurSource = texture(this.history[0].texture);
    this.lensMap = texture(black);
    this.steps = {
      filter: new Step('temporal filter', this.filter()),
      rim: new Step('motion rim', this.nearest()),
      tile: new Step('motion tiles', this.tile()),
      around: new Step('motion around', this.spread()),
      blur: new Step('motion blur', this.blur()),
      trail: new Step('light trails', this.trail()),
      expose: new Step('exposure on exposure', this.expose()),
      finish: new Step('finish', this.finish()),
      depth: new Step('late depth', vec4(0)),
    };
    for (let i = 0; i < HALO; i++) this.haloDown.push(new Step(`halo down ${i}`, this.shrink(i ? this.halo[i - 1]!.texture : this.moving.texture, i === 0)));
    for (let i = HALO - 2; i >= 0; i--) {
      const step = new Step(`halo up ${i}`, this.grow(this.halo[i + 1]!.texture));
      const m = step.quad.material as NodeMaterial;
      m.transparent = true;
      m.blending = 5; // custom: a share of the smaller one over the larger one
      m.blendSrc = 204; // source alpha
      m.blendDst = 205; // one minus source alpha
      this.haloUp.push(step);
    }
    const fill = this.steps.depth.quad.material as NodeMaterial;
    fill.depthNode = Fn(() => {
      const at = screenCoordinate.xy.div(this.outSize).mul(this.inSize).sub(this.jitterNode).toVar();
      const d = (x: number, y: number): N => fetch(this.depth, ivec2(at.add(vec2(x, y)).clamp(vec2(0), this.inSize.sub(1)))).r;
      // A crack one pixel wide, between lid and eye or between two locks, is closed: a strand at the back of her head came through it as a hard black dot.
      return d(0, 0).max(d(-1, 0).min(d(1, 0)).max(d(0, -1).min(d(0, 1))));
    })();
    fill.depthTest = true;
    fill.depthFunc = 1; // always
    fill.depthWrite = true;
    fill.colorWrite = false;
  }

  /** The last finished picture, for mirrors. Alpha is the distance along the view. */
  get last(): N { return this.lastMap; }
  /**
   * True when anything changed its size. `fineness`: share of the tier's size, 0.6 to 1, for a card that is too slow. Then only the drawn scene
   * changes, the finished picture and all it remembers of the past stay, and nobody sees the step. No shader depends on it.
   */
  resize(width: number, height: number, fineness = 1): boolean {
    const share = this.look.scale * fineness, w = Math.max(8, Math.round(width * share)), h = Math.max(8, Math.round(height * share));
    const inner = this.scene.width !== w || this.scene.height !== h, outer = this.moving.width !== width || this.moving.height !== height;
    if (inner) {
      this.scene.setSize(w, h);
      this.follow?.target.setSize(w, h);
      this.rim.setSize(w, h);
      this.tiles.setSize(Math.ceil(w / TILE), Math.ceil(h / TILE));
      this.around.setSize(Math.ceil(w / TILE), Math.ceil(h / TILE));
      (this.inSize.value as Vector2).set(w, h);
      pictureHeight.value = h;
    }
    if (outer) {
      for (const p of [...this.history, this.moving, this.late]) p.setSize(width, height);
      for (const p of this.trails) p.setSize(Math.max(2, width >> 1), Math.max(2, height >> 1));
      this.halo.forEach((p, i) => p.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
      (this.outSize.value as Vector2).set(width, height);
      this.before.set = false;
    }
    return inner || outer;
  }
  /** Another tier. The next `resize` follows. */
  setLook(look: Look): void {
    const { blurTaps } = this.look;
    this.look = look;
    if (blurTaps === look.blurTaps) return;
    this.steps.blur.dispose();
    this.steps.blur = new Step('motion blur', this.blur());
  }
  /** Forget the past: a new run, a cut. */
  cut(): void { this.before.set = false; }

  // ---------- The frame ----------

  /** Moves the camera by less than a pixel, differently each frame. */
  shake(camera: PerspectiveCamera, frame: number): Matrix4 {
    const n = 16, i = (frame % n) + 1;
    this.jitter.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5);
    (this.jitterNode.value as Vector2).copy(this.jitter);
    this.frame.value = frame % 1024;
    this.plain.copy(camera.projectionMatrix);
    // Straight into the matrix, so that a lens somebody has shifted stays shifted.
    const e = camera.projectionMatrix.elements;
    e[8] = e[8]! + (2 * this.jitter.x) / this.scene.width;
    e[9] = e[9]! - (2 * this.jitter.y) / this.scene.height;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    (velocity as N).setProjectionMatrix(this.plain);
    return this.plain;
  }
  /** The finished picture without the late layer: for heat haze, which draws it once more a little displaced. */
  behindLate(uv: N): N { return texture(this.moving.texture, uv).level(0).rgb; }
  /** Metres along the view to the nearest solid thing behind the late layer, where the late picture itself is cut off. */
  depthLate(uv: N): N { return this.distance(fetch(this.depth, ivec2(uv.mul(this.inSize).sub(this.jitterNode).clamp(vec2(0), this.inSize.sub(1)))).r); }
  /** Right after the scene, while the camera is still shaken. `past` takes the world to the last picture. */
  after(scene: Scene, camera: PerspectiveCamera, past: Matrix4, origin: Vector3, all: boolean): void {
    if (!this.follow) return;
    this.see(camera);
    (this.watch ?? ((_: string, work: () => void) => work()))('movement', () => this.follow!.draw(this.renderer, scene, camera, past, origin, all));
  }
  private see(camera: PerspectiveCamera): void {
    (this.lens.value as Vector4).set(camera.near, camera.far, 1 / this.plain.elements[0]!, 1 / this.plain.elements[5]!);
  }
  still(camera: PerspectiveCamera): void {
    camera.projectionMatrix.copy(this.plain);
    camera.projectionMatrixInverse.copy(this.plain).invert();
    (velocity as N).setProjectionMatrix(null);
  }

  /** Everything after the scene is drawn. `share`: see Aperture; null while the game runs. */
  develop(scene: Scene, camera: PerspectiveCamera, share: number | null = null, lens: readonly [number, number] = [0, 0], long = 0, seconds = 0, street: Lit | null = null): void {
    const { renderer, steps } = this, trails = this.drawn.value as Vector2, first = !this.before.set || trails.x === 0;
    trails.set(share === null ? long : 0, trails.x > 0 && this.before.set ? Math.exp(-seconds / TRAIL) : 0);
    // Nothing moves in a photograph, and the walk of the lens is none of its business.
    // After a cut nobody knows how anything moved, so the first picture is sharp.
    this.shutter.value = share === null && this.before.set ? 0.5 + 0.5 * trails.x : 0; // a trail has no gaps: then the shutter stays open from one picture to the next
    this.part.value = share ?? 1;
    (this.soft.value as Vector2).set((lens[0] * this.plain.elements[5]! * this.scene.height) / 2, lens[1]);
    // Where far things were a frame ago: only the camera's turning counts.
    turn.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(this.plain);
    (this.back.value as Matrix4).copy(this.before.set ? this.before.matrix : turn).multiply(turnBack.copy(turn).invert());
    this.before.matrix.copy(turn);
    this.fresh.value = this.before.set ? 0 : 1;
    this.before.set = true;
    this.see(camera);
    const time = this.watch ?? ((_: string, work: () => void) => work());
    const [now, past] = this.history;
    time('temporal filter', () => (share === null || share === 1 ? steps.filter : steps.expose).draw(renderer, now));
    time('motion blur', () => {
      steps.rim.draw(renderer, this.rim);
      steps.tile.draw(renderer, this.tiles);
      steps.around.draw(renderer, this.around);
      steps.blur.draw(renderer, this.moving);
    });
    if (trails.x > 0) {
      steps.trail.draw(renderer, this.trails[0]);
      if (street) this.lines.draw(renderer, this.trails[0], camera, this.plain.elements, street, exposure.value as number, first, seconds);
      renderer.copyTextureToTexture(this.trails[0].texture, this.trails[1].texture);
    }
    time('late', () => this.drawLate(scene, camera));
    time('halo', () => {
      this.haloDown.forEach((s, i) => s.draw(renderer, this.halo[i]!));
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      this.haloUp.forEach((s, i) => s.draw(renderer, this.halo[HALO - 2 - i]!));
      renderer.autoClear = auto;
    });
    time('finish', () => (this.view ? this.debug(this.view) : steps.finish).draw(renderer, null));
    renderer.copyTextureToTexture(now.texture, past.texture);
  }

  private drawLate(scene: Scene, camera: PerspectiveCamera): void {
    const { renderer, late } = this;
    const auto = renderer.autoClear;
    renderer.setRenderTarget(late);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    if (this.hasLate) {
      renderer.autoClear = false;
      this.steps.depth.draw(renderer, late);
      const c = this.lateCamera;
      c.projectionMatrix.copy(this.plain);
      c.projectionMatrixInverse.copy(this.plain).invert();
      c.matrixWorld.copy(camera.matrixWorld);
      c.matrixWorldInverse.copy(camera.matrixWorldInverse);
      c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false;
      c.near = camera.near; c.far = camera.far;
      (c as N).coordinateSystem = camera.coordinateSystem;
      (c as N)._reversedDepth = (camera as N)._reversedDepth;
      const { matrixWorldAutoUpdate } = scene;
      scene.matrixWorldAutoUpdate = false;
      renderer.render(scene, c);
      scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    }
    renderer.autoClear = auto;
  }
  /**
   * What is not drawn while loading, built then all the same: the steps of the photo mode and of Long Exposure. Both came once more in the middle of play, when she took
   * it up for the first time (S5, 02:36): three gives a full-screen step its corners only while it draws, so building ahead made another shader. They are drawn once instead.
   * And the lamps' lines go into a target without depth: about that three asks the canvas when it builds ahead.
   */
  async prepare(): Promise<void> {
    const { renderer, steps } = this, { depth } = renderer as N;
    steps.expose.draw(renderer, this.history[0]);
    steps.trail.draw(renderer, this.trails[0]);
    (renderer as N).depth = false;
    const lines = this.lines.compile(renderer, this.trails[0]);
    (renderer as N).depth = depth; // it was asked at once, not when the shader is written
    await lines;
  }
  get lateCameraForCompile(): PerspectiveCamera { return this.lateCamera; }

  private debug(view: string): Step {
    let step = this.views.get(view);
    if (!step) {
      const texel = ivec2(screenCoordinate.xy.div(this.outSize).mul(this.inSize));
      const px = (): N => fetch(this.moved, texel).xy.mul(vec2(0.5, -0.5)).mul(this.outSize);
      const shown = view === 'motion' ? vec3(px().div(64).add(0.5), 0.5)
        : view === 'depth' ? vec3(this.distance(fetch(this.depth, texel).r).log2().div(12))
          : toneCurve(fetch(this.scene.textures[0]!, texel).rgb.mul(exposure)).pow(vec3(1 / 2.2));
      this.views.set(view, (step = new Step(`view ${view}`, vec4(shown, 1))));
    }
    return step;
  }

  // ---------- Temporal filter ----------

  private distance(raw: N): N { // metres along the view, from reversed depth
    return this.lens.x.div(raw.add(this.lens.x.div(this.lens.y))).min(this.lens.y);
  }

  private filter(): N {
    const color = this.scene.textures[0]!, moved = this.moved;
    return Fn(() => {
      const uvOut = screenCoordinate.xy.div(this.outSize).toVar();
      const at = uvOut.mul(this.inSize).toVar();
      const near = at.sub(this.jitterNode).floor().toVar();
      const most = this.inSize.sub(1);
      const sum = vec4(0).toVar(), m1 = vec3(0).toVar(), m2 = vec3(0).toVar(), low = vec3(1e4).toVar(), high = vec3(-1e4).toVar();
      const closest = float(-1).toVar(), closestAt = ivec2(near).toVar(), own = float(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const texel = near.add(vec2(x, y)).clamp(vec2(0), most).toVar();
        const c = toYcc(tame(fetch(color, ivec2(texel)).rgb.max(0).min(400))).toVar();
        const away = texel.add(0.5).add(this.jitterNode).sub(at);
        const w = away.dot(away).mul(-2.29).exp();
        sum.addAssign(vec4(c.mul(w), w));
        const inner = Math.abs(x) + Math.abs(y) < 2 ? 1 : 0.6;
        m1.addAssign(c.mul(inner));
        m2.addAssign(c.mul(c).mul(inner));
        low.assign(low.min(c));
        high.assign(high.max(c));
        const d = fetch(this.depth, ivec2(texel)).r.toVar();
        if (x === 0 && y === 0) own.assign(d);
        If(d.greaterThan(closest), () => { closest.assign(d); closestAt.assign(ivec2(texel)); });
      }
      const n = 1 + 4 + 4 * 0.6;
      const now = sum.xyz.div(sum.w).toVar();
      m1.divAssign(n);
      m2.divAssign(n);
      const spread = m2.sub(m1.mul(m1)).max(0).sqrt().toVar();

      // The nearest thing in the neighbourhood decides the movement, so edges stay whole.
      const move = fetch(moved, closestAt).toVar();
      const ndc = vec2(uvOut.x.mul(2).sub(1), uvOut.y.mul(-2).add(1)).toVar();
      const sky = this.back.mul(vec4(ndc, 0.5, 1)).toVar();
      const step = t['select'](closest.lessThanEqual(0), ndc.sub(sky.xy.div(sky.w)), move.xy).toVar();
      const from = uvOut.sub(vec2(step.x.mul(0.5), step.y.mul(-0.5))).toVar();
      const outside = from.x.lessThan(0).or(from.x.greaterThan(1)).or(from.y.lessThan(0)).or(from.y.greaterThan(1));

      const old = this.smooth(this.pastMap, from);
      const past = toYcc(tame(old.rgb.max(0))).toVar();
      const speed = step.mul(this.outSize).mul(0.5).length().toVar();
      // The past has to look like the neighbourhood of now, or it is a ghost.
      // On her the eye rests, and things fly past close before her: there it must look more like it (the parcel left its brown on her jacket, O4).
      const her = t['step'](MARK / 2, move.z).toVar();
      const room = spread.mul(mix(float(1.35), float(0.9), speed.mul(0.05).clamp(0, 1).max(her))).toVar();
      const lo = m1.sub(room).max(low), hi = m1.add(room).min(high);
      const middle = hi.add(lo).mul(0.5), half = hi.sub(lo).mul(0.5).add(STRAY.div(exposure));
      const off = past.sub(middle).toVar();
      const over = off.abs().div(half);
      const worst = over.x.max(over.y).max(over.z).max(1).toVar();
      const kept = middle.add(off.div(worst)).toVar();

      // And it has to come from the same distance.
      const zNow = this.distance(fetch(this.depth, closestAt).r).toVar();
      const expected = zNow.add(t['select'](closest.lessThanEqual(0), float(0), unmarked(move.z)));
      // Judged by everything within a pixel, or every outline would count as new and lose its smooth edge.
      // Except that what was in front exactly here has certainly gone: a moving thing left a line of its edge behind in every picture (found by S5).
      const texel = from.mul(this.outSize).floor().add(0.5).div(this.outSize);
      const behind = this.pastMap.sample(texel).level(0).a;
      const uncovered = t['step'](mix(expected.mul(0.08).add(0.15), expected.mul(0.015).add(0.05), her), expected.sub(behind));
      const arrived = t['step'](expected.mul(0.08).add(0.15), old.nearest.sub(expected)).mul(t['step'](zNow, 400));
      const gone = uncovered.max(arrived).toVar();

      // Ground beside a thing that moves otherwise takes the past of that thing, and must not keep it.
      const zOwn = this.distance(own).min(6e4).toVar();
      const mine = t['select'](own.lessThanEqual(0), ndc.sub(sky.xy.div(sky.w)), fetch(moved, ivec2(near.clamp(vec2(0), most))).xy);
      const rim = zOwn.sub(zNow).greaterThan(zNow.mul(0.08).add(0.15)).and(mine.sub(step).mul(this.outSize).length().greaterThan(2)).toVar();
      const share = mix(float(0.075), float(0.16), speed.mul(0.08).clamp(0, 1)).toVar();
      share.assign(share.mul(sum.w.clamp(0.35, 1)));
      share.assign(share.max(gone.mul(0.94)).max(t['select'](rim, float(0.5), float(0))).max(shadowed(move.z).mul(0.5)));
      share.assign(t['select'](outside.or(this.fresh.greaterThan(0.5)), float(1), share));
      const c = wild(fromYcc(mix(kept, now, share))).max(0);
      return vec4(c, t['select'](rim, zNow, zOwn));
    })();
  }

  /** What the lamps have drawn goes on glowing for a while. They draw it themselves (trails.ts): a trail out of finished pictures broke into dots. */
  private trail(): N { return Fn(() => vec4(fetch(this.trails[1].texture, ivec2(screenCoordinate.xy)).rgb.mul(this.drawn.y), 1))(); }

  /** Many still pictures become one: no looking for the past, no doubt about it. */
  private expose(): N {
    const color = this.scene.textures[0]!;
    return Fn(() => {
      const at = screenCoordinate.xy.div(this.outSize).mul(this.inSize).toVar(), near = at.sub(this.jitterNode).floor().toVar(), most = this.inSize.sub(1), sum = vec4(0).toVar();
      const deep = (q: N): N => this.distance(fetch(this.depth, ivec2(q.clamp(vec2(0), most))).r);
      // Two hundred points make a disc of dots out of a small lamp. Each picture is made softer by as much as one point lies beside the next, and nothing in front runs into it.
      const far = deep(near).toVar(), wide = far.reciprocal().sub(this.soft.y).abs().mul(this.soft.x).mul(0.15).clamp(1, 16).toVar();
      // The nine looks are turned and drawn apart anew in every picture, or a lamp becomes nine dots.
      const a = this.frame.mul(2.399963).toVar(), stretch = wide.mul(this.frame.mul(0.618034).fract().mul(0.9).add(0.45)).toVar(), swing = vec2(a.cos(), a.sin()).toVar(), still = t['step'](wide, 1.5).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const off = t['mix'](vec2(swing.x.mul(x).sub(swing.y.mul(y)), swing.y.mul(x).add(swing.x.mul(y))).mul(stretch), vec2(x, y), still);
        const texel = near.add(off.round()).clamp(vec2(0), most).toVar(), away = texel.add(0.5).add(this.jitterNode).sub(at).div(wide).toVar();
        const w = away.dot(away).mul(-2.29).exp().mul(x || y ? t['step'](far.mul(0.9), deep(texel)).max(t['step'](wide, 1)) : 1);
        sum.addAssign(vec4(fetch(color, ivec2(texel)).rgb.max(0).min(400).mul(w), w));
      }
      const now = sum.rgb.div(sum.w).toVar(), past = fetch(this.history[1].texture, ivec2(screenCoordinate.xy)).toVar();
      return vec4(mix(past.rgb, now, this.part), this.distance(fetch(this.depth, ivec2(near.clamp(vec2(0), most))).r).min(6e4));
    })();
  }

  /** Catmull-Rom through five fetches: keeps the past sharp while it is moved again and again. */
  private smooth(map: N, uv: N): { rgb: N; nearest: N } {
    const size = this.outSize;
    const p = uv.mul(size).toVar(), c = p.sub(0.5).floor().add(0.5).toVar(), f = p.sub(c).toVar();
    const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5));
    const w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1);
    const w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5));
    const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
    const w12 = w1.add(w2).toVar();
    const a = c.sub(1).div(size), b = c.add(w2.div(w12)).div(size).toVar(), d = c.add(2).div(size);
    const s = (x: N, y: N): N => map.sample(vec2(x, y)).level(0);
    const total = w12.x.mul(w0.y).add(w0.x.mul(w12.y)).add(w12.x.mul(w12.y)).add(w3.x.mul(w12.y)).add(w12.x.mul(w3.y));
    const m = s(b.x, b.y).toVar(), up = s(b.x, a.y).toVar(), left = s(a.x, b.y).toVar(), right = s(d.x, b.y).toVar(), down = s(b.x, d.y).toVar();
    const rgb = up.rgb.mul(w12.x.mul(w0.y)).add(left.rgb.mul(w0.x.mul(w12.y))).add(m.rgb.mul(w12.x.mul(w12.y))).add(right.rgb.mul(w3.x.mul(w12.y))).add(down.rgb.mul(w12.x.mul(w3.y)));
    return {
      rgb: rgb.div(total).max(0),
      nearest: m.a.min(up.a).min(left.a).min(right.a).min(down.a).toVar(),
    };
  }

  // ---------- Motion blur ----------

  /**
   * Movement of a pixel while the shutter is open, in pixels of the finished picture. z is 1 for what is hers: that is smeared by four pixels of 1080 at the
   * most, because the eye follows her (O1, G1). In every stride her calf was a wide grey cloth, and in a slide her hand on the ground was wiped away with the road (A15, ORCH).
   */
  private smear(texel: N): N {
    const seen = fetch(this.moved, texel).toVar(), m = seen.xy.toVar(), her = t['step'](MARK / 2, seen.z).toVar();
    // The sky has no surface that could say how it moved: only the camera's turning counts.
    If(fetch(this.depth, texel).r.lessThanEqual(0), () => {
      const at = vec2(texel).add(0.5).div(this.inSize).toVar();
      const ndc = vec2(at.x.mul(2).sub(1), at.y.mul(-2).add(1)).toVar();
      const was = this.back.mul(vec4(ndc, 0.5, 1)).toVar();
      m.assign(ndc.sub(was.xy.div(was.w)));
    });
    const px = vec2(m.x, m.y.negate()).mul(0.5).mul(this.outSize).mul(this.shutter).toVar();
    const l = px.length().max(1e-4);
    return vec3(px.mul(l.min(this.outSize.y.mul(mix(float(0.045), float(4 / 1080), her))).div(l)), her);
  }
  /**
   * The colour of a pixel is smoothed over its neighbours and over time, its depth is one sample beside its middle. So the first pixel outside
   * a moving hand has the colour of the hand and the depth of what is behind it, stands still, and is a sharp line round a soft hand. Here
   * every pixel belongs to the nearest thing that has a part in its colour, as in the temporal filter.
   */
  private nearest(): N {
    return Fn(() => {
      const base = screenCoordinate.xy.floor().add(0.5).sub(this.jitterNode).floor().toVar(), most = this.inSize.sub(1);
      const closest = float(-1).toVar(), where = ivec2(base).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const texel = ivec2(base.add(vec2(x, y)).clamp(vec2(0), most)).toVar(), d = fetch(this.depth, texel).r.toVar();
        If(d.greaterThan(closest), () => { closest.assign(d); where.assign(texel); });
      }
      return vec4(this.smear(where).xy, this.distance(closest).min(6e4), 1);
    })();
  }
  private tile(): N {
    return Fn(() => {
      const base = screenCoordinate.xy.floor().mul(TILE).toVar();
      const best = vec2(0).toVar(), most = float(0).toVar();
      Loop({ start: int(0), end: int(this.tileLooks), type: 'int', condition: '<' }, ({ i }: N) => {
        const o = vec2(i.mod(8), i.div(8)).add(0.5).mul(TILE / 8);
        const at = ivec2(base.add(o).min(this.inSize.sub(1))).toVar(), s = this.smear(at).toVar(), v = s.xy;
        // Of two fast things the nearer one counts: what is behind never lies over anything. In a look-back the road flew faster than her hand,
        // and the hand's smear ended in a hard cut at its outline (R-A06-20). What is near and slow gets no such right, or the foam beside her stands sharp.
        const long = v.length(), near = this.distance(fetch(this.depth, at).r).smoothstep(3.5, 5).oneMinus();
        // Hers is short and still counts more than any road beside it, or the road's smear would lie over her leg.
        const l = long.mul(mix(near.mul(long.smoothstep(10, 20)).mul(3), long.smoothstep(3, 6).mul(19), s.z).add(1)).toVar();
        If(l.greaterThan(most), () => { most.assign(l); best.assign(v); });
      });
      return vec4(best, most, 1);
    })();
  }
  private spread(): N {
    return Fn(() => {
      const here = screenCoordinate.xy.floor().toVar();
      const size = this.inSize.div(TILE).ceil().sub(1);
      const best = vec2(0).toVar(), most = float(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const v = fetch(this.tiles.texture, ivec2(here.add(vec2(x, y)).clamp(vec2(0), size))).xyz.toVar();
        If(v.z.greaterThan(most), () => { most.assign(v.z); best.assign(v.xy); });
      }
      return vec4(best, 0, 1);
    })();
  }
  /**
   * First every pixel is smeared along its own movement, then whatever is faster nearby is laid over it along that thing's movement.
   * Samples come in pairs, one on each side, and count as shares of the open shutter: what they leave over stays as it was. So an edge fades
   * evenly from the inside of a thing to the outside (after Jimenez 2014 and Guertin 2014).
   */
  private blur(): N {
    const most = this.look.blurTaps >> 1;
    return Fn(() => {
      const uv = screenCoordinate.xy.div(this.outSize).toVar();
      const texel = (p: N): N => ivec2(p.mul(this.inSize).clamp(vec2(0), this.inSize.sub(1)));
      const source = this.blurSource;
      const c = source.sample(uv).level(0).rgb.toVar();
      const noise = grain(screenCoordinate, this.frame, 3.7).sub(0.5).toVar();
      const tile = uv.mul(this.inSize).add(noise.mul(TILE / 3)).div(TILE).clamp(vec2(0), this.inSize.div(TILE).ceil().sub(1));
      const strongest = fetch(this.around.texture, ivec2(tile)).xy.toVar();
      If(strongest.dot(strongest).greaterThan(0.36), () => {
        const here = texel(uv).toVar();
        const mid = fetch(this.rim.texture, here).toVar(), own = mid.xy.toVar(), z = mid.z.toVar();
        // The picture is smoothed already: the first pixel beside a fast limb holds some of its colour. With the limb laid over it once more it
        // came out as a thin dark line all along her legs. So it takes the colour of the next one further out.
        const aside = vec2(0).toVar(), held = float(0).toVar();
        for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const next = here.add(ivec2(x, y)).clamp(ivec2(0), ivec2(this.inSize).sub(1)).toVar();
          const its = fetch(this.rim.texture, next).toVar();
          If(its.z.lessThan(z.mul(0.93).sub(0.03)), () => {
            If(its.xy.length().greaterThan(own.length().mul(1.5).add(1)), () => { aside.subAssign(vec2(x, y)); });
            If(own.length().greaterThan(its.xy.length().mul(1.5).add(1)).and(its.xy.length().lessThan(4)), () => { held.assign(1); });
          });
        }
        If(aside.dot(aside).greaterThan(0), () => { c.assign(source.sample(uv.add(aside.mul(1.3).div(this.inSize))).level(0).rgb); });
        const out = tame(c).toVar(), smooth = tame(c).toVar();
        const lay = (along: N): void => {
          const long = along.length().toVar(), dir = along.div(long.max(1e-4)).toVar();
          // Never fewer than eight samples: with four, the edge of her sleeve before a bright road came apart into dots.
          const pairs = long.mul(0.5 / 1.5).ceil().clamp(Math.min(4, most), most).toVar();
          const mine = own.dot(dir).abs().mul(0.5).toVar();
          const sum = vec4(0).toVar(), shift = noise.div(pairs).toVar();
          // The looks together count as one whole shutter, wherever the dice has moved them.
          const whole = float(2 / 3).add(float(1 / 12).div(pairs.mul(pairs))).sub(shift).sub(shift.mul(shift)).toVar();
          Loop({ start: int(0), end: int(pairs), type: 'int', condition: '<' }, ({ i }: N) => {
            const r = float(i).add(0.5).add(noise).div(pairs).toVar(), away = r.mul(long).mul(0.5).toVar();
            const open = mix(float(1), r.mul(r).oneMinus().div(whole), SOFT).toVar();
            const offset = dir.mul(away).div(this.outSize).toVar();
            for (const side of [1, -1]) {
              const at = uv.add(offset.mul(side)).clamp(0, 1).toVar(), there = texel(at).toVar();
              const thing = fetch(this.rim.texture, there).toVar(), zs = thing.z;
              const its = thing.xy.dot(dir).abs().mul(0.5);
              const behind = zs.sub(z).div(z.min(zs).mul(0.05).add(0.05)).add(0.5).clamp(0, 1).toVar();
              // Something behind shows as far as this pixel's own movement uncovers it, something in front as far as it moves itself.
              const w = behind.mul(mine.sub(away).add(1).clamp(0, 1)).add(behind.oneMinus().mul(its.sub(away).add(1).clamp(0, 1))).mul(open).toVar();
              sum.addAssign(vec4(tame(source.sample(at).level(0).rgb).mul(w), w));
            }
          });
          sum.divAssign(pairs.mul(2));
          out.assign(out.mul(sum.a.oneMinus()).add(sum.rgb));
        };
        If(own.dot(own).greaterThan(0.36), () => { lay(own); });
        // The other way round, she stands still in the picture (less than 4 pixels) and what is behind her flies past: whether a pixel at the edge of her
        // hair is hair or background is one throw of the dice here, and the smeared background came out in single hard pixels. The smoothed picture knows
        // better. It comes before anything fast is laid over it, or her still body rubs out the hand that flies past it (R-A06-20).
        out.assign(mix(out, smooth, held));
        const other = strongest.sub(own).toVar();
        If(other.length().greaterThan(strongest.length().mul(0.12).add(0.5)), () => { lay(strongest); });
        c.assign(wild(out).max(0));
      });
      return vec4(c, 1);
    })();
  }

  // ---------- The lens ----------

  /** Thirteen looks, so that a single bright pixel does not flicker (Jimenez 2014). */
  private shrink(from: Texture, first: boolean): N {
    return Fn(() => {
      const size = vec2(t['textureSize'](texture(from), 0)).toVar(), uv = screenCoordinate.xy.div(size.mul(0.5).floor().max(1)).toVar(), px = vec2(1).div(size).toVar();
      const s = (x: number, y: number): N => {
        const at = uv.add(px.mul(vec2(x, y))), c = texture(from, at).level(0).rgb;
        if (!first) return c;
        // What is drawn late has a halo too, her flames before all.
        const late = texture(this.late.texture, at).level(0).max(0).toVar();
        return c.mul(late.a.min(1).oneMinus()).add(late.rgb);
      };
      const box = (list: Array<[number, number]>): N => {
        const c = vec3(0).toVar();
        for (const [x, y] of list) c.addAssign(s(x, y));
        c.assign(c.div(4));
        return first ? vec4(c, 1).div(luma(c).mul(exposure).mul(0.25).add(1)) : vec4(c, 1);
      };
      const sum = box([[-1, -1], [1, -1], [-1, 1], [1, 1]]).mul(0.5).toVar();
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) sum.addAssign(box([[x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1], [x + 1, y + 1]]).mul(0.125));
      return vec4(sum.rgb.div(sum.a.max(1e-4)), 1);
    })();
  }
  private grow(from: Texture): N {
    return Fn(() => {
      const size = vec2(t['textureSize'](texture(from), 0)).toVar(), uv = screenCoordinate.xy.div(size.mul(2)).toVar(), px = vec2(1).div(size).toVar();
      const c = vec3(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) c.addAssign(texture(from, uv.add(px.mul(vec2(x, y)))).level(0).rgb.mul((x ? 1 : 2) * (y ? 1 : 2) / 16));
      return vec4(c, 0.62);
    })();
  }

  // ---------- Finish ----------

  private finish(): N {
    return Fn(() => {
      const uv = screenCoordinate.xy.div(this.outSize).toVar();
      const drop = this.lensMap.sample(uv).level(0).toVar();
      const bend = drop.xy.sub(0.5).mul(drop.z).mul(this.lensStrength).mul(0.3);
      const at = uv.add(bend).clamp(0.001, 0.999).toVar();
      const c = texture(this.moving.texture, at).level(0).rgb.toVar();
      // A drop that writes less than nothing would be a hard black dot before a lit window.
      const cast = (q: N): N => texture(this.late.texture, q).level(0).max(0);
      const late = cast(at).toVar();
      // Long Exposure. She and what is close stay as they are, or one would not see where one flies.
      If(this.drawn.x.greaterThan(0), () => {
        const texel = ivec2(at.mul(this.inSize).sub(this.jitterNode).clamp(vec2(0), this.inSize.sub(1))).toVar(), it = fetch(this.moved, texel).z;
        const free = this.distance(fetch(this.depth, texel).r).smoothstep(2.5, 9).mul(t['step'](MARK / 2, it).oneMinus());
        c.addAssign(texture(this.trails[0].texture, at).level(0).rgb.mul(this.drawn.x.mul(free).mul(0.75)));
      });
      // What is drawn late is cut off by one raw depth per pixel, so its edge is softened where the depth jumps, and only there.
      const least = float(6e4).toVar(), farthest = float(0).toVar();
      for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const d = this.distance(fetch(this.depth, ivec2(at.mul(this.inSize).sub(this.jitterNode).add(vec2(x, y)).clamp(vec2(0), this.inSize.sub(1)))).r).toVar();
        least.assign(least.min(d));
        farthest.assign(farthest.max(d));
      }
      If(farthest.greaterThan(least.mul(1.1).add(0.15)), () => {
        late.mulAssign(0.25);
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
          if (x || y) late.addAssign(cast(at.add(vec2(x, y).div(this.outSize))).mul(x && y ? 0.0625 : 0.125));
        }
      });
      c.assign(c.mul(late.a.oneMinus()).add(late.rgb));
      // A clean modern lens scatters some hundredths of the light that falls on it. Around a lamp that is a glow, everywhere else nobody sees it.
      c.assign(mix(c, texture(this.halo[0]!.texture, at).level(0).rgb, GLOW));
      c.mulAssign(exposure.mul(WHITE));
      // A real lens is a little darker in its corners.
      const p = uv.sub(0.5).mul(vec2(this.outSize.x.div(this.outSize.y), 1));
      c.mulAssign(p.dot(p).mul(0.2).add(1).pow(-2));
      const shown = toneCurve(c).toVar();
      const display = t['select'](shown.lessThanEqual(vec3(0.0031308)), shown.mul(12.92), shown.pow(vec3(1 / 2.4)).mul(1.055).sub(0.055)).toVar();
      // Fine grain, strongest in the middle greys. It also hides steps in the sky.
      const h = dice(screenCoordinate, this.frame).toVar();
      const g = h.x.add(h.y).sub(1);
      const lum = luma(display);
      return vec4(display.add(g.mul(lum.mul(lum.oneMinus()).mul(0.06).add(0.004))), 1);
    })();
  }
  setLens(lens: { texture: Texture; strength: number } | null): void {
    this.lensStrength.value = lens?.strength ?? 0;
    if (lens) this.lensMap.value = lens.texture;
  }

  dispose(): void {
    for (const s of [...Object.values(this.steps), ...this.haloDown, ...this.haloUp]) s.dispose();
    this.follow?.dispose();
    this.lines.dispose();
    for (const p of [this.scene, ...this.history, this.tiles, this.around, this.rim, this.moving, ...this.trails, ...this.halo, this.late]) p.dispose();
  }
}
const HALO = 6;
/** Seconds after which a third is left of a trail of light. */
const TRAIL = 0.32;
/** Share of the light that goes into the glow. */
const GLOW = 0.045;
const turn = new Matrix4(), turnBack = new Matrix4();

/**
 * Restrained film curve. Straight from the shadows to the light side of the greys, then a long shoulder that reaches white 6 stops above grey.
 * It works in a slightly smaller set of primaries, so a strong colour turns pale before it turns flat.
 */
export function toneCurve(scene: N): N {
  const k = 0.09; // how much the primaries lean towards each other
  const mean = scene.dot(vec3(1 / 3));
  const x = mix(scene, vec3(mean), k).max(0);
  // y = x^a / (x^(a d) b + c), after Lottes 2016: contrast a, shoulder d, fitted to grey in, grey out and white.
  const a = float(1.42), d = 0.97, hdr = float(11), greyIn = float(0.18), greyOut = 0.18;
  const ga = greyIn.pow(a), ha = hdr.pow(a), gd = greyIn.pow(a.mul(d)), hd = hdr.pow(a.mul(d)), under = hd.sub(gd).mul(greyOut);
  const b = ha.mul(greyOut).sub(ga).div(under), c = hd.mul(ga).sub(ha.mul(gd).mul(greyOut)).div(under);
  const y = x.pow(vec3(a)).div(x.pow(vec3(a.mul(d))).mul(b).add(c)).clamp(0, 1);
  const m = y.dot(vec3(1 / 3)).toVar();
  // The foot of the curve lies a little higher, as on film: the darkest stone in the shade still shows what it is made of. Nothing above
  // a dark grey changes.
  const foot = m.div(-0.025).exp().mul(0.7).add(1);
  return y.sub(vec3(m).mul(k)).div(1 - k).mul(foot).clamp(0, 1);
}
