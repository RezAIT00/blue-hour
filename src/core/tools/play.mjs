// The finished game on this PC with one command: npm run play, or a double-click on play.cmd.
// Which game: the commit named in release.txt, whatever main holds by now. Without that file: main as committed.
// Builds dist/ if it does not hold that game, serves it, and prints the address. Opens the page only with --open, as play.cmd does.
//   npm run play -- --port 5300     another port      --build    build again in any case      --only-build    build and stop
//   npm run play -- --folder        build the files as they lie here, whatever release.txt says
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../../..'), dist = path.join(root, 'dist'), stamp = path.join(dist, 'build.json');
const argv = process.argv.slice(2), has = (name) => argv.includes(`--${name}`), value = (name, otherwise) => (has(name) ? argv[argv.indexOf(`--${name}`) + 1] : otherwise);
const SOURCES = ['src', 'public', 'index.html', 'vite.config.mjs', 'package-lock.json'];

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
/** The commit that is handed out, as release.txt names it, or null. */
function released() {
  let text;
  try { text = fs.readFileSync(path.join(root, 'release.txt'), 'utf8'); } catch { return null; }
  const commit = /^[0-9a-f]{7,40}(?=\s|$)/.exec(text)?.[0];
  if (!commit) throw new Error('release.txt must begin with the commit of the released game, 7 to 40 characters.');
  return commit;
}
/** What the build is made from. The same key means the same game. */
function state() {
  const release = has('folder') ? null : released();
  if (release && fs.existsSync(path.join(root, '.git'))) {
    try { const commit = git('rev-parse', '--verify', `${release}^{commit}`); return { from: 'release', commit, key: SOURCES.map((s) => git('rev-parse', `${commit}:${s}`)).join(' ') }; } catch { throw new Error(`The released game ${release} cannot be read here: git is missing, or this copy does not have that commit (git fetch --tags).`); }
  }
  if (release) console.log(`This copy has no git history, so the released game ${release} cannot be built from it. Taking the files as they lie here.`);
  if (!has('folder') && fs.existsSync(path.join(root, '.git'))) {
    try { return { from: 'main', commit: git('rev-parse', '--short', 'main'), key: SOURCES.map((s) => git('rev-parse', `main:${s}`)).join(' ') }; } catch { /* no git here: the files as they lie */ }
  }
  let count = 0, size = 0, newest = 0;
  const walk = (p) => { const s = fs.statSync(p); if (s.isDirectory()) for (const name of fs.readdirSync(p)) walk(path.join(p, name)); else { count++; size += s.size; newest = Math.max(newest, s.mtimeMs); } };
  for (const s of SOURCES) if (fs.existsSync(path.join(root, s))) walk(path.join(root, s));
  return { from: 'folder', key: `${count} files, ${size} bytes, ${Math.round(newest)}` };
}

export async function build(outDir = dist) {
  const now = state(), began = Date.now();
  let dir = root;
  if (now.from === 'release') process.env.BLUEHOUR_MAIN = now.commit; // the view holds this commit instead of main
  if (now.from !== 'folder') {
    const view = await (await import('../../../tools/lib/view.mjs')).openView(root, undefined, 'play');
    if (now.from === 'release' && view.head !== now.commit) throw new Error(`Asked for ${now.commit}, got ${view.head}.`);
    dir = view.dir;
  }
  const { build } = await import('vite');
  await build({ root: dir, configFile: path.join(dir, 'vite.config.mjs'), logLevel: 'error', build: { outDir, emptyOutDir: true } });
  fs.writeFileSync(path.join(outDir, 'build.json'), `${JSON.stringify({ ...now, built: new Date().toISOString() })}\n`);
  console.log(`Built in ${((Date.now() - began) / 1000).toFixed(0)} s from ${now.from === 'folder' ? 'the files in this folder' : `${now.from} ${now.commit.slice(0, 7)}`}.`);
}
/** Does dist/ hold the game that is asked for? A released one is known by its commit, so a finished copy starts without git too. */
function upToDate() {
  let made;
  try { made = JSON.parse(fs.readFileSync(stamp, 'utf8')); } catch { return false; }
  if (!fs.existsSync(path.join(dist, 'index.html'))) return false;
  const release = has('folder') ? null : released();
  if (release && made.commit && (made.commit.startsWith(release) || (made.commit.length >= 7 && release.startsWith(made.commit)))) return true;
  return made.key === state().key;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
/** A plain web server for this PC only. `under` puts the game into a subfolder, `plain` sends no type for files a simple host does not know. */
export function serve(dir, { port = 5300, under = '/', plain = false } = {}) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname), rest = url.startsWith(under) ? url.slice(under.length) : null;
    const file = rest === null ? '' : path.join(dir, rest === '' || rest.endsWith('/') ? `${rest}index.html` : rest);
    const s = file.startsWith(dir) && fs.existsSync(file) ? fs.statSync(file) : null;
    if (!s?.isFile() || !/^(GET|HEAD)$/.test(req.method)) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    const type = TYPES[path.extname(file)], tag = `"${s.size}-${Math.round(s.mtimeMs)}"`, head = { 'cache-control': 'no-cache', etag: tag };
    if (type && !(plain && /wasm|gltf|woff/.test(type))) head['content-type'] = type; else if (!plain) head['content-type'] = 'application/octet-stream';
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head).end(); return; }
    res.writeHead(200, { ...head, 'content-length': s.size });
    if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
  return new Promise((resolve, reject) => {
    let tries = 0;
    server.on('error', (e) => { if (e.code === 'EADDRINUSE' && ++tries < 1) server.listen(0, '127.0.0.1'); else reject(e); });
    server.on('listening', () => resolve({ server, url: `http://localhost:${server.address().port}${under}` }));
    server.listen(port, '127.0.0.1');
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  if (has('build') || has('only-build') || !upToDate()) { console.log('Building the game, a few seconds ...'); await build(); }
  if (!has('only-build')) {
    // The window of play.cmd opens the page by itself (--open).
    const { url } = await serve(dist, { port: Number(value('port', 5300)) });
    console.log(`\n  BLUE HOUR is ready:  ${url}\n\n  Open this address in Chrome or Edge. Leave this window open while you play, Ctrl+C ends it.`);
    if (process.platform === 'win32' && has('open')) spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
    if (process.stdin.isTTY) {
      console.log('  Or press Enter here and it opens in your usual browser.');
      process.stdin.on('data', () => spawn(...(process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]]), { stdio: 'ignore', detached: true }).unref());
    }
  }
}
