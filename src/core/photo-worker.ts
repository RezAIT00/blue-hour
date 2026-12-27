/** Packs one photograph as PNG. On the page's own thread the browser packs only while the page has nothing to do, and a game always has something. */
interface Port { onmessage: ((e: MessageEvent<ImageBitmap>) => void) | null; postMessage(message: Blob | string): void; close(): void }
const port = self as unknown as Port;
port.onmessage = ({ data }) => {
  const copy = new OffscreenCanvas(data.width, data.height);
  copy.getContext('bitmaprenderer')!.transferFromImageBitmap(data);
  copy.convertToBlob({ type: 'image/png' }).then((b) => port.postMessage(b), (e: unknown) => port.postMessage(String(e))).finally(() => port.close());
};
