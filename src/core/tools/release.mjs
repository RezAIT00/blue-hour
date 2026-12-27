// Builds the game as a plain folder and proves it the way a stranger's web host would serve it: in a subfolder, no special headers, exact names.
//   node src/core/tools/release.mjs --as O1 [--name try] [--no-browser]     takes its own turn in the queue. One minute
//   --plain     keeps the names of the functions, for arrive.mjs --profile
// Checks: every file found, WebGPU and WebGL2 start and fly, sizes (CONTRACT 4), no trace of this PC in any file.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, verdict } from '../../../tools/lib/browser.mjs';
import { serveStatic } from '../../../tools/lib/static.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { unpacked } from './packing.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2), ['no-browser', 'plain']), root = findRoot(import.meta.dirname), MB = 1048576;
if (!args['no-browser']) await takeTurn();
const view = await openView(root, args.as, 'release'), out = path.join(root, 'out/release', args.name ?? 'try'), site = path.join(out, 'some/folder');
fs.rmSync(site, { recursive: true, force: true });
const built = spawnSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', view.dir, '--outDir', site, '--emptyOutDir', '--logLevel', 'warn', ...(args.plain ? ['--minify', 'false'] : [])], { cwd: view.dir, stdio: 'inherit', windowsHide: true });
const bad = built.status === 0 ? [] : ['the build failed'];
const files = fs.existsSync(site) ? fs.readdirSync(site, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)) : [];
const sizes = files.map((f) => ({ f: path.relative(site, f).replaceAll('\\', '/'), n: fs.statSync(f).size })), all = sizes.reduce((s, x) => s + x.n, 0);
if (all > 400 * MB) bad.push(`the whole site has ${(all / MB).toFixed(0)} MB, allowed are 400`);
for (const { f, n } of sizes) if (n > 50 * MB) bad.push(`${f} has ${(n / MB).toFixed(0)} MB, allowed are 50`);
// Names of this PC and its user, as they are and as a path writes them.
const user = os.userInfo().username, traces = [user, os.hostname(), 'source/repos', 'source\\\\repos', 'source\\repos'].filter((w) => w.length > 3).map((w) => w.toLowerCase());
for (const f of files) {
  const text = unpacked(fs.readFileSync(f)).toString('latin1').toLowerCase();
  for (const w of traces) if (text.includes(w)) bad.push(`${path.relative(site, f)} contains a trace of this PC`);
}
console.log(`${files.length} files, ${(all / MB).toFixed(1)} MB, largest ${sizes.sort((a, b) => b.n - a.n).slice(0, 3).map((x) => `${x.f} ${(x.n / MB).toFixed(1)}`).join(', ')}`);
if (!bad.length && !args['no-browser']) {
  const server = await serveStatic(out), browser = await launch({});
  try {
    for (const backend of ['webgpu', 'webgl2']) {
      const { page, info, problems } = await openGame(browser, `${server.url}some/folder/`, { width: 1280, height: 720, query: new URLSearchParams(backend === 'webgl2' ? { backend } : { q: 'high' }) });
      const flown = await page.evaluate(async () => {
        const h = window.__bluehour, e = h.engine;
        h.bot(true);
        await h.load({ seed: 1 });
        h.play();
        for (const until = performance.now() + 6000; performance.now() < until;) await new Promise(requestAnimationFrame);
        // The code comes past the engine's own count.
        const code = performance.getEntriesByType('resource').filter((r) => /\.(m?js|css|wasm)$/.test(new URL(r.name).pathname)).reduce((sum, r) => sum + r.decodedBodySize, 0);
        return { metres: Math.round(e.ctx.courier.distance), first: e.downloads.total('first').bytes + code, stream: e.downloads.total('stream').bytes };
      });
      if (verdict(await page.evaluate(() => window.__bluehour.info()), problems, backend) || flown.metres < 20) bad.push(`${backend} does not hold: ${flown.metres} m flown`);
      if (!Number.isFinite(flown.first + flown.stream) || flown.first < 0.5 * MB) bad.push(`${backend}: the download was not measured (${flown.first}, ${flown.stream})`);
      if (flown.first > 60 * MB) bad.push(`the first download has ${(flown.first / MB).toFixed(1)} MB, allowed are 60`);
      console.log(`${backend}: starts, ${flown.metres} m in 6 s, first download ${(flown.first / MB).toFixed(1)} MB, behind it ${(flown.stream / MB).toFixed(1)} MB, quality ${info.quality}`);
      await page.close();
    }
  } catch (e) { bad.push(String(e.message ?? e)); }
  await browser.close();
  await server.close();
}
for (const b of bad) console.error(`  ${b}`);
if (!bad.length) fs.writeFileSync(path.join(out, 'commit.txt'), `${view.head.slice(0, 7)}${args.as ? ` with the open files of ${args.as}` : ''}\n`); // for pack.mjs
else fs.rmSync(path.join(out, 'commit.txt'), { force: true });
console.log(bad.length ? 'DOES NOT HOLD' : `HOLDS  ${site}`);
process.exit(bad.length ? 1 : 0);
