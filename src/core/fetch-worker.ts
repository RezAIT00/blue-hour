import { unpack } from './packed';

/** Takes in files away from the page's own thread. There, the last piece of a 14 MB texture cost a whole picture. */
export interface Wanted { id: number; url: string }
export interface Fetched { id: number; status: number; type: string; data?: ArrayBuffer; /** As it came over the line. */ bytes?: number; error?: string }

const worker = self as unknown as { onmessage: (e: MessageEvent<Wanted>) => void; postMessage(m: Fetched | 'here', give?: Transferable[]): void };
let open = 0;
/** The page gives up a worker that is silent for two seconds. A slow connection is no silence. */
setInterval(() => { if (open > 0) worker.postMessage('here'); }, 500);
worker.onmessage = async ({ data: { id, url } }) => {
  open++;
  worker.postMessage('here');
  try {
    const response = await fetch(url, { priority: 'low' });
    const answer: Fetched = { id, status: response.ok ? 200 : response.status, type: response.headers.get('content-type') ?? '' };
    if (!response.ok) return worker.postMessage(answer);
    const data = await response.arrayBuffer();
    answer.bytes = data.byteLength;
    answer.data = await unpack(data);
    worker.postMessage(answer, [answer.data]);
  } catch (error) {
    worker.postMessage({ id, status: 0, type: '', error: String(error) });
  } finally {
    open--;
  }
};
