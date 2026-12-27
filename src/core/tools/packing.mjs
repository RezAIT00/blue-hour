// The other half of src/core/packed.ts: squeezes what gets a good deal smaller while the game is built, and cuts small textures out of large ones.
// Used by vite.config.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync, gzip } from 'node:zlib';

const squeeze = promisify(gzip), MARK = Buffer.from('BHZ1'), WORTH = 0.92;

/** The packed bytes, or nothing when it does not become at least 8 % smaller. */
export async function packOne(data) {
  const head = Buffer.alloc(4), small = await squeeze(data, { level: 9 });
  head.writeUInt32LE(data.length);
  return small.length + 8 < data.length * WORTH ? Buffer.concat([MARK, head, small]) : null;
}
/** name -> packed bytes, for the .glb and .bin files of `sizes` (name -> bytes) that are worth it. */
export async function pack(dir, sizes) {
  const done = await Promise.all(Object.keys(sizes).filter((f) => /\.(glb|bin)$/.test(f)).map(async (f) => [f, await packOne(fs.readFileSync(path.join(dir, f)))]));
  return new Map(done.filter(([, data]) => data));
}
/** For tools that read a built site. */
export const unpacked = (data) => (data.length > 8 && data.subarray(0, 4).equals(MARK) ? gunzipSync(data.subarray(8)) : data);

/**
 * The same KTX2 texture without its sharp levels: the largest one that stays is at most `side` long and a multiple of 4 on both edges.
 * Nothing is encoded anew, so the card gets the same format. Null where that cannot be done (the older packing, or a single level).
 */
export function cutKtx2(file, side) {
  const data = Buffer.from(file.buffer, file.byteOffset, file.length), HEAD = 80, ENTRY = 24, [width, height, , , , levels, scheme] = [20, 24, 28, 32, 36, 40, 44].map((at) => data.readUInt32LE(at));
  if (scheme === 1) return null;
  let out = 0;
  for (let i = 1; i < levels && Math.max(width, height) >> out > side; i++) if ((width >> i) % 4 === 0 && (height >> i) % 4 === 0 && width >> i && height >> i) out = i;
  if (!out) return null;
  // Everything stays in its place, and what comes after the levels that stay is cut off: such a file has its smallest level first.
  // (Moved closer together, with a shorter list, the decoder refused it, though every byte was right.)
  const entry = (i) => [Number(data.readBigUInt64LE(HEAD + i * ENTRY)), Number(data.readBigUInt64LE(HEAD + i * ENTRY + 8))];
  let end = 0;
  for (let i = out; i < levels; i++) end = Math.max(end, entry(i)[0] + entry(i)[1]);
  const tiny = Buffer.from(data.subarray(0, end));
  for (let i = out; i < levels; i++) data.copy(tiny, HEAD + (i - out) * ENTRY, HEAD + i * ENTRY, HEAD + (i + 1) * ENTRY);
  tiny.writeUInt32LE(width >> out, 20);
  tiny.writeUInt32LE(height >> out, 24);
  tiny.writeUInt32LE(levels - out, 40);
  return tiny;
}
/** name -> small version in base64, for the textures among `files` that can be cut. */
export function smallOnes(dir, files, side = 32) {
  const out = {};
  for (const f of files) {
    const file = path.join(dir, f), small = f.endsWith('.ktx2') && fs.existsSync(file) ? cutKtx2(fs.readFileSync(file), side) : null;
    if (small) out[f] = small.toString('base64');
  }
  return out;
}
