// A dev server on the owner's own port: their files live from the working tree, everyone else's as committed on main.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from '../lib/args.mjs';
import { serve } from '../lib/browser.mjs';
import { findRoot, git, openView, ownership } from '../lib/view.mjs';

const args = parseArgs(process.argv.slice(2));
if (!args.as) throw new Error('dev needs an owner: --as O5');
const root = findRoot(import.meta.dirname);
const own = ownership(root, args.as);
const view = await openView(root, args.as, 'dev');
const { server, url } = await serve(root, view.dir, { port: Number(args.port ?? own.port), watch: true });
console.log(`\n${args.as} on top of main ${view.head.slice(0, 7)}\n${url}?debug          play\n${url}?debug&isolate=flood,runner   only those modules\nprocess ${process.pid}. Stop it with Ctrl+C or: taskkill /PID ${process.pid} /T /F\n`);

let busy = false, again = false;
const refresh = async (why) => {
  if (busy) {
    again = true;
    return;
  }
  busy = true;
  try {
    const n = await view.refresh();
    if (n) console.log(`${why}: ${n} file(s) updated`);
  } catch (e) {
    console.error(String(e.message ?? e));
  }
  busy = false;
  if (again) {
    again = false;
    await refresh(why);
  }
};
let timer;
for (const p of own.paths) {
  const at = path.join(root, p);
  if (!fs.existsSync(at) || p.startsWith('art/') || p.startsWith('out/') || p.startsWith('docs/')) continue;
  fs.watch(at, { recursive: p.endsWith('/') }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => refresh('your change'), 80);
  });
}
setInterval(() => {
  try {
    if (git(root, ['rev-parse', 'main']).trim() !== view.head) void refresh('main moved');
  } catch {}
}, 4000);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(signal, async () => { await server.close(); process.exit(0); });
