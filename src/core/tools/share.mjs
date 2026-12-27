// What does each builder's part cost, against the shares of D10?
//   node src/core/tools/share.mjs --as S2 [--shots chase,crossing] [--q high]       takes its own turn, 10 seconds
// Draws and triangles per module in the main view, worst of the shots. The mirror and shadows draw things a second time, that counts for O2.
// Memory: geometry under the module's root, and its pictures from public/ as they lie on the card (one byte a texel, 4K instead of 2K).
import fs from 'node:fs';
import path from 'node:path';
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, reportInfo, serve, verdict } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname), MB = 1048576, q = args.q ?? 'high';
// module: owner, draws, million triangles, MB on the card, MB of the first download, MB of all files
const SHARES = { light: ['O2', 170, 0.55, 400, 28, 120], street: ['O3', 130, 1.3, 370, 12, 110], courier: ['O4', 25, 0.15, 90, 10, 35], objects: ['S2', 70, 0.45, 160, 6, 50], machines: ['S3', 60, 0.45, 120, 5, 40], people: ['O4', 4, 0.045, 24, 1.5, 8], fx: ['S4', 40, 0.1, 40, 2, 10], ui: ['O5', 5, 0.02, 20, 3, 10], audio: ['S1', 0, 0, 0, 3, 25] };
const OF = { game: 'ui', camera: 'ui', input: 'ui' }, FOLDER = { light: 'light', materials: 'light', street: 'street', courier: 'courier', objects: 'objects', machines: 'machines', people: 'people', fx: 'fx', ui: 'ui', audio: 'audio' };
await takeTurn();
const view = await openView(root, args.as, 'share'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 1;
try {
  const { page, info, problems } = await openGame(browser, url, { width: 1920, height: 1080, query: new URLSearchParams({ harness: '', q, seed: 1 }) });
  reportInfo(info);
  const r = await page.evaluate(async (shots) => {
    const h = window.__bluehour, e = h.engine, { watchDraws } = await import('/src/core/three-inside.ts');
    const roots = new Map(e.slots.map((s) => [s.ctx.world, s.key])), keys = new Set(e.slots.map((s) => s.key));
    const whose = (o) => { for (let p = o; p; p = p.parent) { if (roots.has(p)) return roots.get(p); const m = p.userData?.module; if (keys.has(m)) return m; } return 'light'; };
    // The light may draw a layer with a camera of its own that stands in the same place. The mirror's stands below the road, a lamp's elsewhere.
    const here = e.camera.position.clone(), there = e.camera.position.clone(), eye = (c) => c === e.camera || (c.isPerspectiveCamera && here.setFromMatrixPosition(e.camera.matrixWorld).distanceTo(there.setFromMatrixPosition(c.matrixWorld)) < 0.05);
    const worst = {};
    for (const shot of shots) {
      await h.shot(shot);
      const now = {}, total = { draws: 0, tris: 0 };
      const stop = watchDraws(e.renderer, (object, _material, camera, _pass, triangles) => {
        const own = whose(object), key = own === 'light' || eye(camera) ? own : 'light';
        (now[key] ??= { draws: 0, tris: 0 }).draws++;
        now[key].tris += triangles;
        total.draws++;
        total.tris += triangles;
      });
      await h.step(1);
      stop();
      now.all = total;
      for (const [k, v] of Object.entries(now)) { const w = (worst[k] ??= { draws: 0, tris: 0, shot }); if (v.draws > w.draws) { w.draws = v.draws; w.shot = shot; } w.tris = Math.max(w.tris, v.tris); }
    }
    const geometry = {}, seen = new Set();
    for (const s of e.slots) s.ctx.world.traverse((o) => { if (!o.geometry || seen.has(o.geometry)) return; seen.add(o.geometry); const g = o.geometry; let n = g.index?.array.byteLength ?? 0; for (const a of Object.values(g.attributes)) n += (a.data ?? a).array.byteLength; geometry[s.key] = (geometry[s.key] ?? 0) + n; });
    return { worst, geometry, files: [...e.downloads.files.values()].map(({ url, group, bytes }) => ({ url, group, bytes })), textures: e.renderer.info.memory.texturesSize };
  }, list(args.shots ?? 'chase,back,street,above,crossing'));
  const side = (file) => { const b = Buffer.alloc(48), f = fs.openSync(path.join(root, 'public', file), 'r'); fs.readSync(f, b, 0, 48, 0); fs.closeSync(f); return b.readUInt32LE(20) * Math.max(1, b.readUInt32LE(24)) * Math.max(1, b.readUInt32LE(32)) * Math.max(1, b.readUInt32LE(36)); };
  const sum = {}, add = (key, name, n) => { ((sum[key] ??= { card: 0, first: 0, whole: 0 })[name] += n); }, names = new Set(r.files.map((f) => f.url));
  for (const f of r.files) {
    const key = FOLDER[f.url.split('/')[0]] ?? 'core';
    if (f.group === 'first') add(key, 'first', f.bytes);
    if (f.url.endsWith('.ktx2') && fs.existsSync(path.join(root, 'public', f.url)) && !names.has(f.url.replace('.ktx2', '.4k.ktx2'))) add(key, 'card', side(f.url) * 4 / 3);
  }
  for (const f of fs.readdirSync(path.join(root, 'public'), { recursive: true, withFileTypes: true })) if (f.isFile()) add(FOLDER[path.relative(path.join(root, 'public'), f.parentPath).split(path.sep)[0]] ?? 'core', 'whole', fs.statSync(path.join(f.parentPath, f.name)).size);
  for (const [k, n] of Object.entries(r.geometry)) add(OF[k] ?? k, 'card', n);
  for (const [from, to] of Object.entries(OF)) if (r.worst[from]) { const w = (r.worst[to] ??= { draws: 0, tris: 0, shot: r.worst[from].shot }); w.draws += r.worst[from].draws; w.tris += r.worst[from].tris; }
  const over = [], cell = (is, may, digits = 0) => `${is.toFixed(digits)} / ${may}${is > may ? ' OVER' : ''}`.padEnd(18);
  console.log(`\nmain ${view.head.slice(0, 7)}${args.as ? ` with the files of ${args.as}` : ''}, ${q}. is / allowed\n${'part'.padEnd(16)}${'draws'.padEnd(18)}${'M triangles'.padEnd(18)}${'MB on the card'.padEnd(18)}${'MB first'.padEnd(18)}${'MB of files'.padEnd(18)}`);
  for (const [key, [owner, ...may]] of Object.entries(SHARES)) {
    const w = r.worst[key] ?? { draws: 0, tris: 0 }, s = sum[key] ?? { card: 0, first: 0, whole: 0 }, is = [w.draws, w.tris / 1e6, s.card / MB, s.first / MB, s.whole / MB];
    console.log(`${`${key} ${owner}`.padEnd(16)}${is.map((n, i) => cell(n, may[i], i ? 2 : 0)).join('')}${w.shot ?? ''}`);
    if (is.some((n, i) => n > may[i])) over.push(`${key} (${owner})`);
  }
  console.log(`${'whole picture'.padEnd(16)}${cell(r.worst.all.draws, 500)}${cell(r.worst.all.tris / 1e6, 3, 2)}${(r.textures / MB).toFixed(0)} MB of all textures, with the drawing surfaces of the light, allowed 1200`);
  code = verdict(info, problems, 'webgpu');
  console.log(over.length ? `OVER ITS SHARE: ${over.join(', ')}` : 'EVERYBODY WITHIN THE SHARE');
  if (over.length) code ||= 1;
} catch (e) { console.error(String(e.message ?? e)); }
await browser.close();
await server.close();
process.exit(code);
