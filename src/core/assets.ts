import {
  type AnimationClip, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, type Material, type Mesh, NoColorSpace, type Object3D,
  RepeatWrapping, SRGBColorSpace, Texture,
} from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import small from 'virtual:small';
import type { AssetLoader, LoadGroup, Quality } from '../contracts';
import type { Downloads } from './downloads';
import { TextureStream } from './texture-stream';

interface TextureOptions { srgb: boolean; repeat?: boolean }
/** A texture that a better version may replace. `side` is its longer edge on the card, `whole` that of its own file. */
interface Kept { url: string; options: TextureOptions; texture: Texture; side: number; whole: number; failed: boolean }

/** Longest edge of a texture in each tier. 8192 is what every card with WebGPU takes; only the rooms behind the windows are that large. */
const LIMIT: Record<Quality, number> = { low: 1024, medium: 2048, high: 8192, ultra: 8192 };
const SHARPEN_AT_ONCE = 2;
/** Who gets sharper first. */
const ORDER = ['courier/', 'street/', 'light/', 'objects/'];

/**
 * How many of the sharpest levels a tier leaves out. The largest level that stays must be a multiple of 4 on both edges, because
 * the card takes block-compressed textures only like that. A picture of 8192 x 1400 therefore ends at 4096 x 700.
 */
export function levelsToLeaveOut(levels: ReadonlyArray<{ width: number; height: number }>, limit: number): number {
  let out = 0;
  for (let i = 1; i < levels.length; i++) {
    if (Math.max(levels[i - 1]!.width, levels[i - 1]!.height) <= limit) break;
    if (levels[i]!.width % 4 === 0 && levels[i]!.height % 4 === 0) out = i;
  }
  return out;
}

/** `props/bell.ktx2` has its 4K version beside it as `props/bell.4k.ktx2`. */
export const largeVersion = (url: string): string => url.replace(/\.ktx2$/i, '.4k.ktx2');

/**
 * URLs are relative to the page, so the game runs from any folder on any host: `assets.gltf('runner/body/mara.glb', 'first')`.
 * 4K versions are found by name and exchanged during the run. Whoever holds the texture keeps the same object.
 */
export class Assets implements AssetLoader {
  readonly stream: TextureStream;
  private readonly buffers = new Map<string, Promise<ArrayBuffer>>();
  private readonly textures = new Map<string, Promise<Texture>>();
  private readonly kept: Kept[] = [];
  /** Real textures on their way to where a tiny one stands. */
  private readonly coming = new Set<Promise<void>>();
  private readonly ktx2: KTX2Loader;
  private readonly gltfLoader = new GLTFLoader();
  private working = 0;
  private sharpening = 0;
  private running = false;

  constructor(private readonly renderer: WebGPURenderer, readonly downloads: Downloads, private quality: Quality) {
    this.stream = new TextureStream(renderer);
    this.ktx2 = new KTX2Loader().setTranscoderPath(new URL('core/basis/', document.baseURI).href).detectSupport(renderer);
    this.ktx2.setWorkerLimit(4);
    MeshoptDecoder.useWorkers(2);
    this.gltfLoader.setKTX2Loader(this.ktx2).setMeshoptDecoder(MeshoptDecoder);
  }

  // ---------- What modules call ----------

  buffer(url: string, group: LoadGroup): Promise<ArrayBuffer> {
    let pending = this.buffers.get(url);
    if (!pending) {
      pending = this.track(this.downloads.get(url, group));
      this.buffers.set(url, pending);
      // Keep the promise only while it is loading. The browser's own cache answers a second request.
      const forget = () => this.buffers.delete(url);
      pending.then(forget, forget);
    }
    return pending;
  }

  async json<T>(url: string, group: LoadGroup): Promise<T> {
    return JSON.parse(new TextDecoder().decode(await this.buffer(url, group))) as T;
  }

  /** Parses a fresh copy each time: scenes and skeletons cannot be shared between callers. */
  gltf(url: string, group: LoadGroup): Promise<{ scene: Object3D; animations: AnimationClip[] }> {
    return this.track((async () => {
      const data = await this.buffer(url, group);
      try {
        const gltf = await this.gltfLoader.parseAsync(data, new URL('.', new URL(url, document.baseURI)).href);
        await Promise.all([this.uploadInside(gltf.scene), this.stream.geometry(gltf.scene)]);
        return { scene: gltf.scene as Object3D, animations: gltf.animations };
      } catch (error) {
        throw new Error(`${url}: ${error instanceof Error ? error.message : String(error)}`);
      }
    })());
  }

  /** Cached by URL and options, on the graphics card before it resolves. Do not dispose or change the result. */
  texture(url: string, group: LoadGroup, options: TextureOptions): Promise<Texture> {
    const key = `${url}|${options.srgb}|${options.repeat ?? false}`;
    let pending = this.textures.get(key);
    if (!pending) {
      pending = this.track(this.loadTexture(url, group, options));
      this.textures.set(key, pending);
      pending.catch(() => this.textures.delete(key));
    }
    return pending;
  }

  // ---------- What the engine calls ----------

  /** Once a frame. */
  pump(seconds: number): void {
    this.stream.pump(seconds);
  }
  /** The first run can start: from now on work is spread over frames and better textures are fetched. */
  start(): void {
    this.running = true;
    this.stream.hurry = false;
    this.sharpen();
  }
  setQuality(quality: Quality): void {
    this.quality = quality;
    this.sharpen();
  }
  /** Resolves when no tiny texture stands for a real one any more. Nobody sees a picture before that. */
  async complete(): Promise<void> {
    while (this.coming.size) await Promise.all(this.coming);
  }
  /** True while anything is on its way, being decoded, uploaded or faded in. */
  get busy(): boolean {
    return this.working > 0 || this.sharpening > 0 || this.stream.busy;
  }
  /** Finishes everything now, for stills and film. A module may ask for more once it has what it waited for, so look again. */
  async settled(): Promise<void> {
    const before = this.stream.hurry;
    this.stream.hurry = true;
    try {
      for (let quiet = 0; quiet < 4;) {
        quiet = this.busy ? 0 : quiet + 1;
        this.stream.pump(1);
        await new Promise((r) => setTimeout(r, quiet ? 0 : 4));
      }
    } finally {
      this.stream.hurry = before;
    }
  }
  /** Largest edge now on the card for each texture, for the budget page. */
  sizes(): Array<{ url: string; side: number }> {
    return this.kept.map(({ url, side }) => ({ url, side }));
  }

  // ---------- Textures ----------

  private track<T>(work: Promise<T>): Promise<T> {
    this.working++;
    const done = () => { this.working--; };
    work.then(done, done);
    return work;
  }

  /**
   * For the start of the game: a tiny version is there at once, and with it the modules and all shaders can be made while the real one is still
   * on the line. Whoever holds the texture keeps the same object.
   */
  private async tinyFirst(url: string, group: LoadGroup, options: TextureOptions): Promise<Texture> {
    const { texture } = await this.parse(url, group, options, Uint8Array.from(atob(small[url]!), (c) => c.charCodeAt(0)).buffer);
    await this.stream.upload(texture);
    const real = this.track(this.parse(url, group, options).then(async ({ texture: large, whole, side }) => {
      await this.stream.upload(large);
      this.stream.exchange(texture, large);
      this.kept.push({ url, options, texture, side, whole, failed: false });
      this.sharpen();
    })).catch((error: unknown) => { console.error(`[assets] ${url} stays blurred`, error); }).finally(() => { this.coming.delete(real); });
    this.coming.add(real);
    return texture;
  }

  private async loadTexture(url: string, group: LoadGroup, options: TextureOptions): Promise<Texture> {
    if (group === 'first' && !this.running && this.stream.canExchange && url in small) {
      const tiny = await this.tinyFirst(url, group, options).catch((error: unknown) => { console.error(`[assets] no tiny version of ${url}`, error); return null; });
      if (tiny) return tiny;
    }
    const { texture, whole, side } = await this.parse(url, group, options);
    await this.stream.upload(texture);
    if (url.toLowerCase().endsWith('.ktx2')) {
      this.kept.push({ url, options, texture, side, whole, failed: false });
      this.sharpen();
    }
    return texture;
  }

  private async parse(url: string, group: LoadGroup, options: TextureOptions, given?: ArrayBuffer): Promise<{ texture: Texture; whole: number; side: number }> {
    const data = given ?? await this.buffer(url, group);
    let texture: Texture;
    let whole = 0, side = 0;
    if (url.toLowerCase().endsWith('.ktx2')) {
      texture = await new Promise<Texture>((resolve, reject) => {
        this.ktx2.parse(data, resolve as (t: Texture) => void, (e) => reject(new Error(`${url}: ${e instanceof Error ? e.message : String(e)}`)));
      });
      const isSrgb = texture.colorSpace === SRGBColorSpace;
      if (isSrgb !== options.srgb) {
        console.warn(`[assets] ${url} was encoded as ${isSrgb ? 'sRGB' : 'linear'} but asked for as ${options.srgb ? 'sRGB' : 'linear'}. Encode it again with the right preset.`);
      }
      const levels = texture.mipmaps as unknown as Array<{ width: number; height: number }>;
      whole = side = Math.max(levels[0]?.width ?? 0, levels[0]?.height ?? 0);
      const out = levelsToLeaveOut(levels, LIMIT[this.quality]);
      if (out) {
        levels.splice(0, out);
        side = Math.max(levels[0]!.width, levels[0]!.height);
        (texture as { image: unknown }).image = { width: levels[0]!.width, height: levels[0]!.height };
      }
    } else {
      // PNG, JPG and WebP work for quick tests. Ship KTX2.
      const bitmap = await createImageBitmap(new Blob([data]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      texture = new Texture(bitmap);
      texture.flipY = false; // same as KTX2 and glTF
      texture.generateMipmaps = true;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      texture.needsUpdate = true;
    }
    texture.colorSpace = options.srgb ? SRGBColorSpace : texture.colorSpace === LinearSRGBColorSpace ? LinearSRGBColorSpace : NoColorSpace;
    if (options.repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = Math.min(8, this.renderer.getMaxAnisotropy());
    texture.name = url;
    return { texture, whole, side };
  }

  /** Textures inside a GLB would otherwise reach the card in one piece, in the first frame that shows them. */
  private async uploadInside(scene: Object3D): Promise<void> {
    const found = new Set<Texture>();
    scene.traverse((o) => {
      const { material } = o as Mesh;
      if (!material) return;
      for (const m of Array.isArray(material) ? material : [material]) {
        for (const key in m) {
          const value = m[key as keyof Material] as unknown;
          if ((value as Texture | null)?.isTexture) found.add(value as Texture);
        }
      }
    });
    await Promise.all([...found].map((t) => this.stream.upload(t)));
  }

  // ---------- Better versions ----------

  /** What this tier would like instead of what is on the card, or null. */
  private better(k: Kept): string | null {
    const limit = LIMIT[this.quality];
    const large = largeVersion(k.url);
    if (limit > k.whole && large !== k.url && large in this.downloads.sizes) return k.side > k.whole ? null : large;
    return k.side < Math.min(limit, k.whole) ? k.url : null;
  }
  private sharpen(): void {
    if (!this.running || !this.stream.canExchange) return;
    const rank = (k: Kept) => { const at = ORDER.findIndex((p) => k.url.startsWith(p)); return at < 0 ? ORDER.length : at; };
    while (this.sharpening < SHARPEN_AT_ONCE) {
      let next: Kept | null = null;
      for (const k of this.kept) if (!k.failed && !this.exchanging.has(k) && this.better(k) && (!next || rank(k) < rank(next))) next = k;
      if (!next) return;
      const chosen = next;
      this.sharpening++;
      this.exchanging.add(chosen);
      this.exchange(chosen, this.better(chosen)!).catch((error: unknown) => {
        chosen.failed = true;
        console.error(`[assets] the better version of ${chosen.url} could not be used`, error);
      }).finally(() => {
        this.sharpening--;
        this.exchanging.delete(chosen);
        this.sharpen();
      });
    }
  }
  private readonly exchanging = new Set<Kept>();

  private async exchange(k: Kept, url: string): Promise<void> {
    const { texture: large, side } = await this.parse(url, 'stream', k.options);
    if (side <= k.side) {
      console.warn(`[assets] ${url} is ${side} pixels, no larger than the ${k.side} it should replace`);
      k.failed = true;
      return;
    }
    await this.stream.upload(large);
    this.stream.exchange(k.texture, large);
    k.side = side;
  }

  dispose(): void {
    this.ktx2.dispose();
  }
}
