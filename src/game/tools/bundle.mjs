// Turns the rules and everybody's street, body and hazards into one plain module that Node can run without a browser. Others' files as committed on main, ours from disk.
// Owner: O5.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build as vite } from 'vite';
import { openView } from '../../../tools/lib/view.mjs';

export const root = path.resolve(import.meta.dirname, '../../..');
export const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => { const [k, ...v] = a.trim().split(/\s+/); return [k, v.join(' ') || true]; }));

/** The real module of a folder where it can be built and created without a browser, else the grey one. `--grey courier,street` asks for the grey one. */
const FOLDERS = { street: 'src/world/street', objects: 'src/world/objects', machines: 'src/world/machines', fx: 'src/fx', courier: 'src/courier' };
export async function bundle(name, entry = 'src/game/tools/entry.mjs') {
  const view = await openView(root, 'O5', 'check'), tmp = path.join(root, 'out/O5/tmp'), file = path.join(tmp, `${name}-${process.pid}.mjs`), unwanted = String(args.grey ?? '').split(',');
  fs.mkdirSync(tmp, { recursive: true });
  const at = (p) => JSON.stringify(path.join(view.dir, p).replaceAll('\\', '/'));
  const real = Object.entries(FOLDERS).filter(([k, p]) => !unwanted.includes(k) && fs.existsSync(path.join(view.dir, p, 'index.ts')));
  let tries = 0;
  const build = async (list) => {
    const from = path.join(view.dir, 'src/game/tools', `all-${process.pid}.mjs`);
    fs.writeFileSync(from, `export * from ${at(entry)};\n${list.map(([k, p]) => `import { create as ${k} } from ${at(`${p}/index.ts`)};`).join('\n')}\nexport const real = { ${list.map(([k]) => k).join(', ')} };\n`);
    try {
      await vite({
        root: view.dir, configFile: path.join(view.dir, 'vite.config.mjs'), logLevel: 'silent', publicDir: false, ssr: { noExternal: true },
        build: { ssr: from, outDir: tmp, emptyOutDir: false, copyPublicDir: false, minify: false, target: 'node22', rolldownOptions: { output: { entryFileNames: path.basename(file), codeSplitting: false } } },
      });
      const m = await import(`${pathToFileURL(file).href}?${++tries}`);
      for (const [k] of list) m.real[k]();
      return true;
    } catch (e) { return String(e.message ?? e).split('\n')[0]; } finally { fs.rmSync(from, { force: true }); }
  };
  const all = await build(real);
  if (all !== true) {
    // One of them needs a browser: find out who.
    const good = [];
    for (const r of real) { const ok = await build([...good, r]); if (ok === true) good.push(r); else console.log(`grey ${r[0]}: ${ok}`); }
    await build(good);
  }
  if (!process.env.KEEP) process.on('exit', () => fs.rmSync(file, { force: true }));
  return pathToFileURL(file).href;
}
/** A game without a picture. */
export async function open(m) {
  const part = (k) => (m.real[k] ?? m.grey[k] ?? (() => m.grey.world(k)))();
  const house = new m.House({ game: m.createGame(), courier: part('courier'), street: part('street'), worlds: [part('objects'), part('machines'), part('fx')], chance: new m.RandomStreams() });
  return house.init();
}
