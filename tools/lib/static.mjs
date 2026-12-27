// A plain web server for a finished build, the way any host would serve it. POST /__save/<name> hands bytes to the tool.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.opus': 'audio/ogg' };

export async function serveStatic(dir, onSave) {
  const base = path.resolve(dir);
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (req.method === 'POST' && url.startsWith('/__save/')) {
      const parts = [];
      req.on('data', (d) => parts.push(d));
      req.on('end', () => {
        Promise.resolve(onSave?.(url.slice(8), Buffer.concat(parts))).then(() => res.end('ok'), (e) => { res.statusCode = 500; res.end(String(e)); });
      });
      return;
    }
    const file = path.join(base, url.endsWith('/') ? `${url}index.html` : url);
    if (!file.startsWith(base) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.statusCode = 404;
      res.end('not found');
      return;
    }
    res.setHeader('content-type', types[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
    res.setHeader('content-length', fs.statSync(file).size);
    fs.createReadStream(file).pipe(res);
  });
  server.keepAliveTimeout = 600000; // node closes idle connections after 5 s, and a picture sent at that moment is lost
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) };
}
