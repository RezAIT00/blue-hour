// Works out the noise pictures away from the page's own thread, see noise-maps.ts.
import { type PictureName, pictures } from './noise';

for (const name of Object.keys(pictures) as PictureName[]) {
  const { data } = pictures[name]();
  (self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void }).postMessage({ name, data }, [data.buffer]);
}
