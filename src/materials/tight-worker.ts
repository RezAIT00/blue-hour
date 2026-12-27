// Opens the light files away from the page's own thread: gzip, then `loosen`. See unpack.ts.
import { loosen } from './tight';

self.onmessage = async ({ data: { id, data } }: MessageEvent<{ id: number; data: ArrayBuffer }>) => {
  const say = (message: { id: number; data?: ArrayBuffer }, transfer: Transferable[] = []) => (self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage(message, transfer);
  try {
    const open = loosen(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    say({ id, data: open }, [open]);
  } catch { say({ id }); }
};
