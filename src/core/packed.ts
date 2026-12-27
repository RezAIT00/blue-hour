/**
 * Models and light files travel packed: the build (vite.config.mjs) squeezes every .glb and .bin that gets a good deal smaller, under its own name.
 * No web host has to be set up for it, and none packs these kinds by itself. Four letters, the size when open, then gzip.
 */
export const MARK = 'BHZ1';
export const mayBePacked = (url: string): boolean => /\.(glb|bin)$/.test(url);

export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  if (data.byteLength < 9) return data;
  const head = new DataView(data);
  for (let i = 0; i < 4; i++) if (head.getUint8(i) !== MARK.charCodeAt(i)) return data;
  const open = await new Response(new Blob([new Uint8Array(data, 8)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (open.byteLength !== head.getUint32(4, true)) throw new Error(`a packed file is damaged: ${open.byteLength} bytes instead of ${head.getUint32(4, true)}`);
  return open;
}
