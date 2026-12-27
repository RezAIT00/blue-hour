// Light maps as art/light/pack.py writes them: BC6H, the small versions behind each other, the sky layer in half the size.
import { ClampToEdgeWrapping, CompressedTexture, DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RGB_BPTC_UNSIGNED_Format, type Texture } from 'three';
import type { AssetLoader, LoadGroup } from '../contracts';
import { openBlocks } from './bc6h';
import { unpacked } from './unpack';
export { unpacked };

/** Whether this card reads BC6H itself. src/render says it before anything is loaded; without it the maps are opened here, large ones in half the size. */
export const card = { blocks: true };

export function lightPicture(data: ArrayBuffer, width: number, height = width, levels = Math.log2(width) - 4): Texture {
  const mips: Array<{ data: Uint8Array<ArrayBuffer>; width: number; height: number }> = [];
  for (let i = 0, w = width, h = height, at = 0; i < levels; i++, w >>= 1, h >>= 1) { mips.push({ data: new Uint8Array(data, at, w * h), width: w, height: h }); at += w * h; }
  let map: Texture;
  if (card.blocks) map = new CompressedTexture(mips, width, height, RGB_BPTC_UNSIGNED_Format, HalfFloatType);
  else {
    if (mips.length > 1 && width > 1024 && height > 1024 && mips.length < 3) mips.shift();
    const open = mips.map((m) => ({ data: openBlocks(m.data, m.width, m.height), width: m.width, height: m.height })), first = open[0]!;
    map = new DataTexture(first.data, first.width, first.height, RGBAFormat, HalfFloatType);
    if (open.length > 1) map.mipmaps = open;
    levels = open.length;
  }
  map.minFilter = levels > 1 ? LinearMipmapLinearFilter : LinearFilter;
  map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.colorSpace = NoColorSpace;
  map.needsUpdate = true;
  return map;
}


/** So many small versions are used, no more: islands lie three texels apart, and further down the lit shop leaks into the dark room beside it. */
const LEVELS = 2;
/**
 * Both layers of one light map, for `materials.get({ ..., baked })`. `folder` as in `light/canalGrand`, `atlas` as in `cg_28`.
 * The second UV set counts v like glTF does (0 at the first row). A map laid out from below (Blender) needs 1 - v. `size` is only a guess: what the file holds counts.
 */
export async function loadBaked(assets: AssetLoader, folder: string, atlas: string, size: number, group: LoadGroup = 'first'): Promise<{ sky: Texture; lamps: Texture }> {
  const [sky, lamps] = await Promise.all(['sky', 'lamps'].map(async (l) => unpacked(await assets.buffer(`${folder}/${atlas}.${l}.bin`, group))));
  const side = (d: ArrayBuffer, guess: number) => { for (const s of [4096, 2048, 1024, 512, 256]) if (d.byteLength >= s * s) return s; return guess; };
  return { sky: lightPicture(sky!, side(sky!, size / 2), undefined, LEVELS - 1), lamps: lightPicture(lamps!, side(lamps!, size), undefined, LEVELS) };
}
