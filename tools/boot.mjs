// Runs a tool from the version committed on main, so that nobody is stopped by a tool that is being edited.
// The owner of tools/ (A15) runs the working copy, and so does `--as ALL`.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const git = (args, options) => execFileSync('git', args, { cwd: root, windowsHide: true, maxBuffer: 1 << 26, ...options });

export async function run(name) {
  const at = process.argv.indexOf('--as');
  const as = at > 0 ? process.argv[at + 1] : undefined;
  let base = path.join(root, 'tools');
  if (!/^(O1|ALL)$/.test(as ?? '')) {
    const sha = git(['rev-parse', 'main:tools'], { encoding: 'utf8' }).trim();
    base = path.join(root, 'out/tmp/tools', sha);
    if (!fs.existsSync(base)) {
      const part = `${base}.${process.pid}`;
      for (const file of git(['ls-tree', '-r', '--name-only', 'main:tools'], { encoding: 'utf8' }).split('\n').filter(Boolean)) {
        fs.mkdirSync(path.dirname(path.join(part, file)), { recursive: true });
        fs.writeFileSync(path.join(part, file), git(['cat-file', 'blob', `main:tools/${file}`]));
      }
      try { fs.renameSync(part, base); } catch { fs.rmSync(part, { recursive: true, force: true }); }
    } else fs.utimesSync(base, new Date(), new Date());
  }
  await import(pathToFileURL(path.join(base, 'impl', `${name}.mjs`)).href);
}
