// Does every shader fit into the smallest card a browser may offer? Counts the textures of each fragment and vertex shader, in every tier.
//   node src/core/tools/limits.mjs --as O1 [--q low,medium,high] [--most 16]      takes its own turn, about 15 s for each tier
// 16 textures in a stage is what WebGL 2 and many WebGPU cards (Macs, phones, graphics inside the processor) give. This PC gives more, so it never complains by itself.
import { list, parseArgs } from '../../../tools/lib/args.mjs';
import { launch, openGame, serve } from '../../../tools/lib/browser.mjs';
import { findRoot, openView } from '../../../tools/lib/view.mjs';
import { takeTurn } from './turn.mjs';

const args = parseArgs(process.argv.slice(2)), root = findRoot(import.meta.dirname), most = Number(args.most ?? 16);
await takeTurn();
const view = await openView(root, args.as, 'limits'), { server, url } = await serve(root, view.dir), browser = await launch({});
let code = 0;
try {
  for (const q of list(args.q ?? 'low,medium,high')) {
    const pages = { newPage: async (o) => {
      const page = await browser.newPage(o);
      await page.addInitScript(() => {
        const made = (globalThis.__shaders = []), own = GPUDevice.prototype.createShaderModule;
        GPUDevice.prototype.createShaderModule = function (d) { made.push({ label: d.label ?? '', code: d.code }); return own.call(this, d); };
      });
      return page;
    } };
    const { page, problems } = await openGame(pages, url, { width: 960, height: 540, query: new URLSearchParams({ harness: '', q, seed: '1' }) });
    const rows = await page.evaluate(() => globalThis.__shaders.map(({ label, code }) => {
      const names = [...code.matchAll(/^\s*@binding\(\s*\d+\s*\)\s*@group\(\s*\d+\s*\)\s*var\s+(\w+)\s*:\s*(texture_\w+|sampler\w*)/gm)].map((m) => ({ name: m[1], kind: m[2] }));
      const used = (n) => (code.match(new RegExp(`\\b${n}\\b`, 'g')) ?? []).length > 1;
      return { label, textures: names.filter((n) => n.kind.startsWith('texture_') && !n.kind.startsWith('texture_storage')).map((n) => ({ ...n, used: used(n.name) })), samplers: names.filter((n) => n.kind.startsWith('sampler')).length };
    }));
    await page.close();
    const seen = new Map();
    for (const r of rows) { const key = r.label.replace(/_\d+$/, ''), o = seen.get(key); if (!o || o.textures.length < r.textures.length) seen.set(key, r); }
    const sorted = [...seen.values()].sort((a, b) => b.textures.length - a.textures.length), over = sorted.filter((r) => r.textures.length > most || r.samplers > 16);
    console.log(`${q}: ${rows.length} shaders. ${over.length} need more than ${most} textures or 16 samplers. Highest: ${sorted.slice(0, 5).map((r) => `${r.label} ${r.textures.length} + ${r.samplers}`).join(', ')}`);
    for (const r of over) console.log(`  FAIL  ${r.label}: ${r.textures.length} textures (${r.textures.filter((t) => !t.used).length} of them never read), ${r.samplers} samplers`);
    if (over.length || !rows.length) code = 1;
    if (problems.length) { console.log(problems.join('\n')); code = 1; }
  }
} catch (e) { console.error(String(e.stack ?? e)); code = 1; }
await browser.close();
await server.close();
console.log(code ? 'HAS ERRORS' : 'GOOD');
process.exit(code);
