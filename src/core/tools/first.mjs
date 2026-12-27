// Writes src/core/first.json: the files the title waits for, so that they are fetched side by side from the first moment.
//   node src/core/tools/first.mjs --as O1 [--dry]      takes its own turn, 15 seconds. After it: late.mjs checks the list
// High and Low together: what only one of them needs is listed too as long as it is small, and named here when it is not.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2), ['dry']), root = findRoot(import.meta.dirname), MB = 1048576;
await takeTurn();
const view = await openView(root, args.as, 'first'), { server, url } = await serve(root, view.dir), browser = await launch({ shaders: path.join(root, 'out/tmp/shaders', args.as ?? 'main') });
let code = 0, emptied = 0;
try {
  const found = {};
  for (const [q, more] of [['high', {}], ['low', { backend: 'webgl2' }]]) {
    // The page gets an empty list, so that a file nobody uses any more falls out.
    const pages = { newPage: async (o) => { const page = await browser.newPage(o); await page.route(/first\.json/, (r) => { emptied++; return r.fulfill({ contentType: 'text/javascript', body: 'export default []' }); }); return page; } };
    const { page } = await openGame(pages, url, { width: 640, height: 360, query: new URLSearchParams({ harness: '', q, seed: 1, ...more }) });
    found[q] = await page.evaluate(() => [...window.__bluehour.engine.downloads.files.values()].filter((f) => f.group === 'first').map(({ url, bytes }) => ({ url, bytes })));
    await page.close();
  }
  const sum = (l) => l.reduce((s, f) => s + (f.bytes ?? 0), 0) / MB, high = new Set(found.high.map((f) => f.url));
  const both = found.high.filter((f) => found.low.some((g) => g.url === f.url));
  const listed = both.map((f) => f.url).sort();
  console.log(`High waits for ${found.high.length} files, ${sum(found.high).toFixed(1)} MB. Low for ${found.low.length}, ${sum(found.low).toFixed(1)} MB. Allowed are 60. In both, and so in the list: ${listed.length}`);
  for (const [q, l] of [['High', found.high.filter((f) => !both.includes(f))], ['Low', found.low.filter((f) => !high.has(f.url))]]) for (const f of l) console.log(`  only ${q}: ${f.url} ${((f.bytes ?? 0) / MB).toFixed(2)} MB`);
  for (const f of [...found.high].sort((a, b) => b.bytes - a.bytes).slice(0, 8)) console.log(`  ${((f.bytes ?? 0) / MB).toFixed(2)} MB  ${f.url}`);
  if (Math.max(sum(found.high), sum(found.low)) > 60) code = 1;
  if (emptied < 2) throw new Error('the page still used the old list, nothing written');
  if (!args.dry) fs.writeFileSync(path.join(root, 'src/core/first.json'), `${JSON.stringify(listed, null, 2)}\n`);
} catch (e) { console.error(String(e.message ?? e)); code = 1; }
await browser.close();
await server.close();
process.exit(code);
