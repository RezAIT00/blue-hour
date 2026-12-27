// All browser checks and films see an immutable production build, even when main moves.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { launch } from '../lib/browser.mjs';
import { QUEUE, turnHolder } from '../lib/queue.mjs';
import { findRoot, git, openView } from '../lib/view.mjs';

export const root = findRoot(import.meta.dirname);
export const home = path.join(root, 'out/critic');
export const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
export function save(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file+'.part', JSON.stringify(data, null, 1));
  fs.renameSync(file+'.part', file);
}
export function named(base, name) {
  if (!/^[a-z0-9][-a-z0-9_.]*$/i.test(name)) throw new Error('Choose a simple folder name.');
  return path.join(home, base, name);
}
export const main = (ref = 'main') => git(root, ['rev-parse', '--verify', ref+'^{commit}']).trim();
export async function makeSite(revision) {
  const dir = path.join(home, 'builds', revision);
  const file = path.join(dir, 'manifest.json');
  if (fs.existsSync(file)) return read(file);
  process.env.BLUEHOUR_MAIN = revision;
  const view = await openView(root, undefined, 'critic');
  if (view.head !== revision) throw new Error('Build source changed');
  const site = path.join(dir, 'site');
  await build({ root: view.dir, configFile: path.join(view.dir, 'vite.config.mjs'), logLevel: 'error', build: { outDir: site, emptyOutDir: false } });
  const files = fs.readdirSync(site, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => {
    const src = path.join(e.parentPath, e.name);
    return { name: path.relative(site, src).replaceAll('\\', '/'), bytes: fs.statSync(src).size };
  });
  const data = { revision, site, files };
  save(file, data);
  return data;
}
export function command(bin, argv, timeout = 140000) {
  const r = spawnSync(bin, argv, { cwd: root, stdio: 'inherit', windowsHide: true, timeout });
  if (r.status !== 0) throw r.error ?? new Error(bin+' exited '+r.status);
}
export function queued(...args) {
  if (!QUEUE) { command(process.execPath, [process.argv[1], ...args], 0); return; }
  if (turnHolder()) throw new Error('Run this driver outside the queue. It takes separate turns automatically.');
  command(process.execPath, [QUEUE, '--name', 'bluehour-S5', '--', process.execPath, process.argv[1], ...args], 0);
}
const types = { html:'text/html', css:'text/css', js:'text/javascript', mjs:'text/javascript', wasm:'application/wasm', json:'application/json', png:'image/png', jpg:'image/jpeg', svg:'image/svg+xml', webp:'image/webp', ktx2:'image/ktx2', glb:'model/gltf-binary', wav:'audio/wav', ogg:'audio/ogg', woff2:'font/woff2' };
// Windows resolves the wrong case silently. Require an exact match from the build inventory.
export async function session(buildInfo, callback, { headed = false, onSave, deadline = 165000, prefix = '/one/more/', port = 5310 } = {}) {
  if (!turnHolder()) throw new Error('Browser requires a gpu-turns ticket.');
  const { site, files } = buildInfo, sizes = new Map(files.map((f) => [f.name, f.bytes]));
  const traffic = [], missing = [];
  const server = http.createServer((req, res) => {
    let url;
    try { url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
    catch { res.writeHead(400).end(); return; }
    if (req.method === 'POST' && onSave && /^\/__save\/(\d{6}|seam)\.(jpg|png)$/.test(url)) {
      const bytes = [];
      req.on('data', (chunk) => bytes.push(chunk));
      req.on('end', () => {
        try { onSave(url.slice(8), Buffer.concat(bytes)); res.end('ok'); }
        catch (err) { res.writeHead(500).end(String(err)); }
      });
      return;
    }
    const name = url === prefix ? 'index.html' : url.slice(prefix.length);
    if (!url.startsWith(prefix) || !sizes.has(name)) {
      missing.push(url);
      res.writeHead(404).end();
      return;
    }
    traffic.push({ name, bytes: sizes.get(name) });
    res.writeHead(200, { 'Content-Type': types[name.split('.').at(-1)] ?? 'application/octet-stream', 'Content-Length': sizes.get(name) });
    fs.createReadStream(path.join(site, name)).on('error', (e) => res.destroy(e)).pipe(res);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  let browser;
  const timer = setTimeout(() => { void browser?.close(); }, deadline);
  try {
    browser = await launch({ headed });
    return await callback({ browser, url: 'http://127.0.0.1:'+server.address().port+prefix, traffic, missing });
  } finally {
    clearTimeout(timer);
    await browser?.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

