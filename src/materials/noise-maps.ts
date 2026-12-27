// The noise pictures as textures. A material can hold one at once, its pixels come from a worker a moment later: `noiseThere` says when.
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';
import { type PictureName, pictures, SIZE } from './noise';

const names = Object.keys(pictures) as PictureName[], textures = new Map<PictureName, DataTexture>(), pixels = new Map<PictureName, Uint8Array>();

function put(name: PictureName): void {
  const texture = textures.get(name), data = pixels.get(name);
  if (!texture || !data) return;
  (texture.image.data as Uint8Array).set(data);
  texture.needsUpdate = true;
}
/** So many seconds without a new picture, and the page makes the rest itself. Counted from the last one: a slow PC may need long for all of them. */
const PATIENCE = 5;
/** Resolves when every picture is there. Nothing may be drawn before. Without workers, as in a test, they are made on the spot. */
export const noiseThere = new Promise<void>((done) => {
  if (typeof Worker === 'undefined') { done(); return; }
  let worker: Worker | undefined, clock: ReturnType<typeof setInterval> | undefined, quiet = 0, over = false;
  const end = () => { over = true; clearInterval(clock); worker?.terminate(); done(); };
  const here = (why: string) => {
    if (over) return;
    const missing = names.filter((name) => !pixels.has(name));
    console.warn(`[noise] ${why}: the page makes ${missing.length} of ${names.length} pictures itself`);
    for (const name of missing) { pixels.set(name, pictures[name]().data); put(name); }
    end();
  };
  // A worker can die without a word, or its file never comes. In seconds one by one and not five at once: a page that stood still itself for as long
  // has the pictures lying in its letter box, and gets to them before the next beat.
  const wait = () => {
    clearInterval(clock);
    quiet = 0;
    clock = setInterval(() => { if (++quiet >= PATIENCE) here(`no picture from the worker for ${PATIENCE} s`); }, 1000);
  };
  try {
    worker = new Worker(new URL('./noise-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<{ name: PictureName; data: Uint8Array }>) => {
      if (over) return;
      wait();
      pixels.set(data.name, data.data);
      put(data.name);
      if (pixels.size === names.length) end();
    };
    worker.onerror = () => here('the worker has failed');
    wait();
  } catch { here('no worker'); }
});

export function noiseMap(name: PictureName): DataTexture {
  let texture = textures.get(name);
  if (texture) return texture;
  const size = SIZE[name];
  texture = new DataTexture(new Uint8Array(size * size * 4), size, size, RGBAFormat, UnsignedByteType);
  textures.set(name, texture);
  texture.name = `noise ${name}`;
  texture.colorSpace = NoColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  put(name);
  return texture;
}
