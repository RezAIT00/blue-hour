// Light and picture of the whole game (O2). README.md says what others can use.
import { AddEquation, AdditiveBlending, Color, CustomBlending, DataTexture, LinearFilter, Matrix4, type Object3D, OneFactor, type PerspectiveCamera, SrcAlphaFactor, Vector3, Vector4, ZeroFactor } from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import type { GameContext, LightKit, LightModule, Quality, PhotoState } from '../contracts';
import { create as createMaterials } from '../materials';
import { WET } from '../materials/ground';
import { links } from '../materials/links';
import { noiseThere } from '../materials/noise-maps';
import { world } from '../materials/shared';
import { type N, t } from '../materials/tsl';
import { Ambient, TOP } from './ambient';
import { card, loadBaked } from '../materials/baked';
import { Baked } from './baked';
import { Burning } from './burning';
import { Burner } from './burner';
import { Contacts } from './contacts';
import { Field } from './field';
import { eye as eyeAt } from './eye';
import { exposure, Image, LATE, WHITE } from './image';
import { Lamps } from './lamps';
import { Posts } from './posts';
import { Aperture } from './aperture';
import { Mirror, NO_MIRROR } from './mirror';
import { MORNING, Sky, TIMES } from './sky';
import { Table } from './table';
import { Walk } from './walk';

/** How strongly Long Exposure is felt, 0 to 1: it opens in a quarter of a second and closes in the last 0.4. */
function longExposure({ run: { helper } }: GameContext): number {
  if (helper?.kind !== 'longExposure') return 0;
  return Math.max(0.001, Math.min(1, (helper.length - helper.left) / 0.25, helper.left / 0.4));
}
/** One exposure for the whole game: middle grey is a surface of 5 cd/m2. */
const EXPOSURE = 300;

/** `--seed 4748`: the light is opened as on a card that cannot read BC6H. */
const OPEN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('seed') === '4748';

/** `scale`: of the picture's size. `mirror`: of its height, and looks for one rough pixel; null: probes only. */
interface Tier { scale: number; blurTaps: number; mirror: [share: number, taps: number] | null }
const tiers: Record<Quality, Tier> = {
  ultra: { scale: 1, blurTaps: 24, mirror: [0.75, 8] },
  high: { scale: 1, blurTaps: 16, mirror: [0.5, 6] },
  medium: { scale: 0.77, blurTaps: 10, mirror: [0.33, 4] },
  low: { scale: 0.6, blurTaps: 8, mirror: null },
};

export function create(): LightModule & { lab: unknown } {
  const sky = new Sky(), table = new Table(), lamps = new Lamps(table), contacts = new Contacts(table), field = new Field(sky, lamps, new Burning(table), new Posts(table)), ambient = new Ambient(field, contacts);
  const mirror = new Mirror(0.5, 6), light = new Baked(), aperture = new Aperture(), burner = new Burner(lamps);
  Object.assign(links, { ambient, mirror });
  const materials = createMaterials(), dome = sky.dome();
  const black = new DataTexture(new Uint8Array([128, 128, 0, 255]), 1, 1);
  black.minFilter = black.magFilter = LinearFilter;
  black.needsUpdate = true;
  let tier = tiers.high, image!: Image, walk: Walk | null = null, shown = 0, asked = 0, scope: GameContext | null = null;

  const kit: LightKit & { lightMaps: typeof loadBaked; depthLate(uv: N): N } = {
    irradiance: (position, normal) => field.irradiance(position, normal),
    radiance: (position, direction, roughness) => field.probes.radianceAt(position, direction, roughness).add(field.lamps.mirrored(position, direction, roughness)),
    sky: (direction) => sky.radiance(direction),
    // Drops send most of the light on in its own direction: a cloud of them with a lit shop behind it glows, one beside it hardly.
    scatter: t['Fn'](([position, view]: [N, N]): N => field.probes.scatter(position, view).add(lamps.glow(position))) as unknown as (position: N, view: N) => N,
    addLamp: lamps.add,
    addContact: contacts.add,
    lateLayer: LATE,
    noMirrorLayer: NO_MIRROR,
    behindLate: (uv: N): N => image.behindLate(uv),
    depthLate: (uv: N): N => image.depthLate(uv),
    lightMaps: loadBaked,
  };
  const state: LightModule['light'] & { fineness?: number } & Record<'night' | 'sky' | 'lamps' | 'rain' | 'exposure', number> = { night: 0, sky: 1, lamps: 1, wetness: 1, rain: 0, exposure: 1, kit };
  const lab = { get image() { return image; }, mirror, field, time: null as ((name: string, work: () => void) => void) | null };

  function weather(ctx: GameContext, cut: boolean, seconds: number): void {
    const want = Math.max(0, Math.min(2, ctx.forced.night ?? ctx.run.night)), k = cut ? 1 : 1 - Math.exp(-seconds / 1.5);
    state.night += (want - state.night) * k;
    state.rain += ((ctx.forced.rain ?? ctx.run.rain) - state.rain) * k;
    const i = Math.min(1, Math.floor(state.night)), f = state.night - i, a = TIMES[i]!, b = TIMES[i + 1]!, m = (x: number, y: number) => x + (y - x) * f;
    state.sky = Math.exp(m(Math.log(a.sky), Math.log(b.sky))); // light goes in steps of the eye, not of the meter
    state.lamps = m(a.lamps, b.lamps);
    state.exposure = m(a.exposure, b.exposure);
    for (const [to, p, q, times] of [[sky.weight, a.tint, b.tint, state.sky], [sky.shade, a.shade, b.shade, state.sky], [WHITE, a.white, b.white, 1], [WET, a.wet, b.wet, 1], [TOP, a.top, b.top, 1]] as const) (to.value as Vector3).set(m(p[0], q[0]), m(p[1], q[1]), m(p[2], q[2])).multiplyScalar(times);
    (MORNING.value as Vector4).w = Math.max(0, state.night - 1);
    sky.side.value = Math.max(-1, Math.min(1, (1 - state.night) * 6));
    field.burning.weight.value = state.lamps;
    field.burning.update(state.night);
    const photo = ctx.photo as (PhotoState & { exposure?: number }) | undefined; // stops, turned by the player
    const { place, long } = field.probes, at = (place.value as { x: number }).x - ctx.camera.position.z;
    exposure.value = EXPOSURE * state.exposure * eyeAt(at, long) * 2 ** (photo?.exposure ?? 0); // the workshop turns it too
    world.night.value = state.night;
    world.wetness.value = state.wetness;
    world.rain.value = state.rain;
  }

  return {
    name: 'light', light: state, materials, lab,

    async init(ctx) {
      scope = ctx;
      const { renderer, scene } = ctx, compute = (renderer.backend as N).isWebGPUBackend === true;
      card.blocks = !OPEN && renderer.hasFeature('texture-compression-bc');
      tier = tiers[ctx.quality];
      mirror.on = tier.mirror !== null;
      if (tier.mirror) mirror.setTier(...tier.mirror);
      walk = new Walk(renderer);
      walk.left = mirror.left;
      walk.worth = mirror.worth;
      renderer.toneMapping = 0;
      renderer.setClearColor(new Color(0), 0);
      image = new Image(renderer, tier, black, !compute);
      if (!compute) mirror.alone();
      await light.load(ctx, field);
      (scene as N).environmentNode = ambient.node();
      scene.add(dome);
      ctx.camera.layers.enable(NO_MIRROR);
      ctx.events.on('runReset', () => { image.cut(); shown = 0; });
    },

    render(ctx, f) {
      (world.originOffset.value as Vector3).copy(ctx.originOffset);
      world.time.value = f.time;
      weather(ctx, shown === 0, f.renderDt);
      light.update(ctx, field);
    },

    draw(ctx, f) {
      const { renderer, scene } = ctx, camera = ctx.camera as PerspectiveCamera, r = renderer as WebGPURenderer & N, canvas = renderer.domElement;
      image.resize(canvas.width, canvas.height, state.fineness);
      mirror.resize(image.scene.width, image.scene.height);
      camera.updateMatrixWorld();
      // Nothing flies four metres or turns by 40 degrees within one picture: that is a cut, and what the filter remembers of the other place would lie over this one
      // for half a second (the pale band on the front of 36).
      camera.getWorldDirection(place); here.setFromMatrixPosition(camera.matrixWorld).sub(ctx.originOffset);
      if (shown > 0 && (here.distanceToSquared(stood.at) > 16 || place.dot(stood.way) < 0.766)) { image.cut(); shown = 0; }
      stood.at.copy(here); stood.way.copy(place);
      const share = aperture.begin(camera, ctx.photo);
      scene.updateMatrixWorld();
      const auto = scene.matrixWorldAutoUpdate;
      scene.matrixWorldAutoUpdate = false;
      const { toneMapping, outputColorSpace } = renderer;
      renderer.toneMapping = 0;
      renderer.outputColorSpace = 'srgb-linear';
      const time = lab.time ?? ((_: string, work: () => void) => work());

      const eye = camera.getWorldPosition(place);
      dome.position.copy(eye);
      dome.updateMatrixWorld(true);
      burner.update(ctx, f.renderDt, state.exposure);
      lamps.update(eye, f.renderDt, shown === 0);
      contacts.update(eye, camera.getWorldDirection(ahead));
      field.posts.update(eye, ctx.pieces, ctx.layout, field.burning.now);
      table.send();
      const { distance, position } = ctx.interpolated, along = distance + position.z - eye.z;
      // What is worth drawing down there hangs on where we stand: asked anew after every jump of the camera.
      if (shown % 40 === 0 || Math.abs(along - asked) > 12) { asked = along; sortOut(scene); mirror.gather(scene, eye); image.hasLate = anyOn(scene, LATE); }
      const floor = ctx.street.roadHeight(along);
      world.road.value = floor;
      walk!.begin(scene);
      r.setMRT(null);
      r.setClearColor(0x000000, 0);
      (contacts.her.value as Vector3).copy(position);
      if (mirror.on) {
        mirror.place(camera, floor, shown, ctx.originOffset, middle.copy(position).setY(position.y + 0.9));
        time('mirror', () => mirror.draw(renderer, scene, image.motion, image.hasLate));
      }
      const plain = image.shake(camera, shown);
      r.setMRT(image.motion);
      r.setRenderTarget(image.scene);
      time('scene', () => r.render(scene, camera));
      r.setMRT(null);
      image.watch = lab.time;
      if (image.follow) { past.multiplyMatrices(plain, camera.matrixWorldInverse); image.after(scene, camera, before, ctx.originOffset, shown === 0); before.copy(past); }
      image.still(camera);
      image.develop(scene, camera, share, aperture.lens, longExposure(ctx), f.renderDt, { pieces: ctx.pieces, layout: ctx.layout, burns: field.burning.now, moving: lamps.others });
      aperture.end(camera);
      walk!.end();
      r.setRenderTarget(null);
      renderer.toneMapping = toneMapping;
      renderer.outputColorSpace = outputColorSpace;
      scene.matrixWorldAutoUpdate = auto;
      shown++;
    },

    async compile(ctx: GameContext, object: Object3D | null) {
      if (!object) await noiseThere;
      const { ripple, opening, runoff } = ctx.air as { ripple?: (position: N) => N; opening?: (position: N) => N; runoff?: (position: N, normal: N, onCourier?: boolean) => N };
      links.ripple = ripple ? (position) => ripple(position) : null;
      links.opening = opening ? (position) => opening(position) : null;
      links.runoff = runoff ? (position, normal, onCourier) => runoff(position, normal, onCourier) : null;
      const { renderer, scene } = ctx, r = renderer as WebGPURenderer & N, target = r.getRenderTarget(), { toneMapping, outputColorSpace } = renderer;
      renderer.toneMapping = 0;
      renderer.outputColorSpace = 'srgb-linear';
      const jobs: Array<Promise<unknown>> = [noiseThere];
      sortOut(object ?? scene);
      const build = (camera: PerspectiveCamera) => (object ? r.compileAsync(object, camera, scene) : r.compileAsync(scene, camera));
      if (mirror.on) {
        mirror.place(ctx.camera as PerspectiveCamera, -1e3, 0);
        const back = mirror.coarsen(mirror.sorted(object ?? scene, ctx.camera.position));
        mirror.passes(r, image.motion, anyOn(object ?? scene, LATE), () => jobs.push(build(mirror.camera)));
        back();
      }
      r.setMRT(image.motion);
      r.setRenderTarget(image.scene);
      jobs.push(build(ctx.camera as PerspectiveCamera));
      r.setMRT(null);
      r.setRenderTarget(image.late);
      if (anyOn(object ?? scene, LATE)) jobs.push(build(image.lateCameraForCompile));
      if (!object) jobs.push(image.prepare());
      r.setRenderTarget(target);
      renderer.toneMapping = toneMapping;
      renderer.outputColorSpace = outputColorSpace;
      await Promise.all(jobs);
    },

    setQuality(q) {
      if (tiers[q] === tier || !scope) return;
      tier = tiers[q];
      image.setLook(tier);
      mirror.on = tier.mirror !== null;
      asked = -1e9; // without a mirror nobody has looked what belongs into it
      if (tier.mirror) mirror.setTier(...tier.mirror);
      (scope.renderer as N).contextNode.needsUpdate = true; // every material holds pieces of these: have them all built again
    },

    dispose() {
      walk?.dispose();
      image?.dispose();
      mirror.dispose();
    },
  };
}
const place = new Vector3(), here = new Vector3(), ahead = new Vector3(), stood = { at: new Vector3(), way: new Vector3() }, middle = new Vector3(), past = new Matrix4(), before = new Matrix4();
/** A see-through shader of somebody's own writes one colour and no movement, so it belongs to the late layer, wherever its owner has left it. */
function sortOut(root: Object3D): void {
  root.traverse((o) => {
    const m = (o as N).material;
    if (m && !Array.isArray(m) && m.transparent && m.fragmentNode && !o.layers.isEnabled(LATE)) o.layers.set(LATE);
    // Light that is added covers nothing behind it.
    if (m?.blending === AdditiveBlending && o.layers.isEnabled(LATE)) Object.assign(m, { blending: CustomBlending, blendEquation: AddEquation, blendSrc: m.premultipliedAlpha ? OneFactor : SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, needsUpdate: true });
  });
}
function anyOn(o: Object3D, layer: number): boolean {
  return (o.layers.isEnabled(layer) && (o as N).isLight !== true) || o.children.some((c) => anyOn(c, layer));
}
