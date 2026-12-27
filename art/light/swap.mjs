// Tries a file of somebody else in a view without touching theirs: --swap src/core/one-list.ts=out/O2/medium/one-list.ts[,...]
import fs from 'node:fs';
import path from 'node:path';

/** Puts the files into the view and makes it forget them, so that the next one who opens this view gets the real ones back. */
export function swap(root, view, pairs) {
  if (!pairs) return;
  const file = `${view.dir}.json`, known = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const pair of pairs.split(',')) {
    const [to, from] = pair.split('='), at = path.join(view.dir, to);
    if (!fs.existsSync(at)) throw new Error(`--swap: there is no ${to}`);
    fs.rmSync(at); // a link into the store of all views: never written through
    fs.copyFileSync(path.join(root, from), at);
    known[to] = 'swapped';
    console.log(`swapped   ${to} for ${from}`);
  }
  fs.writeFileSync(file, JSON.stringify(known));
}
