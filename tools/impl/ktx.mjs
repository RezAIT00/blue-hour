// PNG in, KTX2 out, for the four kinds of texture in decision D7. CPU only, so it does not need the render queue.
// Basis Universal (Apache-2.0) through the package ktx2-encoder (MIT). It refuses images over 12 megapixels, so UASTC levels
// are cut into strips, encoded side by side and joined: its blocks do not depend on each other.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { constants, zstdCompress } from 'node:zlib';
import { Worker } from 'node:worker_threads';
import { createDefaultContainer, KHR_SUPERCOMPRESSION_ZSTD, read, write } from 'ktx-parse';
import sharp from 'sharp';
import { parseArgs } from '../lib/args.mjs';

const presets = {
  'color-hero': { uastc: true, srgb: true, normal: false, rdo: 1, use: 'close-up colour' },
  'color-far': { uastc: false, srgb: true, normal: false, quality: 190, use: 'distant or soft colour, about a fifth of the size' },
  normal: { uastc: true, srgb: false, normal: true, rdo: 0.5, use: 'tangent-space normals, +Y up' },
  orm: { uastc: true, srgb: false, normal: false, rdo: 1, use: 'occlusion R, roughness G, metalness B' },
  mask: { uastc: true, srgb: false, normal: false, alpha: true, rdo: 1, use: 'like orm, with a fourth mask in the alpha channel' },
};
const zstd = promisify(zstdCompress);
const args = parseArgs(process.argv.slice(2), ['best']);
const preset = presets[args.preset];
if (!preset || !args._.length) {
  console.log(`node tools/ktx.mjs --preset <name> [--out <file or folder>] [--size 2048] [--rdo 0..4] [--best] <image> [more images]\n${Object.entries(presets).map(([k, v]) => `  ${k.padEnd(11)} ${v.use}`).join('\n')}`);
  process.exit(1);
}
const settings = { ...preset, rdo: args.rdo === undefined ? (preset.rdo ?? 0) : Number(args.rdo), effort: args.best ? 3 : 2, whole: !preset.uastc };

// ---------- Workers ----------
const pool = [];
const queue = [];
const waiting = new Map();
let nextId = 0;
const feed = () => {
  for (const w of pool) if (!w.job && queue.length) {
    w.job = queue.shift();
    w.postMessage(w.job.message, [w.job.message.pixels.buffer]);
  }
};
function encode(pixels, width, height, extra) {
  if (pool.length < Math.min(8, os.availableParallelism() - 2)) {
    const w = new Worker(new URL('../lib/ktx-worker.mjs', import.meta.url));
    w.on('message', ({ id, out, error }) => {
      w.job = null;
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      if (error) reject(new Error(error));
      else resolve(out);
      feed();
    });
    w.on('error', (e) => { for (const { reject } of waiting.values()) reject(e); });
    pool.push(w);
  }
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject });
    queue.push({ message: { id, pixels, width, height, settings: { ...settings, ...extra } } });
    feed();
  });
}

// ---------- Mipmaps ----------
const toLinear = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** Pixels as floats: colour in linear light, normals as vectors. */
function decode(bytes) {
  const out = new Float32Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = i % 4 === 3 ? bytes[i] / 255 : settings.normal ? bytes[i] / 127.5 - 1 : settings.srgb ? toLinear[bytes[i]] : bytes[i] / 255;
  return out;
}
function toBytes(level) {
  const out = new Uint8Array(level.length);
  for (let i = 0; i < out.length; i += 4) {
    let [x, y, z] = [level[i], level[i + 1], level[i + 2]];
    if (settings.normal) {
      const l = 1 / Math.max(1e-6, Math.hypot(x, y, z));
      [x, y, z] = [(x * l + 1) / 2, (y * l + 1) / 2, (z * l + 1) / 2];
    } else if (settings.srgb) [x, y, z] = [toSrgb(x), toSrgb(y), toSrgb(z)];
    out[i] = Math.round(x * 255);
    out[i + 1] = Math.round(y * 255);
    out[i + 2] = Math.round(z * 255);
    out[i + 3] = Math.round(level[i + 3] * 255);
  }
  return out;
}
function half(level, w, h) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1);
  const out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const y1 = Math.min(h - 1, y * 2 + 1) * w, y0 = y * 2 * w, x0 = x * 2, x1 = Math.min(w - 1, x0 + 1);
    for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = (level[(y0 + x0) * 4 + c] + level[(y0 + x1) * 4 + c] + level[(y1 + x0) * 4 + c] + level[(y1 + x1) * 4 + c]) / 4;
  }
  return out;
}

// ---------- One file ----------
const STRIP = 1 << 19; // pixels per job
async function convert(file, target) {
  const began = performance.now();
  if (settings.alpha && args.size) throw new Error('mask: change the size before you save the picture. Resizing here would multiply the masks by the fourth one.');
  let image = sharp(file, { limitInputPixels: false }).toColourspace('srgb').ensureAlpha();
  if (args.size) image = image.resize(Number(args.size), Number(args.size), { fit: 'inside', withoutEnlargement: true });
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  if (width % 4 || height % 4) throw new Error(`${file} is ${width}x${height}. Both sides must be multiples of 4, best a power of two.`);
  const pixels = new Uint8Array(data);
  if (settings.normal || !(settings.srgb || settings.alpha)) for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;

  let bytes, count, hasAlpha = false;
  if (settings.whole) {
    if (width * height > 12 * 1024 * 1024) throw new Error(`${file} is ${width}x${height}: color-far takes at most 12 megapixels. Add --size 2048, or use color-hero.`);
    bytes = await encode(pixels, width, height);
    count = read(bytes).levels.length;
  } else {
    const jobs = [];
    let level = decode(pixels), w = width, h = height, source = pixels;
    for (;;) {
      const rows = Math.max(4, Math.floor(STRIP / w / 4) * 4);
      const strips = [];
      for (let y = 0; y < h; y += rows) strips.push(encode(source.slice(y * w * 4, Math.min(h, y + rows) * w * 4), w, Math.min(rows, h - y)));
      jobs.push(Promise.all(strips));
      if (w === 1 && h === 1) break;
      level = half(level, w, h);
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
      source = toBytes(level);
    }
    // A tiny supercompressed file from the encoder supplies the format description.
    for (let i = 3; i < pixels.length && !hasAlpha; i += 4) hasAlpha = pixels[i] < 255;
    const sample = read(await encode(new Uint8Array(64).fill(hasAlpha ? 128 : 255), 4, 4, { sample: true }));
    const levels = await Promise.all(jobs.map(async (job) => {
      const raw = Buffer.concat(await job);
      return { levelData: new Uint8Array(await zstd(raw, { params: { [constants.ZSTD_c_compressionLevel]: 17 } })), uncompressedByteLength: raw.length };
    }));
    const container = Object.assign(createDefaultContainer(), {
      vkFormat: 0, typeSize: 1, pixelWidth: width, pixelHeight: height, pixelDepth: 0, layerCount: 0, faceCount: 1, levelCount: levels.length,
      supercompressionScheme: KHR_SUPERCOMPRESSION_ZSTD, dataFormatDescriptor: sample.dataFormatDescriptor,
      keyValue: { KTXorientation: 'rd', KTXwriter: 'bluehour tools/ktx.mjs', preset: args.preset },
      levels,
    });
    bytes = write(container, { keepWriter: true });
    count = levels.length;
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
  console.log(`${target}  ${width}x${height}, ${count} mipmaps${settings.whole ? '' : `, ${hasAlpha ? 'with' : 'no'} alpha`}, ${(bytes.length / 1048576).toFixed(2)} MB, ${((bytes.length * 8) / (width * height)).toFixed(1)} bits per pixel, ${((performance.now() - began) / 1000).toFixed(1)} s`);
}

let code = 0;
for (const file of args._) {
  const name = `${path.basename(file, path.extname(file))}.ktx2`;
  const target = !args.out ? path.join(path.dirname(file), name) : args.out.toLowerCase().endsWith('.ktx2') ? args.out : path.join(args.out, name);
  try {
    if (args.out?.toLowerCase().endsWith('.ktx2') && args._.length > 1) throw new Error('--out must be a folder when there is more than one image');
    await convert(file, target);
  } catch (e) {
    console.error(`${file}: ${e.message}`);
    code = 1;
  }
}
await Promise.all(pool.map((w) => w.terminate()));
process.exit(code);
